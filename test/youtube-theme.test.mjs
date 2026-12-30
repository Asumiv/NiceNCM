import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import { buildRuntime } from '../tools/build-js.mjs';
import { createPage } from './helpers/page.mjs';

const TARGET_PAGE = 'orpheus://orpheus/pub/app.html';

function youtubeThemeSource() {
  return [
    'src/sdk/presentation.js',
    'src/ui/queue.js',
    'src/sdk/listening.js',
    'themes/YouTubeMusic/shared.js',
    'themes/YouTubeMusic/library.js',
    'themes/YouTubeMusic/views.js',
    'themes/YouTubeMusic/dialogs.js',
    'themes/YouTubeMusic/report.js',
    'themes/YouTubeMusic/stage.js',
    'themes/YouTubeMusic/theme.js'
  ].map(file => readFileSync(new URL('../' + file, import.meta.url), 'utf8')).join('\n');
}

function makeMockEl() {
  const listeners = new Map(), attrs = new Map(), classes = new Set(), props = new Map();
  return {
    innerHTML: '', textContent: '', value: '', hidden: false, disabled: false, scrollTop: 0, open: false, className: '',
    clientHeight: 600, offsetTop: 0, offsetHeight: 40, children: [],
    dataset: {},
    style: {
      fontFamily: '',
      setProperty(k, v) { props.set(k, String(v)); },
      getPropertyValue(k) { return props.get(k) || ''; },
      removeProperty(k) { props.delete(k); }
    },
    classList: {
      toggle(k, v) {
        if (v === undefined) {
          if (classes.has(k)) { classes.delete(k); return false; }
          classes.add(k); return true;
        }
        if (v) classes.add(k); else classes.delete(k);
        return !!v;
      },
      add(k) { classes.add(k); },
      remove(k) { classes.delete(k); },
      contains(k) { return classes.has(k); }
    },
    setAttribute(k, v) { attrs.set(k, String(v)); },
    getAttribute(k) { return attrs.get(k) ?? null; },
    removeAttribute(k) { attrs.delete(k); },
    addEventListener(type, fn) { if (!listeners.has(type)) listeners.set(type, []); listeners.get(type).push(fn); },
    removeEventListener(type, fn) { listeners.set(type, (listeners.get(type) || []).filter(item => item !== fn)); },
    dispatch(type, event = {}) { for (const fn of listeners.get(type) || []) fn(event); },
    showModal() { this.open = true; },
    close() { this.open = false; this.dispatch('close'); },
    contains() { return false; },
    focus() {},
    blur() {},
    insertAdjacentHTML(_pos, html) { this.innerHTML += html; },
    querySelector() { return null; },
    querySelectorAll() { return []; },
    append() {},
    insertBefore() {},
    replaceChildren() {},
    remove() {},
    closest() { return null; },
    cloneNode() { return makeMockEl(); },
    firstElementChild: { style: {}, innerHTML: '', remove() {} }
  };
}

test('YouTube Music 主题在运行时作为受保护内置主题注册，且调色板与模式同步正确', () => {
  const { code } = buildRuntime({ plugins: [] });
  const values = new Map([
    ['NiceNCM.frontend', 'youtube'],
    ['nicencm.nativeStartup.v1', JSON.stringify({ version: 1, storage: { downloadDir: 'd', cacheDir: 'c', capacity: 123 } })]
  ]);
  const page = createPage({ url: TARGET_PAGE, readyState: 'loading' });
  Object.assign(page.window, {
    channel: { call() {}, registerCall(_n, fn) { if (typeof fn === 'function') fn(); } },
    setTimeout: () => 1,
    clearTimeout() {},
    localStorage: {
      getItem: key => values.get(key) ?? null,
      setItem: (key, val) => values.set(key, String(val)),
      removeItem: key => values.delete(key)
    }
  });
  page.context.setTimeout = page.window.setTimeout;
  vm.runInContext(code, page.context);

  const app = page.window.NiceNCM;
  assert.ok(app.themes.list().includes('youtube'), '主题列表应包含 youtube');
  const meta = app.themes.describe().find(item => item.id === 'youtube');
  assert.deepEqual({ ...meta }, {
    id: 'youtube',
    name: 'YouTube Music',
    description: 'YouTube Music 风格的界面',
    builtin: true,
    hasSettings: true
  });
  assert.equal(app.themes.unregister('youtube'), false, '内置主题不应被注销');
  assert.equal(app.ui.mode, 'youtube');
  assert.equal(app.ui.colorScheme, 'dark');
  assert.equal(app.ui.accentColor, '#ff0033');
});

