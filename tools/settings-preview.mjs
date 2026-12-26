import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
const path = name => fileURLToPath(new URL('../'+name,import.meta.url));
const read = name => readFileSync(path(name),'utf8');
const template = new URL('../test/browser/spotify.html', import.meta.url);
let html = readFileSync(template, 'utf8');
const boundary = html.indexOf('// End of shared fixtures for tools/settings-preview.mjs');
if (boundary < 0) throw new Error('Missing Spotify preview boundary');
html = html.slice(0, boundary);
html = html.replace('Spotify 歌手与专辑交互测试','NiceNCM · 界面设置预览')
  .replace('<div id="nicencm-spotify">','<style>html{background:#101010;color-scheme:dark}</style><div id="nicencm-spotify">')
  .replace(/<script src="(\.\.\/[^"]+)"><\/script>/g, (_, file) =>
    '<script>' + readFileSync(new URL(file, template), 'utf8') + '</script>');
html += `
  const memory = new Map();
  const store = { getItem:key=>memory.get(key) ?? null, setItem:(key,v)=>memory.set(key,v) };
  const framework = NiceNCM;
  const spotifySettings = ${read('themes/Spotify/settings.json')};
  ${read('src/sdk/theme-settings.js').replace('})(window);','})({ NiceNCM, localStorage:store, addEventListener:noop, removeEventListener:noop });')}
  let panelSettings;
  const preferences = { webApi:false, fileOutput:false };
  sdk.settings = { getNowPlaying:()=>preferences, setNowPlaying:patch=>Object.assign(preferences,patch) };
  sdk.nowPlaying = {getState:()=>({})};
  sdk.themeSettings = {create:(id,fields) => panelSettings = NiceNCM._themeSettings.create(id,fields)};
  framework._entry={active:true};
  ${read('src/ui/frontend.js')}
  current.song.name="晚风里的信";
  artist.name="白昼航线";
  current.song.ar=[artist];
  theme.mount({root,sdk,music,theme:{settings:panelSettings}});
  if($("#settings")) throw Error("顶栏不应再包含独立设置按钮");
  NiceNCM.ui.openSettings();
  const panel=document.body.lastElementChild.shadowRoot;
  const q=s=>panel.querySelector(s);
  const check=(condition,message)=>{if(!condition)throw Error(message)};
  const dialog=q("dialog");
  check(dialog.open && dialog.scrollHeight<=dialog.clientHeight,"弹窗溢出");
  const pages=["visual","library","lyrics","service"];
  for(const key of pages) {
    q("#tab-"+key).click();
    const page=q("#"+key);
    check(!page.hidden && panel.querySelectorAll("section:not([hidden])").length===1,key);
    check(page.scrollWidth<=page.clientWidth,key+" 横向溢出");
    if(innerHeight>=580) check(page.scrollHeight<=page.clientHeight,key+" 纵向溢出 "+page.scrollHeight+"/"+page.clientHeight);
  }
  q("#np-web").click();
  check(preferences.webApi,"服务开关");
  q("#np-web").click();
  q("#tab-library").click();
  const box=q("[data-field=showQuick] input");
  box.click();
  check($(".quick-grid").hidden,"主页开关");
  box.click();
  q("#tab-visual").click();
  q('[title="天空蓝"]').click();
  const slider=q("[data-field=radius] input");
  slider.value=16;slider.dispatchEvent(new Event("input"));
  q("#done").click();
  check(!dialog.open,"关闭");
  NiceNCM.ui.openSettings();
  check(panelSettings.get().accent==="blue" && panelSettings.get().radius===16 && dialog.open,"设置保存");
  panelSettings.set("accent","green");panelSettings.set("radius",8);
  panelSettings.set("lyricsDisplay","both");
  check(q("[data-field=lyricsDisplay] select").value==="both","同步辅助歌词");
  q("#tab-"+(pages.includes(location.hash.slice(1))?location.hash.slice(1):"visual")).click();
  q("#done").blur();
  result.textContent="PASS";
</script></html>`;
mkdirSync(path('build'),{recursive:true});
writeFileSync(path('build/NiceNCM-Settings.html'),html);

