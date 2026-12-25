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
    'startup', 'preferences', 'theme-settings', 'bridge', 'network', 'update-check', 'client-log-crypto',
    'play-history', 'play-report', 'lyrics', 'local-music', 'audio-source',
    'now-playing-transport', 'now-playing', 'playback', 'smtc', 'cloud-lyrics', 'mini-player', 'desktop-lyrics', 'original-media', 'desktop', 'shortcuts', 'cache',
    'playlist-sync', 'player', 'persistence', 'listening', 'presentation', 'cloud', 'library', 'music', 'comments', 'api'
  ];
  const scripts = [
    'third_party/amll/ttml.js', ...modules.map(name => 'src/sdk/' + name + '.js'),
    'src/ui/local-files.js', 'src/ui/tray.js', 'src/ui/mini-player.js', 'src/ui/control-center.js', 'themes/AppleMusic/styles.js',
    'themes/AppleMusic/album-styles.js', 'themes/AppleMusic/stage-styles.js', 'themes/AppleMusic/report-styles.js', 'themes/AppleMusic/stage.js', 'themes/AppleMusic/report.js', 'themes/AppleMusic/theme.js', 'src/ui/frontend.js',
    'themes/Spotify/styles.js', 'themes/Spotify/styles-panels.js', 'themes/Spotify/styles-lyrics.js',
    'themes/Spotify/styles-report.js', 'themes/Spotify/shared.js', 'themes/Spotify/comments.js',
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

export function toCppArray(code) {
  const bytes = Buffer.from(code + '\0', 'utf8');
  const lines = [];
  for (let offset = 0; offset < bytes.length; offset += 16) {
    const chunk = [...bytes.subarray(offset, offset + 16)]
      .map(byte => '0x' + byte.toString(16).padStart(2, '0'))
      .join(', ');
    lines.push('    ' + chunk + ',');
  }
  return [
    '// Generated by tools/build-js.mjs. Do not edit by hand.',
    'static const unsigned char kNiceNcmRuntime[] = {',
    ...lines,
    '};',
    ''
  ].join('\n');
}

export function writeBuild({ root = projectRoot } = {}) {
  const { code, plugins } = buildRuntime({ root });
  const buildDirectory = join(root, 'build');
  mkdirSync(buildDirectory, { recursive: true });
  const runtimePath = join(buildDirectory, 'runtime.js');
  const includePath = join(buildDirectory, 'runtime.inc');
  writeFileSync(runtimePath, code, 'utf8');
  writeFileSync(includePath, toCppArray(code), 'ascii');
  return { code, plugins, runtimePath, includePath };
}

if (process.argv[1] &&
    resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const result = writeBuild();
    console.log(`[NiceNCM] JavaScript runtime: ${result.plugins.length} plugin(s), ` +
      `${Buffer.byteLength(result.code, 'utf8')} bytes`);
    console.log(`[NiceNCM] Wrote ${relative(projectRoot, result.runtimePath)} and ` +
      `${relative(projectRoot, result.includePath)}`);
  } catch (error) {
    console.error('[NiceNCM]', error.message || error);
    process.exitCode = 1;
  }
}
