// YouTube Music Recap listening report view & 1080x1350 PNG poster exporter.
function createYouTubeReport({
  root, main, dialog, esc, icon, artwork, songInfo,
  getModel, getState, getRecent, getAccent, isDark, isActive, isRecording,
  onPlayTrack, onOpenArtist, onClearError
}) {
  const periodNames = { week: '周报', month: '月报', year: '年报' };
  const dateLabel = key => Number(key.slice(5, 7)) + ' 月 ' + Number(key.slice(8)) + ' 日';
  const palettes = [
    ['#ff0033', '#ff4d7d'],
    ['#3ea6ff', '#00d2ff'],
    ['#b57bff', '#ff4d7d'],
    ['#ffb74d', '#ff5722'],
    ['#00c896', '#3ea6ff'],
    ['#ff3d71', '#ff9f1c']
  ];
  const shareSvg = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 15V4m0 0-4 4m4-4 4 4M5 13v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5"/></svg>';
  const flameSvg = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3c.6 3.2-2.6 4.9-2.6 8.1a3.4 3.4 0 0 0 6.8.3c0-2-.9-3.6-1.9-5 2.7 1.3 4.7 4 4.7 7.1a7 7 0 1 1-14 0c0-4.3 3.1-7.8 7-10.5Z"/></svg>';
  const trophySvg = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M8 21h8M12 17v4M6 4h12v5a6 6 0 1 1-12 0V4ZM6 6H3v2a3 3 0 0 0 3 3M18 6h3v2a3 3 0 0 1-3 3"/></svg>';
  const sparkSvg = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l2.2 5.6L20 11l-5.8 2.4L12 19l-2.2-5.6L4 11l5.8-2.4Z"/></svg>';

  let store = null, owner = null;
  let reportKind = 'month', reportPage = 'overview', reportAnchor = new Date();
  let reportDay = 0, trackPage = 0;
  let lastData = null, lastLabel = '', lastArtIndex = null;

  function shortDuration(ms) {
    const minutes = Math.floor(ms / 60000);
    if (minutes < 1) return Math.floor(ms / 1000) + ' 秒';
    return (minutes >= 60 ? Math.floor(minutes / 60) + ' 小时 ' : '') + (minutes % 60) + ' 分钟';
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
      for (const key of ['liked', 'daily', 'playlist', 'album', 'cloud']) {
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
      return '<span class="ytm-rp-art' + (isArtist ? ' is-artist' : '') + (cls ? ' ' + cls : '') + '">' +
        '<img loading="lazy" referrerpolicy="no-referrer" src="' + esc(url) + '" alt=""></span>';
    }
    const [c1, c2] = palettes[hashText(label) % palettes.length];
    const initial = String(label || '♪').trim().slice(0, 1).toUpperCase();
    return '<span class="ytm-rp-art is-fallback' + (isArtist ? ' is-artist' : '') + (cls ? ' ' + cls : '') +
      '" style="--tile-a:' + c1 + ';--tile-b:' + c2 + '">' +
      (isArtist ? '<span class="ytm-rp-initial" aria-hidden="true">' + esc(initial) + '</span>' : icon('music')) + '</span>';
  }

  function periodLabel() {
    const api = window.NiceNCM?._listening;
    if (!api) return '';
    const { start, end } = api.bounds(reportKind, reportAnchor);
    if (reportKind === 'year') return start.getFullYear() + ' 年度 Recap';
    if (reportKind === 'month') return start.getFullYear() + ' 年 ' + (start.getMonth() + 1) + ' 月';
    const last = new Date(end.getTime() - 86400000);
    return (start.getMonth() + 1) + '/' + start.getDate() + ' – ' + (last.getMonth() + 1) + '/' + last.getDate();
  }

  function movePeriod(direction) {
    const api = window.NiceNCM?._listening;
    if (!api) return;
    const date = api.bounds(reportKind, reportAnchor).start;
    if (reportKind === 'week') date.setDate(date.getDate() + direction * 7);
    if (reportKind === 'month') date.setMonth(date.getMonth() + direction);
    if (reportKind === 'year') date.setFullYear(date.getFullYear() + direction);
    reportAnchor = date;
    reportDay = 0;
    trackPage = 0;
  }

  function peakHourLabel(hours) {
    const max = Math.max(0, ...hours);
    if (!max) return '暂无时段高峰';
    const h = hours.indexOf(max);
    const slot = h < 6 ? '深夜电台党' : h < 12 ? '清晨乐迷' : h < 18 ? '午后节奏控' : '夜间循环家';
    return String(h).padStart(2, '0') + ':00 峰值 • ' + slot;
  }

  // Fritsch-Carlson monotone cubic Hermite spline: strictly bounded within [top, baseline], never overshoots below 0.
  function monotonePath(pts, top = 16, baseline = 114) {
    const n = pts.length;
    if (!n) return '';
    if (n === 1) return 'M' + pts[0][0].toFixed(1) + ',' + pts[0][1].toFixed(1);
    const d = new Array(n - 1);
    const dx = new Array(n - 1);
    for (let i = 0; i < n - 1; i++) {
      dx[i] = Math.max(0.001, pts[i + 1][0] - pts[i][0]);
      d[i] = (pts[i + 1][1] - pts[i][1]) / dx[i];
    }
    const m = new Array(n);
    m[0] = d[0];
    m[n - 1] = d[n - 2];
    for (let i = 1; i < n - 1; i++) {
      if (d[i - 1] * d[i] <= 0) m[i] = 0;
      else m[i] = (d[i - 1] + d[i]) / 2;
    }
    for (let i = 0; i < n - 1; i++) {
      if (Math.abs(d[i]) < 1e-6) {
        m[i] = 0;
        m[i + 1] = 0;
      } else {
        const a = m[i] / d[i];
        const b = m[i + 1] / d[i];
        const h = Math.hypot(a, b);
        if (h > 3) {
          const scale = 3 / h;
          m[i] = scale * a * d[i];
          m[i + 1] = scale * b * d[i];
        }
      }
    }
    let path = 'M' + pts[0][0].toFixed(1) + ',' + pts[0][1].toFixed(1);
    for (let i = 0; i < n - 1; i++) {
      const step = dx[i] / 3;
      const c1x = pts[i][0] + step;
      const c1y = Math.min(baseline, Math.max(top, pts[i][1] + m[i] * step));
      const c2x = pts[i + 1][0] - step;
      const c2y = Math.min(baseline, Math.max(top, pts[i + 1][1] - m[i + 1] * step));
      path += ' C' + c1x.toFixed(1) + ',' + c1y.toFixed(1) + ' ' + c2x.toFixed(1) + ',' + c2y.toFixed(1) + ' ' + pts[i + 1][0].toFixed(1) + ',' + pts[i + 1][1].toFixed(1);
    }
    return path;
  }

  function trendChart(data) {
    const values = reportKind === 'year' ? data.months : data.days;
    const labels = reportKind === 'year'
      ? Array.from({ length: 12 }, (_, i) => (i + 1) + ' 月')
      : (data.dates || []);
    const max = Math.max(1, ...values);
    const hasData = values.some(Boolean);
    const topPad = 18, baseline = 132, spanY = baseline - topPad;
    const pts = values.map((v, i) => [
      16 + (968 * i) / Math.max(1, values.length - 1),
      baseline - (spanY * v) / max
    ]);
    const path = hasData ? monotonePath(pts, topPad, baseline) : '';
    const area = hasData ? path + ' L' + pts[pts.length - 1][0].toFixed(1) + ',' + baseline + ' L' + pts[0][0].toFixed(1) + ',' + baseline + ' Z' : '';
    const peakIdx = hasData ? values.indexOf(Math.max(...values)) : -1;
    const axisLabels = reportKind === 'year'
      ? ['1月', '4月', '7月', '10月', '12月']
      : [data.dates[0]?.slice(5) || '', data.dates[Math.floor(data.dates.length / 2)]?.slice(5) || '', data.dates[data.dates.length - 1]?.slice(5) || ''];
    const uid = 'ytm-grad-' + reportKind;
    const gridLines = '<line x1="16" y1="' + topPad + '" x2="984" y2="' + topPad + '" stroke="var(--line-soft)" stroke-dasharray="4 5"/>' +
      '<line x1="16" y1="' + (topPad + spanY / 2) + '" x2="984" y2="' + (topPad + spanY / 2) + '" stroke="var(--line-soft)" stroke-dasharray="4 5"/>' +
      '<line x1="16" y1="' + baseline + '" x2="984" y2="' + baseline + '" stroke="var(--line)"/>';
    const dots = hasData ? pts.map(([x, y], idx) => {
      if (!values[idx] && idx !== peakIdx) return '';
      const isPeak = idx === peakIdx;
      const tip = (labels[idx] || '') + ' · ' + compactDuration(values[idx]);
      return '<circle class="ytm-rp-chart-dot' + (isPeak ? ' peak' : '') + '" cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="' + (isPeak ? '5.2' : '3.4') + '"><title>' + esc(tip) + '</title></circle>';
    }).join('') : '';
    return '<div class="ytm-rp-chart"><svg viewBox="0 0 1000 146" preserveAspectRatio="none" aria-hidden="true">' +
      '<defs><linearGradient id="' + uid + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="var(--accent)" stop-opacity=".36"/><stop offset="100%" stop-color="var(--accent)" stop-opacity=".02"/></linearGradient></defs>' +
      gridLines +
      (hasData
        ? '<path d="' + area + '" fill="url(#' + uid + ')"/><path d="' + path + '" fill="none" stroke="var(--accent)" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>' + dots
        : '') +
      '</svg><div class="ytm-rp-axis">' + axisLabels.map(t => '<span>' + esc(t) + '</span>').join('') + '</div></div>';
  }

  function hoursChart(hours) {
    const max = Math.max(1, ...hours);
    const peak = hours.some(Boolean) ? hours.indexOf(max) : -1;
    const bars = hours.map((ms, h) => {
      const pct = Math.max(4, Math.round((ms / max) * 100));
      const cls = h === peak ? ' peak' : ms > max * 0.45 ? ' active' : '';
      return '<span class="ytm-rp-hbar' + cls + '" title="' + String(h).padStart(2, '0') + ':00 · ' + compactDuration(ms) + '"><i style="height:' + (ms ? pct : 4) + '%"></i></span>';
    }).join('');
    return '<div class="ytm-rp-hours">' + bars + '</div>' +
      '<div class="ytm-rp-axis"><span>00:00</span><span>06:00</span><span>12:00</span><span>18:00</span><span>23:00</span></div>';
  }

  function renderMonthWall(year) {
    const cards = [];
    for (let m = 0; m < 12; m++) {
      const snap = store.month(year, m);
      const top = snap.tracks[0];
      cards.push('<button class="ytm-rp-month-card' + (snap.ms ? '' : ' empty') + '" data-rp-month="' + m + '">' +
        '<div class="ytm-rp-month-head"><strong>' + (m + 1) + ' 月</strong><span>' + (snap.ms ? compactDuration(snap.ms) : '无记录') + '</span></div>' +
        '<div class="ytm-rp-month-top cut">' + esc(top ? top.name : '暂无听歌记录') + '</div>' +
        '<div class="ytm-rp-month-sub">' + (snap.tracks.length ? snap.tracks.length + ' 首曲目' : '点击查看') + '</div></button>');
    }
    return '<div class="ytm-rp-card" style="margin-bottom:20px"><div class="ytm-rp-card-head"><h2>月度 Recap 卡片墙</h2><small>点击任意月份下钻查看详情</small></div>' +
      '<div class="ytm-rp-months">' + cards.join('') + '</div></div>';
  }

  function renderCalendar(data, artIndex) {
    const maxDay = Math.max(1, ...data.days);
    const firstDate = data.dates?.[0] ? new Date(data.dates[0] + 'T00:00:00') : new Date(reportAnchor.getFullYear(), reportAnchor.getMonth(), 1);
    const leadPad = (firstDate.getDay() + 6) % 7;
    const pads = Array.from({ length: leadPad }, () => '<span class="ytm-rp-cal-pad" aria-hidden="true"></span>').join('');
    const cells = data.days.map((ms, idx) => {
      const dayNum = idx + 1;
      const heat = ms ? (0.18 + 0.65 * (ms / maxDay)).toFixed(2) : '0';
      return '<button class="ytm-rp-cal-day' + (ms ? ' has' : '') + (reportDay === dayNum ? ' selected' : '') +
        '" data-rp-day="' + dayNum + '" style="--heat:' + heat + '" title="' + esc(data.dates[idx]) + ' · ' + compactDuration(ms) + '">' + dayNum + '</button>';
    }).join('');
    let detail = '';
    if (reportDay > 0) {
      const dayData = store.period('month', reportAnchor, reportDay);
      detail = '<div class="ytm-rp-day-detail"><div class="ytm-rp-card-head"><h2>' + esc(dateLabel(data.dates[reportDay - 1] || '')) +
        '</h2><small>' + shortDuration(dayData.ms) + ' • ' + dayData.tracks.length + ' 首</small></div>' +
        (dayData.tracks.length ? dayData.tracks.slice(0, 6).map((t, i) =>
          '<button class="ytm-rp-rank-row" data-rp-play="' + esc(t.id) + '" data-rp-name="' + esc(t.name) + '">' +
          '<span class="ytm-rp-num">' + (i + 1) + '</span>' + artTile(resolveCover(t, artIndex, 'track', 120), t.name) +
          '<span class="ytm-rp-rank-copy"><b class="cut">' + esc(t.name) + '</b><small class="cut">' + esc(t.artists.join(' / ')) + '</small></span>' +
          '<span class="ytm-rp-rank-val">' + compactDuration(t.ms) + '</span></button>'
        ).join('') : '<p class="empty">这一天没有听歌记录</p>') + '</div>';
    }
    return '<div class="ytm-rp-card" style="margin-bottom:20px"><div class="ytm-rp-card-head"><h2>每日收听热力日历</h2><small>点击日期查看当天曲目</small></div>' +
      '<div class="ytm-rp-weekdays" aria-hidden="true"><span>一</span><span>二</span><span>三</span><span>四</span><span>五</span><span>六</span><span>日</span></div>' +
      '<div class="ytm-rp-cal">' + pads + cells + '</div>' + detail + '</div>';
  }

  function renderOverview(data, artIndex) {
    const activeDays = data.days.filter(Boolean).length;
    const totalPlays = data.tracks.reduce((sum, t) => sum + (t.plays || 0), 0);
    const topTrack = data.tracks[0];
    const peakVal = Math.max(0, ...(reportKind === 'year' ? data.months : data.days));
    const kpis = '<div class="ytm-rp-kpis">' +
      '<div class="ytm-rp-kpi"><small>累计收听时长</small><strong>' + shortDuration(data.ms) + '</strong><span>活跃 ' + activeDays + ' 天</span></div>' +
      '<div class="ytm-rp-kpi"><small>听过的曲目</small><strong>' + data.tracks.length + ' 首</strong><span>总播放 ' + totalPlays + ' 次</span></div>' +
      '<div class="ytm-rp-kpi"><small>覆盖艺人</small><strong>' + data.artists.length + ' 位</strong><span>' + esc(data.artists[0]?.name || '等待探索') + '</span></div>' +
      '<div class="ytm-rp-kpi"><small>听歌节律</small><strong>' + (data.hours.some(Boolean) ? String(data.hours.indexOf(Math.max(...data.hours))).padStart(2, '0') + ':00' : '—') + '</strong><span>' + esc(peakHourLabel(data.hours)) + '</span></div>' +
      '</div>';

    const spotlight = topTrack
      ? '<div class="ytm-rp-card ytm-rp-spotlight">' +
        '<div class="ytm-rp-spot-art">' + artTile(resolveCover(topTrack, artIndex, 'track', 300), topTrack.name, 'track', 'is-lg') + '</div>' +
        '<div class="ytm-rp-spot-info"><span class="ytm-rp-spot-tag">#1 头号单曲</span>' +
        '<h3 class="cut">' + esc(topTrack.name) + '</h3><p class="cut">' + esc(topTrack.artists.join(' / ')) + '</p>' +
        '<div class="ytm-rp-spot-meta"><span>' + shortDuration(topTrack.ms) + '</span><span>•</span><span>播放 ' + (topTrack.plays || 1) + ' 次</span></div>' +
        '<button class="ytm-rp-spot-play" data-rp-play="' + esc(topTrack.id) + '" data-rp-name="' + esc(topTrack.name) + '">' + icon('play') + '立即播放</button></div></div>'
      : '<div class="ytm-rp-card ytm-rp-spotlight"><div class="ytm-rp-spot-info"><span class="ytm-rp-spot-tag">YOUTUBE MUSIC RECAP</span>' +
        '<h3>开启你的听歌回顾</h3><p>在任意主题中播放音乐，本机统计会自动生成你的专属 Recap。</p></div></div>';

    const hoursCard = '<div class="ytm-rp-card"><div class="ytm-rp-card-head"><h2>24 小时听歌分布</h2><small>' + esc(peakHourLabel(data.hours)) + '</small></div>' + hoursChart(data.hours) + '</div>';
    const trendCard = '<div class="ytm-rp-card" style="margin-bottom:20px"><div class="ytm-rp-card-head"><h2>收听时长趋势</h2><small>' +
      esc(peakVal ? '单' + (reportKind === 'year' ? '月' : '日') + '峰值 ' + compactDuration(peakVal) + ' • ' + lastLabel : lastLabel) +
      '</small></div>' + trendChart(data) + '</div>';

    const maxTrackMs = Math.max(1, data.tracks[0]?.ms || 1);
    const maxArtistMs = Math.max(1, data.artists[0]?.ms || 1);
    const topTracksHtml = data.tracks.length ? data.tracks.slice(0, 8).map((t, i) =>
      '<button class="ytm-rp-rank-row' + (i < 3 ? ' top' : '') + '" data-rp-play="' + esc(t.id) + '" data-rp-name="' + esc(t.name) + '">' +
      '<span class="ytm-rp-num">' + (i + 1) + '</span>' + artTile(resolveCover(t, artIndex, 'track', 120), t.name) +
      '<span class="ytm-rp-rank-copy"><b class="cut">' + esc(t.name) + '</b><small class="cut">' + esc(t.artists.join(' / ')) + '</small>' +
      '<span class="ytm-rp-bar-wrap"><i style="width:' + Math.max(6, Math.round((t.ms / maxTrackMs) * 100)) + '%"></i></span></span>' +
      '<span class="ytm-rp-rank-val">' + compactDuration(t.ms) + '</span></button>'
    ).join('') : '<p class="empty">本周期暂无歌曲排行</p>';

    const topArtistsHtml = data.artists.length ? data.artists.slice(0, 8).map((a, i) =>
      '<button class="ytm-rp-rank-row' + (i < 3 ? ' top' : '') + '" data-rp-artist-id="' + esc(a.id || '') + '" data-rp-artist-name="' + esc(a.name) + '">' +
      '<span class="ytm-rp-num">' + (i + 1) + '</span>' + artTile(resolveCover(a, artIndex, 'artist', 120), a.name, 'artist') +
      '<span class="ytm-rp-rank-copy"><b class="cut">' + esc(a.name) + '</b><small class="cut">' + (a.plays || 1) + ' 次收听</small>' +
      '<span class="ytm-rp-bar-wrap"><i style="width:' + Math.max(6, Math.round((a.ms / maxArtistMs) * 100)) + '%"></i></span></span>' +
      '<span class="ytm-rp-rank-val">' + compactDuration(a.ms) + '</span></button>'
    ).join('') : '<p class="empty">本周期暂无艺人排行</p>';

    const ranks = '<div class="ytm-rp-lists">' +
      '<div class="ytm-rp-card"><div class="ytm-rp-card-head"><h2>热门单曲</h2><small>点击直达播放</small></div>' + topTracksHtml + '</div>' +
      '<div class="ytm-rp-card"><div class="ytm-rp-card-head"><h2>热门艺人</h2><small>点击查看艺人主页</small></div>' + topArtistsHtml + '</div></div>';

    const extra = reportKind === 'year'
      ? renderMonthWall(reportAnchor.getFullYear())
      : reportKind === 'month' ? renderCalendar(data, artIndex) : '';

    return kpis + '<div class="ytm-rp-grid">' + spotlight + hoursCard + '</div>' + trendCard + ranks + extra;
  }

  function renderTracksTab(data, artIndex) {
    const hist = store.history();
    const pageSize = 25;
    const totalPages = Math.max(1, Math.ceil(data.tracks.length / pageSize));
    if (trackPage >= totalPages) trackPage = totalPages - 1;
    const slice = data.tracks.slice(trackPage * pageSize, (trackPage + 1) * pageSize);
    const rows = slice.map((t, idx) => {
      const rank = trackPage * pageSize + idx + 1;
      const all = hist.tracks.get(t.id);
      const firstStr = all?.firstDay ? ' • 首次记录 ' + all.firstDay : '';
      return '<button class="ytm-rp-rank-row' + (rank <= 3 ? ' top' : '') + '" data-rp-play="' + esc(t.id) + '" data-rp-name="' + esc(t.name) + '">' +
        '<span class="ytm-rp-num">' + rank + '</span>' + artTile(resolveCover(t, artIndex, 'track', 120), t.name) +
        '<span class="ytm-rp-rank-copy"><b class="cut">' + esc(t.name) + '</b><small class="cut">' + esc(t.artists.join(' / ')) + ' • ' + (t.plays || 1) + ' 次' + esc(firstStr) + '</small></span>' +
        '<span class="ytm-rp-rank-val">' + shortDuration(t.ms) + '</span></button>';
    }).join('');
    const pager = totalPages > 1
      ? '<div class="ytm-rp-pager"><button data-rp-tpage="' + (trackPage - 1) + '"' + (trackPage <= 0 ? ' disabled' : '') + '>上一页</button>' +
        '<span>' + (trackPage + 1) + ' / ' + totalPages + '</span>' +
        '<button data-rp-tpage="' + (trackPage + 1) + '"' + (trackPage >= totalPages - 1 ? ' disabled' : '') + '>下一页</button></div>'
      : '';
    return '<div class="ytm-rp-card"><div class="ytm-rp-card-head"><h2>单曲收听统计</h2><small>共 ' + data.tracks.length + ' 首</small></div>' +
      (rows || '<p class="empty">本周期还没有单曲收听记录</p>') + pager + '</div>';
  }

  function renderMemoriesTab(artIndex) {
    const hist = store.history();
    const badges = '<div class="ytm-rp-badges">' +
      '<div class="ytm-rp-badge"><span class="ytm-rp-badge-icon">' + flameSvg + '</span><div><b>最长连续 ' + hist.longest + ' 天</b><small>持之以恒的聆听节律</small></div></div>' +
      '<div class="ytm-rp-badge"><span class="ytm-rp-badge-icon">' + trophySvg + '</span><div><b>本机累计 ' + shortDuration(hist.ms) + '</b><small>共记录 ' + hist.tracks.size + ' 首不同曲目</small></div></div>' +
      '<div class="ytm-rp-badge"><span class="ytm-rp-badge-icon">' + sparkSvg + '</span><div><b>' + esc(hist.first ? hist.first.name : '等待首曲') + '</b><small>' + (hist.first ? '最早记录于 ' + hist.first.firstDay : '尚未有历史起点') + '</small></div></div></div>';
    const memList = hist.memories.length
      ? hist.memories.slice(0, 8).map((t, i) =>
        '<button class="ytm-rp-rank-row" data-rp-play="' + esc(t.id) + '" data-rp-name="' + esc(t.name) + '">' +
        '<span class="ytm-rp-num">' + (i + 1) + '</span>' + artTile(resolveCover(t, artIndex, 'track', 120), t.name) +
        '<span class="ytm-rp-rank-copy"><b class="cut">' + esc(t.name) + '</b><small class="cut">' + esc(t.artists.join(' / ')) + '</small></span>' +
        '<span class="ytm-rp-rank-val">' + compactDuration(t.ms) + '</span></button>'
      ).join('')
      : '<p class="empty">去年今天暂无听歌回忆</p>';
    return badges + '<div class="ytm-rp-card"><div class="ytm-rp-card-head"><h2>去年今天</h2><small>' + esc(hist.anniversary || '') + '</small></div>' + memList + '</div>';
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawPosterCanvas(canvas, coverImg) {
    const ctx = canvas.getContext?.('2d');
    if (!ctx || !lastData) return;
    const accent = getAccent?.() || '#ff0033';
    const dark = isDark?.() !== false;
    const ink = dark ? '#ffffff' : '#0f0f0f';
    const sub = dark ? '#aaaaaa' : '#606060';
    const cardBg = dark ? 'rgba(255,255,255,.06)' : 'rgba(0,0,0,.045)';
    const cardLine = dark ? 'rgba(255,255,255,.11)' : 'rgba(0,0,0,.09)';
    const fontFamily = '"Segoe UI","Microsoft YaHei UI",sans-serif';

    const bg = ctx.createLinearGradient(0, 0, 1080, 1350);
    bg.addColorStop(0, dark ? '#08080c' : '#ffffff');
    bg.addColorStop(0.5, dark ? '#130b11' : '#fff4f6');
    bg.addColorStop(1, dark ? '#060a14' : '#eef5ff');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 1080, 1350);

    const glow1 = ctx.createRadialGradient(180, 170, 20, 180, 170, 620);
    glow1.addColorStop(0, accent + (dark ? '5c' : '33'));
    glow1.addColorStop(1, 'transparent');
    ctx.fillStyle = glow1;
    ctx.fillRect(0, 0, 1080, 1350);

    const glow2 = ctx.createRadialGradient(920, 1120, 20, 920, 1120, 520);
    glow2.addColorStop(0, dark ? 'rgba(62,166,255,.22)' : 'rgba(62,166,255,.16)');
    glow2.addColorStop(1, 'transparent');
    ctx.fillStyle = glow2;
    ctx.fillRect(0, 0, 1080, 1350);

    // Header badge + Title
    ctx.fillStyle = accent;
    roundRect(ctx, 76, 78, 342, 46, 23);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 22px ' + fontFamily;
    ctx.fillText('YOUTUBE MUSIC RECAP', 102, 109);

    ctx.fillStyle = ink;
    ctx.font = '900 62px ' + fontFamily;
    ctx.fillText(lastLabel || '听歌回顾', 76, 198);

    // 3 KPI Cards
    const peakH = lastData.hours?.some(Boolean) ? String(lastData.hours.indexOf(Math.max(...lastData.hours))).padStart(2, '0') + ':00' : '—';
    const kpis = [
      ['累计收听', shortDuration(lastData.ms)],
      ['听过曲目', lastData.tracks.length + ' 首'],
      ['峰值时段', peakH]
    ];
    kpis.forEach(([label, val], idx) => {
      const x = 76 + idx * 316;
      ctx.fillStyle = cardBg;
      ctx.strokeStyle = cardLine;
      ctx.lineWidth = 2;
      roundRect(ctx, x, 236, 296, 128, 20);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = sub;
      ctx.font = '600 22px ' + fontFamily;
      ctx.fillText(label, x + 26, 278);
      ctx.fillStyle = ink;
      ctx.font = '900 38px ' + fontFamily;
      ctx.fillText(String(val).slice(0, 12), x + 26, 336);
    });

    // #1 Spotlight Card
    const topTrack = lastData.tracks[0];
    ctx.fillStyle = cardBg;
    ctx.strokeStyle = cardLine;
    roundRect(ctx, 76, 392, 928, 176, 24);
    ctx.fill();
    ctx.stroke();

    ctx.save();
    roundRect(ctx, 104, 418, 124, 124, 16);
    ctx.clip();
    if (coverImg) {
      ctx.drawImage(coverImg, 104, 418, 124, 124);
    } else {
      const cg = ctx.createLinearGradient(104, 418, 228, 542);
      cg.addColorStop(0, accent);
      cg.addColorStop(1, '#3ea6ff');
      ctx.fillStyle = cg;
      ctx.fillRect(104, 418, 124, 124);
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 52px ' + fontFamily;
      ctx.fillText('♪', 148, 498);
    }
    ctx.restore();

    ctx.fillStyle = accent;
    ctx.font = '800 22px ' + fontFamily;
    ctx.fillText('#1 头号单曲', 256, 452);
    ctx.fillStyle = ink;
    ctx.font = '800 38px ' + fontFamily;
    ctx.fillText(String(topTrack?.name || '等待你的首曲').slice(0, 20), 256, 502);
    ctx.fillStyle = sub;
    ctx.font = '500 24px ' + fontFamily;
    ctx.fillText(topTrack ? (topTrack.artists.join(' / ') + ' • ' + compactDuration(topTrack.ms)).slice(0, 34) : '本机听歌统计自动生成', 256, 540);

    // TOP 5 TRACKS with visual duration bars
    ctx.fillStyle = accent;
    ctx.font = '800 26px ' + fontFamily;
    ctx.fillText('TOP TRACKS', 76, 630);
    const maxMs = Math.max(1, lastData.tracks[0]?.ms || 1);
    lastData.tracks.slice(0, 5).forEach((t, idx) => {
      const y = 690 + idx * 84;
      ctx.fillStyle = idx < 3 ? accent : sub;
      ctx.font = '900 32px ' + fontFamily;
      ctx.fillText(String(idx + 1).padStart(2, '0'), 76, y);
      ctx.fillStyle = ink;
      ctx.font = '700 30px ' + fontFamily;
      ctx.fillText(String(t.name || '').slice(0, 24), 142, y - 4);
      ctx.fillStyle = sub;
      ctx.font = '600 23px ' + fontFamily;
      const dur = compactDuration(t.ms);
      ctx.fillText(dur, 1004 - ctx.measureText(dur).width, y - 4);
      ctx.fillStyle = cardLine;
      roundRect(ctx, 142, y + 14, 862, 6, 3);
      ctx.fill();
      ctx.fillStyle = accent;
      roundRect(ctx, 142, y + 14, Math.max(36, Math.round(862 * (t.ms / maxMs))), 6, 3);
      ctx.fill();
    });

    // TOP ARTISTS Pills
    if (lastData.artists?.length) {
      ctx.fillStyle = sub;
      ctx.font = '700 22px ' + fontFamily;
      ctx.fillText('TOP ARTISTS', 76, 1142);
      let ax = 76;
      lastData.artists.slice(0, 3).forEach((a, idx) => {
        const text = (idx + 1) + '. ' + String(a.name || '').slice(0, 12);
        ctx.font = '700 24px ' + fontFamily;
        const w = Math.min(290, ctx.measureText(text).width + 44);
        if (ax + w > 1008) return;
        ctx.fillStyle = cardBg;
        ctx.strokeStyle = cardLine;
        roundRect(ctx, ax, 1160, w, 48, 24);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = ink;
        ctx.fillText(text, ax + 22, 1192);
        ax += w + 14;
      });
    }

    // Footer divider & signature
    ctx.fillStyle = cardLine;
    ctx.fillRect(76, 1244, 928, 2);
    ctx.fillStyle = sub;
    ctx.font = '600 24px ' + fontFamily;
    ctx.fillText('NiceNCM · YouTube Music 主题', 76, 1296);

    try {
      const link = dialog.querySelector('#ytm-save-poster');
      if (link) link.href = canvas.toDataURL('image/png');
    } catch (_) {}
  }

  function openPoster() {
    if (!lastData) return;
    dialog.className = 'ytm-poster-dialog';
    dialog.innerHTML = '<div class="ytm-poster-head"><h2>YouTube Music Recap 海报</h2><button class="ytm-icon-btn" data-action="cancel" aria-label="关闭">' + icon('close') + '</button></div>' +
      '<div class="ytm-poster-wrap"><canvas width="1080" height="1350" aria-label="Recap 分享海报预览"></canvas></div>' +
      '<div class="ytm-poster-actions"><button class="ytm-btn-sub" data-action="cancel">关闭</button>' +
      '<a id="ytm-save-poster" download="YouTubeMusic-Recap.png">保存 PNG</a></div>';
    const canvas = dialog.querySelector('canvas');
    drawPosterCanvas(canvas, null);
    dialog.showModal();

    const topTrack = lastData.tracks?.[0];
    const artUrl = topTrack && lastArtIndex ? resolveCover(topTrack, lastArtIndex, 'track', 300) : '';
    if (artUrl && typeof Image === 'function' && (/^data:/i.test(artUrl) || /^https:\/\//i.test(artUrl))) {
      const img = new Image();
      if (!/^data:/i.test(artUrl)) img.crossOrigin = 'anonymous';
      img.onload = () => {
        if (!dialog.open || !canvas.isConnected) return;
        try {
          drawPosterCanvas(canvas, img);
        } catch (_) {
          drawPosterCanvas(canvas, null);
        }
      };
      img.src = artUrl;
    }
  }

  function renderHtml() {
    if (!store) return '<p class="empty">听歌报告暂不可用</p>';
    const data = store.period(reportKind, reportAnchor);
    const label = periodLabel();
    lastData = data;
    lastLabel = label;
    const artIndex = buildArtIndex();
    lastArtIndex = artIndex;

    const kindSeg = '<div class="ytm-seg">' + Object.entries(periodNames).map(([k, text]) =>
      '<button data-rp-kind="' + k + '" aria-pressed="' + (k === reportKind) + '">' + text + '</button>'
    ).join('') + '</div>';
    const pageSeg = '<div class="ytm-seg">' + Object.entries({ overview: '总览', tracks: '单曲', memories: '成就' }).map(([k, text]) =>
      '<button data-rp-page="' + k + '" aria-pressed="' + (k === reportPage) + '">' + text + '</button>'
    ).join('') + '</div>';
    const pausedBanner = !isRecording()
      ? '<div class="ytm-rp-banner"><span>当前已暂停本机听歌时长统计，可在「主题设置 → 音乐库与主页」重新开启。</span></div>'
      : '';

    const body = reportPage === 'tracks' ? renderTracksTab(data, artIndex)
      : reportPage === 'memories' ? renderMemoriesTab(artIndex)
      : renderOverview(data, artIndex);

    return '<div class="ytm-rp">' +
      '<div class="ytm-rp-top"><div class="ytm-rp-brand"><span class="ytm-rp-eyebrow">YOUTUBE MUSIC RECAP</span>' +
      '<h1>' + esc(label) + '</h1><p class="ytm-rp-sub">本机统计与 Spotify、Apple Music 主题自动共享</p></div>' +
      '<div class="ytm-rp-controls">' + kindSeg + pageSeg +
      '<div class="ytm-rp-nav"><button data-rp-shift="-1" aria-label="上一周期">' + icon('back') + '</button>' +
      '<span>' + esc(label) + '</span>' +
      '<button data-rp-shift="1" aria-label="下一周期">' + icon('forward') + '</button></div>' +
      '<button class="ytm-rp-share" data-rp-poster>' + shareSvg + '导出海报</button></div></div>' +
      pausedBanner + body +
      '<div class="ytm-rp-footer"><span>数据仅保存在当前设备的网易云账号空间中，不会上传到任何服务器。</span>' +
      '<button class="ytm-rp-clear" data-rp-clear-ask>清空报告</button></div></div>';
  }

  function draw() {
    if (isActive?.()) main.innerHTML = renderHtml();
  }

  function handleClick(b) {
    const d = b.dataset;
    if (d.rpKind) { reportKind = d.rpKind; reportDay = 0; trackPage = 0; draw(); return true; }
    if (d.rpPage) { reportPage = d.rpPage; draw(); return true; }
    if (d.rpShift) { movePeriod(Number(d.rpShift)); draw(); return true; }
    if (d.rpMonth !== undefined) {
      reportAnchor = new Date(reportAnchor.getFullYear(), Number(d.rpMonth), 1);
      reportKind = 'month';
      reportDay = 0;
      draw();
      return true;
    }
    if (d.rpDay !== undefined) {
      const nextDay = Number(d.rpDay);
      reportDay = reportDay === nextDay ? 0 : nextDay;
      draw();
      return true;
    }
    if (d.rpTpage !== undefined) { trackPage = Math.max(0, Number(d.rpTpage)); draw(); return true; }
    if (d.rpPoster !== undefined) { openPoster(); return true; }
    if (d.rpPlay !== undefined) { onPlayTrack?.({ id: d.rpPlay, name: d.rpName }); return true; }
    if (d.rpArtistName !== undefined || d.rpArtistId !== undefined) {
      onOpenArtist?.({ id: d.rpArtistId, name: d.rpArtistName });
      return true;
    }
    if (d.rpClearAsk !== undefined) {
      dialog.className = 'ytm-confirm-dialog';
      dialog.innerHTML = '<h2>清空全部听歌报告？</h2><p>将删除当前账号在本机保存的所有月份收听统计，最近播放和网易云云端历史不受影响。</p>' +
        '<div class="ytm-dialog-actions"><button class="ytm-btn-sub" data-action="cancel">取消</button>' +
        '<button class="ytm-danger" data-rp-clear-confirm>确认清空</button></div>';
      dialog.showModal();
      return true;
    }
    if (d.rpClearConfirm !== undefined) {
      try { store?.clear(); reportDay = 0; trackPage = 0; draw(); }
      catch (_) { onClearError?.('无法清空听歌报告'); }
      return true;
    }
    return false;
  }

  return {
    setOwner(id) {
      if (owner === id && store) return;
      try { store?.update?.(null); } catch (_) {}
      owner = id;
      store = window.NiceNCM?._listening?.create?.(window.localStorage, id) || null;
    },
    renderHtml,
    draw,
    handleClick,
    update(next, refresh = false) {
      try { store?.update?.(isRecording() ? next : null); } catch (_) {}
      if (refresh) draw();
    },
    isMemories() { return reportPage === 'memories'; },
    dispose() { try { store?.update?.(null); } catch (_) {} }
  };
}
