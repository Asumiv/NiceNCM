// Run the existing offline pages as top-level windows (required by the plugin
// framework). Each case gets a new profile, no credentials and no external URLs.
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

const browser = process.env.EDGE_PATH || [process.env['ProgramFiles(x86)'], process.env.ProgramFiles]
  .filter(Boolean).map(dir => join(dir, 'Microsoft/Edge/Application/msedge.exe')).find(existsSync);
if (!browser || !existsSync(browser)) throw Error('请安装 Microsoft Edge 或设置 EDGE_PATH');

const isEdge = /msedge/i.test(basename(browser));

// Disable Microsoft Edge implicit MSA/AAD sign-in, OneAuth, and Windows WAM
// token brokering so headless runs never spawn OS Windows Security PIN dialogs.
const disabledEdgeSignInFeatures = [
  'msImplicitSignin',
  'msOneAuthWAM',
  'msForceOneAuthWAM',
  'msLoadOneAuthInBackground',
  'msLazyLoadOneAuthInWebView',
  'msProfileSignIn',
  'msSignInWithMSAAccount',
  'msEnableProfileMSAAccountSSO',
  'msEnableProfileAADAccountSSO',
  'msSingleSignOnOSForPrimaryAccountIsShared',
  'msSingleSignOnForOSPrimaryAccountOnly',
  'msSingleSignOnForOSSecondaryAccountRS5Plus',
  'msSeamlessWebToBrowserSignIn',
  'msEnableWebToBrowserSignIn',
  'msEnableAADWebToBrowserSignIn',
  'msEdgeOnlineAccounts',
  'msEdgeOSAccountInfoSubstrate',
  'msEdgeOSAccountInfoManagerCache',
  'msPrimaryOSAccountInfoCache',
  'msEdgeProfileIntegratedAccountsInfo',
  'msCacheWebAccounts',
  'msIdentityCore',
  'msCombinedSyncSignIn',
  'msEdgeSignInAccountPicker',
  'msEdgeSignInAccountPickerFRE',
  'msWinRTWaitForIdentityHelperStartup'
].join(',');

function prepareIsolatedProfile(profileDir) {
  mkdirSync(join(profileDir, 'Default'), { recursive: true });
  writeFileSync(join(profileDir, 'First Run'), '');
  writeFileSync(join(profileDir, 'Default', 'Preferences'), JSON.stringify({
    signin: { allowed: false, allowed_on_next_startup: false },
    browser: { has_seen_welcome_page: true }
  }));
}

const cases = [
  ...['', 'apple', 'queue-search', 'apple-queue-search', 'apple-playback', 'performance', 'playback-notice',
    'track-shortcuts', 'home-check', 'window-corners', 'bar-check', 'external-lyrics', 'legacy-theme', 'cloud-check',
    'report-check', 'daily-plus', 'lyric-card', 'apple-daily-plus', 'apple-lyric-card', 'apple-liquid', 'apple-artist',
    'apple-home', 'apple-library', 'apple-library-tools', 'apple-comments', 'apple-shelves'].map(hash => ['spotify', hash]),
  ...['', 'original', 'apple', 'youtube', 'market', 'market-light', 'diagnostics', 'original-diagnostics',
    'shortcuts', 'apple-recognition', 'spotify-recognition', 'youtube-recognition'].map(hash => ['center', hash]),
  ...['', 'light', 'queue-search', 'preview-home', 'preview-home-light', 'preview-explore',
    'preview-watch-lyrics', 'preview-watch-theater', 'preview-watch-queue', 'preview-watch-related',
    'preview-library', 'preview-playlist', 'preview-artist', 'preview-report'].map(hash => ['youtube', hash]),
  ['youtube', 'queue-search-light', 640, 560],
  ['tray'], ['mini-player'], ['together'], ['panel'],
  ['spotify', 'queue-search-light', 640, 560], ['spotify', 'apple-queue-search-light', 640, 560],
  ['spotify', 'apple-library-tools-light', 640, 560],
];

function collectResult() {
  if (window.top !== window) return;
  const output = document.querySelector('output');
  const send = () => {
    const value = output.textContent.trim();
    if (/^(PASS|FAIL|测试通过|测试失败)/.test(value)) navigator.sendBeacon('result', value.slice(0, 2000));
  };
  new MutationObserver(send).observe(output, { childList: true, subtree: true });
  send();
}

