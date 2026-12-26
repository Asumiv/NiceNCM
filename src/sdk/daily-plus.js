(function (root) {
  "use strict";
  const ns = root.NiceNCM;
  const validId = id => /^[1-9]\d*$/.test(String(id));
  const normalize = text => String(text || "").normalize("NFKC").trim().toLowerCase().replace(/\s+/g, " ");
  const artists = song => (song.ar || song.artists || []).filter(a => a?.name);
  const artistKey = a => validId(a.id) ? String(a.id) : "name:" + normalize(a.name);
  const isToday = page => page?.meta?.day === ns._listening.dayKey(new Date());

  // Reproducible sampling independent of the order in which sources finish.
  function draw(seed, id) {
    let h = 2166136261;
    for (const c of seed + ":" + id) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
    h = Math.imul(h ^ (h >>> 16), 0x7feb352d);
    h = Math.imul(h ^ (h >>> 15), 0x846ca68b);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }

  function profile(days, likedSongs) {
    const affinity = new Map(), recent = new Map();
    function credit(people, weight, liked) {
      for (const a of people) {
        const key = artistKey(a);
        const entry = affinity.get(key) || { artist: a, weight: 0, liked: false };
        entry.weight += weight / Math.sqrt(people.length);
        entry.liked ||= liked;
        affinity.set(key, entry);
      }
    }
    days.forEach((tracks, age) => {
      for (const track of tracks) {
        if (!recent.has(track.id)) recent.set(track.id, age);
        // Short listens count for cooldown only. Cap loops and halve influence every week.
        if (track.ms < 30000) continue;
        const people = track.artists.map((name, i) => ({ name, id: track.aids?.[i] }));
        credit(people, Math.min(3, Math.sqrt(track.ms / 120000)) * 2 ** (-age / 7), false);
      }
    });
    for (const song of likedSongs) if (song) credit(artists(song), 1.5, true);
    return { affinity, recent };
  }

  function select(groups, taste, likes, previous, seed) {
    const pool = new Map(), reasons = {}, items = [];
    const seen = new Set(previous.map(song => String(song.id)));
    for (const { songs, reason, weight } of groups) {
      songs.forEach((song, index) => {
        if (!validId(song?.id) || !normalize(song.name) || song.localPath || song.st < 0 || song.privilege?.st < 0) return;
        const id = String(song.id);
        const prior = weight + 0.8 / (1 + index / 10);
        const existing = pool.get(id);
        if (existing) {
          existing.score += 0.7;
          return;
        }
        const people = artists(song), keys = people.map(artistKey);
        const match = people.map(a => taste.affinity.get(artistKey(a)) || taste.affinity.get("name:" + normalize(a.name)))
          .filter(Boolean).sort((a,b) => b.weight - a.weight)[0];
        const age = taste.recent.get(id);
        const cooldown = age == null ? 0 : age < 3 ? 9 : age < 7 ? 5 : 2;
        const score = prior + (match ? Math.min(4, 2 * Math.log1p(match.weight)) : 0)
          + 2 * draw(seed, id) - cooldown - (likes.has(id) ? 5 : 0) - (seen.has(id) ? 14 : 0);
        const why = likes.has(id) ? "红心回听" : match ? (match.liked ? "红心歌手" : "近期听过的歌手") : reason;
        pool.set(id, { song, id, keys, score, why, album: song.al?.id || song.album?.id,
          explore: !match && age == null && !likes.has(id), title: keys[0] && keys[0] + ":" + normalize(song.name) });
      });
    }

    // Re-score the remaining pool after each pick. Every fourth slot favors discovery.
    const counts = new Map(), albums = new Set(), titles = new Set();
    let last = [];
    while (items.length < 30 && pool.size) {
      let best, bestScore = -Infinity;
      for (const track of pool.values()) {
        if (track.title && titles.has(track.title)) continue;
        const repeats = Math.max(0, ...track.keys.map(key => counts.get(key) || 0));
        const score = track.score + (items.length % 4 === 3 && track.explore ? 5 : 0)
          - (track.keys.some(key => last.includes(key)) ? 10 : 0)
          - (repeats >= 2 ? 8 : 1.5 * repeats) - (albums.has(track.album) ? 2 : 0);
        if (score > bestScore) { best = track; bestScore = score; }
      }
      if (!best) break;
      pool.delete(best.id);
      items.push(best.song);
      reasons[best.id] = best.why;
      if (best.title) titles.add(best.title);
      if (best.album) albums.add(best.album);
      last = best.keys;
      for (const key of last) counts.set(key, (counts.get(key) || 0) + 1);
    }
    return { items, reasons };
  }

  async function generate(sdk, owner, getLikes, previous, signal) {
    const now = new Date(), day = ns._listening.dayKey(now);
    const batch = previous?.meta?.day === day ? previous.meta.batch + 1 : 0;
    const seed = owner + ":" + day + ":" + batch;
    let days = [];
    try { days = ns._listening.create(root.localStorage, owner).recentDays(now, 28); } catch (_) {}
    const { recommendations, songs, artists: catalog } = sdk;
    // Use one deadline for the whole fan-out, including dependent artist requests.
    let timer, stop, stopped = false;
    const deadline = new Promise((_, reject) => {
      stop = () => {
        stopped = true;
        reject(Object.assign(new Error("推荐加载超时"), { code: "TIMEOUT" }));
      };
      timer = root.setTimeout(stop, 8000);
      signal.addEventListener("abort", stop, { once: true });
    });
    const bounded = task => Promise.race([task, deadline]);
    const pick = (list, key) => list[Math.floor(draw(seed, key) * list.length)];
    const tasteJob = (async () => {
      const likes = await bounded(getLikes()).catch(() => new Set());
      const sample = [...likes].filter(validId).slice(0, 60);
      const liked = sample.length && !stopped ? await bounded(songs.getMany(sample)).catch(() => []) : [];
      return { likes, taste: profile(days, liked) };
    })();
    const artistJob = tasteJob.then(({ taste }) => {
      const seeds = [...taste.affinity.values()].filter(a => validId(a.artist.id))
        .sort((a,b) => b.weight - a.weight).slice(0, 5);
      return pick(seeds, "artist")?.artist;
    });
    const groups = await Promise.allSettled([
      recommendations.getDailySongs().then(songs => ({ songs, reason: "每日精选", weight: 2 })),
      (async () => {
        const radar = await recommendations.getPrivateRadar().catch(() => null);
        if (radar?.tracks?.length) return { songs: radar.tracks.slice(0, 60), reason: "私人雷达", weight: 1.5 };
        if (stopped) return;
        const playlist = radar?.id ? radar : pick(await recommendations.getRecommendedPlaylists(), "playlist");
        if (stopped || !playlist?.id) return;
        const songs = await sdk.playlists.getTracks(playlist.id, { limit: 60 });
        return { songs, reason: radar?.id ? "私人雷达" : "推荐歌单", weight: 1.5 };
      })(),
      artistJob.then(async artist => {
        if (!artist || stopped) return;
        const page = await catalog.getSongs(artist.id, { limit: 24 });
        return { songs: page.items, reason: "熟悉的歌手", weight: 1 };
      }),
      artistJob.then(async artist => {
        if (!artist || stopped) return;
        const similar = (await catalog.getSimilar(artist.id)).filter(a => validId(a?.id)).slice(0, 8);
        const related = pick(similar, "similar");
        if (!related || stopped) return;
        const page = await catalog.getSongs(related.id, { limit: 18 });
        return { songs: page.items, reason: "与 " + artist.name + " 相似", weight: 2 };
      })
    ].map(bounded));
    root.clearTimeout(timer);
    signal.removeEventListener("abort", stop);
    const { taste, likes } = await tasteJob;
    const sources = groups.map(group => group.value).filter(group => Array.isArray(group?.songs));
    const { items, reasons } = select(sources, taste, likes, previous?.items || [], seed);
    if (!items.length) throw groups.find(group => group.status === "rejected")?.reason || new Error("暂时没有可推荐的歌曲，请稍后重试");
    return { items, meta: { day, batch, reasons } };
  }

  ns._dailyPlus = { generate, isToday };
})(window);
