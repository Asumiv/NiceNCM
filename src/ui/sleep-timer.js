// Wave-panel expandable sleep timer control for built-in themes.
(function (app) {
  "use strict";
  if (!app || app._mountSleepTimer) return;

  function formatCountdown(ms) {
    const totalSeconds = Math.max(0, Math.ceil((Number(ms) || 0) / 1000));
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;
    const pad = n => String(n).padStart(2, "0");
    return hours > 0
      ? hours + ":" + pad(minutes) + ":" + pad(seconds)
      : pad(minutes) + ":" + pad(seconds);
  }

  app._mountSleepTimer = function ({ shadow, ui, onExpand }) {
    const button = shadow.getElementById("sleep-open");
    const panel = shadow.getElementById("sleep-timer");
    if (!button || !panel) return null;

    const timer = ui?.music?.sleepTimer;
    if (!timer) {
      button.hidden = true;
      return null;
    }

    const label = button.querySelector("span");
    const status = panel.querySelector("#sleep-status");
    const afterTrackBox = panel.querySelector("#sleep-after-track");
    const customInput = panel.querySelector("#sleep-custom-min");
    const customStart = panel.querySelector("#sleep-custom-start");
    const cancelBtn = panel.querySelector("#sleep-cancel");
    let expanded = false;

    function render(state) {
      const active = !!state?.active;
      button.setAttribute("aria-pressed", String(expanded || active));
      if (label) {
        if (state?.mode === "countdown") label.textContent = formatCountdown(state.remainingMs);
        else if (state?.mode === "afterTrack") label.textContent = "播完本曲";
        else label.textContent = "睡眠定时";
      }
      button.title = active
        ? (state.mode === "afterTrack"
          ? "睡眠定时：当前歌曲播完后暂停"
          : "睡眠定时：剩余 " + formatCountdown(state.remainingMs))
        : "睡眠定时";
      if (afterTrackBox && afterTrackBox.checked !== !!state?.afterCurrentTrack) {
        afterTrackBox.checked = !!state?.afterCurrentTrack;
      }
      if (cancelBtn) cancelBtn.hidden = !active;
      if (status) {
        if (state?.mode === "countdown") {
          status.textContent = "将于 " + formatCountdown(state.remainingMs) + " 后" +
            (state.afterCurrentTrack ? "待本曲播完暂停" : "暂停播放");
        } else if (state?.mode === "afterTrack") {
          status.textContent = state.message || "将在当前歌曲播完后自动暂停";
        } else {
          status.textContent = state?.message || "选择时长后将自动暂停播放";
        }
      }
      for (const preset of panel.querySelectorAll("[data-sleep-min]")) {
        const mins = Number(preset.dataset.sleepMin);
        preset.setAttribute("aria-pressed", String(state?.mode === "countdown" && Math.round(state.durationMs / 60000) === mins));
      }
      const afterBtn = panel.querySelector("[data-sleep-after]");
      if (afterBtn) afterBtn.setAttribute("aria-pressed", String(state?.mode === "afterTrack"));
    }

    function setExpanded(next) {
      expanded = !!next;
      if (expanded) onExpand?.();
      panel.hidden = !expanded;
      render(timer.getState());
    }

    function applyCustom() {
      const mins = Number(customInput?.value);
      if (!Number.isInteger(mins) || mins < 1 || mins > 480) {
        if (status) status.textContent = "请输入 1 到 480 之间的整数分钟";
        customInput?.focus();
        return;
      }
      timer.startMinutes(mins, { afterCurrentTrack: !!afterTrackBox?.checked });
    }

    button.onclick = () => setExpanded(!expanded);
    panel.addEventListener("click", event => {
      const target = event.target.closest("button");
      if (!target) return;
      if (target.dataset.sleepMin) {
        timer.startMinutes(Number(target.dataset.sleepMin), { afterCurrentTrack: !!afterTrackBox?.checked });
      } else if (target.hasAttribute("data-sleep-after")) {
        timer.startAfterCurrentTrack();
      } else if (target.id === "sleep-custom-start") {
        applyCustom();
      } else if (target.id === "sleep-cancel") {
        timer.cancel();
      }
    });
    if (afterTrackBox) {
      afterTrackBox.onchange = () => timer.setAfterCurrentTrack(afterTrackBox.checked);
    }
    if (customInput) {
      customInput.onkeydown = event => {
        if (event.key === "Enter" && !event.isComposing) {
          event.preventDefault();
          applyCustom();
        }
      };
    }
    if (customStart) customStart.type = "button";

    const release = timer.subscribe(render);
    window.addEventListener("pagehide", release, { once: true });
    return {
      collapse() { setExpanded(false); },
      dispose: release
    };
  };
})(window.NiceNCM);
