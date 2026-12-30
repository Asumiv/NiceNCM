(function (root) {
  "use strict";

  var namespace = root.NiceNCM;
  var spotify = namespace._spotify || (namespace._spotify = {});

  function mountReport({ shadow, $, app, player, songInfo, getModel, getState, getRecent, getView, getAccent, onPlayTrack, onOpenArtist, report }) {
    const { icon, escape } = spotify;
    const reportView = $("#listening");
    let listening, reportDay = 0, reportTab = "tracks", recording = true;
    let reportKind = "month", reportPage = "overview", reportAnchor = new Date(), trackPage = 0;
    const periodNames = { week: "周", month: "月", year: "年" };
    const dateLabel = key => Number(key.slice(5, 7)) + " 月 " + Number(key.slice(8)) + " 日";
    const pad = n => String(n).padStart(2, "0");

    const palettes = [
      ["#1db954", "#126b36"],
      ["#6c47ff", "#341e8a"],
      ["#ff5733", "#9b2323"],
      ["#0ea5e9", "#1d4ed8"],
      ["#e11d74", "#7e1246"],
      ["#f59e0b", "#b45309"]
    ];

    const wrappedMark = '<svg class="sp-mark" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10.5" fill="currentColor"/><path d="M7.2 9.4c3.4-1 7.4-.8 10.2.8M7.8 12.8c2.8-.8 6-.6 8.3.7M8.5 16c2.1-.6 4.6-.4 6.5.6" fill="none" stroke="#0d110e" stroke-width="1.9" stroke-linecap="round"/></svg>';
    const shareSvg = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 15V4m0 0-4 4m4-4 4 4M5 13v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5"/></svg>';
    const heroGeometry = '<svg class="sp-wrapped-geo" viewBox="0 0 600 280" preserveAspectRatio="xMaxYMid slice" aria-hidden="true">' +
      '<circle cx="520" cy="40" r="190" fill="none" stroke="currentColor" stroke-width="46" opacity=".13"/>' +
      '<circle cx="520" cy="40" r="120" fill="none" stroke="currentColor" stroke-width="28" opacity=".18"/>' +
      '<circle cx="485" cy="250" r="115" fill="none" stroke="currentColor" stroke-width="20" opacity=".1"/>' +
      '<path d="M290 280C350 170 430 135 600 120" fill="none" stroke="currentColor" stroke-width="3" opacity=".32"/>' +
      '</svg>';

    function shortDuration(ms) {
      const minutes = Math.floor(ms / 60000);
      if (minutes < 1) return Math.floor(ms / 1000) + " 秒";
      return (minutes >= 60 ? Math.floor(minutes / 60) + " 小时 " : "") + minutes % 60 + " 分";
    }

    function compactDuration(ms) {
      if (!ms) return "—";
      const minutes = Math.floor(ms / 60000);
      if (minutes < 1) return Math.floor(ms / 1000) + " 秒";
      if (minutes >= 60) {
        const h = Math.floor(minutes / 60), m = minutes % 60;
        return m ? h + "h " + m + "m" : h + " 小时";
      }
      return minutes + " 分";
    }

    function hashText(str) {
      let h = 2166136261;
      const s = String(str || "");
      for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
      return Math.abs(h);
    }

    function buildArtIndex() {
      const bySong = new Map(), byArtist = new Map();
      const indexSong = song => {
        if (!song) return;
        const url = (typeof songInfo === "function" ? songInfo(song, 300)?.coverUrl : "") ||
          song.al?.picUrl || song.album?.picUrl || song.picUrl || "";
        if (!url) return;
        const id = String(song.id ?? "");
        if (id && !bySong.has(id)) bySong.set(id, url);
        for (const a of song.ar || song.artists || []) {
          const name = String(a?.name || "").trim();
          if (name && !byArtist.has(name)) byArtist.set(name, url);
        }
      };
      try {
        const st = getState?.();
        if (st?.current) indexSong(st.current);
        if (Array.isArray(st?.queue)) st.queue.forEach(indexSong);
      } catch (_) {}
      try {
        const ps = player?.getState?.();
        if (ps?.song) indexSong(ps.song);
        if (Array.isArray(ps?.queue)) ps.queue.forEach(indexSong);
      } catch (_) {}
      try {
        const rec = getRecent?.();
        if (Array.isArray(rec)) rec.forEach(indexSong);
      } catch (_) {}
      try {
        const m = getModel?.();
        for (const key of ["liked", "playlist", "album", "cloud"]) {
          const items = m?.[key]?.items;
          if (Array.isArray(items)) items.forEach(indexSong);
        }
      } catch (_) {}
      return { bySong, byArtist };
    }

    function resolveCover(item, artIndex, kind = "track", size = 240) {
      const raw = item?.pic ||
        (kind === "artist"
          ? artIndex.byArtist.get(item?.name)
          : artIndex.bySong.get(String(item?.id ?? "")) || artIndex.byArtist.get(item?.artists?.[0])) || "";
      if (!raw) return "";
      if (typeof songInfo === "function") return songInfo({ al: { picUrl: raw } }, size)?.coverUrl || raw;
      return raw;
    }

    function artTile(url, label, kind = "track", cls = "") {
      const isArtist = kind === "artist";
      if (url) {
        return '<span class="sp-rp-art' + (isArtist ? " is-artist" : "") + (cls ? " " + cls : "") + '">' +
          '<img loading="lazy" referrerpolicy="no-referrer" src="' + escape(url) + '" alt=""></span>';
      }
      const [c1, c2] = palettes[hashText(label) % palettes.length];
      const initial = String(label || "♪").trim().slice(0, 1).toUpperCase();
      return '<span class="sp-rp-art is-fallback' + (isArtist ? " is-artist" : "") + (cls ? " " + cls : "") +
        '" style="--sp-a:' + c1 + ';--sp-b:' + c2 + '">' +
        (isArtist ? '<span class="sp-rp-initial" aria-hidden="true">' + escape(initial) + '</span>' : icon("music")) + '</span>';
    }

    function smoothPolyline(pts, baseline = 114, steps = 5) {
      if (pts.length <= 2) return pts.map(p => p[0].toFixed(1) + "," + p[1].toFixed(1));
      const out = [];
      for (let i = 0; i < pts.length - 1; i++) {
        const p0 = pts[Math.max(0, i - 1)];
        const p1 = pts[i];
        const p2 = pts[i + 1];
        const p3 = pts[Math.min(pts.length - 1, i + 2)];
        const c1x = p1[0] + (p2[0] - p0[0]) / 6;
        const c1y = Math.min(baseline, Math.max(10, p1[1] + (p2[1] - p0[1]) / 6));
        const c2x = p2[0] - (p3[0] - p1[0]) / 6;
        const c2y = Math.min(baseline, Math.max(10, p2[1] - (p3[1] - p1[1]) / 6));
        for (let s = 0; s < steps; s++) {
          const t = s / steps, mt = 1 - t;
          const x = mt * mt * mt * p1[0] + 3 * mt * mt * t * c1x + 3 * mt * t * t * c2x + t * t * t * p2[0];
          const y = mt * mt * mt * p1[1] + 3 * mt * mt * t * c1y + 3 * mt * t * t * c2y + t * t * t * p2[1];
          out.push(x.toFixed(1) + "," + Math.min(baseline, Math.max(10, y)).toFixed(1));
        }
      }
      const last = pts[pts.length - 1];
      out.push(last[0].toFixed(1) + "," + last[1].toFixed(1));
      return out;
    }

    function personalityTag(hour) {
      if (hour >= 0 && hour < 6) return "深夜电台派";
      if (hour < 12) return "晨间唤醒派";
      if (hour < 18) return "午后循环派";
      return "晚间律动派";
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

    function posterAccentInk(hex) {
      const raw = String(hex || "").trim().replace(/^#/, "");
      if (!/^[0-9a-f]{6}$/i.test(raw)) return "#09140c";
      const ch = offset => {
        const v = parseInt(raw.slice(offset, offset + 2), 16) / 255;
        return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
      };
      const lum = 0.2126 * ch(0) + 0.7152 * ch(2) + 0.0722 * ch(4);
      return lum > 0.34 ? "#09140c" : "#ffffff";
    }

    function showPoster(data, label, daily) {
      const dialog = $("#report-poster"), canvas = dialog.querySelector("canvas");
      const ctx = canvas.getContext("2d");
      const accent = (getAccent?.() || "#1ed760").trim() || "#1ed760";
      const accentInk = posterAccentInk(accent);

      // Bold Spotify Wrapped dark poster base
      const bg = ctx.createLinearGradient(0, 0, 1080, 1350);
      bg.addColorStop(0, "#121814");
      bg.addColorStop(0.45, "#0f1110");
      bg.addColorStop(1, "#0a0b0b");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, 1080, 1350);

      // Bold Wrapped geometric rings & accent aura
      const glow = ctx.createRadialGradient(930, 170, 30, 930, 170, 620);
      glow.addColorStop(0, accent + "52");
      glow.addColorStop(1, "transparent");
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, 1080, 1350);

      ctx.save();
      ctx.strokeStyle = accent + "22";
      ctx.lineWidth = 44;
      ctx.beginPath(); ctx.arc(960, 160, 290, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = accent + "14";
      ctx.lineWidth = 24;
      ctx.beginPath(); ctx.arc(960, 160, 410, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = "#6c47ff1c";
      ctx.lineWidth = 30;
      ctx.beginPath(); ctx.arc(130, 1210, 260, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();

      function text(value, x, y, size, color = "#ffffff", weight = 700, width = 920) {
        ctx.font = weight + " " + size + 'px Arial,"Microsoft YaHei UI",sans-serif';
        ctx.fillStyle = color;
        let s = String(value);
        if (ctx.measureText(s).width > width) {
          while (s.length && ctx.measureText(s + "…").width > width) s = s.slice(0, -1);
          s += "…";
        }
        ctx.fillText(s, x, y);
      }

      // Top Wrapped badge
      roundRectPath(ctx, 76, 66, 268, 44, 22);
      ctx.fillStyle = accent;
      ctx.fill();
      text("LISTENING STATS", 104, 96, 20, accentInk, 800, 230);
      text(label, 76, 176, 48, "#ffffff", 800, 920);
      text(shortDuration(data.ms), 72, 302, 106, "#ffffff", 900, 930);

      // Metric blocks
      const stats = [
        ...(daily ? [] : [{ v: String(data.days.filter(Boolean).length), l: "天听歌" }]),
        { v: String(data.tracks.length), l: "首歌曲" },
        { v: String(data.artists.length), l: "位歌手" }
      ];
      let sx = 76;
      for (const item of stats) {
        roundRectPath(ctx, sx, 344, 236, 78, 14);
        ctx.fillStyle = "#181c1a";
        ctx.fill();
        ctx.strokeStyle = "rgba(255,255,255,0.09)";
        ctx.lineWidth = 1.5;
        ctx.stroke();
        text(item.v, sx + 22, 396, 36, accent, 800, 110);
        text(item.l, sx + 108, 394, 24, "#b7c2bc", 600, 115);
        sx += 254;
      }

      // Trend card
      roundRectPath(ctx, 76, 454, 928, 240, 18);
      ctx.fillStyle = "#161918";
      ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,0.08)";
      ctx.lineWidth = 1.5;
      ctx.stroke();
      text(daily ? "各时段聆听节律" : "每日聆听趋势", 112, 504, 25, "#a9b5ae", 700, 420);

      const values = daily ? data.hours : data.days;
      const peak = Math.max(1, ...values);
      const pts = values.map((n, i) => [112 + i * 856 / Math.max(1, values.length - 1), 656 - 122 * n / peak]);
      if (pts.length > 1) {
        ctx.beginPath();
        ctx.moveTo(pts[0][0], pts[0][1]);
        for (let i = 0; i < pts.length - 1; i++) {
          const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
          const c1x = p1[0] + (p2[0] - p0[0]) / 6;
          const c1y = Math.min(656, Math.max(524, p1[1] + (p2[1] - p0[1]) / 6));
          const c2x = p2[0] - (p3[0] - p1[0]) / 6;
          const c2y = Math.min(656, Math.max(524, p2[1] - (p3[1] - p1[1]) / 6));
          ctx.bezierCurveTo(c1x, c1y, c2x, c2y, p2[0], p2[1]);
        }
        ctx.strokeStyle = accent;
        ctx.lineWidth = 5.5;
        ctx.lineCap = "round";
        ctx.stroke();
        ctx.lineTo(pts[pts.length - 1][0], 664);
        ctx.lineTo(pts[0][0], 664);
        ctx.closePath();
        const fill = ctx.createLinearGradient(0, 524, 0, 666);
        fill.addColorStop(0, accent + "45");
        fill.addColorStop(1, accent + "00");
        ctx.fillStyle = fill;
        ctx.fill();
      }

      // Top 5 card
      roundRectPath(ctx, 76, 724, 928, 524, 20);
      ctx.fillStyle = "#161918";
      ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,0.08)";
      ctx.lineWidth = 1.5;
      ctx.stroke();
      text("TOP SONGS", 114, 778, 20, accent, 800, 300);
      text("最常听的歌", 114, 824, 38, "#ffffff", 800, 400);

      data.tracks.slice(0, 5).forEach((song, i) => {
        const y = 896 + i * 74;
        if (i === 0) {
          roundRectPath(ctx, 102, y - 44, 876, 68, 14);
          ctx.fillStyle = accent + "1a";
          ctx.fill();
        }
        roundRectPath(ctx, 118, y - 30, 44, 40, 8);
        ctx.fillStyle = i === 0 ? accent : "#242927";
        ctx.fill();
        ctx.textAlign = "center";
        text("0" + (i + 1), 140, y - 2, 21, i === 0 ? accentInk : "#c6d0ca", 800, 40);
        ctx.textAlign = "left";
        text(song.name, 184, y - 10, 30, "#ffffff", 700, 560);
        text(song.artists.join(" / ") || "未知歌手", 184, y + 18, 22, "#9ca8a1", 500, 560);
        ctx.textAlign = "right";
        text(shortDuration(song.ms), 960, y - 2, 25, i === 0 ? accent : "#d5ded9", 700, 190);
        ctx.textAlign = "left";
      });

      ctx.beginPath(); ctx.arc(88, 1296, 8, 0, Math.PI * 2); ctx.fillStyle = accent; ctx.fill();
      text("NiceNCM  ·  Spotify Listening Stats", 110, 1304, 24, "#8d9892", 600, 620);

      const link = $("#save-poster");
      link.download = "NiceNCM-Spotify-" + label + ".png";
      link.href = canvas.toDataURL("image/png");
      dialog.showModal();
    }

    $("#poster-close").onclick = () => $("#report-poster").close();
    $("#report-poster").onclose = () => {
      $("#save-poster").removeAttribute("href");
      $("#report-poster canvas").getContext("2d").clearRect(0, 0, 1080, 1350);
    };

    function buttons(options, active, cls = "") {
      return '<div class="rank-tabs' + (cls ? " " + cls : "") + '">' + Object.entries(options).map(([id, text]) =>
        '<button data-control="' + id + '" aria-pressed="' + (id === active) + '">' + text + '</button>').join("") + '</div>';
    }

    function moveReport(direction) {
      const date = namespace._listening.bounds(reportKind, reportAnchor).start;
      if (reportKind === "week") date.setDate(date.getDate() + direction * 7);
      if (reportKind === "month") date.setMonth(date.getMonth() + direction);
      if (reportKind === "year") date.setFullYear(date.getFullYear() + direction);
      reportAnchor = date;
    }

    function graph(data, today) {
      const last = data.dates.findIndex(key => key > today);
      const count = last < 0 ? data.days.length : last;
      const max = Math.max(1, ...data.days);
      const hasData = data.days.some(Boolean);
      const x = i => 10 + 480 * i / Math.max(1, data.days.length - 1), y = n => 112 - 94 * n / max;
      const rawPts = data.days.slice(0, count).map((n, i) => [x(i), y(n)]);
      const curvePts = hasData ? smoothPolyline(rawPts, 112, count > 45 ? 2 : 5) : [];
      const tickIndexes = new Set(Array.from({ length: 7 }, (_, i) => Math.round(i * (data.days.length - 1) / 6)));
      const peak = hasData ? data.days.indexOf(max) : -1;
      const dots = hasData ? rawPts.map((pt, i) => {
        const isPeak = i === peak;
        const tip = dateLabel(data.dates[i]) + " · " + shortDuration(data.days[i]);
        return (isPeak ? '<circle class="sp-trend-halo" cx="' + pt[0].toFixed(1) + '" cy="' + pt[1].toFixed(1) + '" r="7.5"/>' : "") +
          '<circle class="' + (isPeak ? "sp-trend-peak" : "sp-trend-dot") + '" cx="' + pt[0].toFixed(1) + '" cy="' + pt[1].toFixed(1) +
          '" r="' + (isPeak ? 4 : count > 40 ? 1.5 : 2.6) + '"><title>' + tip + '</title></circle>';
      }).join("") : "";
      const ticks = data.dates.map((key, i) => tickIndexes.has(i) ?
        '<span style="left:' + 100 * i / Math.max(1, data.days.length - 1) + '%">' + Number(key.slice(5, 7)) + '/' + Number(key.slice(8)) + '</span>' : "").join("");
      const high = Math.max(...data.hours), hour = data.hours.indexOf(high);
      return `<div class="report-columns insights">
        <section class="report-box">
          <div class="report-caption">
            <div><span class="sp-kicker">DAILY RHYTHM</span><h2>每日趋势</h2></div>
            <small class="sp-badge-note">${peak < 0 ? "暂无记录" : dateLabel(data.dates[peak]) + " 最高 · " + shortDuration(max)}</small>
          </div>
          <svg class="trend" viewBox="0 0 500 122" preserveAspectRatio="none" role="img" aria-label="每日播放时长折线图">
            <defs><linearGradient id="area" x1="0" y1="0" x2="0" y2="1"><stop stop-color="currentColor" stop-opacity=".36"/><stop offset=".8" stop-color="currentColor" stop-opacity=".06"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></linearGradient></defs>
            <path d="M10 18H490 M10 65H490 M10 112H490" stroke="var(--secondary)" stroke-opacity=".2" stroke-dasharray="3 5"/>
            ${curvePts.length ? '<polygon points="' + rawPts[0][0].toFixed(1) + ',114 ' + curvePts.join(" ") + ' ' + rawPts[rawPts.length - 1][0].toFixed(1) + ',114" fill="url(#area)"/><polyline fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" points="' + curvePts.join(" ") + '"/>' + dots : ""}
          </svg>
          <div class="ticks">${ticks}</div>
        </section>
        <section class="report-box">
          <div class="report-caption">
            <div><span class="sp-kicker">SOUND CAPSULE</span><h2>听歌时段</h2></div>
            <small class="sp-badge-note">${high ? personalityTag(hour) + " · " + pad(hour) + ":00–" + pad(hour + 1) + ":00" : "暂无分时记录"}</small>
          </div>
          <div class="hour-bars">${data.hours.map((ms, i) => {
            const pct = high ? Math.max(ms ? 9 : 0, Math.round(100 * ms / high)) : 0;
            const isPeak = high > 0 && ms === high;
            return '<div title="' + pad(i) + ':00 · ' + shortDuration(ms) + '"><i class="' + (isPeak ? "is-peak" : ms ? "is-active" : "is-empty") + '" style="height:' + (ms ? pct + "%" : "4px") + '"></i></div>';
          }).join("")}</div>
          <div class="hour-ticks"><span>00:00</span><span>06:00</span><span>12:00</span><span>18:00</span><span>24:00</span></div>
          ${data.untimed ? '<small class="sp-footnote">早期记录没有分时数据</small>' : ""}
        </section>
      </div>`;
    }

    function when(track) {
      if (!track) return "暂无记录";
      const dt = new Date(track.first);
      return track.first && Number.isFinite(+dt) ? track.firstDay + " " + pad(dt.getHours()) + ":" + pad(dt.getMinutes()) : track.firstDay + " · 时间未知";
    }

    function songDetails(data, history, artIndex) {
      const pages = Math.max(1, Math.ceil(data.tracks.length / 10));
      trackPage = Math.min(trackPage, pages - 1);
      const offset = trackPage * 10;
      const rows = data.tracks.slice(offset, offset + 10).map((track, idx) => {
        const all = history.tracks.get(track.id);
        const pic = resolveCover(track, artIndex, "track", 120);
        const playsText = track.legacy ? (track.plays ? "≥ " + track.plays + " 次" : "未知") : track.plays + " 次";
        return '<div class="stat-song">' +
          '<button type="button" class="sp-stat-main sp-rp-action" data-report-play="' + escape(track.id) + '" title="播放 ' + escape(track.name) + '"><em class="sp-stat-idx">' + (offset + idx + 1) + '</em>' +
          '<span class="sp-art-wrap">' + artTile(pic, track.name, "track", "is-sm") + '<span class="sp-play-chip" aria-hidden="true">' + icon("play") + '</span></span>' +
          '<div class="sp-stat-meta"><strong>' + escape(track.name) + '</strong><small>' + escape(track.artists.join(" / ") || "未知歌手") + '</small></div></button>' +
          '<span class="sp-stat-plays">' + playsText + '</span>' +
          '<span class="sp-stat-dur">' + shortDuration(track.ms) + '</span>' +
          '<span class="sp-stat-when">' + when(all) + '</span></div>';
      }).join("");
      return `<section class="report-box track-stats">
        <div class="report-caption">
          <div><span class="sp-kicker">TOP TRACKS</span><h2>单曲统计<span class="sp-count-chip">${data.tracks.length} 首</span></h2></div>
          <div class="report-controls"><button data-control="older" ${trackPage === 0 ? "disabled" : ""}>上一页</button><span class="sp-page-num">${trackPage + 1} / ${pages}</span><button data-control="newer" ${trackPage + 1 >= pages ? "disabled" : ""}>下一页</button></div>
        </div>
        <div class="stat-song is-head"><span>歌曲</span><span>播放次数</span><span>累计时长</span><span>本机首次记录</span></div>
        ${rows || '<p class="report-hint">这段时间还没有听歌记录。</p>'}
        <p class="report-hint">次数和时长按所选时间统计，跨日播放只在开始当天计次。早期记录仅保留日期和时长。</p>
      </section>`;
    }

    function milestones(history, artIndex) {
      const model = getModel();
      const likes = model.likes.loaded ? model.likes.ids.size : null;
      const awards = [
        ["连续听歌", "LISTENING STREAK", history.longest, "天", [3, 7, 30, 100, 365], "is-green"],
        ["累计收听", "TOTAL HOURS", Math.floor(history.ms / 3600000), "小时", [1, 10, 50, 100, 500, 1000], "is-cyan"],
        ["喜欢的歌曲", "LIKED SONGS", likes, "首", [10, 50, 100, 500, 1000], "is-violet"]
      ];
      const cards = awards.map(([name, kicker, n, unit, goals, tone]) => {
        const next = n === null ? null : goals.find(goal => goal > n);
        const reached = n === null ? null : goals.filter(goal => goal <= n).pop();
        const target = next || n || 1;
        const pct = n === null ? 0 : Math.min(100, Math.round(100 * (n || 0) / target));
        return `<div class="award ${tone}">
          <div class="sp-award-top"><span class="sp-kicker">${kicker}</span>${reached ? '<span class="sp-award-pill">已达成 ' + reached + ' ' + unit + '</span>' : ''}</div>
          <small class="sp-award-name">${name}</small>
          <strong>${n === null ? "未同步" : n + " " + unit}</strong>
          <div class="sp-award-bar"><i style="width:${pct}%"></i></div>
          <small class="sp-award-sub">${n === null ? "登录后读取喜欢列表" : (next ? "距离下一里程碑 " + next + " " + unit + " 还差 " + (next - n) + " " + unit : "全部里程碑已达成")}</small>
        </div>`;
      }).join("");
      const first = history.first;
      const firstCover = first ? resolveCover(first, artIndex, "track", 300) : "";
      return `<section class="report-box memories">
        <div class="report-caption">
          <div><span class="sp-kicker">WRAPPED MILESTONES</span><h2>听歌成就</h2></div>
          <small>本机历史最长连续天数、总时长和当前账号收藏</small>
        </div>
        <div class="awards">${cards}</div>
      </section>
      <div class="report-columns sp-memory-cols">
        <section class="report-box sp-memory-card">
          ${firstCover ? '<div class="sp-memory-glow" aria-hidden="true"><img src="' + escape(firstCover) + '" alt=""></div>' : ""}
          <div class="report-caption"><div><span class="sp-kicker">TIME CAPSULE · FIRST PLAY</span><h2>最早的听歌记录</h2></div></div>
          ${first ? `<button type="button" class="sp-first-wrap sp-rp-action" data-report-play="${escape(first.id)}" title="播放 ${escape(first.name)}">
            <span class="sp-art-wrap">${artTile(firstCover, first.name, "track", "is-lg")}<span class="sp-play-chip" aria-hidden="true">${icon("play")}</span></span>
            <div class="sp-first-copy">
              <h3>${escape(first.name)}</h3>
              <p class="sp-first-artist">${escape(first.artists.join(" / ") || "未知歌手")}</p>
              <div class="sp-first-chips">
                <span>${when(first)}${first.legacy ? " · 当天曲目先后未知" : ""}</span>
                <span>累计收听 ${shortDuration(first.ms)}</span>
              </div>
            </div>
          </button>` : '<p class="report-hint">播放第一首歌，留下你的听歌回忆。</p>'}
        </section>
        <section class="report-box">
          <div class="report-caption">
            <div><span class="sp-kicker">ON THIS DAY</span><h2>去年的今天</h2></div>
            <small class="sp-badge-note">${history.anniversary || ""}</small>
          </div>
          <div class="sp-memory-list">${history.memories.slice(0, 5).map(song => {
            const pic = resolveCover(song, artIndex, "track", 120);
            return '<button type="button" class="memory-song sp-rp-action" data-report-play="' + escape(song.id) + '" title="播放 ' + escape(song.name) + '"><span class="sp-art-wrap">' + artTile(pic, song.name, "track", "is-sm") + '<span class="sp-play-chip" aria-hidden="true">' + icon("play") + '</span></span>' +
              '<div class="sp-mem-meta"><b>' + escape(song.name) + '</b><small>' + escape((song.artists || []).join(" / ") || "未知歌手") + '</small></div>' +
              '<span class="sp-mem-dur">' + shortDuration(song.ms) + '</span></button>';
          }).join("") || '<p class="report-hint">去年这一天没有本机记录。</p>'}</div>
        </section>
      </div>`;
    }

    function draw() {
      if (getView() !== "listening" || !listening) return;
      const now = new Date(), today = namespace._listening.dayKey(now);
      const { start, end } = namespace._listening.bounds(reportKind, reportAnchor);
      const current = now >= start && now < end, year = start.getFullYear(), month = start.getMonth();
      const archive = reportPage === "memories", daily = reportDay > 0;
      const data = listening.period(reportKind, reportAnchor, reportDay);
      const label = reportKind === "week"
        ? data.dates[0].replaceAll("-", ".") + " – " + data.dates[6].slice(data.dates[6].slice(0, 4) === data.dates[0].slice(0, 4) ? 5 : 0).replaceAll("-", ".")
        : year + " 年" + (reportKind === "month" ? " " + (month + 1) + " 月" : "");
      const minutes = Math.floor(data.ms / 60000);
      const yearly = reportKind === "year";
      const values = yearly ? data.months : data.days;
      const max = Math.max(1, ...values);
      const artIndex = buildArtIndex();
      const topSong = data.tracks[0] || null;
      const topSongCover = topSong ? resolveCover(topSong, artIndex, "track", 300) : "";
      const activeDays = data.days.filter(Boolean).length;
      const avgMs = !daily && activeDays > 0 ? Math.round(data.ms / activeDays) : 0;

      const calendar = values.map((ms, i) => {
        const d = i + 1, future = yearly ? current && i > now.getMonth() : data.dates[i] > today;
        const detail = (yearly ? d + " 月" : dateLabel(data.dates[i])) + " · " + (ms ? shortDuration(ms) : "暂无记录");
        const heat = ms ? Math.max(1, Math.ceil(ms / max * 4)) : 0;
        if (yearly) {
          const pct = max ? Math.round(100 * ms / max) : 0;
          return '<button class="sp-month-card" data-day="' + d + '" data-heat="' + heat + '" aria-pressed="' + (reportDay === d) +
            '" title="' + detail + '" aria-label="' + detail + '"' + (future ? ' disabled' : '') + '>' +
            '<span class="sp-month-name">' + d + ' 月</span>' +
            '<strong class="sp-month-val">' + compactDuration(ms) + '</strong>' +
            '<span class="sp-month-bar"><i style="width:' + pct + '%"></i></span></button>';
        }
        return '<button data-day="' + d + '" data-heat="' + heat + '" aria-pressed="' + (reportDay === d) +
          '" title="' + detail + '" aria-label="' + detail + '"' +
          (future ? ' disabled' : '') + (data.dates[i] === today ? ' aria-current="date"' : '') +
          (i ? '' : ' style="grid-column:' + ((start.getDay() + 6) % 7 + 1) + '"') + '>' +
          Number(data.dates[i].slice(8)) + '</button>';
      }).join("");

      const ranked = data[reportTab].slice(0, 5);
      const rankKind = reportTab === "artists" ? "artist" : "track";
      const rows = ranked.map((item, i) => {
        const pic = resolveCover(item, artIndex, rankKind, 180);
        const ratio = ranked[0]?.ms ? Math.max(6, Math.round(100 * item.ms / ranked[0].ms)) : 0;
        const playsText = item.plays ? item.plays + " 次" : "";
        const actionAttr = rankKind === "artist"
          ? 'data-report-artist="' + escape(item.name) + '" data-report-artist-id="' + escape(item.id || "") + '" title="查看歌手 ' + escape(item.name) + '"'
          : 'data-report-play="' + escape(item.id) + '" title="播放 ' + escape(item.name) + '"';
        return '<button type="button" class="rank-row sp-rp-action' + (i === 0 ? " is-top" : "") + '" ' + actionAttr + '>' +
          '<em class="sp-rank-idx">0' + (i + 1) + '</em>' +
          '<span class="sp-art-wrap">' + artTile(pic, item.name, rankKind, i === 0 ? "is-md" : "is-sm") +
          (rankKind === "track" ? '<span class="sp-play-chip" aria-hidden="true">' + icon("play") + '</span>' : "") + '</span>' +
          '<div class="rank-name"><strong>' + escape(item.name) + '</strong>' +
          (item.artists ? '<small>' + escape(item.artists.join(" / ") || "未知歌手") + '</small>' : (playsText ? '<small>' + playsText + '播放</small>' : "")) +
          '<span class="sp-rank-bar"><i style="width:' + ratio + '%"></i></span></div>' +
          '<div class="sp-rank-stat"><span>' + shortDuration(item.ms) + '</span>' +
          (item.artists && playsText ? '<small>' + playsText + '</small>' : "") + '</div></button>';
      }).join("");

      const focused = reportView.contains(shadow.activeElement) ? shadow.activeElement?.dataset : null;
      const part = periodNames[reportKind];
      const calendarTitle = yearly ? "月度胶囊" : "音乐日历";
      const calendarKicker = yearly ? "MONTHLY CAPSULES" : "ACTIVITY HEATMAP";
      const history = archive || reportPage === "songsDetail" ? listening.history() : null;
      const periodLabel = daily ? data.dates[reportDay - 1] : label;

      const topCardHtml = topSong ? `
        <button type="button" class="sp-wrapped-top sp-rp-action" data-report-play="${escape(topSong.id)}" title="播放 ${escape(topSong.name)}">
          <div class="sp-top-head"><span class="sp-top-tag">#1 ${daily ? "当日循环王" : "本" + part + "头号单曲"}</span></div>
          <div class="sp-top-body">
            <div class="sp-top-cover"><span class="sp-art-wrap">${artTile(topSongCover, topSong.name, "track", "is-hero")}<span class="sp-play-chip" aria-hidden="true">${icon("play")}</span></span><span class="sp-top-badge">1</span></div>
            <div class="sp-top-meta">
              <strong title="${escape(topSong.name)}">${escape(topSong.name)}</strong>
              <span class="sp-top-artist">${escape(topSong.artists.join(" / ") || "未知歌手")}</span>
              <div class="sp-top-chips">
                <span>${shortDuration(topSong.ms)}</span>
                ${topSong.plays ? '<span>' + topSong.plays + ' 次播放</span>' : ''}
              </div>
            </div>
          </div>
        </button>` : `
        <div class="sp-wrapped-top is-empty">
          <div class="sp-top-head"><span class="sp-top-tag">YOUR SOUND CAPSULE</span></div>
          <p>播放一首喜欢的歌曲，点亮你${daily ? "今天" : "本" + part}的 Spotify 风格头号单曲卡片。</p>
        </div>`;

      reportView.innerHTML = `
        <div class="report-head">
          <div class="sp-head-title">
            <div class="sp-eyebrow">${wrappedMark}<span>SPOTIFY LISTENING STATS</span></div>
            <h1>听歌报告</h1>
          </div>
          <div class="sp-head-actions">
            ${buttons({ overview: "总览", songsDetail: "单曲统计", memories: "成就与回忆" }, reportPage, "sp-main-tabs")}
            ${archive ? "" : '<button class="share-report" data-control="poster" ' + (!data.ms ? "disabled" : "") + '>' + shareSvg + '<span>导出海报</span></button>'}
          </div>
        </div>
        ${archive ? milestones(history, artIndex) : `
        <div class="report-period">
          ${buttons({ week: "周报", month: "月报", year: "年报" }, reportKind, "sp-period-tabs")}
          <div class="report-controls">
            <button class="period" data-control="prev" aria-label="上一${part}">${icon("arrow")}</button>
            <strong>${label}</strong>
            <button class="period" data-control="next" aria-label="下一${part}" ${current ? "disabled" : ""}>${icon("arrow")}</button>
            ${!current || daily ? '<button class="sp-quick-btn" data-control="today">本' + part + '</button>' : ""}
            ${daily ? '<button class="sp-quick-btn" data-control="all">整' + part + '</button>' : ""}
          </div>
        </div>
        <div class="report-summary">
          ${heroGeometry}
          <div class="sp-hero-left">
            <p class="sp-hero-kicker">${daily ? dateLabel(periodLabel) + " · 当日收听" : label + " · 全" + part + "收听"}</p>
            <div class="report-time">${minutes >= 60 ? '<strong>' + Math.floor(minutes / 60) + '</strong><span>小时</span>' : ""}<strong>${minutes ? minutes % 60 : Math.floor(data.ms / 1000)}</strong><span>${minutes || !data.ms ? "分钟" : "秒"}</span></div>
            <div class="report-stats">
              ${daily ? "" : '<div class="sp-stat-tile"><b>' + activeDays + '</b><span>天听歌</span></div>'}
              <div class="sp-stat-tile"><b>${data.tracks.length}</b><span>首歌曲</span></div>
              <div class="sp-stat-tile"><b>${data.artists.length}</b><span>位歌手</span></div>
              ${avgMs ? '<div class="sp-stat-tile"><b>' + compactDuration(avgMs) + '</b><span>日均时长</span></div>' : ""}
            </div>
          </div>
          ${topCardHtml}
        </div>
        ${reportPage === "songsDetail" ? songDetails(data, history, artIndex) : `
        <div class="report-columns sp-primary-cols">
          <section class="report-box sp-rank-box">
            <div class="report-caption">
              <div><span class="sp-kicker">${reportTab === "artists" ? "TOP ARTISTS" : "TOP SONGS"}</span><h2>${daily ? "当天" : part + "度"}排行</h2></div>
              ${buttons({ tracks: "歌曲", artists: "歌手" }, reportTab, "sp-mini-tabs")}
            </div>
            <div class="sp-rank-list">${rows || '<p class="report-hint">这段时间还没有听歌记录。</p>'}</div>
          </section>
          <section class="report-box sp-cal-box">
            <div class="report-caption">
              <div><span class="sp-kicker">${calendarKicker}</span><h2>${calendarTitle}</h2></div>
              <div class="report-legend">少 ${[0, 1, 2, 3, 4].map(n => '<i data-heat="' + n + '"></i>').join("")} 多</div>
            </div>
            <div class="report-grid ${reportKind}">${yearly ? "" : [..."一二三四五六日"].map(d => "<span>" + d + "</span>").join("")}${calendar}</div>
            <p class="report-hint">${yearly ? "点击月份胶囊查看对应月报" : daily ? "再次点击已选日期返回整" + part : "点击日期查看当天时段和排行"}</p>
          </section>
        </div>
        ${graph(data, today)}`}`}
        <div class="report-bottom"><span>${data.failed || history?.failed ? "本机存储异常，部分记录可能无法保存。" : recording ? "仅统计本机 NiceNCM 主题界面的播放时长" : "已暂停记录，可在界面设置中重新开启。"}</span>
          <button data-control="clear">清空报告</button></div>`;
      if (!archive) reportView.querySelector(".share-report").onclick = () => showPoster(data, periodLabel, daily);
      if (focused) reportView.querySelector(focused.day ? '[data-day="' + focused.day + '"]' :
        '[data-control="' + focused.control + '"]')?.focus({ preventScroll: true });
    }

    function setOwner(owner) {
      listening?.update(null);
      if ($("#erase-listening").open) $("#erase-listening").close();
      listening = namespace._listening.create(root.localStorage, owner);
      if ($("#report-poster").open) $("#report-poster").close();
      reportKind = "month"; reportAnchor = new Date(); reportDay = 0; trackPage = 0;
      draw();
    }

    reportView.onclick = event => {
      const button = event.target.closest("button");
      if (!button) return;
      if (button.dataset.reportPlay !== undefined) {
        onPlayTrack?.({ id: button.dataset.reportPlay });
        return;
      }
      if (button.dataset.reportArtist !== undefined) {
        onOpenArtist?.({ name: button.dataset.reportArtist, id: button.dataset.reportArtistId || "" });
        return;
      }
      const { control, day } = button.dataset;
      if (control === "poster") return;
      if (control === "clear") return $("#erase-listening").showModal();
      if (["overview", "songsDetail", "memories"].includes(control)) reportPage = control;
      if (["prev", "next", "today", "all", "week", "month", "year"].includes(control)) {
        if (control === "prev" || control === "next") moveReport(control === "next" ? 1 : -1);
        if (control === "today") reportAnchor = new Date();
        if (Object.prototype.hasOwnProperty.call(periodNames, control)) {
          if (reportDay) reportAnchor = new Date(listening.period(reportKind, reportAnchor).dates[reportDay - 1] + "T12:00:00");
          reportKind = control;
        }
        reportDay = 0;
      }
      if (control === "tracks" || control === "artists") reportTab = control;
      if (day && reportKind === "year") {
        reportAnchor = new Date(reportAnchor.getFullYear(), Number(day) - 1, 1);
        reportKind = "month"; reportDay = 0;
      } else if (day) reportDay = reportDay === Number(day) ? 0 : Number(day);
      trackPage = control === "older" ? Math.max(0, trackPage - 1) : control === "newer" ? trackPage + 1 : 0;
      draw();
    };

    $("#erase-cancel").onclick = () => $("#erase-listening").close();
    $("#erase-confirm").onclick = () => {
      $("#erase-listening").close();
      try { listening.clear(); draw(); }
      catch (_) { report("本机听歌报告清空失败。", true); }
    };

    const reportTimer = root.setInterval(() => {
      if (!listening) return;
      listening.update(recording ? player.getState() : null);
      if (recording && player.getState().playback.status === "playing") draw();
    }, 15000);

    return {
      setOwner,
      draw,
      setRecording(enabled) {
        recording = enabled;
        if (listening) { listening.update(recording ? player.getState() : null); draw(); }
      },
      record(value, previousStatus) {
        if (!recording || !listening) return;
        listening.update(value);
        if (value.playback.status !== previousStatus) draw();
      },
      isMemories() { return reportPage === "memories"; },
      dispose() {
        root.clearInterval(reportTimer);
        listening?.update(null);
      }
    };
  }

  spotify.mountReport = mountReport;
})(window);
