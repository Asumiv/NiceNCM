(function (root) {
  "use strict";

  var namespace = root.NiceNCM;
  var spotify = namespace._spotify || (namespace._spotify = {});

  function mountPlayerBar({
    $, options, music, player, catalog, state,
    getModel, getRoute, getRecentTracks, isLeaving,
    cover, artistLinks, buttonIcon, report, toggleLiked,
    getBrowse, getLibraryViews, getLyrics, getQueue, getComments, getListeningReport
  }) {
    const { artists, time } = options.sdk.presentation;
    var playbackState = player.getState().playback;
    var repeatOne = false;
    var playVersion = 0;
    var seeking = false, seekVersion = 0;
    var queueSource = null;
    var playbackNoticeTimer;

    const playControl = $("#play"), seekControl = $("#seek");
    const elapsedLabel = $("#elapsed"), durationLabel = $("#duration");
    const resumeCard = $("#resume-track");
    let resumeSong = null;
    let renderedVolume;

    function setAttributeIfChanged(element, name, value) {
      if (element.getAttribute(name) !== value) element.setAttribute(name, value);
    }

    function playbackError(error) {
      if (state.disposed) return;
      var code = error && (error.code || error.error);
      if (code === "CANCELLED") return;
      var messages = {
        PLAY_UNAVAILABLE: "这首歌曲暂时无法播放，可能需要登录或会员权限。",
        BRIDGE_UNAVAILABLE: "原生播放服务不可用，请刷新界面或返回原版。",
        LOAD_FAILED: "原生音频加载失败" + (Number.isInteger(error?.nativeCode) ? "（" + error.nativeCode + "）" : "") + "，请重试或选择其他歌曲。",
        NO_RECOMMENDATIONS: "暂时没有新的推荐，请稍后点击下一首重试。",
        TIMEOUT: "原生播放服务响应超时，请重试。"
      };
      report(messages[code] || "播放操作失败，请重试。" + (code ? "（" + code + "）" : ""), true);
      if (code === "LOAD_FAILED" || !messages[code]) {
        root.clearTimeout(playbackNoticeTimer);
        playbackNoticeTimer = root.setTimeout(() => report(""), 3000);
      }
    }

    function showCurrent(song) {
      state.current = song;
      $("#now-title").textContent = song.name;
      $("#now-artist").innerHTML = artistLinks(song);
      $("#now-cover").innerHTML = cover(song);
      const lyrics = getLyrics();
      if (lyrics.isOpen()) lyrics.updateColors(song);
      $("#now-favorite").disabled = !catalog.canLike(song);
    }

    function updatePlayback() {
      const loading = state.pending || playbackState.status === "loading";
      const status = playbackState.pendingStatus || playbackState.status;
      buttonIcon("#play", loading || status === "playing" ? "pause" : "play");
      setAttributeIfChanged(playControl, "aria-label", loading ? "取消播放" : status === "playing" ? "暂停" : "播放");
      setAttributeIfChanged(playControl, "aria-busy", String(!!(loading || playbackState.pendingStatus || playbackState.buffering)));
    }

    function updateTime() {
      if (seeking) return;
      const duration = Number.isFinite(playbackState.duration) ? playbackState.duration : 0;
      const current = Math.max(0, Math.min(playbackState.current || 0, duration || Infinity));
      const elapsed = time(current), total = time(duration);
      if (elapsedLabel.textContent !== elapsed) elapsedLabel.textContent = elapsed;
      if (durationLabel.textContent !== total) durationLabel.textContent = total;
      const disabled = !duration || !!state.pending || !/^(playing|paused)$/.test(playbackState.status);
      if (seekControl.disabled !== disabled) seekControl.disabled = disabled;
      if (Number(seekControl.max) !== (duration || 100)) seekControl.max = duration || 100;
      if (Number(seekControl.value) !== current) seekControl.value = current;
      const fill = (duration ? current / duration * 100 : 0) + "%";
      if (seekControl.style.getPropertyValue("--fill") !== fill) seekControl.style.setProperty("--fill", fill);
      setAttributeIfChanged(seekControl, "aria-valuetext", elapsed + " / " + total);
      getLyrics().sync();
    }

    function volumeChanged() {
      const volume = music.volume();
      if (renderedVolume === volume && Number($("#volume").value) === volume) return;
      renderedVolume = volume;
      $("#volume").value = volume;
      $("#volume").style.setProperty("--fill", volume * 100 + "%");
      buttonIcon("#mute", volume ? "volume" : "mute");
      $("#mute").setAttribute("aria-pressed", String(!volume));
      $("#mute").setAttribute("aria-label", volume ? "静音" : "取消静音");
    }

    function setVolume(volume) {
      var job = music.setVolume(volume);
      volumeChanged();
      job.catch(playbackError).finally(function () { if (!state.disposed) volumeChanged(); });
    }

    function syncPlayback(next) {
      if (state.disposed) return;
      var previous = playbackState;
      playbackState = next;
      updatePlayback();
      updateTime();
      if (renderedVolume === undefined || previous.volume !== next.volume) volumeChanged();
      if (next.status === "error" && (previous.status !== "error" || previous.error !== next.error)) playbackError(next);
    }

    function canContinue(value) {
      const { song, playback: audio } = value;
      if (!song || value.loading || audio.status !== "paused" || audio.pendingStatus ||
          (audio.songId != null && String(audio.songId) !== String(song.id))) return false;
      const duration = audio.duration || song.dt / 1000;
      // A restored session can be clamped to a fraction of a second before the end.
      return Number.isFinite(audio.current) && audio.current > 0 && (!duration || duration - audio.current > 1);
    }

    function drawContinue(value) {
      if (!canContinue(value)) {
        if (resumeSong) {
          resumeCard.hidden = true;
          resumeSong = null;
          $("#resume-cover").textContent = $("#resume-title").textContent = $("#resume-artist").textContent = "";
          resumeCard.removeAttribute("title");
        }
        return;
      }
      const { song, playback: audio } = value;
      const duration = audio.duration || song.dt / 1000;
      if (resumeSong !== song) {
        resumeSong = song;
        $("#resume-cover").innerHTML = cover(song, 120);
        $("#resume-title").textContent = song.name;
        $("#resume-artist").textContent = artists(song);
      }
      $("#resume-time").textContent = time(audio.current);
      $("#resume-duration").textContent = duration ? time(duration) : "";
      $(".resume-rail").hidden = !duration;
      resumeCard.title = "继续收听 " + song.name + " · " + artists(song) + " · " + time(audio.current) +
        (duration ? " / " + time(duration) : "");
      $(".resume-progress").style.transform = "scaleX(" + (duration ? audio.current / duration : 0) + ")";
      resumeCard.hidden = false;
    }

    resumeCard.onclick = async function () {
      const current = player.getState();
      if (isLeaving() || state.disposed || this.disabled || !canContinue(current) || current.song !== resumeSong) return;
      this.disabled = true;
      try { await player.resume(); }
      catch (error) { playbackError(error); }
      finally { this.disabled = false; }
    };

    function syncPlayer(value) {
      if (state.disposed) return;
      drawContinue(value);
      getComments().follow(value.song);
      try {
        getListeningReport().record(value, playbackState.status);
        const recentTracks = getRecentTracks();
        if (recentTracks && recentTracks.record(value) && state.view === "recent") getLibraryViews().drawTracks();
      } catch (_) { report("无法保存本机播放记录。", true); }
      const songChanged = state.current !== value.song;
      if (songChanged || playbackState.playId !== value.playback.playId) {
        seeking = false;
        ++seekVersion;
      }
      const queueChanged = state.queue !== value.queue || state.shuffle !== value.shuffle;
      state.queue = value.queue;
      queueSource = value.source;
      state.shuffle = value.shuffle;
      state.pending = value.loading;
      if (value.song && songChanged) showCurrent(value.song);
      if (!value.song && state.current) {
        state.current = null;
        $("#now-title").textContent = "让音乐陪着你";
        $("#now-artist").textContent = "选择一首喜欢的歌曲";
        $("#now-cover").innerHTML = cover(null);
        const lyrics = getLyrics();
        if (lyrics.isOpen()) lyrics.updateColors(null);
      }
      if (songChanged || (queueChanged && state.view === "songs")) getLibraryViews().drawTracks();
      const queue = getQueue();
      if (queueChanged) queue.draw(songChanged);
      else if (songChanged && queue.isOpen()) queue.renderRows();
      if (queueChanged || state.dynamic !== value.dynamic) {
        state.dynamic = value.dynamic;
        $("#shuffle").disabled = !!value.dynamic;
        $("#shuffle").setAttribute("aria-pressed", String(!!value.shuffle));
        $("#previous").disabled = value.queue.length < 2;
        $("#next").disabled = value.queue.length < 2 && !value.dynamic;
      }
      if (repeatOne !== value.repeatOne) {
        repeatOne = value.repeatOne;
        $("#repeat").setAttribute("aria-pressed", String(!!repeatOne));
      }
      syncPlayback(value.playback);
    }

    async function playSong(song, list) {
      if (!song || state.disposed || isLeaving()) return;
      var version = ++playVersion;
      seeking = false;
      report("");
      const browse = getBrowse(), model = getModel(), route = getRoute();
      var source = state.view === "songs" ? queueSource : browse.isBrowse() ? browse.pageFor(route.tab).source : model[state.view]?.source;
      if (state.query.trim() || (state.view === "cloud" && $("#cloud-sort").value !== "default")) source = null;
      try {
        await music.play(song, { queue: list, source });
      } catch (error) {
        if (!state.disposed && version === playVersion) playbackError(error);
      }
    }

    function nextTrack(direction, ended) {
      (direction < 0 ? player.previous() : player.next({ ended: !!ended })).catch(playbackError);
    }

    async function togglePlayback() {
      if (isLeaving() || state.disposed) return;
      try {
        if (!player.getState().song && !state.pending) {
          var songs = getLibraryViews().visibleSongs();
          return playSong(songs[0], songs);
        }
        await player.toggle();
      } catch (error) { playbackError(error); }
    }

    async function seekTo(position) {
      const version = ++seekVersion;
      try { await player.seek(position); }
      catch (error) { if (!state.disposed && version === seekVersion) playbackError(error); }
      finally { if (!state.disposed && version === seekVersion) { seeking = false; syncPlayback(player.getState().playback); } }
    }

    $("#play-all").onclick = () => { var songs = getLibraryViews().visibleSongs(); playSong(songs[0], songs); };
    $("#play").onclick = togglePlayback;
    $("#previous").onclick = () => { if (playbackState.current > 3) seekTo(0); else nextTrack(-1); };
    $("#next").onclick = () => nextTrack(1);
    $("#shuffle").onclick = () => player.setShuffle(!state.shuffle);
    $("#repeat").onclick = () => player.setRepeatOne(!repeatOne);
    $("#now-favorite").onclick = () => { if (state.current) toggleLiked(state.current); };
    seekControl.oninput = function () {
      ++seekVersion;
      seeking = true;
      $("#elapsed").textContent = time(Number(this.value));
      this.style.setProperty("--fill", Number(this.value) / Number(this.max) * 100 + "%");
      this.setAttribute("aria-valuetext", time(Number(this.value)) + " / " + time(playbackState.duration));
      getLyrics().sync(false, Number(this.value));
    };
    seekControl.onchange = function () { if (seeking) seekTo(Number(this.value)); };
    seekControl.onpointercancel = function () {
      ++seekVersion;
      seeking = false;
      updateTime();
    };
    $("#volume").oninput = function () { setVolume(Number(this.value)); };
    $("#mute").onclick = () => music.toggleMute().catch(playbackError);

    return {
      syncPlayer,
      playSong,
      togglePlayback,
      seekTo,
      nextTrack,
      playbackError,
      getPlaybackState() { return playbackState; },
      getQueueSource() { return queueSource; },
      bumpPlayVersion() { ++playVersion; },
      clearNoticeTimer() { root.clearTimeout(playbackNoticeTimer); },
      dispose() {
        ++playVersion;
        root.clearTimeout(playbackNoticeTimer);
      }
    };
  }

  spotify.mountPlayerBar = mountPlayerBar;
})(window);
