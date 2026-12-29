(function (root) {
  "use strict";

  var namespace = root.NiceNCM;
  var spotify = namespace._spotify || (namespace._spotify = {});

  function mountPlaylistDialogs({
    $, state, getModel, getRecentTracks, catalog, libraryViews, visit, report
  }) {
    const { libraryMessage } = spotify;

    $("#clear-recent").onclick = () => $("#recent-dialog").showModal();
    $("#cancel-clear").onclick = () => $("#recent-dialog").close();
    $("#confirm-clear").onclick = () => {
      $("#recent-dialog").close();
      try { getRecentTracks().clear(); libraryViews.drawTracks(); }
      catch (_) { report("无法清空本机播放记录。", true); }
    };

    $("#add-playlist").onclick = () => { $("#playlist-dialog").showModal(); $("#playlist-id").focus(); };
    $("#close-dialog").onclick = () => $("#playlist-dialog").close();

    function openCreatePlaylist() {
      if (!getModel().verified) { report("请先在网易云原版登录后再新建歌单。", true); return; }
      if ($("#playlist-dialog").open) $("#playlist-dialog").close();
      $("#create-playlist-name").value = "";
      $("#create-playlist-privacy").checked = false;
      $("#create-playlist-dialog").showModal();
      $("#create-playlist-name").focus();
    }

    $("#new-playlist").onclick = openCreatePlaylist;
    $("#switch-create-playlist").onclick = openCreatePlaylist;
    $("#close-create-dialog").onclick = () => $("#create-playlist-dialog").close();

    $("#create-playlist-form").onsubmit = async function (event) {
      event.preventDefault();
      const name = $("#create-playlist-name").value.trim();
      if (!name) return;
      const privacy = $("#create-playlist-privacy").checked;
      $("#create-playlist-dialog").close();
      try {
        const created = await catalog.createPlaylist(name, { privacy });
        if (!state.disposed && created?.id) visit("playlist", String(created.id), "playlist", created.name || name);
      } catch (error) {
        if (!state.disposed) report(libraryMessage(error, "新建歌单失败，请稍后重试。"), true);
      }
    };

    $("#subscribe-playlist").onclick = async function () {
      const meta = getModel().playlist.meta;
      if (!meta?.id || this.disabled) return;
      const next = this.getAttribute("aria-pressed") !== "true";
      this.disabled = true;
      try {
        await catalog.setPlaylistSubscribed(meta, next);
      } catch (error) {
        if (!state.disposed) report(libraryMessage(error, next ? "收藏歌单失败，请稍后重试。" : "取消收藏失败，请稍后重试。"), true);
      } finally {
        if (!state.disposed) this.disabled = false;
      }
    };

    $("#delete-playlist").onclick = function () {
      const meta = getModel().playlist.meta;
      if (!meta?.id) return;
      $("#delete-playlist-copy").textContent = "将永久删除自建歌单「" + (meta.name || meta.id) + "」，且无法恢复。";
      $("#delete-playlist-dialog").showModal();
    };
    $("#cancel-delete-playlist").onclick = () => $("#delete-playlist-dialog").close();
    $("#confirm-delete-playlist").onclick = async function () {
      const meta = getModel().playlist.meta;
      $("#delete-playlist-dialog").close();
      if (!meta?.id) return;
      try {
        await catalog.removePlaylist(meta);
        if (!state.disposed) visit("created");
      } catch (error) {
        if (!state.disposed) report(libraryMessage(error, "删除歌单失败，请稍后重试。"), true);
      }
    };

    $("#edit-playlist").onclick = function () {
      const meta = getModel().playlist.meta;
      if (!meta?.id) return;
      $("#edit-playlist-name").value = meta.name || "";
      $("#edit-playlist-desc").value = meta.description || "";
      $("#edit-playlist-dialog").showModal();
      $("#edit-playlist-name").focus();
    };
    $("#close-edit-dialog").onclick = () => $("#edit-playlist-dialog").close();
    $("#edit-playlist-form").onsubmit = async function (event) {
      event.preventDefault();
      const meta = getModel().playlist.meta;
      const name = $("#edit-playlist-name").value.trim();
      const description = $("#edit-playlist-desc").value.trim();
      if (!meta?.id || !name) return;
      $("#edit-playlist-dialog").close();
      try {
        await catalog.updatePlaylist(meta, { name, description });
        if (!state.disposed) state.playlistName = name;
      } catch (error) {
        if (!state.disposed) report(libraryMessage(error, "更新歌单信息失败，请稍后重试。"), true);
      }
    };

    let pendingCloudTargets = [];
    function openDeleteCloud(songs) {
      pendingCloudTargets = (Array.isArray(songs) ? songs : [songs]).filter(s => s && !s.localPath);
      if (!pendingCloudTargets.length) return;
      $("#delete-cloud-copy").textContent = pendingCloudTargets.length === 1
        ? "将永久删除网盘歌曲「" + (pendingCloudTargets[0].name || pendingCloudTargets[0].id) + "」，且无法恢复。"
        : "将永久删除选中的 " + pendingCloudTargets.length + " 首网盘歌曲，且无法恢复。";
      $("#delete-cloud-dialog").showModal();
    }
    $("#cancel-delete-cloud").onclick = () => { pendingCloudTargets = []; $("#delete-cloud-dialog").close(); };
    $("#confirm-delete-cloud").onclick = async function () {
      const targets = pendingCloudTargets.slice();
      pendingCloudTargets = [];
      $("#delete-cloud-dialog").close();
      if (!targets.length) return;
      try {
        await catalog.deleteCloudSongs(targets);
        if (!state.disposed) libraryViews.setBatchMode(false);
      } catch (error) {
        if (!state.disposed) report(libraryMessage(error, "删除网盘歌曲失败，请稍后重试。"), true);
      }
    };

    $("#playlist-form").onsubmit = function (event) {
      event.preventDefault();
      var id = $("#playlist-id").value.trim();
      if (!/^[1-9]\d*$/.test(id)) return;
      $("#playlist-dialog").close();
      visit("playlist", id);
    };

    return { openCreatePlaylist, openDeleteCloud };
  }

  spotify.mountPlaylistDialogs = mountPlaylistDialogs;
})(window);
