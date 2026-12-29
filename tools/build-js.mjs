import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  statSync,
  writeFileSync
} from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const FRAMEWORK_TOKEN = '/*__NICENCM_FRAMEWORK__*/';
const PLUGINS_TOKEN = '/*__NICENCM_PLUGINS__*/';
const MUSIC_TOKEN = '/*__NICENCM_MUSIC__*/';

function renderMusic(root) {
  const modules = [
    'startup', 'preferences', 'theme-settings', 'backup', 'bridge', 'network', 'update-check', 'plugin-market',
    'play-history', 'play-report', 'lyrics', 'local-music', 'audio-source',
    'now-playing-transport', 'now-playing', 'playback', 'smtc', 'cloud-lyrics', 'mini-player', 'listen-together', 'desktop-lyrics', 'original-media', 'desktop', 'shortcuts', 'cache',
    'playlist-sync', 'player', 'sleep-timer', 'persistence', 'listening', 'presentation', 'cloud', 'daily-plus', 'library', 'music', 'comments', 'api'
  ];
  const scripts = [
    'third_party/amll/ttml.js', ...modules.map(name => 'src/sdk/' + name + '.js'),
    'src/ui/local-files.js', 'src/ui/tray.js', 'src/ui/mini-player.js', 'src/ui/listen-together.js', 'src/ui/plugin-market.js', 'src/ui/control-center.js', 'src/ui/lyric-card.js', 'src/ui/lyric-tune.js', 'themes/AppleMusic/styles.js',
    'src/ui/comments.js', 'src/ui/queue.js', 'src/ui/recognition.js', 'src/ui/sleep-timer.js', 'themes/AppleMusic/album-styles.js', 'themes/AppleMusic/stage-styles.js', 'themes/AppleMusic/report-styles.js',
    'themes/AppleMusic/shared.js', 'themes/AppleMusic/liquid.js', 'themes/AppleMusic/stage.js', 'themes/AppleMusic/report.js', 'themes/AppleMusic/library.js', 'themes/AppleMusic/views.js', 'themes/AppleMusic/dialogs.js', 'themes/AppleMusic/theme.js',
    'themes/YouTubeMusic/styles.js', 'themes/YouTubeMusic/stage-styles.js', 'themes/YouTubeMusic/report-styles.js',
    'themes/YouTubeMusic/shared.js', 'themes/YouTubeMusic/stage.js', 'themes/YouTubeMusic/report.js',
    'themes/YouTubeMusic/library.js', 'themes/YouTubeMusic/views.js', 'themes/YouTubeMusic/dialogs.js', 'themes/YouTubeMusic/theme.js',
    'src/ui/frontend.js',
    'themes/Spotify/styles.js', 'themes/Spotify/styles-panels.js', 'themes/Spotify/styles-lyrics.js',
    'themes/Spotify/styles-report.js', 'themes/Spotify/shared.js',
    'themes/Spotify/report.js', 'themes/Spotify/lyrics.js', 'themes/Spotify/queue.js',
    'themes/Spotify/browse.js', 'themes/Spotify/library-views.js',
    'themes/Spotify/song-menu.js', 'themes/Spotify/window-shell.js', 'themes/Spotify/player-bar.js',
    'themes/Spotify/playlists-dialog.js', 'themes/Spotify/theme.js'
  ];
  const fields = JSON.parse(readUtf8(join(root, 'themes/Spotify/settings.json')));
  return 'const spotifySettings = ' + escapeJsonForScript(fields) + ';\n' +
    scripts.map(path => '// ---- ' + path + ' ----\n' + readUtf8(join(root, path))).join('\n');
}

