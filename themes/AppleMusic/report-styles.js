const appleReportStyles = `
.am-report{
  --rp-card:var(--side);
  --rp-card-elev:rgba(255,255,255,.72);
  --rp-border:rgba(0,0,0,.06);
  --rp-highlight:rgba(255,255,255,.85);
  --rp-radius:calc(var(--radius,10px) + 8px);
  max-width:1240px;margin:0 auto;font-variant-numeric:tabular-nums;padding-bottom:18px
}
.am.dark .am-report{
  --rp-card:#161618;
  --rp-card-elev:#1f1f23;
  --rp-border:rgba(255,255,255,.075);
  --rp-highlight:rgba(255,255,255,.07)
}

/* Header & Apple-native Segmented Controls */
.am-report-head,.am-rp-head-actions,.am-report-period,.am-report-controls,.am-report-caption,.am-report-legend,.am-rank-row{display:flex;align-items:center;gap:10px}
.am-report-head{justify-content:space-between;align-items:flex-end;flex-wrap:wrap;gap:16px;margin:4px 0 20px;padding-bottom:16px;border-bottom:1px solid var(--line)}
.am-rp-title-wrap{display:flex;flex-direction:column;gap:3px}
.am-rp-eyebrow{display:inline-flex;align-items:center;gap:6px;font-size:11px;font-weight:700;letter-spacing:.11em;color:var(--accent);text-transform:uppercase}
.am-rp-eyebrow svg{width:13px;height:13px;stroke-width:2.1}
.am-report-head h1{font-size:clamp(28px,2.5vw,36px);line-height:1.12;letter-spacing:-.032em;font-weight:750;color:var(--ink)}
.am-rp-head-actions{flex-wrap:wrap;gap:10px;align-items:center}

.am-seg{display:inline-flex;align-items:center;gap:2px;padding:3px;border-radius:10px;background:var(--soft);border:.5px solid var(--rp-border)}
.am-seg button{height:30px;padding:0 14px;border-radius:7.5px;font-size:12.5px;font-weight:550;color:var(--sub);transition:background .16s ease,color .16s ease,box-shadow .16s ease}
.am-seg.am-seg-compact button{height:27px;padding:0 12px;font-size:12px}
.am-seg button:enabled:hover{color:var(--ink);background:transparent}
.am-seg button[aria-pressed=true]{background:#fff;color:var(--ink);font-weight:650;box-shadow:0 1px 4px rgba(0,0,0,.11),0 .5px 1px rgba(0,0,0,.06)}
.am.dark .am-seg button[aria-pressed=true]{background:#2c2c30;color:#fff;box-shadow:0 1px 6px rgba(0,0,0,.45),inset 0 .5px 0 rgba(255,255,255,.12)}

.am-report-share{height:34px;padding:0 16px;border-radius:999px;background:var(--accent);color:#fff;font-size:13px;font-weight:600;gap:6px;box-shadow:0 4px 14px color-mix(in srgb,var(--accent) 32%,transparent)}
.am-report-share svg{width:14px;height:14px}
.am-report-share:enabled:hover{background:var(--accent);filter:brightness(1.07)}

/* Toolbar */
.am-report-period{justify-content:space-between;flex-wrap:wrap;margin-bottom:18px;gap:12px}
.am-report-controls{flex-wrap:wrap;gap:8px}
.am-rp-stepper{display:inline-flex;align-items:center;gap:4px;padding:3px;border-radius:999px;background:var(--soft);border:.5px solid var(--rp-border)}
.am-rp-stepper strong{min-width:104px;padding:0 6px;text-align:center;font-size:13px;font-weight:650;color:var(--ink);letter-spacing:-.01em}
.am-report-controls button{height:28px;padding:0 12px;border-radius:999px;background:var(--soft);font-size:12.5px;font-weight:550;color:var(--ink-soft)}
.am-report-controls .am-step{width:28px;height:28px;padding:0;background:transparent;color:var(--ink-soft)}
.am-report-controls .am-step:enabled:hover{background:var(--soft-strong);color:var(--ink)}
.am-report-controls .am-step svg{width:14px;height:14px}
.am-report-controls .am-rp-quick{background:transparent;border:1px solid var(--line);color:var(--ink-soft)}
.am-report-controls .am-rp-quick:enabled:hover{background:var(--soft);color:var(--accent);border-color:color-mix(in srgb,var(--accent) 38%,transparent)}
.am-rp-page-num{font-size:12.5px;font-weight:600;color:var(--sub);padding:0 4px}

/* Replay Liquid Glass Hero */
.am-report-summary{
  position:relative;isolation:isolate;overflow:hidden;
  display:grid;grid-template-columns:minmax(0,1.32fr) minmax(260px,.94fr);gap:24px;align-items:center;
  padding:28px 30px;border-radius:calc(var(--rp-radius) + 4px);color:#fff;
  background:linear-gradient(135deg,color-mix(in srgb,var(--accent) 62%,#161420),#161522 52%,#0c0d14);
  box-shadow:inset 0 1px 0 rgba(255,255,255,.18),0 18px 44px rgba(0,0,0,.26)
}
.am:not(.dark) .am-report-summary{
  background:linear-gradient(135deg,color-mix(in srgb,var(--accent) 88%,#1b1b28),color-mix(in srgb,var(--accent) 48%,#1e1b30) 56%,#181926);
  box-shadow:inset 0 1px 0 rgba(255,255,255,.26),0 16px 38px color-mix(in srgb,var(--accent) 20%,rgba(0,0,0,.18))
}
.am-rp-hero-bg{position:absolute;inset:0;z-index:-1;pointer-events:none;overflow:hidden}
.am-rp-hero-bg:after{content:"";position:absolute;inset:0;background:radial-gradient(ellipse at 18% 20%,rgba(255,255,255,.12),transparent 54%),linear-gradient(115deg,rgba(10,11,18,.32),rgba(10,11,18,.52) 60%,rgba(8,9,14,.64))}
.am-rp-hero-blur{position:absolute;inset:-24%;width:148%;height:148%;object-fit:cover;filter:blur(54px) saturate(195%) brightness(.82);opacity:.66;transform:scale(1.08)}
.am-rp-orb{position:absolute;border-radius:50%;filter:blur(64px);pointer-events:none}
.am-rp-orb-a{width:340px;height:340px;right:-60px;top:-110px;background:color-mix(in srgb,var(--accent) 72%,#ff5e9c);opacity:.48}
.am-rp-orb-b{width:280px;height:280px;left:22%;bottom:-140px;background:color-mix(in srgb,var(--accent) 45%,#6e56cf);opacity:.38}

.am-rp-hero-main{min-width:0}
.am-rp-hero-kicker{margin:0;font-size:13px;font-weight:600;letter-spacing:.01em;color:rgba(255,255,255,.82)}
.am-report-time{display:flex;align-items:baseline;flex-wrap:wrap;gap:6px 8px;margin:8px 0 20px}
.am-report-time strong{font-size:clamp(42px,4.5vw,66px);line-height:1.04;font-weight:780;letter-spacing:-.045em;color:#fff}
.am-report-time span{font-size:clamp(15px,1.4vw,18px);font-weight:600;color:rgba(255,255,255,.78);margin-right:4px}

.am-report-stats{display:flex;flex-wrap:wrap;gap:10px}
.am-rp-pill{
  display:inline-flex;align-items:baseline;gap:6px;padding:8px 14px;border-radius:12px;
  background:rgba(255,255,255,.11);backdrop-filter:blur(18px) saturate(150%);
  border:1px solid rgba(255,255,255,.14);box-shadow:inset 0 1px 0 rgba(255,255,255,.12)
}
.am-rp-pill b{font-size:16px;font-weight:700;color:#fff;letter-spacing:-.02em}
.am-rp-pill span{font-size:12px;font-weight:500;color:rgba(255,255,255,.76)}

/* Hero No.1 Spotlight Card */
.am-rp-spotlight{
  min-width:0;padding:16px 18px;border-radius:calc(var(--radius,10px) + 8px);
  background:rgba(255,255,255,.11);backdrop-filter:blur(26px) saturate(165%);
  border:1px solid rgba(255,255,255,.18);box-shadow:inset 0 1px 0 rgba(255,255,255,.18),0 12px 30px rgba(0,0,0,.22)
}
.am-rp-spot-head{display:flex;align-items:center;gap:6px;margin-bottom:12px;font-size:11.5px;font-weight:650;letter-spacing:.03em;color:rgba(255,255,255,.82)}
.am-rp-spot-head svg{width:14px;height:14px;color:#fff}
.am-rp-spot-head em{margin-left:auto;font-style:normal;font-size:11px;font-weight:750;padding:2px 8px;border-radius:999px;background:rgba(255,255,255,.2);color:#fff}
.am-rp-spot-body{display:flex;align-items:center;gap:14px;min-width:0}
.am-rp-spot-info{min-width:0;flex:1}
.am-rp-spot-info strong{display:block;font-size:16px;font-weight:700;color:#fff;line-height:1.28;letter-spacing:-.018em;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.am-rp-spot-artist{display:block;margin-top:3px;font-size:13px;color:rgba(255,255,255,.76);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.am-rp-spot-meta{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px}
.am-rp-spot-meta span{font-size:11.5px;font-weight:600;padding:3px 9px;border-radius:999px;background:rgba(0,0,0,.22);color:rgba(255,255,255,.9)}
.am-rp-spotlight.is-empty p{margin:0;font-size:13px;line-height:1.6;color:rgba(255,255,255,.78)}

/* Art Tiles (Album Covers & Artist Circles) */
.am-rp-art{
  position:relative;display:grid;place-items:center;flex:none;overflow:hidden;
  width:42px;height:42px;border-radius:8px;background:var(--cover-bg);color:#fff;
  box-shadow:0 4px 12px rgba(0,0,0,.16)
}
.am-rp-art:after{content:"";position:absolute;inset:0;border-radius:inherit;box-shadow:inset 0 0 0 1px rgba(255,255,255,.14);pointer-events:none}
.am-rp-art img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.am-rp-art.is-fallback{background:linear-gradient(140deg,var(--tile-a,#fa233b),var(--tile-b,#ff6b7a))}
.am-rp-art.is-fallback svg{width:46%;height:46%;opacity:.9}
.am-rp-art.is-artist{border-radius:50%}
.am-rp-initial{font-size:16px;font-weight:750;letter-spacing:-.02em;color:#fff}
.am-rp-art.is-sm{width:38px;height:38px;border-radius:7px}
.am-rp-art.is-md{width:50px;height:50px;border-radius:10px}
.am-rp-art.is-lg{width:76px;height:76px;border-radius:14px;box-shadow:0 10px 26px rgba(0,0,0,.28)}
.am-rp-art.is-hero{width:76px;height:76px;border-radius:12px;box-shadow:0 10px 26px rgba(0,0,0,.35)}
.am-rp-art.is-lg .am-rp-initial,.am-rp-art.is-hero .am-rp-initial{font-size:26px}
.am-rp-action{width:100%;text-align:left;justify-content:flex-start;cursor:pointer}
.am-rp-action:enabled:hover{background:var(--soft)}
button.am-rp-spotlight{display:block;color:#fff;transition:transform .16s ease,background .16s ease}
button.am-rp-spotlight:enabled:hover{background:rgba(255,255,255,.16);transform:translateY(-1px)}
.am-rp-art-wrap{position:relative;display:inline-flex;flex:none}
.am-rp-play-chip{position:absolute;inset:0;display:grid;place-items:center;border-radius:inherit;background:rgba(0,0,0,.44);color:#fff;opacity:0;transition:opacity .16s ease}
.am-rp-play-chip svg{width:42%;height:42%}
.am-rp-action:hover .am-rp-play-chip,.am-rp-action:focus-visible .am-rp-play-chip{opacity:1}
button.am-stat-main{padding:0;border-radius:8px}
button.am-stat-main:enabled:hover{background:transparent}
button.am-memory-hero{padding:8px;margin:-8px;border-radius:14px}
button.am-memory-song{padding:6px 8px;border-radius:10px}

/* Bento Cards */
.am-report-columns{display:grid;grid-template-columns:1.14fr 1fr;gap:16px;margin:16px 0}
.am-report-columns.am-rp-charts{grid-template-columns:1.18fr 1fr}
.am-report-box{
  position:relative;overflow:hidden;min-width:0;display:flex;flex-direction:column;
  background:var(--rp-card);border:1px solid var(--rp-border);
  border-radius:var(--rp-radius);padding:20px 22px;
  box-shadow:inset 0 1px 0 var(--rp-highlight)
}
.am-report-caption{justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:10px;min-height:36px;margin-bottom:16px}
.am-rp-box-kicker{display:block;font-size:10.5px;font-weight:700;letter-spacing:.09em;color:var(--sub);margin-bottom:2px}
.am-report-caption h2{font-size:18px;font-weight:720;letter-spacing:-.022em;color:var(--ink);display:flex;align-items:center;gap:8px}
.am-rp-count{font-size:12px;font-weight:600;padding:2px 9px;border-radius:999px;background:var(--soft);color:var(--sub)}
.am-report-box small,.am-stat-song>span{color:var(--sub);font-size:12px}
.am-rp-pill-note{padding:4px 10px;border-radius:999px;background:var(--soft);color:var(--ink-soft)!important;font-weight:550}
.am-rp-footnote{display:block;margin-top:8px}

/* Top Songs / Top Artists List */
.am-rank-list{display:flex;flex-direction:column;gap:4px}
.am-rank-row{min-height:58px;gap:12px;padding:7px 10px;border-radius:12px;transition:background .15s ease;position:relative}
.am-rank-row:not(.is-first):not(:last-child):after{content:"";position:absolute;left:76px;right:10px;bottom:-2px;height:1px;background:var(--line)}
.am-rank-row:hover{background:var(--soft)}
.am-rank-row.is-first{
  padding:11px 12px;margin-bottom:4px;
  background:linear-gradient(135deg,color-mix(in srgb,var(--accent) 13%,transparent),color-mix(in srgb,var(--accent) 4%,transparent));
  border:1px solid color-mix(in srgb,var(--accent) 22%,transparent)
}
.am-rank-pos{
  width:22px;height:22px;border-radius:7px;flex:none;
  display:grid;place-items:center;font-style:normal;font-size:12.5px;font-weight:700;color:var(--sub)
}
.am-rank-row.is-first .am-rank-pos{background:var(--accent);color:#fff;font-size:12px;box-shadow:0 3px 10px color-mix(in srgb,var(--accent) 36%,transparent)}
.am-rank-name{flex:1;min-width:0}
.am-rank-name strong,.am-rank-name small{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.am-rank-name strong{font-size:14px;font-weight:620;color:var(--ink);letter-spacing:-.01em}
.am-rank-row.is-first .am-rank-name strong{font-size:15px;font-weight:700}
.am-rank-name small{margin-top:2px;color:var(--sub);font-size:12px}
.am-rank-bar{display:block;height:3px;margin-top:7px;border-radius:999px;background:var(--soft);overflow:hidden}
.am-rank-bar i{display:block;height:100%;border-radius:999px;background:linear-gradient(90deg,color-mix(in srgb,var(--accent) 65%,transparent),var(--accent))}
.am-rank-stat{display:flex;flex-direction:column;align-items:flex-end;gap:2px;flex:none;text-align:right}
.am-rank-stat span{color:var(--ink-soft);font-size:12.5px;font-weight:600}
.am-rank-stat small{color:var(--sub);font-size:11px}

/* Calendar & Monthly Replay Cards */
.am-report-legend{font-size:11px;color:var(--sub);gap:4px}
.am-report-legend i{width:11px;height:11px;border-radius:3.5px}
.am-report-grid{display:grid;grid-template-columns:repeat(7,1fr);gap:6px}
.am-report-grid.year{grid-template-columns:repeat(4,1fr);gap:8px}
.am-report-grid>span{font-size:11.5px;font-weight:600;text-align:center;color:var(--sub);padding-bottom:4px}
.am-report-grid button{
  position:relative;border-radius:10px;height:clamp(34px,4.3vh,44px);
  font-size:12.5px;font-weight:600;padding:0;color:var(--ink);
  transition:transform .14s ease,box-shadow .16s ease,background .15s ease
}
.am-report [data-heat="0"]{background:var(--soft);color:var(--sub)}
.am-report [data-heat="1"]{background:color-mix(in srgb,var(--accent) 18%,transparent);color:var(--ink)}
.am-report [data-heat="2"]{background:color-mix(in srgb,var(--accent) 38%,transparent);color:var(--ink)}
.am-report [data-heat="3"]{background:color-mix(in srgb,var(--accent) 68%,transparent);color:#fff}
.am-report [data-heat="4"]{background:var(--accent);color:#fff}
.am-report-grid button[aria-current]::after{content:"";position:absolute;bottom:4px;left:calc(50% - 2px);width:4px;height:4px;border-radius:50%;background:currentColor}
.am-report-grid button:disabled{opacity:.32}
.am-report-grid button:enabled:hover{transform:translateY(-1px);box-shadow:0 0 0 1.5px var(--accent)}
.am-report-grid button[aria-pressed=true]{box-shadow:0 0 0 2px var(--ink),0 4px 12px rgba(0,0,0,.18)}

.am-report-grid.year .am-rp-month-card{
  height:72px;padding:10px 11px;border-radius:12px;
  display:flex;flex-direction:column;align-items:flex-start;justify-content:space-between;gap:2px;
  text-align:left;background:var(--soft);color:var(--ink);border:1px solid var(--rp-border)
}
.am-report-grid.year .am-rp-month-card[data-heat="1"]{background:color-mix(in srgb,var(--accent) 10%,var(--soft))}
.am-report-grid.year .am-rp-month-card[data-heat="2"]{background:color-mix(in srgb,var(--accent) 20%,var(--soft))}
.am-report-grid.year .am-rp-month-card[data-heat="3"]{background:color-mix(in srgb,var(--accent) 34%,var(--soft))}
.am-report-grid.year .am-rp-month-card[data-heat="4"]{background:linear-gradient(140deg,color-mix(in srgb,var(--accent) 82%,#1a1a22),var(--accent));color:#fff;border-color:transparent}
.am-rp-month-num{font-size:11.5px;font-weight:650;opacity:.76}
.am-rp-month-val{font-size:13.5px;font-weight:700;letter-spacing:-.02em}
.am-rp-month-bar{width:100%;height:3px;border-radius:999px;background:rgba(128,128,136,.2);overflow:hidden}
.am-rp-month-bar i{display:block;height:100%;border-radius:999px;background:var(--accent)}
.am-report-grid.year .am-rp-month-card[data-heat="4"] .am-rp-month-bar{background:rgba(255,255,255,.26)}
.am-report-grid.year .am-rp-month-card[data-heat="4"] .am-rp-month-bar i{background:#fff}

/* Smooth Trend & Screen Time Hour Bars */
.am-report-box .am-trend{width:100%;height:122px;display:block;color:var(--accent);overflow:visible}
.am-trend-dot{fill:currentColor;opacity:.85;transition:r .15s ease}
.am-trend-dot:hover{opacity:1;stroke:currentColor;stroke-width:4}
.am-trend-peak{fill:currentColor;stroke:var(--rp-card);stroke-width:2}
.am-trend-halo{fill:currentColor;opacity:.2}
.am-ticks,.am-hour-ticks{color:var(--sub);font-size:11px;font-weight:500;display:flex;justify-content:space-between;position:relative;height:18px;margin-top:4px}
.am-ticks{margin:4px 10px 0}
.am-ticks span{position:absolute;transform:translateX(-50%)}

.am-hour-bars{display:flex;align-items:flex-end;height:122px;gap:5px;padding:8px 2px 4px}
.am-hour-bars div{flex:1;height:100%;display:flex;align-items:flex-end}
.am-hour-bars i{width:100%;border-radius:999px;background:color-mix(in srgb,var(--accent) 44%,transparent);transition:filter .15s ease,transform .15s ease,background .15s ease}
.am-hour-bars i.is-empty{background:var(--soft-strong)}
.am-hour-bars i.is-peak{background:var(--accent);box-shadow:0 0 14px color-mix(in srgb,var(--accent) 42%,transparent)}
.am-hour-bars div:hover i{background:var(--accent);transform:scaleY(1.04)}

.am-report-hint{color:var(--sub);font-size:12px;margin:auto 0 0;padding-top:14px}

/* Song Details Table (Apple Music Tracklist) */
.am-track-stats,.am-memories{margin:16px 0}
.am-stat-song{
  display:grid;grid-template-columns:minmax(0,2.2fr) .75fr 1fr 1.3fr;
  align-items:center;padding:10px 10px;border-radius:10px;gap:12px;position:relative
}
.am-stat-song:not(.is-head):not(:last-of-type):after{content:"";position:absolute;left:76px;right:10px;bottom:0;height:1px;background:var(--line)}
.am-stat-song:not(.is-head):hover{background:var(--soft)}
.am-stat-song.is-head{padding:4px 10px 10px;border-bottom:1px solid var(--line);border-radius:0;font-weight:600}
.am-stat-main{display:flex;align-items:center;gap:12px;min-width:0}
.am-stat-idx{width:20px;text-align:center;font-style:normal;font-size:12.5px;font-weight:600;color:var(--sub);flex:none}
.am-stat-meta{min-width:0;flex:1}
.am-stat-meta strong,.am-stat-meta small{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.am-stat-meta strong{font-size:13.5px;font-weight:600;color:var(--ink)}
.am-stat-meta small{margin-top:2px;color:var(--sub);font-size:12px}
.am-stat-plays,.am-stat-dur{font-weight:550;color:var(--ink-soft)!important}

/* Milestones & Memories */
.am-awards{display:grid;gap:14px;grid-template-columns:repeat(3,1fr)}
.am-award{
  display:flex;align-items:center;gap:16px;padding:18px;
  border-radius:calc(var(--radius,10px) + 6px);
  background:var(--soft);border:1px solid var(--rp-border)
}
.am-award-ring{position:relative;width:64px;height:64px;flex:none;display:grid;place-items:center}
.am-award-ring svg{width:64px;height:64px;transform:rotate(-90deg)}
.am-ring-bg{fill:none;stroke:var(--soft-strong);stroke-width:5.5}
.am-ring-fg{fill:none;stroke:var(--ring-color,var(--accent));stroke-width:5.5;stroke-linecap:round;transition:stroke-dashoffset .5s ease}
.am-ring-icon{position:absolute;display:grid;place-items:center;color:var(--ring-color,var(--accent))}
.am-ring-icon svg{width:22px;height:22px;transform:none}
.am-award-body{min-width:0;flex:1}
.am-award-label{display:block;font-size:12.5px;font-weight:600;color:var(--ink-soft)}
.am-award strong{display:block;font-size:24px;line-height:1.18;letter-spacing:-.03em;margin:4px 0 6px;color:var(--ink)}
.am-award-meta{display:flex;flex-wrap:wrap;align-items:center;gap:6px;font-size:11.5px;color:var(--sub)}
.am-award-badge{padding:2px 8px;border-radius:999px;background:color-mix(in srgb,var(--ring-color,var(--accent)) 16%,transparent);color:var(--ring-color,var(--accent));font-weight:650}

.am-memory-feature{isolation:isolate}
.am-memory-blur{position:absolute;inset:0;z-index:-1;pointer-events:none;overflow:hidden;opacity:.16}
.am.dark .am-memory-blur{opacity:.24}
.am-memory-blur img{width:100%;height:100%;object-fit:cover;filter:blur(46px) saturate(180%);transform:scale(1.16)}
.am-memory-hero{display:flex;align-items:center;gap:18px;margin-top:4px}
.am-memory-hero-info{min-width:0;flex:1}
.am-memory-hero-info h3{margin:0;font-size:19px;font-weight:720;line-height:1.25;letter-spacing:-.02em;color:var(--ink);display:block;overflow-wrap:anywhere}
.am-memory-artist{margin:4px 0 12px;font-size:13.5px;color:var(--ink-soft)}
.am-memory-tags{display:flex;flex-wrap:wrap;gap:8px}
.am-memory-tags span{font-size:12px;font-weight:550;padding:4px 10px;border-radius:999px;background:var(--soft);color:var(--ink-soft)}

.am-memory-list{display:flex;flex-direction:column;gap:8px}
.am-memory-song{display:flex;align-items:center;gap:12px;padding:6px 8px;border-radius:10px}
.am-memory-song:hover{background:var(--soft)}
.am-memory-song-meta{min-width:0;flex:1}
.am-memory-song-meta b,.am-memory-song-meta small{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.am-memory-song-meta b{font-size:13.5px;font-weight:600;color:var(--ink)}
.am-memory-song-meta small{font-size:12px;color:var(--sub);margin-top:1px}
.am-memory-dur{font-size:12px;font-weight:600;color:var(--sub);flex:none}

/* Footer & Dialogs */
.am-report-bottom{display:flex;justify-content:space-between;align-items:center;gap:12px;margin-top:14px;padding:0 2px;color:var(--sub);font-size:12px}
.am-report-bottom button{height:28px;padding:0 11px;border-radius:8px;color:var(--sub);font-size:12px;flex:none}
.am-report-bottom button:enabled:hover{color:#e83049;background:rgba(232,48,73,.1)}

dialog.am-poster-dialog{width:calc(min(400px,76vw,58vh) + 32px);max-width:92vw;padding:16px;border-radius:20px}
dialog.am-poster-dialog canvas{width:min(400px,76vw,58vh);height:auto;display:block;border-radius:14px;margin-bottom:14px;box-shadow:0 10px 28px rgba(0,0,0,.28)}
dialog.am-poster-dialog .am-dialog-actions,dialog.am-confirm-dialog .am-dialog-actions{display:flex;align-items:center;justify-content:flex-end;gap:10px;margin-top:14px}
dialog.am-poster-dialog .am-dialog-actions button,dialog.am-confirm-dialog .am-dialog-actions button{width:auto;padding:8px 16px;border-radius:999px;background:var(--soft);font-size:13px;font-weight:600;color:var(--ink)}
dialog.am-poster-dialog .am-dialog-actions a{display:inline-flex;align-items:center;justify-content:center;padding:8px 18px;border-radius:999px;background:var(--accent);color:#fff;font-size:13px;font-weight:600;text-decoration:none}
dialog.am-poster-dialog .am-dialog-actions a:hover{filter:brightness(1.08)}
dialog.am-confirm-dialog{width:min(380px,90vw);padding:20px 22px;border-radius:18px}
dialog.am-confirm-dialog h2{font-size:17px;margin-bottom:8px;color:var(--ink)}
dialog.am-confirm-dialog p{font-size:13px;line-height:1.6;color:var(--sub)}
dialog.am-confirm-dialog .am-danger{background:#e83049;color:#fff}
dialog.am-confirm-dialog .am-danger:enabled:hover{background:#e83049;filter:brightness(1.08)}

/* Narrow stage docking & responsive */
.on-stage:not(.immersive) .am-report-summary{grid-template-columns:1fr;gap:18px}
.on-stage:not(.immersive) .am-report-columns,.on-stage:not(.immersive) .am-awards{grid-template-columns:1fr}
@media(max-width:1050px){
  .am-report-summary{grid-template-columns:1fr;gap:18px}
  .am-report-columns,.am-report-columns.am-rp-charts{grid-template-columns:1fr}
  .am-awards{grid-template-columns:1fr}
}
@media(max-width:820px){
  .am-stat-song{grid-template-columns:1fr auto}
  .am-stat-song.is-head,.am-stat-when{display:none}
  .am-stat-plays{display:none}
  .am-report-summary{padding:20px 20px}
  .am-report-box{padding:16px 16px}
  .am-report-grid.year{grid-template-columns:repeat(3,1fr)}
  .am-memory-hero{flex-direction:column;align-items:flex-start}
}
`;
