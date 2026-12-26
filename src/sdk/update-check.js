// Release metadata and scheduling shared by both NiceNCM interfaces.
(function (root) {
  'use strict';
  const launch = root.__NiceNCMLaunch;
  const storageKey = 'NiceNCM.updateCheck.v3';
  const releases = 'https://github.com/Asumiv/NiceNCM/releases';
  const bridgeUrl = path => typeof root.NiceNCM?._bridgeUrl === 'function' ? root.NiceNCM._bridgeUrl(path) :
    'http://127.0.0.1:' + ((Number.isInteger(Number(root.__NiceNCMBridgePort)) && Number(root.__NiceNCMBridgePort) > 0 && Number(root.__NiceNCMBridgePort) <= 65535) ? Number(root.__NiceNCMBridgePort) : 9863) + '/nicencm/' + path;
  const maxTtl = 7 * 24 * 60 * 60;
  const interval = 30 * 60 * 1000;
  const retries = [15000, 60000, 300000];
  const accepted = ['not-found', 'limited', 'unavailable', 'unexpected', 'busy'];
  const atomNs = 'http://www.w3.org/2005/Atom';
  let saved, pending, pendingManual = false, atomNote, timer, attempt = 0;
  const listeners = new Set();

  function version(value) {
    if (typeof value !== 'string' || value.length > 128) return null;
    const m = /^[vV]?(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/.exec(value);
    if (!m || m[0] !== value || (m[4] && m[4].split('.').some(id => /^0\d+$/.test(id)))) return null;
    return { components: m.slice(1, 4), prerelease: !!m[4] };
  }

  function stable(tag) {
    const parsed = version(tag);
    return parsed && !parsed.prerelease;
  }

  function tagFromLink(value) {
    const prefix = releases + '/tag/';
    if (typeof value !== 'string' || !value.startsWith(prefix)) return null;
    try {
      const tag = decodeURIComponent(value.slice(prefix.length));
      return stable(tag) ? tag : null;
    } catch (_) { return null; }
  }

  function plain(value) {
    if (typeof value !== 'string') return '';
    const text = value.replace(/\r\n?/g, '\n').replace(/[\x00-\x08\x0B-\x1F\x7F-\x9F\u202A-\u202E\u2066-\u2069]/g, '').trim();
    return text.length > 6000 ? text.slice(0, 6000) + '…' : text;
  }

  function ttl(raw) {
    return Number.isInteger(raw.ttlSeconds) ? Math.max(0, Math.min(raw.ttlSeconds, maxTtl)) : 0;
  }

  function normalize(raw) {
    if (!raw || !['api', 'page', ''].includes(raw.source)) return { status: 'unexpected', ttlSeconds: 60 };
    if (accepted.includes(raw.status)) return { status: raw.status, ttlSeconds: ttl(raw) };
    if (raw.status === 'release' && raw.source === 'page' && stable(raw.tag))
      return { status: 'release', source: 'page', tag: raw.tag, notes: '', ttlSeconds: ttl(raw) };
    if (raw.status === 'metadata' && (raw.source === 'api' || raw.source === 'page')) {
      try {
        const release = JSON.parse(raw.data);
        if (stable(release.tag_name) && release.draft === false && release.prerelease === false &&
            tagFromLink(release.html_url) === release.tag_name)
          return { status: 'release', source: raw.source, tag: release.tag_name,
            notes: raw.source === 'api' ? plain(release.body) : '', ttlSeconds: ttl(raw) };
      } catch (_) {}
    }
    return { status: 'unexpected', ttlSeconds: 60 };
  }

  function readCache() {
    const now = Date.now();
    const valid = item => item && Number.isFinite(item.expires) &&
      item.expires > now && item.expires - now <= maxTtl * 1000;
    if (valid(saved)) return saved.result;
    try {
      const found = JSON.parse(root.localStorage.getItem(storageKey));
      if (valid(found)) {
        const value = found.result;
        // A fresh client must contact the bridge again, except during rate limiting.
        if (found.launch !== launch && value?.status !== 'limited') return null;
        if (value?.status === 'release' && stable(value.tag) && ['page', 'api'].includes(value.source))
          saved = { launch, expires: found.expires, result: { ...value, notes: plain(value.notes) } };
        else if (value && accepted.includes(value.status)) saved = found;
        else return null;
        return saved.result;
      }
    } catch (_) { /* Keep the session cache if storage is unavailable. */ }
    return null;
  }

  function remember(result) {
    if (result.ttlSeconds <= 0) return result;
    saved = { launch, expires: Date.now() + result.ttlSeconds * 1000, result };
    writeCache();
    return result;
  }

  function writeCache() {
    try { root.localStorage.setItem(storageKey, JSON.stringify(saved)); } catch (_) {}
  }

  async function request(path, timeout, payload) {
    if (typeof root.__NiceNCMToken !== 'string' || !root.__NiceNCMToken) throw new Error('missing loopback token');
    const controller = new root.AbortController();
    let deadline;
    try {
      const response = (async () => {
        const reply = await root.fetch(bridgeUrl(path), {
          method: payload === undefined ? 'GET' : 'POST', mode: 'cors', credentials: 'omit', cache: 'no-store',
          referrerPolicy: 'no-referrer', redirect: 'error',
          headers: { 'X-NiceNCM-Token': root.__NiceNCMToken }, signal: controller.signal,
          ...(payload === undefined ? {} : { body: payload })
        });
        if (!reply.ok) throw new Error('update bridge unavailable');
        const bytes = await reply.arrayBuffer();
        if (bytes.byteLength > 2 * 1024 * 1024) throw new Error('update metadata too large');
        return JSON.parse(new root.TextDecoder('utf-8', { fatal: true }).decode(bytes));
      })();
      const overdue = new Promise((_, reject) => {
        deadline = root.setTimeout(() => { controller.abort(); reject(new Error('update timed out')); }, timeout);
      });
      return await Promise.race([response, overdue]);
    } finally { root.clearTimeout(deadline); }
  }

  function envelope(raw) {
    const result = normalize(raw);
    const age = Number.isInteger(raw?.ageSeconds) ? Math.max(0, Math.min(raw.ageSeconds, maxTtl)) : 0;
    if (raw && result.status !== 'busy') result.checkedAt = Date.now() - age * 1000;
    return { result: remember(result), cached: raw?.cached === true };
  }

  const refreshable = result => result && result.status !== 'limited';

  function getLatest(manual) {
    if (pending) {
      // When a manual click joins a scheduled check that itself served a
      // native cache hit, upgrade to one shared manual request after it ends.
      return manual && !pendingManual ? pending.then(outcome =>
        outcome.cached && refreshable(outcome.result) ? getLatest(true) : outcome) : pending;
    }
    const prior = readCache();
    if (prior && (!manual || !refreshable(prior))) return Promise.resolve({ result: prior, cached: true });
    pendingManual = manual;
    pending = request(manual ? 'check-update/manual' : 'check-update', 25000).then(envelope,
      () => ({ result: remember({ status: 'unavailable', ttlSeconds: 60 }), cached: false }))
      .finally(() => { pending = null; pendingManual = false; });
    return pending;
  }

  function htmlText(html) {
    const template = root.document.createElement('template');
    template.innerHTML = html;  // Inert: it is not added to the document.
    let output = '';
    function walk(node, depth) {
      if (depth > 32 || output.length > 6000) return;
      if (node.nodeType === 3) { output += node.nodeValue; return; }
      const tag = node.localName;
      if (['script', 'style', 'iframe', 'object', 'template', 'svg'].includes(tag)) return;
      if (tag === 'li') output += '\n• ';
      for (const child of node.childNodes) walk(child, depth + 1);
      if (['p', 'div', 'li', 'br', 'pre', 'h1', 'h2', 'h3', 'h4'].includes(tag)) output += '\n';
    }
    walk(template.content, 0);
    return plain(output);
  }

  function atomNotes(xml, tag) {
    if (typeof xml !== 'string' || /<!DOCTYPE|<!ENTITY/i.test(xml)) return '';
    const feed = new root.DOMParser().parseFromString(xml, 'application/xml').documentElement;
    if (feed?.localName !== 'feed' || feed.namespaceURI !== atomNs) return '';
    const entries = Array.from(feed.children).filter(e => e.localName === 'entry' && e.namespaceURI === atomNs);
    for (const entry of entries.slice(0, 50)) {
      const nodes = Array.from(entry.children).filter(e => e.namespaceURI === atomNs);
      if (!nodes.some(n => n.localName === 'link' && tagFromLink(n.getAttribute('href')) === tag)) continue;
      const content = nodes.find(n => n.localName === 'content' || n.localName === 'summary');
      if (!content) return '';
      const type = content.getAttribute('type');
      return type === 'html' ? htmlText(content.textContent) : type === 'xhtml' ?
        htmlText(content.firstElementChild?.outerHTML || '') : plain(content.textContent);
    }
    return '';
  }

  function fetchNotes(result) {
    if (result.notes || result.notesChecked || result.source !== 'page') return Promise.resolve(result.notes);
    if (atomNote?.result === result) return atomNote.promise;
    const promise = request('update-notes', 5000).then(payload => atomNotes(payload.xml, result.tag))
      .catch(() => '').then(notes => {
        result.notes = notes;
        result.notesChecked = true;
        if (saved?.result === result) writeCache();
        return notes;
      });
    atomNote = { result, promise };
    return promise;
  }

  async function check(currentTag, { manual = false } = {}) {
    if (!manual) return compareRelease(currentTag, false);
    const result = await compareRelease(currentTag, true);
    schedule(result, 0);
    return result;
  }

  async function compareRelease(currentTag, refresh) {
    const current = version(currentTag);
    if (!current) return { status: 'unexpected', releaseUrl: releases };
    const { result, cached } = await getLatest(refresh);
    const details = { cached, checkedAt: Number.isFinite(result.checkedAt) ? result.checkedAt : null };
    if (result.status === 'limited' && saved?.result === result) details.retryAt = saved.expires;
    if (result.status !== 'release') return { ...details, status: result.status, releaseUrl: releases };
    const latest = version(result.tag);
    let compare = 0;
    for (let i = 0; i < 3 && !compare; i++) {
      const a = latest.components[i], b = current.components[i];
      compare = a.length - b.length || (a === b ? 0 : a > b ? 1 : -1);
    }
    if (!compare && current.prerelease) compare = 1;
    return {
      ...details,
      status: compare > 0 ? 'update' : compare < 0 ? 'ahead' : 'current',
      tag: result.tag,
      notes: compare > 0 ? await fetchNotes(result) : '',
      releaseUrl: releases + '/tag/' + encodeURIComponent(result.tag)
    };
  }

  function schedule(result, previous) {
    if (!listeners.size) return;
    root.clearTimeout(timer);
    const failed = ['unavailable', 'unexpected', 'busy'].includes(result.status);
    attempt = failed && previous < retries.length ? previous + 1 : 0;
    let delay = attempt ? retries[attempt - 1] : interval;
    if (result.retryAt) delay = Math.max(1000, result.retryAt - Date.now());
    timer = root.setTimeout(tick, delay);
  }

  async function tick() {
    const items = [...listeners];
    if (!items.length) return;
    // Retries must bypass both caches, including the previous network error.
    const previous = attempt, active = timer;
    const results = await Promise.all(items.map(item => compareRelease(item.currentTag, previous > 0)));
    if (timer !== active) return;
    schedule(results[0], previous);
    items.forEach((item, i) => {
      if (listeners.has(item)) {
        try { item.notify(results[i]); } catch (_) {}
      }
    });
  }

  function stop() {
    root.clearTimeout(timer);
    timer = undefined;
    attempt = 0;
    listeners.clear();
  }

  function start(currentTag, notify) {
    if (typeof notify !== 'function') return () => {};
    const item = { currentTag, notify };
    listeners.add(item);
    if (timer === undefined) {
      timer = root.setTimeout(tick, 0);
      root.addEventListener('pagehide', stop, { once: true });
    }
    return () => {
      listeners.delete(item);
      if (!listeners.size) {
        root.removeEventListener('pagehide', stop);
        stop();
      }
    };
  }

  function installerUrl(url) {
    const tag = tagFromLink(url);
    if (!tag) return null;
    const encoded = encodeURIComponent(tag);
    return releases + '/download/' + encoded + '/NiceNCM-' + encoded + '-Installer.exe';
  }

  async function openRelease(url, installer = false) {
    const tag = url === releases ? '' : tagFromLink(url);
    if (tag === null || (installer && !tag)) throw new Error('invalid NiceNCM release URL');
    const result = await request(installer ? 'download-installer' : 'open-release', 8000, tag);
    if (!result || result.ok !== true) throw new Error('default browser unavailable');
  }

  async function installUpdate(url) {
    const tag = tagFromLink(url);
    if (!tag) throw new Error('invalid NiceNCM release URL');
    const result = await request('install-update', 8000, tag);
    if (!result || typeof result.state !== 'string') throw new Error('update installer unavailable');
    return result;
  }

  async function installStatus() {
    const result = await request('install-status', 5000);
    if (!result || typeof result.state !== 'string') throw new Error('update status unavailable');
    return result;
  }

  root.NiceNCM._updateCheck = Object.freeze({ check, installStatus, installUpdate, installerUrl, openRelease, releases, start });
})(window);
