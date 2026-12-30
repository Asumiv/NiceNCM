// YouTube Music top search bar, suggestions, pinned playlists, and sidebar shortcuts.
function createYouTubeLibraryTools({ root, sdk, dialog, getModel, visit, notice, esc, icon, cover }) {
  const $ = selector => root.querySelector(selector);
  const { artwork } = sdk.presentation;
  const key = kind => 'NiceNCM.youtube.' + kind + '.' + (getModel().account?.userId || 'guest');

  function read(kind) {
    try {
      const entries = JSON.parse(localStorage.getItem(key(kind)));
      return Array.isArray(entries) ? entries : [];
    } catch (_) { return []; }
  }
  function write(kind, items) {
    try { localStorage.setItem(key(kind), JSON.stringify(items)); return true; }
    catch (_) { notice('无法保存本机偏好，请检查存储空间'); return false; }
  }

  function readCollapsed() {
    try { return localStorage.getItem('NiceNCM.youtube.collapsed') === '1'; }
    catch (_) { return false; }
  }
  function writeCollapsed(collapsed) {
    try { localStorage.setItem('NiceNCM.youtube.collapsed', collapsed ? '1' : '0'); }
    catch (_) {}
  }

  function history() {
    return read('history').filter(word => typeof word === 'string' && word.trim()).slice(0, 10);
  }

  let hot = [], pending = false, disposed = false;
  const globalInput = $('#global-search'), clearBtn = $('#search-clear');
  const box = $('#search-box'), suggestions = $('#search-suggestions');
  const kbdHint = $('.ytm-search-kbd');

  function syncClearButton() {
    const filled = !!globalInput.value;
    if (clearBtn) clearBtn.hidden = !filled;
    if (kbdHint) kbdHint.hidden = filled;
  }

  function search(word) {
    const query = word.trim();
    if (!query) return;
    write('history', [query, ...history().filter(q => q !== query)].slice(0, 10));
    suggestions.hidden = true;
    globalInput.value = query;
    syncClearButton();
    globalInput.blur();
    if (dialog.open) dialog.close();
    visit('search', query);
  }

  function drawSuggestions(input, panel) {
    if (disposed || input.value.trim()) { panel.hidden = true; return; }
    const recent = history();
    const rows = words => words.map(word =>
      '<div class="suggest-item"><button type="button" class="suggest-row" data-query="' + esc(word) + '">' +
      icon('recent') + '<span class="cut">' + esc(word) + '</span></button>' +
      '<button type="button" class="suggest-del" data-del-query="' + esc(word) + '" aria-label="删除搜索记录 ' + esc(word) + '" title="删除">' + icon('close') + '</button></div>'
    ).join('');
    const chips = words => '<div class="suggest-chips">' + words.map(word =>
      '<button type="button" class="suggest-chip" data-query="' + esc(word) + '">' + esc(word) + '</button>'
    ).join('') + '</div>';
    panel.innerHTML =
      (recent.length ? '<div class="suggest-heading"><span>最近搜索</span><button type="button" data-clear-search>清空</button></div>' + rows(recent) : '') +
      (hot.length ? '<div class="suggest-heading"><span>大家都在搜</span></div>' + chips(hot) : '');
    panel.hidden = !panel.innerHTML;
  }

  async function suggest(input, panel) {
    syncClearButton();
    drawSuggestions(input, panel);
    if (input.value.trim() || hot.length || pending || !sdk.songs?.hotSearches) return;
    pending = true;
    try { hot = await sdk.songs.hotSearches(); } catch (_) { /* Local history still works offline. */ }
    finally { pending = false; }
    if (disposed) return;
    const active = root.activeElement;
    if (active === globalInput) drawSuggestions(globalInput, suggestions);
    else if (dialog.open && active === dialog.querySelector('#compact-query')) drawSuggestions(active, dialog.querySelector('.suggestions'));
  }

  function bindSearch(input, panel) {
    input.onfocus = input.oninput = () => suggest(input, panel);
    input.onkeydown = e => {
      if (e.key === 'Escape' && !e.isComposing) {
        if (!panel.hidden) { e.preventDefault(); panel.hidden = true; }
        else if (input.value) { e.preventDefault(); input.value = ''; syncClearButton(); suggest(input, panel); }
        else input.blur();
      }
    };
    panel.onclick = e => {
      const button = e.target.closest('button');
      if (!button) return;
      e.stopPropagation();
      if (button.dataset.query) return search(button.dataset.query);
      if (button.dataset.delQuery) {
        write('history', history().filter(q => q !== button.dataset.delQuery));
        input.focus();
        drawSuggestions(input, panel);
        return;
      }
      if (button.hasAttribute('data-clear-search')) {
        write('history', []);
        input.focus();
        drawSuggestions(input, panel);
      }
    };
  }

  bindSearch(globalInput, suggestions);
  if (clearBtn) {
    clearBtn.onclick = () => {
      globalInput.value = '';
      syncClearButton();
      globalInput.focus();
      suggest(globalInput, suggestions);
    };
  }
  box.addEventListener('focusout', e => { if (!box.contains(e.relatedTarget)) suggestions.hidden = true; });
  $('.ytm-search-form').onsubmit = e => { e.preventDefault(); search(globalInput.value); };

  function openCompactSearch() {
    dialog.className = 'ytm-modal';
    dialog.innerHTML = '<div class="ytm-modal-head"><h2>搜索音乐</h2></div>' +
      '<div class="ytm-field"><input type="search" id="compact-query" placeholder="搜索歌曲、专辑、艺人、歌单" maxlength="120"></div>' +
      '<div class="suggestions" hidden></div>' +
      '<div class="ytm-modal-actions"><button type="button" class="ytm-btn-sub" data-action="cancel">取消</button>' +
      '<button type="button" class="ytm-btn-primary">搜索</button></div>';
    const input = dialog.querySelector('input');
    bindSearch(input, dialog.querySelector('.suggestions'));
    dialog.querySelector('.ytm-btn-primary').onclick = e => { e.stopPropagation(); search(input.value); };
    dialog.showModal();
    input.focus();
  }
  $('#small-search').onclick = openCompactSearch;

  function focusSearch() {
    const visible = typeof globalInput?.getClientRects === 'function' ? globalInput.getClientRects().length > 0 : true;
    if (visible) {
      globalInput.focus();
      globalInput.select?.();
      suggest(globalInput, suggestions);
    } else {
      openCompactSearch();
    }
  }

  const valid = entry => entry && /^[1-9]\d*$/.test(String(entry.id)) && typeof entry.name === 'string';
  const shortcuts = () => read('links').filter(x => valid(x) && ['artist', 'album'].includes(x.page));
  const pins = () => read('pins').filter(valid);

  function pinButton(id) {
    const active = pins().some(p => p.id === id);
    if (!active && ![...getModel().created.items, ...getModel().subscribed.items].some(p => String(p.id) === id && Number(p.specialType) !== 5)) return '';
    return '<button data-pin="' + esc(id) + '" aria-pressed="' + active + '">' + (active ? '取消置顶' : '置顶歌单') + '</button>';
  }

  function shortcutButton(page, id) {
    const saved = shortcuts().some(x => x.page === page && x.id === String(id));
    const label = saved ? '移除快捷入口' : '添加快捷入口';
    return '<button data-shortcut="' + page + '" aria-pressed="' + saved + '" title="' + label + '" aria-label="' + label + '">' +
      (page === 'album' ? label : icon(saved ? 'bookmarkOn' : 'bookmark')) + '</button>';
  }

  function toggleShortcut(page) {
    const meta = getModel()[page].meta;
    if (!meta?.name || !meta.id) return;
    const list = shortcuts(), id = String(meta.id);
    const next = list.filter(x => x.page !== page || x.id !== id);
    if (next.length === list.length) next.unshift({ page, id, name: meta.name });
    if (write('links', next)) notice(next.length > list.length ? '已添加到侧栏快捷入口' : '已移除快捷入口');
  }

  function drawShortcuts() {
    const items = shortcuts();
    $('#shortcuts').hidden = !items.length;
    $('#shortcuts').innerHTML = '<h3>快捷入口</h3>' + items.map(x =>
      '<button class="ytm-nav-item ytm-sub-nav" data-page="' + x.page + '" data-id="' + x.id + '" title="' + esc(x.name) + '">' +
      icon(x.page) + '<span class="cut">' + esc(x.name) + '</span></button>'
    ).join('');
  }

  function togglePin(id, remove = false) {
    const model = getModel(), list = pins(), next = list.filter(x => x.id !== id);
    if (next.length === list.length) {
      if (remove) return;
      const item = [...model.created.items, ...model.subscribed.items].find(p => String(p.id) === id);
      if (!item) return;
      next.unshift({ id, name: item.name, coverImgUrl: item.coverImgUrl || item.picUrl || '', trackCount: item.trackCount });
    }
    write('pins', next);
  }

  function sidebarPlaylists(items) {
    const model = getModel();
    const loaded = new Map(items.map(p => [String(p.id), p]));
    const partial = [model.created, model.subscribed].some(p => p.more || p.error || p.loading || !p.loaded);
    const top = pins().map(p => loaded.get(p.id) || (partial ? p : null)).filter(Boolean);
    const ids = new Set(top.map(p => String(p.id)));
    const row = (p, pinned) => {
      const label = pinned ? '取消置顶' : '置顶歌单';
      const sub = p.creator?.nickname || (Number(p.trackCount) > 0 ? p.trackCount + ' 首歌曲' : '歌单');
      return '<div class="list-link"><button data-page="playlist" data-id="' + esc(p.id) + '" title="' + esc(p.name) + '">' +
        cover(artwork(p.coverImgUrl || p.picUrl, 100)) +
        '<span class="ytm-pl-meta"><b class="cut">' + esc(p.name) + '</b><small class="cut">' + esc(sub) + '</small></span></button>' +
        '<button data-pin="' + esc(p.id) + '" title="' + label + '" aria-label="' + label + ' ' + esc(p.name) + '" aria-pressed="' + pinned + '">' + icon('pin') + '</button></div>';
    };
    return top.map(p => row(p, true)).join('') + items.filter(p => !ids.has(String(p.id))).map(p => row(p, false)).join('');
  }

  return {
    drawShortcuts, sidebarPlaylists, togglePin, pinButton, shortcutButton, toggleShortcut,
    readCollapsed, writeCollapsed, syncClearButton, focusSearch,
    reset() { globalInput.value = ''; syncClearButton(); suggestions.hidden = true; suggestions.innerHTML = ''; },
    dispose() { disposed = true; }
  };
}