async function run(page, hash = '', width = 1366, height = 850) {
  const tmp = realpathSync(tmpdir()), dir = mkdtempSync(join(tmp, 'nicencm-ui-'));
  const prefix = '/' + randomUUID() + '/';
  let result = '', failure, logs = '';
  const server = createServer((req, res) => {
    const path = req.url.split('?')[0];
    if (!path.startsWith(prefix)) return res.writeHead(404).end();
    const file = path.slice(prefix.length);
    if (req.method === 'POST' && file === 'test/browser/result') {
      let body = '';
      req.setEncoding('utf8');
      req.on('data', chunk => { if (body.length < 2048) body += chunk; });
      req.on('end', () => {
        if (!result || /^(FAIL|测试失败)/.test(body)) result = body;
        res.writeHead(204).end();
      });
      return;
    }
    const html = file === 'test/browser/' + page + '.html';
    const script = /^(src|themes|plugins\/NiceNCM)\/(?:[\w-]+\/)*[\w-]+\.js$/.test(file);
    if (req.method !== 'GET' || (!html && !script)) return res.writeHead(404).end();
    const url = new URL('../' + file, import.meta.url);
    if (!existsSync(url)) return res.writeHead(404).end();
    const content = readFileSync(url, 'utf8');
    res.writeHead(200, {
      'Content-Type': (html ? 'text/html' : 'text/javascript') + '; charset=utf-8',
      'Content-Security-Policy': "default-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; frame-src 'self'; connect-src 'self'"
    });
    res.end(html ? content + '<script>(' + collectResult.toString() + ')()</script>' : content);
  });
  try {
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const url = 'http://127.0.0.1:' + server.address().port + prefix + 'test/browser/' + page + '.html#' + hash;
    const shot = join(dir, 'done.png');
    const profileDir = join(dir, 'profile');
    prepareIsolatedProfile(profileDir);
    const args = [
      '--headless',
      isEdge ? '--inprivate' : '--incognito',
      '--disable-gpu',
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-extensions',
      '--disable-background-networking',
      '--disable-sync',
      '--disable-component-update',
      '--disable-default-apps',
      '--no-service-autorun',
      '--password-store=basic',
      '--use-mock-keychain',
      '--auth-server-allowlist=_',
      '--enable-automation',
      ...(isEdge ? ['--disable-features=' + disabledEdgeSignInFeatures] : []),
      '--force-device-scale-factor=1',
      '--window-size=' + width + ',' + height,
      '--user-data-dir=' + profileDir,
      '--virtual-time-budget=16000',
      '--screenshot=' + shot,
      url
    ];
    const child = spawn(browser, args,
    { windowsHide: true, timeout: 30000, stdio: ['ignore', 'ignore', 'pipe'] });
    child.stderr.on('data', chunk => { logs = (logs + chunk).slice(-500); });
    child.on('error', error => { failure = error; });
    child.on('exit', code => { if (code !== 0) failure = Error('Edge exit ' + code + ': ' + logs); });
    // Windows Edge can delegate launch to another process. Its initial exit
    // code and stdout do not indicate that the fixture has finished.
    const until = Date.now() + 30000;
    while (!failure && !existsSync(shot) && Date.now() < until) await delay(80);
    if (failure) throw failure;
    if (!existsSync(shot) || !/^(PASS|测试通过)/.test(result)) throw Error(result || '未收到结果 ' + logs);
  } finally {
    server.close();
    server.closeAllConnections();
    const actual = realpathSync(dir);
    if (dirname(actual) === tmp && /^nicencm-ui-[a-zA-Z0-9]+$/.test(basename(actual)))
      rmSync(actual, { recursive: true, force: true, maxRetries: 12, retryDelay: 150 });
  }
}

const filters = process.argv.slice(2);
let passed = 0, failed = 0;
for (const fixture of cases) {
  const label = fixture[0] + (fixture[1] ? '#' + fixture[1] : '');
  if (filters.length && !filters.some(filter => label.includes(filter))) continue;
  try { await run(...fixture); passed++; console.log('PASS', label); }
  catch (error) { failed++; console.error('FAIL', label, error.message); }
}
if (!passed && !failed) throw Error('没有匹配的浏览器测试');
console.log('浏览器测试通过 ' + passed + ' 项，失败 ' + failed + ' 项');
if (failed) process.exitCode = 1;
