function createAppleReport({
  root, main, dialog, esc, icon, artwork, songInfo,
  getModel, getState, getRecent, getAccent, isDark, isActive, isRecording,
  onPlayTrack, onOpenArtist, onClearError
}) {
  const periodNames = { week: '周', month: '月', year: '年' };
  const dateLabel = key => Number(key.slice(5, 7)) + ' 月 ' + Number(key.slice(8)) + ' 日';
  const pad = n => String(n).padStart(2, '0');
  const palettes = [
    ['#fa233b', '#ff6b7a'],
    ['#007aff', '#5ac8fa'],
    ['#af52de', '#ff6482'],
    ['#ff6b35', '#ff9f0a'],
    ['#30b0c7', '#34c759'],
    ['#5856d6', '#bf5af2']
  ];
  const shareSvg = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 15V4m0 0-4 4m4-4 4 4M5 13v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5"/></svg>';
  const flameSvg = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3c.6 3.2-2.6 4.9-2.6 8.1a3.4 3.4 0 0 0 6.8.3c0-2-.9-3.6-1.9-5 2.7 1.3 4.7 4 4.7 7.1a7 7 0 1 1-14 0c0-4.3 3.1-7.8 7-10.5Z"/></svg>';
  const sparkSvg = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l2.2 5.6L20 11l-5.8 2.4L12 19l-2.2-5.6L4 11l5.8-2.4Z"/></svg>';

  let store = null, owner = null;
  let reportKind = 'month', reportPage = 'overview', reportAnchor = new Date();
  let reportDay = 0, reportTab = 'tracks', trackPage = 0;
  let lastData = null, lastLabel = '', lastDaily = false;

  function shortDuration(ms) {
    const minutes = Math.floor(ms / 60000);
    if (minutes < 1) return Math.floor(ms / 1000) + ' 秒';
    return (minutes >= 60 ? Math.floor(minutes / 60) + ' 小时 ' : '') + minutes % 60 + ' 分';
  }

  function compactDuration(ms) {
    if (!ms) return '—';
    const minutes = Math.floor(ms / 60000);
    if (minutes < 1) return Math.floor(ms / 1000) + ' 秒';
    if (minutes >= 60) {
      const h = Math.floor(minutes / 60), m = minutes % 60;
      return m ? h + 'h ' + m + 'm' : h + ' 小时';
    }
    return minutes + ' 分钟';
  }

  function hashText(str) {
    let h = 2166136261;
    const s = String(str || '');
    for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
    return Math.abs(h);
  }

  function buildArtIndex() {
    const bySong = new Map(), byArtist = new Map();
    const indexSong = song => {
      if (!song) return;
      const url = (typeof songInfo === 'function' ? songInfo(song, 300)?.coverUrl : '') ||
        song.al?.picUrl || song.album?.picUrl || song.picUrl || '';
      if (!url) return;
      const id = String(song.id ?? '');
      if (id && !bySong.has(id)) bySong.set(id, url);
      for (const a of song.ar || song.artists || []) {
        const name = String(a?.name || '').trim();
        if (name && !byArtist.has(name)) byArtist.set(name, url);
      }
    };
    try {
      const st = getState?.();
      if (st?.song) indexSong(st.song);
      if (Array.isArray(st?.queue)) st.queue.forEach(indexSong);
    } catch (_) {}
    try {
      const rec = getRecent?.();
      if (Array.isArray(rec)) rec.forEach(indexSong);
    } catch (_) {}
    try {
      const m = getModel?.();
      for (const key of ['liked', 'playlist', 'album', 'cloud']) {
        const items = m?.[key]?.items;
        if (Array.isArray(items)) items.forEach(indexSong);
      }
    } catch (_) {}
    return { bySong, byArtist };
  }

  function resolveCover(item, artIndex, kind = 'track', size = 240) {
    const raw = item?.pic ||
      (kind === 'artist'
        ? artIndex.byArtist.get(item?.name)
        : artIndex.bySong.get(String(item?.id ?? '')) || artIndex.byArtist.get(item?.artists?.[0])) || '';
    if (!raw) return '';
    return typeof artwork === 'function' ? artwork(raw, size) : raw;
  }

  function artTile(url, label, kind = 'track', cls = '') {
    const isArtist = kind === 'artist';
    if (url) {
      return '<span class="am-rp-art' + (isArtist ? ' is-artist' : '') + (cls ? ' ' + cls : '') + '">' +
        '<img loading="lazy" referrerpolicy="no-referrer" src="' + esc(url) + '" alt=""></span>';
    }
    const [c1, c2] = palettes[hashText(label) % palettes.length];
    const initial = String(label || '♪').trim().slice(0, 1).toUpperCase();
    return '<span class="am-rp-art is-fallback' + (isArtist ? ' is-artist' : '') + (cls ? ' ' + cls : '') +
      '" style="--tile-a:' + c1 + ';--tile-b:' + c2 + '">' +
      (isArtist ? '<span class="am-rp-initial" aria-hidden="true">' + esc(initial) + '</span>' : icon('music')) + '</span>';
  }

  function segButtons(options, active, cls = '') {
    return '<div class="am-seg' + (cls ? ' ' + cls : '') + '">' + Object.entries(options).map(([id, text]) =>
      '<button data-report="' + id + '" aria-pressed="' + (id === active) + '">' + text + '</button>').join('') + '</div>';
  }

  function moveReport(direction) {
    const api = window.NiceNCM?._listening;
    if (!api) return;
    const date = api.bounds(reportKind, reportAnchor).start;
    if (reportKind === 'week') date.setDate(date.getDate() + direction * 7);
    if (reportKind === 'month') date.setMonth(date.getMonth() + direction);
    if (reportKind === 'year') date.setFullYear(date.getFullYear() + direction);
    reportAnchor = date;
  }

  function smoothCurvePath(pts, baseline = 114) {
    if (!pts.length) return '';
    if (pts.length === 1) return 'M' + pts[0][0].toFixed(1) + ',' + pts[0][1].toFixed(1);
    let d = 'M' + pts[0][0].toFixed(1) + ',' + pts[0][1].toFixed(1);
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[Math.max(0, i - 1)];
      const p1 = pts[i];
      const p2 = pts[i + 1];
      const p3 = pts[Math.min(pts.length - 1, i + 2)];
      const cp1x = p1[0] + (p2[0] - p0[0]) / 6;
      const cp1y = Math.min(baseline, Math.max(10, p1[1] + (p2[1] - p0[1]) / 6));
      const cp2x = p2[0] - (p3[0] - p1[0]) / 6;
      const cp2y = Math.min(baseline, Math.max(10, p2[1] - (p3[1] - p1[1]) / 6));
      d += ' C' + cp1x.toFixed(1) + ',' + cp1y.toFixed(1) + ' ' +
        cp2x.toFixed(1) + ',' + cp2y.toFixed(1) + ' ' +
        p2[0].toFixed(1) + ',' + p2[1].toFixed(1);
    }
    return d;
  }

  function hourSlotLabel(hour) {
    if (hour >= 0 && hour < 6) return '深夜听歌高峰';
    if (hour < 12) return '晨间听歌高峰';
    if (hour < 18) return '午后听歌高峰';
    return '晚间听歌高峰';
  }

  function graph(data, today) {
    const last = data.dates.findIndex(key => key > today);
    const count = last < 0 ? data.days.length : last;
    const max = Math.max(1, ...data.days);
    const hasData = data.days.some(Boolean);
    const x = i => 10 + 480 * i / Math.max(1, data.days.length - 1);
    const y = n => 112 - 94 * n / max;
    const pts = data.days.slice(0, count).map((n, i) => [x(i), y(n)]);
    const lineD = hasData ? smoothCurvePath(pts, 112) : '';
    const areaD = hasData && pts.length ? lineD + ' L' + pts[pts.length - 1][0].toFixed(1) + ',114 L' + pts[0][0].toFixed(1) + ',114 Z' : '';
    const tickIndexes = new Set(Array.from({ length: 7 }, (_, i) => Math.round(i * (data.days.length - 1) / 6)));
    const peak = hasData ? data.days.indexOf(max) : -1;
    const dots = hasData ? pts.map((pt, i) => {
      const isPeak = i === peak;
      const tip = dateLabel(data.dates[i]) + ' · ' + shortDuration(data.days[i]);
      return (isPeak ? '<circle class="am-trend-halo" cx="' + pt[0].toFixed(1) + '" cy="' + pt[1].toFixed(1) + '" r="7"/>' : '') +
        '<circle class="' + (isPeak ? 'am-trend-peak' : 'am-trend-dot') + '" cx="' + pt[0].toFixed(1) + '" cy="' + pt[1].toFixed(1) +
        '" r="' + (isPeak ? 3.8 : count > 40 ? 1.5 : 2.6) + '"><title>' + tip + '</title></circle>';
    }).join('') : '';
    const ticks = data.dates.map((key, i) => tickIndexes.has(i) ?
      '<span style="left:' + 100 * i / Math.max(1, data.days.length - 1) + '%">' + Number(key.slice(5, 7)) + '/' + Number(key.slice(8)) + '</span>' : '').join('');
    const high = Math.max(...data.hours), hour = data.hours.indexOf(high);
    return `<div class="am-report-columns am-rp-charts">
      <section class="am-report-box">
        <div class="am-report-caption">
          <div><span class="am-rp-box-kicker">LISTENING TREND</span><h2>每日趋势</h2></div>
          <small class="am-rp-pill-note">${peak < 0 ? '暂无记录' : dateLabel(data.dates[peak]) + ' 最高 · ' + shortDuration(max)}</small>
        </div>
        <svg class="am-trend" viewBox="0 0 500 122" preserveAspectRatio="none" role="img" aria-label="每日播放时长趋势图">
          <defs>
            <linearGradient id="am-area" x1="0" y1="0" x2="0" y2="1">
              <stop stop-color="currentColor" stop-opacity=".34"/>
              <stop offset=".75" stop-color="currentColor" stop-opacity=".07"/>
              <stop offset="1" stop-color="currentColor" stop-opacity="0"/>
            </linearGradient>
          </defs>
          <path d="M10 18H490 M10 65H490 M10 112H490" stroke="var(--sub)" stroke-opacity=".18" stroke-dasharray="3 5"/>
          ${areaD ? '<path d="' + areaD + '" fill="url(#am-area)"/><path d="' + lineD + '" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>' + dots : ''}
        </svg>
        <div class="am-ticks">${ticks}</div>
      </section>
      <section class="am-report-box">
        <div class="am-report-caption">
          <div><span class="am-rp-box-kicker">TIME OF DAY</span><h2>听歌时段</h2></div>
          <small class="am-rp-pill-note">${high ? hourSlotLabel(hour) + ' · ' + pad(hour) + ':00–' + pad(hour + 1) + ':00' : '暂无分时记录'}</small>
        </div>
        <div class="am-hour-bars">${data.hours.map((ms, i) => {
          const pct = high ? Math.max(ms ? 8 : 0, Math.round(100 * ms / high)) : 0;
          const isPeak = high > 0 && ms === high;
          return '<div title="' + pad(i) + ':00 · ' + shortDuration(ms) + '">' +
            '<i class="' + (isPeak ? 'is-peak' : ms ? 'is-active' : 'is-empty') + '" style="height:' + (ms ? pct + '%' : '4px') + '"></i></div>';
        }).join('')}</div>
        <div class="am-hour-ticks"><span>00:00</span><span>06:00</span><span>12:00</span><span>18:00</span><span>24:00</span></div>
        ${data.untimed ? '<small class="am-rp-footnote">早期记录未包含分时数据</small>' : ''}
      </section>
    </div>`;
  }

  function when(track) {
    if (!track) return '暂无记录';
    const dt = new Date(track.first);
    return track.first && Number.isFinite(+dt) ? track.firstDay + ' ' + pad(dt.getHours()) + ':' + pad(dt.getMinutes()) : track.firstDay + ' · 时间未知';
  }

  function songDetails(data, history, artIndex) {
    const pages = Math.max(1, Math.ceil(data.tracks.length / 10));
    trackPage = Math.min(trackPage, pages - 1);
    const offset = trackPage * 10;
    const rows = data.tracks.slice(offset, offset + 10).map((track, idx) => {
      const all = history.tracks.get(track.id);
      const art = resolveCover(track, artIndex, 'track', 120);
      const playsText = track.legacy ? (track.plays ? '≥ ' + track.plays + ' 次' : '未知') : track.plays + ' 次';
      return '<div class="am-stat-song">' +
        '<button type="button" class="am-stat-main am-rp-action" data-report-play="' + esc(track.id) + '" title="播放 ' + esc(track.name) + '"><em class="am-stat-idx">' + (offset + idx + 1) + '</em>' +
        '<span class="am-rp-art-wrap">' + artTile(art, track.name, 'track', 'is-sm') + '<span class="am-rp-play-chip" aria-hidden="true">' + icon('play') + '</span></span>' +
        '<div class="am-stat-meta"><strong>' + esc(track.name) + '</strong><small>' + esc(track.artists.join(' / ') || '未知艺人') + '</small></div></button>' +
        '<span class="am-stat-plays">' + playsText + '</span>' +
        '<span class="am-stat-dur">' + shortDuration(track.ms) + '</span>' +
        '<span class="am-stat-when">' + when(all) + '</span></div>';
    }).join('');
    return `<section class="am-report-box am-track-stats">
      <div class="am-report-caption">
        <div><span class="am-rp-box-kicker">ALL TRACKS</span><h2>单曲统计<span class="am-rp-count">${data.tracks.length} 首</span></h2></div>
        <div class="am-report-controls">
          <button data-report="older" ${trackPage === 0 ? 'disabled' : ''}>上一页</button>
          <span class="am-rp-page-num">${trackPage + 1} / ${pages}</span>
          <button data-report="newer" ${trackPage + 1 >= pages ? 'disabled' : ''}>下一页</button>
        </div>
      </div>
      <div class="am-stat-song is-head"><span>歌曲</span><span>播放次数</span><span>累计时长</span><span>本机首次记录</span></div>
      ${rows || '<p class="am-report-hint">这段时间还没有听歌记录。</p>'}
      <p class="am-report-hint">次数和时长按所选时间统计，跨日播放只在开始当天计次。早期记录仅保留日期和时长。</p>
    </section>`;
  }

  function milestones(history, artIndex) {
    const model = getModel();
    const likes = model.likes.loaded ? model.likes.ids.size : null;
    const awards = [
      ['连续听歌', 'STREAK', history.longest, '天', [3, 7, 30, 100, 365], '#fa233b', flameSvg],
      ['累计收听', 'TOTAL TIME', Math.floor(history.ms / 3600000), '小时', [1, 10, 50, 100, 500, 1000], '#0a84ff', icon('clock')],
      ['喜欢的歌曲', 'FAVORITES', likes, '首', [10, 50, 100, 500, 1000], '#bf5af2', icon('heart')]
    ];
    const radius = 26, circ = 2 * Math.PI * radius;
    const cards = awards.map(([name, kicker, n, unit, goals, color, glyph]) => {
      const next = n === null ? null : goals.find(goal => goal > n);
      const reached = n === null ? null : goals.filter(goal => goal <= n).pop();
      const target = next || n || 1;
      const ratio = n === null ? 0 : Math.min(1, (n || 0) / target);
      const dash = (circ * (1 - ratio)).toFixed(2);
      return `<div class="am-award" style="--ring-color:${color}">
        <div class="am-award-ring" aria-hidden="true">
          <svg viewBox="0 0 64 64">
            <circle class="am-ring-bg" cx="32" cy="32" r="${radius}"/>
            <circle class="am-ring-fg" cx="32" cy="32" r="${radius}" stroke-dasharray="${circ.toFixed(2)}" stroke-dashoffset="${dash}"/>
          </svg>
          <span class="am-ring-icon">${glyph}</span>
        </div>
        <div class="am-award-body">
          <span class="am-rp-box-kicker">${kicker}</span>
          <small class="am-award-label">${name}</small>
          <strong>${n === null ? '未同步' : n + ' ' + unit}</strong>
          <div class="am-award-meta">${n === null
            ? '登录后读取喜欢列表'
            : (reached ? '<span class="am-award-badge">已达成 ' + reached + ' ' + unit + '</span>' : '') +
              '<span>' + (next ? '下一里程碑 ' + next + ' ' + unit : '全部里程碑已达成') + '</span>'}</div>
        </div>
      </div>`;
    }).join('');
    const first = history.first;
    const firstCover = first ? resolveCover(first, artIndex, 'track', 300) : '';
    return `<section class="am-report-box am-memories">
      <div class="am-report-caption">
        <div><span class="am-rp-box-kicker">REPLAY MILESTONES</span><h2>听歌成就</h2></div>
        <small>本机历史最长连续天数、总时长与当前账号收藏</small>
      </div>
      <div class="am-awards">${cards}</div>
    </section>
    <div class="am-report-columns am-rp-memory-grid">
      <section class="am-report-box am-memory-feature">
        ${firstCover ? '<div class="am-memory-blur" aria-hidden="true"><img src="' + esc(firstCover) + '" alt=""></div>' : ''}
        <div class="am-report-caption"><div><span class="am-rp-box-kicker">FIRST PLAY</span><h2>最早的听歌记录</h2></div></div>
        ${first ? `<button type="button" class="am-memory-hero am-rp-action" data-report-play="${esc(first.id)}" title="播放 ${esc(first.name)}">
          <span class="am-rp-art-wrap">${artTile(firstCover, first.name, 'track', 'is-lg')}<span class="am-rp-play-chip" aria-hidden="true">${icon('play')}</span></span>
          <div class="am-memory-hero-info">
            <h3>${esc(first.name)}</h3>
            <p class="am-memory-artist">${esc(first.artists.join(' / ') || '未知艺人')}</p>
            <div class="am-memory-tags">
              <span>${when(first)}${first.legacy ? ' · 当天先后未知' : ''}</span>
              <span>累计收听 ${shortDuration(first.ms)}</span>
            </div>
          </div>
        </button>` : '<p class="am-report-hint">播放第一首歌，留下你的听歌回忆。</p>'}
      </section>
      <section class="am-report-box">
        <div class="am-report-caption">
          <div><span class="am-rp-box-kicker">ON THIS DAY</span><h2>去年的今天</h2></div>
          <small class="am-rp-pill-note">${history.anniversary || ''}</small>
        </div>
        <div class="am-memory-list">${history.memories.slice(0, 5).map(song => {
          const pic = resolveCover(song, artIndex, 'track', 120);
          return '<button type="button" class="am-memory-song am-rp-action" data-report-play="' + esc(song.id) + '" title="播放 ' + esc(song.name) + '"><span class="am-rp-art-wrap">' + artTile(pic, song.name, 'track', 'is-sm') + '<span class="am-rp-play-chip" aria-hidden="true">' + icon('play') + '</span></span>' +
            '<div class="am-memory-song-meta"><b>' + esc(song.name) + '</b><small>' + esc((song.artists || []).join(' / ') || '未知艺人') + '</small></div>' +
            '<span class="am-memory-dur">' + shortDuration(song.ms) + '</span></button>';
        }).join('') || '<p class="am-report-hint">去年这一天没有本机记录。</p>'}</div>
      </section>
    </div>`;
  }

  function roundRectPath(ctx, x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  }

  function showPoster() {
    if (!lastData) return;
    const data = lastData, label = lastLabel, daily = lastDaily;
    const accent = getAccent?.() || '#fa233b';
    dialog.className = 'am-poster-dialog';
    dialog.innerHTML = '<canvas width="1080" height="1350"></canvas><div class="am-dialog-actions"><button data-action="cancel">关闭</button><a id="am-save-poster" download>保存 PNG</a></div>';
    const canvas = dialog.querySelector('canvas');
    const ctx = canvas.getContext('2d');

    // Deep Apple Music Replay liquid ambient background
    const bg = ctx.createLinearGradient(0, 0, 1080, 1350);
    bg.addColorStop(0, '#14131c');
    bg.addColorStop(0.5, '#0d0e15');
    bg.addColorStop(1, '#08090d');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 1080, 1350);

    const drawGlow = (cx, cy, r, color, alpha) => {
      const g = ctx.createRadialGradient(cx, cy, 10, cx, cy, r);
      g.addColorStop(0, color + alpha);
      g.addColorStop(1, 'transparent');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 1080, 1350);
    };
    drawGlow(900, 180, 620, accent, '66');
    drawGlow(180, 320, 520, '#bf5af2', '33');
    drawGlow(540, 1180, 640, accent, '2b');

    function text(value, x, y, size, color = '#ffffff', weight = 600, width = 920) {
      ctx.font = weight + ' ' + size + 'px "PingFang SC","SF Pro Display","Microsoft YaHei UI",sans-serif';
      ctx.fillStyle = color;
      let s = String(value);
      if (ctx.measureText(s).width > width) {
        while (s.length && ctx.measureText(s + '…').width > width) s = s.slice(0, -1);
        s += '…';
      }
      ctx.fillText(s, x, y);
    }

    // Header
    text('APPLE MUSIC REPLAY', 76, 98, 26, accent, 700, 600);
    text(label, 76, 162, 48, '#ffffff', 700, 920);
    text(shortDuration(data.ms), 72, 294, 102, '#ffffff', 800, 930);

    // Metric pills
    const pills = [
      ...(daily ? [] : [{ v: String(data.days.filter(Boolean).length), l: '天听歌' }]),
      { v: String(data.tracks.length), l: '首歌曲' },
      { v: String(data.artists.length), l: '位歌手' }
    ];
    let px = 76;
    for (const pill of pills) {
      const w = 228;
      roundRectPath(ctx, px, 336, w, 74, 20);
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.14)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      text(pill.v, px + 22, 386, 34, '#ffffff', 700, 110);
      text(pill.l, px + 102, 384, 24, 'rgba(255,255,255,0.72)', 500, 110);
      px += w + 18;
    }

    // Smooth curve glass card
    roundRectPath(ctx, 76, 444, 928, 250, 28);
    ctx.fillStyle = 'rgba(255,255,255,0.055)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.11)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    text(daily ? '各时段聆听节律' : '每日聆听趋势', 112, 496, 26, 'rgba(255,255,255,0.78)', 600, 400);

    const values = daily ? data.hours : data.days;
    const peak = Math.max(1, ...values);
    const chartPts = values.map((n, i) => [112 + i * 856 / Math.max(1, values.length - 1), 656 - 122 * n / peak]);
    if (chartPts.length > 1) {
      ctx.beginPath();
      ctx.moveTo(chartPts[0][0], chartPts[0][1]);
      for (let i = 0; i < chartPts.length - 1; i++) {
        const p0 = chartPts[Math.max(0, i - 1)], p1 = chartPts[i], p2 = chartPts[i + 1], p3 = chartPts[Math.min(chartPts.length - 1, i + 2)];
        const c1x = p1[0] + (p2[0] - p0[0]) / 6;
        const c1y = Math.min(656, Math.max(520, p1[1] + (p2[1] - p0[1]) / 6));
        const c2x = p2[0] - (p3[0] - p1[0]) / 6;
        const c2y = Math.min(656, Math.max(520, p2[1] - (p3[1] - p1[1]) / 6));
        ctx.bezierCurveTo(c1x, c1y, c2x, c2y, p2[0], p2[1]);
      }
      ctx.strokeStyle = accent;
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.stroke();
      ctx.lineTo(chartPts[chartPts.length - 1][0], 664);
      ctx.lineTo(chartPts[0][0], 664);
      ctx.closePath();
      const fillGrad = ctx.createLinearGradient(0, 520, 0, 668);
      fillGrad.addColorStop(0, accent + '48');
      fillGrad.addColorStop(1, accent + '00');
      ctx.fillStyle = fillGrad;
      ctx.fill();
    }

    // Top 5 glass card
    roundRectPath(ctx, 76, 728, 928, 520, 32);
    ctx.fillStyle = 'rgba(255,255,255,0.065)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    text('TOP SONGS', 114, 782, 20, accent, 700, 300);
    text('最常听的歌曲', 114, 828, 38, '#ffffff', 700, 400);

    data.tracks.slice(0, 5).forEach((song, i) => {
      const y = 898 + i * 74;
      if (i > 0) {
        ctx.strokeStyle = 'rgba(255,255,255,0.08)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(186, y - 48);
        ctx.lineTo(966, y - 48);
        ctx.stroke();
      }
      roundRectPath(ctx, 114, y - 34, 48, 44, 12);
      ctx.fillStyle = i === 0 ? accent : 'rgba(255,255,255,0.1)';
      ctx.fill();
      ctx.textAlign = 'center';
      text(String(i + 1), 138, y - 2, 25, '#ffffff', 700, 44);
      ctx.textAlign = 'left';
      text(song.name, 186, y - 10, 31, '#ffffff', 650, 560);
      text(song.artists.join(' / ') || '未知艺人', 186, y + 18, 22, 'rgba(255,255,255,0.62)', 400, 560);
      ctx.textAlign = 'right';
      text(shortDuration(song.ms), 966, y - 2, 25, 'rgba(255,255,255,0.82)', 600, 190);
      ctx.textAlign = 'left';
    });

    text('NiceNCM  ·  Apple Music Replay', 76, 1304, 24, 'rgba(255,255,255,0.48)', 500, 600);
    const link = dialog.querySelector('#am-save-poster');
    link.download = 'NiceNCM-Replay-' + label + '.png';
    link.href = canvas.toDataURL('image/png');
    dialog.showModal();
  }

  function showClearConfirm() {
    dialog.className = 'am-confirm-dialog';
    dialog.innerHTML = '<h2>清空所有月份的听歌报告？</h2><p>将删除本机当前账号的全部听歌统计，最近播放记录不受影响。</p>' +
      '<div class="am-dialog-actions"><button data-action="cancel">取消</button><button class="am-danger" data-report="confirm-clear">清空所有月份</button></div>';
    dialog.showModal();
  }

  function renderHtml() {
    const api = window.NiceNCM?._listening;
    if (!store || !api) return '<div class="am-report"><div class="am-report-head"><h1>听歌报告</h1></div><p class="empty">听歌统计服务暂不可用。</p></div>';
    const now = new Date(), today = api.dayKey(now);
    const { start, end } = api.bounds(reportKind, reportAnchor);
    const current = now >= start && now < end, year = start.getFullYear(), month = start.getMonth();
    const archive = reportPage === 'memories', daily = reportDay > 0;
    const data = store.period(reportKind, reportAnchor, reportDay);
    const label = reportKind === 'week'
      ? data.dates[0].replaceAll('-', '.') + ' – ' + data.dates[6].slice(data.dates[6].slice(0, 4) === data.dates[0].slice(0, 4) ? 5 : 0).replaceAll('-', '.')
      : year + ' 年' + (reportKind === 'month' ? ' ' + (month + 1) + ' 月' : '');
    const minutes = Math.floor(data.ms / 60000);
    const yearly = reportKind === 'year';
    const values = yearly ? data.months : data.days;
    const max = Math.max(1, ...values);
    const artIndex = buildArtIndex();
    const topSong = data.tracks[0] || null;
    const topSongCover = topSong ? resolveCover(topSong, artIndex, 'track', 300) : '';
    const activeDays = data.days.filter(Boolean).length;
    const avgMs = !daily && activeDays > 0 ? Math.round(data.ms / activeDays) : 0;

    const calendar = values.map((ms, i) => {
      const d = i + 1, future = yearly ? current && i > now.getMonth() : data.dates[i] > today;
      const detail = (yearly ? d + ' 月' : dateLabel(data.dates[i])) + ' · ' + (ms ? shortDuration(ms) : '暂无记录');
      const heat = ms ? Math.max(1, Math.ceil(ms / max * 4)) : 0;
      if (yearly) {
        const pct = max ? Math.round(100 * ms / max) : 0;
        return '<button class="am-rp-month-card" data-report-day="' + d + '" data-heat="' + heat + '" aria-pressed="' + (reportDay === d) +
          '" title="' + detail + '" aria-label="' + detail + '"' + (future ? ' disabled' : '') + '>' +
          '<span class="am-rp-month-num">' + d + ' 月</span>' +
          '<strong class="am-rp-month-val">' + compactDuration(ms) + '</strong>' +
          '<span class="am-rp-month-bar"><i style="width:' + pct + '%"></i></span></button>';
      }
      return '<button data-report-day="' + d + '" data-heat="' + heat + '" aria-pressed="' + (reportDay === d) +
        '" title="' + detail + '" aria-label="' + detail + '"' +
        (future ? ' disabled' : '') + (data.dates[i] === today ? ' aria-current="date"' : '') +
        (i ? '' : ' style="grid-column:' + ((start.getDay() + 6) % 7 + 1) + '"') + '>' +
        Number(data.dates[i].slice(8)) + '</button>';
    }).join('');

    const ranked = data[reportTab].slice(0, 5);
    const rankKind = reportTab === 'artists' ? 'artist' : 'track';
    const rows = ranked.map((item, i) => {
      const pic = resolveCover(item, artIndex, rankKind, 180);
      const ratio = ranked[0]?.ms ? Math.max(6, Math.round(100 * item.ms / ranked[0].ms)) : 0;
      const playsText = item.plays ? item.plays + ' 次' : '';
      const actionAttr = rankKind === 'artist'
        ? 'data-report-artist="' + esc(item.name) + '" data-report-artist-id="' + esc(item.id || '') + '" title="查看艺人 ' + esc(item.name) + '"'
        : 'data-report-play="' + esc(item.id) + '" title="播放 ' + esc(item.name) + '"';
      return '<button type="button" class="am-rank-row am-rp-action' + (i === 0 ? ' is-first' : '') + '" ' + actionAttr + '>' +
        '<em class="am-rank-pos">' + (i + 1) + '</em>' +
        '<span class="am-rp-art-wrap">' + artTile(pic, item.name, rankKind, i === 0 ? 'is-md' : 'is-sm') +
        (rankKind === 'track' ? '<span class="am-rp-play-chip" aria-hidden="true">' + icon('play') + '</span>' : '') + '</span>' +
        '<div class="am-rank-name"><strong>' + esc(item.name) + '</strong>' +
        (item.artists ? '<small>' + esc(item.artists.join(' / ') || '未知歌手') + '</small>' : (playsText ? '<small>' + playsText + '播放</small>' : '')) +
        '<span class="am-rank-bar"><i style="width:' + ratio + '%"></i></span></div>' +
        '<div class="am-rank-stat"><span>' + shortDuration(item.ms) + '</span>' +
        (item.artists && playsText ? '<small>' + playsText + '</small>' : '') + '</div></button>';
    }).join('');

    const part = periodNames[reportKind];
    const calendarTitle = yearly ? '月度足迹' : '音乐日历';
    const calendarKicker = yearly ? 'MONTHLY REPLAY' : 'CALENDAR';
    const history = archive || reportPage === 'songsDetail' ? store.history() : null;
    const periodLabel = daily ? data.dates[reportDay - 1] : label;
    const recording = isRecording();
    lastData = data; lastLabel = periodLabel; lastDaily = daily;

    const spotlightHtml = topSong ? `
      <button type="button" class="am-rp-spotlight am-rp-action" data-report-play="${esc(topSong.id)}" title="播放 ${esc(topSong.name)}">
        <div class="am-rp-spot-head">${sparkSvg}<span>${daily ? '当日' : '本' + part}最常听单曲</span><em>#1</em></div>
        <div class="am-rp-spot-body">
          <span class="am-rp-art-wrap">${artTile(topSongCover, topSong.name, 'track', 'is-hero')}<span class="am-rp-play-chip" aria-hidden="true">${icon('play')}</span></span>
          <div class="am-rp-spot-info">
            <strong title="${esc(topSong.name)}">${esc(topSong.name)}</strong>
            <span class="am-rp-spot-artist">${esc(topSong.artists.join(' / ') || '未知艺人')}</span>
            <div class="am-rp-spot-meta">
              <span>${shortDuration(topSong.ms)}</span>
              ${topSong.plays ? '<span>' + topSong.plays + ' 次播放</span>' : ''}
            </div>
          </div>
        </div>
      </button>` : `
      <div class="am-rp-spotlight is-empty">
        <div class="am-rp-spot-head">${icon('music')}<span>REPLAY HIGHLIGHT</span></div>
        <p>开始播放喜欢的音乐，为你点亮${daily ? '这一天' : '本' + part}的专属音乐封面与亮点。</p>
      </div>`;

    return `<div class="am-report${isDark?.() ? '' : ' is-light'}">
      <div class="am-report-head">
        <div class="am-rp-title-wrap">
          <div class="am-rp-eyebrow">${icon('music')}<span>APPLE MUSIC REPLAY</span></div>
          <h1>听歌报告</h1>
        </div>
        <div class="am-rp-head-actions">
          ${segButtons({ overview: '总览', songsDetail: '单曲统计', memories: '成就与回忆' }, reportPage)}
          ${archive ? '' : '<button class="am-report-share" data-report="poster" ' + (!data.ms ? 'disabled' : '') + '>' + shareSvg + '<span>导出海报</span></button>'}
        </div>
      </div>
      ${archive ? milestones(history, artIndex) : `
      <div class="am-report-period">
        ${segButtons({ week: '周报', month: '月报', year: '年报' }, reportKind, 'am-seg-compact')}
        <div class="am-report-controls">
          <div class="am-rp-stepper">
            <button class="am-step" data-report="prev" aria-label="上一${part}">${icon('back')}</button>
            <strong>${label}</strong>
            <button class="am-step" data-report="next" aria-label="下一${part}" ${current ? 'disabled' : ''}>${icon('forward')}</button>
          </div>
          ${!current || daily ? '<button class="am-rp-quick" data-report="today">本' + part + '</button>' : ''}
          ${daily ? '<button class="am-rp-quick" data-report="all">整' + part + '</button>' : ''}
        </div>
      </div>
      <section class="am-report-summary">
        <div class="am-rp-hero-bg" aria-hidden="true">
          ${topSongCover ? '<img class="am-rp-hero-blur" src="' + esc(topSongCover) + '" alt="">' : ''}
          <span class="am-rp-orb am-rp-orb-a"></span>
          <span class="am-rp-orb am-rp-orb-b"></span>
        </div>
        <div class="am-rp-hero-main">
          <p class="am-rp-hero-kicker">${daily ? dateLabel(periodLabel) + ' · 当日听歌时长' : label + ' · 全' + part + '听歌时长'}</p>
          <div class="am-report-time">${minutes >= 60 ? '<strong>' + Math.floor(minutes / 60) + '</strong><span>小时</span>' : ''}<strong>${minutes ? minutes % 60 : Math.floor(data.ms / 1000)}</strong><span>${minutes || !data.ms ? '分钟' : '秒'}</span></div>
          <div class="am-report-stats">
            ${daily ? '' : '<div class="am-rp-pill"><b>' + activeDays + '</b><span>天听歌</span></div>'}
            <div class="am-rp-pill"><b>${data.tracks.length}</b><span>首歌曲</span></div>
            <div class="am-rp-pill"><b>${data.artists.length}</b><span>位歌手</span></div>
            ${avgMs ? '<div class="am-rp-pill"><b>' + compactDuration(avgMs) + '</b><span>日均聆听</span></div>' : ''}
          </div>
        </div>
        ${spotlightHtml}
      </section>
      ${reportPage === 'songsDetail' ? songDetails(data, history, artIndex) : `
      <div class="am-report-columns am-rp-primary">
        <section class="am-report-box am-rp-rank-box">
          <div class="am-report-caption">
            <div><span class="am-rp-box-kicker">${reportTab === 'artists' ? 'TOP ARTISTS' : 'TOP SONGS'}</span><h2>${daily ? '当天' : part + '度'}排行</h2></div>
            ${segButtons({ tracks: '歌曲', artists: '歌手' }, reportTab, 'am-seg-compact')}
          </div>
          <div class="am-rank-list">${rows || '<p class="am-report-hint">这段时间还没有听歌记录。</p>'}</div>
        </section>
        <section class="am-report-box am-rp-cal-box">
          <div class="am-report-caption">
            <div><span class="am-rp-box-kicker">${calendarKicker}</span><h2>${calendarTitle}</h2></div>
            <div class="am-report-legend">少 ${[0, 1, 2, 3, 4].map(n => '<i data-heat="' + n + '"></i>').join('')} 多</div>
          </div>
          <div class="am-report-grid ${reportKind}">${yearly ? '' : [...'一二三四五六日'].map(d => '<span>' + d + '</span>').join('')}${calendar}</div>
          <p class="am-report-hint">${yearly ? '点击任意月份卡片进入对应月报' : daily ? '再次点击已选日期返回整' + part : '点击日期查看当天的听歌时段与排行'}</p>
        </section>
      </div>
      ${graph(data, today)}`}`}
      <div class="am-report-bottom">
        <span>${data.failed || history?.failed ? '本机存储异常，部分记录可能无法保存。' : recording ? '仅统计本机 NiceNCM 主题界面的播放时长' : '已暂停记录，可在主题设置 → 音乐库中重新开启。'}</span>
        <button data-report="clear">清空报告</button>
      </div>
    </div>`;
  }

  function draw() {
    if (!isActive()) return;
    const focused = main.contains(root.activeElement) ? root.activeElement?.dataset : null;
    main.innerHTML = renderHtml();
    if (focused) {
      const sel = focused.reportDay ? '[data-report-day="' + focused.reportDay + '"]' :
        focused.report ? '[data-report="' + focused.report + '"]' : '';
      if (sel) main.querySelector(sel)?.focus({ preventScroll: true });
    }
  }

  function setOwner(id) {
    if (owner === id && store) return;
    try { store?.update?.(null); } catch (_) {}
    owner = id;
    store = window.NiceNCM?._listening?.create?.(window.localStorage, id) || null;
    reportKind = 'month'; reportAnchor = new Date(); reportDay = 0; trackPage = 0;
    if (isActive()) draw();
  }

  function handleClick(button) {
    const playId = button.dataset.reportPlay, artistName = button.dataset.reportArtist;
    if (playId !== undefined) {
      onPlayTrack?.({ id: playId });
      return true;
    }
    if (artistName !== undefined) {
      onOpenArtist?.({ name: artistName, id: button.dataset.reportArtistId || '' });
      return true;
    }
    const control = button.dataset.report, day = button.dataset.reportDay;
    if (control === undefined && day === undefined) return false;
    if (control === 'poster') { showPoster(); return true; }
    if (control === 'clear') { showClearConfirm(); return true; }
    if (control === 'confirm-clear') {
      try { store?.clear?.(); draw(); }
      catch (_) { onClearError?.('本机听歌报告清空失败。'); }
      return true;
    }
    if (['overview', 'songsDetail', 'memories'].includes(control)) reportPage = control;
    if (['prev', 'next', 'today', 'all', 'week', 'month', 'year'].includes(control)) {
      if (control === 'prev' || control === 'next') moveReport(control === 'next' ? 1 : -1);
      if (control === 'today') reportAnchor = new Date();
      if (Object.prototype.hasOwnProperty.call(periodNames, control)) {
        if (reportDay && store) reportAnchor = new Date(store.period(reportKind, reportAnchor).dates[reportDay - 1] + 'T12:00:00');
        reportKind = control;
      }
      reportDay = 0;
    }
    if (control === 'tracks' || control === 'artists') reportTab = control;
    if (day && reportKind === 'year') {
      reportAnchor = new Date(reportAnchor.getFullYear(), Number(day) - 1, 1);
      reportKind = 'month'; reportDay = 0;
    } else if (day) {
      reportDay = reportDay === Number(day) ? 0 : Number(day);
    }
    trackPage = control === 'older' ? Math.max(0, trackPage - 1) : control === 'newer' ? trackPage + 1 : 0;
    draw();
    return true;
  }

  function update(playbackSnapshot, statusChanged = false) {
    if (!store) return;
    try {
      store.update(isRecording() ? playbackSnapshot : null);
      if (statusChanged && isActive()) draw();
    } catch (_) {}
  }

  return {
    setOwner,
    renderHtml,
    draw,
    handleClick,
    update,
    isMemories() { return reportPage === 'memories'; },
    dispose() { try { store?.update?.(null); } catch (_) {} }
  };
}
