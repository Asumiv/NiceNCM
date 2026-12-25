plugin.onLoad(() => {
  const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[ch]));

  plugin.themes.register({
    id: 'theme-demo-minimal',
    name: 'Minimal Studio',
    description: '第三方极简主题示例（ThemeDemo）',
    apiVersion: plugin.sdk?.version ?? window.NiceNCM?.sdkVersion,
    fields: {
      appearance: {
        type: 'select',
        label: '外观',
        default: 'dark',
        options: { dark: '深色', light: '浅色' }
      },
      accent: {
        type: 'select',
        label: '强调色',
        default: 'violet',
        options: { violet: '极光紫', blue: '深空蓝', green: '翡翠绿', rose: '珊瑚红' }
      }
    },
    mount({ root, sdk, music, theme }) {
      const { player, library } = music;
      const { artists, songInfo, time } = sdk.presentation;
      const accentMap = { violet: '#9d7bff', blue: '#4aa8ff', green: '#2bd97c', rose: '#ff5c7c' };

      root.innerHTML = `<style>
        :host { position:fixed; inset:0; z-index:2147483646; display:block; }
        * { box-sizing:border-box; }
        .td-app {
          --bg:#111216; --panel:#191b22; --ink:#f4f5f8; --sub:#9aa0ae; --line:rgba(255,255,255,.08); --accent:#9d7bff;
          display:grid; grid-template-rows:52px minmax(0,1fr) 76px; height:100vh;
          background:var(--bg); color:var(--ink); font:14px/1.5 "Segoe UI","Microsoft YaHei UI",sans-serif;
        }
        .td-app.light { --bg:#f5f6fa; --panel:#ffffff; --ink:#191c24; --sub:#666d7c; --line:rgba(0,0,0,.08); }
        .td-top { display:flex; align-items:center; justify-content:space-between; padding:0 20px; border-bottom:1px solid var(--line); }
        .td-top strong { font-size:15px; letter-spacing:-.02em; }
        .td-top-actions { display:flex; align-items:center; gap:8px; }
        button { font:inherit; color:inherit; border:0; background:none; cursor:pointer; border-radius:999px; }
        .td-btn { padding:6px 14px; background:var(--panel); border:1px solid var(--line); font-size:12.5px; font-weight:600; }
        .td-btn:hover { border-color:var(--accent); color:var(--accent); }
        .td-main { overflow:auto; padding:24px 28px; display:grid; grid-template-columns:minmax(0,1.4fr) minmax(240px,.8fr); gap:20px; align-content:start; }
        .td-card { background:var(--panel); border:1px solid var(--line); border-radius:16px; padding:18px 20px; }
        .td-card h2 { margin:0 0 12px; font-size:16px; }
        .td-row { display:flex; align-items:center; gap:12px; width:100%; padding:8px 10px; border-radius:10px; text-align:left; }
        .td-row:hover { background:rgba(128,128,140,.12); }
        .td-row img { width:38px; height:38px; border-radius:7px; object-fit:cover; background:var(--line); flex:none; }
        .td-meta { min-width:0; flex:1; }
        .td-meta b,.td-meta small { display:block; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
        .td-meta small { color:var(--sub); font-size:12px; }
        .td-stat { font-size:28px; font-weight:800; color:var(--accent); margin:4px 0 8px; }
        .td-foot { display:flex; align-items:center; justify-content:space-between; gap:16px; padding:0 24px; border-top:1px solid var(--line); background:var(--panel); }
        .td-now { min-width:0; flex:1; }
        .td-now b,.td-now small { display:block; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
        .td-now small { color:var(--sub); font-size:12px; }
        .td-controls { display:flex; align-items:center; gap:8px; }
        .td-play { padding:8px 18px; background:var(--accent); color:#fff; font-weight:700; }
      </style>
      <div class="td-app">
        <header class="td-top">
          <strong>Minimal Studio · ThemeDemo</strong>
          <div class="td-top-actions">
            <button type="button" class="td-btn" id="td-entry" title="NiceNCM"></button>
            <button type="button" class="td-btn" id="td-original">切回原版</button>
          </div>
        </header>
        <main class="td-main">
          <section class="td-card">
            <h2>我喜欢的音乐</h2>
            <div id="td-tracks"><small style="color:var(--sub)">正在读取曲库…</small></div>
          </section>
          <section class="td-card">
            <h2>本月聆听概览（SDK 只读统计）</h2>
            <div class="td-stat" id="td-minutes">0 分钟</div>
            <small id="td-recent-count" style="color:var(--sub)">本机最近播放：0 首</small>
          </section>
        </main>
        <footer class="td-foot">
          <div class="td-now"><b id="td-title">未在播放</b><small id="td-artist">选择左侧歌曲开始播放</small></div>
          <div class="td-controls">
            <button type="button" class="td-btn" id="td-prev">上一首</button>
            <button type="button" class="td-play" id="td-toggle">播放</button>
            <button type="button" class="td-btn" id="td-next">下一首</button>
          </div>
        </footer>
      </div>`;

      const appEl = root.querySelector('.td-app');
      const $ = sel => root.querySelector(sel);
      let disposed = false;

      function applySettings(prefs) {
        appEl.classList.toggle('light', prefs.appearance === 'light');
        appEl.style.setProperty('--accent', accentMap[prefs.accent] || accentMap.violet);
      }

      function renderLibrary(model) {
        const items = (model.liked?.items || []).slice(0, 20);
        const listEl = $('#td-tracks');
        listEl.innerHTML = items.length ? items.map((song, idx) => {
          const pic = songInfo(song, 100).coverUrl;
          return '<button type="button" class="td-row" data-idx="' + idx + '">' +
            (pic ? '<img src="' + esc(pic) + '" alt="" referrerpolicy="no-referrer">' : '') +
            '<span class="td-meta"><b>' + esc(song.name) + '</b><small>' + esc(artists(song)) + '</small></span>' +
            '<small style="color:var(--sub)">' + time((song.dt || 0) / 1000) + '</small></button>';
        }).join('') : '<small style="color:var(--sub)">登录后即可显示喜欢的音乐</small>';

        const ownerId = model.account?.userId || 'guest';
        const period = sdk.listening.open(ownerId).period('month', new Date());
        $('#td-minutes').textContent = Math.floor(period.ms / 60000) + ' 分钟';
        $('#td-recent-count').textContent = '本机最近播放：' + sdk.recentTracks.list(ownerId).length + ' 首';
      }

      function renderPlayer(st) {
        $('#td-title').textContent = st.song ? st.song.name : '未在播放';
        $('#td-artist').textContent = st.song ? artists(st.song) : '选择左侧歌曲开始播放';
        $('#td-toggle').textContent = st.playback.status === 'playing' ? '暂停' : '播放';
      }

      $('#td-tracks').onclick = event => {
        const btn = event.target.closest('[data-idx]');
        if (!btn) return;
        const items = library.getState().liked?.items || [];
        const song = items[Number(btn.dataset.idx)];
        if (song) music.play(song, { queue: items, source: 'liked' });
      };
      $('#td-prev').onclick = () => player.previous();
      $('#td-toggle').onclick = () => player.toggle();
      $('#td-next').onclick = () => player.next();
      $('#td-original').onclick = () => music.leave(() => window.NiceNCM.ui.setMode('original'), { switching: true });

      applySettings(theme.settings.get());
      renderLibrary(library.getState());
      renderPlayer(player.getState());

      const unsubs = [
        theme.settings.subscribe(applySettings),
        library.subscribe(next => { if (!disposed) renderLibrary(next); }),
        player.subscribe(next => { if (!disposed) renderPlayer(next); })
      ];
      music.initialized.then(() => { if (!disposed) library.load('liked'); }).catch(() => {});

      return () => {
        disposed = true;
        unsubs.forEach(fn => fn());
      };
    }
  });
});
