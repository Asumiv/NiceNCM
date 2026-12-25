const appleReportStyles = `
.am-report{max-width:1280px;margin:0 auto;font-variant-numeric:tabular-nums;padding-bottom:12px}
.am-report-head,.am-report-period,.am-report-controls,.am-report-caption,.am-report-legend,.am-rank-row{display:flex;align-items:center;gap:10px}
.am-report-head{justify-content:flex-start;flex-wrap:wrap;gap:14px;margin:2px 0 18px;padding-bottom:12px;border-bottom:1px solid var(--line)}
.am-report-head h1{font-size:clamp(24px,2.2vw,32px);letter-spacing:-.026em}
.am-seg{display:inline-flex;align-items:center;gap:3px;padding:3px;border-radius:999px;background:var(--soft)}
.am-seg button{height:30px;padding:0 13px;border-radius:999px;font-size:12.5px;font-weight:550;color:var(--sub)}
.am-seg button:enabled:hover{color:var(--ink);background:transparent}
.am-seg button[aria-pressed=true]{background:var(--bg);color:var(--ink);font-weight:650;box-shadow:0 1px 4px rgba(0,0,0,.14)}
.am.dark .am-seg button[aria-pressed=true]{background:rgba(255,255,255,.15);color:#fff;box-shadow:0 1px 6px rgba(0,0,0,.4)}
.am-report-share{margin-left:auto;height:34px;padding:0 16px;border-radius:999px;background:var(--accent);color:#fff;font-size:13px;font-weight:600}
.am-report-share:enabled:hover{background:var(--accent);filter:brightness(1.08)}
.am-report-period{justify-content:space-between;flex-wrap:wrap;margin-bottom:16px}
.am-report-controls{flex-wrap:wrap;gap:8px}
.am-report-controls strong{min-width:96px;text-align:center;font-size:13.5px;font-weight:650;color:var(--ink)}
.am-report-controls button{height:30px;padding:0 12px;border-radius:999px;background:var(--soft);font-size:12.5px;font-weight:550;color:var(--ink-soft)}
.am-report-controls button:enabled:hover{background:var(--soft-strong);color:var(--accent)}
.am-report-controls .am-step{width:30px;padding:0}
.am-report-controls .am-step svg{width:14px;height:14px}
.am-report-summary{position:relative;isolation:isolate;overflow:hidden;padding:24px 28px;border-radius:calc(var(--radius,10px) + 6px);color:#fff;background:linear-gradient(125deg,color-mix(in srgb,var(--accent) 78%,#111),color-mix(in srgb,var(--accent) 34%,#0d1018) 58%,#0d0e14)}
.am:not(.dark) .am-report-summary{background:linear-gradient(125deg,var(--accent),color-mix(in srgb,var(--accent) 68%,#182235) 62%,#161c28)}
.am-report-wave{position:absolute;z-index:-1;right:-2%;top:0;height:100%;width:48%;opacity:.42}
.am-report-summary p{margin:0;font-size:13px;font-weight:600;color:rgba(255,255,255,.82)}
.am-report-time{display:flex;align-items:baseline;gap:8px;font-size:16px;margin:4px 0 16px}
.am-report-time strong{font-size:clamp(38px,4.2vw,60px);line-height:1.12;letter-spacing:-.04em}
.am-report-stats{display:flex;flex-wrap:wrap;gap:22px;color:rgba(255,255,255,.84);font-size:13px}
.am-report-stats b{font-size:17px;color:#fff;margin-right:3px}
.am-report-columns{display:grid;grid-template-columns:1.12fr 1fr;gap:16px;margin:16px 0}
.am-report-box{background:var(--side);border:1px solid var(--line);border-radius:calc(var(--radius,10px) + 4px);padding:18px 20px;min-width:0}
.am-report-caption{justify-content:space-between;flex-wrap:wrap;min-height:32px;margin-bottom:14px}
.am-report-caption h2{font-size:16.5px;font-weight:700;color:var(--ink)}
.am-report-box small,.am-stat-song>span{color:var(--sub);font-size:12px}
.am-report-box .am-trend{width:100%;height:116px;display:block;color:var(--accent);fill:currentColor}
.am-trend circle:hover{stroke:currentColor;stroke-width:4}
.am-ticks,.am-hour-ticks{color:var(--sub);font-size:11px;display:flex;justify-content:space-between;position:relative;height:18px}
.am-ticks{margin:0 10px}
.am-ticks span{position:absolute;transform:translateX(-50%)}
.am-hour-bars{display:flex;align-items:flex-end;height:116px;gap:4px;padding:6px 0}
.am-hour-bars div{flex:1;height:100%;display:flex;align-items:flex-end}
.am-hour-bars i{width:100%;min-height:2px;border-radius:4px 4px 1px 1px;background:var(--accent)}
.am-hour-bars div:hover i{opacity:1!important}
.am-report-legend{font-size:11px;color:var(--sub);gap:4px}
.am-report-legend i{width:12px;height:12px;border-radius:3px}
.am-report-grid{display:grid;grid-template-columns:repeat(7,1fr);gap:6px}
.am-report-grid.year{grid-template-columns:repeat(4,1fr)}
.am-report-grid>span{font-size:11.5px;text-align:center;color:var(--sub);padding-bottom:4px}
.am-report-grid button{position:relative;border-radius:8px;height:clamp(32px,4.4vh,48px);font-size:12.5px;font-weight:600;padding:0;color:var(--ink)}
.am-report-grid.year button{height:56px}
.am-report [data-heat="0"]{background:var(--soft);color:var(--sub)}
.am-report [data-heat="1"]{background:color-mix(in srgb,var(--accent) 22%,transparent);color:var(--ink)}
.am-report [data-heat="2"]{background:color-mix(in srgb,var(--accent) 44%,transparent);color:var(--ink)}
.am-report [data-heat="3"]{background:color-mix(in srgb,var(--accent) 72%,transparent);color:#fff}
.am-report [data-heat="4"]{background:var(--accent);color:#fff}
.am-report-grid button[aria-current]::after{content:"";position:absolute;bottom:4px;left:calc(50% - 2px);width:4px;height:4px;border-radius:50%;background:currentColor}
.am-report-grid button:disabled{opacity:.34}
.am-report-grid button:enabled:hover,.am-report-grid button[aria-pressed=true]{outline:2px solid var(--ink);outline-offset:1px}
.am-report-hint{color:var(--sub);font-size:12px;margin:14px 0 0}
.am-rank-row{min-height:52px;gap:12px}
.am-rank-row>em{color:var(--sub);font-weight:700;font-size:13px;font-style:normal;min-width:20px}
.am-rank-row:first-child>em{color:var(--accent)}
.am-rank-name{flex:1;min-width:0}
.am-rank-name strong,.am-rank-name small{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.am-rank-name strong{font-size:13.5px;font-weight:600;color:var(--ink)}
.am-rank-name small{margin-top:2px;color:var(--sub)}
.am-rank-name i{display:block;background:linear-gradient(90deg,color-mix(in srgb,var(--accent) 60%,transparent),var(--accent));height:3px;margin-top:6px;border-radius:4px}
.am-rank-row>span{color:var(--sub);font-size:12px;flex:none}
.am-track-stats,.am-memories{margin:16px 0}
.am-stat-song{display:grid;grid-template-columns:2fr .85fr 1.2fr 1.45fr;align-items:center;padding:11px 0;border-bottom:1px solid var(--line);gap:10px}
.am-stat-song>div,.am-stat-song strong,.am-stat-song small{display:block;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.am-stat-song strong{font-size:13.5px;font-weight:550;color:var(--ink)}
.am-awards{display:grid;gap:12px;grid-template-columns:repeat(3,1fr)}
.am-award{padding:18px;border-radius:var(--radius,10px);background:var(--soft)}
.am-award strong{display:block;font-size:23px;margin:7px 0;color:var(--ink)}
.am-award progress{appearance:none;width:100%;height:5px;display:block;margin:11px 0;border-radius:999px;overflow:hidden}
.am-award progress::-webkit-progress-bar{background:var(--soft-strong);border-radius:999px}
.am-award progress::-webkit-progress-value{background:var(--accent);border-radius:999px}
.am-memory-song{display:flex;justify-content:space-between;align-items:baseline;gap:12px;margin-bottom:12px}
.am-memory-song b,.am-report-box h2,.am-report-box p{overflow-wrap:anywhere}
.am-report-bottom{display:flex;justify-content:space-between;align-items:center;gap:12px;margin-top:10px;color:var(--sub);font-size:12px}
.am-report-bottom button{height:28px;padding:0 10px;border-radius:8px;color:var(--sub);font-size:12px;flex:none}
.am-report-bottom button:enabled:hover{color:var(--ink);background:var(--soft)}
dialog.am-poster-dialog{width:calc(min(400px,76vw,58vh) + 32px);max-width:92vw;padding:16px;border-radius:16px}
dialog.am-poster-dialog canvas{width:min(400px,76vw,58vh);height:auto;display:block;border-radius:10px;margin-bottom:14px}
dialog.am-poster-dialog .am-dialog-actions,dialog.am-confirm-dialog .am-dialog-actions{display:flex;align-items:center;justify-content:flex-end;gap:10px;margin-top:14px}
dialog.am-poster-dialog .am-dialog-actions button,dialog.am-confirm-dialog .am-dialog-actions button{width:auto;padding:8px 16px;border-radius:999px;background:var(--soft);font-size:13px;font-weight:600;color:var(--ink)}
dialog.am-poster-dialog .am-dialog-actions a{display:inline-flex;align-items:center;justify-content:center;padding:8px 18px;border-radius:999px;background:var(--accent);color:#fff;font-size:13px;font-weight:600;text-decoration:none}
dialog.am-poster-dialog .am-dialog-actions a:hover{filter:brightness(1.08)}
dialog.am-confirm-dialog{width:min(380px,90vw);padding:20px 22px;border-radius:16px}
dialog.am-confirm-dialog h2{font-size:17px;margin-bottom:8px;color:var(--ink)}
dialog.am-confirm-dialog p{font-size:13px;line-height:1.6;color:var(--sub)}
dialog.am-confirm-dialog .am-danger{background:#e83049;color:#fff}
dialog.am-confirm-dialog .am-danger:enabled:hover{background:#e83049;filter:brightness(1.08)}
@media(max-width:1050px){.am-report-columns{grid-template-columns:1fr}}
@media(max-width:820px){
  .am-awards{grid-template-columns:1fr}
  .am-stat-song{grid-template-columns:1fr 1fr}
  .am-stat-song:nth-child(2){display:none}
  .am-stat-song>span:nth-child(2)::after{content:" 次"}
  .am-report-summary{padding:18px 20px}
  .am-report-box{padding:14px 16px}
}
`;
