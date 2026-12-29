(function (ns) {
  "use strict";
  function numeric(value) {
    const n=Number(value);
    return value!=null && value!=="" && Number.isFinite(n) && n>=0 ? n : null;
  }
  function onlineId(value) {
    return (typeof value==="string" || Number.isSafeInteger(value)) && /^[1-9]\d*$/.test(String(value)) ? String(value) : "";
  }
  function song(item) {
    const detail=item?.simpleSong || {};
    const id=onlineId(item?.songId) || onlineId(detail.id);
    if (!id) return null;
    const al=detail.al || detail.album || {};
    const people=detail.ar || detail.artists || [];
    const ar=Array.isArray(people) ? people.filter(a=>a?.name).map(a=>({id:onlineId(a.id),name:String(a.name)})) : [];
    if (!ar.length && item.artist) ar.push({name:String(item.artist)});
    const fileName=String(item.fileName || "");
    const ext=/\.([a-z0-9]{2,6})$/i.exec(fileName);
    const rate=numeric(item.bitrate ?? item.bitRate ?? detail.bMusic?.bitrate);
    const added=numeric(item.addTime);
    return {
      id, name:String(item.songName || detail.name || fileName.replace(/\.[^.]+$/,"") || "未命名歌曲"),
      dt:numeric(detail.dt || detail.duration || item.duration) || 0, ar,
      al:{id:onlineId(al.id),name:String(al.name || item.album || ""),picUrl:String(al.picUrl || item.cover || "")},
      cloud:{ fileName, format:ext ? ext[1].toUpperCase() : "", size:numeric(item.fileSize),
        bitrate:rate && rate>10000 ? Math.round(rate/1000) : rate,
        added:added && added<1e11 ? added*1000 : added }
    };
  }
  async function list({offset=0,limit=100}={}) {
    if (!Number.isSafeInteger(offset) || offset<0 || !Number.isInteger(limit) || limit<1 || limit>100)
      throw new RangeError("无效的网盘分页参数");
    const result=await ns._transport.request("/api/v1/cloud/get",{offset,limit});
    if (!Array.isArray(result.data)) throw new Error("网盘数据不完整");
    const total=numeric(result.count), nextOffset=offset+result.data.length;
    const more=typeof result.hasMore==="boolean" ? result.hasMore :
      total!==null ? nextOffset<total : result.data.length===limit;
    if (!result.data.length && more) throw new Error("网盘分页没有返回新的歌曲");
    return {items:result.data.map(song).filter(Boolean), total, nextOffset, more,
      meta:{used:numeric(result.size),capacity:numeric(result.maxSize)}};
  }
  const collator=new Intl.Collator("zh-CN",{numeric:true,sensitivity:"base"});
  function select(items,query="",order="default") {
    const words=query.toLocaleLowerCase().trim().split(/\s+/).filter(Boolean);
    let rows=items;
    if (words.length) rows=items.filter(s=>{
      const text=[s.name,...s.ar.map(a=>a.name),s.al.name,s.cloud.fileName].join(" ").toLocaleLowerCase();
      return words.every(word=>text.includes(word));
    });
    if (order==="default") return rows;
    return rows.slice().sort((a,b)=>{
      if (order==="name") return collator.compare(a.name,b.name);
      const field=order==="oldest" ? "added" : order;
      const left=a.cloud[field], right=b.cloud[field];
      if (left==null || right==null) return Number(left==null)-Number(right==null);
      return order==="oldest" ? left-right : right-left;
    });
  }
  async function remove(songIds) {
    const list = Array.isArray(songIds) ? songIds : [songIds];
    const normalized = Array.from(new Set(list.map(v => onlineId(typeof v === "object" && v !== null ? v.id : v)).filter(Boolean)));
    if (!normalized.length || normalized.length > 100) {
      throw new RangeError("删除网盘歌曲需要 1 到 100 个有效的歌曲 ID");
    }
    await ns._transport.request("/api/cloud/del", { songIds: "[" + normalized.join(",") + "]" });
    return { removedIds: normalized };
  }
  ns._cloud=Object.freeze({list,select,remove});
})(window.NiceNCM);
