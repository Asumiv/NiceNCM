(function (ns) {
  "use strict";
  const send = ns._transport.request;
  function id(value) {
    if ((typeof value !== "string" && !Number.isSafeInteger(value)) || !/^[1-9]\d*$/.test(String(value)))
      throw new TypeError("无效的歌曲或评论 ID");
    return String(value);
  }
  const thread = song => "R_SO_4_" + id(song);
  function number(n, max) {
    if (!Number.isSafeInteger(n) || n < 1 || n > max) throw new RangeError("无效的分页参数");
    return n;
  }
  function comment(raw) {
    const user = raw.user || {};
    const avatar = String(user.avatarUrl || "").replace(/^http:/i,"https:");
    const target = raw.beReplied?.[0]?.user?.nickname;
    return {
      id:id(raw.commentIdStr || raw.commentId), userId:String(user.userId || raw.userId || ""), name:String(user.nickname || "网易云用户"),
      avatar:/^https:\/\/[a-z0-9.-]+\.music\.126\.net\//i.test(avatar) ? avatar : "",
      time:Number(raw.time) || 0, location:String(raw.ipLocation?.location || ""),
      content:String(raw.content || ""), target:target ? String(target) : "",
      likes:Math.max(0,Number(raw.likedCount)||0), liked:raw.liked===true || raw.liked===1,
      replies:Math.max(0,Number(raw.replyCount ?? raw.showFloorComment?.replyCount) || 0)
    };
  }
  function normalize(response, page, limit, cursor, type) {
    const data = response.data;
    if (!Array.isArray(data?.comments)) throw new Error("评论数据不完整");
    const items = [];
    for (const raw of data.comments) {
      if (!raw) continue;
      try { items.push(comment(raw)); } catch (_) {}
    }
    const rawTotal = data.totalCount ?? data.total;
    const total = rawTotal != null && rawTotal !== "" ? Number(rawTotal) : NaN;
    const next = type === "floor" ? data.time ?? items[items.length-1]?.time :
      type === "hot" ? "normalHot#" + page*limit : data.cursor ?? items[items.length-1]?.time;
    const more = data.hasMore ?? data.more ?? (Number.isFinite(total) ? page*limit < total : items.length === limit);
    return { items, total:Number.isFinite(total) ? total : null,
      next:more && items.length && next && String(next)!==String(cursor) ? {page:page+1,limit,cursor:String(next)} : null };
  }
  async function list(song, type, {page=1,limit=20,cursor}={}) {
    number(page,1000000); number(limit,100);
    const hot = type === "hot";
    const token = hot ? "normalHot#" + (page-1)*limit : String(cursor ?? "0");
    const response = await send("/api/v2/resource/comments", {
      threadId:thread(song),pageNo:page,pageSize:limit,showInner:true,sortType:hot?2:3,cursor:token
    });
    return normalize(response,page,limit,token,type);
  }
  async function getReplies(song,parent,{page=1,limit=10,cursor="-1"}={}) {
    number(page,1000000); number(limit,100);
    const response = await send("/api/resource/comment/floor/get", {
      threadId:thread(song),parentCommentId:id(parent),time:cursor,limit
    });
    return normalize(response,page,limit,cursor,"floor");
  }
  async function setLiked(song,commentId,liked) {
    if (typeof liked !== "boolean") throw new TypeError("点赞状态必须为布尔值");
    await send("/api/v1/comment/"+(liked?"like":"unlike"),{threadId:thread(song),commentId:id(commentId)});
    return liked;
  }
  async function write(action,song,commentId,content) {
    const data = {threadId:thread(song)};
    if (action!=="add") data.commentId=id(commentId);
    if (action!=="delete") {
      if (typeof content!=="string" || !content.trim()) throw new TypeError("评论不能为空");
      data.content=content.trim();
    }
    const result = await send("/api/resource/comments/"+action,data);
    if (action==="delete") return true;
    const posted=result.comment || result.data?.comment;
    // An accepted submission may be awaiting moderation and have no visible ID.
    if (!posted?.commentId && !posted?.commentIdStr) return null;
    try { return comment(posted); } catch (_) { return null; }
  }
  ns._comments = Object.freeze({
    send:(song,content)=>write("add",song,null,content),
    reply:(song,commentId,content)=>write("reply",song,commentId,content),
    remove:(song,commentId)=>write("delete",song,commentId),
    getHot:(song,options)=>list(song,"hot",options),
    getLatest:(song,options)=>list(song,"latest",options),getReplies,setLiked
  });
})(window.NiceNCM);
