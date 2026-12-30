(function (ns) {
  "use strict";
  ns._mountComments = function ({shadow, api, current, verified, account, toggleQueue, cover, artists, escape, icon, onVisibility, onResize}) {
    const $ = selector => shadow.querySelector(selector);
    const panel = $("#comments-panel");
    const triggers = [$("#comments-toggle"),$("#lyrics-comments")].filter(Boolean);
    const bubble = icon("comments");
    panel.innerHTML = `
      <div class="comment-resize" title="拖动调整宽度"></div>
      <div class="comment-top"><h2>评论 <small id="comment-total"></small></h2>
        <button id="comment-pin" class="icon-button" aria-pressed="false"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="m15 3 6 6-3 1-4 5-1 5-9-9 5-1 5-4zM9 15l-6 6"/></svg></button>
        <button id="comment-close" class="icon-button" aria-label="关闭评论" title="关闭评论">${icon("close")}</button>
      </div>
      <div id="comment-song"></div>
      <div class="comment-tabs"><button data-sort="hot">热门评论</button><button data-sort="latest">最新评论</button>
        <button id="comment-refresh" class="icon-button" title="刷新评论" aria-label="刷新评论">${icon("refresh")}</button></div>
      <p id="comment-alert" role="status" hidden></p>
      <div id="comment-scroll" tabindex="0" aria-label="评论列表"></div>
      <div id="comment-composer" hidden>
        <div id="comment-reply" hidden><span id="comment-target"></span><button id="comment-cancel">取消回复</button></div>
        <textarea id="comment-input" rows="2" aria-label="评论内容"></textarea>
        <div id="comment-submit"><span id="comment-count"></span><button id="comment-send" disabled>发表评论</button></div>
      </div>
      <dialog id="comment-confirm" aria-labelledby="delete-title">
        <h2 id="delete-title">确定删除这条评论？</h2><p id="delete-preview"></p>
        <div class="comment-actions"><button id="cancel-delete" autofocus>取消</button><button id="confirm-delete">确认删除</button></div>
      </dialog>`;
    const scroll = $("#comment-scroll"), pin = $("#comment-pin"), alert = $("#comment-alert");
    let song, fixed = false, sort = "hot", pages = {}, view, origin, disposed = false;
    const pending = new Map(), overrides = new Map();
    const key = id => String(song.id)+":"+id;
    const count = value => value.toLocaleString("zh-CN");
    const input=$("#comment-input"), submit=$("#comment-send"), composer=$("#comment-composer");
    const confirmBox=$("#comment-confirm"), replyBar=$("#comment-reply");
    const sessions=new Map(), jobs=new Map();
    let pinnedSong=null, target=null, deletion=null;
    function remember() {
      if (!view || !song) return;
      view.top=scroll.scrollTop;
      const id=String(song.id);
      sessions.delete(id);
      sessions.set(id,{sort,pages});
      if (sessions.size>8) {
        const oldest=sessions.keys().next().value;
        sessions.delete(oldest);
        for (const token of overrides.keys())
          if (token.startsWith(oldest+":") && !pending.has(token)) overrides.delete(token);
      }
    }
    function updateComposer() {
      const busy=song && jobs.has(String(song.id));
      const logged=!!account();
      input.disabled=!logged || !!busy;
      input.placeholder=logged ? (target?"写下你的回复…":"写下你的评论…") : "登录网易云音乐后即可评论";
      replyBar.hidden=!target;
      $("#comment-target").textContent=target ? "回复 "+target.name+" · "+target.content : "";
      $("#comment-cancel").disabled=!!busy;
      submit.disabled=input.disabled || !input.value.trim();
      submit.textContent=busy?"处理中…":target?"发送回复":"发表评论";
      $("#comment-count").textContent=input.value.length ? Array.from(input.value).length+" 字" : "Enter 换行";
    }
    function clearEditor() {
      input.value=""; target=null; deletion=null;
      if (confirmBox.open) confirmBox.close();
      updateComposer();
    }
    function findEntry(id) {
      if (view.items.has(id)) return {item:view.items.get(id),parent:id};
      for (const [parent,page] of view.children) if (page.items.has(id)) return {item:page.items.get(id),parent};
    }
    function startReply(id) {
      if (!account()) return feedback("请先在网易云音乐登录。");
      const found=findEntry(id);
      if (!found || jobs.has(String(song.id))) return;
      target={...found.item,parent:found.parent};
      feedback(""); updateComposer(); input.focus();
    }
    function askDelete(id) {
      const found=findEntry(id);
      if (!found || !account() || found.item.userId!==account() || jobs.has(String(song.id))) return;
      deletion={...found.item,parent:found.parent,songId:String(song.id)};
      $("#delete-preview").textContent=found.item.content;
      confirmBox.showModal();
    }
    function removeFromPages(entry) {
      for (const page of Object.values(pages)) {
        const root=page.items.get(entry.parent);
        if (page.items.delete(entry.id)) page.children.delete(entry.id);
        if (entry.parent!==entry.id && root) {
          const floor=page.children.get(entry.parent);
          floor?.items.delete(entry.id);
          root.replies=Math.max(0,root.replies-1);
          if (!root.replies) page.children.delete(entry.parent);
        }
        if (page.total!=null) page.total=Math.max(0,page.total-1);
      }
      if (target && (target.id===entry.id || target.parent===entry.id)) target=null;
      paint();
    }
    async function publish(remove=null) {
      if (!view || !song || disposed || !account()) return;
      const songId=String(song.id), user=account(), text=input.value.trim(), to=target;
      if (jobs.has(songId) || (!remove && !text)) return;
      if (remove && (remove.songId!==songId || remove.userId!==user || findEntry(remove.id)?.item.userId!==user)) return;
      const job={};
      jobs.set(songId,job);
      feedback(""); updateComposer();
      try {
        const posted=await (remove ? api.remove(songId,remove.id) :
          to ? api.reply(songId,to.id,text) : api.send(songId,text));
        if (disposed || jobs.get(songId)!==job || user!==account()) return;
        sessions.delete(songId);
        if (String(song?.id)!==songId || panel.hidden) return;
        if (remove) {
          removeFromPages(remove);
          feedback("评论已删除。");
          return;
        }
        input.value=""; target=null;
        if (posted && !posted.userId) posted.userId=user;
        if (!to) {
          // Fetch newest first, including when moderation delayed the response.
          delete pages.latest;
          select("latest");
          if (posted) view.items.set(posted.id,posted);
          scroll.scrollTop=0;
        } else {
          if (!view.items.has(to.parent)) {
            const source=Object.keys(pages).find(mode=>pages[mode].items.has(to.parent));
            if (source) select(source);
          }
          for (const page of Object.values(pages)) {
            const root=page.items.get(to.parent);
            if (!root) continue;
            root.replies++;
            const floor=page.children.get(to.parent) || newPage();
            if (posted) floor.items=new Map([[posted.id,posted],...floor.items]);
            else floor.loaded=false;
            page.children.set(to.parent,floor);
            if (view===page) {
              floor.open=true;
              if (!floor.loaded && !floor.busy) load(floor,to.parent);
            }
          }
        }
        paint();
        feedback(posted ? (to?"回复已发送。":"评论已发表。") : "已提交，显示时间以网易云音乐审核结果为准。");
      } catch (error) {
        if (jobs.get(songId)===job && String(song?.id)===songId)
          feedback((remove?"删除":"发送")+"未确认。"+(error.code==="NETWORK_ERROR" || error.code==="TIMEOUT" ?
            "请先刷新确认结果，避免重复操作。" : message(error)));
      } finally {
        if (jobs.get(songId)===job) {
          jobs.delete(songId);
          updateComposer();
        }
      }
    }
    input.oninput=updateComposer;
    input.onkeydown=event=>{
      if (event.key==="Escape" && !event.isComposing) {
        event.preventDefault();
        if (target) { target=null; updateComposer(); }
        else input.blur();
      }
    };
    $("#comment-cancel").onclick=()=>{target=null; updateComposer(); input.focus();};
    submit.onclick=()=>publish();
    $("#cancel-delete").onclick=()=>{ deletion=null; confirmBox.close(); };
    $("#confirm-delete").onclick=()=>{
      const entry=deletion;
      deletion=null; confirmBox.close();
      if (entry) publish(entry);
    };
    function feedback(message) {
      alert.hidden = !message;
      alert.textContent = message;
    }
    function message(error) {
      return [301,401,"LOGIN_REQUIRED"].includes(error?.code) ? "请先在网易云音乐登录。" :
        Number(error?.code)===403 ? "当前账号没有操作权限。" : "请求失败，请稍后重试。";
    }
    function newPage() {
      return { items:new Map(), children:new Map(), next:null, total:null, loaded:false, busy:false, error:"", top:0 };
    }
    function userTime(item) {
      const date = new Date(item.time);
      if (!item.time || !Number.isFinite(+date)) return "";
      const pad = n => String(n).padStart(2,"0");
      return date.getFullYear()+"-"+pad(date.getMonth()+1)+"-"+pad(date.getDate())+" "+pad(date.getHours())+":"+pad(date.getMinutes());
    }
    function row(item, child) {
      const reply = !child && view.children.get(item.id);
      const like = overrides.get(key(item.id)) || item;
      const avatar = item.avatar ? '<img loading="lazy" alt="" referrerpolicy="no-referrer" src="'+escape(item.avatar)+'">' : "";
      const meta = [userTime(item),item.location].filter(Boolean).join(" · ");
      return `<article class="comment-entry" data-cid="${item.id}">
        <div class="comment-avatar">${escape(Array.from(item.name)[0])}${avatar}</div>
        <div class="comment-body">
          <strong>${escape(item.name)}</strong><small>${escape(meta)}</small>
          <p>${child && item.target ? '<b>回复 '+escape(item.target)+'：</b>' : ""}${escape(item.content)}</p>
          <div class="comment-tools">
            <button data-vote="${item.id}" aria-label="${like.liked?"取消点赞":"点赞"}" aria-pressed="${like.liked}"
              ${pending.has(key(item.id))?"disabled":""}>${icon("heart")}${count(like.likes)}</button>
            ${!child && item.replies ? '<button data-replies="'+item.id+'" aria-expanded="'+!!reply?.open+'">'+bubble+
              (reply?.open?"收起回复":count(item.replies)+" 条回复")+'</button>' : ""}
            <button data-reply="${item.id}">回复</button>
            ${account() && item.userId===account() ? '<button data-delete="'+item.id+'">删除</button>' : ""}
          </div>
          ${reply?.open ? '<div class="comment-children">'+renderList(reply,item.id)+'</div>' : ""}
        </div></article>`;
    }
    function renderList(page,parent) {
      let html = Array.from(page.items.values(),item=>row(item,!!parent)).join("");
      const action = page.error ? "重试" : page.busy ? "正在加载…" : page.next ? (parent?"更多回复":"加载更多评论") : "";
      if (page.error) html += '<p class="comment-message">'+page.error+'</p>';
      else if (!action && !page.items.size) html += '<p class="comment-message">'+(parent?"暂无回复":"这首歌还没有评论")+'</p>';
      if (action) html += '<button class="comment-more" data-load="'+(parent||"")+'" '+(page.busy?"disabled":"")+'>'+action+'</button>';
      return html;
    }
    function paint() {
      if (!view || disposed || panel.hidden) return;
      const top = scroll.scrollTop;
      const focus = scroll.contains(shadow.activeElement) ? shadow.activeElement.dataset : null;
      $("#comment-total").textContent = view.total==null ? "" : count(view.total);
      $("#comment-refresh").disabled = view.busy;
      panel.querySelectorAll("[data-sort]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.sort===sort)));
      scroll.innerHTML = renderList(view);
      scroll.scrollTop = top;
      if (focus) {
        for (const name of ["vote","replies","load","reply","delete"]) {
          if (focus[name]!==undefined)
            scroll.querySelector('[data-'+name+'="'+focus[name]+'"]')?.focus({preventScroll:true});
        }
      }
    }
    async function load(page,parent) {
      if (!page || page.busy || (page.loaded && !page.next)) return;
      const owner = view, mode = sort;
      page.busy=true; page.error=""; paint();
      try {
        const data = parent ? await api.getReplies(song.id,parent,page.next||undefined) :
          await api[mode==="hot"?"getHot":"getLatest"](song.id,page.next||undefined);
        if (disposed) return;
        const before = page.items.size;
        for (const item of data.items) if (!page.items.has(item.id)) page.items.set(item.id,item);
        page.total = data.total ?? page.total;
        page.next = before===page.items.size ? null : data.next;
        page.loaded = true;
      } catch (error) { page.error = message(error); }
      finally { page.busy=false; if (view===owner) paint(); }
    }
    function select(mode) {
      if (view) view.top=scroll.scrollTop;
      sort=mode;
      view=pages[mode] || (pages[mode]=newPage());
      feedback("");
      if (!view.loaded && !view.busy) load(view);
      else paint();
      scroll.scrollTop=view.top;
    }
    function forgetVotes() {
      for (const token of overrides.keys())
        if (token.startsWith(String(song.id)+":") && !pending.has(token)) overrides.delete(token);
    }
    function show(next,lock) {
      fixed=lock;
      pinnedSong=lock?next:null;
      pin.disabled=!next && !lock;
      pin.setAttribute("aria-pressed",String(fixed));
      pin.title=fixed?"取消固定，跟随当前播放":"固定这首歌的评论";
      pin.setAttribute("aria-label",pin.title);
      if (song && String(song.id)===String(next?.id) && view) return;
      remember();
      const saved=sessions.get(String(next?.id));
      song=next; pages=saved?.pages || {}; view=null; feedback("");
      clearEditor();
      $("#comment-song").innerHTML = song ? cover(song)+'<div><strong>'+escape(song.name)+'</strong><small>'+escape(artists(song))+'</small></div>' : "";
      const available = song && !song.localPath && /^[1-9]\d*$/.test(String(song.id));
      composer.hidden=$(".comment-tabs").hidden = !available;
      if (!available) {
        $("#comment-total").textContent="";
        scroll.innerHTML='<p class="comment-message">'+(song?"本地歌曲暂无在线评论":"播放一首在线歌曲即可查看评论")+'</p>';
        return;
      }
      select(saved?.sort || sort);
    }
    function open(next,lock,button) {
      if (!$("#queue-panel").hidden) toggleQueue(false);
      origin=button || triggers[0];
      panel.hidden=false;
      onVisibility?.(true);
      triggers.forEach(el=>el.setAttribute("aria-expanded","true"));
      show(next,lock);
      $("#comment-close").focus({preventScroll:true});
    }
    function close(restore=false) {
      remember();
      panel.hidden=true;
      onVisibility?.(false);
      triggers.forEach(el=>el.setAttribute("aria-expanded","false"));
      song=null; pages={}; view=null;
      scroll.textContent=""; $("#comment-song").textContent="";
      clearEditor();
      if (restore) (origin?.getClientRects().length ? origin : triggers[0])?.focus({preventScroll:true});
    }
    async function vote(id) {
      if (!verified()) return feedback("请先在网易云音乐登录后再点赞。");
      const token=key(id);
      if (pending.has(token)) return;
      const item=view.items.get(id) || Array.from(view.children.values()).map(p=>p.items.get(id)).find(Boolean);
      if (!item) return;
      const before=overrides.get(token)||item;
      const change={liked:!before.liked,likes:Math.max(0,before.likes+(before.liked?-1:1))};
      const repaintVote = () => {
        if (!song || key(id)!==token || disposed) return;
        const current = overrides.get(token) || item;
        scroll.querySelectorAll('[data-vote="'+id+'"]').forEach(button=>{
          button.disabled=pending.has(token);
          button.setAttribute("aria-pressed",String(current.liked));
          button.setAttribute("aria-label",current.liked?"取消点赞":"点赞");
          button.lastChild.textContent=count(current.likes);
        });
      };
      pending.set(token,change); overrides.set(token,change); feedback(""); repaintVote();
      try {
        await api.setLiked(song.id,id,change.liked);
      } catch (error) {
        if (pending.get(token)!==change) return;
        overrides.set(token,before);
        if (song && key(id)===token) feedback("未能更新点赞。"+message(error));
      } finally {
        if (pending.get(token)===change) {
          pending.delete(token);
          if (song && key(id)===token) repaintVote();
          else overrides.delete(token);
        }
      }
    }
    triggers.forEach(button=>button.onclick=()=>panel.hidden?open(pinnedSong||current(),!!pinnedSong,button):close(true));
    $("#comment-close").onclick=()=>close(true);
    pin.onclick=()=>show(fixed?current():song,!fixed);
    $("#comment-refresh").onclick=()=>{
      forgetVotes(); sessions.delete(String(song.id)); pages={}; view=null; select(sort);
    };
    panel.onclick=event=>{
      const button=event.target.closest("button");
      if (!button || !view) return;
      const data=button.dataset;
      if (data.sort && data.sort!==sort) select(data.sort);
      if (data.vote) vote(data.vote);
      if (data.reply) startReply(data.reply);
      if (data.delete) askDelete(data.delete);
      if (data.load!==undefined) load(data.load?view.children.get(data.load):view,data.load);
      if (data.replies) {
        let reply=view.children.get(data.replies);
        if (!reply) { reply=newPage(); view.children.set(data.replies,reply); }
        reply.open=!reply.open;
        if (reply.open && !reply.loaded && !reply.busy) load(reply,data.replies);
        else paint();
      }
    };
    const handle=$(".comment-resize");
    handle.onpointerdown=event=>{ if (event.button===0) handle.setPointerCapture(event.pointerId); };
    handle.onpointermove=event=>{
      if (!handle.hasPointerCapture(event.pointerId)) return;
      const width=Math.max(320,Math.min(560,panel.getBoundingClientRect().right-event.clientX))+"px";
      if (onResize) onResize(width);
      else panel.style.width=width;
    };
    function reset() {
      close(); fixed=false; pinnedSong=null; sort="hot";
      sessions.clear(); jobs.clear(); pending.clear(); overrides.clear();
    }
    return { open, close, reset, syncAccount() {
      if (!verified()) clearEditor();
      updateComposer(); paint();
    }, follow(next) {
      if (!panel.hidden && !fixed && String(song?.id ?? "") !== String(next?.id ?? "")) {
        if (song && (input.value.trim() || target || confirmBox.open || jobs.has(String(song.id)))) {
          show(song,true);
          feedback("已固定原歌曲，取消固定可跟随播放。");
        } else show(next,false);
      }
    }, dispose() { disposed=true; reset(); } };
  };
})(window.NiceNCM);
