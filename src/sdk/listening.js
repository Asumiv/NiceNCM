// Account-local listening time, independent of the server's play history.
(function (ns) {
  "use strict";
  const dayKey = d => [d.getFullYear(), String(d.getMonth()+1).padStart(2,"0"), String(d.getDate()).padStart(2,"0")].join("-");
  function bounds(kind,date) {
    const year=date.getFullYear(), month=date.getMonth(), day=date.getDate();
    if (kind === "week") {
      const monday = day - (date.getDay()+6)%7;
      return {start:new Date(year,month,monday),end:new Date(year,month,monday+7)};
    }
    if (kind === "year") return {start:new Date(year,0,1),end:new Date(year+1,0,1)};
    return {start:new Date(year,month,1),end:new Date(year,month+1,1)};
  }
  function create(storage, owner, clock = Date.now) {
    const prefix = "nicencm.listening.v1." + owner + ".";
    let active, countedHandle, since, lastWrite = clock(), failed = false;
    const cache = new Map(), dirty = new Set();
    function day(key) {
      if (cache.has(key)) return cache.get(key);
      if (cache.size >= 400) {
        for (const old of cache.keys()) {
          if (!dirty.has(old)) { cache.delete(old); break; }
        }
      }
      const entries = new Map();
      try {
        const data = JSON.parse(storage.getItem(prefix + key));
        if (Array.isArray(data)) for (const item of data) {
          if (typeof item?.id === "string" && typeof item.name === "string" &&
              Array.isArray(item.artists) && item.artists.every(a => typeof a === "string") &&
              Number.isFinite(item.ms) && item.ms > 0) {
            item.legacy = item.legacy || !Number.isSafeInteger(item.plays);
            if (item.legacy && !Number.isSafeInteger(item.plays)) item.plays = 0;
            if (!item.hours || typeof item.hours !== "object") item.hours = {};
            if (typeof item.pic !== "string" || !/^https?:\/\//i.test(item.pic)) delete item.pic;
            if (!Array.isArray(item.aids) || !item.aids.every(x => typeof x === "string" && (x === "" || /^[1-9]\d*$/.test(x)))) delete item.aids;
            entries.set(item.id,item);
          }
        }
      } catch (_) { failed = true; }
      cache.set(key, entries);
      return entries;
    }
    function flush() {
      lastWrite = clock();
      for (const key of dirty) {
        try {
          storage.setItem(prefix + key, JSON.stringify(Array.from(day(key).values())));
          dirty.delete(key);
        } catch (_) { failed = true; }
      }
    }
    function advance(now) {
      let cursor = since;
      since = now;
      // Don't count gaps after suspend or a system clock adjustment.
      if (!active || now <= cursor || now - cursor > 60000) return;
      while (cursor < now) {
        const date = new Date(cursor), key = dayKey(date);
        const hour = date.getHours();
        const end = Math.min(now,cursor + 3600000 - (date.getMinutes()*60000 + date.getSeconds()*1000 + date.getMilliseconds()));
        const entries = day(key);
        let item = entries.get(active.id);
        if (!item) {
          item = { id: active.id, name: active.name, artists: active.artists, ms: 0, first: cursor, plays: 0, hours: {} };
          if (active.pic) item.pic = active.pic;
          if (active.aids?.length) item.aids = active.aids;
          entries.set(item.id, item);
        } else {
          if (active.pic && !item.pic) item.pic = active.pic;
          if (active.aids?.length && !item.aids?.length) item.aids = active.aids;
        }
        // Count a native playback handle only once, even after pause, buffering or midnight.
        if (countedHandle !== active.handle) {
          item.plays++;
          countedHandle = active.handle;
        }
        item.hours[hour] = (Number(item.hours[hour]) || 0) + (end - cursor);
        item.ms += end - cursor;
        dirty.add(key);
        cursor = end;
      }
    }
    function update(state) {
      const now = clock(), song = state?.song, p = state?.playback;
      advance(now);
      const playing = song && !state.loading && p?.status === "playing" && !p.buffering &&
        p.playId && String(p.songId) === String(song.id);
      if (!playing || active?.handle !== p.playId) {
        if (active) flush();
        active = null;
        if (playing) {
          const name = String(song.name || "未知歌曲").slice(0,160);
          const isLocal = !!(song.localPath || String(song.id).startsWith("local:"));
          const rawArtists = song.ar || song.artists || [];
          const artists = [], aids = [];
          const seenArtists = new Set();
          for (const a of rawArtists) {
            const label = String(a?.name || "").trim().slice(0, 100);
            if (!label || seenArtists.has(label)) continue;
            seenArtists.add(label);
            artists.push(label);
            const aid = !isLocal && a?.id && /^[1-9]\d*$/.test(String(a.id)) ? String(a.id) : "";
            aids.push(aid);
          }
          const id = isLocal ?
            "local:" + JSON.stringify([name, artists, song.dt]) : String(song.id);
          const rawPic = !isLocal ? (song.al?.picUrl || song.album?.picUrl || song.picUrl || "") : "";
          const pic = typeof rawPic === "string" && /^https?:\/\//i.test(rawPic) ? rawPic.slice(0, 320) : "";
          active = { handle:p.playId, id, name, artists, pic, aids: aids.some(Boolean) ? aids : null };
        }
      }
      if (now - lastWrite >= 15000) flush();
    }
    function recentDays(date, count) {
      const days = [], cursor = new Date(date);
      for (let i = 0; i < count; i++) {
        days.push([...day(dayKey(cursor)).values()]);
        cursor.setDate(cursor.getDate() - 1);
      }
      return days;
    }
    function period(kind, date, selected = 0) {
      advance(clock());
      const { start, end } = bounds(kind,date);
      const days = [], dates = [], months = Array(12).fill(0), hours = Array(24).fill(0);
      const tracks = new Map(), artists = new Map();
      let ms = 0, untimed = 0;
      for (let d = new Date(start); d < end; d.setDate(d.getDate()+1)) {
        const key = dayKey(d);
        dates.push(key);
        let total = 0;
        for (const track of day(key).values()) {
          total += track.ms;
          if (selected && dates.length !== selected) continue;
          ms += track.ms;
          const entry = tracks.get(track.id) || { id:track.id, name:track.name, artists:track.artists, ms:0, plays:0, legacy:false, pic:"" };
          entry.ms += track.ms;
          entry.plays += track.plays || 0;
          entry.legacy ||= !!track.legacy;
          if (track.pic && !entry.pic) entry.pic = track.pic;
          tracks.set(track.id, entry);
          for (let idx = 0; idx < track.artists.length; idx++) {
            const name = track.artists[idx];
            const existing = artists.get(name) || { name, id: "", ms: 0, plays: 0, pic: "" };
            existing.ms += track.ms;
            existing.plays += track.plays || 0;
            if (track.pic && !existing.pic) existing.pic = track.pic;
            if (track.aids?.[idx] && !existing.id) existing.id = track.aids[idx];
            artists.set(name, existing);
          }
          let timed = 0;
          for (const [hour,n] of Object.entries(track.hours || {})) {
            if (!Number.isInteger(+hour) || +hour < 0 || +hour > 23 || !Number.isFinite(n) || n <= 0) continue;
            hours[+hour] += n;
            timed += n;
          }
          untimed += Math.max(0,track.ms-timed);
        }
        days.push(total);
        months[d.getMonth()] += total;
      }
      const byTime = (a,b) => b.ms - a.ms || a.name.localeCompare(b.name);
      return { days, dates, months, hours, untimed, ms, tracks:[...tracks.values()].sort(byTime),
        artists:[...artists.values()].sort(byTime), failed };
    }
    function month(year,index,selected = 0) { return period("month",new Date(year,index,1),selected); }
    function history() {
      advance(clock());
      const keys = new Set(dirty);
      try {
        for (let i=0; i<storage.length; i++) {
          const key = storage.key(i);
          if (key?.startsWith(prefix)) keys.add(key.slice(prefix.length));
        }
      } catch (_) { failed = true; }
      const now = new Date(clock());
      const prior = new Date(now.getFullYear()-1,now.getMonth(),now.getDate());
      const anniversary = prior.getMonth() === now.getMonth() ? dayKey(prior) : null;
      const tracks = new Map(), memories = [];
      let previous, streak=0, longest=0, ms=0;
      for (const key of [...keys].sort()) {
        const entries = day(key);
        if (!entries.size) continue;
        const date = new Date(key+"T12:00:00");
        if (!Number.isFinite(+date)) continue;
        streak = key === previous ? streak+1 : 1;
        longest = Math.max(longest,streak);
        date.setDate(date.getDate()+1);
        previous = dayKey(date);
        for (const item of entries.values()) {
          ms += item.ms;
          const track = tracks.get(item.id) || { name:item.name, artists:item.artists, id:item.id, firstDay:key,
            first:item.legacy ? null : item.first, ms:0, plays:0, legacy:false, pic:"" };
          track.ms += item.ms;
          track.plays += item.plays || 0;
          track.legacy ||= !!item.legacy;
          if (item.pic && !track.pic) track.pic = item.pic;
          tracks.set(item.id,track);
          if (key === anniversary) memories.push(item);
        }
      }
      const songs = [...tracks.values()];
      const first = songs.filter(song => song.firstDay === songs[0]?.firstDay)
        .sort((a,b) => (a.first ?? Infinity) - (b.first ?? Infinity))[0];
      return { tracks, longest, ms, first, anniversary, memories:memories.sort((a,b)=>b.ms-a.ms), failed };
    }
    function clear() {
      const keys = [];
      for (let i = 0; i < storage.length; i++) {
        const key = storage.key(i);
        if (key?.startsWith(prefix)) keys.push(key);
      }
      for (const key of keys) storage.removeItem(key);
      dirty.clear(); cache.clear(); countedHandle = null; failed = false; since = clock();
    }
    return { update, month, period, recentDays, history, clear, flush };
  }
  ns._listening = { create, dayKey, bounds };
})(window.NiceNCM);
