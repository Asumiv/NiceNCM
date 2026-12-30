(function (root) {
  "use strict";

  var namespace = root.NiceNCM;
  var spotify = namespace._spotify || (namespace._spotify = {});

  function mountQueue({ shadow, $, doc, state, player, trackCopy, comments, isLyricsOpen, closeLyrics }) {
    const panel = $("#queue-panel");
    const queue = namespace._queueUI.mount({
      shadow, $, activeClass: "current", rowHeight: () => 58,
      getState: () => ({ queue: state.queue, song: state.current, shuffle: state.shuffle }),
      move: (from, to) => player.moveQueue(from, to),
      createRow(song) {
        const row = doc.createElement("div");
        row.className = "queue-track";
        row.dataset.queueId = song.id;
        row.setAttribute("role", "listitem");
        row.innerHTML = trackCopy(song, "queue-play") + spotify.icon("music");
        return row;
      }
    });
    function toggle(open) {
      if (open) comments.close();
      if (open && isLyricsOpen()) closeLyrics();
      const restore = !open && panel.contains(shadow.activeElement);
      panel.hidden = !open;
      $("#right-dock")?.classList.toggle("is-empty", !open);
      $("#queue-toggle").setAttribute("aria-expanded", String(open));
      if (open) { queue.draw(true); $("#close-queue").focus(); }
      else { queue.hide(); if (restore) $("#queue-toggle").focus(); }
    }
    $("#queue-toggle").onclick = () => toggle(panel.hidden);
    $("#close-queue").onclick = () => toggle(false);
    return { ...queue, isOpen: () => !panel.hidden, toggle };
  }
  spotify.mountQueue = mountQueue;
})(window);