function readUtf8(file) {
  return readFileSync(file, 'utf8').replace(/^\uFEFF/, '');
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function escapeJsonForScript(value) {
  return JSON.stringify(value)
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

function isInside(parent, child) {
  const path = relative(parent, child);
  return path.length > 0 && path !== '..' &&
    !path.startsWith('..' + (process.platform === 'win32' ? '\\' : '/')) &&
    !isAbsolute(path);
}

/**
 * Reads every plugins/<folder>/manifest.json, validates it and loads the
 * scripts listed under injects.Main. Plugins are returned in slug order.
 */
export function loadPlugins(root = projectRoot) {
  const pluginsDirectory = join(root, 'plugins');
  if (!existsSync(pluginsDirectory)) return [];

  const folders = readdirSync(pluginsDirectory, { withFileTypes: true })
    .filter(entry => entry.isDirectory() && !entry.name.startsWith('.'))
    .map(entry => entry.name)
    .sort((left, right) => left < right ? -1 : left > right ? 1 : 0);

  const plugins = [];
  const seenSlugs = new Map();

  for (const folder of folders) {
    const pluginDirectory = join(pluginsDirectory, folder);
    const manifestPath = join(pluginDirectory, 'manifest.json');
    if (!existsSync(manifestPath)) continue;

    let manifest;
    try {
      manifest = JSON.parse(readUtf8(manifestPath));
    } catch (error) {
      throw new Error(`Invalid manifest for plugin folder "${folder}": ${error.message}`);
    }
    assert(manifest && typeof manifest === 'object' && !Array.isArray(manifest),
      `Plugin "${folder}" manifest must be a JSON object.`);
    assert(manifest.manifest_version === 1,
      `Plugin "${folder}" must use manifest_version 1.`);
    assert(typeof manifest.name === 'string' && manifest.name.trim().length > 0,
      `Plugin "${folder}" manifest is missing "name".`);
    assert(typeof manifest.version === 'string' && manifest.version.trim().length > 0,
      `Plugin "${folder}" manifest is missing "version".`);

    const slug = typeof manifest.slug === 'string' && manifest.slug.length > 0
      ? manifest.slug
      : folder;
    assert(/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(slug),
      `Plugin "${folder}" has an invalid slug: ${slug}`);
    assert(!seenSlugs.has(slug),
      `Duplicate plugin slug "${slug}" in "${folder}" and "${seenSlugs.get(slug)}".`);
    seenSlugs.set(slug, folder);
    manifest.slug = slug;

    const injections = manifest.injects && manifest.injects.Main;
    assert(Array.isArray(injections) && injections.length > 0,
      `Plugin "${slug}" has no injects.Main scripts.`);

    const scripts = [];
    for (const injection of injections) {
      assert(injection && typeof injection.file === 'string' &&
        injection.file.length > 0,
        `Plugin "${slug}" has an injects.Main entry without "file".`);
      const scriptPath = resolve(pluginDirectory, injection.file);
      assert(isInside(pluginDirectory, scriptPath),
        `Plugin "${slug}" script escapes its directory: ${injection.file}`);
      assert(existsSync(scriptPath) && statSync(scriptPath).isFile(),
        `Plugin "${slug}" script not found: ${injection.file}`);
      scripts.push({ file: injection.file, source: readUtf8(scriptPath) });
    }

    plugins.push({ folder, manifest, scripts });
  }

  plugins.sort((left, right) => left.manifest.slug < right.manifest.slug ? -1 :
    left.manifest.slug > right.manifest.slug ? 1 : 0);
  return plugins;
}

function renderPlugin(plugin) {
  const slug = plugin.manifest.slug;
  const lines = [
    `/* NiceNCM plugin: ${slug} */`,
    'framework.register({',
    `  manifest: ${escapeJsonForScript(plugin.manifest)},`,
    '  factory: function (plugin) {'
  ];

  for (const script of plugin.scripts) {
    const safeName = script.file.replace(/\*\//g, '* /');
    lines.push('    (function () {');
    lines.push(`// ---- ${safeName} ----`);
    lines.push(script.source);
    lines.push(`// ---- end ${safeName} ----`);
    lines.push('    })();');
  }

  lines.push('  }');
  lines.push('});');
  return lines.join('\n');
}

/**
 * Builds the complete JavaScript runtime that is embedded in msimg32.dll.
 * The returned string is also written to build/runtime.js for inspection.
 */
export function buildRuntime({ root = projectRoot, plugins } = {}) {
  const entries = plugins === undefined ? loadPlugins(root) : plugins;
  const framework = readUtf8(join(root, 'src', 'framework.js'));
  const template = readUtf8(join(root, 'src', 'runtime.js'));

  assert(template.includes(FRAMEWORK_TOKEN),
    `src/runtime.js is missing ${FRAMEWORK_TOKEN}`);
  assert(template.includes(PLUGINS_TOKEN),
    `src/runtime.js is missing ${PLUGINS_TOKEN}`);

  let code = template.replace(FRAMEWORK_TOKEN, () => framework);
  assert(template.includes(MUSIC_TOKEN), 'Missing music SDK entry');
  code = code.replace(MUSIC_TOKEN, () => renderMusic(root));
  const archive = readUtf8(join(root, 'third_party/fflate/umd/index.js'));
  const local = readUtf8(join(root, 'src/local-plugins.js'));
  code = code.replace(PLUGINS_TOKEN, () => entries.map(renderPlugin).join('\n\n') +
    '\n(function(module, exports) {\n' + archive + '\n' + local + '\n})({}, {});');
  code += '\n//# sourceURL=nicencm://runtime.js\n';
  return { code, plugins: entries };
}

export function writeBuild({ root = projectRoot } = {}) {
  const { code, plugins } = buildRuntime({ root });
  const buildDirectory = join(root, 'build');
  mkdirSync(buildDirectory, { recursive: true });
  const runtimePath = join(buildDirectory, 'runtime.js');
  writeFileSync(runtimePath, code, 'utf8');
  return { code, plugins, runtimePath };
}

if (process.argv[1] &&
    resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const result = writeBuild();
    console.log(`[NiceNCM] JavaScript runtime: ${result.plugins.length} plugin(s), ` +
      `${Buffer.byteLength(result.code, 'utf8')} bytes`);
    console.log(`[NiceNCM] Wrote ${relative(projectRoot, result.runtimePath)}`);
  } catch (error) {
    console.error('[NiceNCM]', error.message || error);
    process.exitCode = 1;
  }
}
