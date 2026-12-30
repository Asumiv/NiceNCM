// Apple Music popups, song context menus, and playlist modals.
function createAppleDialogs({
  dialog, sdk, library, tools, getModel, getRoute, getOwner, ownPlaylist, albumDescription, savedAlbums
}) {
  const {esc} = appleMusicShared;
  const {album} = sdk.presentation;
  let menuSong = null;
  let menuAnchorRect = null;

  function snapshotRect(anchor) {
    if (anchor?.getBoundingClientRect) {
      const r = anchor.getBoundingClientRect();
      if (r.width || r.height || r.left || r.top) {
        return { left: r.left, right: r.right, top: r.top, bottom: r.bottom };
      }
    }
    if (anchor && typeof anchor.left === 'number' && typeof anchor.top === 'number') {
      return { left: anchor.left, right: anchor.right ?? anchor.left, top: anchor.top, bottom: anchor.bottom ?? anchor.top };
    }
    return null;
  }

  function popup(content, anchor) {
    dialog.className = 'popup';
    dialog.tabIndex = -1;
    dialog.innerHTML = content;
    dialog.showModal();
    const rect = snapshotRect(anchor) || menuAnchorRect || {left:innerWidth/2,right:innerWidth/2,top:innerHeight/2,bottom:innerHeight/2};
    const w = dialog.offsetWidth, h = dialog.offsetHeight, gap = 6;
    const left = Math.max(8, Math.min(innerWidth - w - 8, rect.right - w));
    const below = rect.bottom + gap + h <= innerHeight - 8;
    const top = below ? rect.bottom + gap : Math.max(8, rect.top - gap - h);
    dialog.style.left = left + 'px';
    dialog.style.top = top + 'px';
    dialog.focus({preventScroll:true});
  }
  function article(title, body) {
    dialog.className = 'article';
    dialog.tabIndex = -1;
    dialog.innerHTML = '<div class="article-head"><b class="cut">' + esc(title) + '</b><button data-action="cancel">完成</button></div><p>' + esc(body) + '</p>';
    dialog.showModal();
    dialog.focus({preventScroll:true});
  }
  function menuItem(page, label, id) {
    return '<button data-page="' + page + '" data-id="' + esc(id) + '">' + esc(label) + '</button>';
  }
  function menu(song, anchor) {
    const model = getModel(), route = getRoute();
    menuSong = song;
    menuAnchorRect = snapshotRect(anchor);
    const liked = model.likes.ids.has(String(song.id));
    const online = !song.localPath && model.verified && typeof library.editTrack === 'function';
    const removable = online && route?.page === 'playlist' && ownPlaylist(model.playlist.meta);
    const cloudRemovable = online && route?.page === 'cloud' && typeof library.deleteCloudSongs === 'function';
    const links = (album(song).id > 0 ? menuItem('album', '查看专辑', album(song).id) : '') +
      (song.ar || song.artists || []).filter(a => a.id > 0).map(a => menuItem('artist', '艺人 · ' + a.name, a.id)).join('');
    const content = '<strong class="cut">' + esc(song.name) + '</strong>' +
      '<button data-action="next">下一首播放</button>' +
      (!song.localPath && song.id > 0 ? '<button data-action="comments">查看评论</button>' : '') +
      (library.canLike(song) ? '<button data-action="like">' + (liked ? '取消喜欢' : '喜欢歌曲') + '</button>' : '') +
      (online ? '<button data-action="add-to-playlist">添加到歌单…</button>' : '') +
      (removable ? '<button data-action="remove-from-playlist">从当前歌单移出</button>' : '') +
      (cloudRemovable ? '<button data-action="delete-cloud">从网盘删除</button>' : '') +
      (links ? '<hr>' + links : '') +
      '<hr><button class="subtle" data-action="cancel">取消</button>';
    popup(content, anchor);
  }
  function openAlbumMenu(anchor) {
    const model = getModel(), route = getRoute();
    const saved = savedAlbums().some(a => String(a.id) === route.id);
    const intro = albumDescription(model.album.meta) ? '<button data-expand>专辑介绍</button>' : '';
    popup(intro + '<button data-save>' + (saved ? '从本机资料库移除' : '添加到本机资料库') + '</button>' +
      tools.shortcutButton('album', route.id) + '<button data-share>复制专辑链接</button>', anchor);
  }
  function openPlaylistModal(initialTab = 'create') {
    const model = getModel();
    const canCreate = model.verified && typeof library.createPlaylist === 'function';
    const active = canCreate && initialTab === 'create' ? 'create' : 'open';
    dialog.className = 'am-modal';
    dialog.innerHTML = `<div class="am-modal-head">
        <h2>${canCreate ? '歌单' : '打开歌单'}</h2>
        ${canCreate ? '<div class="am-modal-tabs" role="tablist"><button type="button" data-pl-tab="create" aria-pressed="' + (active === 'create') + '">新建歌单</button><button type="button" data-pl-tab="open" aria-pressed="' + (active === 'open') + '">打开歌单</button></div>' : ''}
      </div>
      ${canCreate ? `<div class="am-modal-panel" data-pl-panel="create"${active === 'create' ? '' : ' hidden'}>
        <label class="am-field"><span class="am-field-label">歌单名称</span><input id="am-new-pl" type="text" placeholder="例如：深夜循环" aria-label="新歌单名称" maxlength="40"></label>
        <label class="am-switch-row"><span class="am-switch-copy"><strong>设为隐私歌单</strong><small>仅当前网易云账号自己可见</small></span><input id="am-new-pl-priv" class="am-switch" type="checkbox"></label>
        <div class="am-modal-actions"><button type="button" class="am-btn-sub" data-action="cancel">取消</button><button type="button" class="am-btn-primary" data-action="create-playlist">创建歌单</button></div>
      </div>` : ''}
      <div class="am-modal-panel" data-pl-panel="open"${active === 'open' ? '' : ' hidden'}>
        <label class="am-field"><span class="am-field-label">歌单 ID 或链接</span><input id="am-open-pl" type="text" placeholder="输入网易云歌单 ID 或分享链接" aria-label="歌单 ID 或链接"><span class="am-field-hint">支持纯数字 ID（如 3778678）或完整网页分享链接。</span></label>
        <div class="am-modal-actions"><button type="button" class="am-btn-sub" data-action="cancel">取消</button><button type="button" class="am-btn-primary" data-action="open">打开歌单</button></div>
      </div>`;
    dialog.showModal();
    dialog.querySelector('.am-modal-panel:not([hidden]) input')?.focus();
  }
  function openClearRecentConfirm() {
    dialog.className = 'am-confirm-dialog';
    dialog.innerHTML = '<h2>清空最近播放？</h2><p>仅清空当前账号在本机的播放记录，播放队列和听歌报告将保留。</p>' +
      '<div class="am-dialog-actions"><button data-action="cancel">取消</button><button class="am-danger" data-clear-owner="' + esc(getOwner()) + '">清空记录</button></div>';
    dialog.showModal();
  }
  function openDeletePlaylistConfirm(meta) {
    if (!meta?.id) return;
    dialog.className = 'am-confirm-dialog';
    dialog.innerHTML = '<h2>删除这份歌单？</h2><p>将永久删除自建歌单「' + esc(meta.name || meta.id) + '」，且无法恢复。</p>' +
      '<div class="am-dialog-actions"><button data-action="cancel">取消</button><button class="am-danger" data-action="confirm-delete-playlist">确认删除</button></div>';
    dialog.showModal();
  }
  function openEditPlaylistModal(meta) {
    if (!meta?.id) return;
    dialog.className = 'am-modal';
    dialog.innerHTML = `<div class="am-modal-head"><h2>编辑歌单信息</h2></div>
      <div class="am-modal-panel">
        <label class="am-field"><span class="am-field-label">歌单名称</span><input id="am-edit-pl-name" type="text" value="${esc(meta.name || '')}" maxlength="40" aria-label="歌单名称"></label>
        <label class="am-field"><span class="am-field-label">歌单简介</span><textarea id="am-edit-pl-desc" maxlength="1000" placeholder="写点关于这份歌单的介绍…" aria-label="歌单简介">${esc(meta.description || '')}</textarea></label>
        <div class="am-modal-actions"><button type="button" class="am-btn-sub" data-action="cancel">取消</button><button type="button" class="am-btn-primary" data-action="save-playlist-edit">保存修改</button></div>
      </div>`;
    dialog.showModal();
    dialog.querySelector('#am-edit-pl-name')?.focus();
  }
  let pendingCloudSongs = [];
  function openDeleteCloudConfirm(songs) {
    const list = (Array.isArray(songs) ? songs : [songs]).filter(Boolean);
    if (!list.length) return;
    pendingCloudSongs = list;
    const summary = list.length === 1 ? '「' + esc(list[0].name || list[0].id) + '」' : '选中的 ' + list.length + ' 首网盘歌曲';
    dialog.className = 'am-confirm-dialog';
    dialog.innerHTML = '<h2>从音乐网盘删除？</h2><p>将永久删除' + summary + '，此操作无法撤销。</p>' +
      '<div class="am-dialog-actions"><button data-action="cancel">取消</button><button class="am-danger" data-action="confirm-delete-cloud">确认删除</button></div>';
    dialog.showModal();
  }

  dialog.onkeydown = e => {
    if (e.key === 'Enter' && !e.isComposing && e.target.matches('input[type=text],input[type=search]')) {
      e.preventDefault();
      (dialog.querySelector('.am-modal-panel:not([hidden]) .am-btn-primary') || dialog.querySelector('.am-btn-primary'))?.click();
    }
  };
  dialog.addEventListener('close', () => {
    if (!dialog.open) {
      const link = dialog.querySelector('#am-save-poster');
      if (link) link.removeAttribute('href');
      const canvas = dialog.querySelector('canvas');
      if (canvas) canvas.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height);
      dialog.className = '';
      dialog.removeAttribute('style');
    }
  });
  dialog.onclick = e => { if (e.target === dialog) dialog.close(); };

  return Object.freeze({
    popup, article, menu, openAlbumMenu, openPlaylistModal,
    openClearRecentConfirm, openDeletePlaylistConfirm, openEditPlaylistModal, openDeleteCloudConfirm,
    getMenuSong: () => menuSong,
    getMenuAnchor: () => menuAnchorRect,
    getPendingCloudSongs: () => pendingCloudSongs
  });
}
