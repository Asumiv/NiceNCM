const youtubeMusicTheme = (() => {
  'use strict';
  const { fields, esc, icon, names, searches, filters, artistTabs, resource, cover, renderShell } = youtubeMusicShared;

  function parseRgb(hex) {
    const raw = String(hex || '').replace(/^#/, '');
    if (!/^[0-9a-f]{6}$/i.test(raw)) return '255,0,51';
    return parseInt(raw.slice(0, 2), 16) + ',' + parseInt(raw.slice(2, 4), 16) + ',' + parseInt(raw.slice(4, 6), 16);
  }

  function mount({ root, sdk, music, theme }) {
    const { player, library } = music, controls = sdk.window;
    const { album, artists, artwork, songInfo, time } = sdk.presentation;
    const $ = selector => root.querySelector(selector);
    const queueUI = window.NiceNCM._queueUI;

    root.innerHTML = renderShell({
      styles: `${youtubeMusicStyles}${youtubeStageStyles}${typeof youtubeReportStyles === 'string' ? youtubeReportStyles : ''}${queueUI.styles}`,
      queueToolbar: queueUI.toolbar
    });

    const app = $('.ytm'), main = $('main'), dialog = $('dialog'), entry = $('#plugin-entry');
    let state = player.getState(), model = library.getState(), prefs = theme.settings.get();
    let route, history = [], cursor = -1, tracks = [], source, limit = 100, disposed = false, leaving = false;
    let timer, drag, seeking = false, recent, owner, currentAccent = '#ff0033';
    let batchMode = false;
    const selectedIds = new Set();

    function listeningEnabled() { return prefs.recordTime !== false; }

    const reportView = typeof createYouTubeReport === 'function' ? createYouTubeReport({
      root, main, dialog, esc, icon, artwork, songInfo,
      getModel: () => model,
      getState: () => state,
      getRecent: () => recent ? recent.list() : [],
      getAccent: () => currentAccent,
      isDark: () => !app.classList.contains('light'),
      isActive: () => route?.page === 'listening',
      isRecording: listeningEnabled,
      onPlayTrack: item => run(async () => {
        if (!item?.id) return;
        const id = String(item.id);
        const pool = [state.song, ...(state.queue || []), ...(recent ? recent.list() : []),
          ...(model.liked?.items || []), ...(model.playlist?.items || []), ...(model.album?.items || []), ...(model.cloud?.items || [])];
        let found = pool.find(s => s && String(s.id) === id);
        if (!found && /^[1-9]\d*$/.test(id) && typeof sdk.songs?.get === 'function') {
          found = await sdk.songs.get(id);
        }
        if (!found) return notice(id.startsWith('local:') ? '本地曲目需重新拖入窗口播放' : '暂未找到该歌曲信息');
        await music.play(found, { queue: [found], source: 'report' });
      }),
      onOpenArtist: item => run(async () => {
        if (!item?.name && !item?.id) return;
        if (item.id && /^[1-9]\d*$/.test(String(item.id))) return visit('artist', String(item.id));
        const name = String(item.name || '').trim();
        const pool = [state.song, ...(state.queue || []), ...(recent ? recent.list() : []),
          ...(model.liked?.items || []), ...(model.playlist?.items || []), ...(model.album?.items || [])];
        for (const s of pool) {
          for (const a of s?.ar || s?.artists || []) {
            if (a?.id > 0 && String(a.name || '').trim() === name) return visit('artist', String(a.id));
          }
        }
        if (name && typeof sdk.artists?.search === 'function') {
          const res = await sdk.artists.search(name, { limit: 5 });
          const hit = (res?.items || []).find(a => String(a.name || '').trim() === name) || res?.items?.[0];
          if (hit?.id) return visit('artist', String(hit.id));
        }
        notice('未找到歌手「' + name + '」的主页');
      }),
      onClearError: notice
    }) : (() => {
      let fallback = null;
      return {
        setOwner(id) { try { fallback?.update?.(null); } catch (_) {} fallback = window.NiceNCM?._listening?.create?.(window.localStorage, id) || null; },
        renderHtml() { return '<p class="empty">听歌报告暂不可用</p>'; },
        draw() {}, handleClick() { return false; },
        update(next) { try { fallback?.update?.(listeningEnabled() ? next : null); } catch (_) {} },
        isMemories() { return false; },
        dispose() { try { fallback?.update?.(null); } catch (_) {} }
      };
    })();

    function syncListeningOwner() {
      const id = String(model.account?.userId || 'guest');
      if (owner === id && recent) return;
      owner = id;
      recent = window.NiceNCM._recentTracks(window.localStorage, id);
      reportView.setOwner(id);
    }
    syncListeningOwner();
    function historyStore() { syncListeningOwner(); return recent; }

    function savedAlbums() {
      try {
        const items = JSON.parse(localStorage.getItem('NiceNCM.youtube.albums.' + (model.account?.userId || 'guest')) || '[]');
        return Array.isArray(items) ? items.filter(x => x?.id) : [];
      } catch (_) { return []; }
    }
    function saveAlbum() {
      const meta = model.album.meta, items = savedAlbums();
      const found = items.some(a => String(a.id) === route.id);
      const next = found ? items.filter(a => String(a.id) !== route.id) : [
        { id: meta.id, addedAt: Date.now(), name: meta.name, picUrl: meta.picUrl, artist: { name: meta.artist?.name || meta.artists?.[0]?.name } }, ...items];
      try {
        localStorage.setItem('NiceNCM.youtube.albums.' + (model.account?.userId || 'guest'), JSON.stringify(next));
        catalog = null;
        views.render();
        notice(found ? '已从本机媒体库移除专辑' : '已保存专辑到本机媒体库');
      } catch (_) { notice('无法保存到本机媒体库'); }
    }

    const scheme = window.matchMedia('(prefers-color-scheme: light)');
    function notice(error) {
      if (disposed || error?.code === 'CANCELLED') return;
      clearTimeout(timer);
      $('#toast').textContent = window.NiceNCM._playbackMessage(error) || error?.message || String(error);
      $('#toast').hidden = false;
      timer = setTimeout(() => { $('#toast').hidden = true; }, 4000);
    }
    const run = fn => Promise.resolve().then(fn).catch(notice);

    function copyLink(url, successMsg, fallbackTitle) {
      return run(async () => {
        try { await navigator.clipboard.writeText(url); notice(successMsg); }
        catch (_) { dialogs.article(fallbackTitle, url); const p = dialog.querySelector('p'); if (p) p.style.userSelect = 'text'; }
      });
    }

    const tools = createYouTubeLibraryTools({ root, sdk, dialog, getModel: () => model, visit, notice, esc, icon, cover });
    const pendingFollows = new Set();
    let catalog = null;
    if (tools.readCollapsed()) app.classList.add('collapsed');

    const views = createYouTubeViews({
      main, sdk, library, tools, reportView, pendingFollows,
      getRoute: () => route, getState: () => state, getModel: () => model,
      getPrefs: () => prefs, getCatalog: () => catalog, getLimit: () => limit, isDisposed: () => disposed,
      getBatchMode: () => batchMode, getSelectedIds: () => selectedIds,
      historyStore, savedAlbums, syncListeningOwner,
      setList: (nextTracks, nextSource) => { tracks = nextTracks; source = nextSource; },
      run
    });

    const dialogs = createYouTubeDialogs({
      dialog, sdk, library, tools,
      getModel: () => model, getRoute: () => route, getOwner: () => owner,
      ownPlaylist: views.ownPlaylist, albumDescription: views.albumDescription, savedAlbums
    });

    const list = $('#queue-scroll');
    const queueView = queueUI.mount({
      shadow: root, $, activeClass: 'active', getState: () => state,
      rowHeight: () => 58,
      move: (from, to) => run(() => player.moveQueue(from, to)),
      createRow(song, index) {
        const row = document.createElement('button');
        row.dataset.queue = index;
        row.innerHTML = cover(songInfo(song, 100).coverUrl) +
          '<span class="cut"><b class="cut">' + esc(song.name) + '</b><small class="cut">' + esc(artists(song)) + '</small></span>' +
          icon('bars') + '<time>' + time((song.dt || song.duration || 0) / 1000) + '</time>';
        return row;
      }
    });

    const comments = window.NiceNCM._mountComments?.({
      shadow: root, api: sdk.comments, current: () => state.song, verified: () => model.verified,
      account: () => model.verified ? String(model.account?.userId || '') : '',
      toggleQueue: open => { if (!open && stage.visible && stage.tab === 'queue') stage.setTab('lyrics'); },
      cover: song => cover(songInfo(song, 128).coverUrl), artists, escape: esc, icon,
      onResize: width => app.style.setProperty('--comment-width', width),
      onVisibility: open => {
        app.classList.toggle('with-comments', open);
        app.classList.remove('quiet');
      }
    });
    for (const trigger of root.querySelectorAll('#comments-toggle,#lyrics-comments')) {
      trigger.setAttribute('aria-controls', 'comments-panel');
      trigger.setAttribute('aria-expanded', 'false');
    }
    function closeComments() {
      if (!$('#comments-panel').hidden) comments?.close();
    }

    const stage = createYouTubeStage({
      app, root, sdk, library, controls, music, presentation: sdk.presentation, esc, icon, cover, notice, settings: theme.settings,
      getLikes: () => model.likes,
      artistLinks: views.artistLinks, albumLink: views.albumLink,
      openComments: (song, pin) => comments?.open(song, pin),
      copySongLink: song => song?.id > 0 && copyLink('https://music.163.com/song?id=' + encodeURIComponent(song.id), '已复制歌曲链接', '歌曲链接'),
      visit,
      onTabChange(tab) {
        if (tab === 'queue') queueView.draw(true);
        else queueView.hide();
      }
    });
    $('#queue').setAttribute('aria-controls', 'queue-panel');

    function systemLight() {
      if (window.__NiceNCMSystemTheme === 'light') return true;
      if (window.__NiceNCMSystemTheme === 'dark') return false;
      return !!scheme.matches;
    }

    function appearance() {
      prefs = theme.settings.get();
      const light = prefs.appearance === 'light' || (prefs.appearance === 'system' && systemLight());
      app.classList.toggle('light', light);
      const accents = light
        ? { red: '#cc0029', rose: '#d81b60', blue: '#065fd4', violet: '#6b21a8', amber: '#c26a00' }
        : { red: '#ff0033', rose: '#ff4d7d', blue: '#3ea6ff', violet: '#b57bff', amber: '#ffb74d' };
      const accent = accents[prefs.accent] || accents.red;
      currentAccent = accent;
      app.style.setProperty('--accent', accent);
      app.style.setProperty('--accent-rgb', parseRgb(accent));
      app.style.fontFamily = ({ system: 'system-ui,"Segoe UI Variable","Microsoft YaHei UI",sans-serif', serif: '"Songti SC","Noto Serif SC","SimSun",serif' })[prefs.typeface] || '';
      if (Number.isFinite(prefs.sidebarWidth) && !app.classList.contains('collapsed')) {
        app.style.setProperty('--sidebar', 'min(' + prefs.sidebarWidth + 'px,32vw)');
      } else {
        app.style.removeProperty('--sidebar');
      }
      if (Number.isFinite(prefs.radius)) app.style.setProperty('--radius', prefs.radius + 'px');
      else app.style.removeProperty('--radius');
      if (Number.isFinite(prefs.haze)) app.style.setProperty('--haze', String(prefs.haze / 100));
      else app.style.removeProperty('--haze');
      theme.setMiniAppearance?.(light ? 'light' : 'dark', accent);
      const closeLabel = prefs.closeBehavior === 'exit' ? '退出网易云音乐' : '最小化到系统托盘';
      for (const id of ['#quit', '#stage-quit']) {
        const btn = $(id);
        if (btn) { btn.title = closeLabel; btn.setAttribute('aria-label', closeLabel); }
      }
      reportView.update(player.getState(), false);
      if (route?.page === 'listening') reportView.draw();
      sidebar();
      if (route?.page === 'home') {
        const data = model.recommended;
        if (!views.hideRecommendations() && !data.loaded && !data.loading && !data.error) run(() => library.load('recommended'));
        views.render();
      }
    }

    function sidebar() {
      const createdLiked = model.created.items.find(p => Number(p.specialType) === 5);
      const others = [...model.created.items.filter(p => p !== createdLiked && Number(p.specialType) !== 5), ...model.subscribed.items];
      if (prefs.playlistOrder === 'name') others.sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'zh-CN'));
      if (prefs.playlistOrder === 'count') others.sort((a, b) => (Number(b.trackCount) || 0) - (Number(a.trackCount) || 0));
      tools.drawShortcuts();
      const account = model.account;
      $('.ytm-acc-name').textContent = account?.profile?.nickname || account?.nickname || (account?.userId ? '账号 ' + account.userId : '未登录');
      $('#library-account').title = account?.userId ? '网易云账号 ' + account.userId : '请在网易云原版登录';
      $('#lists').innerHTML = tools.sidebarPlaylists(others);
      for (const key of ['created', 'subscribed']) {
        if (model[key].more && !model[key].loading) {
          $('#lists').insertAdjacentHTML('beforeend', '<button class="ytm-load-more-side" data-list="' + key + '">加载更多' + (key === 'created' ? '创建' : '收藏') + '的歌单</button>');
        }
      }
      activeNav();
    }

    function activeNav() {
      const pageMap = {
        daily: 'explore', dailyPlus: 'explore', radar: 'explore', heartmode: 'explore',
        created: 'library', subscribed: 'library', albums: 'library', artists: 'library',
        followedArtists: 'library', subscribedAlbums: 'library', songs: 'library', added: 'library', queue: 'library'
      };
      const primary = pageMap[route?.page] || route?.page;
      for (const btn of root.querySelectorAll('aside [data-page]')) {
        const linked = ['artist', 'album', 'playlist'].includes(btn.dataset.page);
        if (linked) {
          btn.classList.toggle('active', btn.dataset.page === (artistTabs[route?.page] ? 'artist' : route?.page) && btn.dataset.id === route.id);
        } else if (btn.classList.contains('ytm-sub-nav')) {
          btn.classList.toggle('active', btn.dataset.page === route?.page);
        } else {
          btn.classList.toggle('active', btn.dataset.page === primary);
        }
      }
      $('#back').disabled = cursor <= 0;
      $('#forward').disabled = cursor >= history.length - 1;
    }

    const filterInput = $('#list-filter input'), filterClear = $('#list-filter-clear');
    function syncFilterClear() {
      if (filterClear) filterClear.hidden = !filterInput.value;
    }
    function updateFilter() {
      route.query = filterInput.value.trim();
      syncFilterClear();
      limit = route.limit = 100;
      main.scrollTop = 0;
      views.render();
    }
    filterInput.oninput = e => { if (!e.isComposing) updateFilter(); };
    filterInput.oncompositionend = updateFilter;
    filterInput.onkeydown = e => {
      if (e.key === 'Escape' && !e.isComposing) {
        e.preventDefault();
        if (!filterInput.value) return filterInput.blur();
        filterInput.value = '';
        updateFilter();
      }
    };
    if (filterClear) {
      filterClear.onclick = e => {
        e.stopPropagation();
        filterInput.value = '';
        updateFilter();
        filterInput.focus();
      };
    }

    function artistResources(page) {
      if (!artistTabs[page]) return [];
      return ['artist', 'artistStats', ...(page === 'artist' ? ['artistAlbums', 'similar'] : [page])];
    }

    const byTitle = new Intl.Collator('zh-CN', { numeric: true, sensitivity: 'base' });
    async function loadCatalog() {
      const view = catalog = { loading: true, songs: [], added: [], error: null };
      const active = () => !disposed && catalog === view;
      const entries = new Map();
      function collect(songs, refs = [], addedAt = 0) {
        const dates = new Map((refs || []).map(r => [String(r.id), Number(r.at || r.addTime) || 0]));
        for (const song of songs) {
          const id = String(song.id), date = dates.get(id) || addedAt;
          if (!entries.has(id) || entries.get(id).date < date) entries.set(id, { song, date });
        }
      }
      try {
        await music.initialized;
        if (!active()) return;
        let lists = [];
        try { lists = await library.destinations(); }
        catch (error) {
          if (!active()) return;
          view.error = error;
          collect(model.liked.items, model.liked.meta?.trackIds);
        }
        if (!active()) return;
        const albums = savedAlbums();
        let completed = 0;
        function progress() {
          view.status = '正在整理媒体库… ' + (++completed) + ' / ' + (lists.length + albums.length);
          if (resource(route?.page) === 'catalog') views.render();
        }
        for (const pl of lists) {
          if (!active()) return;
          progress();
          let page;
          try { page = await sdk.playlists.syncTracks(pl.id, next => { page = next; }); }
          catch (error) { view.error = error; }
          if (page) collect(page.songs, page.meta?.trackIds);
        }
        for (const saved of albums) {
          if (!active()) return;
          progress();
          try { collect((await sdk.albums.get(saved.id)).items, [], saved.addedAt); }
          catch (error) { view.error = error; }
        }
      } catch (error) { view.error = error; }
      if (!active()) return;
      const ordered = [...entries.values()].sort((a, b) => b.date - a.date);
      view.added = ordered.slice(0, 50).map(entry => entry.song);
      view.songs = ordered.map(entry => entry.song).sort((a, b) => byTitle.compare(a.name, b.name));
      view.loading = false;
      if (resource(route?.page) === 'catalog') views.render();
    }

    function visit(page, id = '', extra = null) {
      if (route) route.scroll = main.scrollTop;
      history.splice(++cursor);
      history.push({ page, id: String(id), scroll: 0, ...(extra || {}) });
      open(history[cursor]);
    }
    function travel(step) {
      if (!history[cursor + step]) return;
      route.scroll = main.scrollTop;
      open(history[cursor += step]);
    }

    function open(next) {
      const changed = route && (route.page !== next.page || route.id !== next.id);
      route = next;
      limit = next.limit || 100;
      batchMode = false;
      selectedIds.clear();
      stage.show(false);
      closeComments();
      if (changed && prefs.motion !== false && main.animate && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        main.animate([{ opacity: .5, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 190, easing: 'cubic-bezier(.2,.8,.2,1)' });
      }
      const { page, id } = next, key = resource(page);
      activeNav();
      $('#global-search').value = searches.includes(page) ? id : '';
      tools.syncClearButton();
      $('#list-filter').hidden = !filters[page];
      filterInput.value = next.query || '';
      syncFilterClear();
      filterInput.placeholder = page === 'cloud' ? '筛选歌名、艺人或文件名' : '筛选' + (filters[page] || '');
      main.scrollTop = 0;

      if (artistTabs[page]) {
        for (const name of artistResources(page)) Promise.resolve(library.open(name, id)).catch(notice);
      } else if (key === 'catalog') {
        if (!catalog || (!catalog.loading && catalog.error && !catalog.songs.length)) loadCatalog();
      } else if (page === 'liked') {
        if (!model.liked.loading) run(() => library.load('liked'));
      } else if (page === 'roaming') {
        const roamMode = next.roamMode || model.roaming?.meta?.mode || 'DEFAULT';
        next.roamMode = roamMode;
        if (!model.roaming || model.roaming.key !== roamMode || !model.roaming.loaded || model.roaming.error) {
          run(() => library.load('roaming', roamMode));
        }
      } else if (page === 'library') {
        for (const k of ['created', 'subscribed']) {
          if (!model[k].loaded && !model[k].loading) run(() => library.load(k));
        }
      } else if (!views.hideRecommendations() && !['queue', 'listening', 'recent'].includes(key) && model[key] &&
        (model[key].key !== (id || key) || !model[key].loaded || model[key].error ||
        (key === 'dailyPlus' && !window.NiceNCM._dailyPlus.isToday(model[key])))) {
        run(() => library.load(key, id || key));
      }
      if (page === 'home' && prefs.showQuick !== false && !model.daily.loaded && !model.daily.loading && !model.daily.error) {
        run(() => library.load('daily'));
      }
      if (page === 'explore' && model.toplists && !model.toplists.loaded && !model.toplists.loading && !model.toplists.error) {
        run(() => library.load('toplists'));
      }
      views.render();
      main.scrollTop = next.scroll;
    }

    function play(i, shuffle = false) {
      const song = tracks[i], options = { queue: tracks, source, shuffle };
      if (song && !leaving) return run(() => music.play(song, options));
    }

    function playQuick(i) {
      const qp = views.getQuickTracks();
      const song = qp[i];
      if (song && !leaving) return run(() => music.play(song, { queue: qp, source: 'youtube:quickPicks' }));
    }

    function albumOf(song) {
      const id = song && album(song).id;
      if (id > 0) visit('album', id);
      else visit(state.queue.length ? 'queue' : 'home');
    }

    main.ondblclick = e => {
      const button = e.target.closest('[data-select]');
      if (button) play(+button.dataset.select);
    };
    main.oncontextmenu = e => {
      const qp = e.target.closest('.ytm-qp-item');
      if (qp) {
        e.preventDefault();
        dialogs.menu(views.getQuickTracks()[+qp.dataset.quickIndex], { left: e.clientX, right: e.clientX + 200, top: e.clientY, bottom: e.clientY });
        return;
      }
      const row = e.target.closest('.row');
      if (!row) return;
      e.preventDefault();
      if (route.page === 'album') views.selectRow(row.dataset.index);
      dialogs.menu(tracks[+row.dataset.index], { left: e.clientX, right: e.clientX + 200, top: e.clientY, bottom: e.clientY });
    };
    main.onkeydown = e => {
      const button = e.target.closest('[data-select]');
      if (!button) return;
      const i = +button.dataset.select;
      if (e.key === 'Enter') { e.preventDefault(); play(i); }
      if (['ArrowUp', 'ArrowDown'].includes(e.key)) {
        e.preventDefault();
        const target = main.querySelector('[data-select="' + (i + (e.key === 'ArrowDown' ? 1 : -1)) + '"]');
        if (target) { views.selectRow(target.dataset.select); target.focus(); }
      }
    };

    list.oncontextmenu = e => {
      const row = e.target.closest('[data-queue]');
      if (!row) return;
      e.preventDefault();
      dialogs.menu(state.queue[+row.dataset.queue], row);
    };

    function syncModes() {
      for (const button of root.querySelectorAll('[data-mode]')) {
        const shuffle = button.dataset.mode === 'shuffle';
        const active = !!(shuffle ? state.shuffle : state.repeatOne);
        button.disabled = shuffle && !!state.dynamic;
        button.classList.toggle('active', active);
        button.setAttribute('aria-pressed', String(active));
      }
    }

    const seek = $('#seek'), elapsed = $('#elapsed'), total = $('#duration');
    const scrubber = $('.ytm-scrubber'), seekTip = $('#seek-tip');
    function fill(input, value) {
      if (Number(input.value) !== value) input.value = value;
      const percent = 100 * Number(input.value) / (Number(input.max) || 1);
      input.style.setProperty('--fill', percent + '%');
      if (input !== seek) input.setAttribute('aria-valuetext', Math.round(percent) + '%');
    }
    function paintTime(seconds, duration) {
      const current = Math.max(0, Math.min(seconds || 0, duration || Infinity));
      const now = time(current), end = time(duration);
      if (elapsed.textContent !== now || total.textContent !== end) {
        elapsed.textContent = now;
        if (total.textContent !== end) total.textContent = end;
        seek.setAttribute('aria-valuetext', now + ' / ' + end);
      }
    }
    function updateSeekTip(ratio) {
      if (!seekTip || seek.disabled) return;
      const max = Number(seek.max) || 0;
      if (!max) { seekTip.hidden = true; return; }
      const clamped = Math.max(0, Math.min(1, ratio));
      const width = scrubber?.clientWidth || innerWidth || 1;
      const px = Math.max(28, Math.min(width - 28, clamped * width));
      seekTip.textContent = time(clamped * max);
      seekTip.style.left = px + 'px';
      seekTip.hidden = false;
    }
    if (scrubber && seekTip) {
      scrubber.addEventListener('pointermove', e => {
        if (seek.disabled) { seekTip.hidden = true; return; }
        const rect = scrubber.getBoundingClientRect();
        if (!rect.width) return;
        updateSeekTip((e.clientX - rect.left) / rect.width);
      });
      scrubber.addEventListener('pointerleave', () => { if (!seeking) seekTip.hidden = true; });
    }
    function syncTime() {
      const { playback: audio, song, loading } = state;
      const duration = audio.duration || (song?.dt || song?.duration || 0) / 1000 || 0;
      const disabled = !duration || !!loading || !['playing', 'paused'].includes(audio.status);
      if (seek.disabled !== disabled) seek.disabled = disabled;
      if (disabled) { seeking = false; if (seekTip) seekTip.hidden = true; }
      if (seeking) return;
      if (Number(seek.max) !== (duration || 100)) seek.max = duration || 100;
      fill(seek, audio.current || 0);
      paintTime(audio.current, duration);
    }
    function syncFavorite() {
      const song = state.song, button = $('#favorite');
      const liked = !!song && model.likes.ids.has(String(song.id));
      button.disabled = !library.canLike(song);
      button.setAttribute('aria-pressed', String(liked));
      button.title = liked ? '取消喜欢' : '添加到喜欢的音乐';
      button.setAttribute('aria-label', button.title);
      $('#track-menu').disabled = !song;
      views.syncLikes();
      stage.syncLikes?.();
    }

    function sync(next, first = false) {
      const old = state;
      state = next;
      const { song, playback: audio, queue } = next;
      if (old.song !== song || old.playback.playId !== audio.playId) seeking = false;
      if (first || old.song !== song) {
        comments?.follow(song);
        syncFavorite();
        $('#cover-full .cover')?.remove();
        $('#cover-full').insertAdjacentHTML('afterbegin', cover(song ? songInfo(song, 128).coverUrl : ''));
        $('#now').innerHTML = '<button class="cut now-title" data-now-album title="前往当前专辑">' + esc(song?.name || '未在播放') + '</button>' +
          '<small class="cut">' + (song ? views.artistLinks(song) + (album(song).name ? ' • ' + views.albumLink(song) : '') : 'YouTube Music · NiceNCM') + '</small>';
        views.highlight();
      }
      if (first || old.playback.status !== audio.status || old.loading !== next.loading ||
        old.playback.pendingStatus !== audio.pendingStatus || old.playback.buffering !== audio.buffering) {
        const loading = next.loading || audio.status === 'loading';
        const playing = (audio.pendingStatus || audio.status) === 'playing';
        const button = $('#play');
        button.innerHTML = icon(loading || playing ? 'pause' : 'play');
        button.title = loading ? '取消播放' : playing ? '暂停' : '播放';
        button.setAttribute('aria-label', button.title);
        button.setAttribute('aria-busy', String(!!(loading || audio.pendingStatus || audio.buffering)));
        views.refreshCurrentRow();
      }
      if (old.queue !== queue && route?.page === 'queue') views.render();
      if (first || old.shuffle !== next.shuffle || old.repeatOne !== next.repeatOne || old.dynamic !== next.dynamic) syncModes();
      if (old.song !== song || old.queue !== queue || old.shuffle !== next.shuffle) queueView.draw(old.song !== song);
      if (audio.status === 'playing' && model.account?.userId) {
        try { if (historyStore().record(next) && ['home', 'recent'].includes(route?.page)) views.render(); } catch (_) {}
      }
      syncListeningOwner();
      reportView.update(next, !first && old.playback.status !== audio.status);
      app.classList.toggle('playing', audio.status === 'playing');
      syncTime();
      if (first || old.playback.volume !== audio.volume) {
        const volume = music.volume() ?? 0.7, mute = $('#mute');
        fill($('#volume'), volume);
        mute.innerHTML = icon(volume ? 'volume' : 'mute');
        mute.title = volume ? '静音' : '取消静音';
        mute.setAttribute('aria-label', mute.title);
        mute.setAttribute('aria-pressed', String(!volume));
      }
      if (!seeking) stage.sync(next);
    }

    function toggle() { return state.song ? run(player.toggle) : (tracks.length ? play(0) : playQuick(0)); }

    seek.oninput = function () {
      if (this.disabled) return;
      seeking = true;
      fill(this, +this.value);
      paintTime(+this.value, +this.max);
      updateSeekTip((+this.value) / (+this.max || 1));
      stage.preview?.(+this.value);
    };
    seek.onchange = function () {
      if (!seeking || this.disabled) return;
      seeking = false;
      if (seekTip) seekTip.hidden = true;
      const seconds = +this.value, handle = state.playback.playId, song = state.song;
      run(async () => {
        if (handle !== state.playback.playId || song !== state.song) return;
        try { await player.seek(seconds); }
        catch (error) { if (!disposed && !seeking) { syncTime(); stage.sync(state); } throw error; }
      });
    };
    seek.onpointercancel = () => { seeking = false; if (seekTip) seekTip.hidden = true; syncTime(); stage.sync(state); };
    $('#volume').oninput = function () { fill(this, this.value); run(() => music.setVolume(+this.value)); };
    $('.sound')?.addEventListener('wheel', e => {
      if (!e.deltaY) return;
      e.preventDefault();
      const cur = Number(music.volume?.() ?? $('#volume').value) || 0;
      const next = Math.max(0, Math.min(1, Math.round((cur + (e.deltaY < 0 ? 0.05 : -0.05)) * 100) / 100));
      fill($('#volume'), next);
      run(() => music.setVolume(next));
    }, { passive: false });
    main.onchange = e => {
      if (e.target.id !== 'cloud-sort' || route.page !== 'cloud') return;
      route.sort = e.target.value;
      updateFilter();
    };
    $('#add').onclick = () => dialogs.openPlaylistModal('create');

    app.addEventListener('click', event => {
      const b = event.target.closest('button') || event.target.closest('.with-art .song')?.querySelector('.song-play');
      if (!b || b.disabled || (comments && b.closest('#comments-panel'))) return;
      const d = b.dataset;
      if (d.plTab) {
        for (const tab of dialog.querySelectorAll('[data-pl-tab]')) tab.setAttribute('aria-pressed', String(tab.dataset.plTab === d.plTab));
        for (const panel of dialog.querySelectorAll('[data-pl-panel]')) panel.hidden = panel.dataset.plPanel !== d.plTab;
        dialog.querySelector('.ytm-modal-panel:not([hidden]) input')?.focus();
        return;
      }
      const keepDialogForValidation = ['save-playlist-edit', 'create-playlist', 'open'].includes(d.action) || b.id === 'ytm-copy-poster';
      if (dialog.open && dialog.contains(b) && !keepDialogForValidation) dialog.close();
      if (reportView.handleClick(b)) return;
      if (d.resumePlay !== undefined) return toggle();
      if (d.newList !== undefined) return dialogs.openPlaylistModal('create');
      if (d.pin) { tools.togglePin(d.pin); sidebar(); if (route?.page === 'playlist') views.render(); return; }
      if (d.shortcut) { tools.toggleShortcut(d.shortcut); sidebar(); views.render(); return; }
      if (d.clearRecent !== undefined) return dialogs.openClearRecentConfirm();
      if (d.clearOwner && d.clearOwner === owner) {
        try { historyStore().clear(); updateFilter(); notice('已清空最近播放'); }
        catch (_) { notice('无法清空本机播放记录'); }
        return;
      }
      if (d.refresh || b.id === 'refresh-library') {
        b.disabled = true;
        return run(async () => {
          try {
            if (!model.verified || !d.refresh || d.refresh === 'library') await library.refresh();
            if (disposed) return;
            const keys = d.refresh && d.refresh !== 'library' ? [d.refresh] : ['created', 'subscribed', 'liked'];
            await Promise.all(keys.map(key => library.load(key)));
            if (!d.refresh || d.refresh === 'library') {
              catalog = null;
              if (resource(route?.page) === 'catalog') loadCatalog();
              notice(keys.some(key => model[key].error) ? '部分歌单刷新失败，请稍后重试' : '已刷新账号和歌单');
            }
          } finally { b.disabled = false; }
        });
      }
      if (d.list) return run(() => library.load(d.list, d.list, true));
      if (d.openRoaming) return visit('roaming', '', { roamMode: d.openRoaming });
      if (d.roamingMode) {
        if (route?.page !== 'roaming') return;
        route.roamMode = d.roamingMode;
        return run(() => library.load('roaming', d.roamingMode));
      }
      if (d.page) return visit(d.page, d.id);
      if (d.nowAlbum !== undefined) return albumOf(state.song);
      if (d.quickPlay !== undefined) return playQuick(+d.quickPlay);
      if (d.quickMenu !== undefined) return dialogs.menu(views.getQuickTracks()[+d.quickMenu], b);
      if (d.quickLike !== undefined) {
        const song = views.getQuickTracks()[+d.quickLike];
        if (library.canLike(song)) return run(() => library.setLiked(song, !model.likes.ids.has(String(song.id))));
        return;
      }
      if (d.likeRow !== undefined) {
        const song = tracks[+d.likeRow];
        if (library.canLike(song)) return run(() => library.setLiked(song, !model.likes.ids.has(String(song.id))));
        return;
      }
      if (d.play !== undefined) {
        if (b.classList.contains('index')) {
          if (route.page === 'album') views.selectRow(+d.play);
          if (b.closest('.current')) return toggle();
        }
        if (route.page === 'queue' && b.closest('.row')) {
          const song = tracks[+d.play];
          if (song && !leaving) return run(() => music.play(song));
          return;
        }
        return play(+d.play);
      }
      if (d.shuffle !== undefined) return play(Math.floor(Math.random() * tracks.length), true);
      if (d.select !== undefined) return views.selectRow(+d.select);
      if (d.menu !== undefined) return dialogs.menu(tracks[+d.menu], b);
      if (d.expand !== undefined) return dialogs.article(model.album.meta.name, views.albumDescription(model.album.meta));
      if (d.expandPlaylist !== undefined) return dialogs.article(model.playlist.meta?.name || '歌单简介', String(model.playlist.meta?.description || '').trim());
      if (d.save !== undefined) return saveAlbum();
      if (d.share !== undefined) return copyLink('https://music.163.com/album?id=' + encodeURIComponent(route.id), '已复制专辑链接', '专辑链接');
      if (d.albumMenu !== undefined) return dialogs.openAlbumMenu(b);
      if (d.action === 'next') return run(() => player.insertNext(dialogs.getMenuSong()));
      if (d.action === 'comments') return comments?.open(dialogs.getMenuSong(), true);
      if (d.action === 'copy-song-link') {
        const song = dialogs.getMenuSong();
        if (song?.id > 0) return copyLink('https://music.163.com/song?id=' + encodeURIComponent(song.id), '已复制歌曲链接', '歌曲链接');
        return;
      }
      if (d.action === 'like') {
        const song = dialogs.getMenuSong();
        return run(() => library.setLiked(song, !model.likes.ids.has(String(song.id))));
      }
      if (d.action === 'add-to-playlist') return run(async () => {
        const song = dialogs.getMenuSong();
        const anchor = dialogs.getMenuAnchor();
        if (!song) return;
        const lists = (await library.destinations()).filter(p => Number(p.specialType) !== 5);
        if (!lists.length) return notice('暂无可用的自建歌单');
        const items = lists.map(p => '<button data-pick-playlist="' + esc(p.id) + '">' + esc(p.name) + '</button>').join('');
        dialogs.popup('<strong class="cut">保存到歌单</strong>' + items + '<hr><button class="subtle" data-action="cancel">取消</button>', anchor);
      });
      if (d.pickPlaylist) return run(async () => {
        const song = dialogs.getMenuSong();
        if (!song) return;
        await library.editTrack({ id: d.pickPlaylist }, song, true);
        notice('已保存到歌单');
      });
      if (d.action === 'remove-from-playlist') return run(async () => {
        const song = dialogs.getMenuSong();
        if (!song || route?.page !== 'playlist') return;
        await library.editTrack({ id: route.id }, song, false);
        notice('已从歌单移出');
      });
      if (d.action === 'delete-cloud') return dialogs.openDeleteCloudConfirm([dialogs.getMenuSong()]);
      if (d.action === 'confirm-delete-cloud') return run(async () => {
        const targets = dialogs.getPendingCloudSongs();
        if (!targets.length) return;
        await library.deleteCloudSongs(targets);
        selectedIds.clear();
        notice('已从音乐网盘删除 ' + targets.length + ' 首歌曲');
      });
      if (d.editPlaylist !== undefined) return dialogs.openEditPlaylistModal(model.playlist.meta);
      if (d.action === 'save-playlist-edit') {
        const input = dialog.querySelector('#ytm-edit-pl-name');
        const name = input?.value.trim();
        const description = dialog.querySelector('#ytm-edit-pl-desc')?.value.trim() || '';
        if (!name) { input?.focus(); return notice('请输入歌单标题'); }
        if (dialog.open) dialog.close();
        return run(async () => {
          const id = model.playlist.meta?.id || route?.id;
          if (!id) return;
          await library.updatePlaylist(id, { name, description });
          notice('已更新歌单信息');
        });
      }
      if (d.batchToggle !== undefined) {
        batchMode = !batchMode;
        selectedIds.clear();
        views.render();
        return;
      }
      if (d.batchPick !== undefined) {
        const song = tracks[+d.batchPick];
        if (!song) return;
        const sid = String(song.id);
        if (selectedIds.has(sid)) selectedIds.delete(sid);
        else selectedIds.add(sid);
        views.render();
        return;
      }
      if (d.batchAll !== undefined) {
        if (selectedIds.size === tracks.length) selectedIds.clear();
        else for (const s of tracks) selectedIds.add(String(s.id));
        views.render();
        return;
      }
      if (d.batchNext !== undefined) return run(async () => {
        const chosen = tracks.filter(s => selectedIds.has(String(s.id)));
        if (!chosen.length) return;
        for (let i = chosen.length - 1; i >= 0; i--) await player.insertNext(chosen[i]);
        batchMode = false;
        selectedIds.clear();
        views.render();
        notice('已将 ' + chosen.length + ' 首歌曲加入下一首播放');
      });
      if (d.batchAdd !== undefined) return run(async () => {
        const chosen = tracks.filter(s => selectedIds.has(String(s.id)) && !s.localPath);
        if (!chosen.length) return notice('所选歌曲中没有可保存到歌单的在线歌曲');
        const lists = (await library.destinations()).filter(p => Number(p.specialType) !== 5);
        if (!lists.length) return notice('暂无可用的自建歌单');
        const items = lists.map(p => '<button data-batch-pick-playlist="' + esc(p.id) + '">' + esc(p.name) + '</button>').join('');
        dialogs.popup('<strong class="cut">批量保存到歌单（' + chosen.length + ' 首）</strong>' + items + '<hr><button class="subtle" data-action="cancel">取消</button>', b);
      });
      if (d.batchPickPlaylist) return run(async () => {
        const chosen = tracks.filter(s => selectedIds.has(String(s.id)) && !s.localPath);
        if (!chosen.length) return;
        await library.editTracks({ id: d.batchPickPlaylist }, chosen, true);
        batchMode = false;
        selectedIds.clear();
        views.render();
        notice('已将 ' + chosen.length + ' 首歌曲保存到歌单');
      });
      if (d.batchRemove !== undefined) return run(async () => {
        const chosen = tracks.filter(s => selectedIds.has(String(s.id)) && !s.localPath);
        if (!chosen.length || route?.page !== 'playlist') return;
        await library.editTracks({ id: route.id }, chosen, false);
        batchMode = false;
        selectedIds.clear();
        views.render();
        notice('已从歌单移出 ' + chosen.length + ' 首歌曲');
      });
      if (d.batchDeleteCloud !== undefined) {
        const chosen = tracks.filter(s => selectedIds.has(String(s.id)) && !s.localPath);
        if (!chosen.length) return;
        return dialogs.openDeleteCloudConfirm(chosen);
      }
      if (d.about !== undefined) return dialogs.article(model.artist.meta.name, model.artist.meta.briefDesc);
      if (d.hot !== undefined) { route.showHot = !route.showHot; views.render(); return; }
      if (d.artistLoad) {
        const name = d.artistLoad, id = route.id;
        return run(() => library.load(name, id, !!model[name].more));
      }
      if (d.followArtist !== undefined) {
        const id = route.id;
        if (pendingFollows.has(id)) return;
        pendingFollows.add(id);
        views.render();
        return run(async () => {
          try { await library.setFollowed(id, d.followArtist === '1'); }
          finally {
            pendingFollows.delete(id);
            if (artistTabs[route.page] && route.id === id) views.render();
          }
        });
      }
      if (d.subscribePlaylist !== undefined) return run(async () => {
        const next = d.subscribePlaylist === '1';
        const id = route.id;
        await library.setPlaylistSubscribed(model.playlist.meta || { id }, next);
        if (!next) { tools.togglePin(id, true); sidebar(); }
        notice(next ? '已收藏歌单' : '已取消收藏歌单');
      });
      if (d.deletePlaylist !== undefined) return dialogs.openDeletePlaylistConfirm(model.playlist.meta);
      if (d.action === 'confirm-delete-playlist') return run(async () => {
        const id = model.playlist.meta?.id || route?.id;
        if (!id) return;
        await library.removePlaylist(id);
        tools.togglePin(String(id), true);
        sidebar();
        notice('已删除歌单');
        visit('library');
      });
      if (d.action === 'create-playlist') {
        const input = dialog.querySelector('#ytm-new-pl');
        const name = input?.value.trim();
        const privacy = !!dialog.querySelector('#ytm-new-pl-priv')?.checked;
        if (!name) { input?.focus(); return notice('请输入歌单标题'); }
        if (dialog.open) dialog.close();
        return run(async () => {
          const created = await library.createPlaylist(name, { privacy });
          notice('已创建歌单「' + (created?.name || name) + '」');
          if (created?.id) visit('playlist', created.id);
        });
      }
      if (d.action === 'open') {
        const input = dialog.querySelector('#ytm-open-pl') || dialog.querySelector('input');
        const raw = input?.value.trim() || '';
        const id = raw.match(/(?:^|[?&]id=|playlist\/)([1-9]\d*)(?:$|[&#/?])/);
        if (!id) { input?.focus(); return notice('请输入有效的歌单 ID 或链接'); }
        if (dialog.open) dialog.close();
        return visit('playlist', id[1]);
      }
      if (d.queue !== undefined) {
        const song = state.queue[+d.queue];
        return run(() => music.play(song));
      }
      if (d.mode === 'shuffle') return run(() => player.setShuffle(!state.shuffle));
      if (d.mode === 'repeat') return run(() => player.setRepeatOne(!state.repeatOne));
      if (d.swap !== undefined) return run(() => library.load('dailyPlus'));
      if (d.retry !== undefined && resource(route.page) === 'catalog') {
        run(async () => { if (!model.verified && library.refresh) await library.refresh(); loadCatalog(); views.render(); });
        return;
      }
      if (d.retry !== undefined) return run(async () => {
        if (!model.verified && library.refresh) await library.refresh();
        const key = resource(route.page);
        const targetKey = route.page === 'roaming' ? (route.roamMode || 'DEFAULT') : (route.id || key);
        return library.load(key, targetKey);
      });
      if (d.more !== undefined) {
        const key = resource(route.page);
        limit += 100;
        route.limit = limit;
        const targetKey = route.page === 'roaming' ? (route.roamMode || 'DEFAULT') : (route.id || key);
        if (model[key]?.more && Number(d.count) < limit) run(() => library.load(key, targetKey, true));
        views.render();
        return;
      }
      switch (b.id) {
        case 'menu-toggle': {
          const collapsed = app.classList.toggle('collapsed');
          tools.writeCollapsed(collapsed);
          if (collapsed) app.style.removeProperty('--sidebar');
          else if (Number.isFinite(prefs.sidebarWidth)) app.style.setProperty('--sidebar', 'min(' + prefs.sidebarWidth + 'px,32vw)');
          return;
        }
        case 'back': return travel(-1);
        case 'forward': return travel(1);
        case 'favorite': {
          const song = state.song;
          if (library.canLike(song)) return run(() => library.setLiked(song, !model.likes.ids.has(String(song.id))));
          return;
        }
        case 'track-menu': return state.song && dialogs.menu(state.song, b);
        case 'qp-prev':
        case 'qp-next': {
          const strip = $('.ytm-quick-picks');
          if (!strip) return;
          const step = Math.max(300, Math.round(strip.clientWidth * 0.72));
          strip.scrollBy({ left: b.id === 'qp-prev' ? -step : step, behavior: prefs.motion !== false ? 'smooth' : 'auto' });
          return;
        }
        case 'cover-full':
        case 'expand-player':
          return stage.show(!stage.visible, undefined, b);
        case 'prev': return run(() => player.previous());
        case 'play': return toggle();
        case 'next': return run(() => player.next());
        case 'mute': return run(music.toggleMute);
        case 'lyrics':
          return stage.visible && stage.tab === 'lyrics' ? stage.show(false) : stage.show(true, 'lyrics', b);
        case 'queue':
          if (!(stage.visible && stage.tab === 'queue')) closeComments();
          return stage.visible && stage.tab === 'queue' ? stage.show(false) : stage.show(true, 'queue', b);
        case 'stage-min':
        case 'min': return run(controls.minimize);
        case 'stage-max':
        case 'max': return run(() => frame.toggleMaximize());
        case 'stage-quit':
        case 'quit': return run(() => music.close());
      }
    });

    async function switchMode(mode) {
      const allowed = mode === 'original' || (window.NiceNCM?.themes?.list?.() || ['spotify', 'apple', 'youtube']).includes(mode);
      if (leaving || !allowed || mode === 'youtube') return;
      entry.disabled = leaving = true;
      try { await music.leave(() => window.NiceNCM.ui.setMode(mode), { switching: true }); }
      catch (error) { notice(error); }
      finally { entry.disabled = leaving = false; }
    }
    entry.addEventListener('nicencm-return-original', () => switchMode('original'));
    entry.addEventListener('nicencm-switch-theme', e => switchMode(e.detail));

    function keydown(e) {
      const sc = window.NiceNCM?._appShortcuts;
      if (e.isComposing || e.defaultPrevented || sc?.isCapturing?.()) return;
      const isReturn = sc ? sc.matches('returnOriginal', e) : (e.ctrlKey && e.shiftKey && e.code === 'KeyO');
      if (isReturn) { e.preventDefault(); return switchMode('original'); }
      if (dialog.open || $('#comment-confirm')?.open) return;
      if (e.key === 'Escape') {
        if (!$('#comments-panel').hidden) { e.preventDefault(); return comments.close(true); }
        if (stage.fullscreen()) return stage.toggleFullscreen();
        if (stage.visible) return stage.show(false);
        if (batchMode) { batchMode = false; selectedIds.clear(); views.render(); return; }
        return;
      }
      if (e.key === 'F11' && !e.repeat) { e.preventDefault(); return stage.toggleFullscreen(); }
      const target = e.composedPath()[0];
      const inField = target?.matches?.('input,textarea,select');
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.code === 'KeyK') {
        e.preventDefault();
        if (stage.visible) stage.show(false);
        return tools.focusSearch();
      }
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.code === 'KeyF' && !stage.visible && !$('#list-filter').hidden) {
        e.preventDefault();
        filterInput.focus();
        filterInput.select?.();
        return;
      }
      if (inField) return;
      if (e.key === '/' && !e.ctrlKey && !e.altKey && !e.metaKey && !stage.visible) {
        e.preventDefault();
        return tools.focusSearch();
      }
      if (e.code === 'Space' && target?.closest?.('#comments-panel button,#now button,#queue-panel button')) return;
      if (e.code === 'Space' && !stage.visible && target?.matches?.('button:focus-visible')) return;
      if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) toggle(); return; }
      if (!e.ctrlKey && !e.altKey && !e.metaKey && !e.shiftKey && e.code === 'KeyM' && !e.repeat) {
        e.preventDefault();
        return run(music.toggleMute);
      }
      if (e.shiftKey && !e.ctrlKey && !e.altKey && !e.metaKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight') && !seek.disabled) {
        e.preventDefault();
        const dur = Number(seek.max) || 0;
        const cur = state.playback?.current || 0;
        const targetPos = Math.max(0, Math.min(dur, cur + (e.key === 'ArrowRight' ? 5 : -5)));
        return run(() => player.seek(targetPos));
      }
      if (e.altKey && !e.ctrlKey && !e.shiftKey && !e.metaKey && e.key === 'ArrowLeft') { e.preventDefault(); return travel(-1); }
      if (e.altKey && !e.ctrlKey && !e.shiftKey && !e.metaKey && e.key === 'ArrowRight') { e.preventDefault(); return travel(1); }
      const isPrev = sc ? sc.matches('prevTrack', e) : (e.ctrlKey && !e.altKey && !e.shiftKey && !e.metaKey && e.key === 'ArrowLeft');
      const isNext = sc ? sc.matches('nextTrack', e) : (e.ctrlKey && !e.altKey && !e.shiftKey && !e.metaKey && e.key === 'ArrowRight');
      if (isPrev && !e.repeat) { e.preventDefault(); return run(() => player.previous({ restartCurrent: false })); }
      if (isNext && !e.repeat) { e.preventDefault(); return run(() => player.next()); }
    }

    const clearDrag = () => { drag = null; };
    window.addEventListener('mouseup', clearDrag);
    window.addEventListener('blur', clearDrag);
    for (const bar of root.querySelectorAll('[data-window-drag]')) {
      bar.onmousedown = e => { drag = !stage.fullscreen() && e.button === 0 && !e.target.closest('button,label,input,form') ? e : null; };
      bar.onmousemove = e => {
        if (drag && e.buttons === 1 && Math.hypot(e.clientX - drag.clientX, e.clientY - drag.clientY) > 5) {
          drag = null;
          run(controls.drag);
        }
      };
      bar.ondblclick = e => { if (!stage.fullscreen() && !e.target.closest('button,label,input,form')) run(() => frame.toggleMaximize()); };
    }
    for (const y of ['top', '', 'bottom']) {
      for (const x of ['left', '', 'right']) {
        if (!x && !y) continue;
        const grip = document.createElement('div');
        grip.className = 'grip';
        const edgeCursor = (y === 'top' ? 'n' : y ? 's' : '') + (x === 'left' ? 'w' : x ? 'e' : '');
        grip.style.cssText = (y || 'top') + ':0;' + (x || 'left') + ':0;width:' + (x ? '6px' : '100%') + ';height:' + (y ? '6px' : '100%') + ';cursor:' + edgeCursor + '-resize';
        grip.onmousedown = e => { if (!e.button) { e.preventDefault(); run(() => controls.resize(y + x)); } };
        $('#grips').append(grip);
      }
    }

    const corners = controls.watchWindowCorners?.();
    const frame = controls.observeState(v => {
      corners?.update(v);
      $('#grips').hidden = v.maximized || v.fullscreen;
      const maxLabel = v.maximized ? '还原窗口' : '最大化';
      for (const id of ['#max', '#stage-max']) {
        const btn = $(id);
        if (btn) { btn.title = maxLabel; btn.setAttribute('aria-label', maxLabel); }
      }
    });

    const local = () => visit('queue');
    window.addEventListener('keydown', keydown);
    window.addEventListener('nicencm:localmusic', local);
    if (scheme.addEventListener) scheme.addEventListener('change', appearance);
    else scheme.addListener(appearance);

    const reportTimer = setInterval(() => {
      syncListeningOwner();
      const snap = player.getState();
      reportView.update(snap, snap.playback.status === 'playing');
    }, 15000);

    const releases = [
      theme.settings.subscribe(appearance),
      ...(typeof window.NiceNCM?.on === 'function' ? [window.NiceNCM.on('system-theme:changed', appearance)] : []),
      player.subscribe(sync),
      music.onError(notice),
      library.subscribe((next, patch) => {
        const accountChanged = next.account?.userId !== model.account?.userId;
        const likesChanged = next.likes.ids !== model.likes.ids;
        model = next;
        if (accountChanged) {
          comments?.reset();
          if (stage.visible && stage.tab === 'queue') stage.show(false);
        }
        if ('verified' in patch || accountChanged) comments?.syncAccount();
        if (accountChanged) { syncListeningOwner(); tools.reset(); }
        if (accountChanged || likesChanged || patch.likes || patch.verified) syncFavorite();
        if (likesChanged && route?.page === 'listening' && reportView.isMemories()) reportView.draw();
        if (accountChanged && catalog) {
          catalog = null;
          if (resource(route?.page) === 'catalog') { loadCatalog(); views.render(); }
        }
        if (patch.verified && ((next.created.error && !next.created.loading) || (next.subscribed.error && !next.subscribed.loading))) {
          run(() => Promise.all(['created', 'subscribed'].map(k => library.load(k))));
        }
        if (patch.created || patch.subscribed || patch.liked || 'account' in patch) sidebar();
        const homeChanged = route?.page === 'home' &&
          ((prefs.showCreated && patch.created) || (prefs.showSubscribed && patch.subscribed) || (prefs.showQuick !== false && (patch.daily || patch.liked)));
        const exploreChanged = route?.page === 'explore' && patch.toplists;
        const libChanged = route?.page === 'library' && (patch.created || patch.subscribed || patch.liked);
        if (route && (accountChanged || homeChanged || exploreChanged || libChanged || patch[resource(route.page)] || artistResources(route.page).some(name => patch[name]))) {
          views.render();
        }
      })
    ];

    appearance();
    sync(state, true);
    main.innerHTML = '<p class="empty">正在打开 YouTube Music…</p>';
    run(async () => {
      await music.initialized;
      if (disposed) return;
      if (!route) visit('home');
      const initial = ['created', 'subscribed'];
      if (model.verified && (model.liked.loaded || resource(route?.page) === 'liked')) initial.push('liked');
      await Promise.all(initial.map(k => library.load(k)));
    });

    return () => {
      disposed = true;
      clearTimeout(timer);
      clearInterval(reportTimer);
      reportView.dispose();
      views.dispose?.();
      tools.dispose();
      comments?.dispose();
      window.removeEventListener('keydown', keydown);
      window.removeEventListener('mouseup', clearDrag);
      window.removeEventListener('blur', clearDrag);
      window.removeEventListener('nicencm:localmusic', local);
      if (scheme.removeEventListener) scheme.removeEventListener('change', appearance);
      else scheme.removeListener(appearance);
      stage.dispose();
      queueView.dispose();
      frame.dispose();
      corners?.dispose();
      for (const release of releases) release();
    };
  }

  return { name: 'YouTube Music', fields, mount };
})();
