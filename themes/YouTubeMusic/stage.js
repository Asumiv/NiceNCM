// YouTube Music Watch / Player Page (Up Next, Synced Karaoke Lyrics, Related) + Fullscreen Cinema Mode.
function createYouTubeStage({
  app, root, controls, music, presentation, esc, icon, cover, notice, settings,
  artistLinks, albumLink, openComments, visit, onTabChange
}) {
  const $ = selector => root.querySelector(selector);
  const stage = $('.stage'), scroll = $('#lyrics-pane'), art = $('.sleeve');
  const queuePane = $('#queue-panel'), relatedPane = $('#related-panel');
  const fullBtns = [$('#full'), $('#stage-full')].filter(Boolean);
  const expandBtn = $('#expand-player'), queueBtn = $('#queue'), lyricsBtn = $('#lyrics');
  const captionTitle = $('.ytm-stage-title'), captionSub = $('.ytm-stage-sub');
  const share = window.NiceNCM._lyricCard.mount(app, $('#lyrics-share'));
  const tune = window.NiceNCM._lyricTune?.mount?.(app, $('#lyrics-tune'), music.lyrics);
  const doc = app.ownerDocument, reduced = window.matchMedia('(prefers-reduced-motion: reduce)');

  let visible = false, activeTab = 'queue', disposed = false, pending = false;
  let data, current = -1, nodes = [], lastSong = null, lastQueueRef = null;
  let frame = 0, idle = 0, resume = 0, manual = false, playing = false, stamp = 0, position = 0, pulse = 0;
  let source, lastPaint = 0, fogVersion = 0, cachedKey = '', cachedCanvas = null, lastBackdrop = '', lastBlurKey = '';
  const FOG_SIZE = 192, FOG_MARGIN = 36, WORD_FRAME_MS = 32;
  const ambientBlurLevel = () => Math.max(0, Math.min(100, Number(prefs.ambientBlur) || 0));
  const credit = /^\s*(?:作词|作曲|编曲|词曲|词|曲|制作人|录音|混音|和声|吉他|贝斯|钢琴|鼓|(?:nylon|electric|acoustic|lead|rhythm)\s+guitar|guitars?|bass|piano|drums?|strings|arranged by|produced by|lyrics by|music by)\s*[:：]/i;

  function performanceLyrics(value) {
    if (!value?.synced || !value.lines?.length) return value;
    const first = value.lines.findIndex(line => !credit.test(line.text));
    if (first < 0) return value;
    const lines = value.lines.slice(first);
    if (lines[0].time >= 5) lines.unshift({ time: 0, intro: true });
    return { ...value, lines };
  }

  let prefs = settings.get(), activeWords = [], activeEntries = [];
  const wordMap = new WeakMap();
  const fullscreen = () => root.fullscreenElement === app;
  const motion = () => !reduced.matches && prefs.motion !== false;

  function reveal() {
    if (!visible) return;
    clearTimeout(idle);
    app.classList.remove('quiet');
    if (fullscreen()) {
      idle = setTimeout(() => {
        if (app.classList.contains('with-comments') || $('.ytm-bar')?.matches(':hover') || $('.stage-tools')?.matches(':hover')) return;
        app.classList.add('quiet');
      }, 2800);
    }
  }

  function align(animate) {
    if (!visible || activeTab !== 'lyrics' || manual || !prefs.autoScroll || !data?.synced) return;
    const line = nodes[Math.max(0, current)];
    if (!line) return;
    const anchor = scroll.clientHeight * 0.36;
    const target = Math.max(0, line.offsetTop + Math.min(line.offsetHeight, scroll.clientHeight * 0.45) * 0.5 - anchor);
    if (animate && motion() && typeof scroll.scrollTo === 'function') {
      try { scroll.scrollTo({ top: target, behavior: 'smooth' }); }
      catch (_) { scroll.scrollTop = target; }
    } else {
      scroll.scrollTop = target;
    }
  }

  function suspend() {
    if (!visible || activeTab !== 'lyrics') return;
    manual = true;
    scroll.classList.add('browsing');
    clearTimeout(resume);
    resume = setTimeout(() => {
      manual = false;
      scroll.classList.remove('browsing');
      align(true);
    }, 3600);
  }

  function highlight(t) {
    if (!visible || activeTab !== 'lyrics' || !data?.synced || !nodes.length) return;
    const lines = data.lines;
    let lo = 0, hi = lines.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (lines[mid].time <= t + 0.035) lo = mid + 1;
      else hi = mid;
    }
    const index = lo - 1;
    if (index !== current) {
      const previous = current;
      nodes[previous]?.classList.remove('singing');
      for (const el of activeWords) {
        el.fraction = undefined;
        el.classList.remove('active-word', 'held');
      }
      current = index;
      const node = nodes[current];
      node?.classList.add('singing');
      activeWords = node ? Array.from(node.querySelectorAll('.syllable')) : [];
      activeEntries = (node && wordMap.get(node)) || [];
      for (let i = 0; i < nodes.length; i++) {
        const dist = Math.abs(i - Math.max(0, current));
        nodes[i].classList.toggle('near', dist <= 1);
        nodes[i].classList.toggle('far', dist > 2);
      }
      align(previous >= 0 && Math.abs(previous - index) === 1);
    }
    if (!activeWords.length) return;
    activeWords.forEach((el, i) => {
      const entry = activeEntries[i];
      if (!entry) return;
      const duration = Math.max(0.001, entry.endTime - entry.time);
      let fraction;
      if (entry.parts) {
        const parts = entry.parts;
        if (t <= parts[0].time) fraction = 0;
        else if (t >= parts[parts.length - 1].endTime) fraction = 1;
        else {
          fraction = 0;
          for (let k = 0; k < parts.length; k++) {
            const p = parts[k];
            if (t <= p.endTime) {
              const local = Math.min(1, Math.max(0, (t - p.time) / Math.max(0.001, p.endTime - p.time)));
              fraction = p.startRatio + (p.endRatio - p.startRatio) * local;
              break;
            }
            fraction = p.endRatio;
          }
        }
      } else {
        fraction = Math.min(1, Math.max(0, (t - entry.time) / duration));
      }
      const step = entry.parts ? 200 : 100;
      const quantized = Math.round(fraction * step) / step;
      if (el.fraction === quantized) return;
      el.fraction = quantized;
      el.style.setProperty('--sung', (quantized * 100) + '%');
    });
  }

  function bakeAmbient(img, blurPx) {
    const full = FOG_SIZE + FOG_MARGIN * 2;
    const off = doc.createElement('canvas');
    off.width = off.height = full;
    const ctx = off.getContext?.('2d');
    if (!ctx) return null;
    const nw = img.naturalWidth || img.width || full, nh = img.naturalHeight || img.height || full;
    const side = Math.min(nw, nh), sx = (nw - side) / 2, sy = (nh - side) / 2;
    ctx.fillStyle = '#121014';
    ctx.fillRect(0, 0, full, full);
    if ('filter' in ctx) ctx.filter = 'blur(' + blurPx + 'px) saturate(2.1) brightness(0.82) contrast(1.14)';
    ctx.drawImage(img, sx, sy, side, side, 0, 0, full, full);
    if ('filter' in ctx) ctx.filter = 'none';
    return off;
  }

  function paintFogLayers(fog, sourceCanvas) {
    const layers = fog.querySelectorAll('canvas');
    const crop = Math.round(FOG_SIZE * 0.78), inset = Math.round(FOG_MARGIN * 0.7);
    const crops = [
      [FOG_MARGIN, FOG_MARGIN, FOG_SIZE, FOG_SIZE],
      [inset, inset, crop, crop]
    ];
    layers.forEach((layer, idx) => {
      const ctx = layer.getContext?.('2d');
      if (!ctx) return;
      const [sx, sy, sw, sh] = crops[idx] || crops[0];
      ctx.clearRect(0, 0, FOG_SIZE, FOG_SIZE);
      ctx.drawImage(sourceCanvas, sx, sy, sw, sh, 0, 0, FOG_SIZE, FOG_SIZE);
    });
    fog.classList.add('ready');
    clearTimeout(pulse);
    pulse = setTimeout(() => {
      if (!disposed && fog.previousElementSibling) fog.previousElementSibling.remove();
    }, 950);
  }

  function updateAmbient(backdrop) {
    const background = $('.ambient');
    const blurLevel = ambientBlurLevel();
    lastBackdrop = backdrop || '';
    if (!backdrop || blurLevel <= 0 || prefs.haze === 0) {
      fogVersion++;
      lastBlurKey = '';
      clearTimeout(pulse);
      while (background.firstElementChild) background.firstElementChild.remove();
      return;
    }
    const blurPx = Math.round(4 + (blurLevel / 100) * 20);
    const cacheKey = backdrop + '@' + blurPx;
    if (lastBlurKey === cacheKey && background.children.length) return;
    const version = ++fogVersion;
    lastBlurKey = cacheKey;
    const fog = doc.createElement('div');
    fog.className = 'fog';
    while (background.children.length > 1) background.firstElementChild.remove();
    background.append(fog);

    const probe = doc.createElement('canvas');
    const canCanvas = typeof probe.getContext === 'function' && !!probe.getContext('2d');
    if (!canCanvas || typeof Image !== 'function') {
      for (let i = 0; i < 2; i++) {
        const image = doc.createElement('img');
        image.referrerPolicy = 'no-referrer';
        image.alt = '';
        image.src = backdrop;
        fog.append(image);
      }
      fog.classList.add('ready');
      return;
    }
    for (let i = 0; i < 2; i++) {
      const layer = doc.createElement('canvas');
      layer.width = layer.height = FOG_SIZE;
      layer.setAttribute('aria-hidden', 'true');
      fog.append(layer);
    }
    if (cachedKey === cacheKey && cachedCanvas) {
      paintFogLayers(fog, cachedCanvas);
      return;
    }
    const loader = new Image();
    loader.referrerPolicy = 'no-referrer';
    loader.onload = () => {
      if (disposed || version !== fogVersion) return;
      const baked = bakeAmbient(loader, blurPx);
      if (!baked) { loader.onerror(); return; }
      cachedKey = cacheKey;
      cachedCanvas = baked;
      paintFogLayers(fog, baked);
    };
    loader.onerror = () => {
      if (disposed || version !== fogVersion) return;
      while (background.firstElementChild) background.firstElementChild.remove();
      lastBlurKey = '';
    };
    loader.src = backdrop;
  }

  function renderRelated(state) {
    if (!visible || activeTab !== 'related') return;
    const song = state.song;
    if (!song) {
      relatedPane.innerHTML = '<div class="blank">播放一首歌曲后即可查看相关专辑、艺人与评论</div>';
      return;
    }
    const al = presentation.album(song);
    const songArtists = (song.ar || song.artists || []).filter(a => a && a.name);
    const upNext = (state.queue || []).filter(s => s && String(s.id) !== String(song.id)).slice(0, 6);
    let html = '';
    if (al.id > 0 || al.name) {
      html += '<button class="ytm-rel-card" ' + (al.id > 0 ? 'data-rel-page="album" data-rel-id="' + esc(al.id) + '"' : 'disabled') + '>' +
        cover(presentation.songInfo(song, 160).coverUrl) +
        '<div class="ytm-rel-card-info"><small>所属专辑</small><b class="cut">' + esc(al.name || '未知专辑') + '</b></div>' +
        (al.id > 0 ? icon('forward') : '') + '</button>';
    }
    if (songArtists.length) {
      html += '<div class="ytm-rel-section"><h4>参与艺人</h4><div class="ytm-rel-artists">' +
        songArtists.map(a => a.id > 0
          ? '<button data-rel-page="artist" data-rel-id="' + esc(a.id) + '">' + esc(a.name) + '</button>'
          : '<button disabled>' + esc(a.name) + '</button>'
        ).join('') + '</div></div>';
    }
    if (!song.localPath && song.id > 0) {
      html += '<button class="ytm-rel-comments-cta" data-rel-comments>' + icon('comments') + '查看这首歌的网易云评论</button>';
    }
    if (upNext.length) {
      html += '<div class="ytm-rel-section"><h4>同队列更多曲目</h4><div class="ytm-rel-tracks">' +
        upNext.map(s => '<button class="ytm-rel-track" data-rel-song="' + esc(s.id) + '">' +
          cover(presentation.songInfo(s, 100).coverUrl) +
          '<span><b class="cut">' + esc(s.name) + '</b><small class="cut">' + esc(presentation.artists(s)) + '</small></span>' +
          '<time>' + presentation.time((s.dt || s.duration || 0) / 1000) + '</time></button>'
        ).join('') + '</div></div>';
    }
    relatedPane.innerHTML = html || '<div class="blank">暂无更多相关内容</div>';
  }

  function tick(force) {
    frame = 0;
    if (!visible || activeTab !== 'lyrics' || disposed || doc.hidden) return;
    const now = performance.now();
    const elapsed = playing ? Math.min(2, (now - stamp) / 1000) : 0;
    if (force === true || now - lastPaint >= WORD_FRAME_MS) {
      lastPaint = now;
      highlight(position + elapsed);
    }
    if (playing && activeWords.length && elapsed < 2 && !reduced.matches) frame = requestAnimationFrame(tick);
  }

  function sync(state) {
    if (!visible) return;
    const audio = state.playback;
    const next = audio.current || 0;
    const running = audio.status === 'playing' && !audio.buffering;
    if (next !== position || playing !== running || lastSong !== state.song) {
      stamp = performance.now();
      position = next;
    }
    playing = running;
    stage.classList.toggle('paused', !running);
    if (lastSong !== state.song || !art.firstElementChild) {
      lastSong = state.song;
      lastQueueRef = state.queue;
      const url = lastSong ? presentation.songInfo(lastSong, 1024).coverUrl : '';
      const backdrop = lastSong ? presentation.songInfo(lastSong, 128).coverUrl : '';
      art.innerHTML = cover(url);
      if (captionTitle) captionTitle.textContent = lastSong?.name || '未在播放';
      if (captionSub) {
        captionSub.innerHTML = lastSong
          ? artistLinks(lastSong) + (presentation.album(lastSong).name ? ' • ' + albumLink(lastSong) : '')
          : 'YouTube Music · NiceNCM';
      }
      updateAmbient(backdrop);
      manual = false;
      scroll.classList.remove('browsing');
      renderRelated(state);
    } else if (lastQueueRef !== state.queue) {
      lastQueueRef = state.queue;
      renderRelated(state);
    }
    cancelAnimationFrame(frame);
    tick(true);
  }

  function render(value) {
    source = value;
    data = value = performanceLyrics(source);
    if (!visible) return;
    current = -2;
    activeWords = [];
    activeEntries = [];
    nodes = [];
    scroll.scrollTop = 0;
    const lines = value?.lines || [];
    const aux = prefs.lyricsDisplay || 'translation';
    share.update(value?.song || music.player.getState().song, lines, () => current, () => aux, () => art.querySelector('img'));
    stage.classList.toggle('plain', !value?.synced);
    if (!lines.length) {
      const label = !music.player.getState().song ? '选择一首歌曲开始播放'
        : value?.status === 'loading' ? '正在载入歌词…'
        : value?.status === 'error' ? '歌词加载失败'
        : value?.instrumental ? '纯音乐，请欣赏'
        : '暂无歌词';
      scroll.innerHTML = '<div class="blank">' + label + (value?.status === 'error' ? '<button data-reload>重新载入</button>' : '') + '</div>';
      sync(music.player.getState());
      return;
    }

    const latinJoin = /[A-Za-z0-9\u00C0-\u024F'’\-]$/;
    const latinLead = /^[A-Za-z0-9\u00C0-\u024F'’\-]/;
    const visualWeight = text => {
      let sum = 0;
      for (const ch of text) sum += /[iljtI1'’.,!|]/.test(ch) ? 0.52 : /[mwMW]/.test(ch) ? 1.45 : 1;
      return Math.max(0.4, sum);
    };
    const lineEntries = [];
    function renderWords(words, entries) {
      let html = '', i = 0;
      while (i < words.length) {
        const group = [];
        let chars = 0;
        while (i < words.length) {
          const w = words[i], raw = String(w.text ?? '');
          const m = raw.match(/^([\s\S]*?)(\s*)$/);
          const core = m[1], space = m[2];
          group.push({ core, space, time: w.time, endTime: w.endTime });
          chars += core.length;
          i++;
          if (space || !core || !latinJoin.test(core) || chars > 32 || i >= words.length) break;
          const next = String(words[i].text ?? '');
          if (!latinLead.test(next)) break;
        }
        const tail = group[group.length - 1].space;
        if (group.length > 1) {
          const weights = group.map(p => visualWeight(p.core));
          const total = weights.reduce((a, b) => a + b, 0) || 1;
          let acc = 0;
          const parts = group.map((p, idx) => {
            const startRatio = acc / total;
            acc += weights[idx];
            return { time: p.time, endTime: p.endTime, startRatio, endRatio: acc / total };
          });
          entries.push({ time: group[0].time, endTime: group[group.length - 1].endTime, parts });
          html += '<span class="syllable word-group">' + esc(group.map(p => p.core).join('')) + '</span>' + esc(tail);
        } else {
          const only = group[0];
          entries.push({ time: only.time, endTime: only.endTime });
          html += '<span class="syllable">' + esc(only.core) + '</span>' + esc(tail);
        }
      }
      return html;
    }

    scroll.innerHTML = lines.map((line, i) => {
      if (line.intro) {
        lineEntries.push(null);
        return '<div class="verse intro" aria-label="前奏"><i></i><i></i><i></i></div>';
      }
      const words = value.synced && prefs.wordGlow && line.words?.length;
      const entries = [];
      const text = words ? renderWords(line.words, entries) : esc(line.text);
      lineEntries.push(words ? entries : null);
      const translation = (aux === 'both' || aux === 'translation') && line.translation;
      const roman = (aux === 'both' || aux === 'romanization') && line.romanization;
      return '<button class="verse" data-line="' + i + '" dir="auto"><span class="phrase">' + text + '</span>' +
        (translation ? '<small>' + esc(translation) + '</small>' : '') +
        (roman ? '<small>' + esc(roman) + '</small>' : '') + '</button>';
    }).join('') + (() => {
      const parts = [];
      if (value?.source === 'LRCLIB') parts.push('歌词来源 • LRCLIB');
      else if (value?.preferredSource && value.preferredSource !== 'auto' && value?.source) parts.push('歌词来源 • ' + value.source);
      if (value?.offsetMs) parts.push('偏移 ' + (value.offsetMs > 0 ? '+' : '') + (value.offsetMs / 1000).toFixed(1) + 's');
      return parts.length ? '<div class="lyric-source">' + esc(parts.join(' • ')) + '</div>' : '';
    })();

    nodes = Array.from(scroll.querySelectorAll('.verse'));
    nodes.forEach((node, i) => { if (lineEntries[i]) wordMap.set(node, lineEntries[i]); });
    sync(music.player.getState());
    align(false);
  }

  function applyTabUi() {
    for (const tabBtn of root.querySelectorAll('[data-stage-tab]')) {
      const selected = tabBtn.dataset.stageTab === activeTab;
      tabBtn.setAttribute('aria-selected', String(selected));
    }
    queuePane.hidden = !visible || activeTab !== 'queue';
    scroll.hidden = !visible || activeTab !== 'lyrics';
    relatedPane.hidden = !visible || activeTab !== 'related';
    queueBtn.classList.toggle('active', visible && activeTab === 'queue');
    queueBtn.setAttribute('aria-expanded', String(visible && activeTab === 'queue'));
    lyricsBtn.classList.toggle('active', visible && activeTab === 'lyrics');
    lyricsBtn.setAttribute('aria-pressed', String(visible && activeTab === 'lyrics'));
    expandBtn.setAttribute('aria-expanded', String(visible));
    expandBtn.title = visible ? '收起播放页' : '展开播放页';
    expandBtn.setAttribute('aria-label', expandBtn.title);
    music.lyrics.setVisible(visible && activeTab === 'lyrics');
    onTabChange?.(visible ? activeTab : null);
    if (visible && activeTab === 'lyrics') {
      render(source);
      align(false);
    } else if (visible && activeTab === 'related') {
      renderRelated(music.player.getState());
    }
  }

  function setTab(nextTab) {
    if (!['queue', 'lyrics', 'related'].includes(nextTab)) return;
    activeTab = nextTab;
    applyTabUi();
  }

  function show(open, nextTab) {
    const targetTab = nextTab && ['queue', 'lyrics', 'related'].includes(nextTab) ? nextTab : activeTab;
    if (open === visible && (!open || targetTab === activeTab)) return;
    visible = !!open;
    if (open) activeTab = targetTab;
    app.classList.toggle('on-stage', visible);
    stage.hidden = !visible;
    manual = false;
    scroll.classList.remove('browsing');
    clearTimeout(resume);
    if (visible) {
      applyTabUi();
      sync(music.player.getState());
      reveal();
      if (lastBackdrop) updateAmbient(lastBackdrop);
    } else {
      tune?.close?.();
      if (fullscreen()) doc.exitFullscreen().catch(notice);
      app.classList.remove('quiet');
      clearTimeout(idle);
      cancelAnimationFrame(frame);
      applyTabUi();
    }
  }

  function configure() {
    prefs = settings.get();
    stage.style.setProperty('--scale', String((prefs.lyricsSize || 100) / 100));
    stage.classList.toggle('still', !motion());
    stage.classList.toggle('no-blur', ambientBlurLevel() <= 0);
    stage.classList.toggle('no-haze', prefs.haze === 0);
    stage.classList.toggle('no-follow', !prefs.autoScroll);
    $('#translation').classList.toggle('on', prefs.lyricsDisplay !== 'original');
    if (visible) {
      updateAmbient(lastBackdrop);
      if (activeTab === 'lyrics') render(source);
    }
  }

  function changed() {
    const active = fullscreen();
    if (active && !visible) { doc.exitFullscreen().catch(notice); return; }
    controls.setFullscreenFrame?.(active);
    app.classList.toggle('stage-fullscreen', active);
    const label = active ? '退出全屏' : '进入全屏';
    for (const btn of fullBtns) { btn.title = label; btn.setAttribute('aria-label', label); }
    reveal();
    if (visible && activeTab === 'lyrics') align(false);
  }

  async function toggleFullscreen() {
    if (pending) return;
    pending = true;
    try {
      if (fullscreen()) await doc.exitFullscreen();
      else {
        show(true, 'lyrics');
        await app.requestFullscreen();
      }
    } catch (_) {
      notice('无法切换全屏，请在主窗口重试');
    } finally {
      pending = false;
    }
  }

  scroll.onclick = e => {
    if (e.target.closest('[data-reload]')) return music.lyrics.retry?.();
    const line = e.target.closest('[data-line]');
    if (!line || !data?.synced) return;
    clearTimeout(resume);
    manual = false;
    scroll.classList.remove('browsing');
    music.player.seek(data.lines[+line.dataset.line].time).then(() => align(true)).catch(notice);
  };
  scroll.addEventListener('wheel', suspend, { passive: true });
  scroll.addEventListener('touchmove', suspend, { passive: true });
  scroll.onkeydown = e => { if (['ArrowUp', 'ArrowDown', 'PageDown', 'PageUp', 'End', 'Home'].includes(e.key)) suspend(); };

  relatedPane.onclick = e => {
    const navBtn = e.target.closest('[data-rel-page]');
    if (navBtn) {
      show(false);
      visit(navBtn.dataset.relPage, navBtn.dataset.relId);
      return;
    }
    if (e.target.closest('[data-rel-comments]')) {
      const song = music.player.getState().song;
      if (song) openComments(song, false);
      return;
    }
    const songBtn = e.target.closest('[data-rel-song]');
    if (songBtn) {
      const target = (music.player.getState().queue || []).find(s => String(s.id) === songBtn.dataset.relSong);
      if (target) music.play(target).catch(notice);
    }
  };

  for (const tabBtn of root.querySelectorAll('[data-stage-tab]')) {
    tabBtn.onclick = () => setTab(tabBtn.dataset.stageTab);
  }

  $('#collapse').onclick = () => show(false);
  let auxiliary = 'translation';
  $('#translation').onclick = () => {
    if (prefs.lyricsDisplay !== 'original') auxiliary = prefs.lyricsDisplay;
    try { settings.set('lyricsDisplay', prefs.lyricsDisplay === 'original' ? auxiliary : 'original'); }
    catch (error) { notice(error); }
  };
  art.ondblclick = toggleFullscreen;
  for (const btn of fullBtns) btn.onclick = toggleFullscreen;

  const observer = new ResizeObserver(() => { if (visible && activeTab === 'lyrics') align(false); });
  observer.observe(scroll);
  const unsubscribe = music.lyrics.subscribe(render);
  const unpref = settings.subscribe(configure);
  queuePane.hidden = true;
  configure();
  doc.addEventListener('fullscreenchange', changed);
  const onVisibility = () => { cancelAnimationFrame(frame); tick(true); };
  doc.addEventListener('visibilitychange', onVisibility);
  const onMotionChange = () => stage.classList.toggle('still', !motion());
  reduced.addEventListener?.('change', onMotionChange);

  const revealEvents = ['pointermove', 'pointerdown', 'focusin', 'keydown'];
  for (const ev of revealEvents) app.addEventListener(ev, reveal);

  function preview(seconds) {
    if (!visible || activeTab !== 'lyrics' || !data?.synced || !Number.isFinite(seconds)) return;
    position = seconds;
    stamp = performance.now();
    playing = false;
    highlight(seconds);
  }

  return {
    show, setTab, sync, preview, fullscreen, toggleFullscreen,
    get visible() { return visible; },
    get tab() { return activeTab; },
    dispose() {
      disposed = true;
      visible = false;
      fogVersion++;
      cachedCanvas = null;
      cachedKey = '';
      lastBackdrop = '';
      lastBlurKey = '';
      reduced.removeEventListener?.('change', onMotionChange);
      share.dispose();
      tune?.dispose?.();
      unsubscribe();
      unpref();
      observer.disconnect();
      clearTimeout(idle);
      clearTimeout(resume);
      clearTimeout(pulse);
      cancelAnimationFrame(frame);
      doc.removeEventListener('fullscreenchange', changed);
      doc.removeEventListener('visibilitychange', onVisibility);
      for (const ev of revealEvents) app.removeEventListener(ev, reveal);
      scroll.removeEventListener('wheel', suspend);
      scroll.removeEventListener('touchmove', suspend);
      if (fullscreen()) { controls.setFullscreenFrame?.(false); doc.exitFullscreen().catch(() => {}); }
    }
  };
}
