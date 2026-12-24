// Verifies a running NiceNCM NowPlaying service without touching NetEase.
// Usage: node tools/check-nowplaying.mjs [baseUrl]
const base = (process.argv[2] || 'http://127.0.0.1:9863').replace(/\/$/, '');
const statusResponse = await fetch(base + '/nicencm/status');
if (!statusResponse.ok) throw new Error('/nicencm/status 返回 HTTP ' + statusResponse.status);
const status = await statusResponse.json();
console.log('status', JSON.stringify(status));
if (!status.ok) process.exitCode = 1;
if (!status.webApi) {
  console.log('web API is disabled; enable it in NiceNCM 控制中心 → 主题界面 → 主题设置 → NowPlaying');
  process.exit(process.exitCode || 0);
}

const queryResponse = await fetch(base + '/api/query');
if (!queryResponse.ok) throw new Error('/api/query 返回 HTTP ' + queryResponse.status);
const query = await queryResponse.json();
if (!query.player || !query.track) throw new Error('/api/query 缺少 player/track');
console.log('query', JSON.stringify({ player: query.player, track: {
  id: query.track.id, title: query.track.title, author: query.track.author,
  duration: query.track.duration
} }));

const wsUrl = base.replace(/^http/, 'ws') + '/api/ws/lyric';
const events = await new Promise((resolve, reject) => {
  const socket = new WebSocket(wsUrl);
  const received = [];
  let settled = false;
  let hadError = false;
  const finish = (err, value) => {
    if (settled) return;
    settled = true;
    clearTimeout(timer);
    if (err) reject(err); else resolve(value);
  };
  const timer = setTimeout(() => {
    socket.close();
    finish(new Error('等待 WebSocket 初始事件超时'));
  }, 3000);
  socket.onmessage = event => {
    received.push(JSON.parse(event.data));
    if (received.length >= 4) {
      socket.close();
      finish(null, received);
    }
  };
  socket.onerror = () => { hadError = true; };
  socket.onclose = () => {
    if (received.length < 4) finish(new Error(hadError ? 'WebSocket 连接失败' : 'WebSocket 提前关闭'));
  };
});
const names = events.map(item => item.event);
for (const name of ['Track', 'Lyric', 'PlayerPauseState', 'PlayerProgress'])
  if (!names.includes(name)) throw new Error('WebSocket 缺少事件 ' + name);
const track = events.find(item => item.event === 'Track').data;
if (typeof track.duration !== 'number') throw new Error('Track.duration 应为毫秒数字');
console.log('websocket', JSON.stringify(events.map(item => ({
  event: item.event,
  ...(item.event === 'Lyric' ? { hasLyric: item.data.hasLyric } : item.data)
}))));
