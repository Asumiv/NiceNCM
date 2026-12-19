// Verifies a running NiceNCM NowPlaying service without touching NetEase.
// Usage: node tools/check-nowplaying.mjs [baseUrl]
const base = (process.argv[2] || 'http://127.0.0.1:9863').replace(/\/$/, '');
const status = await (await fetch(base + '/nicencm/status')).json();
console.log('status', JSON.stringify(status));
if (!status.ok) process.exitCode = 1;
if (!status.webApi) {
  console.log('web API is disabled; enable it in NiceNCM 界面设置 → NowPlaying 服务');
  process.exit(process.exitCode || 0);
}

const query = await (await fetch(base + '/api/query')).json();
if (!query.player || !query.track) throw new Error('/api/query 缺少 player/track');
console.log('query', JSON.stringify({ player: query.player, track: {
  id: query.track.id, title: query.track.title, author: query.track.author,
  duration: query.track.duration
} }));

const wsUrl = base.replace(/^http/, 'ws') + '/api/ws/lyric';
const events = await new Promise((resolve, reject) => {
  const socket = new WebSocket(wsUrl);
  const received = [];
  let failed = false;
  const timer = setTimeout(() => {
    socket.close();
    reject(new Error('等待 WebSocket 初始事件超时'));
  }, 3000);
  socket.onmessage = event => {
    received.push(JSON.parse(event.data));
    if (received.length >= 4) {
      clearTimeout(timer);
      socket.close();
      resolve(received);
    }
  };
  socket.onerror = () => { failed = true; };
  socket.onclose = () => {
    if (received.length < 4 && !failed) reject(new Error('WebSocket 提前关闭'));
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
