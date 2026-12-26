// Metadata is fetched only on demand. The native bridge pins the catalog URL
// and checks the SHA-256 of each mirror/direct response before returning bytes.
(function (app) {
  'use strict';
  const key = 'NiceNCM.market.v1';
  const ttl = 86400000;
  const part = /^[A-Za-z0-9][A-Za-z0-9._-]{0,95}$/;
  const version = /^(0|[1-9]\d{0,8})(\.(0|[1-9]\d{0,8})){2}$/;
  const digest = /^[a-f0-9]{64}$/;
  const categories = Object.freeze({theme:'主题', lyrics:'歌词', playback:'播放', tools:'工具', other:'其他'});
  const examples = 'Asumiv/NiceNCM-Plugins';
  // Pre-migration catalogs point at a retired repository, even within the 24-hour TTL.
  const retiredExamples = 'Asumiv/NiceNCM-Examples';
  const recordKey = slug => key + '.' + slug;
  let current, pending, installing = false;

  function validate(data) {
    const seen = new Set();
    const text = (s, n) => typeof s === 'string' && s.trim() && s.length <= n &&
      !/[\x00-\x1f\u202a-\u202e\u2066-\u2069]/.test(s);
    if (data?.schema_version !== 1 || !Array.isArray(data.plugins) || !Array.isArray(data.revoked) ||
        !data.revoked.every(h => typeof h === 'string' && digest.test(h)) || !Number.isFinite(Date.parse(data.updated_at)))
      throw new Error('无法识别插件索引');
    for (const p of data.plugins) {
      const r = p?.release;
      const repo = p?.repository?.split('/');
      if (p?.repository === retiredExamples) throw new Error('示例仓库已迁移，请刷新插件市场');
      if (!text(p.slug,96) || !part.test(p.slug) || seen.has(p.slug.toLowerCase()) ||
          /^(nicencm|con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(p.slug) ||
          !text(p.name,120) || !text(p.author,120) || !text(p.description,512) || !text(p.changelog,2000) ||
          !text(p.version,30) || !version.test(p.version) ||
          (p.min_nicencm_version !== null && !(text(p.min_nicencm_version,30) && version.test(p.min_nicencm_version))) ||
          !Object.keys(categories).includes(p.category) || !Array.isArray(p.tags) || p.tags.length > 8 ||
          !p.tags.every(t => text(t,40)) || !Array.isArray(p.permissions) ||
          !p.permissions.every(t => ['fs','native'].includes(t)) || new Set(p.permissions).size !== p.permissions.length ||
          repo?.length !== 2 || !repo.every(t => part.test(t)) || !text(r?.tag,96) || !part.test(r.tag) ||
          !text(r.asset,119) || !/^[A-Za-z0-9][A-Za-z0-9._-]{0,111}\.(zip|plugin)$/.test(r.asset) ||
          !text(r.sha256,64) || !digest.test(r.sha256) || !Number.isInteger(r.size) || r.size < 1 || r.size > 8388608 ||
          (p.repository === examples && (!/^[0-9a-f]{40}$/.test(r.tag) || r.asset !== p.slug + '.zip')))
        throw new Error('市场条目校验失败');
      seen.add(p.slug.toLowerCase());
    }
    return data;
  }

  function read(key) {
    try { return JSON.parse(window.localStorage.getItem(key)); } catch (_) { return null; }
  }
  function migrateExampleRecords(data) {
    for (const p of data.plugins) {
      if (p.repository !== examples) continue;
      const id = recordKey(p.slug);
      const record = read(id);
      if (record?.repository !== retiredExamples || record.version !== p.version ||
          record.sha256 !== p.release.sha256) continue;
      try { window.localStorage.setItem(id, JSON.stringify({...record, repository:examples})); } catch (_) {}
    }
  }
  function cached() {
    if (!current) {
      const saved = read(key);
      if (saved && Number.isFinite(saved.time) && saved.time <= Date.now()) {
        try { current = {time:saved.time, data:validate(saved.data)}; } catch (_) {}
        if (current) migrateExampleRecords(current.data);
      }
    }
    return current;
  }
  async function request(body, route = 'market') {
    if (!window.__NiceNCMToken) throw new Error('本地市场服务不可用');
    const response = await fetch(app._bridgeUrl(route), {
      method:'POST', credentials:'omit', redirect:'error',
      headers:{'Content-Type':'text/plain;charset=UTF-8','X-NiceNCM-Token':window.__NiceNCMToken}, body
    });
    if (!response.ok) throw new Error(body === 'index' ? 'GitHub 索引获取失败' : '插件包下载或 SHA256 校验失败');
    return response;
  }
  async function openPage(url) {
    const prefix = 'https://github.com/';
    if (!url.startsWith(prefix)) throw new Error('无效的市场链接');
    const response = await request(url.slice(prefix.length), 'open-market');
    if ((await response.json())?.ok !== true) throw new Error('无法打开默认浏览器');
  }
  function refresh(force = false) {
    if (pending) return pending;
    if (installing) return Promise.reject(new Error('请等待插件安装完成'));
    const saved = cached();
    if (!force && saved && Date.now() - saved.time < ttl) return Promise.resolve(saved);
    return pending = request('index').then(r => r.json()).then(validate).then(data => {
      migrateExampleRecords(data);
      current = {time:Date.now(),data};
      try { window.localStorage.setItem(key, JSON.stringify(current)); } catch (_) {}
      return current;
    }).finally(() => { pending = null; });
  }
  function compare(a,b) {
    const x = a.split('.').map(Number), y = b.split('.').map(Number);
    return x[0]-y[0] || x[1]-y[1] || x[2]-y[2];
  }
  function state(p) {
    const found = app.getStatuses().find(x => x.slug.toLowerCase() === p.slug.toLowerCase());
    const record = read(recordKey(p.slug));
    const local = found?.manifest.version;
    const revoked = current?.data.revoked || [];
    const warning = found && revoked.includes(record?.sha256) ? '已安装版本已撤回，请停用或更新' : '';
    const info = {local, warning};
    if (revoked.includes(p.release.sha256)) return {...info, label:'已撤回'};
    if (found && (!version.test(local) || found.slug !== p.slug || !app.isLocalPlugin(p.slug) || record?.repository !== p.repository ||
        record.version !== local || !digest.test(record.sha256))) return {...info, label:'本地插件'};
    const host = app.getStatus('NiceNCM')?.manifest.version || app.version;
    if (p.min_nicencm_version && (!version.test(host) || compare(host,p.min_nicencm_version) < 0))
      return {...info, label:'不兼容'};
    if (found && compare(local,p.version) >= 0) return {...info, label:local === p.version ? '已安装' : '本地较新'};
    return {...info, label:found ? '更新' : '安装', allowed:true, previous:found ? record.sha256 : null};
  }
  async function install(p) {
    if (installing || pending) throw new Error('市场正忙，请稍后重试');
    const status = state(p);
    if (!current?.data.plugins.includes(p) || expired() || !status.allowed)
      throw new Error('请刷新市场并检查兼容性');
    installing = true;
    try {
      const [owner, repo] = p.repository.split('/');
      const {tag,asset,sha256,size} = p.release;
      const response = await request(JSON.stringify({owner,repo,tag,asset,sha256,size:String(size)}));
      const bytes = new Uint8Array(await response.arrayBuffer());
      if (bytes.length !== size || !current.data.plugins.includes(p)) throw new Error('插件包或索引已变化，请刷新重试');
      await app._importMarketPlugin(p, bytes, status.previous);
      try {
        window.localStorage.setItem(recordKey(p.slug), JSON.stringify({repository:p.repository,version:p.version,sha256}));
      } catch (_) { return '安装成功，无法记录来源，后续需手动管理'; }
      return p.name + ' 已' + status.label + '，可在插件管理中配置';
    } finally { installing = false; }
  }
  function expired() {
    return !current || Date.now() - current.time >= ttl || current.time > Date.now();
  }
  function forget(slug) {
    try { window.localStorage.removeItem(recordKey(slug)); } catch (_) {}
  }
  app._market = Object.freeze({categories, examples, cached, refresh, state, install, forget, expired, openPage});
})(window.NiceNCM);
