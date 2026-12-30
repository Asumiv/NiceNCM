(function (root) {
  "use strict";
  const ns = root.NiceNCM;
  const sizes = { square: [1080, 1080], portrait: [1080, 1440], wide: [1920, 1080] };
  const fields = ["text", "translation", "romanization"];
  const family = '"Segoe UI", "Microsoft YaHei UI", "Microsoft YaHei", sans-serif';
  const font = (size, bold) => (bold ? "700 " : "400 ") + size + "px " + family;

  function wrap(ctx, text, width) {
    const rows = [];
    let current = "";
    function flush() {
      if (current.trim()) rows.push(current.trim());
      current = "";
    }
    for (const token of text.match(/[a-zA-Z0-9'’-]+|\s+|./gu) || []) {
      if (ctx.measureText(current + token).width > width) flush();
      if (ctx.measureText(token).width > width) {
        for (const ch of token) {
          if (ctx.measureText(current + ch).width > width) flush();
          current += ch;
        }
      } else if (current || token.trim()) current += token;
    }
    flush();
    return rows;
  }

  function layout(ctx, groups, width, height) {
    // Keep complete lines and their translations together. Never crop an excerpt.
    if (!groups.length || groups.length > 18 || groups.some(group => group.some(text => text.length > 1200))) return null;
    fit: for (let size = 86; size >= 30; size -= 4) {
      const rows = [];
      let y = 0;
      for (const group of groups) {
        for (const [index, text] of group.entries()) {
          const px = index ? Math.round(size * .63) : size;
          ctx.font = font(px, !index);
          for (const row of wrap(ctx, text, width)) {
            rows.push({ text: row, font: ctx.font, aux: index > 0, y: y + px * .71 });
            y += px * 1.42;
          }
        }
        if (y > height) continue fit;
        y += size * .46;
      }
      if (y <= height + size * .46 && rows.length) {
        return { rows, height: y - size * .46 };
      }
    }
    return null;
  }

  function draw(canvas, groups, title, artist, palette, shape, transparent) {
    const [w, h] = sizes[shape];
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    const margin = shape === "wide" ? 116 : 84;
    const inner = w - 2 * margin;
    const block = layout(ctx, groups, inner, h - 394);
    if (!block) return false;
    if (!transparent) {
      const gradient = ctx.createLinearGradient(w, 0, 0, h);
      gradient.addColorStop(0, palette.inactive);
      gradient.addColorStop(.34, palette.background);
      gradient.addColorStop(1, "#0c0d16");
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, w, h);
      // A record catching light in the top-right corner.
      ctx.strokeStyle = "rgba(255,255,255,.13)";
      ctx.lineWidth = 1.5;
      for (let radius = 112; radius < 510; radius += radius < 200 ? 16 : 9) {
        ctx.beginPath();
        ctx.arc(w - 48, 6, radius, 0, 2 * Math.PI);
        ctx.stroke();
      }
      const shade = ctx.createLinearGradient(0, 0, 0, h);
      shade.addColorStop(0, "rgba(0,0,0,.03)");
      shade.addColorStop(.35, "rgba(0,0,0,.34)");
      shade.addColorStop(1, "rgba(0,0,0,.14)");
      ctx.fillStyle = shade;
      ctx.fillRect(0, 0, w, h);
    } else {
      ctx.shadowColor = "rgba(0,0,0,.8)";
      ctx.shadowBlur = 7;
      ctx.shadowOffsetY = 2;
    }
    ctx.textBaseline = "middle";
    ctx.fillStyle = palette.inactive;
    ctx.font = 'bold 172px Georgia, serif';
    ctx.fillText("“", margin - 8, 150);
    const start = 170 + (h - 394 - block.height) / 2;
    for (const row of block.rows) {
      ctx.font = row.font;
      ctx.fillStyle = row.aux ? palette.inactive : "#fff";
      ctx.fillText(row.text, margin, start + row.y);
    }
    ctx.fillStyle = "rgba(255,255,255,.32)";
    ctx.fillRect(margin, h - 181, inner, 2);
    function label(text, y, size, bold) {
      ctx.font = font(size, bold);
      const max = inner - 236;
      if (ctx.measureText(text).width > max) {
        let result = "";
        for (const ch of text) {
          if (ctx.measureText(result + ch + "…").width > max) break;
          result += ch;
        }
        text = result + "…";
      }
      ctx.fillStyle = bold ? "#fff" : palette.inactive;
      ctx.fillText(text, margin, y);
    }
    label(title, h - 116, 38, true);
    label(artist, h - 64, 28, false);
    const x = w - margin - 197;
    [14, 30, 46, 24, 36, 16].forEach((height, i) => {
      ctx.fillRect(x + i * 9, h - 90 - height / 2, 5, height);
    });
    ctx.font = font(27, true);
    ctx.fillText("NiceNCM", x + 64, h - 90);
    return true;
  }

  async function output(canvas, action, title) {
    if (root.__NiceNCMToken && root.__NiceNCMBridgePort && ns._bridgeUrl) {
      const { width, height } = canvas;
      const rgba = canvas.getContext("2d").getImageData(0, 0, width, height).data;
      const body = new Uint8Array(8 + rgba.length);
      const header = new DataView(body.buffer);
      header.setUint32(0, width, true);
      header.setUint32(4, height, true);
      body.set(rgba, 8);
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      try {
        const result = await root.fetch(ns._bridgeUrl("lyric-card/" + action), {
          method: "POST", credentials: "omit", redirect: "error", body, signal: controller.signal,
          headers: { "X-NiceNCM-Token": root.__NiceNCMToken }
        });
        if (!result.ok || !(await result.json()).ok) throw Error();
        return action === "save" ? "已保存到「下载」文件夹" : "已复制图片";
      } finally { clearTimeout(timeout); }
    }
    if (action === "save") {
      const link = canvas.ownerDocument.createElement("a");
      link.href = canvas.toDataURL("image/png");
      link.download = "NiceNCM-" + title.replace(/[\\/:*?"<>|]/g, "_").slice(0, 80) + ".png";
      link.click();
      return "已请求下载 PNG";
    }
    const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/png"));
    await root.navigator.clipboard.write([new root.ClipboardItem({ "image/png": blob })]);
    return "已复制图片";
  }

  const style = `
    dialog#lyric-card {width:min(880px,96vw);max-width:96vw;max-height:94vh;margin:auto;
      border-radius:20px;padding:0;overflow:auto;line-height:1.45;--faint:rgba(130,135,145,.13);
      --selected:var(--accent,#68afef);-webkit-app-region:no-drag}
    #lyric-card button {display:inline-flex;align-items:center;justify-content:center;gap:8px;width:auto;
      height:auto;min-height:32px;border:0;border-radius:9px;padding:7px 12px;font-weight:600;
      font-family:inherit;font-size:13px;line-height:1.45;color:inherit;background:transparent;cursor:pointer}
    #lyric-card button:hover {background:var(--faint)}
    #lyric-card button:disabled {opacity:.35;cursor:default}
    #lyric-card button:focus-visible {outline:2px solid var(--selected);outline-offset:-2px}
    #lyric-card .lc-head,#lyric-card .lc-actions,#lyric-card .lc-options {display:flex;align-items:center;gap:6px}
    #lyric-card .lc-head {padding:16px 20px 14px 24px;border-bottom:1px solid var(--faint);font-size:18px}
    #lyric-card .lc-head span {font-size:12px;opacity:.7;margin-left:6px}
    #lyric-card .lc-head button:first-of-type {margin-left:auto}
    #lyric-card .lc-head button:last-child {font-size:21px;padding:1px 10px}
    #lyric-card .lc-body {display:grid;grid-template-columns:42% 58%;grid-template-rows:minmax(0,1fr);height:clamp(330px,64vh,560px)}
    #lyric-card .lc-list {overflow:auto;overscroll-behavior:contain;padding:12px}
    #lyric-card .lc-list button {width:100%;justify-content:flex-start;text-align:left;padding:12px;gap:12px;
      font-size:14px;white-space:normal;overflow-wrap:anywhere}
    #lyric-card .lc-list button::before {content:"";border:1px solid currentColor;border-radius:50%;
      opacity:.4;flex:none;width:18px;height:18px;text-align:center;font-size:12px;line-height:18px}
    #lyric-card .lc-list button[aria-pressed=true]::before {content:"✓";opacity:1;color:var(--accent-ink,#121518);background:var(--selected);border-color:var(--selected)}
    #lyric-card button[aria-pressed=true] {background:var(--faint);font-weight:700}
    #lyric-card .lc-options button[aria-pressed=true] {box-shadow:inset 0 0 0 1.5px var(--selected)}
    #lyric-card .lc-edit {display:flex;flex-direction:column;gap:12px;min-width:0;min-height:0;background:var(--faint);padding:20px}
    #lyric-card .lc-view {display:flex;justify-content:center;align-items:center;flex:1;min-height:0}
    #lyric-card canvas {width:auto;height:auto;max-width:100%;max-height:100%;border-radius:6px;box-shadow:0 6px 18px #0003}
    #lyric-card canvas.clear {background:repeating-conic-gradient(#51545b 0 25%,#62656c 0 50%) 0/18px 18px}
    #lyric-card .lc-options {justify-content:center;flex-wrap:wrap}
    #lyric-card .lc-options button {padding:6px 10px}
    #lyric-card .lc-actions {padding:14px 20px;border-top:1px solid var(--faint)}
    #lyric-card [role=status] {margin-right:auto;font-size:12px;opacity:.8}
    #lyric-card .lc-actions button {padding:10px 18px;background:var(--faint);font-weight:650;flex:none}
    #lyric-card .lc-actions button:last-child {background:var(--selected);color:var(--accent-ink,#10141a)}
    #lyric-card .lc-actions button:enabled:hover {filter:brightness(1.1)}
    @media(max-width:700px) {
      #lyric-card .lc-body {grid-template-columns:40% 60%}
      #lyric-card .lc-edit {padding:10px;gap:6px}
      #lyric-card .lc-options button {padding:5px 6px;font-size:12px}
      #lyric-card .lc-actions {padding:10px}
    }`;

  function open(app, song, lines, active, aux, cover, close) {
    const doc = app.ownerDocument, sdk = ns.sdk;
    const title = song.name || "未知歌曲", artist = sdk.presentation.artists(song);
    const dialog = doc.createElement("dialog");
    dialog.id = "lyric-card";
    dialog.setAttribute("aria-label", "分享歌词");
    dialog.innerHTML = `<style>${style}</style>
      <div class="lc-head"><strong>分享歌词</strong><span></span>
        <button data-clear>清空</button><button data-close aria-label="关闭">×</button></div>
      <div class="lc-body">
        <div class="lc-list" role="group" aria-label="选择歌词"></div>
        <div class="lc-edit">
          <div class="lc-view"><canvas aria-label="卡片预览"></canvas></div>
          <div class="lc-options" role="group" aria-label="图片比例">
            <button data-shape="square">正方形</button><button data-shape="portrait">竖版</button>
            <button data-shape="wide">横版</button></div>
          <div class="lc-options" role="group" aria-label="卡片内容">
            <button data-field="text">原文</button><button data-field="translation">译文</button>
            <button data-field="romanization">罗马音</button><button data-transparent>透明背景</button></div>
        </div>
      </div>
      <div class="lc-actions"><span role="status"></span><button data-output="copy">复制图片</button>
        <button data-output="save">保存 PNG</button></div>`;
    const $ = selector => dialog.querySelector(selector);
    const list = $(".lc-list"), canvas = $("canvas"), status = $('[role="status"]');
    const selected = new Set(), visible = new Set(["text"]);
    const rows = [];
    let palette = sdk.coverColors.fallback, shape = "square", transparent = false, busy = false;
    lines.forEach((line, i) => {
      if (!line.text?.trim() || line.intro) return;
      const button = doc.createElement("button");
      button.textContent = line.text;
      button.dir = "auto";
      button.dataset.row = rows.length;
      button.setAttribute("aria-pressed", "false");
      list.appendChild(button);
      rows.push({ line, button, i });
    });
    if (!rows.length) return;
    const initial = rows.find(row => row.i >= active) || rows[rows.length - 1];
    selected.add(initial);
    initial.button.setAttribute("aria-pressed", "true");
    for (const field of fields) {
      const button = $(`[data-field="${field}"]`);
      button.disabled = !rows.some(row => row.line[field]?.trim());
      if (!button.disabled && (aux === "both" || field === aux)) visible.add(field);
    }

    function refresh() {
      const groups = [...selected].sort((a, b) => a.i - b.i).map(({ line }) =>
        fields.filter(key => visible.has(key)).map(key => line[key]?.trim()).filter(Boolean));
      $(".lc-head span").textContent = `已选 ${groups.length} 句`;
      $("[data-clear]").disabled = !groups.length;
      for (const button of dialog.querySelectorAll(".lc-options button")) {
        const { field, shape: ratio } = button.dataset;
        button.setAttribute("aria-pressed", field ? visible.has(field) : ratio ? ratio === shape : transparent);
      }
      canvas.classList.toggle("clear", transparent);
      let error = "";
      if (!groups.length) error = "请选择一句或多句歌词";
      else if (!visible.size) error = "请选择要展示的内容";
      else if (groups.some(group => !group.length)) error = "部分选句缺少所选内容，请勾选原文";
      else if (!draw(canvas, groups, title, artist, palette, shape, transparent)) error = "内容过长，请减少选句或改用竖版";
      canvas.hidden = !!error;
      status.textContent = error || sizes[shape].join(" × ") + " px";
      for (const button of dialog.querySelectorAll("[data-output]")) button.disabled = !!error || busy;
    }
    dialog.onkeydown = event => event.stopPropagation();
    dialog.oncancel = event => { event.preventDefault(); close(); };
    dialog.onclick = async event => {
      event.stopPropagation();
      const button = event.target.closest("button");
      if (!button || button.disabled) return;
      const d = button.dataset;
      if ("close" in d) return close();
      if (busy) return;
      if (d.output) {
        busy = true;
        for (const action of dialog.querySelectorAll("[data-output]")) action.disabled = true;
        status.textContent = "正在导出…";
        let message;
        try { message = await output(canvas, d.output, title); }
        catch (_) { message = d.output === "copy" ? "复制失败，请重试或保存 PNG" : "保存失败，请检查下载目录或复制图片"; }
        busy = false;
        if (dialog.open) {
          refresh();
          status.textContent = message;
        }
        return;
      }
      if (d.row !== undefined) {
        const row = rows[d.row];
        if (selected.has(row)) selected.delete(row);
        else selected.add(row);
        button.setAttribute("aria-pressed", selected.has(row));
      } else if ("clear" in d) {
        for (const row of selected) row.button.setAttribute("aria-pressed", "false");
        selected.clear();
      } else if (d.shape) shape = d.shape;
      else if (d.field) {
        if (visible.has(d.field)) visible.delete(d.field);
        else visible.add(d.field);
      } else if ("transparent" in d) transparent = !transparent;
      refresh();
    };
    app.appendChild(dialog);
    refresh();
    dialog.showModal();
    initial.button.focus({ preventScroll: true });
    list.scrollTop = initial.button.offsetTop - list.offsetTop - (list.clientHeight - initial.button.offsetHeight) / 2;
    sdk.coverColors.forSong(song, cover).then(colors => {
      if (dialog.open && !busy) {
        palette = colors;
        refresh();
      }
    }).catch(() => {});
    return dialog;
  }

  function mount(app, button) {
    button.innerHTML = '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8" aria-hidden="true"><path d="M12 15V3m-5 5 5-5 5 5M5 11H4v9h16v-9h-1"/></svg>';
    button.disabled = true;
    let dialog;
    function close() {
      if (!dialog) return;
      dialog.close();
      dialog.remove();
      dialog = null;
    }
    return {
      update(song, lines, active, aux, cover) {
        button.disabled = !song || !lines.some(line => line.text?.trim() && !line.intro);
        button.onclick = () => {
          if (button.disabled || dialog?.open) return;
          dialog = open(app, song, lines, active(), aux(), cover(), close);
        };
      },
      dispose() {
        close();
        button.onclick = null;
      }
    };
  }
  ns._lyricCard = Object.freeze({ mount });
})(window);
