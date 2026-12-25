(function (root) {
  "use strict";

  var namespace = root.NiceNCM;
  var spotify = namespace._spotify || (namespace._spotify = {});

  function mountQueue({ shadow, $, doc, state, player, trackCopy, selected, comments, isLyricsOpen, closeLyrics, onToggle }) {
    const { icon } = spotify;
    let dragIndex = -1, dragQueue = null;
    const queueList = $("#queue-tracks");
    const queuePanel = $("#queue-panel"), queueScroll = $("#queue-scroll");
    const queueHeight = 58, queueRows = new Map();
    queueList.style.setProperty("--queue-row", queueHeight + "px");
    let queueFrame = null;

    function clearDrop() { queueList.querySelector(".drop")?.classList.remove("drop"); }

    queueList.ondragstart = event => {
      const row = event.target.closest("[data-index]");
      if (!row) return;
      dragIndex = Number(row.dataset.index);
      dragQueue = state.queue;
      event.dataTransfer.setData("text/plain", row.dataset.queueId);
      event.dataTransfer.effectAllowed = "move";
    };
    queueList.ondragover = event => {
      if (dragQueue !== state.queue) return;
      event.preventDefault();
      clearDrop();
      event.target.closest("[data-index]")?.classList.add("drop");
    };
    queueList.ondragend = () => { clearDrop(); dragQueue = null; schedule(); };
    queueList.ondrop = event => {
      event.preventDefault();
      const row = event.target.closest("[data-index]");
      const valid = dragQueue === state.queue;
      queueList.ondragend();
      if (valid && row) player.moveQueue(dragIndex, Number(row.dataset.index));
    };

    function clearRows() {
      if (queueFrame !== null) root.cancelAnimationFrame(queueFrame);
      queueFrame = null;
      dragQueue = null;
      queueRows.clear();
      queueList.textContent = "";
    }

    function schedule() {
      if (queuePanel.hidden || queueFrame !== null || state.disposed) return;
      queueFrame = root.requestAnimationFrame(() => {
        queueFrame = null;
        if (!state.disposed && !queuePanel.hidden) renderRows();
      });
    }

    function renderRows() {
      const count = state.queue.length;
      const start = Math.max(0, Math.floor(queueScroll.scrollTop / queueHeight) - 6);
      const end = Math.min(count, Math.ceil((queueScroll.scrollTop + queueScroll.clientHeight) / queueHeight) + 6);
      for (const [index, row] of queueRows) {
        if (index >= start && index < end) continue;
        if ((dragQueue && index === dragIndex) || row.contains(shadow.activeElement)) continue;
        row.remove();
        queueRows.delete(index);
      }
      // Reuse overlapping rows so a scroll cannot replace a pressed button or drag source.
      let anchor = null;
      for (let index = end - 1; index >= start; --index) {
        const song = state.queue[index];
        let row = queueRows.get(index);
        if (!row) {
          row = doc.createElement("div");
          row.className = "queue-track";
          row.draggable = true;
          row.dataset.index = index;
          row.dataset.queueId = song.id;
          row.title = "拖动调整顺序";
          row.setAttribute("role", "listitem");
          row.setAttribute("aria-posinset", index + 1);
          row.setAttribute("aria-setsize", count);
          row.style.top = index * queueHeight + "px";
          row.innerHTML = trackCopy(song, "queue-play") + icon("music");
          queueRows.set(index, row);
          queueList.insertBefore(row, anchor);
        }
        row.classList.toggle("current", !!selected(song));
        anchor = row;
      }
    }

    function draw(locate) {
      if (queuePanel.hidden) return;
      clearRows();
      const count = state.queue.length;
      $("#queue-detail").textContent = count ? count + " 首歌曲 · " + (state.shuffle ? "随机播放" : "顺序播放") : "选择一首歌曲开始播放";
      queueList.style.height = count * queueHeight + "px";
      if (locate) queueScroll.scrollTop = Math.max(0, state.queue.findIndex(selected) - 1) * queueHeight;
      renderRows();
    }

    function toggle(open) {
      if (open) comments.close();
      if (open && isLyricsOpen()) closeLyrics();
      queuePanel.hidden = !open;
      $("#right-dock")?.classList.toggle("is-empty", !open);
      $("#queue-toggle").setAttribute("aria-expanded", String(open));
      onToggle?.(open);
      if (open) { draw(true); $("#close-queue").focus(); }
      else { clearRows(); $("#queue-toggle").focus(); }
    }

    queueScroll.addEventListener("scroll", schedule, { passive: true });
    root.addEventListener("resize", schedule);
    $("#queue-toggle").onclick = function () { toggle(queuePanel.hidden); };
    $("#close-queue").onclick = function () { toggle(false); };

    return {
      isOpen() { return !queuePanel.hidden; },
      draw,
      renderRows,
      clearRows,
      toggle,
      dispose() {
        root.removeEventListener("resize", schedule);
        clearRows();
      }
    };
  }

  spotify.mountQueue = mountQueue;
})(window);
