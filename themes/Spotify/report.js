(function (root) {
  "use strict";

  var namespace = root.NiceNCM;
  var spotify = namespace._spotify || (namespace._spotify = {});

  function mountReport({ shadow, $, player, getModel, getView, report }) {
    const { icon, escape } = spotify;
    const reportView = $("#listening");
    let listening, reportDay = 0, reportTab = "tracks", recording = true;
    let reportKind = "month", reportPage = "overview", reportAnchor = new Date(), trackPage = 0;
    const periodNames = { week: "周", month: "月", year: "年" };
    const dateLabel = key => Number(key.slice(5, 7)) + " 月 " + Number(key.slice(8)) + " 日";
    const pad = n => String(n).padStart(2, "0");

    function shortDuration(ms) {
      const minutes = Math.floor(ms / 60000);
      if (minutes < 1) return Math.floor(ms / 1000) + " 秒";
      return (minutes >= 60 ? Math.floor(minutes / 60) + " 小时 " : "") + minutes % 60 + " 分";
    }

    const wave = Array.from({ length: 86 }, (_, i) => {
      const x = i * 6, z = i / 86;
      const y = 100 + Math.sin(z * 9) * 21 + Math.sin(z * 18) * 10;
      const h = (9 + 46 * Math.pow(Math.sin(z * 8), 2) + 18 * Math.cos(z * 24)) * (.4 + z * .7) + 5;
      return '<path d="M' + x + ' ' + (y - h) + 'v' + (2 * h) + '" opacity="' + (.08 + z * .85) + '"/>';
    }).join("");

    function showPoster(data, label, daily) {
      const dialog = $("#report-poster"), canvas = dialog.querySelector("canvas");
      const ctx = canvas.getContext("2d");
      const bg = ctx.createLinearGradient(0, 0, 800, 1350);
      bg.addColorStop(0, "#125641"); bg.addColorStop(.53, "#11241f"); bg.addColorStop(1, "#0c1211");
      ctx.fillStyle = bg; ctx.fillRect(0, 0, 1080, 1350);
      function text(value, x, y, size, color = "#ffffff", weight = 600, width = 920) {
        ctx.font = weight + " " + size + 'px "Microsoft YaHei UI",sans-serif';
        ctx.fillStyle = color;
        let s = String(value);
        if (ctx.measureText(s).width > width) {
          while (s.length && ctx.measureText(s + "…").width > width) s = s.slice(0, -1);
          s += "…";
        }
        ctx.fillText(s, x, y);
      }
      text("NiceNCM   /   听歌报告", 78, 100, 38, "#87f9ba");
      text(label, 78, 206, 44);
      text(shortDuration(data.ms), 72, 345, 108);
      text((daily ? "" : data.days.filter(Boolean).length + " 天听歌     ") + data.tracks.length + " 首歌曲     " + data.artists.length + " 位歌手", 80, 420, 35, "#bcddcf");
      const values = daily ? data.hours : data.days;
      const peak = Math.max(1, ...values);
      ctx.beginPath();
      values.forEach((n, i) => ctx.lineTo(80 + i * 916 / (values.length - 1), 640 - 148 * n / peak));
      ctx.strokeStyle = "#78efab"; ctx.lineWidth = 5; ctx.lineJoin = "round"; ctx.stroke();
      ctx.lineTo(996, 650); ctx.lineTo(80, 650); ctx.closePath();
      ctx.fillStyle = "#66ff9a18"; ctx.fill();
      text(daily ? "各时段收听时长" : "每日收听时长", 80, 697, 25, "#95b9aa");
      text("最常听的歌", 80, 806, 42);
      data.tracks.slice(0, 5).forEach((song, i) => {
        const y = 885 + i * 78;
        text("0" + (i + 1), 80, y, 30, "#84edac");
        text(song.name, 154, y, 35, "white", 600, 355);
        text(song.artists.join(" / "), 535, y, 28, "#bdcfc8", 400, 235);
        text(shortDuration(song.ms), 792, y, 28, "#bdcfc8", 400, 225);
      });
      const link = $("#save-poster");
      link.download = "NiceNCM-" + label + ".png";
      link.href = canvas.toDataURL("image/png");
      dialog.showModal();
    }

    $("#poster-close").onclick = () => $("#report-poster").close();
    $("#report-poster").onclose = () => {
      $("#save-poster").removeAttribute("href");
      $("#report-poster canvas").getContext("2d").clearRect(0, 0, 1080, 1350);
    };

    function buttons(options, active) {
      return '<div class="rank-tabs">' + Object.entries(options).map(([id, text]) =>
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
      const x = i => 8 + 484 * i / (data.days.length - 1), y = n => 113 - 99 * n / max;
      const points = data.days.slice(0, count).map((n, i) => x(i) + "," + y(n));
      const tickIndexes = new Set(Array.from({ length: 7 }, (_, i) => Math.round(i * (data.days.length - 1) / 6)));
      const dots = points.map((_, i) => '<circle cx="' + x(i) + '" cy="' + y(data.days[i]) + '" r="' + (count > 40 ? 1.4 : 3) + '"><title>' +
        dateLabel(data.dates[i]) + " · " + shortDuration(data.days[i]) + '</title></circle>').join("");
      const ticks = data.dates.map((key, i) => tickIndexes.has(i) ?
        '<span style="left:' + 100 * i / (data.days.length - 1) + '%">' + Number(key.slice(5, 7)) + '/' + Number(key.slice(8)) + '</span>' : "").join("");
      const peak = data.days.indexOf(max);
      const high = Math.max(...data.hours), hour = data.hours.indexOf(high);
      return `<div class="report-columns insights">
        <section class="report-box"><div class="report-caption"><h2>每日趋势</h2><small>${peak < 0 ? "暂无记录" : dateLabel(data.dates[peak]) + " 最高 · " + shortDuration(max)}</small></div>
        <svg class="trend" viewBox="0 0 500 120" preserveAspectRatio="none" role="img" aria-label="每日播放时长折线图">
          <defs><linearGradient id="area" x1="0" y1="0" x2="0" y2="1"><stop stop-color="currentColor" stop-opacity=".32"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></linearGradient></defs>
          <path d="M8 14H492 M8 64H492 M8 114H492" stroke="var(--secondary)" stroke-opacity=".23" stroke-dasharray="4 5"/>
          ${points.length ? '<polygon points="8,114 ' + points.join(" ") + ' ' + x(count - 1) + ',114" fill="url(#area)"/><polyline fill="none" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round" points="' + points.join(" ") + '"/>' + dots : ""}
        </svg><div class="ticks">${ticks}</div></section>
        <section class="report-box"><div class="report-caption"><h2>听歌时段</h2><small>${high ? "高峰 " + pad(hour) + ":00 – " + pad(hour + 1) + ":00" : "暂无分时记录"}</small></div>
          <div class="hour-bars">${data.hours.map((ms, i) => '<div title="' + pad(i) + ':00 · ' + shortDuration(ms) + '"><i style="height:' + 100 * ms / (high || 1) + '%;opacity:' + (ms === high ? 1 : .63) + '"></i></div>').join("")}</div>
          <div class="hour-ticks"><span>00:00</span><span>06:00</span><span>12:00</span><span>18:00</span><span>24:00</span></div>
          ${data.untimed ? '<small>早期记录没有分时数据</small>' : ""}
        </section></div>`;
    }

    function when(track) {
      if (!track) return "暂无记录";
      const time = new Date(track.first);
      return track.first && Number.isFinite(+time) ? track.firstDay + " " + pad(time.getHours()) + ":" + pad(time.getMinutes()) : track.firstDay + " · 时间未知";
    }

    function songDetails(data, history) {
      const pages = Math.max(1, Math.ceil(data.tracks.length / 10));
      trackPage = Math.min(trackPage, pages - 1);
      const rows = data.tracks.slice(trackPage * 10, trackPage * 10 + 10).map(track => {
        const all = history.tracks.get(track.id);
        return '<div class="stat-song"><div><strong>' + escape(track.name) + '</strong><small>' + escape(track.artists.join(" / ")) + '</small></div><span>' +
          (track.legacy ? (track.plays ? "≥ " + track.plays : "未知") : track.plays) + '</span><span>' + shortDuration(track.ms) + '</span><span>' + when(all) + '</span></div>';
      }).join("");
      return `<section class="report-box track-stats"><div class="report-caption"><h2>单曲统计</h2>
        <div class="report-controls"><button data-control="older" ${trackPage === 0 ? "disabled" : ""}>上一页</button>${trackPage + 1} / ${pages}<button data-control="newer" ${trackPage + 1 >= pages ? "disabled" : ""}>下一页</button></div></div>
        <div class="stat-song"><span>歌曲</span><span>播放次数</span><span>累计时长</span><span>本机首次记录</span></div>
        ${rows || '<p class="report-hint">这段时间还没有听歌记录。</p>'}
        <p class="report-hint">次数和时长按所选时间统计，跨日播放只在开始当天计次。早期记录仅保留日期和时长。</p></section>`;
    }

    function milestones(history) {
      const model = getModel();
      const likes = model.likes.loaded ? model.likes.ids.size : null;
      const awards = [["连续听歌", history.longest, "天", [3, 7, 30, 100, 365]], ["累计收听", Math.floor(history.ms / 3600000), "小时", [1, 10, 50, 100, 500, 1000]], ["喜欢的歌曲", likes, "首", [10, 50, 100, 500, 1000]]];
      const cards = awards.map(([name, n, unit, goals]) => {
        const next = goals.find(goal => goal > n), reached = goals.filter(goal => goal <= n).pop();
        return '<div class="award"><small>' + name + '</small><strong>' + (n === null ? "未同步" : n + " " + unit) + '</strong><progress max="' + (next || n || 1) + '" value="' + (n || 0) + '"></progress><small>' +
          (n === null ? "登录后读取喜欢列表" : (reached ? "已达成 " + reached + " " + unit + " · " : "") + (next ? "下一目标 " + next + " " + unit : "全部达成")) + '</small></div>';
      }).join("");
      const first = history.first;
      return `<section class="report-box memories"><div class="report-caption"><h2>听歌成就</h2><small>本机历史最长连续天数、总时长和当前账号收藏</small></div>
        <div class="awards">${cards}</div></section>
        <div class="report-columns"><section class="report-box"><div class="report-caption"><h2>最早的听歌记录</h2></div>
        ${first ? '<h2>' + escape(first.name) + '</h2><p>' + escape(first.artists.join(" / ")) + '</p><small>' + when(first) + (first.legacy ? " · 当天曲目先后未知" : "") + '</small><p>累计收听 ' + shortDuration(first.ms) + '</p>' : "播放第一首歌，留下你的听歌回忆。"}</section>
        <section class="report-box"><div class="report-caption"><h2>去年的今天</h2><small>${history.anniversary || ""}</small></div>
        ${history.memories.slice(0, 5).map(song => '<div class="memory-song"><b>' + escape(song.name) + '</b><small>' + shortDuration(song.ms) + '</small></div>').join("") || "去年这一天没有本机记录。"}</section></div>`;
    }

    function draw() {
      if (getView() !== "listening" || !listening) return;
      const now = new Date(), today = namespace._listening.dayKey(now);
      const { start, end } = namespace._listening.bounds(reportKind, reportAnchor);
      const current = now >= start && now < end, year = start.getFullYear(), month = start.getMonth();
      const archive = reportPage === "memories", daily = reportDay > 0;
      const data = listening.period(reportKind, reportAnchor, reportDay);
      const label = reportKind === "week" ? data.dates[0].replaceAll("-", ".") + " – " + data.dates[6].slice(data.dates[6].slice(0, 4) === data.dates[0].slice(0, 4) ? 5 : 0).replaceAll("-", ".") :
        year + " 年" + (reportKind === "month" ? " " + (month + 1) + " 月" : "");
      const minutes = Math.floor(data.ms / 60000);
      const yearly = reportKind === "year";
      const values = yearly ? data.months : data.days;
      const max = Math.max(1, ...values);
      const calendar = values.map((ms, i) => {
        const d = i + 1, future = yearly ? current && i > now.getMonth() : data.dates[i] > today;
        const detail = (yearly ? d + " 月" : dateLabel(data.dates[i])) + " · " + (ms ? shortDuration(ms) : "暂无记录");
        return '<button data-day="' + d + '" data-heat="' + Math.ceil(ms / max * 4) + '" aria-pressed="' + (reportDay === d) + '" title="' + detail + '" aria-label="' + detail + '"' +
          (future ? ' disabled' : '') + (!yearly && data.dates[i] === today ? ' aria-current="date"' : '') +
          (i || yearly ? '' : ' style="grid-column:' + ((start.getDay() + 6) % 7 + 1) + '"') + '>' +
          (yearly ? d + " 月" : Number(data.dates[i].slice(8))) + '</button>';
      }).join("");
      const ranked = data[reportTab].slice(0, 5);
      const rows = ranked.map((item, i) => '<div class="rank-row"><em>0' + (i + 1) + '</em><div class="rank-name"><strong>' +
        escape(item.name) + '</strong>' + (item.artists ? '<small>' + escape(item.artists.join(" / ") || "未知歌手") + '</small>' : '') +
        '<i style="width:' + (100 * item.ms / ranked[0].ms) + '%"></i></div><span>' + shortDuration(item.ms) + '</span></div>').join("");
      const focused = reportView.contains(shadow.activeElement) ? shadow.activeElement?.dataset : null;
      const part = periodNames[reportKind];
      const calendarTitle = yearly ? "每月收听" : "音乐日历";
      const history = archive || reportPage === "songsDetail" ? listening.history() : null;
      const periodLabel = daily ? data.dates[reportDay - 1] : label;
      reportView.innerHTML = `
        <div class="report-head"><h1>听歌报告</h1>
          ${buttons({ overview: "总览", songsDetail: "单曲统计", memories: "成就与回忆" }, reportPage)}
          ${archive ? '' : '<button class="share-report" data-control="poster" ' + (!data.ms ? 'disabled' : '') + '>导出海报</button>'}
        </div>
        ${archive ? milestones(history) : `
        <div class="report-period">${buttons({ week: "周报", month: "月报", year: "年报" }, reportKind)}
          <div class="report-controls">
          <button class="period" data-control="prev" aria-label="上一${part}">${icon("arrow")}</button>
          <strong>${label}</strong>
          <button class="period" data-control="next" aria-label="下一${part}" ${current ? "disabled" : ""}>${icon("arrow")}</button>
          ${!current || daily ? '<button data-control="today">本' + part + '</button>' : ""}
          ${daily ? '<button data-control="all">整' + part + '</button>' : ""}
        </div></div>
        <div class="report-summary">
          <svg class="report-wave" viewBox="0 0 510 200" preserveAspectRatio="none" aria-hidden="true" stroke="#79ffae" stroke-width="3" stroke-linecap="round">${wave}</svg>
          <p>${daily ? dateLabel(periodLabel) : "全" + part}听歌时长</p>
          <div class="report-time">${minutes >= 60 ? '<strong>' + Math.floor(minutes / 60) + '</strong>小时' : ""}<strong>${minutes ? minutes % 60 : Math.floor(data.ms / 1000)}</strong>${minutes || !data.ms ? "分钟" : "秒"}</div>
          <div class="report-stats">${daily ? "" : '<span><b>' + data.days.filter(Boolean).length + '</b> 天听歌</span>'}
            <span><b>${data.tracks.length}</b> 首歌曲</span><span><b>${data.artists.length}</b> 位歌手</span></div>
        </div>
        ${reportPage === "songsDetail" ? songDetails(data, history) : `
        ${graph(data, today)}
        <div class="report-columns">
          <section class="report-box"><div class="report-caption"><h2>${calendarTitle}</h2>
            <div class="report-legend">少 ${[0, 1, 2, 3, 4].map(n => '<i data-heat="' + n + '"></i>').join("")} 多</div>
          </div><div class="report-grid ${reportKind}">${yearly ? "" : [..."一二三四五六日"].map(d => "<span>" + d + "</span>").join("")}${calendar}</div>
          <p class="report-hint">${yearly ? "点击月份查看月报" : daily ? "再次点击已选日期返回整" + part : "点击日期查看当天时段和排行"}</p></section>
          <section class="report-box"><div class="report-caption"><h2>${daily ? "当天" : part + "度"}排行</h2>
            ${buttons({ tracks: "歌曲", artists: "歌手" }, reportTab)}</div>
            ${rows || '<p class="report-hint">这段时间还没有听歌记录。</p>'}
          </section>
        </div>`}`}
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
