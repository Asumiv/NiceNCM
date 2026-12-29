(function (ns) {
  "use strict";

  const toolbar = `
    <div class="queue-tools">
      <div class="queue-field">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></svg>
        <input id="queue-search" type="search" maxlength="128" autocomplete="off" spellcheck="false"
          placeholder="搜索歌名、歌手或专辑" aria-label="在待播清单中搜索歌名、歌手或专辑" aria-controls="queue-tracks">
        <button id="queue-clear" type="button" aria-label="清空搜索" title="清空搜索" hidden>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="m6 6 12 12M6 18 18 6"/></svg>
        </button>
      </div>
      <button id="queue-locate" type="button" title="定位当前歌曲" aria-label="定位当前歌曲">定位当前</button>
    </div>
    <p id="queue-detail" role="status"></p>`;
  const styles = `
    #queue-panel { --queue-muted:var(--sub,var(--secondary)); --queue-wash:var(--soft,var(--wash)); }
    .queue-tools { display:flex; align-items:center; gap:8px; margin:8px 0; font-size:13px; }
    .queue-field { min-width:0; flex:1; display:flex; gap:6px; align-items:center; background:var(--queue-wash);
      border:1px solid var(--line); border-radius:var(--queue-radius,16px); height:34px; padding:0 4px 0 10px; }
    .queue-field:focus-within { border-color:var(--accent); }
    .queue-field svg { width:16px; height:16px; color:var(--queue-muted); }
    #queue-search { border:0; padding:0; outline:none; min-width:0; flex:1; color:inherit; background:none; height:100%; }
    #queue-search::placeholder { color:var(--queue-muted); }
    #queue-search::-webkit-search-cancel-button { display:none; }
    #queue-panel #queue-clear { width:24px; height:24px; border-radius:50%; display:grid; place-items:center; padding:0; flex:none; }
    #queue-panel #queue-locate { padding:0 8px; height:32px; width:auto; flex:none; border-radius:var(--queue-radius,16px); font-size:13px; font-weight:600; }
    #queue-panel .queue-tools button:hover:enabled { background:var(--queue-wash); }
    #queue-panel button:focus-visible { outline:2px solid var(--accent); outline-offset:-2px; }
    #queue-detail { color:var(--queue-muted); font-size:12px; margin:0; line-height:18px; }
    #queue-tracks .drop { box-shadow:inset 0 0 0 2px var(--accent); }
    #queue-tracks [draggable="true"] { cursor:grab; }
  `;

  // Filtering is a projection onto the original queue. Never pass the filtered
  // array to play(), and never use a search result's position as a queue index.
  function mount({ shadow, $, getState, rowHeight, createRow, activeClass, move }) {
    const panel = $("#queue-panel"), scroll = $("#queue-scroll"), list = $("#queue-tracks");
    const input = $("#queue-search"), clear = $("#queue-clear"), locate = $("#queue-locate"), detail = $("#queue-detail");
    const rows = new Map();
    let queue = null, matches = null, query = "", searchText = null;
    let drag = null, frame = null, height = 0, disposed = false;
    const count = () => matches ? matches.length : queue.length;
    const indexOf = position => matches ? matches[position] : position;
    const normalize = value => value.normalize("NFKC").toLowerCase().trim();
    function filter() {
      if (!query) { matches = searchText = null; return; }
      const words = query.split(/\s+/);
      if (!searchText) searchText = queue.map(song => {
        const artists = (song.ar || song.artists || []).map(artist => artist?.name).join(" ");
        return normalize([song.name, artists, (song.al || song.album)?.name].join(" "));
      });
      matches = [];
      searchText.forEach((text, index) => { if (words.every(word => text.includes(word))) matches.push(index); });
    }
    function clearRows() {
      if (frame !== null) cancelAnimationFrame(frame);
      frame = drag = null;
      rows.clear();
      list.textContent = "";
    }
    function hide() {
      clearRows();
      input.value = query = "";
      queue = matches = searchText = null;
    }
    function renderRows() {
      if (disposed || panel.hidden || !queue) return;
      const current = getState().song;
      const size = count(), top = scroll.scrollTop;
      const start = Math.max(0, Math.floor(top / height) - 6);
      const end = Math.min(size, Math.ceil((top + scroll.clientHeight) / height) + 6);
      for (const [position, row] of rows) {
        if (position >= start && position < end) continue;
        if (drag?.row === row || row.contains(shadow.activeElement)) continue;
        row.remove();
        rows.delete(position);
      }
      // Reuse overlapping rows for smooth scrolling, keyboard focus and dragging.
      let anchor = null;
      for (let position = end - 1; position >= start; --position) {
        const index = indexOf(position), song = queue[index];
        let row = rows.get(position);
        if (!row) {
          row = createRow(song, index);
          row.dataset.index = index;
          row.dataset.position = position;
          row.draggable = !matches;
          row.title = matches ? "清空搜索后可拖动排序" : "拖动调整顺序";
          row.style.top = position * height + "px";
          if (row.getAttribute("role") === "listitem") {
            row.setAttribute("aria-posinset", position + 1);
            row.setAttribute("aria-setsize", size);
          }
          rows.set(position, row);
          list.insertBefore(row, anchor);
        }
        anchor = row;
      }
      // A focused or dragged row can remain mounted outside the viewport.
      for (const [position, row] of rows) {
        const active = !!current && String(queue[indexOf(position)].id) === String(current.id);
        if (row.classList.contains(activeClass) === active) continue;
        row.classList.toggle(activeClass, active);
        if (active) row.setAttribute("aria-current", "true");
        else row.removeAttribute("aria-current");
      }
    }
    function draw(center = false) {
      if (disposed || panel.hidden) return;
      const state = getState(), text = normalize(input.value);
      const changed = text !== query, nextHeight = rowHeight();
      if (queue !== state.queue || changed || nextHeight !== height) {
        clearRows();
        if (queue !== state.queue) searchText = null;
        queue = state.queue;
        height = nextHeight;
        query = text;
        filter();
        list.style.height = count() * height + "px";
      }
      clear.hidden = !input.value;
      locate.disabled = !state.song || !queue.length;
      detail.textContent = matches
        ? matches.length ? "找到 " + count() + " 首 · 共 " + queue.length + " 首" : "没有找到歌曲，试试其他关键词"
        : queue.length ? queue.length + " 首歌曲 · " + (state.shuffle ? "随机播放" : "顺序播放") : "选择一首歌曲开始播放";
      if (matches && changed) scroll.scrollTop = 0;
      if (center && !matches) {
        const index = queue.findIndex(song => String(song.id) === String(state.song?.id));
        scroll.scrollTop = Math.max(0, index - 1) * height;
      }
      renderRows();
    }
    function schedule() {
      if (disposed || panel.hidden || frame !== null) return;
      frame = requestAnimationFrame(() => { frame = null; renderRows(); });
    }
    function reset() {
      input.value = "";
      draw(true);
      input.focus();
    }
    function primary(position) {
      const row = rows.get(position);
      return row?.matches("button") ? row : row?.querySelector("[data-queue-play]");
    }
    function focusRow(position) {
      if (position < 0 || position >= count()) return;
      const top = position * height + parseFloat(getComputedStyle(scroll).paddingTop);
      if (top < scroll.scrollTop) scroll.scrollTop = top;
      else if (top + height > scroll.scrollTop + scroll.clientHeight) scroll.scrollTop = Math.ceil(top + height - scroll.clientHeight);
      renderRows();
      primary(position)?.focus({ preventScroll: true });
    }
    clear.onclick = reset;
    locate.onclick = () => {
      input.value = "";
      draw(true);
      const id = getState().song?.id;
      focusRow(queue.findIndex(song => String(song.id) === String(id)));
    };
    input.oninput = event => { if (!event.isComposing) draw(!input.value.trim()); };
    input.oncompositionend = () => draw(!input.value.trim());
    panel.onkeydown = event => {
      if (event.isComposing || event.defaultPrevented || event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return;
      const key = event.key, row = event.target.closest("[data-position]");
      if (key === "Escape" && input.value) reset();
      else if (event.target === input && key === "Enter" && matches) {
        if (!event.repeat && matches.length) { scroll.scrollTop = 0; renderRows(); primary(0)?.click(); }
      } else if (event.target === input && key === "ArrowDown") focusRow(0);
      else if (row && ["ArrowDown", "ArrowUp", "Home", "End"].includes(key)) {
        const position = Number(row.dataset.position);
        if (key === "ArrowUp" && !position) input.focus();
        else focusRow(key === "Home" ? 0 : key === "End" ? count() - 1 : position + (key === "ArrowDown" ? 1 : -1));
      } else return;
      event.preventDefault();
      event.stopPropagation();
    };
    function clearDrop() { list.querySelector(".drop")?.classList.remove("drop"); }
    list.ondragstart = event => {
      const row = event.target.closest("[data-index]");
      if (!row || matches || !event.dataTransfer) { event.preventDefault(); return; }
      drag = { row, queue, index: Number(row.dataset.index) };
      // Local song IDs contain a path. Only expose the row number to drag targets.
      event.dataTransfer.setData("text/plain", String(drag.index));
      event.dataTransfer.effectAllowed = "move";
    };
    list.ondragover = event => {
      if (!drag || drag.queue !== getState().queue) return;
      event.preventDefault();
      clearDrop();
      event.target.closest("[data-index]")?.classList.add("drop");
    };
    list.ondragend = () => { clearDrop(); drag = null; schedule(); };
    list.ondrop = event => {
      if (!drag) return;
      event.preventDefault();
      const from = drag, row = event.target.closest("[data-index]");
      list.ondragend();
      if (row && from.queue === getState().queue && from.index !== Number(row.dataset.index)) move(from.index, Number(row.dataset.index));
    };
    scroll.addEventListener("scroll", schedule, { passive: true });
    const resize = new ResizeObserver(() => draw());
    resize.observe(scroll);
    function dispose() {
      disposed = true;
      resize.disconnect();
      scroll.removeEventListener("scroll", schedule);
      clear.onclick = locate.onclick = input.oninput = input.oncompositionend = panel.onkeydown = null;
      list.ondragstart = list.ondragover = list.ondragend = list.ondrop = null;
      hide();
    }
    return { draw, hide, dispose };
  }
  ns._queueUI = { toolbar, styles, mount };
})(window.NiceNCM);
