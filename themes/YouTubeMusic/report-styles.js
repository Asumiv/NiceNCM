const youtubeReportStyles = `
/* YouTube Music Recap — Editorial Poster Aesthetics */
.ytm-rp{position:relative;max-width:1180px;margin:0 auto;padding:6px 0 36px;color:var(--ink)}
.ytm-rp-top{display:flex;align-items:flex-end;justify-content:space-between;flex-wrap:wrap;gap:16px;margin-bottom:22px}
.ytm-rp-brand{min-width:0}
.ytm-rp-eyebrow{
  display:inline-flex;align-items:center;gap:8px;padding:4px 12px;border-radius:999px;
  font-size:11.5px;font-weight:800;letter-spacing:.12em;text-transform:uppercase;
  color:#ffffff;background:linear-gradient(90deg,var(--accent),#ff4d7d 56%,#3ea6ff);margin-bottom:10px
}
.ytm-rp-brand h1{font-size:clamp(30px,3.2vw,44px);font-weight:900;letter-spacing:-.035em;line-height:1.06}
.ytm-rp-sub{margin-top:6px;font-size:13.5px;color:var(--sub)}
.ytm-rp-controls{display:flex;align-items:center;flex-wrap:wrap;gap:10px}
.ytm-seg{display:inline-flex;align-items:center;gap:3px;padding:3px;border-radius:999px;background:var(--chip-bg);border:1px solid var(--line-soft)}
.ytm-seg button{height:32px;padding:0 14px;border-radius:999px;font-size:13px;font-weight:650;color:var(--sub)}
.ytm-seg button:enabled:hover{color:var(--ink);background:transparent}
.ytm-seg button[aria-pressed=true]{background:var(--primary-bg);color:var(--primary-ink)}
.ytm-rp-nav{display:inline-flex;align-items:center;gap:6px}
.ytm-rp-nav button{width:34px;height:34px;border-radius:50%;border:1px solid var(--line);color:var(--ink-soft)}
.ytm-rp-nav button.ytm-rp-today{width:auto;height:32px;padding:0 12px;border-radius:999px;font-size:12px;font-weight:650;color:var(--accent);border-color:rgba(var(--accent-rgb),.38);background:rgba(var(--accent-rgb),.1)}
.ytm-rp-nav button.ytm-rp-today:enabled:hover{background:rgba(var(--accent-rgb),.18)}
.ytm-rp-nav span{min-width:96px;text-align:center;font-size:13.5px;font-weight:700;font-variant-numeric:tabular-nums}
.ytm-rp-share{
  height:36px;padding:0 16px;border-radius:999px;font-size:13px;font-weight:700;gap:7px;
  background:var(--accent);color:#ffffff
}
.ytm-rp-share:enabled:hover{background:var(--accent);filter:brightness(1.08)}
.ytm-rp-share svg{width:16px;height:16px}
.ytm-rp-banner{
  display:flex;align-items:center;justify-content:space-between;gap:12px;
  padding:11px 16px;margin-bottom:18px;border-radius:10px;
  background:rgba(var(--accent-rgb),.12);border:1px solid rgba(var(--accent-rgb),.28);font-size:13px
}

/* KPI Strip */
.ytm-rp-kpis{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:14px;margin-bottom:20px}
.ytm-rp-kpi{
  position:relative;overflow:hidden;padding:18px 20px;border-radius:calc(var(--radius,8px) + 4px);
  background:var(--surface);border:1px solid var(--line)
}
.ytm-rp-kpi::before{content:"";position:absolute;inset:0 0 auto;height:3px;background:var(--kpi-bar,var(--accent))}
.ytm-rp-kpi:nth-child(2){--kpi-bar:#ff4d7d}
.ytm-rp-kpi:nth-child(3){--kpi-bar:#3ea6ff}
.ytm-rp-kpi:nth-child(4){--kpi-bar:#ffb74d}
.ytm-rp-kpi small{display:block;font-size:12px;font-weight:600;color:var(--sub);letter-spacing:.02em}
.ytm-rp-kpi strong{display:block;margin-top:8px;font-size:clamp(22px,2.2vw,30px);font-weight:850;letter-spacing:-.025em;font-variant-numeric:tabular-nums}
.ytm-rp-kpi span{display:block;margin-top:4px;font-size:12px;color:var(--sub)}

/* Hero Spotlight + Charts */
.ytm-rp-grid{display:grid;grid-template-columns:minmax(0,1.25fr) minmax(0,1fr);gap:16px;margin-bottom:20px}
.ytm-rp-card{
  position:relative;overflow:hidden;padding:20px 22px;border-radius:calc(var(--radius,8px) + 4px);
  background:var(--surface);border:1px solid var(--line)
}
.ytm-rp-card-head{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:14px}
.ytm-rp-card-head h2{font-size:17px;font-weight:800;letter-spacing:-.02em}
.ytm-rp-card-head small{font-size:12px;color:var(--sub)}
.ytm-rp-spotlight{
  display:flex;align-items:center;gap:20px;padding:22px;
  background:radial-gradient(ellipse 90% 100% at 0% 0%,rgba(var(--accent-rgb),.24),transparent 65%),
    radial-gradient(ellipse 70% 80% at 100% 100%,rgba(62,166,255,.16),transparent 65%),var(--surface)
}
.ytm-rp-spot-art{position:relative;width:118px;height:118px;flex:none;border-radius:10px;overflow:hidden;box-shadow:0 12px 30px rgba(0,0,0,.4)}
.ytm-rp-spot-info{min-width:0;flex:1}
.ytm-rp-spot-tag{display:inline-flex;align-items:center;gap:5px;padding:3px 10px;border-radius:999px;background:rgba(var(--accent-rgb),.2);color:var(--accent);font-size:11.5px;font-weight:800;letter-spacing:.05em;margin-bottom:8px}
.ytm-rp-spot-info h3{font-size:22px;font-weight:850;letter-spacing:-.025em;line-height:1.2}
.ytm-rp-spot-info p{margin-top:4px;font-size:13.5px;color:var(--sub)}
.ytm-rp-spot-meta{margin-top:10px;display:flex;align-items:center;flex-wrap:wrap;gap:12px;font-size:12.5px;color:var(--ink-soft)}
.ytm-rp-spot-play{
  margin-top:12px;height:34px;padding:0 16px;border-radius:999px;
  background:var(--primary-bg);color:var(--primary-ink);font-size:13px;font-weight:700
}
.ytm-rp-spot-play svg{width:14px;height:14px}

.ytm-rp-art{
  position:relative;display:grid;place-items:center;flex:none;width:44px;height:44px;
  border-radius:6px;overflow:hidden;background:var(--cover-bg);color:#ffffff
}
.ytm-rp-art.is-lg{width:100%;height:100%;border-radius:inherit}
.ytm-rp-art.is-artist{border-radius:50%}
.ytm-rp-art.is-fallback{background:linear-gradient(135deg,var(--tile-a,#ff0033),var(--tile-b,#3ea6ff))}
.ytm-rp-art img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.ytm-rp-initial{font-size:18px;font-weight:800}

/* Charts: Monotone Trend SVG & Crisp Unstretched Overlay Dots */
.ytm-rp-chart-stage{position:relative;width:100%;height:146px}
.ytm-rp-chart svg{display:block;width:100%;height:146px;overflow:visible}
.ytm-rp-chart-dots{position:absolute;inset:0;pointer-events:none}
.ytm-rp-dot{
  position:absolute;width:7px;height:7px;border-radius:50%;transform:translate(-50%,-50%);
  background:var(--surface);border:2px solid var(--accent);pointer-events:auto;
  transition:transform .14s ease
}
.ytm-rp-dot:hover{transform:translate(-50%,-50%) scale(1.35)}
.ytm-rp-dot.peak{width:10px;height:10px;background:var(--accent);border:2px solid var(--ink);box-shadow:0 0 0 3px rgba(var(--accent-rgb),.24)}
.ytm-rp-axis{display:flex;justify-content:space-between;margin-top:8px;font-size:11px;color:var(--sub);font-variant-numeric:tabular-nums}
.ytm-rp-hours{display:grid;grid-template-columns:repeat(24,minmax(0,1fr));align-items:end;gap:4px;height:112px;padding-top:12px}
.ytm-rp-hbar{position:relative;height:100%;display:flex;align-items:flex-end}
.ytm-rp-hbar i{display:block;width:100%;min-height:4px;border-radius:3px 3px 0 0;background:var(--chip-hover);transition:height .25s ease,filter .15s ease}
.ytm-rp-hbar:hover i{filter:brightness(1.25)}
.ytm-rp-hbar.peak i{background:linear-gradient(180deg,var(--accent),#ff5277)}
.ytm-rp-hbar.active i{background:rgba(var(--accent-rgb),.55)}

/* Ranked Tables (Tracks & Artists) */
.ytm-rp-lists{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px;margin-bottom:20px}
.ytm-rp-rank-row{
  display:grid;grid-template-columns:28px 44px minmax(0,1fr) auto;align-items:center;gap:12px;
  width:100%;padding:8px 8px;border-radius:8px;text-align:left;transition:background-color .14s ease
}
.ytm-rp-rank-row:enabled:hover{background:var(--soft)}
.ytm-rp-num{font-size:13.5px;font-weight:800;text-align:center;color:var(--sub);font-variant-numeric:tabular-nums}
.ytm-rp-rank-row.top .ytm-rp-num{color:var(--accent)}
.ytm-rp-rank-copy{min-width:0}
.ytm-rp-rank-copy b{display:block;font-size:14px;font-weight:650;color:var(--ink)}
.ytm-rp-rank-copy small{display:block;font-size:12px;color:var(--sub);margin-top:2px}
.ytm-rp-bar-wrap{margin-top:5px;height:3px;border-radius:99px;background:var(--line-soft);overflow:hidden}
.ytm-rp-bar-wrap i{display:block;height:100%;border-radius:99px;background:var(--accent)}
.ytm-rp-rank-val{font-size:12.5px;font-weight:650;color:var(--sub);font-variant-numeric:tabular-nums;white-space:nowrap}

/* Monthly Recap Card Wall (Year View) */
.ytm-rp-months{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;margin-top:8px}
.ytm-rp-month-card{
  display:flex;flex-direction:column;align-items:flex-start;gap:6px;padding:14px 16px;text-align:left;
  border-radius:10px;background:var(--surface-2);border:1px solid var(--line-soft);min-height:104px
}
.ytm-rp-month-card:enabled:hover{border-color:var(--accent);background:var(--soft-strong)}
.ytm-rp-month-card.is-current{border-color:rgba(var(--accent-rgb),.5)}
.ytm-rp-month-card.empty{opacity:.42}
.ytm-rp-month-card:disabled{opacity:.28}
.ytm-rp-month-head{width:100%;display:flex;align-items:center;justify-content:space-between}
.ytm-rp-month-head strong{font-size:15px;font-weight:800}
.ytm-rp-month-head span{font-size:12px;color:var(--accent);font-weight:700;font-variant-numeric:tabular-nums}
.ytm-rp-month-top{font-size:12.5px;color:var(--ink-soft);width:100%}
.ytm-rp-month-sub{font-size:11.5px;color:var(--sub);margin-top:auto}

/* Month Daily Calendar Heatmap */
.ytm-rp-weekdays{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:6px;margin-top:6px;text-align:center;font-size:11.5px;font-weight:650;color:var(--sub)}
.ytm-rp-cal{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:6px;margin-top:8px}
.ytm-rp-cal-pad{height:42px;pointer-events:none}
.ytm-rp-cal-day{
  height:42px;border-radius:8px;flex-direction:column;gap:2px;font-size:12.5px;font-weight:700;
  background:var(--surface-2);border:1px solid transparent;color:var(--sub);font-variant-numeric:tabular-nums
}
.ytm-rp-cal-day:enabled:hover{transform:translateY(-1px);border-color:var(--line)}
.ytm-rp-cal-day.has{color:var(--ink);background:rgba(var(--accent-rgb),var(--heat,.22))}
.ytm-rp-cal-day.is-today{box-shadow:inset 0 0 0 1.5px var(--accent)}
.ytm-rp-cal-day.selected{border-color:var(--ink);box-shadow:0 0 0 1px var(--ink)}
.ytm-rp-cal-day:disabled{opacity:.28}
.ytm-rp-day-detail{margin-top:14px;padding-top:14px;border-top:1px solid var(--line-soft)}

/* Milestones & Memories */
.ytm-rp-badges{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin-bottom:20px}
.ytm-rp-badge{
  padding:16px 18px;border-radius:10px;background:var(--surface);border:1px solid var(--line);
  display:flex;align-items:center;gap:14px;min-width:0
}
.ytm-rp-badge-copy{min-width:0;flex:1}
.ytm-rp-badge-icon{width:42px;height:42px;border-radius:10px;display:grid;place-items:center;background:rgba(var(--accent-rgb),.16);color:var(--accent);flex:none}
.ytm-rp-badge b{display:block;font-size:15px;font-weight:750}
.ytm-rp-badge small{display:block;font-size:12px;color:var(--sub);margin-top:2px}
.ytm-rp-footer{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px;margin-top:22px;padding-top:16px;border-top:1px solid var(--line-soft);color:var(--sub);font-size:12.5px}
.ytm-rp-clear{height:32px;padding:0 14px;border-radius:999px;color:#ff546b;background:rgba(255,84,107,.12);font-size:12.5px;font-weight:650}
.ytm-rp-pager{display:flex;align-items:center;justify-content:center;gap:10px;margin-top:14px}
.ytm-rp-pager button{height:32px;padding:0 14px;border-radius:999px;border:1px solid var(--line);font-size:12.5px;font-weight:600}

/* Poster Modal */
dialog.ytm-poster-dialog{width:min(480px,92vw);padding:20px;border-radius:16px}
.ytm-poster-head{display:flex;align-items:center;justify-content:space-between;margin-bottom:14px}
.ytm-poster-head h2{font-size:18px;font-weight:800}
.ytm-poster-wrap{display:grid;place-items:center;background:var(--bg);border-radius:12px;padding:12px;border:1px solid var(--line-soft)}
.ytm-poster-wrap canvas{width:100%;max-height:58vh;height:auto;object-fit:contain;border-radius:8px}
.ytm-poster-actions{display:flex;align-items:center;justify-content:flex-end;gap:10px;margin-top:14px}
#ytm-poster-status{margin-right:auto;font-size:12px;color:var(--sub)}
.ytm-poster-actions a,.ytm-poster-actions button{
  display:inline-flex;align-items:center;justify-content:center;height:36px;padding:0 18px;border-radius:999px;
  font-size:13px;font-weight:700;text-decoration:none;width:auto
}
.ytm-poster-actions a{background:var(--accent);color:#ffffff}

@media(max-width:960px){
  .ytm-rp-kpis{grid-template-columns:repeat(2,minmax(0,1fr))}
  .ytm-rp-grid,.ytm-rp-lists{grid-template-columns:1fr}
  .ytm-rp-months{grid-template-columns:repeat(3,minmax(0,1fr))}
  .ytm-rp-badges{grid-template-columns:1fr}
}
@media(max-width:600px){
  .ytm-rp-months{grid-template-columns:repeat(2,minmax(0,1fr))}
  .ytm-rp-spotlight{flex-direction:column;align-items:flex-start}
}
`;
