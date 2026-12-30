(function (root) {
  "use strict";

  var namespace = root.NiceNCM;
  var spotify = namespace._spotify || (namespace._spotify = {});

  function mountSongMenu({ shadow, $, state, getModel, catalog, player, album, findSong, comments, report, onDeleteCloud }) {
    const { online, escape, libraryMessage } = spotify;
    var menuSong = null, menuPlaylist = null, addTrackSongs = [], destinations = [], addTrackVersion = 0;

    function close() { $("#song-menu").hidden = true; }

    shadow.addEventListener("contextmenu", function (event) {
      var row = event.target.closest("[data-song],[data-queue-id],.now-playing");
      if (!row) { close(); return; }
      var song = row.classList.contains("now-playing") ? state.current :
        row.dataset.queueId ? state.queue.find(item => String(item.id) === row.dataset.queueId) : findSong(row.dataset.song);
      if (!song) return;
      event.preventDefault(); menuSong = song;
      const model = getModel();
      menuPlaylist = row.dataset.song && state.view === "playlist" && catalog.owns(model.playlist.meta) ? model.playlist.meta.id :
        row.dataset.song && state.view === "liked" && catalog.owns(model.liked.meta) ? model.liked.meta.id : null;
      const isCloudDelete = row.dataset.song && state.view === "cloud" && model.verified && !song.localPath && typeof catalog.deleteCloudSongs === "function";
      var menu = $("#song-menu");
      menu.innerHTML = '<button role="menuitem" data-song-action="next">下一首播放</button>' + (song.localPath ? '' : '<button role="menuitem" data-song-action="add">添加到歌单</button>') +
        (online(song) && !song.localPath ? '<button role="menuitem" data-song-action="comments">查看评论</button>' : '') +
        (online(album(song)) ? '<button role="menuitem" data-album="' + album(song).id + '">查看专辑</button>' : '') +
        (menuPlaylist ? '<button role="menuitem" data-song-action="remove">从歌单删除</button>' : '') +
        (isCloudDelete ? '<button role="menuitem" data-song-action="delete-cloud">从网盘删除</button>' : '');
      menu.hidden = false;
      menu.style.left = Math.max(8, Math.min(event.clientX, root.innerWidth - menu.offsetWidth - 8)) + "px";
      menu.style.top = Math.max(8, Math.min(event.clientY, root.innerHeight - menu.offsetHeight - 8)) + "px";
      menu.querySelector("button").focus();
    });

    shadow.addEventListener("pointerdown", function (event) { if (!event.target.closest("#song-menu")) close(); });
    shadow.addEventListener("keydown", function (event) {
      if (event.key === "Escape" && !$("#song-menu").hidden) {
        event.preventDefault();
        event.stopPropagation();
        close();
      }
    });
    shadow.addEventListener("scroll", close, true);

    async function showAddTrack(songOrSongs) {
      addTrackSongs = (Array.isArray(songOrSongs) ? songOrSongs : [songOrSongs]).filter(s => s && !s.localPath);
      if (!addTrackSongs.length) return;
      var version = ++addTrackVersion;
      $("#add-track-dialog").showModal();
      $("#add-track-status").textContent = "正在读取你创建的歌单…";
      $("#add-track-list").innerHTML = "";
      try {
        var items = await catalog.destinations();
        if (state.disposed || version !== addTrackVersion) return;
        destinations = items;
        $("#add-track-status").textContent = items.length
          ? (addTrackSongs.length > 1 ? "将选中的 " + addTrackSongs.length + " 首歌曲添加到：" : "选择目标歌单")
          : "还没有可添加的歌单，请先创建歌单。";
        $("#add-track-list").innerHTML = items.map(function (item) {
          return '<button class="soft-button" data-add-track="' + escape(item.id) + '">' + escape(item.name) + '</button>';
        }).join("");
      } catch (error) {
        if (!state.disposed && version === addTrackVersion) $("#add-track-status").textContent = libraryMessage(error);
      }
    }

    $("#close-add-track").onclick = function () { ++addTrackVersion; $("#add-track-dialog").close(); };

    shadow.addEventListener("click", async function (event) {
      var button = event.target.closest("[data-song-action],[data-add-track]");
      if (!button) return;
      var song = menuSong, playlistId = menuPlaylist;
      close();
      try {
        if (button.dataset.songAction === "comments") comments.open(song, true);
        if (button.dataset.songAction === "next") { await player.insertNext(song); }
        if (button.dataset.songAction === "add") { await showAddTrack(song); }
        if (button.dataset.songAction === "remove") {
          await catalog.editTrack({ id: playlistId }, song, false);
        }
        if (button.dataset.songAction === "delete-cloud") {
          onDeleteCloud?.([song]);
        }
        if (button.dataset.addTrack) {
          var version = addTrackVersion;
          $("#add-track-list").querySelectorAll("button").forEach(function (item) { item.disabled = true; });
          try {
            const target = destinations.find(item => String(item.id) === button.dataset.addTrack);
            if (addTrackSongs.length > 1 && typeof catalog.editTracks === "function") {
              await catalog.editTracks(target, addTrackSongs, true);
            } else {
              await catalog.editTrack(target, addTrackSongs[0], true);
            }
            if (state.disposed || version !== addTrackVersion) return;
            $("#add-track-status").textContent = addTrackSongs.length > 1 ? "已添加 " + addTrackSongs.length + " 首歌曲到歌单" : "已添加到歌单";
          } catch (error) {
            if (!state.disposed && version === addTrackVersion) $("#add-track-status").textContent = "添加失败，请重试（" + (error.code || error.message) + "）";
          } finally {
            if (!state.disposed && version === addTrackVersion) $("#add-track-list").querySelectorAll("button").forEach(function (item) { item.disabled = false; });
          }
        }
      } catch (error) {
        if (!state.disposed) report("歌曲操作失败（" + (error.code || error.message) + "）", true);
      }
    });

    return { close, showAddTrack };
  }

  spotify.mountSongMenu = mountSongMenu;
})(window);