test('YouTube Music 主题完整支持外观设置、侧栏折叠、首页/探索/媒体库、Recap 报告与三标签播放页', async () => {
  const source = youtubeThemeSource();
  const storageMap = new Map();
  const storage = {
    get length() { return storageMap.size; },
    key(i) { return Array.from(storageMap.keys())[i] ?? null; },
    getItem(k) { return storageMap.has(k) ? storageMap.get(k) : null; },
    setItem(k, v) { storageMap.set(k, String(v)); },
    removeItem(k) { storageMap.delete(k); }
  };

  const elements = new Map();
  const bySelector = sel => {
    if (!elements.has(sel)) elements.set(sel, makeMockEl());
    return elements.get(sel);
  };
  const stageTabBtns = ['queue', 'lyrics', 'related'].map(tab => {
    const el = makeMockEl();
    el.dataset.stageTab = tab;
    return el;
  });
  const stageModeBtns = ['split', 'theater'].map(mode => {
    const el = makeMockEl();
    el.dataset.stageMode = mode;
    return el;
  });
  const doc = {
    hidden: false,
    createElement: makeMockEl,
    addEventListener() {},
    removeEventListener() {},
    exitFullscreen: async () => {}
  };
  const root = {
    innerHTML: '',
    activeElement: null,
    fullscreenElement: null,
    querySelector: bySelector,
    querySelectorAll(sel) {
      if (sel === '[data-stage-tab]') return stageTabBtns;
      if (sel === '[data-stage-mode]') return stageModeBtns;
      return [];
    }
  };
  bySelector('.ytm').ownerDocument = doc;

  const track = {
    id: 201,
    name: 'Midnight Signal',
    ar: [{ id: 11, name: 'Neon Wave' }],
    al: { id: 31, name: 'Night Drive', picUrl: 'https://p1.music.126.net/ytm-cover.jpg' },
    dt: 215000
  };
  const track2 = {
    id: 202,
    name: 'Red Horizon',
    ar: [{ id: 12, name: 'Pulse Club' }],
    al: { id: 32, name: 'Afterhours', picUrl: 'https://p1.music.126.net/ytm-cover-2.jpg' },
    dt: 198000
  };

  const model = {
    account: { userId: '88', profile: { nickname: 'YTMUser' } },
    verified: true,
    likes: { ids: new Set(['201']), pending: new Set(), loaded: true, error: null },
    created: { key: 'created', loaded: true, loading: false, items: [{ id: 501, name: '通勤循环', trackCount: 12 }], more: false, error: null },
    subscribed: { key: 'subscribed', loaded: true, loading: false, items: [{ id: 502, name: '深夜合成波', creator: { nickname: '电台编辑' } }], more: false, error: null },
    liked: { key: 'liked', loaded: true, loading: false, items: [track], meta: null, error: null },
    daily: { key: 'daily', loaded: true, loading: false, items: [track, track2], error: null },
    recommended: { key: 'recommended', loaded: true, loading: false, items: [{ id: 601, name: '电子浪潮精选', playCount: 452000 }], error: null },
    toplists: { key: 'toplists', loaded: true, loading: false, items: [{ id: 19723756, name: '飙升榜', updateFrequency: '每天更新' }], error: null },
    followedArtists: { key: 'followedArtists', loaded: true, loading: false, items: [{ id: 11, name: 'Neon Wave', albumSize: 3 }], error: null },
    subscribedAlbums: { key: 'subscribedAlbums', loaded: true, loading: false, items: [{ id: 31, name: 'Night Drive', artist: { name: 'Neon Wave' } }], error: null },
    roaming: { key: 'DEFAULT', loaded: true, loading: false, items: [track], meta: { mode: 'DEFAULT' }, error: null },
    playlist: { key: '', loaded: false, loading: false, items: [], error: null },
    album: { key: '', loaded: false, loading: false, items: [], error: null },
    queue: { key: 'queue', loaded: true, loading: false, items: [], error: null }
  };

  let currentPrefs = {
    appearance: 'dark', accent: 'red', typeface: 'default', sidebarWidth: 240, radius: 8,
    closeBehavior: 'tray', playlistOrder: 'original', recordTime: true, libraryFirst: false,
    showQuick: true, showRecent: true, showRecommended: true, showCreated: true, showSubscribed: false,
    motion: true, ambientBlur: 40, haze: 44, wordGlow: true, lyricsDisplay: 'translation', lyricsSize: 100, autoScroll: true
  };
  let onSettingsChange = null;
  let lyricsVisible = false;
  let lyricSubscriber = null;
  const miniAppearances = [];
  let nowMs = Date.now();

  const win = {
    matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
    addEventListener() {},
    removeEventListener() {},
    localStorage: storage,
    NiceNCM: {
      sdk: { artwork: { getUrl: url => url || '' } },
      _recentTracks: () => ({ list: () => [track], record: () => false, clear() {} }),
      _lyricCard: { mount: () => ({ update() {}, dispose() {} }) },
      _lyricTune: { mount: () => ({ close() {}, dispose() {} }) },
      _playbackMessage: err => err?.message || ''
    }
  };

  const context = {
    youtubeMusicStyles: '',
    youtubeStageStyles: '',
    youtubeReportStyles: '',
    ResizeObserver: class { observe() {} disconnect() {} },
    Intl, Map, Set, URL, Promise, Math, Date, Number, String, Array, Object, JSON,
    performance: { now: () => nowMs },
    setTimeout, clearTimeout, setInterval, clearInterval,
    requestAnimationFrame: fn => setTimeout(fn, 0),
    cancelAnimationFrame: clearTimeout,
    localStorage: storage,
    document: doc,
    window: win
  };

  const ytTheme = vm.runInNewContext(source + '\nyoutubeMusicTheme;', context);

  // Verify settings schema matches frontend.js openSettings() group anchors.
  for (const anchor of ['appearance', 'sidebarWidth', 'closeBehavior', 'playlistOrder', 'libraryFirst', 'motion', 'wordGlow']) {
    assert.ok(Object.prototype.hasOwnProperty.call(ytTheme.fields, anchor), '缺少设置分组锚点: ' + anchor);
  }
  assert.equal(ytTheme.fields.appearance.default, 'dark');
  assert.equal(ytTheme.fields.accent.default, 'red');
  assert.equal(ytTheme.fields.sidebarWidth.default, 240);
  assert.equal(ytTheme.fields.radius.default, 8);

  // Seed listening stats for Recap verification.
  const seeded = win.NiceNCM._listening.create(storage, '88', () => nowMs);
  seeded.update({ song: track, playback: { status: 'playing', playId: 'p-ytm-1', songId: '201', current: 0, duration: 215, buffering: false } });
  nowMs += 45000;
  seeded.update({ song: track, playback: { status: 'paused', playId: 'p-ytm-1', songId: '201', current: 45, duration: 215, buffering: false } });

  const playerState = {
    song: track,
    queue: [track, track2],
    source: 'youtube:quickPicks',
    shuffle: false,
    repeatOne: false,
    dynamic: false,
    loading: false,
    playback: { status: 'paused', current: 30, duration: 215, volume: 0.7, playId: 'p-ytm-1', songId: '201' }
  };

  const cleanup = ytTheme.mount({
    root,
    sdk: {
      window: { observeState: () => ({ dispose() {}, toggleMaximize() {} }) },
      presentation: win.NiceNCM._presentation
    },
    music: {
      initialized: Promise.resolve(model.account),
      onError: () => () => {},
      volume: () => 0.7,
      play: async () => {},
      player: {
        getState: () => playerState,
        subscribe: () => () => {},
        moveQueue: async () => {}
      },
      lyrics: {
        subscribe: fn => { lyricSubscriber = fn; return () => {}; },
        setVisible(open) { lyricsVisible = !!open; },
        getState: () => ({ status: 'idle', lines: [] })
      },
      library: {
        getState: () => model,
        subscribe: () => () => {},
        canLike: () => true,
        load: async () => {}
      }
    },
    theme: {
      settings: {
        get: () => currentPrefs,
        subscribe(fn) { onSettingsChange = fn; return () => {}; }
      },
      setMiniAppearance(scheme, accent) { miniAppearances.push([scheme, accent]); }
    }
  });

  await new Promise(resolve => setTimeout(resolve, 10));

  try {
    const appEl = bySelector('.ytm');
    const mainEl = bySelector('main');
    assert.ok(root.innerHTML.includes('id="menu-toggle"') && root.innerHTML.includes('id="expand-player"'), '外壳应包含折叠导航和展开播放页按钮');
    assert.equal(appEl.style.getPropertyValue('--accent'), '#ff0033');
    assert.equal(appEl.style.getPropertyValue('--accent-rgb'), '255,0,51');
    assert.deepEqual(miniAppearances[miniAppearances.length - 1], ['dark', '#ff0033']);

    // Home page should render mood chips, Quick Picks, Listen Again, and Recommended Playlists.
    assert.ok(mainEl.innerHTML.includes('快速精选') && mainEl.innerHTML.includes('Midnight Signal'), '首页应渲染快速精选曲目');
    assert.ok(mainEl.innerHTML.includes('再听一次') && mainEl.innerHTML.includes('Night Drive'), '首页应渲染再听一次专辑');
    assert.ok(mainEl.innerHTML.includes('精选歌单推荐') && mainEl.innerHTML.includes('电子浪潮精选'), '首页应渲染推荐歌单');

    // Toggle sidebar collapse and verify localStorage persistence.
    const menuBtn = { id: 'menu-toggle', disabled: false, dataset: {}, classList: { contains: () => false }, closest() { return this; } };
    appEl.dispatch('click', { target: { closest: () => menuBtn } });
    assert.ok(appEl.classList.contains('collapsed'), '点击汉堡按钮应折叠侧栏');
    assert.equal(storage.getItem('NiceNCM.youtube.collapsed'), '1');
    appEl.dispatch('click', { target: { closest: () => menuBtn } });
    assert.ok(!appEl.classList.contains('collapsed'), '再次点击应展开侧栏');

    // Navigate to Explore and Library hub.
    const clickNav = page => appEl.dispatch('click', {
      target: { closest: () => ({ disabled: false, dataset: { page, id: '' }, classList: { contains: () => false }, closest() { return this; } }) }
    });
    clickNav('explore');
    assert.ok(mainEl.innerHTML.includes('ytm-explore-cards') && mainEl.innerHTML.includes('每日拾音') && mainEl.innerHTML.includes('飙升榜'), '探索页应渲染发现卡片与官方排行榜');

    clickNav('library');
    assert.ok(mainEl.innerHTML.includes('媒体库') && mainEl.innerHTML.includes('通勤循环') && mainEl.innerHTML.includes('深夜合成波') && mainEl.innerHTML.includes('关注的歌手'), '媒体库应整合自建/收藏歌单与云端歌手/专辑入口');

    clickNav('added');
    assert.ok(mainEl.innerHTML.includes('class="tabs"') && mainEl.innerHTML.includes('最近添加'), '最近添加子页应保留媒体库标签栏');

    clickNav('followedArtists');
    assert.ok(mainEl.innerHTML.includes('Neon Wave'), '关注的歌手视图应展示歌手列表');

    clickNav('subscribedAlbums');
    assert.ok(mainEl.innerHTML.includes('Night Drive'), '收藏的专辑视图应展示专辑列表');

    clickNav('roaming');
    assert.ok(mainEl.innerHTML.includes('roam-modes') && mainEl.innerHTML.includes('熟悉旋律'), '私人漫游页应渲染漫游模式切换胶囊');

    // Verify Continue Listening banner appears on Home for restored paused playback.
    playerState.playback = { ...playerState.playback, restored: true, status: 'paused' };
    clickNav('home');
    assert.ok(mainEl.innerHTML.includes('ytm-resume') && mainEl.innerHTML.includes('继续收听'), '恢复上次暂停曲目时首页应显示继续收听横幅');
    playerState.playback = { ...playerState.playback, restored: false };

    // Navigate to YouTube Music Recap listening report.
    clickNav('listening');
    assert.ok(mainEl.innerHTML.includes('YOUTUBE MUSIC RECAP') && mainEl.innerHTML.includes('Midnight Signal'), 'Recap 总览应渲染头号单曲与眉标');
    assert.ok(mainEl.innerHTML.includes('data-rp-shift="1" aria-label="下一周期" disabled'), '当前周期应禁用向前翻到未来周期');
    assert.ok(mainEl.innerHTML.includes('ytm-rp-dot'), '趋势图应使用等比 HTML 圆点覆盖层避免拉伸');

    appEl.dispatch('click', {
      target: { closest: () => ({ disabled: false, dataset: { rpShift: '-1' }, classList: { contains: () => false }, closest() { return this; } }) }
    });
    assert.ok(mainEl.innerHTML.includes('data-rp-today'), '切到历史周期后应显示回到当前周期按钮');

    appEl.dispatch('click', {
      target: { closest: () => ({ disabled: false, dataset: { rpToday: '' }, classList: { contains: () => false }, closest() { return this; } }) }
    });
    assert.ok(mainEl.innerHTML.includes('data-rp-shift="1" aria-label="下一周期" disabled'), '点击回到当前周期后应恢复最新周期');

    appEl.dispatch('click', {
      target: { closest: () => ({ disabled: false, dataset: { rpPage: 'memories' }, classList: { contains: () => false }, closest() { return this; } }) }
    });
    assert.ok(mainEl.innerHTML.includes('喜欢的音乐 1 首'), '成就页应展示喜欢的音乐里程碑');

    appEl.dispatch('click', {
      target: { closest: () => ({ disabled: false, dataset: { rpPage: 'overview' }, classList: { contains: () => false }, closest() { return this; } }) }
    });

    appEl.dispatch('click', {
      target: { closest: () => ({ disabled: false, dataset: { rpKind: 'year' }, classList: { contains: () => false }, closest() { return this; } }) }
    });
    assert.ok(mainEl.innerHTML.includes('ytm-rp-month-card') && mainEl.innerHTML.includes('月度 Recap 卡片墙'), 'Recap 年报应展示月度卡片墙');

    // Switch settings to light + blue accent + serif + recordTime off.
    currentPrefs = { ...currentPrefs, appearance: 'light', accent: 'blue', typeface: 'serif', sidebarWidth: 272, radius: 14, recordTime: false };
    onSettingsChange(currentPrefs);
    assert.ok(appEl.classList.contains('light'));
    assert.equal(appEl.style.getPropertyValue('--accent'), '#065fd4');
    assert.ok(appEl.style.fontFamily.includes('SimSun'));
    assert.equal(appEl.style.getPropertyValue('--sidebar'), 'min(272px,32vw)');
    assert.equal(appEl.style.getPropertyValue('--radius'), '14px');
    assert.deepEqual(miniAppearances[miniAppearances.length - 1], ['light', '#065fd4']);
    assert.ok(mainEl.innerHTML.includes('已暂停本机听歌时长统计'), '关闭统计后 Recap 应提示已暂停');

    // Test 3-tab Watch / Player Page transitions (Up Next -> Lyrics -> Related -> Close).
    const queueTrigger = { id: 'queue', disabled: false, dataset: {}, classList: { contains: () => false }, closest() { return this; } };
    appEl.dispatch('click', { target: { closest: () => queueTrigger } });
    assert.equal(bySelector('.stage').hidden, false, '点击待播队列应滑出播放页');
    assert.equal(bySelector('#queue-panel').hidden, false, '待播清单标签应可见');
    assert.equal(bySelector('#stage-lyrics-tools').hidden, true, '队列标签下应隐藏歌词专用工具');
    assert.equal(lyricsVisible, false, '队列标签下不提前请求歌词');

    stageTabBtns[1].onclick();
    assert.equal(bySelector('#lyrics-pane').hidden, false, '切到歌词标签后歌词容器可见');
    assert.equal(bySelector('#stage-lyrics-tools').hidden, false, '歌词标签下歌词专用工具应可见');
    assert.equal(lyricsVisible, true, '切到歌词标签应激活歌词会话');
    stageModeBtns[1].onclick();
    assert.ok(bySelector('.stage').classList.contains('theater'), '切换专注歌词模式应添加 theater 类');
    stageModeBtns[0].onclick();
    assert.ok(!bySelector('.stage').classList.contains('theater'), '切回标准模式应移除 theater 类');
    lyricSubscriber({
      song: track,
      status: 'ready',
      synced: true,
      source: 'LRCLIB',
      offsetMs: 200,
      lines: [{ time: 0, text: 'Signal in the night', translation: '夜色信号' }]
    });
    assert.ok(bySelector('#lyrics-pane').innerHTML.includes('Signal in the night') &&
      bySelector('#lyrics-pane').innerHTML.includes('LRCLIB') &&
      bySelector('#lyrics-pane').innerHTML.includes('+0.2s'), '歌词区应渲染原文、来源与时间偏移');

    stageTabBtns[2].onclick();
    assert.equal(bySelector('#related-panel').hidden, false, '切到相关内容标签应可见');
    assert.ok(bySelector('#related-panel').innerHTML.includes('Night Drive') &&
      bySelector('#related-panel').innerHTML.includes('Neon Wave') &&
      bySelector('#related-panel').innerHTML.includes('Red Horizon'), '相关内容应展示专辑、艺人与同队列曲目');

    bySelector('#collapse').onclick();
    assert.equal(bySelector('.stage').hidden, true, '收起按钮应关闭播放页');
    assert.equal(bySelector('#queue-panel').hidden, true);
    assert.equal(lyricsVisible, false);
  } finally {
    cleanup();
  }
});
