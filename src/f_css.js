// The fonts' @font-face rules (FONT_CSS) are added by build.sh from fonts/, so nothing loads from outside.

const CSS = `
#${PANEL_ID}, .rp-modal-bg, #${FLOAT_ID}, .rp-ac{
  --paper:#F5F6F3; --sheet:#FDFDFB; --sheet-alt:#F1F2F0; --month-alt:#EDEFF5; --ink:#1C2230; --ink-2:#556072; --ink-3:#8A93A2;
  --rule:#DCE0E6; --wkline:#AEB5C2; --dayline:rgba(28,34,48,.165); --mline:#5F687A; --wm:rgba(28,34,48,.03); --dline:rgba(28,34,48,.02); --wm-mon:rgba(28,34,48,.28);
  --chip-hover:#FFFFFF; --accent:#2D4CC2; --accent-soft:rgba(45,76,194,.10); --hl:rgba(255,212,59,.42);
  --warn:#B4452C; --warn-soft:rgba(180,69,44,.10); --amber:#9A6A12; --amber-soft:rgba(232,170,40,.16);
  --shadow:0 10px 30px rgba(28,34,48,.12); --gut:132px;
  --display:"Big Shoulders Display","Arial Narrow","Roboto Condensed",sans-serif;
  --body:"Instrument Sans",ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif;
}
/* Dark: the surfaces stay close together (the glassy look); the text is what's tuned to read on ordinary external
   monitors as well as Retina screens: muted text ~5.5:1, like GitHub's dark theme. */
@media (prefers-color-scheme: dark){
  #${PANEL_ID}, .rp-modal-bg, #${FLOAT_ID}, .rp-ac{
    --paper:#101318; --sheet:#161A21; --sheet-alt:#191E26; --month-alt:#1C2331; --ink:#EDEFF4; --ink-2:#B9C0CC; --ink-3:#8E97A6;
    --rule:#2D333E; --wkline:#4E5665; --dayline:rgba(230,232,238,.185); --mline:#8E97A7; --wm:rgba(230,232,238,.035); --dline:rgba(230,232,238,.022); --wm-mon:rgba(230,232,238,.30);
    --chip-hover:#1F242D; --accent:#93A6FF; --accent-soft:rgba(147,166,255,.14); --hl:rgba(255,205,60,.28);
    --warn:#F08C74; --warn-soft:rgba(240,140,116,.12); --amber:#E8B85A; --amber-soft:rgba(232,184,90,.14); --shadow:0 10px 30px rgba(0,0,0,.45);
  }
}
#${PANEL_ID}{position:fixed;inset:0;z-index:20;background:rgba(16,19,24,.38);display:flex;align-items:center;justify-content:center;outline:none}
#${PANEL_ID} *{box-sizing:border-box}
#${PANEL_ID} .rp-panel{background:var(--paper);color:var(--ink);font-family:var(--body);font-size:14px;line-height:1.4;width:min(1440px,96vw);height:92vh;border-radius:12px;box-shadow:var(--shadow);display:flex;flex-direction:column;overflow:hidden}
:where(#${PANEL_ID}) button{font:inherit;color:inherit}
#${PANEL_ID} :focus-visible{outline:2px solid var(--accent);outline-offset:2px}
#${PANEL_ID} .rp-add:focus-visible{outline:none}
#${PANEL_ID} :is(textarea.rp-add,textarea.rp-madd,textarea.rp-noteadd){display:block;resize:none;overflow:hidden;margin-left:0;margin-right:0;overflow-wrap:anywhere}
#${PANEL_ID} :is(.rp-add,.rp-madd,.rp-noteadd):placeholder-shown{white-space:nowrap;text-overflow:ellipsis}

/* header */
.rp-header{display:flex;flex-direction:column;align-items:stretch;gap:10px;padding:14px 22px 12px;border-bottom:1px solid var(--rule)}
/* Not your own work (someone else's plan, your team, everyone's tasks): a colored header, so you never lose track.
 * Three colors make it: the band, its accent and its text. */
#${PANEL_ID} .rp-panel.rp-notmine{--nm-band:#24483A;--nm:#74BE95;--nm-ink:#FFFFFF;--paper:color-mix(in srgb,var(--nm) 11%,#F8F8F6)}
@media (prefers-color-scheme: dark){ #${PANEL_ID} .rp-panel.rp-notmine{--paper:color-mix(in srgb,var(--nm) 7%,#101318)} }
.rp-notmine>.rp-header{background:var(--nm-band);border-bottom:3px solid var(--nm)}
.rp-notmine>.rp-header .rp-big{color:var(--nm-ink)}
.rp-notmine>.rp-header :is(.rp-big span,.rp-brand){color:color-mix(in srgb,var(--nm-ink) 68%,var(--nm-band))}
.rp-notmine>.rp-header .rp-runbar{background:#FBF1DA;color:#8A5E0E}
.rp-notmine>.rp-header .rp-runtext{color:#1C2230}
.rp-notmine>.rp-header .rp-pill:disabled{opacity:.6}
.rp-notmine>.rp-header .rp-controls>.rp-pill.rp-dueon{background:#FBEDE9;color:#A23A22;border-color:#E9B7AA}
.rp-notmine>.rp-header .rp-controls>.rp-pill.rp-primary{background:color-mix(in srgb,var(--nm) 60%,#fff);color:#1B1D28;border-color:transparent}
.rp-hrow{display:flex;align-items:center;gap:20px;height:56px;min-width:0}
.rp-hrow .rp-titles{flex:1;min-width:0}
.rp-hrow .rp-big{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.rp-titles{display:flex;flex-direction:column;gap:2px;margin-right:auto;min-width:0}
.rp-brand{font-size:11px;font-weight:600;letter-spacing:.14em;text-transform:uppercase;color:var(--ink-3)}
.rp-big{font-family:var(--display);font-weight:700;font-size:40px;line-height:.95;letter-spacing:.01em;margin:0;color:var(--ink)}
.rp-big span{color:var(--ink-3);font-weight:500}
.rp-controls{display:flex;align-items:center;gap:8px;flex-wrap:nowrap;min-height:40px}
.rp-viewtabs{flex:none}
.rp-controls > *{flex-shrink:0}
.rp-controls .rp-cspace{flex:1 1 0;min-width:0}
.rp-controls.rp-tight1 > :not(.rp-viewtabs) .rp-tl,.rp-controls.rp-tight2 .rp-tl2{display:none}
.rp-controls.rp-tight3{gap:5px}
.rp-controls.rp-tight3 > :not(.rp-viewtabs) .rp-pill:not(.rp-icon),.rp-controls.rp-tight3 > .rp-pill:not(.rp-icon){padding-left:8px;padding-right:8px}
.rp-controls.rp-tight3 > .rp-seg:not(.rp-viewtabs){margin-right:2px}
.rp-controls.rp-tight4{flex-wrap:wrap;row-gap:6px}
.rp-controls.rp-tight4 .rp-cspace{display:none}
.rp-seg{display:inline-flex;gap:2px;padding:2px;border:1px solid var(--rule);border-radius:999px;background:var(--sheet);margin-right:6px}
.rp-seg .rp-pill{border-color:transparent;background:transparent}
.rp-seg .rp-pill.rp-on{background:var(--ink);color:var(--paper)}
.rp-pill{border:1px solid var(--rule);background:var(--sheet);padding:6px 12px;border-radius:999px;cursor:pointer;font-size:13px;font-weight:500;white-space:nowrap}
.rp-pill:hover{border-color:var(--ink-3)}
.rp-pill.rp-primary{background:var(--ink);color:var(--paper);border-color:var(--ink)}
.rp-pill.rp-icon{width:32px;padding:6px 0;text-align:center}
.rp-pill.rp-tiny{padding:2px 9px;font-size:11.5px}
.rp-runbar{display:flex;align-items:center;gap:8px;max-width:420px;padding:5px 6px 5px 12px;border-radius:999px;background:var(--amber-soft);color:var(--amber);font-size:13px;font-weight:500}
.rp-runtext{overflow:hidden;white-space:nowrap;text-overflow:ellipsis;color:var(--ink);min-width:0}
/* Only the task's name gives way when it's long, never the time or Stop. */
.rp-runbar>:not(.rp-runtext),#${FLOAT_ID}>:not(.rp-runtext){flex:none;white-space:nowrap}
.rp-dot{width:8px;height:8px;border-radius:50%;background:var(--amber);flex:none;animation:rp-pulse 1.6s infinite}
@keyframes rp-pulse{50%{opacity:.35}}
.rp-link{background:none;border:none;color:var(--accent);cursor:pointer;padding:0;font-size:13px}
.rp-link:hover{text-decoration:underline}

/* layout */
.rp-body{flex:1;min-height:0;display:flex}
.rp-cols{display:flex;flex:1;min-height:0;min-width:0}
.rp-left{width:320px;flex:none;border-right:1px solid var(--rule);padding:14px 14px 0;display:flex;flex-direction:column;min-height:0;background:var(--paper)}
.rp-right{flex:1;min-width:0;padding:14px 22px}
.rp-single{flex:1;min-width:0;padding:14px 22px 0;display:flex;flex-direction:column;min-height:0}
.rp-scroll{overflow:auto;min-height:0;flex:1}
.rp-single.rp-scroll>*{flex-shrink:0} /* scrolls; never squeezes what's in it to fit a short window */
.rp-colhead{font-size:10.5px;font-weight:600;letter-spacing:.12em;text-transform:uppercase;color:var(--ink-3);margin:0 0 8px}
.rp-colhead.rp-sub{margin-top:16px}

/* tools */
.rp-tools{display:flex;gap:8px;align-items:center;margin-bottom:10px;flex-wrap:wrap}
.rp-filter{flex:1;min-width:140px;font:inherit;font-size:13px;color:var(--ink);background:var(--sheet);border:1px solid var(--rule);border-radius:999px;padding:6px 12px}
.rp-filter:focus{outline:none;border-color:var(--accent)}
.rp-toggle{display:inline-flex;align-items:center;gap:5px;font-size:12.5px;color:var(--ink-2);cursor:pointer;user-select:none}
.rp-toggle input{accent-color:var(--accent)}
.rp-sidefoot{flex:none;padding:10px 2px 12px;border-top:1px solid var(--rule)}
.rp-count{font-size:11px;font-weight:500;color:var(--ink-3);font-variant-numeric:tabular-nums}
.rp-empty{color:var(--ink-3);font-size:12.5px;padding:4px 6px}

/* task rows */
.rp-card{display:flex;align-items:flex-start;gap:9px;padding:4px 6px;border-radius:6px;border:1px solid transparent;cursor:grab;min-width:0;position:relative}
.rp-card[draggable="false"]{cursor:default;user-select:none}
.rp-card:hover{border-color:var(--rule);background:var(--chip-hover)}
.rp-card.rp-dragging{opacity:.4}
.rp-tiltwrap{position:fixed;top:-2000px;left:0;padding:16px;pointer-events:none;z-index:-1}
.rp-tiltwrap .rp-tilted{transform:rotate(-2deg);background:var(--sheet);border:1px solid var(--rule);border-radius:7px;box-shadow:0 2px 4px rgba(28,34,48,.18),0 1px 1px rgba(28,34,48,.12);opacity:1;max-height:220px;overflow:hidden}
.rp-tiltwrap .rp-tilted .rp-actions{display:none}
.rp-check{appearance:none;-webkit-appearance:none;flex:none;width:15px;height:15px;margin:2px 0 0;border:1.5px solid var(--ink-3);border-radius:4px;background:var(--sheet);cursor:pointer;display:grid;place-content:center}
.rp-check:checked{background:var(--accent);border-color:var(--accent)}
.rp-check:checked::after{content:"";width:7px;height:4px;border:2px solid var(--paper);border-top:0;border-right:0;transform:translateY(-1px) rotate(-45deg)}
.rp-main{flex:1;min-width:0}
.rp-ac{position:fixed;z-index:100000;min-width:200px;max-width:320px;background:var(--sheet);border:1px solid var(--rule);border-radius:8px;box-shadow:0 6px 20px rgba(28,34,48,.16);padding:4px;font-family:var(--body);font-size:13px;color:var(--ink);display:flex;flex-direction:column}
.rp-acitem{display:flex;align-items:center;gap:8px;border:none;background:none;font:inherit;color:inherit;text-align:left;padding:5px 8px;border-radius:6px;cursor:pointer}
.rp-acitem.rp-on{background:var(--accent-soft)}
.rp-acchoose{border-top:1px solid var(--rule)!important;border-radius:0 0 6px 6px!important;color:var(--accent);font-size:12.5px}
.rp-tagcands{max-height:260px;overflow:auto;margin:10px 0 14px}
.rp-cand .rp-noteline{color:var(--ink);font-size:14px}
.rp-noteline small{display:block;color:var(--ink-3);font-size:12px}
.rp-acitem .rp-tagchip{margin-left:0;cursor:pointer}
.rp-acitem small{margin-left:auto;color:var(--ink-3);font-size:11px}
.rp-ac.rp-acwide{max-width:none}
.rp-achead{font-size:11.5px;color:var(--ink-3);padding:4px 8px 6px;border-bottom:1px solid var(--rule);margin:-4px -4px 4px;white-space:nowrap}
.rp-achead b{color:var(--ink);font-weight:700;margin-right:2px}
.rp-acfoot{font-size:11px;line-height:20px;color:var(--ink-3);padding:5px 8px 2px;border-top:1px solid var(--rule);margin:4px -4px 0;max-width:300px}
.rp-acwide .rp-acfoot{max-width:none;white-space:nowrap}
.rp-acfoot .rp-key{margin:0 1px}
.rp-acsep{height:1px;background:var(--rule);margin:3px 6px}
.rp-accols{display:flex;align-items:flex-start}
.rp-accol{display:flex;flex-direction:column;width:180px;padding-right:4px}
.rp-accol + .rp-accol{border-left:1px solid var(--rule);padding-left:4px}
.rp-acitem .rp-aclab{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.rp-acitem.rp-path{background:var(--chip-hover)}
.rp-ac .rp-accal{padding:2px 4px;border:none;background:none;box-shadow:none;margin:0 auto}
.rp-accal .rp-pcrow button.rp-accur{background:var(--ink);color:var(--paper)}
.rp-pcrow.rp-pcnowk{grid-template-columns:repeat(7,26px)}
.rp-tkrow{display:flex;flex-wrap:wrap;align-items:center;gap:4px 6px;margin:2px 8px 6px;font-size:12px;line-height:20px;min-height:20px}
.rp-tk{display:inline-flex;align-items:center}
.rp-tk .rp-tagchip{margin-left:0;cursor:default}
.rp-tkpill{display:inline-flex;align-items:center;gap:4px;font-size:11.5px;font-weight:500;line-height:18px;padding:0 7px;border-radius:999px;background:var(--tbg);color:var(--tink);white-space:nowrap}
.rp-tkpill .rp-ico{width:12px;height:12px}
.rp-tkdim{opacity:.7;font-weight:400}
.rp-tkdue{background:var(--warn-soft);color:var(--warn)}
.rp-tkperson{background:var(--chip-hover);color:var(--ink);padding-left:2px}
.rp-tkperson .rp-av{flex:none}
.rp-tkx{border:none;background:none;color:var(--ink-3);font-size:13px;line-height:1;padding:0 2px;margin-left:1px;cursor:pointer;opacity:0;transition:opacity .1s}
.rp-tk:hover .rp-tkx{opacity:1}
.rp-tknote{background:none;color:var(--ink-2);padding:0 2px}
.rp-tkoff{visibility:hidden}
.rp-tkhint{color:var(--ink-3);letter-spacing:.01em;word-spacing:3px}
.rp-tagchip{display:inline-flex;align-items:center;gap:3px;font:inherit;font-size:11.5px;font-weight:500;line-height:18px;padding:0 7px;margin-left:5px;border:none;border-radius:10px;background:var(--tbg);color:var(--tink);vertical-align:1px;cursor:pointer;text-align:left}
/* All of a tag always shows: one wider than its line or column wraps inside its pill. */
.rp-tagchip{flex:none;max-width:calc(100% - 5px)}
.rp-tagchip .rp-tagico{flex:none}
.rp-tagname{min-width:0;white-space:normal;overflow-wrap:anywhere}
.rp-tagchip:hover{box-shadow:inset 0 0 0 1px var(--tbd)}
.rp-tagico{font-size:11px;line-height:1}
.rp-sttag .rp-tagchip{margin-left:0;max-width:100%}
.rp-tagicorow{align-items:center;gap:8px;margin:2px 0 2px}
.rp-iconhead{margin-top:12px}
.rp-tagicoin{width:190px}
.rp-emojis{display:grid;grid-template-columns:repeat(12,1fr);gap:2px;margin:4px 0 10px}
.rp-emojis button{border:none!important;background:none!important;font-size:18px;line-height:1;padding:5px 0!important;border-radius:6px!important;cursor:pointer}
.rp-emojis button:hover,.rp-emojis button.rp-on{background:var(--accent-soft)!important}
.rp-modal-title .rp-tagchip{font-family:var(--body);font-size:14px;line-height:24px;padding:0 10px;margin-left:6px;vertical-align:4px;cursor:default}
.rp-crumbs{font-size:11px;line-height:15px;color:var(--ink-3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.rp-crumbs i{font-style:normal;opacity:.6;padding:0 4px}
.rp-crumbhead{padding:6px 6px 0}
.rp-crumbgroup > .rp-crumbhead{margin-bottom:4px}
.rp-crumbgroup{margin-bottom:12px}
.rp-crumbgroup > .rp-card{padding-top:2px;padding-bottom:2px}
.rp-hascrumb{flex-wrap:wrap;row-gap:0;align-content:flex-start}
.rp-hascrumb > .rp-crumbs{display:block;flex:0 0 100%;box-sizing:border-box;padding-left:24px;height:15px;margin-bottom:1px}
.rp-proj > .rp-pcrumbs{display:block;font-size:11px;line-height:15px;margin:0;padding:4px 10px 0 32px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.rp-text{overflow-wrap:anywhere;hyphens:auto;min-width:0}
.rp-compact .rp-text{font-size:13px}
.rp-card.rp-done .rp-text{text-decoration:line-through;text-decoration-color:var(--ink-3);color:var(--ink-3)}
.rp-meta{display:flex;flex-wrap:wrap;gap:3px 8px;margin-top:1px;font-size:11px;color:var(--ink-3);font-variant-numeric:tabular-nums}
.rp-page{max-width:240px;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
.rp-chip{white-space:nowrap}
.rp-chip.rp-overdue{color:var(--warn);font-weight:600}
.rp-chip.rp-duetoday{color:var(--amber);font-weight:600}
.rp-chip.rp-plan{color:var(--accent)}
.rp-actions{display:none;gap:2px;position:absolute;right:4px;top:3px;padding:1px 2px;border-radius:6px;background:var(--chip-hover);box-shadow:-10px 0 10px var(--chip-hover)}
.rp-card:hover .rp-actions{display:flex}
.rp-act{border:1px solid transparent;background:none;color:var(--ink-2);padding:1px 6px;border-radius:999px;cursor:pointer;font-size:11.5px;font-weight:500;line-height:1.5}
.rp-act:hover{color:var(--ink);border-color:var(--rule);background:var(--sheet)}
.rp-bulk{margin-left:auto;border-color:var(--rule)}
.rp-timer{flex:none;border:1px solid var(--rule);background:var(--sheet);border-radius:999px;padding:0 9px;height:22px;cursor:pointer;font-size:11px;color:var(--ink-2)}
.rp-timer:hover{border-color:var(--ink-3);color:var(--ink)}
.rp-timer.rp-running{background:var(--amber);border-color:var(--amber);color:var(--paper);font-weight:600}

/* drop zones */
.rp-zone{position:relative}
.rp-zone.rp-over::after{content:"";position:absolute;inset:3px;border:2px dashed var(--accent);border-radius:6px;background:var(--accent-soft);z-index:3;pointer-events:none}
.rp-zone-title{display:flex;align-items:center;gap:6px;font-size:10.5px;font-weight:600;letter-spacing:.12em;text-transform:uppercase;color:var(--ink-3);padding:0 6px 4px}
.rp-flat{margin-bottom:14px}
.rp-ghost{font-size:9.5px;letter-spacing:.08em;color:var(--ink-3);border:1px solid var(--rule);border-radius:999px;padding:0 6px;font-weight:500}

/* master column groups */
.rp-group{margin-bottom:10px}
.rp-group-title{display:flex;align-items:center;gap:6px;font-size:12px;font-weight:600;color:var(--ink-2);cursor:pointer;padding:4px 6px;user-select:none}

/* master board */
.rp-board{flex:1;min-height:0;display:flex;gap:14px;overflow-x:auto;padding-bottom:14px}
.rp-bcol{flex:1 0 250px;max-width:360px;display:flex;flex-direction:column;min-height:0;background:var(--sheet);border:1px solid var(--rule);border-radius:10px;overflow:hidden}
.rp-bhead{display:flex;align-items:baseline;gap:8px;padding:12px 14px 8px;font-family:var(--display);font-weight:700;font-size:22px;letter-spacing:.01em;border-bottom:1px solid var(--rule)}
.rp-bhead .rp-count{font-family:var(--body);font-size:12px}
.rp-bhead .rp-bulk{font-family:var(--body)}
.rp-bcol-overdue .rp-bhead{color:var(--warn)}
.rp-bcol-today .rp-bhead{color:var(--amber)}
.rp-bcol-someday,.rp-bcol-stale{background:var(--sheet-alt)}
.rp-bbody{padding:8px}
.rp-bcol .rp-card{flex-wrap:wrap}
.rp-bcol .rp-actions{position:static;box-shadow:none;background:none;flex-basis:100%;flex-wrap:wrap;padding:2px 0 0 22px}

/* weeks calendar */
.rp-weeks{padding:0 22px 40px;position:relative}
.rp-dow{position:sticky;top:0;z-index:5;display:grid;grid-template-columns:var(--gut) 1fr;background:var(--paper);border-bottom:1px solid var(--rule);padding-top:10px}
.rp-dow-g{display:flex;justify-content:flex-end;align-items:end;padding:0 14px 6px 0}
.rp-dow-plans{font-size:10.5px;font-weight:600;letter-spacing:.12em;text-transform:uppercase;color:var(--ink-3);padding:0 16px 6px;align-self:end}
.rp-wrow{display:grid;grid-template-columns:var(--gut) 1fr}
.rp-wrow .rp-gut{box-shadow:inset 0 1.5px 0 var(--wkline)}
.rp-gut{display:flex;flex-direction:column;align-items:flex-end;gap:5px;padding:10px 14px 10px 0;text-align:right}
.rp-wk{display:flex;align-items:baseline;gap:4px;line-height:1}
.rp-wk small{font-size:10px;font-weight:600;letter-spacing:.12em;text-transform:uppercase;color:var(--ink-3)}
.rp-wk b{font-family:var(--display);font-weight:600;font-size:30px;color:var(--ink-2);font-variant-numeric:tabular-nums}
.rp-strip{display:grid;grid-template-columns:repeat(7,1fr);width:112px;font-size:10px;font-variant-numeric:tabular-nums;color:var(--ink-2);text-align:center}
.rp-strip i{font-style:normal;padding:1px 0;border-radius:3px}
.rp-strip i.rp-o{color:var(--ink-3);opacity:.6}
.rp-strip i.rp-t{background:var(--accent);color:var(--paper);opacity:1}
.rp-dowl{font-size:9.5px;font-weight:600;color:var(--ink-3)}
.rp-nowtag{font-size:10px;font-weight:600;letter-spacing:.08em;text-transform:uppercase;color:var(--accent)}
.rp-current .rp-wk b{color:var(--accent)}
.rp-box{position:relative;min-height:104px;border-inline:1px solid var(--rule);background:var(--sheet)}
.rp-wrow:last-child .rp-box{border-bottom:1px solid var(--rule)}
.rp-current .rp-box::before{content:"";position:absolute;left:-1px;top:0;bottom:0;width:3px;background:var(--accent);z-index:2}
.rp-grid{position:absolute;inset:0;display:grid;grid-template-columns:repeat(7,1fr);pointer-events:none}
.rp-cell{position:relative;background:var(--sheet);box-shadow:inset 0 1.5px 0 var(--wkline);overflow:hidden}
/* Every other month is shaded blue, here and in Months and Days: that alone marks where a month begins, so no line cuts
 * through the text of a week that's in two months. */
.rp-cell.rp-alt{background:var(--month-alt)}
.rp-cell+.rp-cell::before{content:"";position:absolute;left:0;top:0;bottom:0;width:1px;background:repeating-linear-gradient(to bottom,var(--dayline) 0 2px,transparent 2px 6px)}
.rp-wmnum{position:absolute;right:9px;bottom:4px;font-family:var(--display);font-weight:800;font-size:42px;line-height:.8;color:var(--wm);font-variant-numeric:tabular-nums}
.rp-wmmon{position:absolute;right:10px;bottom:48px;font-size:10px;font-weight:600;letter-spacing:.16em;text-transform:uppercase;color:var(--wm-mon)}
.rp-cell.rp-today .rp-wmnum{color:var(--wm-mon);background:linear-gradient(transparent 38%,var(--hl) 38%,var(--hl) 88%,transparent 88%);padding:0 3px}
.rp-tasks{position:relative;z-index:1;display:flex;flex-direction:column;gap:1px;padding:10px 14px 12px;max-width:600px}
/* "+ Add a task" lines: quiet text until you hover the plan or click in (Today's time blocks set the look) */
.rp-add{width:100%;box-sizing:border-box;font:inherit;font-size:13px;color:var(--ink);background:transparent!important;border:none!important;box-shadow:none!important;border-radius:0;padding:4px 8px}
.rp-add::placeholder{color:var(--ink-3);opacity:.55}
.rp-wrow:hover .rp-add::placeholder,.rp-mplan:hover .rp-add::placeholder,.rp-mcard:hover .rp-add::placeholder,.rp-mbar:hover .rp-add::placeholder{opacity:1}
.rp-add:focus{outline:none}
.rp-add:focus::placeholder{opacity:.6}
.rp-mbig{font-family:var(--display);font-weight:800;font-size:34px;line-height:.9;letter-spacing:.02em;text-transform:uppercase;color:var(--ink)}
.rp-gsmall{font-size:10px;font-weight:600;letter-spacing:.12em;text-transform:uppercase;color:var(--ink-3)}
.rp-mnow .rp-mbig{color:var(--accent)}

/* days */
.rp-days{padding:14px 22px}
.rp-dcols{display:flex;gap:10px;min-height:100%}
.rp-dcol{flex:1;min-width:120px;background:var(--sheet);border:1px solid var(--rule);border-radius:10px;padding:0 6px 8px;min-height:100%;position:relative;display:flex;flex-direction:column}
.rp-dcol>*{flex:none}
.rp-dcol.rp-istoday{border-color:var(--accent);box-shadow:inset 0 3px 0 var(--accent)}
.rp-dhead{display:flex;align-items:baseline;gap:6px;padding:10px 6px 8px;cursor:pointer;border-bottom:1px solid var(--rule);margin-bottom:8px}
.rp-ddow{font-size:10.5px;font-weight:600;letter-spacing:.12em;text-transform:uppercase;color:var(--ink-3)}
.rp-dnum{font-family:var(--display);font-weight:800;font-size:34px;line-height:.85;color:var(--ink-2);margin-left:auto;font-variant-numeric:tabular-nums}
.rp-dmon{font-size:10px;font-weight:600;letter-spacing:.12em;text-transform:uppercase;color:var(--ink-3)}
.rp-istoday .rp-dnum{color:var(--ink);background:linear-gradient(transparent 40%,var(--hl) 40%,var(--hl) 90%,transparent 90%);padding:0 3px}
.rp-dhead:hover .rp-ddow{color:var(--accent)}
.rp-section{padding:4px 0 6px;border-radius:6px;min-height:34px}
.rp-section + .rp-section{border-top:1px dashed var(--rule);padding-top:8px}
.rp-section .rp-zone-title{letter-spacing:.04em;text-transform:none;font-size:11.5px;color:var(--ink-2)}

/* today */
.rp-dayright{max-width:860px}
.rp-dayright .rp-section{background:var(--sheet);border:1px solid var(--rule);border-radius:10px;padding:10px 8px 8px;margin-bottom:12px}
.rp-dayright .rp-section + .rp-section{border-top:1px solid var(--rule)}
.rp-dayright .rp-section .rp-zone-title{font-family:var(--display);font-size:19px;font-weight:700;letter-spacing:.01em;color:var(--ink);padding-bottom:6px}
.rp-dayright .rp-text{font-size:14.5px}
.rp-foot{margin:6px 0 20px}

/* miller columns */
.rp-miller{flex:1;min-height:0;display:flex;overflow-x:auto;gap:0;padding-bottom:12px}
.rp-plus{font-size:17px;line-height:1}
.rp-mcol{flex:none;width:320px;display:flex;flex-direction:column;min-height:0;padding:0 16px 0 0;margin-right:16px;border-right:1px solid var(--rule)}
.rp-mcol:last-child{border-right:none}
.rp-unorder{float:right;font-size:11px;line-height:14px;letter-spacing:0;text-transform:none;font-weight:500}
.rp-mcol .rp-colhead{padding:0 4px;min-height:16px;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
.rp-mitem{display:flex;align-items:center;gap:12px;padding:12px 14px;margin-bottom:8px;border-radius:10px;background:var(--sheet);border:1px solid var(--rule);cursor:pointer;font-size:15px;user-select:none;transition:background .1s}
.rp-mitem:hover{border-color:var(--ink-3)}
.rp-mitem .rp-ico{width:20px;height:20px;flex:none;fill:none;stroke:var(--ink-3);stroke-width:1.6;stroke-linejoin:round;stroke-linecap:round}
.rp-mlab{flex:1;min-width:0;overflow-wrap:anywhere}
.rp-mcount{font-size:12px;color:var(--ink-3);font-variant-numeric:tabular-nums}
.rp-chev{width:16px;height:16px;flex:none;fill:none;stroke:var(--ink-3);stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
.rp-mitem.rp-sel{background:var(--accent);border-color:var(--accent);color:var(--paper)}
.rp-mitem.rp-sel .rp-ico,.rp-mitem.rp-sel .rp-chev{stroke:var(--paper)}
.rp-mitem.rp-sel .rp-mcount{color:var(--paper);opacity:.8}
.rp-mcol:not(.rp-active) .rp-mitem.rp-sel{background:var(--accent-soft);border-color:var(--accent);color:var(--ink)}
.rp-mcol:not(.rp-active) .rp-mitem.rp-sel .rp-ico,.rp-mcol:not(.rp-active) .rp-mitem.rp-sel .rp-chev{stroke:var(--accent)}
.rp-mcol:not(.rp-active) .rp-mitem.rp-sel .rp-mcount{color:var(--accent)}
.rp-mitem.rp-over::after{inset:-1px;border-radius:10px}
.rp-mtask{padding:10px 12px;margin-bottom:8px;border-radius:10px;background:var(--sheet);border:1px solid var(--rule);cursor:pointer}
.rp-mtask .rp-text{font-size:14.5px}
.rp-insbefore::before,.rp-insafter::before{content:"";position:absolute;left:0;right:0;height:3px;border-radius:2px;background:var(--accent);pointer-events:none;z-index:3}
.rp-insbefore::before{top:-7px}
.rp-mtask.rp-insbefore:first-child::before{top:-1px} /* above it would be cut off by the scrolling list */
.rp-insafter::before{bottom:-7px}
.rp-gone{display:none}
.rp-saving{opacity:.55;pointer-events:none}
.rp-mtask.rp-sel{border-color:var(--accent);box-shadow:inset 3px 0 0 var(--accent);background:var(--chip-hover)}
.rp-mfoot{display:flex;gap:4px;justify-content:center;padding:4px 0 10px}
.rp-mfoot:has(.rp-madd){display:block}
.rp-madd + .rp-tkrow{margin-top:8px}
.rp-mbtn{display:inline-flex;align-items:center;gap:6px;border:none;background:none;color:var(--ink-3);font-size:13.5px;font-weight:500;padding:6px 10px;border-radius:999px;cursor:pointer}
.rp-mbtn:hover{color:var(--ink);background:var(--sheet)}
.rp-mbtn .rp-ico{width:15px;height:15px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linejoin:round;stroke-linecap:round}
.rp-madd{width:100%;font:inherit;font-size:14px;color:var(--ink);background:var(--sheet);border:1px solid var(--accent);border-radius:10px;padding:10px 12px;outline:none}
.rp-mdetail{width:380px;overflow-y:auto}
.rp-detail{display:block;cursor:default;background:var(--sheet);border:1px solid var(--rule);border-radius:12px;padding:16px 18px}
.rp-detail:hover{background:var(--sheet)}
.rp-dtitle{display:flex;gap:10px;align-items:flex-start;font-family:var(--body);font-weight:600;font-size:17px;line-height:1.35;margin-bottom:12px}
.rp-dtitle .rp-check{margin-top:3px}
.rp-dtitle .rp-dtext{flex:1;min-width:0;overflow-wrap:anywhere}
.rp-dl{display:grid;grid-template-columns:auto 1fr;gap:6px 14px;margin:0 0 14px;font-size:13px}
.rp-dl dt{font-size:10.5px;font-weight:600;letter-spacing:.12em;text-transform:uppercase;color:var(--ink-3);padding-top:2px}
.rp-dl dd{margin:0;color:var(--ink)}
.rp-ndl{margin:4px 0 6px}
.rp-dnotes{min-width:0;overflow-wrap:anywhere}
.rp-dnotes .rp-cline{padding:0 0 3px;font-size:13px}
.rp-dnotes .rp-cdot{margin:7px 3px 0 0}
.rp-dnotes .rp-link{display:block;height:24px}
.rp-dnotes [hidden]{display:none!important}
.rp-clamp{display:-webkit-box;-webkit-box-orient:vertical;overflow:hidden}
.rp-dl dt.rp-dalso{font-size:10.5px;font-weight:400;letter-spacing:0;text-transform:none;padding-top:2px;opacity:.85}
.rp-dplace + .rp-dplace{margin-top:8px}
.rp-dplaces .rp-dwhere{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.rp-dplaces{min-width:0}
.rp-dplaces .rp-cwhen,.rp-ctx .rp-cwhen{color:var(--ink-2);font-weight:600}
.rp-dplaces .rp-sep{opacity:.6;margin:0 1px}
.rp-bref{color:color-mix(in srgb,currentColor 74%,transparent);text-decoration:underline dotted;text-decoration-thickness:1px;text-underline-offset:3px;text-decoration-color:var(--ink-3)}
.rp-dwhere{display:block;max-width:100%;border:none!important;background:none!important;box-shadow:none!important;padding:0;margin:0 0 3px;font:inherit;font-size:12px;color:var(--ink-3);cursor:pointer;text-align:left}
.rp-dwhere:hover{color:var(--accent)}
.rp-dsaid{cursor:pointer!important}
.rp-dnote{cursor:text;border-radius:4px}
.rp-dnote:hover:not(:has(.rp-noteedit)){background:var(--accent-soft)}
.rp-dnote .rp-cline>span:last-child{flex:1;min-width:0}
#${PANEL_ID} .rp-noteedit{flex:1;min-width:0;display:block;box-sizing:border-box;font:inherit;line-height:1.4;color:var(--ink);background:none;border:none;border-radius:0;box-shadow:0 1px 0 var(--accent);padding:0;margin:0;outline:none;resize:none;overflow:hidden}
.rp-dnotes .rp-notebox{min-height:24px;padding:0}
#${PANEL_ID} .rp-noteadd{flex:1;min-width:0;min-height:22px;box-sizing:border-box;font:inherit;line-height:1.4;color:var(--ink);background:none;border:none;border-bottom:1px solid var(--accent);border-radius:0;box-shadow:none;padding:0;outline:none}
.rp-modal .rp-row.rp-nactions{margin-top:24px!important}
.rp-ndays button.rp-on{border-color:var(--accent)!important;color:var(--accent)!important;background:var(--accent-soft)!important}
.rp-ndays button.rp-soft{border-style:dashed!important;border-color:var(--accent)!important;color:var(--accent)!important}
.rp-pcrow .rp-noday{opacity:.45;cursor:default}
.rp-dbtns{display:flex;flex-wrap:wrap;gap:6px}
.rp-hint{font-size:12px;color:var(--ink-3);margin-left:auto}
.rp-seg-sm .rp-pill{padding:4px 12px;font-size:12.5px}
.rp-welcome{max-width:780px;margin:28px auto 40px;display:flex;flex-direction:column;gap:18px;padding:0 20px}
.rp-whead{margin:0;font-family:var(--display);font-weight:800;font-size:40px;line-height:1;color:var(--ink)}
.rp-wlede{margin:6px 0 0;font-size:15px;color:var(--ink-2);max-width:700px;line-height:1.5}
.rp-wsteps{display:flex;flex-direction:column;gap:10px}
.rp-wstep{display:flex;gap:14px;align-items:center;padding:13px 16px;border:1px solid var(--rule);border-radius:10px;background:var(--sheet)}
.rp-wstep .rp-wtext{flex:1;min-width:0;font-size:14px}.rp-wstep .rp-wtext div{color:var(--ink-2);font-size:13px}
.rp-wnum{flex:none;width:28px;height:28px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-weight:600;font-size:13px;background:var(--paper);border:1px solid var(--rule);color:var(--ink)}
.rp-wstep.rp-done .rp-wnum{background:var(--accent);border-color:var(--accent);color:#fff}
.rp-wstep.rp-done b{color:var(--ink-2)}
@media (max-width:700px){.rp-wstep{flex-wrap:wrap;justify-content:flex-end}.rp-wstep .rp-wtext{flex:1 1 calc(100% - 42px)}.rp-wstep{max-width:100%;box-sizing:border-box}.rp-welcome{box-sizing:border-box;max-width:100%}}
.rp-wnotes{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
.rp-wnotes>div{background:var(--sheet);border:1px solid var(--rule);border-radius:10px;padding:12px 14px;font-size:13px;color:var(--ink-2);line-height:1.5}
.rp-wnotes b{color:var(--ink)}
.rp-pagename{font-family:ui-monospace,Menlo,monospace;font-size:12px;background:var(--paper);border:1px solid var(--rule);border-radius:4px;padding:0 5px;white-space:nowrap}
.rp-wfoot{display:flex;align-items:center;gap:12px;font-size:13px;color:var(--ink-3)}
.rp-wfoot .rp-wskip{flex-shrink:0}
.rp-setup2{max-width:1100px;margin:24px auto 40px;padding:0 20px;display:flex;gap:28px;align-items:flex-start}
.rp-setupmain{flex:1;min-width:0;display:flex;flex-direction:column;gap:14px}
.rp-starters{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
.rp-starter{display:flex;flex-direction:column;gap:3px;text-align:left;padding:12px 14px;border:1px solid var(--rule);border-radius:10px;background:var(--sheet);font:inherit;color:var(--ink);cursor:pointer}
.rp-starter small{color:var(--ink-2);font-size:12.5px;line-height:1.4}
.rp-starter.rp-on{border:2px solid var(--accent);padding:11px 13px;background:var(--accent-soft)}
.rp-bringin{background:var(--sheet);border:1px solid var(--rule);border-radius:10px;padding:12px 14px;font-size:13px;color:var(--ink-2)}
.rp-bringin b{color:var(--ink)}
.rp-cands{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px}
.rp-cand{display:inline-flex;gap:6px;align-items:center;border:1px solid var(--rule);border-radius:999px;padding:3px 10px 3px 8px;font-size:13px;color:var(--ink);cursor:pointer}
.rp-cand span{color:var(--ink-3)}
.rp-setupside{flex:0 0 330px;background:var(--sheet);border:1px solid var(--rule);border-radius:10px;padding:14px 16px}
.rp-preview{font-size:13.5px;line-height:1.8;margin:6px 0 8px}
.rp-pvcat,.rp-pvproj{display:flex;align-items:center;gap:7px}
.rp-pvgroup{border:1px dashed transparent;border-radius:8px;padding:2px 6px;margin:0 -6px 2px}
.rp-pvgroup.rp-over{border-color:var(--accent);background:var(--accent-soft)}
.rp-pvmine[draggable]{cursor:grab}
.rp-pvcatname{flex:1;min-width:0;border:1px solid transparent;border-radius:5px;background:transparent;font:inherit;font-weight:600;color:var(--ink);padding:0 4px;margin-left:-4px}
.rp-pvcatname:hover{border-color:var(--rule)}
.rp-pvcatname:focus{outline:none;border-color:var(--accent);background:var(--sheet)}
.rp-pvx{margin-left:auto;border:none;background:none;color:var(--ink-3);font-size:15px;line-height:1;cursor:pointer;padding:0 4px;opacity:0}
.rp-pvcat:hover .rp-pvx,.rp-pvproj:hover .rp-pvx{opacity:1}
.rp-pvx:hover{color:var(--warn)}
.rp-pvadd{margin-top:4px}
.rp-grip{color:var(--ink-3);font-size:11px;margin-left:-14px;width:10px}
.rp-pvproj{padding-left:20px;color:var(--ink-3)}
.rp-pvproj.rp-pvmine{color:var(--ink)}
.rp-sico{display:inline-flex;color:var(--ink-3)}
.rp-sico .rp-ico{width:15px;height:15px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linejoin:round;stroke-linecap:round}
.rp-pvcat .rp-sico{color:var(--ink-2)}
.rp-pvmine .rp-sico{color:var(--accent)}
.rp-setupside .rp-dim{font-size:12.5px;margin:0}
.rp-stweek{display:flex;flex-direction:column;gap:12px;margin:0 0 12px;padding:16px 18px;background:var(--sheet);border:1px solid var(--rule);border-radius:12px;font-size:13.5px}
.rp-stweek>div:first-child span{color:var(--ink-2)}
.rp-stopts{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}
.rp-stmini{display:grid;grid-template-columns:repeat(5,1fr);gap:3px;height:84px;margin-top:6px}
.rp-stmini>div{display:flex;flex-direction:column;gap:2px;height:100%}
.rp-stmini i{display:block;min-height:3px;border-radius:3px;background:var(--tbg,var(--paper));border:1px solid var(--tbd,var(--rule))}
.rp-stnone{cursor:default}
.rp-stnone .rp-stsecs{margin-top:8px;width:100%;box-sizing:border-box}
.rp-stnone .rp-pill{align-self:flex-start;margin-top:6px}
.rp-stfoot{display:flex;align-items:center;gap:12px;font-size:12.5px;color:var(--ink-2)}
.rp-keys{display:grid;grid-template-columns:auto 1fr;gap:8px 14px;align-items:center;margin:8px 0 14px;font-size:13px}
.rp-keys .rp-cap{position:static;opacity:1;display:inline-block;margin-right:3px;font-size:11px;padding:2px 5px}
.rp-addrow{display:flex;gap:8px}
.rp-addrow .rp-addblock{flex:1}
.rp-addrow:has(.rp-addday){display:flow-root}
.rp-addrow .rp-addday{margin:2px 0 12px;padding:10px 14px;border:1px solid var(--rule)!important;border-radius:10px;background:var(--sheet)!important;font-size:13.5px}
.rp-addrow .rp-addday + .rp-tkrow{margin:-6px 14px 12px}
.rp-addday:focus{border-color:var(--accent)!important;box-shadow:0 0 0 1px var(--accent)!important}
.rp-unfiled{display:flex;align-items:center;gap:12px;max-width:760px;box-sizing:border-box;margin:0 0 10px;padding:10px 14px;border-radius:10px;background:var(--amber-soft);border:1px solid color-mix(in srgb, var(--amber) 40%, transparent);font-size:13.5px;color:var(--ink)}
.rp-unfiled>span{flex:1;min-width:0}
.rp-setup{max-width:620px;margin:40px auto;background:var(--sheet);border:1px solid var(--rule);border-radius:12px;padding:22px 26px;line-height:1.55}
.rp-setup .rp-primary,.rp-row .rp-primary{background:var(--ink);color:var(--paper);border:1px solid var(--ink);padding:7px 16px;border-radius:999px;cursor:pointer;font:inherit}
.rp-crumbs{font-size:12.5px;color:var(--ink-3);margin:0 2px 8px;display:flex;flex-wrap:wrap;gap:4px;align-items:center}
.rp-crumb{cursor:pointer;color:var(--accent)}
.rp-crumb:last-child{color:var(--ink);font-weight:600;cursor:default}
.rp-left .rp-mitem{padding:8px 10px;margin-bottom:6px;font-size:13.5px}
.rp-left .rp-mitem .rp-ico{width:16px;height:16px}
.rp-sub-gap{height:8px}
.rp-nodelist{display:flex;flex-direction:column;max-height:60vh;overflow:auto;min-width:320px}
.rp-nodepick{display:flex;align-items:center;gap:8px;border:none;background:none;text-align:left;padding:7px 12px;border-radius:8px;cursor:pointer;font:inherit;color:var(--ink)}
.rp-nodepick:hover{background:var(--accent-soft)}
.rp-nodepick .rp-ico{width:16px;height:16px;fill:none;stroke:var(--ink-3);stroke-width:1.6;stroke-linejoin:round;stroke-linecap:round}


/* v0.4 additions */
.rp-topbtn svg{display:block}
.rp-left{width:340px}
.rp-sidetabs{display:flex;flex-wrap:nowrap;gap:0;margin:0 0 12px;align-self:flex-start;max-width:100%;box-sizing:border-box;overflow-x:auto;scrollbar-width:none}
.rp-sidetabs::-webkit-scrollbar{display:none}
.rp-sidetabs .rp-pill{padding:4px 8px;flex:0 0 auto;white-space:nowrap;font-size:12px}
.rp-sidetabs .rp-tabcount{margin-left:3px}
.rp-hintline{font-size:11.5px;color:var(--ink-3);margin:0 4px 8px}
.rp-group-title .rp-gchev{display:inline-flex;transition:transform .12s}
.rp-gchev .rp-chev{width:13px;height:13px}
.rp-gchev.rp-down,.rp-tog.rp-down{transform:rotate(90deg)}
.rp-gbody{padding-left:4px}
.rp-tog{border:none;background:none;padding:0;width:18px;height:18px;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;flex:none;transition:transform .12s}
.rp-tog .rp-chev{width:13px;height:13px}
.rp-trow{display:flex;align-items:center;gap:7px;padding:6px 8px;border-radius:8px;cursor:grab;font-size:13.5px;font-weight:500;user-select:none}
.rp-trow:hover{background:var(--sheet)}
.rp-trow .rp-ico{width:16px;height:16px;flex:none;fill:none;stroke:var(--ink-3);stroke-width:1.6;stroke-linejoin:round;stroke-linecap:round}
.rp-tbody{margin-left:18px;border-left:1px solid var(--rule);padding-left:6px;margin-bottom:4px}
.rp-plabel{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.rp-proj{border:1px solid var(--rule);border-radius:8px;background:var(--sheet);margin:2px 0 4px;cursor:grab}
.rp-phead{display:flex;align-items:center;gap:7px;padding:5px 8px;font-size:13px;font-weight:600}
.rp-phead .rp-ico{width:15px;height:15px;flex:none;fill:none;stroke:var(--accent);stroke-width:1.8;stroke-linejoin:round;stroke-linecap:round}
.rp-proj.rp-open .rp-tog{transform:rotate(90deg)}
.rp-pbody{padding:0 6px 6px 22px}
.rp-pacts{display:none;gap:2px;margin-left:auto;padding:1px 2px;border-radius:6px;background:var(--chip-hover)}
.rp-proj>.rp-phead:hover .rp-pacts{display:flex}
.rp-proj>.rp-phead{position:relative}
.rp-pacts{position:absolute;right:4px;top:50%;transform:translateY(-50%);box-shadow:-10px 0 10px var(--chip-hover)}
.rp-pernav{display:flex;align-items:center;gap:8px;margin:0 0 10px;font-size:13px;color:var(--ink-2)}
.rp-pernav span{flex:1;text-align:center}
.rp-stime{font-weight:600;font-variant-numeric:tabular-nums;margin-right:4px;white-space:nowrap}
/* A block in Days: its time and estimate on one line, then its name and tracked time. With no estimate, tracked time
 * goes beside the time. In a narrow column (rp-dnarrow, set by fitDays) the estimate goes beside the name instead. */
.rp-days .rp-section .rp-zone-title{display:flex;flex-wrap:wrap;gap:0 6px;align-items:baseline}
.rp-days .rp-section .rp-zone-title>span:first-child{display:contents}
.rp-days .rp-zone-title .rp-sname{flex:1 1 0;min-width:0;order:1}
.rp-days .rp-zone-title .rp-stime{order:1}
.rp-days .rp-zone-title .rp-estsum{order:2;margin-left:auto}
.rp-days .rp-zone-title .rp-count{order:2;margin-left:auto}
.rp-days .rp-zone-title .rp-stime + .rp-sname{order:3;flex-basis:100%}
.rp-days .rp-zone-title:has(.rp-estsum + .rp-count) .rp-stime + .rp-sname{flex-basis:calc(100% - 60px)}
.rp-days .rp-zone-title .rp-estsum + .rp-count{order:4}
.rp-days .rp-dnarrow .rp-zone-title .rp-stime{flex:1 0 100%}
.rp-days .rp-dnarrow .rp-zone-title .rp-stime + .rp-sname{order:1;flex:1 1 auto!important}
.rp-days .rp-section .rp-zone-title .rp-stime,.rp-days .rp-section .rp-zone-title .rp-estsum{font-size:10.5px;letter-spacing:0;white-space:nowrap}
.rp-days .rp-section .rp-zone-title .rp-estsum{letter-spacing:-.01em}
.rp-days .rp-section .rp-zone-title .rp-stime{display:block;font-size:10.5px;color:var(--ink-3)}
.rp-ghostsec .rp-zone-title{color:var(--ink-3)!important;font-style:italic}
.rp-ghostsec .rp-empty{opacity:.6}

/* months */
.rp-months{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));grid-auto-rows:max-content;gap:14px;align-content:start;padding:14px 22px 30px}
.rp-mcard{background:var(--sheet);border:1px solid var(--rule);border-radius:12px;padding:14px 14px 10px;min-height:190px;display:flex;flex-direction:column}
.rp-mcard.rp-alt{background:var(--month-alt)}
.rp-mcard.rp-past{opacity:.55}
.rp-mcard.rp-mnow{border-color:var(--accent);box-shadow:inset 0 3px 0 var(--accent)}
.rp-mchead{display:flex;align-items:flex-start;justify-content:space-between;gap:10px;margin-bottom:8px}
.rp-mcname{font-family:var(--display);font-weight:800;font-size:30px;line-height:.95;text-transform:uppercase;letter-spacing:.02em}
.rp-mnow .rp-mcname{color:var(--accent)}
.rp-mini{display:grid;grid-template-columns:repeat(7,14px);gap:1px;font-size:8.5px;color:var(--ink-3);text-align:center;font-variant-numeric:tabular-nums}
.rp-mini i{font-style:normal;line-height:13px;border-radius:2px}
.rp-mini i.rp-o{opacity:.35}
.rp-mini i.rp-t{background:var(--accent);color:var(--paper)}
.rp-mini i.rp-mmh{font-weight:600}
.rp-mcbody{flex:none}
.rp-mcbody .rp-add{padding-left:8px}
.rp-mbig{cursor:pointer}

/* schedule */
.rp-sched{padding-bottom:0}
.rp-schbar{display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:10px}
.rp-colhead.rp-inline{margin:0 4px 0 0}
.rp-select{font:inherit;font-size:13px;color:var(--ink);background:var(--sheet);border:1px solid var(--rule);border-radius:999px;padding:4px 10px;max-width:220px}
.rp-vsep{width:1px;height:20px;background:var(--rule);margin:0 6px}
.rp-schnote{font-size:12px;color:var(--ink-3);margin:-4px 0 8px}
.rp-pill[disabled]{opacity:.45;cursor:default}
.rp-sgrid-head,.rp-sgrid{display:grid;grid-template-columns:var(--scols,56px repeat(7,1fr))}
.rp-sgrid-head{border-bottom:1px solid var(--rule)}
.rp-shead{display:flex;align-items:baseline;justify-content:center;gap:6px;padding:4px 0 6px;cursor:pointer}
.rp-shead .rp-dnum{margin:0;font-size:26px}
.rp-shead.rp-istoday .rp-dnum{color:var(--ink);background:linear-gradient(transparent 40%,var(--hl) 40%,var(--hl) 90%,transparent 90%);padding:0 3px}
.rp-untimed{min-height:30px}
.rp-untimed .rp-sgut span{white-space:nowrap;font-size:9.5px;font-weight:600;letter-spacing:.1em;text-transform:uppercase;color:var(--ink-3)}
.rp-sgut{display:flex;align-items:center;justify-content:flex-end;padding-right:8px}
.rp-ucell{display:flex;flex-wrap:wrap;align-items:flex-start;align-content:flex-start;gap:3px;padding:4px;border-left:1px solid var(--rule);min-width:0}
.rp-uchip{font-size:11.5px;line-height:18px;padding:0 8px;border-radius:999px;white-space:nowrap;max-width:100%;overflow:hidden;text-overflow:ellipsis;box-sizing:border-box;background:var(--accent-soft);color:var(--accent);cursor:pointer}
.rp-uchip b{font-weight:600}
.rp-sbody{flex:1;min-height:0;border-bottom:1px solid var(--rule)}
.rp-sgrid{position:relative}
.rp-hours{display:block;padding:0}
.rp-hour{position:relative;text-align:right;padding-right:8px}
.rp-hour span{position:relative;top:-7px;font-size:10.5px;color:var(--ink-3);font-variant-numeric:tabular-nums}
.rp-scol{position:relative;border-left:1px solid var(--rule);background-image:repeating-linear-gradient(to bottom,var(--rule) 0 1px,transparent 1px 60px),repeating-linear-gradient(to bottom,transparent 0 30px,var(--dline) 30px 31px,transparent 31px 60px);cursor:crosshair}
.rp-scol.rp-istoday{background-color:var(--accent-soft)}
.rp-tb{position:absolute;left:3px;right:3px;border-radius:7px;background:var(--sheet);border:1px solid var(--accent);border-left:4px solid var(--accent);padding:3px 7px;overflow:hidden;cursor:grab;box-shadow:0 1px 2px rgba(28,34,48,.08);font-size:12px;line-height:1.25;user-select:none;touch-action:none}
.rp-tb.rp-dragging{opacity:.85;box-shadow:var(--shadow);z-index:5;cursor:grabbing}
.rp-tbtime{font-size:10.5px;color:var(--accent);font-weight:600;font-variant-numeric:tabular-nums}
.rp-tbname{font-weight:600;color:var(--ink);overflow:hidden;text-overflow:ellipsis}
.rp-tbn{font-size:10.5px;color:var(--ink-3)}
.rp-tb.rp-short{display:flex;gap:6px;align-items:baseline}
.rp-tbresize{position:absolute;left:0;right:0;bottom:0;height:7px;cursor:ns-resize}
.rp-scol .rp-ghosttb{pointer-events:none}
.rp-ghosttb{border-style:dashed;border-color:var(--rule);border-left-color:var(--rule);background:transparent;cursor:default;opacity:.8}
.rp-ghosttb .rp-tbtime,.rp-ghosttb .rp-tbname{color:var(--ink-3)}
.rp-uchip.rp-ghosttb{border:1px dashed var(--rule);background:none;color:var(--ink-3)}
.rp-newtb{background:var(--accent-soft);border-style:dashed;cursor:crosshair}
.rp-nowline{position:absolute;left:0;right:0;height:2px;background:var(--warn);z-index:4;pointer-events:none}
.rp-nowline::before{content:"";position:absolute;left:-4px;top:-3px;width:8px;height:8px;border-radius:50%;background:var(--warn)}
.rp-wide{flex:1;min-width:260px;border-radius:8px}
.rp-row .rp-danger{color:var(--warn);border-color:var(--warn)}

/* v0.5: already planned at this stage */
.rp-dim{opacity:.42}
.rp-dim:hover{opacity:.75}
.rp-proj.rp-dim{opacity:1}
.rp-proj.rp-dim>.rp-phead{opacity:.42}
/* Faded cards fade less in dark mode, where light-on-dark loses contrast faster */
@media (prefers-color-scheme: dark){.rp-dim,.rp-proj.rp-dim>.rp-phead{opacity:.58}}
.rp-mhidden{font-size:11.5px;color:var(--ink-3);padding:2px 6px 4px}


/* v0.7: context */
#${PANEL_ID}.rp-beside{background:rgba(16,19,24,.18)}
#${PANEL_ID} .rp-panel{width:min(1440px,calc(100% - 40px))}
.rp-ctxbtn{display:inline-flex;align-items:center;gap:3px;margin-left:6px;border:1px solid var(--rule);background:var(--sheet);border-radius:999px;padding:0 6px;height:18px;vertical-align:1px;cursor:pointer;color:var(--ink-3);font-size:10.5px;font-weight:600}
.rp-ctxbtn:hover{color:var(--accent);border-color:var(--accent)}
.rp-noteico{width:12px;height:12px;fill:none;stroke:currentColor;stroke-width:2;stroke-linejoin:round;stroke-linecap:round}
.rp-subs{font-variant-numeric:tabular-nums}
.rp-ctx{width:min(640px,80vw)}
.rp-cscroll{max-height:64vh;overflow:auto}
.rp-cscroll .rp-cbody{max-height:none;overflow:visible;overflow-wrap:anywhere}
.rp-calso{font-size:10.5px;font-weight:600;letter-spacing:.12em;text-transform:uppercase;color:var(--ink-3);border-top:1px solid var(--rule);padding-top:14px;margin:16px 0 10px}
.rp-ctx .rp-ccrumbs.rp-dwhere{margin:0 0 6px;font-size:12px;white-space:normal}
.rp-cline.rp-cref{background:var(--accent-soft);font-weight:600}
.rp-ccrumbs{font-size:12px;margin-bottom:12px}
.rp-ccrumbs .rp-sep{margin:0 2px}
.rp-cbody{border-left:1px solid var(--rule);padding-left:12px;margin:4px 0 12px 6px;max-height:55vh;overflow:auto}
.rp-cparent{margin-bottom:2px}
.rp-cline{display:flex;gap:8px;align-items:flex-start;padding:3px 6px;border-radius:6px;font-size:14px;line-height:1.4}
.rp-cline.rp-cself{background:var(--hl);font-weight:600}
.rp-cdoneline span:last-child{color:var(--ink-3);text-decoration:line-through}
.rp-cdot{flex:none;width:5px;height:5px;border-radius:50%;background:var(--ink-3);margin:8px 5px 0}
.rp-cbox{flex:none;width:13px;height:13px;border:1.5px solid var(--ink-3);border-radius:3px;margin-top:3px;font-size:9px;line-height:11px;text-align:center;color:var(--paper)}
.rp-cbox.rp-cdone{background:var(--accent);border-color:var(--accent)}
.rp-ckids{margin-left:22px;border-left:1px dashed var(--rule);padding-left:6px}
.rp-cmore{font-size:11.5px;color:var(--ink-3);padding:4px 6px}

/* v0.8 */
.rp-hastimer .rp-actions{position:static;box-shadow:none;background:none;padding:0;align-self:center}
.rp-banner{display:flex;align-items:center;gap:10px;flex-wrap:wrap;padding:8px 22px;background:var(--accent-soft);color:var(--ink);font-size:13px;border-bottom:1px solid var(--rule)}

.rp-undo[disabled]{opacity:.4;cursor:default}
.rp-panel{position:relative}
.rp-toast{position:absolute;left:50%;bottom:36px;font-family:var(--body);transform:translateX(-50%);background:var(--ink);color:var(--paper);padding:8px 16px;border-radius:999px;font-size:13px;box-shadow:var(--shadow);z-index:10}
.rp-offer{display:flex;align-items:center;gap:12px;padding:6px 6px 6px 16px;white-space:nowrap}
.rp-offer button{border:1px solid color-mix(in srgb,var(--paper) 40%,transparent);background:none;color:inherit;font:inherit;font-weight:600;padding:3px 11px;border-radius:999px;cursor:pointer}
.rp-offer button:hover{background:color-mix(in srgb,var(--paper) 16%,transparent)}

/* v0.11 experimental: Process mode */
.rp-process .rp-tools{margin-bottom:14px}
.rp-pbar{flex:0 0 160px;height:6px;border-radius:999px;background:var(--rule);overflow:hidden}
.rp-pbar i{display:block;height:100%;background:var(--accent)}
.rp-pgroup{background:var(--sheet);border:1px solid var(--rule);border-radius:10px;padding:10px 14px;margin-bottom:10px}
.rp-pghead{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.rp-pgname{font-family:var(--display);font-weight:700;font-size:19px}
.rp-pgtasks{margin-top:6px;padding-left:2px}
.rp-pgtask{font-size:13px;color:var(--ink-2);padding:1px 0;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
.rp-process .rp-tools.rp-pgby{margin-top:-6px}
.rp-pgby .rp-hint{margin-left:0}
.rp-pgby{flex-wrap:nowrap;height:32px}
.rp-pgwhyshort{display:none}
.rp-pgby .rp-pgwhy{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.rp-process .rp-tools.rp-ptop{gap:14px}
.rp-pglink{cursor:pointer}
.rp-pglink:hover{color:var(--accent);text-decoration:underline;text-underline-offset:3px}
.rp-pgfrom{color:var(--ink-3)}
.rp-pfbar{display:flex;align-items:center;gap:10px;margin:-4px 0 14px;padding:8px 12px;border:1px solid var(--rule);border-radius:10px;background:var(--sheet)}
.rp-pfrow{display:flex;flex-wrap:wrap;align-items:center;gap:6px}
.rp-pfrow + .rp-pfrow{margin-top:6px}
.rp-pfone{flex-wrap:nowrap;overflow:hidden}
.rp-pfone > *{flex:none}
.rp-pfone.rp-pfall{flex-wrap:wrap;max-height:150px;overflow:auto}
.rp-pfmore{white-space:nowrap}
.rp-pfbar > .rp-pfone{flex:1;min-width:0}
.rp-pfhide{flex:none;color:var(--ink-3);font-size:12.5px}
.rp-pfhide:hover{color:var(--accent)}
.rp-pfshow{display:inline-flex;align-items:center;gap:5px}
.rp-pfshow .rp-ico{width:16px;height:16px;fill:none;stroke:currentColor;stroke-width:1.9;stroke-linecap:round}
.rp-pfshow b{font-size:11px;font-weight:600}
.rp-pflabel{font-size:12px;font-weight:600;color:var(--ink-2);margin-right:2px}
.rp-pffind.rp-filter{flex:0 1 180px;min-width:120px;padding:3px 10px;font-size:12.5px}
.rp-pfchip span{overflow:hidden;text-overflow:ellipsis}
.rp-pfchip{display:inline-flex;align-items:center;gap:6px;font:inherit;font-size:12.5px;line-height:20px;padding:1px 9px;border:1px solid var(--rule);border-radius:999px;background:var(--paper);color:var(--ink);cursor:pointer;white-space:nowrap;max-width:260px;overflow:hidden;text-overflow:ellipsis}
.rp-pfchip:hover{border-color:var(--accent);color:var(--accent)}
.rp-pfchip b{font-weight:600;font-size:11px;color:var(--ink-3)}
.rp-pfchip i{font-style:normal;opacity:.7}
.rp-pfchip.rp-pfinc{background:var(--accent);border-color:var(--accent);color:var(--paper)}
.rp-pfchip.rp-pfexc{background:var(--warn-soft);border-color:var(--warn);color:var(--warn)}
.rp-pfchip.rp-pfexc span{text-decoration:line-through}
.rp-pfshown{font-size:12px;font-weight:600;color:var(--accent)}
.rp-pgcb{width:13px;height:13px;padding:0;margin:0 8px 0 2px;border:1.4px solid var(--ink-3);border-radius:3px;background:transparent;vertical-align:-2px;cursor:pointer}
.rp-pgcb:hover{border-color:var(--accent);background:var(--rule)}
.rp-pgticked{color:var(--ink-3);text-decoration:line-through}
.rp-pgticked .rp-pgcb{background:var(--ink-2);border-color:var(--ink-2);position:relative}
.rp-pgticked .rp-pgcb::after{content:"";position:absolute;left:3.5px;top:.5px;width:3.5px;height:7px;border:solid var(--paper);border-width:0 1.6px 1.6px 0;transform:rotate(45deg)}
.rp-pghead .rp-ico{width:17px;height:17px;flex:none;fill:none;stroke:var(--ink-3);stroke-width:1.6;stroke-linejoin:round;stroke-linecap:round}
.rp-pgsub{font-size:13px;color:var(--ink-3)}
.rp-pgsort{font-size:inherit;padding:0;line-height:inherit;vertical-align:baseline;color:var(--ink-2);text-decoration:none;border-bottom:1px dotted currentColor;white-space:nowrap}
.rp-tlmonth{display:flex;align-items:center;gap:8px;margin:22px 2px 8px;font-size:12px;font-weight:600;letter-spacing:.06em;text-transform:uppercase;color:var(--ink-3)}
.rp-tlmonth:first-child{margin-top:4px}
.rp-tlmonth span{font-weight:400;letter-spacing:0;text-transform:none}
.rp-tlmonth::after{content:"";flex:1;height:1px;background:var(--rule)}
.rp-tlweek{display:flex;align-items:center;gap:10px;margin:12px 4px 6px 14px;font-size:12.5px;color:var(--ink-3)}
.rp-tlweek::after{content:"";flex:1;border-top:1px dashed var(--rule)}
.rp-pgroup.rp-tlin{margin-left:14px}
.rp-pfchip .rp-ico{width:13px;height:13px;flex:none;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linejoin:round;stroke-linecap:round}
.rp-pfchip.rp-pfdaily{font-weight:600}
.rp-pgmore{color:var(--ink-3)}
.rp-pgmore::before{content:""}
.rp-pcard{max-width:820px;margin:0 auto;background:var(--sheet);border:1px solid var(--rule);border-radius:14px;padding:24px 28px}
.rp-ptitle{font-family:var(--display);font-weight:700;font-size:32px;line-height:1.05}
.rp-pmeta{font-size:12.5px;color:var(--ink-3);margin:6px 0 16px}
.rp-pctx{background:var(--paper);border:1px solid var(--rule);border-radius:10px;padding:12px 14px;margin-bottom:18px}
.rp-pctx .rp-cbody{max-height:34vh}
.rp-pkeys{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-bottom:10px}
.rp-pkey{display:flex;align-items:center;gap:10px;border:1px solid var(--rule);background:var(--paper);border-radius:10px;padding:9px 12px;cursor:pointer;font:inherit;font-size:14px;color:var(--ink);text-align:left}
.rp-pkey:hover{border-color:var(--accent);background:var(--accent-soft)}
.rp-pkey kbd{font-family:var(--body);font-size:11px;font-weight:600;min-width:22px;text-align:center;padding:2px 5px;border:1px solid var(--rule);border-bottom-width:2px;border-radius:5px;background:var(--sheet);color:var(--ink-2)}
.rp-pskip{color:var(--ink-2)}
.rp-pdone{text-align:center;padding:60px 0;font-family:var(--display);font-size:26px;font-weight:700;color:var(--ink-2)}

/* v0.12: projects & milestones */
.rp-ncheck{margin:0 -2px 0 0}
.rp-mitem.rp-sel .rp-ncheck{border-color:var(--paper)}
.rp-ndue{font-size:11px;margin-right:4px}
.rp-mitem.rp-sel .rp-ndue{color:var(--paper)}

/* v0.13: time blocks from Today */
.rp-addblock{display:block;width:100%;border:1px dashed var(--rule);background:transparent;border-radius:10px;padding:10px;color:var(--ink-3);font:inherit;font-size:13.5px;cursor:pointer;margin:2px 0 12px}
.rp-addblock:hover{border-color:var(--accent);color:var(--accent);background:var(--accent-soft)}
.rp-secedit{margin-left:auto;font-family:var(--body);opacity:0}
.rp-section:hover .rp-secedit{opacity:1}

/* v0.14: time-block colors (light / dark) */
.rp-c-blue{--tbg:#E9EDFA;--tbd:#2D4CC2;--tink:#1F3690}
.rp-c-teal{--tbg:#E2F2EE;--tbd:#1F8A73;--tink:#14614F}
.rp-c-green{--tbg:#E9F1E2;--tbd:#4E8A2B;--tink:#355F1D}
.rp-c-amber{--tbg:#FBF1DE;--tbd:#B57610;--tink:#7D500A}
.rp-c-coral{--tbg:#FBEAE4;--tbd:#C4532E;--tink:#8A3519}
.rp-c-rose{--tbg:#F9E9F0;--tbd:#B6436E;--tink:#7E2A4B}
.rp-c-violet{--tbg:#EFECFB;--tbd:#6B57C9;--tink:#46388F}
.rp-c-slate{--tbg:#ECEEF1;--tbd:#5F687A;--tink:#3A4150}
@media (prefers-color-scheme: dark){
  .rp-c-blue{--tbg:#1E2640;--tbd:#93A6FF;--tink:#CDD6FF}
  .rp-c-teal{--tbg:#15302A;--tbd:#5FD0B5;--tink:#BCEDE0}
  .rp-c-green{--tbg:#1E2B17;--tbd:#9CCB6F;--tink:#D4EAC0}
  .rp-c-amber{--tbg:#33270F;--tbd:#EBB55A;--tink:#F6DFB2}
  .rp-c-coral{--tbg:#3A1F17;--tbd:#F08C74;--tink:#F9CCBF}
  .rp-c-rose{--tbg:#36192A;--tbd:#EC8DB2;--tink:#F7CDDE}
  .rp-c-violet{--tbg:#251F3D;--tbd:#A99BF2;--tink:#DBD4FC}
  .rp-c-slate{--tbg:#20252D;--tbd:#A6AEBB;--tink:#D7DCE4}
}
.rp-tb[class*="rp-c-"]{background:var(--tbg);border-color:var(--tbd)}
.rp-tb[class*="rp-c-"] .rp-tbtime{color:var(--tbd)}
.rp-tb[class*="rp-c-"] .rp-tbname{color:var(--tink)}
.rp-tb.rp-ghosttb[class*="rp-c-"]{background:transparent;border-color:var(--tbd);opacity:.55}
/* Template preview: a watercolor wash with a dashed edge, over the week */
.rp-tplprev{display:none}
.rp-tplprev.rp-on{display:contents}
/* Previewing: this week's blocks fade back; Apply hides the ones it would replace (blocks holding tasks stay); Add keeps them. */
.rp-sched.rp-previewing .rp-scol > .rp-tb{opacity:.4}
.rp-sched.rp-pv-replace .rp-scol > .rp-tb:not(.rp-tbfull){opacity:0}
.rp-sched.rp-pv-merge .rp-scol > .rp-tb{opacity:1}
.rp-tbprev:not([class*="rp-c-"]){--tbg:#E9EDFA;--tbd:#2D4CC2;--tink:#1F3690}
.rp-tbprev{position:absolute;left:5px;right:5px;z-index:3;pointer-events:none;box-sizing:border-box;padding:3px 8px;font-size:12px;line-height:1.25;color:var(--tink);overflow:hidden;
  border:1.5px dashed color-mix(in srgb,var(--tbd) 70%,transparent);border-radius:12px 8px 13px 9px / 9px 13px 8px 12px;
  background:radial-gradient(70% 55% at 24% 22%,color-mix(in srgb,var(--tbd) 7%,transparent) 0%,transparent 70%),radial-gradient(60% 50% at 80% 78%,color-mix(in srgb,var(--tbd) 9%,transparent) 0%,transparent 72%),color-mix(in srgb,var(--tbg) 30%,transparent)}
.rp-tbprev .rp-tbtime{color:var(--tink);opacity:.6}
.rp-tbprev .rp-tbname{font-weight:600;opacity:.8}
.rp-tbprev.rp-short{display:flex;gap:6px;align-items:baseline}
.rp-uchip.rp-tbprev{position:static;display:inline-block;padding:0 8px;margin:1px 2px}
.rp-tb.rp-tbcopy{opacity:.85;box-shadow:var(--shadow);z-index:6}
/* Schedule's toolbar: one line; the tip at its end gives way first */
.rp-schbar{flex-wrap:nowrap}
.rp-schbar > *{flex-shrink:0}
.rp-sched > .rp-schnote{display:flex;justify-content:space-between;gap:2px 22px;flex-wrap:wrap}
.rp-sched > .rp-schnote > span:last-child{margin-left:auto}
/* A tip that waits two seconds, so it doesn't get in the way of pointing around the menu */
.rp-tplitem[data-tip]{position:relative}
.rp-tplitem[data-tip]::after{content:attr(data-tip);position:absolute;left:10px;top:calc(100% + 2px);z-index:2;padding:4px 8px;border-radius:6px;background:var(--ink);color:var(--paper);font-size:11.5px;white-space:nowrap;opacity:0;visibility:hidden;pointer-events:none;transition:opacity .15s,visibility 0s linear .15s}
.rp-tplitem[data-tip]:hover::after{opacity:1;visibility:visible;transition:opacity .15s ease 2s,visibility 0s linear 2s}
.rp-tplmenu{position:relative;display:inline-flex}
.rp-tplbtn{display:inline-flex;gap:6px}
.rp-tpllist{display:none;position:absolute;top:calc(100% + 4px);left:0;z-index:50;min-width:220px;flex-direction:column;padding:4px;background:var(--sheet);border:1px solid var(--rule);border-radius:8px;box-shadow:0 6px 20px rgba(28,34,48,.16)}
.rp-tplmenu.rp-open .rp-tpllist{display:flex}
.rp-tplrow{position:relative;display:flex;align-items:center;justify-content:space-between;gap:10px;padding:6px 10px;border-radius:6px;font-size:13px;cursor:default;white-space:nowrap}
.rp-tplrow:hover{background:var(--accent-soft)}
.rp-tplname small{color:var(--ink-3);margin-left:6px}
.rp-tplarr{color:var(--ink-3)}
.rp-tplsub{display:none;position:absolute;left:100%;top:-5px;margin-left:2px;flex-direction:column;min-width:210px;padding:4px;background:var(--sheet);border:1px solid var(--rule);border-radius:8px;box-shadow:0 6px 20px rgba(28,34,48,.16)}
.rp-tplrow:hover .rp-tplsub{display:flex}
.rp-tplrow:hover::after{content:"";position:absolute;left:100%;top:0;width:8px;height:100%}
.rp-tplnone{padding:6px 10px;font-size:12.5px;color:var(--ink-3);white-space:normal;width:220px}
.rp-tplitem{border:none;background:none;font:inherit;font-size:13px;color:var(--ink);text-align:left;white-space:nowrap;padding:5px 10px;border-radius:6px;cursor:pointer;display:flex;gap:10px;justify-content:space-between;align-items:baseline}
.rp-tplitem:hover{background:var(--accent-soft)}
.rp-tplitem.rp-danger{color:var(--red,#B3261E)}
.rp-tplitem small{color:var(--ink-3);font-weight:400}
.rp-uchip[class*="rp-c-"]{background:var(--tbg);color:var(--tink)}
.rp-section[class*="rp-c-"]{box-shadow:inset 4px 0 0 var(--tbd)}
.rp-dayright .rp-section[class*="rp-c-"]{background:linear-gradient(90deg,var(--tbg),var(--sheet) 55%)}
.rp-section[class*="rp-c-"] .rp-zone-title,.rp-section[class*="rp-c-"] .rp-stime{color:var(--tink)!important}
.rp-days .rp-section[class*="rp-c-"]{padding-left:8px}
.rp-swatches{flex-wrap:wrap;gap:6px}
.rp-swatch{width:24px;height:24px;border-radius:50%!important;padding:0!important;border:2px solid transparent!important;background:var(--tbg,var(--paper))!important;box-shadow:inset 0 0 0 6px var(--tbd,transparent);cursor:pointer;font-size:11px;color:var(--ink-3)}
.rp-swatch.rp-on{border-color:var(--ink)!important}
/* timer stays put on the right */
.rp-timer{width:64px;text-align:center;padding:0}
.rp-card .rp-timer{margin-left:auto;align-self:center}
/* sidebar link */
#rp-sidebar-link .rp-sbicon{display:inline-flex;width:16px;height:16px;margin-right:8px;vertical-align:-3px}
#rp-sidebar-link .rp-sbicon svg{width:16px;height:16px}

/* v0.15: node menu + floating timer */
.rp-nmenu{flex:none;border:none;background:none;color:var(--ink-3);font-size:15px;line-height:1;padding:0 4px;cursor:pointer;border-radius:4px;opacity:0}
.rp-mitem.rp-sel .rp-nmenu{opacity:1}
/* Only where there's a real hover: on a touch screen, a ⋯ that appears on hover made the first tap only show it. */
@media (hover: hover){ .rp-mitem:hover .rp-nmenu{opacity:1} }
.rp-nmenu:hover{color:var(--ink);background:var(--accent-soft)}
.rp-typepick button{display:inline-flex;align-items:center;gap:6px}
.rp-typepick button.rp-on{border-color:var(--accent)!important;color:var(--accent)!important;background:var(--accent-soft)!important}
.rp-typepick .rp-ico{width:15px;height:15px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
#${FLOAT_ID}{position:fixed;right:18px;bottom:18px;z-index:30;display:flex;align-items:center;gap:8px;max-width:380px;padding:6px 6px 6px 12px;border-radius:999px;
  background:var(--sheet);border:1px solid var(--amber);color:var(--amber);box-shadow:var(--shadow);font:500 13px/1.2 var(--body);cursor:pointer}
#${FLOAT_ID} .rp-runtext{overflow:hidden;white-space:nowrap;text-overflow:ellipsis;color:var(--ink)}
#${FLOAT_ID} button{border:1px solid var(--rule);background:var(--sheet);color:var(--ink-2);border-radius:999px;padding:3px 10px;font:500 12px var(--body);cursor:pointer}
#${FLOAT_ID} button:hover{border-color:var(--warn);color:var(--warn)}

/* v0.16: actions float over the text instead of pushing it */
.rp-hastimer .rp-actions{position:absolute;right:78px;top:50%;transform:translateY(-50%);box-shadow:-10px 0 10px var(--chip-hover);background:var(--chip-hover);padding:1px 2px;align-self:auto}
.rp-bcol .rp-card{flex-wrap:nowrap}
.rp-bcol .rp-actions{position:absolute;right:4px;top:1px;height:22px;flex-basis:auto;flex-wrap:nowrap;justify-content:flex-end;max-width:calc(100% - 32px);box-sizing:border-box;padding:0 2px;background:var(--chip-hover);box-shadow:none}
/* due markers */
.rp-pill.rp-dueon{border-color:var(--warn);color:var(--warn);background:var(--warn-soft)}
.rp-duemk{display:inline-block;max-width:100%;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;font-size:10.5px;line-height:15px;padding:0 5px;border-radius:4px;
  background:var(--warn-soft);color:var(--warn);pointer-events:auto;cursor:default}
.rp-duemk-task{background:var(--sheet);border:1px solid var(--warn-soft);border-left:3px solid var(--warn);color:var(--ink)}
.rp-duemore{color:var(--ink-3);background:transparent}
.rp-cdue{position:absolute;top:4px;left:4px;right:4px;display:flex;flex-direction:column;align-items:flex-end;gap:2px;z-index:1}
.rp-strip i.rp-hasdue,.rp-mini i.rp-hasdue{box-shadow:inset 0 -2px 0 var(--warn);color:var(--warn);font-weight:600}
.rp-mini i.rp-hasdue{pointer-events:auto;cursor:default}
.rp-mcdue{display:flex;flex-wrap:wrap;gap:3px;padding:0 14px 6px}
.rp-ucell .rp-duemk{max-width:100%}
/* plan calendar in the task detail */
.rp-pcal{margin:6px 0 10px;padding:8px 10px;border:1px solid var(--rule);border-radius:8px;width:max-content;background:var(--sheet)}
.rp-pchead{display:flex;align-items:center;gap:4px;margin-bottom:4px}
.rp-pcmonth{flex:1;border:none;background:none;font:600 13px var(--body);color:var(--ink);cursor:pointer;border-radius:5px;padding:3px 6px}
.rp-pcmonth:hover,.rp-pcal button:hover{background:var(--accent-soft);color:var(--accent)}
.rp-pcnav{border:none;background:none;color:var(--ink-2);cursor:pointer;width:24px;height:24px;border-radius:5px}
.rp-pcrow{display:grid;grid-template-columns:30px repeat(7,26px);gap:2px}
.rp-pcrow i{font-style:normal;font-size:10px;color:var(--ink-3);text-align:center;line-height:18px}
.rp-pcrow button{height:24px;border:none;background:none;border-radius:5px;font:12px var(--body);color:var(--ink);cursor:pointer;font-variant-numeric:tabular-nums;padding:0}
.rp-pcrow button.rp-o{color:var(--ink-3)}
.rp-pcrow button.rp-past{opacity:.45}
.rp-pcrow button.rp-t{box-shadow:inset 0 0 0 1px var(--accent)}
.rp-pcal button.rp-on{background:var(--accent);color:var(--paper)}
.rp-pcwk{color:var(--ink-3)!important;font-size:10.5px!important;border-right:1px solid var(--rule)!important;border-radius:5px 0 0 5px!important}
.rp-pcwk.rp-on{color:var(--paper)!important}

.rp-mitem .rp-mlab{min-width:70px}
.rp-mitem .rp-ndue{flex:none}
.rp-mitem{position:relative}
.rp-nmenu{position:absolute;right:28px;top:50%;transform:translateY(-50%);background:var(--sheet);box-shadow:-8px 0 8px var(--sheet)}
.rp-mitem.rp-sel .rp-nmenu{opacity:0;background:var(--accent);color:var(--paper);box-shadow:-8px 0 8px var(--accent)}
.rp-mcol:not(.rp-active) .rp-mitem.rp-sel .rp-nmenu{background:var(--accent-soft)}
.rp-mitem:hover .rp-nmenu{opacity:1}

.rp-wdue{position:relative;z-index:1;display:grid;grid-template-columns:repeat(7,1fr);pointer-events:none}
.rp-wduecell{display:flex;flex-direction:column;align-items:flex-start;gap:2px;padding:4px 4px 0;min-width:0}

/* v0.17 */
.rp-planbtn{border:1px dashed var(--rule);background:none;border-radius:6px;padding:2px 8px;font:inherit;color:var(--accent);cursor:pointer}
.rp-planbtn:hover{border-color:var(--accent);background:var(--accent-soft)}
.rp-pcal button.rp-soft{background:var(--accent-soft);color:var(--accent)}
.rp-pcal button:disabled{cursor:default;opacity:.35}
.rp-pcrow:has(.rp-pcwk:hover:not(:disabled)) > button{background:var(--accent-soft);color:var(--accent)}
.rp-pcal button:disabled:hover{background:none;color:inherit}
.rp-modal:has(.rp-pcal){width:330px;max-width:330px}
.rp-modal .rp-pcal{width:auto;margin:4px 0 8px;border:none;padding:0}
.rp-modal .rp-pcrow{grid-template-columns:30px repeat(7,1fr)}
.rp-modal .rp-dcal .rp-pcrow{grid-template-columns:repeat(7,1fr)}
.rp-dcal .rp-pcrow button{height:30px}
.rp-dcal .rp-pcrow button.rp-on{opacity:1}
.rp-dcal .rp-pcmonth{cursor:default;text-align:center}
.rp-dcal .rp-pcmonth:hover{background:none;color:var(--ink)}
.rp-tabcount{display:inline-block;min-width:16px;padding:0 4px;border-radius:8px;background:var(--warn-soft);color:var(--warn);font-size:10.5px;line-height:15px;margin-left:3px}
.rp-pill.rp-on .rp-tabcount{background:var(--warn);color:var(--sheet)}
.rp-chip.rp-lb{color:var(--warn)}

.rp-pill.rp-danger{color:var(--warn);border-color:var(--warn-soft)}
.rp-pill.rp-danger:hover{background:var(--warn-soft);border-color:var(--warn)}
.rp-row .rp-primary.rp-dangerbtn{background:var(--warn);border-color:var(--warn);color:#fff}

.rp-ddue{display:flex;flex-direction:column;align-items:flex-start;gap:2px;padding:2px 6px 6px;min-width:0;box-sizing:border-box;overflow:hidden;contain:inline-size}
.rp-ddue .rp-duemk{max-width:100%;box-sizing:border-box}

/* v0.27: edit in place, task popup */
.rp-text,.rp-dtext{cursor:text}
.rp-mtask:not(.rp-sel) .rp-text{cursor:inherit}
.rp-edit{display:block;width:100%;box-sizing:border-box;font:inherit;line-height:inherit;color:var(--ink);background:var(--sheet);border:1px solid var(--accent);border-radius:5px;padding:1px 6px;margin:-2px 0;resize:none;outline:none;box-shadow:0 0 0 3px var(--accent-soft);overflow:hidden}
.rp-dtitle .rp-edit{flex:1}
.rp-popbg{position:absolute;inset:0;z-index:40;display:flex;align-items:center;justify-content:center;background:rgba(28,34,48,.28)}
.rp-pop{width:min(560px,92%);max-height:84%;overflow:auto;border-radius:12px;box-shadow:var(--shadow)}
.rp-pop .rp-detail{margin:0}
.rp-dclose{display:none}
/* On a phone there's little to tap outside it, so it gets a Close button. */
@media (max-width:760px){
  #${PANEL_ID} .rp-popbg{z-index:60} /* over the header and tabs, which reach into its space */
  .rp-pop .rp-dclose{display:inline-flex;margin-left:auto}
}
/* Timer buttons on Roam's own pages: they take their colors from the text around them, whatever its theme. */
.rp-rtimer{display:inline-flex;align-items:center;justify-content:center;box-sizing:border-box;min-width:30px;height:18px;margin-left:8px;padding:0 7px;border:1px solid color-mix(in srgb,currentColor 24%,transparent);border-radius:999px;color:color-mix(in srgb,currentColor 75%,transparent);font:500 9px/1 system-ui,sans-serif;white-space:nowrap;vertical-align:2px;cursor:pointer;user-select:none;-webkit-user-select:none}
.rp-rtimer:hover{border-color:currentColor}
.rp-rtimer.rp-ron{background:#9A6700;border-color:#9A6700;color:#fff;font-weight:600;font-size:11px}
/* Shown while you point at a task: over the page, so no text moves. */
.rp-rtimer.rp-rhover{position:absolute;margin-top:3px;z-index:2}
.rp-rtimer.rp-rover{-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px)}

.rp-key{font:600 10px/1 var(--body);color:var(--ink-3);border:1px solid var(--rule);border-bottom-width:2px;border-radius:4px;padding:2px 4px;margin-left:2px;background:var(--sheet)}
.rp-mbtn:hover .rp-key{color:var(--ink-2)}

.rp-kebab{font-size:15px;line-height:1;padding:0 6px!important;font-weight:700}
.rp-dtitle{align-items:flex-start}
.rp-dedit{flex:none;margin-left:auto;align-self:center}

/* v0.32: tab tooltips (drawn by us; Roam doesn't show native ones here), add-to-block inputs */
.rp-viewtabs .rp-pill{position:relative}
.rp-tip{position:absolute;top:calc(100% + 12px);left:50%;width:250px;margin-left:-125px;box-sizing:border-box;padding:10px 12px;border-radius:10px;
  background:var(--sheet);color:var(--ink-2);border:1px solid var(--rule);box-shadow:0 12px 32px rgba(28,34,48,.16),0 2px 6px rgba(28,34,48,.08);
  font:400 12.5px/1.45 var(--body);text-align:left;white-space:normal;text-transform:none;letter-spacing:0;z-index:80;pointer-events:none;
  opacity:0;visibility:hidden;transform:translateY(-4px);transition:opacity .18s ease,transform .18s ease,visibility 0s linear .18s}
.rp-tip b{display:block;font:600 13px/1.3 var(--body);color:var(--ink);margin-bottom:3px}
.rp-tip::before{content:"";position:absolute;top:-6px;left:50%;margin-left:-6px;width:10px;height:10px;background:var(--sheet);border-left:1px solid var(--rule);border-top:1px solid var(--rule);transform:rotate(45deg)}
.rp-viewtabs .rp-pill:first-child .rp-tip{left:0;margin-left:0}
.rp-tip.rp-ptip{position:fixed;margin-left:0;opacity:1;visibility:visible;transform:none}
.rp-tip.rp-ptip::before{left:var(--ax)}
.rp-viewtabs .rp-pill:first-child .rp-tip::before{left:28px}
.rp-viewtabs .rp-pill:hover .rp-tip{opacity:1;visibility:visible;transform:none;transition:opacity .2s ease 1.5s,transform .2s ease 1.5s,visibility 0s linear 1.5s}
.rp-viewtabs.rp-tipwarm .rp-pill:hover .rp-tip{transition:opacity .12s ease,transform .12s ease,visibility 0s}
.rp-secadd{display:block;width:100%;box-sizing:border-box;margin:4px 0 0;padding:4px 8px;border:none!important;box-shadow:none!important;border-radius:0;background:transparent!important;font:inherit;font-size:13px;color:var(--ink);outline:none}
.rp-secadd::placeholder{color:var(--ink-3);opacity:.55}
.rp-section:hover .rp-secadd::placeholder{opacity:1}
.rp-secadd:focus{outline:none}
.rp-secadd:focus::placeholder{opacity:.6}

/* v0.38: estimates */
.rp-chip.rp-est{color:var(--ink-2)}
.rp-estover{color:var(--warn)!important}
.rp-estsum{font-size:11px;font-weight:500;color:var(--ink-3);font-variant-numeric:tabular-nums;letter-spacing:0;text-transform:none;white-space:nowrap}
.rp-dayright .rp-estsum{font-family:var(--body);font-size:12px;margin-left:auto}
.rp-dayright .rp-estsum + .rp-count{margin-left:8px}
.rp-estsum ~ .rp-secedit{margin-left:6px}
.rp-dsum{position:sticky;bottom:-14px;z-index:2;margin:auto -6px -8px;display:flex;flex-wrap:wrap;justify-content:space-between;gap:0 8px;padding:7px 12px 8px;border-top:1px solid var(--rule);border-radius:0 0 9px 9px;background:var(--sheet);font-size:11px;color:var(--ink-3);font-variant-numeric:tabular-nums}
.rp-days:not(.rp-n3) .rp-dsum{flex-direction:column;flex-wrap:nowrap}
.rp-dsum b{font-weight:600;color:var(--ink)}
.rp-dsum.rp-estover b{color:inherit}
.rp-plancount{letter-spacing:0;text-transform:none}
.rp-crumbhead .rp-estsum{margin-left:8px}
.rp-mgrouphead{display:flex;align-items:center;gap:8px;margin:12px 4px 6px;font-size:11.5px;font-weight:500;color:var(--ink-3)}
.rp-mgrouphead::after{content:"";flex:1;border-top:1px solid var(--rule)}
.rp-mgrouphead:first-child{margin-top:0}
.rp-ptotals>.rp-plabel{flex:0 1 auto}
.rp-ptotals>.rp-count{margin-left:auto}
.rp-plantop{flex:none}
.rp-planfoot{flex:none;display:flex;justify-content:space-between;gap:8px;padding:10px 6px 12px;border-top:1px solid var(--rule);font-size:12.5px;color:var(--ink-3);font-variant-numeric:tabular-nums}
.rp-planfoot b{font-weight:600;color:var(--ink)}
.rp-daymain{flex:1;min-width:0;min-height:0;max-width:860px;display:flex;flex-direction:column}
.rp-dayfoot{justify-content:flex-end;margin:0 22px}
.rp-dayfoot.rp-estover b{color:inherit}
.rp-west{margin-top:auto;letter-spacing:.04em;text-transform:none}
.rp-estpick{flex-wrap:wrap}
.rp-estpick button.rp-on{border-color:var(--accent);color:var(--accent);background:var(--accent-soft)}

/* v0.39: node colors, icons, goals */
.rp-ico[class*="rp-c-"]{stroke:var(--tbd)!important}
.rp-mitem.rp-sel .rp-ico[class*="rp-c-"]{stroke:var(--paper)!important}
.rp-mcol:not(.rp-active) .rp-mitem.rp-sel .rp-ico[class*="rp-c-"]{stroke:var(--tbd)!important}
.rp-iconpick{flex-wrap:wrap;gap:4px!important;max-width:380px}
.rp-iconpick button{width:34px;height:34px;padding:0!important;display:inline-flex;align-items:center;justify-content:center;border-radius:8px!important}
.rp-iconpick .rp-ico{width:18px;height:18px;fill:none;stroke:var(--ink-2);stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round}
.rp-iconpick button[class*="rp-c-"] .rp-ico{stroke:var(--tbd)}
.rp-iconpick button.rp-on{border-color:var(--ink)!important;background:var(--tbg,var(--accent-soft))!important}
.rp-modal .rp-swatches .rp-swatch{border-radius:50%!important}
.rp-goalrow .rp-select{border-radius:999px}
.rp-modal > .rp-hint{display:block;margin:12px 0 0}

/* v0.40: week budget on Schedule */
.rp-budget{margin:0 0 10px;padding:10px 12px;border:1px solid var(--rule);border-radius:10px;background:var(--sheet)}
.rp-budget.rp-bhidden{padding:6px 12px}
.rp-budhead{display:flex;align-items:center;gap:10px}
.rp-budhead .rp-hint{margin-left:0;flex:1}
.rp-bchips{display:flex;flex-wrap:wrap;align-items:flex-start;gap:6px;margin-top:8px}
.rp-bchip{display:inline-flex;flex-wrap:wrap;align-items:baseline;gap:3px 8px;max-width:240px;padding:4px 10px;border-radius:8px;border:1px solid var(--rule);border-left:3px solid var(--accent);background:var(--paper);cursor:pointer;text-align:left;font-size:12.5px;color:var(--ink)}
.rp-bchip:hover{border-color:var(--ink-3)}
.rp-bchip[class*="rp-c-"]{background:var(--tbg);border-color:transparent;border-left-color:var(--tbd);color:var(--tink)}
.rp-bchip b{margin-left:auto;font-variant-numeric:tabular-nums}
.rp-bhasgoal{min-width:180px;padding:6px 10px}
.rp-bchip:not(.rp-bhasgoal) .rp-bplus{display:none}
.rp-bchip:not(.rp-bhasgoal):hover .rp-bplus{display:inline}
.rp-bbar{flex:1 1 100%;height:4px;border-radius:2px;background:rgba(28,34,48,.12);overflow:hidden}
.rp-bbar i{display:block;height:100%;background:var(--tbd,var(--accent))}
.rp-bstat{flex:1 1 100%;font-size:11px;font-weight:600}
.rp-bwarn{color:var(--warn)}
.rp-bplus{font-size:11px;color:var(--ink-3);opacity:0;transition:opacity .1s}
.rp-bchip:hover .rp-bplus{opacity:1}
@media (hover: none){ .rp-bplus{opacity:.7} }

/* v0.41: toolbar groups, Stats */
.rp-cspace{flex:1;min-width:4px}
.rp-statsbtn{display:inline-flex;align-items:center;gap:5px}
.rp-statsbtn .rp-ico{width:15px;height:15px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linejoin:round;stroke-linecap:round}
.rp-stats{background:var(--paper)}
.rp-stbar{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:12px}
.rp-stbar .rp-hint{margin-left:auto}
.rp-stdate{display:inline-flex;align-items:center;gap:6px;font-size:13px;color:var(--ink-2)}
.rp-stdate input{font:inherit;font-size:13px;color:var(--ink);background:var(--sheet);border:1px solid var(--rule);border-radius:999px;padding:4px 10px}
.rp-kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:1px;background:var(--rule);border:1px solid var(--rule);border-radius:10px;overflow:hidden;margin-bottom:16px}
.rp-kpi{background:var(--sheet);padding:12px 16px}
.rp-kpil{font-size:10.5px;font-weight:600;letter-spacing:.12em;text-transform:uppercase;color:var(--ink-3)}
.rp-kpib{font-family:var(--display);font-weight:800;font-size:40px;line-height:1;margin:2px 0;font-variant-numeric:tabular-nums}
.rp-kpib small{font-size:22px;color:var(--ink-3);font-weight:600}
.rp-kpisub{font-size:12.5px;color:var(--ink-2)}
.rp-kpisub b{color:var(--ink)}
.rp-stgrid{display:flex;flex-wrap:wrap;gap:16px;align-items:flex-start;padding-bottom:24px}
.rp-stmain{flex:999 1 520px;min-width:0;display:flex;flex-direction:column;gap:16px}
.rp-stside{flex:1 1 320px;min-width:0;display:flex;flex-direction:column;gap:16px}
.rp-stcard{background:var(--sheet);border:1px solid var(--rule);border-radius:10px;padding:0 0 12px}
.rp-sthead{display:flex;align-items:baseline;justify-content:space-between;gap:10px;flex-wrap:wrap;padding:12px 16px 8px;border-bottom:1px solid var(--rule);margin-bottom:8px}
.rp-sthead h2{margin:0;font-family:var(--display);font-weight:700;font-size:22px;letter-spacing:.01em}
.rp-sthead span{font-size:12px;color:var(--ink-3)}
.rp-stnote{font-size:12px;color:var(--ink-3)}
.rp-stcats{padding:0 6px}
.rp-strow{width:100%;display:grid;grid-template-columns:min(45%,max(120px,var(--stname) + 70px)) minmax(0,1fr) 112px;align-items:center;gap:12px;padding:8px 10px;border:none;background:none;border-radius:8px;cursor:pointer;text-align:left;font:inherit;color:var(--ink)}
.rp-strow:hover{background:var(--paper)}
.rp-stcname{display:flex;align-items:center;gap:8px;font-weight:600;min-width:0}
.rp-stcname span:last-child{min-width:0;overflow-wrap:anywhere}
.rp-stcname .rp-ico{width:18px;height:18px;flex:none;fill:none;stroke:var(--ink-3);stroke-width:1.7;stroke-linejoin:round;stroke-linecap:round}
.rp-stcaret{flex:none;width:10px;font-size:10px;color:var(--ink-3)}
.rp-stbarw{display:block;height:20px;background:var(--sheet-alt);border-radius:5px;overflow:hidden}
.rp-stbar2{display:flex;height:100%;gap:2px}
.rp-stbar2 i{display:block;height:100%;min-width:2px}
.rp-stnum{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums;line-height:1.25}
.rp-stnum small{font-size:11.5px;color:var(--ink-3)}
.rp-stsub{margin:0 10px 8px 30px;padding:2px 0 2px 14px;border-left:2px solid var(--rule)}
.rp-stprow{display:grid;grid-template-columns:min(45%,max(110px,var(--stpname) + 20px)) minmax(0,1fr) 72px;gap:12px;align-items:center;padding:4px 0;font-size:13px}
.rp-stprow b{text-align:right;font-variant-numeric:tabular-nums}
.rp-stprow .rp-stnote{grid-column:1/-1;padding-left:16px;margin-top:-2px}
.rp-stpname{display:flex;align-items:center;gap:8px;min-width:0;overflow-wrap:anywhere}
.rp-stpname i{width:8px;height:8px;border-radius:50%;flex:none}
.rp-sttrack{display:block;height:8px;border-radius:4px;background:var(--sheet-alt);overflow:hidden}
.rp-sttrack i{display:block;height:100%;border-radius:4px;background:var(--mline)}
.rp-donut{position:relative;display:inline-flex;align-items:center;justify-content:center;width:64px;height:64px;border-radius:50%;flex:none}
.rp-donut::before{content:"";position:absolute;inset:11px;border-radius:50%;background:var(--sheet)}
.rp-donut>b,.rp-donut>div{position:relative;z-index:1;text-align:center}
.rp-donutbig small{display:block;font-size:11.5px;color:var(--ink-3)}
.rp-stcolw{padding:4px 16px 0}
.rp-stcols{display:flex;align-items:flex-end;gap:8px}
.rp-stcol{flex:1 1 0;min-width:0;display:flex;flex-direction:column;align-items:center;gap:5px;font-size:12px;color:var(--ink-3)}
.rp-stcol.rp-now{color:var(--ink);font-weight:700}
.rp-stcol>b{font-size:12px;color:var(--ink);font-variant-numeric:tabular-nums}
.rp-stcol>b small{font-size:12px;font-weight:500;color:var(--ink-3)}
.rp-stcolb{display:flex;flex-direction:column;gap:2px;width:100%;max-width:64px;border-radius:5px 5px 0 0;overflow:hidden}
.rp-stcolb i{display:block;min-height:2px}
.rp-stghost{border:1.5px dashed var(--rule);border-bottom:none;box-sizing:border-box}
.rp-stwhere{display:flex;flex-wrap:wrap;align-items:flex-start;gap:4px 12px;padding-left:16px}
.rp-donut{margin-top:6px}
.rp-stwhere .rp-stcats{flex:1 1 380px;min-width:0}
.rp-donutbig{width:150px;height:150px}
.rp-donutbig::before{inset:27px}
.rp-donutbig b{display:block;font-family:var(--display);font-weight:800;font-size:25px;line-height:1}
.rp-xnum{position:relative;cursor:help;white-space:nowrap}
.rp-xtip{display:none;position:absolute;right:-6px;bottom:calc(100% + 8px);width:min(330px,78vw);box-sizing:border-box;padding:12px 14px;border-radius:10px;background:var(--sheet);color:var(--ink);border:1px solid var(--rule);box-shadow:0 8px 26px rgba(28,34,48,.2);font:400 12.5px/1.45 var(--body);text-align:left;white-space:normal;z-index:20}
.rp-xnum:hover .rp-xtip,.rp-xnum:focus-visible .rp-xtip{display:block}
@media (hover:none){.rp-xnum:focus .rp-xtip{display:block}}
/* Covers the gap to the number, so the popup stays while the mouse crosses it. */
.rp-xtip::before{content:"";position:absolute;left:0;right:0;top:100%;height:12px}
.rp-xbig .rp-xtip::before{top:-12px}
.rp-xh{display:block;font-size:13.5px;margin-bottom:8px}
.rp-xt{display:grid;grid-template-columns:minmax(0,1fr) auto auto;gap:4px 12px;color:var(--ink-2)}
.rp-xt b{text-align:right;color:var(--ink)}
.rp-xn{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.rp-xm{color:var(--ink-3)}
.rp-xsum{grid-column:1/-1;border-top:1px solid var(--rule);margin:3px 0 1px}
.rp-xn.rp-xm{grid-column:1/-1}
/* In the tiles on top, which clip what's inside: fixed, so it isn't cut off. */
.rp-xbig .rp-xtip{position:fixed;right:auto;bottom:auto;margin-top:6px}
.rp-xbig .rp-outl{margin:0 0 0 8px}
.rp-xf{display:block;margin-top:9px;color:var(--ink-3)}
.rp-estall{font-weight:600;border-bottom:none}
.rp-estall .rp-sttag{color:var(--ink)}
.rp-esthead>span:nth-child(4),.rp-esthead>span:nth-child(5){text-align:right;white-space:nowrap}
.rp-heat{display:grid;gap:3px;padding:4px 16px 0;align-items:center}
.rp-heat i{display:block;height:20px;border-radius:4px;background:var(--sheet-alt)}
.rp-heatd,.rp-heath{font-size:11.5px;color:var(--ink-3)}
.rp-heath{text-align:center;white-space:nowrap}
.rp-stcolor{cursor:pointer;display:inline-flex;border-radius:50%}
.rp-stkey{width:14px;height:14px;border-radius:4px;flex:none;display:inline-block}
.rp-stkey.rp-stcolor{border-radius:4px}
.rp-stcolor{position:relative}
.rp-stcolor::after{content:"";position:absolute;inset:-6px}
.rp-stcolor:hover{outline:2px solid var(--ink-3);outline-offset:2px}
.rp-outl{position:relative;display:inline-flex;align-items:center;justify-content:center;width:15px;height:15px;margin:0 6px;border-radius:50%;border:1px solid var(--ink-3);color:var(--ink-3);font:italic 700 10px/1 Georgia,serif;vertical-align:middle;cursor:help}
.rp-heat i.rp-heatf{background:none;box-shadow:inset 0 0 0 1px var(--sheet-alt)}
.rp-runbar b small,#${FLOAT_ID} b small{font-weight:500;opacity:.8}
.rp-pace{font-size:13px;margin:-2px 0 10px;color:var(--ink-2)}
.rp-stunt{padding:10px 16px 0}
.rp-sttagrow b small{font-weight:500;color:var(--ink-3)}
.rp-estrow{display:grid;grid-template-columns:minmax(70px,min(30%,150px)) 44px minmax(0,1fr) 74px;gap:10px;align-items:center;padding:7px 16px;border-bottom:1px solid var(--sheet-alt);font-size:13px}
.rp-estrow>b{text-align:right;white-space:nowrap}
.rp-esthead{font-size:11.5px;color:var(--ink-3);border-bottom:1px solid var(--rule)}
.rp-esthead span:last-child{text-align:right}
.rp-stn{text-align:right;color:var(--ink-3)}
.rp-sttag{font-weight:600;color:var(--accent);min-width:0}
.rp-div{position:relative;display:block;height:12px;background:var(--sheet-alt);border-radius:3px}
.rp-div i{position:absolute;top:0;bottom:0;border-radius:3px}
.rp-div .rp-div0{left:50%;top:-3px;bottom:-3px;width:1.5px;background:var(--mline);border-radius:0}
.rp-divover{background:var(--warn)}
.rp-divunder{background:var(--accent)}
.rp-divlab{display:flex;justify-content:space-between}
.rp-warntxt{color:var(--warn)}
.rp-oktxt{color:var(--ink);font-weight:600}
.rp-stfoot{font-size:12.5px;color:var(--ink-2);padding:10px 16px 0}
.rp-stblocks{display:flex;flex-direction:column;gap:12px;padding:4px 16px}
.rp-stblock>div{display:flex;justify-content:space-between;gap:8px;font-size:13px;margin-bottom:4px}
.rp-stblock>div span:first-child{font-weight:600}
.rp-stblock>div span:last-child{color:var(--ink-3)}
.rp-stblock b{color:var(--ink)}
.rp-stbig{height:11px;border-radius:6px;background:var(--tbg,var(--accent-soft))}
.rp-stbig i{background:var(--tbd,var(--accent));border-radius:6px}
.rp-stoff{margin:12px 16px 0;padding-top:10px;border-top:1px solid var(--rule)}
.rp-stoff>div:first-child{display:flex;justify-content:space-between;font-size:13px;font-weight:600;margin-bottom:6px}
.rp-stoffbar{height:9px;border-radius:5px;overflow:hidden;margin-bottom:6px}
.rp-stgoals{display:flex;flex-direction:column;gap:12px;padding:4px 16px}
.rp-stgoal{display:grid;grid-template-columns:44px minmax(0,1fr);gap:12px;align-items:center}
.rp-ring{position:relative;display:flex;align-items:center;justify-content:center;width:44px;height:44px;border-radius:50%}
.rp-ring::before{content:"";position:absolute;inset:5px;border-radius:50%;background:var(--sheet)}
.rp-ring b{position:relative;font-size:10.5px;font-variant-numeric:tabular-nums}
.rp-stgname{font-weight:600;font-size:13.5px}
.rp-sttags{display:flex;flex-direction:column;gap:6px;padding:0 16px}
.rp-sttagrow{display:grid;grid-template-columns:minmax(70px,min(34%,150px)) minmax(0,1fr) 92px 30px;gap:8px;align-items:center;font-size:13px}
.rp-sttagrow b{text-align:right;font-variant-numeric:tabular-nums}
.rp-sthide{width:30px;height:30px;border:none;background:none;border-radius:6px;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;opacity:.45}
.rp-sthide:hover{opacity:1;background:var(--paper)}
.rp-sthide .rp-ico{width:16px;height:16px;fill:none;stroke:var(--ink-2);stroke-width:1.8;stroke-linecap:round}
.rp-stinherit{margin:10px 16px 0}
.rp-sthidden{display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin:10px 16px 0;padding-top:10px;border-top:1px solid var(--rule);font-size:12px;color:var(--ink-3)}
.rp-sthidden button{border:1px dashed var(--ink-3);background:none;border-radius:999px;padding:3px 10px;font:inherit;font-size:12px;color:var(--ink-2);cursor:pointer}
.rp-sthidden button:hover{border-style:solid;color:var(--ink)}
.rp-stempty{max-width:560px;margin:40px auto;background:var(--sheet);border:1px solid var(--rule);border-radius:12px;padding:22px 26px;line-height:1.55}
@media (max-width: 760px){
  #${PANEL_ID} .rp-stbar .rp-hint{display:none}
  #${PANEL_ID} .rp-kpis{grid-template-columns:1fr 1fr}
  #${PANEL_ID} .rp-kpib{font-size:30px}
  #${PANEL_ID} .rp-strow{grid-template-columns:minmax(0,1fr) 92px;gap:6px 10px}
  #${PANEL_ID} .rp-stbarw{grid-column:1/-1;grid-row:2;height:12px}
  #${PANEL_ID} .rp-stprow{grid-template-columns:minmax(0,1fr) 64px}
  #${PANEL_ID} .rp-stprow .rp-sttrack{display:none}
  #${PANEL_ID} .rp-stsub{margin-left:14px}
  #${PANEL_ID} .rp-donutbig{width:140px;height:140px}
  #${PANEL_ID} .rp-donutbig::before{inset:24px}
  #${PANEL_ID} .rp-estrow{grid-template-columns:minmax(0,1fr) 40px 74px}
  #${PANEL_ID} .rp-estrow .rp-div,#${PANEL_ID} .rp-esthead .rp-divlab{display:none}
  #${PANEL_ID} .rp-xbig .rp-xtip{left:11vw}
  #${PANEL_ID} .rp-heat{padding:4px 12px 0;gap:2px}
  .rp-heatodd{visibility:hidden}
}

.rp-ts,.rp-mback,.rp-sdaypick{display:none}
/* Touch screens: no hover tooltips. */
@media (hover: none){
  .rp-tip{display:none!important}
  /* No hover on touch screens (phones, tablets, unfolded foldables): keep ⋮ visible, it opens everything else. */
  #${PANEL_ID} .rp-card .rp-actions{display:flex;background:none;box-shadow:none}
  #${PANEL_ID} .rp-card .rp-actions .rp-act:not(.rp-kebab){display:none}
  #${PANEL_ID} .rp-kebab{font-size:18px;padding:2px 8px!important}
  /* Categories, projects and milestones: ⋯ always shows (like ⋮ on cards); press and hold opens it on a phone. */
  #${PANEL_ID} .rp-mitem .rp-nmenu{opacity:1}
  #${PANEL_ID} .rp-mitem{-webkit-touch-callout:none}
}
/* Phones: holding a row opens its menu, so it isn't picked up to drag (nothing to drop it on in one column). */
@media (hover: none) and (max-width: 760px){ #${PANEL_ID} .rp-mitem{-webkit-user-drag:none} }
/* Phones: a layout of its own. Tabs move to a bottom bar, one column at a time, ⋮ for actions. */
@media (max-width: 760px){
  #${PANEL_ID}{align-items:stretch;justify-content:stretch}
  #${PANEL_ID} .rp-panel{width:100vw!important;height:100%!important;max-width:none!important;border-radius:0!important}
  #${PANEL_ID} .rp-header{padding:8px 12px 6px;gap:6px;position:relative;z-index:60}
  #${PANEL_ID} .rp-hrow{height:auto;flex-wrap:wrap;gap:6px}
  #${PANEL_ID} .rp-brand{display:none}
  #${PANEL_ID} .rp-big{font-size:26px;line-height:1.15}
  #${PANEL_ID} .rp-runbar{max-width:100%;flex:1 1 100%;font-size:12.5px}
  #${PANEL_ID} .rp-plantop{flex:1 1 100%;min-width:0;overflow-x:auto}
  #${PANEL_ID} .rp-controls{gap:6px;min-height:0}
  #${PANEL_ID} .rp-controls .rp-pill{height:32px;padding:0 10px;font-size:13px}
  #${PANEL_ID} .rp-controls .rp-icon{width:32px;padding:0}
  #${PANEL_ID} .rp-refresh{display:none}
  #${PANEL_ID} .rp-controls [data-act-global="close"]{margin-left:auto}
  #${PANEL_ID} .rp-tl{display:none}
  #${PANEL_ID} .rp-ts{display:inline}
  /* bottom tab bar */
  .rp-toast{bottom:84px;width:max-content;max-width:calc(100vw - 32px);box-sizing:border-box;border-radius:18px;z-index:55}
  #${PANEL_ID} .rp-viewtabs{position:fixed;left:0;right:0;bottom:0;z-index:50;display:flex;justify-content:space-around;border-radius:0;border:none;border-top:1px solid var(--rule);
    background:var(--sheet);padding:6px 4px calc(6px + env(safe-area-inset-bottom));margin:0;box-shadow:0 -6px 20px rgba(28,34,48,.06)}
  #${PANEL_ID} .rp-viewtabs .rp-pill{flex:1;height:36px;padding:0 2px;font-size:12.5px;border-radius:10px}
  #${PANEL_ID} .rp-body{padding-bottom:calc(56px + env(safe-area-inset-bottom));min-width:0;overflow-x:hidden}
  /* one column */
  #${PANEL_ID} .rp-cols{flex-direction:column;width:100%;min-width:0}
  #${PANEL_ID} .rp-left{display:none}
  #${PANEL_ID} .rp-right{width:100%;max-width:none;box-sizing:border-box;min-width:0;padding:10px 12px}
  #${PANEL_ID} .rp-single{padding:10px 12px 0;min-width:0}
  #${PANEL_ID} .rp-days{display:flex;flex-direction:column;gap:10px}
  #${PANEL_ID} .rp-dcols{display:contents}
  #${PANEL_ID} .rp-days .rp-dsum{flex-direction:row;bottom:-10px}
  #${PANEL_ID} .rp-dcol{flex:none;min-width:0;width:100%;box-sizing:border-box}
  #${PANEL_ID} .rp-months{grid-template-columns:1fr;padding:10px 12px 20px}
  #${PANEL_ID} .rp-wrow{grid-template-columns:1fr}
  #${PANEL_ID} .rp-gut{flex-direction:row;align-items:center;justify-content:flex-start;padding:10px 0 6px;text-align:left;flex-wrap:wrap}
  #${PANEL_ID} .rp-dow{display:none}
  #${PANEL_ID} .rp-mcoltog{display:none}
  #${PANEL_ID} .rp-weeks.rp-wmcol .rp-mgroup{grid-template-columns:minmax(0,1fr)}
  #${PANEL_ID} .rp-weeks.rp-wmcol .rp-mplan{display:none}
  #${PANEL_ID} .rp-weeks.rp-wmcol .rp-mbars{display:block}
  #${PANEL_ID} .rp-mbars{top:0;margin-left:0}
  #${PANEL_ID} .rp-wrow .rp-grid,#${PANEL_ID} .rp-wrow .rp-wdue{display:none}
  #${PANEL_ID} .rp-wrow .rp-box{background:var(--sheet)}
  /* master list: one column at a time, with Back */
  #${PANEL_ID} .rp-tools .rp-hint{display:none}
  #${PANEL_ID} .rp-tools .rp-hint.rp-pgwhy{display:block}
  #${PANEL_ID} .rp-pgwhylong{display:none}
  #${PANEL_ID} .rp-pgwhyshort{display:inline}
  #${PANEL_ID} .rp-process .rp-tools.rp-pgby{flex-wrap:nowrap}
  #${PANEL_ID} .rp-tools{flex-wrap:wrap;gap:8px}
  #${PANEL_ID} .rp-mback{display:inline-flex;align-self:flex-start;margin:4px 0 8px}
  #${PANEL_ID} .rp-miller{overflow:visible}
  #${PANEL_ID} .rp-miller .rp-mcol{display:none;border:none;margin:0;padding:0}
  #${PANEL_ID} .rp-miller .rp-mcol:last-child{display:flex;width:100%;max-width:none;flex:1}
  #${PANEL_ID} .rp-mkey,#${PANEL_ID} .rp-key{display:none}
  /* schedule: one day at a time, picked from a strip of the week's days */
  #${PANEL_ID} .rp-sdaypick{display:grid;grid-template-columns:repeat(7,1fr);gap:4px;margin:4px 0 8px}
  #${PANEL_ID} .rp-sdaypick button{display:flex;flex-direction:column;align-items:center;gap:1px;border:1px solid var(--rule);background:var(--sheet);border-radius:10px;padding:5px 0;font:inherit;color:var(--ink-2)}
  #${PANEL_ID} .rp-sdaypick small{font-size:10px;text-transform:uppercase;letter-spacing:.06em;color:var(--ink-3)}
  #${PANEL_ID} .rp-sdaypick b{font-family:var(--display);font-size:20px;line-height:1}
  #${PANEL_ID} .rp-sdaypick .rp-t b{color:var(--accent)}
  #${PANEL_ID} .rp-sdaypick .rp-on{background:var(--ink);border-color:var(--ink)}
  #${PANEL_ID} .rp-sdaypick .rp-on small,#${PANEL_ID} .rp-sdaypick .rp-on b{color:var(--paper)}
  #${PANEL_ID} .rp-sgrid-head,#${PANEL_ID} .rp-sgrid{grid-template-columns:48px 1fr}
  #${PANEL_ID} .rp-shead:not(.rp-sday),#${PANEL_ID} .rp-ucell:not(.rp-sday),#${PANEL_ID} .rp-scol:not(.rp-sday){display:none}
  #${PANEL_ID} .rp-sgrid-head:not(.rp-untimed){display:none}
  #${PANEL_ID} .rp-schbar .rp-vsep{display:none}
  /* triage */
  #${PANEL_ID} .rp-pghead .rp-pgname{flex:1 1 100%;font-size:17px}
  #${PANEL_ID} .rp-pghead .rp-ico + .rp-pgname{flex-basis:calc(100% - 26px)}
  #${PANEL_ID} .rp-pghead > span[style]{display:none}
  #${PANEL_ID} .rp-pgroup{padding:10px 12px}
  #${PANEL_ID} .rp-pcard{padding:14px 14px;border-radius:12px}
  #${PANEL_ID} .rp-ptitle{font-size:24px}
  #${PANEL_ID} .rp-pctx .rp-cbody{max-height:28vh}
  #${PANEL_ID} .rp-pkeys{grid-template-columns:1fr 1fr}
  #${PANEL_ID} .rp-pkey{padding:10px;font-size:13.5px}
  #${PANEL_ID} .rp-pkey kbd,#${PANEL_ID} .rp-pskip .rp-hint{display:none}
  #${PANEL_ID} .rp-process .rp-tools .rp-primary{width:100%;justify-content:center}
  #${PANEL_ID} .rp-schbar{flex-wrap:wrap}
  #${PANEL_ID} .rp-schbar .rp-hint{display:none}
  /* tasks: just ⋮ */
  #${PANEL_ID} .rp-actions{display:flex;position:static;box-shadow:none;background:none;flex:none;align-self:center;transform:none}
  #${PANEL_ID} .rp-actions .rp-act:not(.rp-kebab){display:none}
  #${PANEL_ID} .rp-kebab{font-size:18px;padding:4px 8px!important}
  .rp-modal{min-width:0;max-width:94vw;box-sizing:border-box}
}

/* A phone on its side: the header is one slim row (two if it has to be), so there's room for the view. */
@media (min-width: 560px) and (max-height: 500px) and (hover: none){
  #${PANEL_ID}{align-items:stretch;justify-content:stretch}
  #${PANEL_ID} .rp-panel{width:100vw!important;height:100%!important;max-width:none!important;border-radius:0!important}
  #${PANEL_ID} .rp-header{flex-direction:row;align-items:center;gap:8px;padding:4px calc(10px + env(safe-area-inset-right)) 4px calc(10px + env(safe-area-inset-left))}
  /* a fixed width, so the tabs stay in one spot; with a timer or people to pick, those take the title's place */
  #${PANEL_ID} .rp-hrow{flex:0 0 122px;height:auto;min-width:0;flex-wrap:nowrap;gap:8px;overflow-x:auto;scrollbar-width:none}
  #${PANEL_ID} .rp-hrow:has(.rp-runbar,.rp-plantop) .rp-titles,#${PANEL_ID} .rp-runbar b small{display:none}
  #${PANEL_ID} .rp-brand,#${PANEL_ID} .rp-runtext,#${PANEL_ID} .rp-controls .rp-tl,#${PANEL_ID} .rp-controls [data-act-global="keys"],#${PANEL_ID} .rp-refresh{display:none}
  #${PANEL_ID} .rp-controls .rp-ts{display:inline}
  #${PANEL_ID} .rp-big{font-size:20px;line-height:1.2}
  #${PANEL_ID} .rp-runbar{flex:none;padding:2px 3px 2px 9px;font-size:12px}
  #${PANEL_ID} .rp-hrow:has(.rp-plantop){flex-wrap:wrap;gap:4px}
  #${PANEL_ID} .rp-plantop{flex:none;max-width:100%;overflow-x:auto;scrollbar-width:none}
  #${PANEL_ID} .rp-controls{flex:1 1 auto;min-width:0;min-height:0;gap:5px}
  #${PANEL_ID} .rp-controls .rp-pill,#${PANEL_ID} .rp-controls .rp-pill:not(.rp-icon){height:28px;padding:0 6px;font-size:12.5px}
  #${PANEL_ID} .rp-controls .rp-icon{width:28px;padding:0}
  #${PANEL_ID} .rp-dayfoot{padding:3px 0;margin:0 12px}
  #${PANEL_ID} .rp-body{padding-left:env(safe-area-inset-left);padding-right:env(safe-area-inset-right)}
}

/* modals */
.rp-modal-bg{position:fixed;inset:0;z-index:30;background:rgba(16,19,24,.3);display:flex;align-items:center;justify-content:center;font-family:var(--body)}
.rp-modal{background:var(--sheet);color:var(--ink);border:1px solid var(--rule);border-radius:12px;padding:18px 20px;min-width:340px;box-shadow:var(--shadow)}
.rp-modal-title{font-family:var(--display);font-weight:700;font-size:22px;margin-bottom:10px}
.rp-row{display:flex;gap:6px;margin-top:8px;align-items:center}
.rp-row button{border:1px solid var(--rule);background:var(--sheet);padding:6px 12px;border-radius:999px;cursor:pointer;font:inherit;font-size:13px;color:var(--ink)}
.rp-row .rp-primary{background:var(--ink);color:var(--paper);border-color:var(--ink)}
.rp-date{font:inherit;padding:5px 10px;border:1px solid var(--rule);border-radius:999px;background:var(--paper);color:var(--ink)}
/* v0.8.1: how many days the Days view shows */
.rp-dayn .rp-pill{padding:4px 10px}
.rp-days.rp-n3 .rp-dcol{min-width:220px}
.rp-days.rp-n5 .rp-dcol{min-width:150px}
/* Weeks grouped by month: the month plan beside its weeks, or pinned at the top (column hidden, and on phones) */
.rp-weeks{--mcolw:220px}
.rp-dow-m{display:none}
.rp-weeks.rp-wmcol .rp-dow{grid-template-columns:var(--mcolw) var(--gut) 1fr}
.rp-weeks.rp-wmcol .rp-dow-m{display:flex;align-items:center;gap:6px;font-size:10.5px;font-weight:600;letter-spacing:.12em;text-transform:uppercase;color:var(--ink-3);padding:0 12px 6px;align-self:end}
.rp-mgroup{display:grid;grid-template-columns:minmax(0,1fr);width:100%}
.rp-weeks.rp-wmcol .rp-mgroup{grid-template-columns:var(--mcolw) minmax(0,1fr)}
.rp-mplan{display:none;border-top:1.5px solid var(--wkline);background:var(--paper);background-image:repeating-linear-gradient(135deg,transparent 0 9px,var(--dline) 9px 10px);border-left:1px solid var(--rule)}
.rp-weeks.rp-wmcol .rp-mplan{display:block}
.rp-mpsticky{position:sticky;top:34px;padding:12px 10px 14px}
.rp-mpsticky .rp-mbig{font-size:26px;cursor:pointer}
.rp-mpsticky .rp-gsmall{margin:3px 0 8px}
.rp-mpsticky .rp-tasks{padding:0;max-width:none}
.rp-mplan.rp-over{box-shadow:inset 0 0 0 2px var(--accent)}
.rp-mbars{position:sticky;top:34px;z-index:4;margin-left:var(--gut)}
.rp-weeks.rp-wmcol .rp-mbars{display:none}
.rp-mbar{display:none;margin:8px 0 10px;border:1px solid var(--rule);border-radius:10px;background:var(--sheet);box-shadow:0 6px 18px rgba(28,34,48,.08)}
.rp-mbar.rp-on{display:block}
.rp-mbarhead{display:flex;align-items:center;gap:14px;padding:8px 12px}
.rp-mbarname{display:flex;flex-direction:column;line-height:1.05;cursor:pointer;flex:none}
.rp-mbarname b{font-family:var(--display);font-weight:800;font-size:21px;letter-spacing:.04em;text-transform:uppercase}
.rp-mbarname small{font-size:10px;font-weight:600;letter-spacing:.12em;text-transform:uppercase;color:var(--ink-3)}
.rp-mchips{display:flex;flex-wrap:wrap;gap:6px;flex:1;min-width:0}
.rp-mchip{display:inline-flex;align-items:center;gap:5px;max-width:220px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:12.5px;padding:3px 9px;border-radius:999px;background:var(--chip-hover);border:1px solid var(--rule)}
.rp-mchip svg{width:12px;height:12px;flex:none}
.rp-mchipnone{font-size:12px;color:var(--ink-3)}
.rp-mbarbody{border-top:1px solid var(--rule);max-height:50vh;overflow:auto}
.rp-mbarbody .rp-tasks{max-width:none}
.rp-mbar.rp-over{box-shadow:0 0 0 2px var(--accent)}
.rp-days .rp-dcol.rp-wkend{flex:.55;min-width:84px}
@media (min-width:761px){.rp-days.rp-n7 .rp-wkend .rp-dmon{display:none}} /* no room beside the number; the title has the month */
.rp-mcoltog{display:inline-flex;align-items:center;justify-content:center;width:22px;height:22px;padding:0;border:1px solid transparent;border-radius:6px;background:none;color:var(--ink-3);cursor:pointer;flex:none}
.rp-mcoltog:hover{border-color:var(--rule);background:var(--sheet);color:var(--ink)}
.rp-mcoltog .rp-ico{width:15px;height:15px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linejoin:round}
.rp-addday::placeholder{opacity:1}
/* Weeks: plain task rows (a card shows on hover), a touch heavier; under each, just its due date and estimate */
.rp-wrow .rp-tasks .rp-text{font-weight:500;color:var(--ink)}
.rp-wrow .rp-tasks>.rp-card{border-radius:8px;background:transparent;border-color:transparent;margin:0;width:fit-content;max-width:100%;box-sizing:border-box;padding-right:10px}
.rp-wrow .rp-tasks>.rp-card:hover{background:var(--chip-hover);border-color:var(--rule)}
.rp-wrow .rp-tasks .rp-meta>.rp-plan,.rp-wrow .rp-tasks .rp-meta>.rp-tracked{display:none}
/* Weeks: a planned project is a bold row with its flag, not a bar */
.rp-wrow .rp-tasks>.rp-proj{border-color:transparent;background:transparent;width:fit-content;max-width:100%;margin:0}
.rp-wrow .rp-tasks>.rp-proj:hover,.rp-wrow .rp-tasks>.rp-proj.rp-open{border-color:var(--rule);background:var(--chip-hover)}
.rp-wrow .rp-tasks>.rp-proj>.rp-phead{font-size:14px;font-weight:650;padding-right:12px}
/* Text keeps a soft outline in the color behind it (the week's first day's), so a day's line or number never cuts through */
.rp-wrow{--halo:var(--sheet)}
.rp-wrow.rp-walt{--halo:var(--month-alt)}
.rp-wrow .rp-tasks .rp-text,.rp-wrow .rp-tasks .rp-meta,.rp-wrow .rp-tasks .rp-phead{text-shadow:0 0 2px var(--halo),0 0 2px var(--halo),0 0 4px var(--halo)}
/* Hover buttons: one icon each */
#${PANEL_ID} .rp-act.rp-iact{padding:3px!important;border-radius:6px;display:inline-flex;align-items:center;justify-content:center;line-height:0}
.rp-aico{width:15px;height:15px;display:block;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
.rp-aico .rp-fill{fill:currentColor;stroke:none}
.rp-actions,.rp-pacts{align-items:center}
@media (max-width: 600px){#${PANEL_ID} .rp-kebab .rp-aico{width:19px;height:19px}}
/* View keys: little key caps on the tabs while you point at the tab bar */
.rp-viewtabs .rp-pill{position:relative}
.rp-cap{position:absolute;top:-8px;right:-3px;z-index:2;font:700 10px/1 var(--body);color:var(--ink-2);background:var(--sheet);border:1px solid var(--rule);border-bottom-width:2px;border-radius:4px;padding:2px 4px;opacity:0;pointer-events:none;transition:opacity .12s}
.rp-cap:empty{display:none}
@media (hover:hover){.rp-viewtabs:hover .rp-cap{opacity:1}}
/* Month plan column: a project's name keeps its room; its due date wraps under it if there isn't space */
.rp-mplan .rp-phead{flex-wrap:wrap;row-gap:0}
.rp-mplan .rp-phead>.rp-count{order:1}
.rp-mplan .rp-phead>.rp-chip{order:2;margin-left:48px;flex:0 0 auto;font-size:11.5px;font-weight:500}
/* Categories, projects and milestones read a touch heavier than tasks */
.rp-mitem[data-node] .rp-mlab,.rp-trow[data-node] .rp-plabel{font-weight:500}
.rp-mitem[data-node] .rp-mlab .rp-edit{font-weight:500}
/* Dialogs that are mostly a message stay a readable width */
.rp-delopt{margin-bottom:8px;line-height:1.45}
.rp-delnote{font-size:12px;color:var(--ink-3)}
.rp-modal .rp-row.rp-choices{flex-direction:column;align-items:stretch;gap:8px}
.rp-modal .rp-row.rp-choices button{font-size:14px}
.rp-modal:has(.rp-narrow){max-width:min(440px,94vw);box-sizing:border-box}
/* Click a category, project or milestone's name in its menu to rename it */
.rp-ntitle{cursor:text;border-radius:6px;margin-left:-4px;padding:0 4px}
.rp-ntitle:hover{background:var(--chip-hover);box-shadow:inset 0 0 0 1px var(--rule)}
.rp-ntitle-input{font-family:var(--display);font-weight:700;font-size:22px;margin:0 0 10px -4px;padding:0 4px;width:100%;box-sizing:border-box;border:1px solid var(--accent);border-radius:6px;background:var(--sheet);color:var(--ink);outline:none}
.rp-chip.rp-tracked[data-act]{cursor:pointer;font:inherit;border:none;background:none;margin:0;padding:0;color:inherit}
.rp-chip.rp-tracked[data-act]:hover{color:var(--ink)}
.rp-modal:has(.rp-tmrows){width:min(530px,94vw);box-sizing:border-box}
.rp-tmtask{margin:0 0 6px}
.rp-tmrows{max-height:50vh;overflow:auto;font-size:13px;margin:-6px;padding:6px} /* room for the ring around the box you're in, which would be cut off */
.rp-tmday{width:92px;flex:none;box-sizing:border-box;color:var(--ink-2)}
input.rp-tmday{width:132px;color:var(--ink)}
.rp-tmrow b{margin-left:auto;font-weight:600;font-variant-numeric:tabular-nums;white-space:nowrap}
.rp-tmnow{color:var(--ink-3)}
.rp-row .rp-tmdel{border:none;background:none;padding:2px 6px;color:var(--ink-3);font-size:16px;line-height:1}
.rp-row .rp-tmdel:hover{color:var(--warn)}
.rp-date.rp-bad{border-color:var(--warn)}
@media (max-width:480px){.rp-tmrow{flex-wrap:wrap}.rp-tmrow .rp-tmday{width:100%}}

/* Time on a project itself */
.rp-dproj .rp-dpico{display:flex;flex:none;width:15px;margin-top:2px}
.rp-dproj .rp-dpico .rp-ico{width:16px;height:16px;fill:none;stroke-width:1.7;stroke-linejoin:round;stroke-linecap:round}
.rp-dpname{font-weight:600;overflow-wrap:anywhere}
.rp-dproj button.rp-chip{border:none;background:none;margin:0;padding:0;font:inherit;cursor:pointer}
.rp-trow{position:relative}
.rp-go{position:absolute;right:6px;top:50%;transform:translateY(-50%);opacity:0;pointer-events:none}
.rp-trow:hover>.rp-go,.rp-go:focus-visible,.rp-go.rp-running{opacity:1;pointer-events:auto}
.rp-pacts .rp-go{position:static;transform:none;opacity:1;pointer-events:auto}
@media (hover:none){.rp-go:not(.rp-running){display:none}}
/* On a phone the × always shows, since a project's line has no ⋮. */
@media (hover:none),(max-width:760px){#${PANEL_ID} .rp-card.rp-dproj .rp-actions .rp-act.rp-iact{display:inline-flex}}
.rp-ntoday{display:flex;flex-wrap:wrap;align-items:center;gap:6px}
.rp-ntoday span{color:var(--ink-3);font-size:12px}
.rp-ntoday .rp-planbtn.rp-on{border-style:solid;background:var(--accent-soft)}
`;

