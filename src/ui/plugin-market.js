(function (app) {
  'use strict';
  const icons = {
    theme:['#8b5fd5','M12 3a9 9 0 1 0 0 18c3 0 3-2 2-3s-1-4 2-4h2c5 0 4-11-6-11ZM7 11h.1M10 7h.1M15 8h.1'],
    tools:['#3683d5','M4 5h16M4 12h16M4 19h16M8 3v4M16 10v4M10 17v4'],
    playback:['#da5166','M9 18V6l11-2v12M9 18a3 2.5 0 1 1-3-2.5h3M20 16a3 2.5 0 1 1-3-2.5h3'],
    lyrics:['#159680','M4 6h16M4 12h10M4 18h13'],
    other:['#5e7189','M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM17 14v6M14 17h6'],
    SongSearch:['#159680','M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0M15 15l6 6']
  };
  app._createMarketPage = function (root, manage) {
    const api = app._market;
    root.innerHTML = `<style>
      #cc-page-market { overflow-wrap:anywhere }
      #cc-page-market .mk-bar { display:flex; align-items:center; gap:10px; margin-bottom:8px }
      #cc-page-market input { flex:1; min-width:0; border-radius:9px; padding:8px 11px; border:1px solid var(--line); color:inherit; background:var(--track); font:inherit; outline:none }
      #cc-page-market input:focus { border-color:var(--accent) }
      #cc-page-market input::placeholder { color:var(--dim) }
      #cc-page-market .mk-tabs { display:flex; flex-wrap:wrap; gap:4px; margin-bottom:8px }
      #cc-page-market .mk-tabs button { color:var(--dim); border-radius:16px; padding:4px 11px; font-size:13px; background:transparent }
      #cc-page-market .mk-tabs button:hover { background:var(--track) }
      #cc-page-market .mk-tabs [aria-pressed=true] { background:var(--tint); color:var(--accent); font-weight:600 }
      #cc-page-market .mk-grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(245px,100%),1fr)); gap:10px }
      #cc-page-market .mk-item { display:flex; flex-direction:column; align-items:stretch; gap:6px; border:1px solid var(--line); border-radius:13px; padding:10px 12px; background:var(--card) }
      #cc-page-market .mk-item:hover { border-color:var(--accent) }
      #cc-page-market .mk-open { background:transparent; text-align:left; display:flex; gap:10px; align-items:center; padding:0; border-radius:6px; white-space:normal; color:inherit }
      #cc-page-market .mk-open:focus-visible { outline:2px solid var(--accent) }
      #cc-page-market .mk-icon { width:39px; height:39px; border-radius:11px; flex:none; display:grid; place-items:center; color:white }
      #cc-page-market b { display:block; font-size:14px; font-weight:650; line-height:1.45 }
      #cc-page-market small { color:var(--dim); font-size:12px; line-height:1.5 }
      #cc-page-market .mk-item p { margin:0; font-size:12.5px; line-height:1.55; flex:1 }
      #cc-page-market .mk-foot { display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap }
      #cc-page-market .mk-foot button { padding:4px 13px; border-radius:16px }
      #cc-page-market a { font-size:12px; color:var(--accent); text-decoration:none }
      #cc-page-market a:hover { text-decoration:underline }
      #cc-page-market .mk-alert { color:var(--accent); margin:8px 0; display:block }
      #cc-page-market .mk-alert:empty { display:none }
      #cc-page-market .mk-end { margin-top:8px }
      #cc-page-market .mk-detail { margin-top:12px; line-height:1.65 }
      #cc-page-market .mk-detail p { margin:8px 0 }
      #cc-page-market .mk-detail .cc-action { margin-top:10px }
    </style>
    <div class="mk-bar"><input type="search" aria-label="搜索插件" placeholder="搜索插件、作者或关键词">
      <button type="button" class="cc-action">刷新</button></div>
    <div class="mk-tabs"></div>
    <small role="status" class="mk-alert"></small>
    <div class="mk-grid"></div>
    <div class="mk-end mk-foot"><small></small>
      <a href="https://github.com/Asumiv/NiceNCM-Plugins/blob/main/CONTRIBUTING.md">提交插件 ↗</a></div>`;
    const $ = s => root.querySelector(s);
    const search = $('input'), refresh = $('.mk-bar button'), tabs = $('.mk-tabs');
    const grid = $('.mk-grid'), info = $('.mk-end small'), message = $('.mk-alert');
    let selected, category = '', busy = false, loading = false, offline = false;
    // The embedded client does not reliably create a new window for target="_blank".
    function external(link) {
      link.onclick = async event => {
        event.preventDefault();
        if (link.getAttribute('aria-busy') === 'true') return;
        link.setAttribute('aria-busy','true');
        try {
          await api.openPage(link.href);
          message.textContent = '已调用默认浏览器';
        } catch (_) {
          message.textContent = '无法打开默认浏览器，请复制链接到浏览器中打开。';
          const address = add(message,'input');
          address.readOnly = true;
          address.value = link.href;
          address.style.width = '100%';
          address.setAttribute('aria-label','市场链接');
          address.focus();
          address.select();
        } finally { link.removeAttribute('aria-busy'); }
        message.scrollIntoView({block:'nearest'});
      };
    }
    external($('.mk-end a'));
    function add(parent, kind, text, cls) {
      const el = document.createElement(kind);
      if (cls) el.className = cls;
      if (text) el.textContent = text;
      parent.appendChild(el);
      return el;
    }
    function button(parent, label, run, cls = 'cc-action') {
      const b = add(parent, 'button', label, cls);
      b.type = 'button';
      b.onclick = run;
      return b;
    }
    for (const [id,title] of Object.entries({'':'全部', ...api.categories})) {
      button(tabs,title,() => { category = id; render(); },'').dataset.category = id;
    }
    function detail(p) {
      selected = p;
      message.textContent = '';
      render();
      root.parentElement.scrollTop = 0;
      $('.mk-back')?.focus();
    }
    function render() {
      const saved = api.cached();
      grid.replaceChildren();
      refresh.disabled = loading || busy;
      refresh.textContent = loading ? '刷新中…' : '刷新';
      $('.mk-bar').style.display = tabs.style.display = selected ? 'none' : '';
      for (const b of tabs.children) b.setAttribute('aria-pressed', String(category === b.dataset.category));
      const keyword = search.value.trim().toLowerCase();
      const list = selected ? [selected] : (saved?.data.plugins || []).filter(p =>
        (!category || category === p.category) &&
        [p.name,p.author,p.slug,p.description,...p.tags].join(' ').toLowerCase().includes(keyword));
      info.textContent = saved ? (offline ? '离线缓存 · ' : '') + (selected ? '' : list.length + ' 个插件 · ') +
        new Date(saved.time).toLocaleString() : loading ? '正在获取 GitHub 索引…' : '暂无索引，请重试';
      if (!list.length && saved) add(grid,'p','未找到符合条件的插件');
      for (const p of list) {
        const state = api.state(p);
        const card = add(grid,'div','', 'mk-item');
        if (selected) button(card,'‹ 返回市场',() => detail(null),'mk-open mk-back').disabled = busy;
        const head = selected ? add(card,'div','','mk-open') : button(card,'',() => detail(p),'mk-open');
        if (!selected) {
          head.disabled = loading;
          card.onclick = event => {
            if (!loading && !event.target.closest('button')) detail(p);
          };
          card.style.cursor = loading ? 'default' : 'pointer';
        }
        const [color,path] = icons[p.repository === api.examples && p.slug === 'SongSearch' ? 'SongSearch' : p.category];
        const mark = add(head,'span','','mk-icon');
        mark.style.background = color;
        mark.innerHTML = '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+path+'"/></svg>';
        const caption = add(head,'span');
        add(caption,'b',p.name);
        add(caption,'small',p.author + ' · ' + api.categories[p.category] + (p.repository === api.examples ? ' · 官方示例' : ''));
        add(card,'p',p.description);
        if (state.warning) add(card,'small',state.warning,'mk-alert');
        if (selected) {
          const body = add(card,'div','','mk-detail');
          const base = 'https://github.com/' + p.repository;
          const source = add(body,'a',p.repository + ' ↗');
          source.href = p.repository === api.examples ? base + '/tree/' + p.release.tag + '/examples/' + p.slug : base;
          const issues = add(body,'a','　问题反馈 ↗');
          issues.href = base + '/issues';
          external(source);
          external(issues);
          add(body,'p','更新说明　' + p.changelog);
          add(body,'p','最低版本　' + (p.min_nicencm_version ? 'NiceNCM v' + p.min_nicencm_version : '未声明') +
            '　·　' + (p.release.size/1024).toFixed(1) + ' KiB');
          add(body,'p','申请权限　' + (p.permissions.map(t => t === 'fs' ? '读写插件数据' : '调用原生接口').join('、') || '无'));
          if (api.expired()) add(body,'p','索引已过期，请返回市场刷新后再安装。','mk-alert');
          else if (state.allowed) add(body,'p','插件与客户端共享执行环境，安装后可能立即运行。请确认信任此来源。新增权限需在插件管理中手动授权。');
          if (state.local) button(body,'前往插件管理',manage).disabled = busy;
        }
        const footer = add(card,'div','','mk-foot');
        add(footer,'small',(state.local && state.local !== p.version ? 'v' + state.local + ' → ' : '') + 'v' + p.version);
        const action = button(footer, busy ? '校验并安装中…' : selected && state.allowed ? '确认' + state.label : state.label,
          () => selected ? install(p) : detail(p));
        action.disabled = busy || loading || Boolean(selected && (!state.allowed || api.expired()));
      }
    }
    async function install(p) {
      busy = true;
      message.textContent = '';
      render();
      try { message.textContent = await api.install(p); }
      catch (error) { message.textContent = error.message; }
      finally { busy = false; render(); root.parentElement.scrollTop = 0; }
    }
    async function load(force) {
      if (busy || loading) return render();
      loading = true;
      message.textContent = '';
      render();
      try { await api.refresh(force); offline = false; }
      catch (_) {
        offline = true;
        message.textContent = '无法更新插件索引，请检查网络后刷新。' + (api.cached() ? '缓存超过 24 小时后仅可浏览。' : '');
      } finally { loading = false; render(); }
    }
    refresh.onclick = () => load(true);
    search.oninput = render;
    return {render, open() { if (!busy) selected = null; load(false); }};
  };
})(window.NiceNCM);
