// Shared lyric timing offset & source switcher popover for Spotify and Apple Music lyrics views.
(function (root) {
  "use strict";
  const ns = root.NiceNCM;
  if (!ns || ns._lyricTune) return;

  const tuneIcon = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/><circle cx="9" cy="6" r="2" fill="currentColor"/><circle cx="15" cy="12" r="2" fill="currentColor"/><circle cx="11" cy="18" r="2" fill="currentColor"/></svg>';
  const SOURCES = [
    ["auto", "自动"],
    ["amll", "AMLL"],
    ["netease", "网易云"],
    ["lrclib", "LRCLIB"]
  ];

  const popoverStyles = `
    .lt-pop { position:fixed; z-index:2147483647; width:276px; padding:14px 15px; border-radius:14px;
      background:#1f2128; color:#f4f5f8; border:1px solid #ffffff1f; box-shadow:0 16px 44px #00000066;
      font:13px/1.45 "Segoe UI","Microsoft YaHei UI",sans-serif; box-sizing:border-box; }
    .lt-pop.light { background:#ffffff; color:#1f232c; border-color:#e2e5ec; box-shadow:0 14px 36px #18203228; }
    .lt-pop[hidden] { display:none !important; }
    .lt-head { display:flex; align-items:center; justify-content:space-between; margin-bottom:10px; }
    .lt-head strong { font-size:13.5px; font-weight:650; }
    .lt-head small { font-size:11.5px; opacity:.72; }
    .lt-section { margin-top:10px; }
    .lt-label { display:flex; align-items:center; justify-content:space-between; font-size:12px; opacity:.78; margin-bottom:6px; }
    .lt-offset { display:grid; grid-template-columns:repeat(4, minmax(0, 1fr)); gap:6px; }
    .lt-sources { display:grid; grid-template-columns:repeat(2, minmax(0, 1fr)); gap:6px; }
    .lt-pop button { all:unset; box-sizing:border-box; cursor:pointer; text-align:center; padding:6px 8px;
      border-radius:8px; font-size:12px; font-weight:600; background:#ffffff14; color:inherit;
      border:1px solid transparent; transition:background .15s, border-color .15s; }
    .lt-pop.light button { background:#f2f4f8; }
    .lt-pop button:hover:not(:disabled) { background:#ffffff24; }
    .lt-pop.light button:hover:not(:disabled) { background:#e6eaf2; }
    .lt-pop button[aria-pressed="true"] { border-color:var(--accent, #fa4059); color:var(--accent, #fa4059); background:rgba(var(--accent-rgb, 250, 64, 89), .14); }
    .lt-pop button:disabled { opacity:.42; cursor:default; }
    .lt-foot { display:flex; align-items:center; justify-content:space-between; margin-top:11px; padding-top:9px;
      border-top:1px solid #ffffff16; font-size:11.5px; opacity:.75; }
    .lt-pop.light .lt-foot { border-top-color:#e8ebf0; }
    .lt-pop .lt-reset { padding:3px 9px; font-size:11.5px; }
  `;

  function formatOffset(ms) {
    const sec = (Number(ms) || 0) / 1000;
    if (sec === 0) return "0.0s";
    return (sec > 0 ? "+" : "") + sec.toFixed(1) + "s";
  }

  function mount(hostRoot, trigger, lyrics) {
    if (!hostRoot || !trigger || !lyrics || typeof lyrics.setOffset !== "function") {
      return { dispose() {}, close() {} };
    }
    trigger.innerHTML = tuneIcon;
    trigger.title = "歌词校时与来源";
    trigger.setAttribute("aria-label", "歌词校时与来源");
    trigger.setAttribute("aria-haspopup", "dialog");
    trigger.setAttribute("aria-expanded", "false");

    const shadowRoot = hostRoot.getRootNode?.();
    const container = shadowRoot && shadowRoot.host ? shadowRoot : hostRoot;
    if (!container.querySelector("style[data-lt-style]")) {
      const style = hostRoot.ownerDocument.createElement("style");
      style.dataset.ltStyle = "1";
      style.textContent = popoverStyles;
      container.appendChild(style);
    }

    const pop = hostRoot.ownerDocument.createElement("div");
    pop.className = "lt-pop";
    pop.setAttribute("role", "dialog");
    pop.setAttribute("aria-label", "歌词校时与来源");
    pop.hidden = true;
    pop.innerHTML = `
      <div class="lt-head"><strong>歌词校时与来源</strong><small id="lt-current-source"></small></div>
      <div class="lt-section">
        <div class="lt-label"><span>时间偏移</span><strong id="lt-offset-val">0.0s</strong></div>
        <div class="lt-offset">
          <button type="button" data-lt-nudge="-500" title="歌词提前 0.5 秒">-0.5s</button>
          <button type="button" data-lt-nudge="-100" title="歌词提前 0.1 秒">-0.1s</button>
          <button type="button" data-lt-nudge="100" title="歌词延后 0.1 秒">+0.1s</button>
          <button type="button" data-lt-nudge="500" title="歌词延后 0.5 秒">+0.5s</button>
        </div>
      </div>
      <div class="lt-section">
        <div class="lt-label"><span>歌词来源</span><small>按歌曲记住</small></div>
        <div class="lt-sources">
          ${SOURCES.map(([id, label]) => '<button type="button" data-lt-source="' + id + '" aria-pressed="false">' + label + '</button>').join("")}
        </div>
      </div>
      <div class="lt-foot">
        <span>负值提前 · 正值延后</span>
        <button type="button" class="lt-reset" data-lt-reset>重置</button>
      </div>
    `;
    hostRoot.appendChild(pop);

    let open = false;
    let latest = lyrics.getState();

    function isLight() {
      if (hostRoot.classList.contains("stage-fullscreen")) return false;
      if (hostRoot.classList.contains("light")) return true;
      if (hostRoot.classList.contains("am") && !hostRoot.classList.contains("dark")) return true;
      return false;
    }

    function position() {
      const rect = trigger.getBoundingClientRect();
      const width = pop.offsetWidth || 276;
      const height = pop.offsetHeight || 210;
      const left = Math.max(8, Math.min(root.innerWidth - width - 8, rect.right - width));
      const below = rect.bottom + 8 + height <= root.innerHeight - 8;
      const top = below ? rect.bottom + 8 : Math.max(8, rect.top - height - 8);
      pop.style.left = left + "px";
      pop.style.top = top + "px";
    }

    function render(state) {
      latest = state || latest;
      const hasSong = !!latest?.song;
      const local = !!latest?.song?.localPath;
      const offsetMs = Number(latest?.offsetMs) || 0;
      const pref = latest?.preferredSource || "auto";
      const modified = offsetMs !== 0 || pref !== "auto";
      trigger.disabled = !hasSong;
      trigger.classList.toggle("on", modified);
      trigger.classList.toggle("active", open || modified);
      pop.classList.toggle("light", isLight());

      const srcLabel = latest?.source ? "当前：" + latest.source : (latest?.status === "loading" ? "加载中…" : "未匹配");
      pop.querySelector("#lt-current-source").textContent = srcLabel;
      pop.querySelector("#lt-offset-val").textContent = formatOffset(offsetMs);
      for (const btn of pop.querySelectorAll("[data-lt-nudge]")) {
        btn.disabled = !hasSong || !latest?.synced;
      }
      for (const btn of pop.querySelectorAll("[data-lt-source]")) {
        const id = btn.dataset.ltSource;
        btn.disabled = !hasSong || (local && id === "amll");
        btn.setAttribute("aria-pressed", String(pref === id));
      }
      const resetBtn = pop.querySelector("[data-lt-reset]");
      if (resetBtn) resetBtn.disabled = !hasSong || !modified;
    }

    function setOpen(next) {
      open = !!next && !trigger.disabled;
      pop.hidden = !open;
      trigger.setAttribute("aria-expanded", String(open));
      render(latest);
      if (open) position();
    }

    function onDocPointerDown(event) {
      if (!open) return;
      const path = event.composedPath ? event.composedPath() : [event.target];
      if (!path.includes(pop) && !path.includes(trigger)) setOpen(false);
    }
    function onDocKeyDown(event) {
      if (open && event.key === "Escape") {
        event.stopPropagation();
        setOpen(false);
        trigger.focus();
      }
    }

    trigger.onclick = event => {
      event.stopPropagation();
      setOpen(!open);
    };
    pop.onclick = event => {
      event.stopPropagation();
      const btn = event.target.closest("button");
      if (!btn || btn.disabled) return;
      if (btn.dataset.ltNudge) lyrics.nudgeOffset(Number(btn.dataset.ltNudge));
      else if (btn.dataset.ltSource) lyrics.setPreferredSource(btn.dataset.ltSource);
      else if (btn.hasAttribute("data-lt-reset")) lyrics.resetAdjustments();
    };

    const doc = hostRoot.ownerDocument;
    doc.addEventListener("pointerdown", onDocPointerDown, true);
    doc.addEventListener("keydown", onDocKeyDown, true);
    const unsubscribe = lyrics.subscribe(render);

    return {
      close() { setOpen(false); },
      syncAppearance() { pop.classList.toggle("light", isLight()); },
      dispose() {
        setOpen(false);
        unsubscribe();
        doc.removeEventListener("pointerdown", onDocPointerDown, true);
        doc.removeEventListener("keydown", onDocKeyDown, true);
        pop.remove();
      }
    };
  }

  ns._lyricTune = Object.freeze({ mount });
})(window);
