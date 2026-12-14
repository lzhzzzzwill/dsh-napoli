/**
 * dsh-napoli 浏览器半侧：侧边栏「事务所」页面。
 *
 * 手写格式（不需要构建）：window.__ModuleLoader__.load 注册一个 lazy factory，
 * id 必须等于包名；React 从宿主的模块表取，不自己安装。
 *
 * 挂载点：
 *   sidebar.panellist -> 侧边栏图标（点它，主区切到下面的 main 面板）
 *   main (key: dsh-napoli) -> 页面本体
 *
 * 数据来自 Host 半侧注册的 /api/dsh-napoli/{state,act}，同源 fetch，轮询 2s。
 * @author willzh
 */
window.__ModuleLoader__.load({
  id: 'dsh-napoli',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useState, useEffect, useRef } = React;

    const STATE_URL = '/api/dsh-napoli/state';
    const ACT_URL = '/api/dsh-napoli/act';
    const SKILLS_URL = '/api/dsh-napoli/skills';
    const POLL_MS = 2000;

    const CSS = `
      @property --npl-scale{syntax:'<number>';inherits:true;initial-value:1}
      @property --npl-pan-x{syntax:'<length>';inherits:true;initial-value:0px}
      @property --npl-pan-y{syntax:'<length>';inherits:true;initial-value:0px}
      .npl-root{height:100%;min-height:480px;display:flex;flex-direction:column;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font-size:13px;line-height:1.5;box-sizing:border-box}
      .npl-head{display:flex;align-items:center;gap:12px;flex-wrap:wrap;padding:14px 20px;border-bottom:1px solid var(--dsw-alias-border-l1);flex:none}
      .npl-title{font-size:15px;font-weight:600;letter-spacing:.2px}
      .npl-meta{font-size:12px;color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums}
      .npl-spacer{flex:1}
      .npl-btn{appearance:none;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);border-radius:8px;padding:6px 12px;font-size:12px;line-height:1.4;cursor:pointer;transition:background .15s,border-color .15s,filter .15s;white-space:nowrap}
      .npl-btn:hover:not(:disabled){background:var(--dsw-alias-bg-layer-2);border-color:var(--dsw-alias-border-l1)}
      .npl-btn:disabled{opacity:.5;cursor:default}
      .npl-btn-mini{padding:3px 9px;font-size:11px;flex:none}
      .npl-btn-primary{border-color:transparent;background:var(--dsw-alias-brand-primary);color:#fff}
      .npl-btn-primary:hover:not(:disabled){filter:brightness(1.08);background:var(--dsw-alias-brand-primary)}
      .npl-scope{margin:6px 20px;padding:4px 10px;border:1px solid #dcd4be;border-radius:5px;flex:none}
      .npl-scope summary{padding:4px 0;cursor:pointer;overflow-wrap:anywhere}
      .npl-scope>summary{font-weight:600}
      .npl-scope form{max-height:30vh;overflow:auto;padding:2px 0 5px}
      .npl-scope-actions{display:flex;gap:6px;padding:4px 0}
      .npl-workspace{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:start;gap:8px;padding:4px 0;border-top:1px solid #e2dcca}
      .npl-workspace ul{margin:0 0 4px 14px;padding:0 0 0 12px;border-left:2px solid #cbd8ce;list-style:none}
      .npl-workspace li{padding:3px 0;overflow-wrap:anywhere}
      .npl-chat-link{font:inherit;color:#35656c;background:none;border:0;padding:0;cursor:pointer;text-align:left;overflow-wrap:anywhere}
      .npl-chat-link:hover{text-decoration:underline}
      .npl-btn-on{border-color:var(--dsw-alias-brand-primary);color:var(--dsw-alias-brand-primary)}
      .npl-live-h{font-size:11px;letter-spacing:.5px;color:var(--dsw-alias-label-secondary)}
      .npl-live-dot{width:6px;height:6px;border-radius:50%;display:inline-block;flex:none}
      .npl-note{margin:10px 20px 0;padding:8px 12px;border-radius:8px;background:var(--dsw-alias-bg-layer-1);border:1px solid var(--dsw-alias-border-l1);color:var(--dsw-alias-label-secondary);font-size:12px}
      .npl-note-error{border-color:var(--dsw-alias-state-error-primary);color:var(--dsw-alias-state-error-primary)}
      .npl-body{display:flex;flex:1;min-height:0}
      .npl-main{flex:1;min-width:0;overflow:auto;padding:16px 20px 28px}
      .npl-h3{margin:20px 0 10px;font-size:13px;font-weight:600}
      .npl-dispatch{display:flex;gap:8px;margin-top:8px;padding:0 0 2px}
      .npl-select-mini{flex:none;width:88px;padding:2px 6px;font-size:11px}
      .npl-input{flex:1;min-width:0;appearance:none;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);padding:6px 10px;font-size:12px;font-family:inherit}
      .npl-input:focus{outline:none;border-color:var(--dsw-alias-brand-primary)}
      .npl-select{flex:none;width:96px}
      .npl-ticket{display:flex;align-items:center;gap:10px;padding:9px 12px;border:1px solid var(--dsw-alias-border-l1);border-radius:10px;margin-bottom:8px;background:var(--dsw-alias-bg-layer-1)}
      .npl-ticket-id{font-size:11px;color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums;width:34px;flex:none}
      .npl-ticket-title{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .npl-prog{width:110px;flex:none;display:flex;align-items:center;gap:6px}
      .npl-prog b{font-size:11px;font-weight:500;color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums;width:32px;text-align:right;flex:none}
      .npl-chip{font-size:11px;padding:2px 7px;border-radius:999px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-secondary);flex:none}
      .npl-empty{padding:18px;border:1px dashed var(--dsw-alias-border-l2);border-radius:10px;color:var(--dsw-alias-label-secondary);font-size:12px;text-align:center}
      .npl-side{width:290px;flex:none;border-left:1px solid var(--dsw-alias-border-l1);overflow:auto;padding:14px 16px 28px}
      .npl-side-h{margin:0 0 10px;font-size:11px;font-weight:600;color:var(--dsw-alias-label-secondary);letter-spacing:.6px}
      .npl-ev{display:flex;gap:8px;font-size:12px;padding:6px 0;border-bottom:1px solid var(--dsw-alias-border-l1)}
      .npl-ev:last-child{border-bottom:0}
      .npl-ev time{flex:none;color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums;font-size:11px;padding-top:1px;width:36px}
      .npl-skeleton{padding:40px 24px;color:var(--dsw-alias-label-secondary);font-size:13px}
      .npl-err{padding:40px 24px;color:var(--dsw-alias-state-error-primary);font-size:13px}
      .npl-root{container-type:inline-size}
      .npl-head{padding:14px 20px;gap:10px}
      .npl-title{display:flex;align-items:center;gap:10px;font-size:18px}
      .npl-brand{display:inline-grid;place-items:center;background:#36564a;color:#f2e5bf;width:34px;height:34px;border-radius:9px}
      .npl-main{padding-top:12px}
      .npl-cell,.npl-figure{position:absolute;width:0;height:0}
      .npl-figure .npl-sprite,.npl-nameplate,.npl-action,.npl-speech{position:absolute;display:block}
      .npl-figure{z-index:2}
      .npl-figure:focus-within,.npl-figure[open]{z-index:5}
      .npl-figure summary{list-style:none;cursor:pointer;outline:0}
      .npl-figure summary::-webkit-details-marker{display:none}
      /* 地板转，人不倒：精灵以脚底为轴反向抵消，和铭牌一样。
         * 这就是“平面旋转”：转的是桌面上的那张图，站着的人永远朝上。 */
      .npl-figure .npl-sprite{left:.1cqw;top:2cqw;width:6.6667cqw;aspect-ratio:1;background-repeat:no-repeat;image-rendering:pixelated;animation:npl-frames var(--frame-dur,.92s) steps(4,jump-none) infinite;transform-origin:50% 100%}
      @keyframes npl-frames{from{background-position-x:var(--first-frame)}to{background-position-x:var(--last-frame)}}
      .npl-nameplate,.npl-action,.npl-speech{transform:translateX(-50%);white-space:nowrap;text-align:center}
      .npl-nameplate{top:9cqw;line-height:1.4;border-radius:3px}
      .npl-nameplate{display:flex;align-items:center;gap:5px;padding:2px 6px;background:#364b42;color:#fff3d7;font-weight:550;font-size:clamp(10px,1.6cqw,14px);box-shadow:0 2px #906e50;max-width:22cqw}
      .npl-nameplate span{overflow:hidden;text-overflow:ellipsis}
      .npl-nameplate b{color:#c9d6a8;font:600 .85em monospace}
      .npl-action{top:calc(9cqw + 1.55em + 3px);font-size:clamp(10px,1.45cqw,13px);color:#463e31;font-weight:600}
      .npl-speech{top:1cqw;left:6cqw;background:#fff5da;border:1px solid #806849;border-radius:5px 5px 5px 0;padding:2px 6px;max-width:15cqw;overflow:hidden;text-overflow:ellipsis;font-size:clamp(10px,1.45cqw,13px)}
      .npl-figure summary:hover .npl-nameplate,.npl-figure[open] .npl-nameplate{background:#1b3b33}
      .npl-figure summary:focus-visible .npl-nameplate{outline:3px solid #2864b4;outline-offset:2px}
      .npl-inspector{position:absolute;bottom:-1cqw;left:0;transform:translateX(-50%);width:max-content;max-width:22cqw;display:grid;gap:2px;padding:8px 10px;border:1px solid #8d7655;border-radius:6px;background:#fff8e5;color:#3d4338;box-shadow:0 3px 8px #47341e30;font-size:11px;line-height:1.35;overflow-wrap:anywhere}
      .npl-session-work,.npl-role-history{display:grid;gap:3px;border-top:1px solid #d9cbae;padding-top:5px}
      .npl-role-history ol{margin:0;padding-left:1.5em}
      .npl-role-history li small{display:block}
      .npl-cell .npl-inspector,.npl-figure .npl-inspector{box-sizing:border-box;width:min(265px,47cqw);max-width:none;max-height:min(320px,24cqw);overflow:auto;overscroll-behavior:contain;user-select:text}
      .npl-cell[data-upper=true] .npl-inspector{bottom:auto;top:115%}
      .npl-inspector small{font-size:10px;color:#646452}
      .npl-inspector-close{position:sticky;top:0;z-index:1;justify-self:end;width:24px;height:24px;margin-bottom:-26px;display:flex;align-items:center;justify-content:center;border:1px solid #c9b892;border-radius:5px;background:#fffdf6;color:#5b5342;font:600 15px/1 sans-serif;cursor:pointer;padding:0}
      .npl-inspector-close:hover{background:#f1e7cd;border-color:#a9936a}
      .npl-inspector-close:focus-visible{outline:2px solid #2864b4;outline-offset:1px}
      .npl-inspector>.npl-inspector-close+:is(strong,.npl-identity){min-height:24px;padding-right:30px}
      .npl-context{display:flex;align-items:center;gap:6px;font-size:10px;color:#646452}
      .npl-context>i{flex:none;width:64px;height:6px;border-radius:3px;background:#00000018;overflow:hidden}
      .npl-context>i>b{display:block;height:100%;background:#337e66}
      .npl-aisle{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin:0;padding:10px 12px;color:var(--dsw-alias-label-secondary);font-size:11px}
      .npl-standing{position:relative;width:auto;height:auto}
      .npl-standing summary{display:flex;align-items:center;gap:6px}
      .npl-standing .npl-sprite,.npl-standing .npl-nameplate,.npl-standing .npl-action{position:static;transform:none}
      .npl-standing .npl-sprite{width:32px}
      .npl-standing .npl-nameplate{font-size:11px;max-width:130px}
      .npl-standing .npl-action{color:inherit}
      .npl-identity{display:flex;align-items:center;gap:8px}
      .npl-portrait{display:block;flex:none;width:56px;height:56px;background:#d8e6da no-repeat;image-rendering:pixelated;border-radius:4px}
      .npl-standing .npl-speech{display:none}
      .npl-standing .npl-inspector{bottom:100%;left:0;transform:none;min-width:120px}
      .npl-side{width:clamp(225px,22%,320px);box-sizing:border-box}
      .npl-ev span{overflow-wrap:anywhere}
      @container (max-width:1050px){.npl-cam-hint{display:none}}
      @container (max-width:880px){.npl-body{overflow:auto;display:block}.npl-main,.npl-side{overflow:visible}.npl-side{display:block;width:auto;margin:0 20px;border-left:none;border-top:1px solid var(--dsw-alias-border-l1);padding:14px 0}.npl-prog{width:auto}.npl-ticket{flex-wrap:wrap}.npl-cam-hint{display:none}}
      @media(prefers-reduced-motion:reduce){.npl-figure{transition:none}.npl-figure .npl-sprite{animation:none}.npl-map-viewport{transition:none}}
      .npl-map{background:#c5e5f1;border:2px solid #63868a;border-radius:7px;overflow:hidden}
      .npl-map-tools{display:flex;align-items:center;gap:9px 12px;flex-wrap:wrap;padding:9px 12px;color:#f4efd8;background:#3b6d79;border-bottom:2px solid #a0c7b9;font-size:11px}
      .npl-map-tools strong{margin-right:2px;color:#fff3c5;font-size:13px;letter-spacing:.05em}
      .npl-map-tools label{display:inline-flex;align-items:center;gap:4px;white-space:nowrap;cursor:pointer}
      .npl-map-tools input{margin:0;accent-color:#b8cfac}
      .npl-cam{display:flex;align-items:center;gap:4px;margin-left:auto}
      .npl-cam-btn{appearance:none;border:1px solid #a0c7b9;background:#2f5f6a;color:#f4efd8;border-radius:3px;min-width:24px;height:24px;padding:0 7px;font:inherit;font-size:12px;line-height:1;cursor:pointer}
      .npl-cam-btn:hover{background:#467c87}
      .npl-cam-btn:focus-visible{outline:2px solid #ffe3a1;outline-offset:1px}
      .npl-cam-read{min-width:38px;text-align:center;color:#ffe3a1;font-variant-numeric:tabular-nums}
      .npl-cam-hint{color:#c9e0d6;font-size:10px;white-space:nowrap}
      .npl-map-viewport{position:relative;overflow:hidden;max-width:100%;background:var(--npl-water-color,#c5e5f1) url('/api/dsh-napoli/art/napoli-water.png') repeat;background-blend-mode:var(--npl-water-blend,normal);background-size:calc(100% * var(--npl-scale,1)) calc(100% * var(--npl-scale,1));background-position:calc(50% + var(--npl-pan-x,0px)) calc(50% + var(--npl-pan-y,0px));touch-action:none;cursor:grab;user-select:none;-webkit-user-select:none;transition:--npl-scale .18s ease-out,--npl-pan-x .18s ease-out,--npl-pan-y .18s ease-out}
      .npl-map-viewport:focus-visible{outline:3px solid #2864b4;outline-offset:-3px}
      .npl-map-viewport.npl-dragging{cursor:grabbing;transition:none}
      .npl-floor{position:absolute;left:50%;top:50%;width:100%;height:100%;container-type:inline-size;isolation:isolate;image-rendering:pixelated;background:transparent url('/api/dsh-napoli/art/napoli-office.png') center/100% 100% no-repeat;color:#e8dfc9;transform-origin:50% 50%;transform:translate(-50%,-50%) translate(var(--npl-pan-x,0px),var(--npl-pan-y,0px)) scale(var(--npl-scale,1));will-change:transform;backface-visibility:hidden}
      .npl-map:has(input[name=hide-pins]:checked) .npl-pin{visibility:hidden}
      .npl-zone{position:absolute;transform:translate(-50%,-50%);pointer-events:none;white-space:nowrap;border-radius:2px;padding:2px 5px;border-left:3px solid var(--zone-color);background:#fff5dfed;color:#3e5354;font-size:clamp(9px,1.12cqw,13px);font-weight:650;letter-spacing:.04em}
      .npl-map:has(input[name=hide-pins]:checked) .npl-zone{visibility:hidden}
      .npl-pin{pointer-events:auto;position:absolute;z-index:3;color:#f3ead2;width:max-content;height:auto;transform:translate(-50%,-50%)}
      .npl-pin summary{display:flex;align-items:center;gap:5px;cursor:pointer;padding:3px 7px;border:1px solid #54767a;border-radius:3px;background:#faf0cdeb;color:#344e52;box-shadow:1px 2px #6a7e6b55;font-size:clamp(10px,1.15cqw,13px);line-height:1.3;list-style:none;white-space:nowrap}
      .npl-pantry .npl-inspector{max-height:20cqw;overflow:auto}
      .npl-pantry .npl-inspector>div{display:flex;align-items:center;justify-content:space-between;gap:6px}
      .npl-pin summary::-webkit-details-marker{display:none}
      .npl-pin summary b{font:500 .88em ui-monospace,monospace;color:#6c7361}
      .npl-pin-light{width:5px;height:5px;background:#96958b}
      .npl-pin-light[data-state=present]{background:#337e66}
      .npl-pin-light[data-state=waiting]{background:#b16b2d}
      .npl-pin[open],.npl-pin:focus-within{z-index:7}
      .npl-pin summary:focus-visible{outline:2px solid #bce9dc}
      .npl-pin .npl-inspector{bottom:115%;left:50%;min-width:125px}
      .npl-figure{z-index:4}
      .npl-figure[data-walking] summary .npl-sprite{background-position-y:var(--walk-row)!important;animation-duration:.4s}
      .npl-floor .npl-figure summary{position:absolute;bottom:0;left:-2.05cqw;width:4.1cqw;height:5.7cqw}
      .npl-floor .npl-figure .npl-sprite{left:50%;top:100%;width:6.6667cqw;transform:translate(-50%,-95%);filter:drop-shadow(1px 1px 0 #65513a66)}
      .npl-floor .npl-figure summary::before{content:"";position:absolute;left:.5cqw;bottom:-.26cqw;width:3.1cqw;height:.86cqw;border-radius:50%;background:#15182070}
      .npl-floor .npl-figure .npl-nameplate,.npl-floor .npl-figure .npl-action{visibility:hidden}
      .npl-floor .npl-figure:is(:hover,:focus-within,[open]) .npl-nameplate{visibility:visible;left:50%;top:calc(100% + .3cqw);color:#fff0c9}
      .npl-floor .npl-figure .npl-speech{left:calc(50% + 2.3cqw);top:calc(100% - 7cqw);font-size:clamp(9px,1.15cqw,13px);color:#453925}
      .npl-floor .npl-figure .npl-inspector{bottom:8cqw}
      .npl-floor .npl-figure[data-upper="true"] .npl-inspector{top:3.6cqw;bottom:auto}
      .npl-floor .npl-figure .npl-nameplate,.npl-floor .npl-figure .npl-action{transform:translateX(-50%)}
      .npl-skill-person{position:absolute;z-index:4;width:5.6cqw;aspect-ratio:1;transform:translate(-50%,-94%);display:block}
      .npl-library{position:absolute;inset:0;pointer-events:none}
      .npl-library>summary{list-style:none;outline:none}
      .npl-library>summary::-webkit-details-marker{display:none}
      .npl-library>summary :is(.npl-skill-person,.npl-skill-pin){cursor:pointer;pointer-events:auto}
      .npl-library>summary:focus-visible :is(.npl-skill-person,.npl-skill-pin){outline:2px solid #2864b4;outline-offset:2px}
      .npl-library .npl-inspector{z-index:7;pointer-events:auto;width:min(225px,46cqw);box-sizing:border-box;max-width:none;max-height:34cqw;overflow:auto;bottom:auto;margin-left:max(7cqw,52px);transform:translateY(-50%)}
      .npl-skill-person[data-patrol]{animation:npl-library-walk 5s linear infinite}
      @keyframes npl-library-walk{0%,100%{left:var(--home-x);top:var(--home-y)}50%{left:var(--end-x);top:var(--end-y)}}
      .npl-skill-person .npl-sprite{display:grid;place-items:center;width:100%;height:100%;image-rendering:pixelated;animation:npl-frames var(--frame-dur) steps(4,jump-none) infinite}
      .npl-skill-person[data-patrol] .npl-sprite{animation:npl-frames var(--frame-dur) steps(4,jump-none) infinite,npl-library-turn 5s steps(1,end) infinite}
      @keyframes npl-library-turn{0%,100%{transform:scaleX(-1)}50%{transform:scaleX(1)}}
      .npl-skill-person:is(:hover,[data-reading]),.npl-library[open] .npl-skill-person,.npl-library>summary:focus-visible .npl-skill-person{animation-play-state:paused}
      .npl-skill-person:hover .npl-sprite,.npl-library>summary:focus-visible .npl-skill-person:not([data-reading]) .npl-sprite,.npl-library[open] .npl-skill-person:not([data-reading]) .npl-sprite{animation-play-state:paused}
      .npl-skill-person[data-reading] .npl-sprite{animation-play-state:running,paused}
      .npl-skill-pin{display:flex;gap:6px;align-items:center;padding:3px 7px;border:1px solid #54767a;border-radius:3px;background:#faf0cd;color:#344e52;box-shadow:1px 2px #6a7e6b55;text-decoration:none;font-size:clamp(10px,1.2cqw,13px);transform:translate(-50%,.35cqw)}
      .npl-skill-pin i{width:6px;height:6px;background:#8d7750}
      .npl-skill-pin[data-recent=true] i{background:#408770;box-shadow:0 0 6px 2px #a3bf83;animation:npl-instrument 1.4s steps(3) infinite}
      .npl-skill-catalog{margin:8px 0;color:#384e50;border:1px solid #d4c9af;border-radius:5px;background:#fdf7e8;scroll-margin-top:12px}
      .npl-skill-catalog>summary{padding:9px 11px;cursor:pointer;color:#365e63;font-weight:650}
      .npl-skill-content{padding:0 11px 11px}
      .npl-skill-content>.npl-inspector-close{position:static;float:right;margin:0 0 3px 8px}
      .npl-skill-filters{display:flex;gap:6px;flex-wrap:wrap;margin:7px 0}
      .npl-skill-filters input{flex:1;min-width:125px}
      .npl-skill-list{max-height:320px;overflow:auto;overscroll-behavior:contain}
      .npl-skill-list details{border-top:1px solid #e1d5b7;padding:7px 2px;overflow-wrap:anywhere}
      .npl-skill-list summary{cursor:pointer;color:#365e63}
      .npl-skill-list small{margin-left:8px;color:#635a43;font-size:11px}
      .npl-skill-list p{margin:5px 0 5px 13px}
      @media(prefers-reduced-motion:reduce){.npl-skill-person[data-patrol],.npl-skill-person .npl-sprite,.npl-skill-person[data-patrol] .npl-sprite,.npl-skill-pin[data-recent=true] i{animation:none}}
      .npl-floor :is(.npl-cell,.npl-figure) .npl-inspector{transform:translateX(clamp(calc(4px - var(--anchor-x)),-50%,calc(100cqw - var(--anchor-x) - 100% - 4px)))}
      .npl-equipment{position:absolute;transform:translate(-50%,-50%);width:.62cqw;height:.34cqw;background:var(--lamp-color);box-shadow:0 0 .6cqw .2cqw var(--lamp-color);animation:npl-instrument 1.4s steps(3) infinite;pointer-events:none}
      @keyframes npl-instrument{0%,100%{opacity:.3}50%{opacity:1}}
      .npl-envelope{display:none;position:absolute;z-index:6;width:13px;height:9px;pointer-events:none;background:linear-gradient(35deg,transparent 46%,#856144 48% 53%,transparent 55%) left/50% 100%,linear-gradient(-35deg,transparent 46%,#856144 48% 53%,transparent 55%) right/50% 100%,#ffe7a4;background-repeat:no-repeat;border:1px solid #624932;box-shadow:0 0 5px #ffd384;transform:translate(-50%,-110%)}
      .npl-transit,.npl-map:has(input[name=replay]:checked) .npl-envelope{display:block;animation:npl-delivery 2.2s ease-in-out both}
      .npl-map:has(input[name=replay]:checked) .npl-envelope{animation-iteration-count:infinite}
      @keyframes npl-delivery{0%{left:var(--from-x);top:var(--from-y);opacity:0}12%,80%{opacity:1}100%{left:var(--to-x);top:var(--to-y);opacity:0}}
      .npl-map .npl-aisle{background:var(--dsw-alias-bg-layer-1)}
      @media(prefers-reduced-motion:reduce){.npl-equipment{animation:none}.npl-map .npl-envelope{display:none!important}}
      .npl-root{--dsw-alias-bg-base:#fcf8ed;--dsw-alias-bg-layer-1:#fffaf0;--dsw-alias-bg-layer-2:#efe7cf;--dsw-alias-bg-overlay:#fffaf0;--dsw-alias-border-l1:#dcd4be;--dsw-alias-border-l2:#bac7b7;--dsw-alias-label-primary:#364e50;--dsw-alias-label-secondary:#5c6e69;--dsw-alias-brand-primary:#377b87}
      .npl-head{min-height:48px;background:#faecd2 url('/api/dsh-napoli/art/napoli-bay.png') right center/min(65%,550px) 100% no-repeat;border-bottom:2px solid #cdbb91}
      .npl-head>.npl-meta:last-child{align-self:flex-start;background:#fff5dcdd;border-radius:3px;padding:1px 5px}
      .npl-brand{background:#c2deda;border:1px solid #789c97;border-radius:5px;box-shadow:inset 0 0 0 2px #edf1ce}
      .npl-scope{background:#fbf3df}
      .npl-btn,.npl-input,.npl-ticket,.npl-note{border-radius:4px}
      .npl-btn-on{background:#e0eee3;box-shadow:inset 0 -2px #bed6c8}
      .npl-side{background:#f5f0df}
      .npl-side-h,.npl-h3{color:#3c6268}
      .npl-map-tools strong{font-weight:650}
      .npl-finance{display:grid;gap:6px;border:1px solid #b4c3b0;border-left:3px solid #5a867b;background:#fffaed;padding:10px;margin:0 0 18px;color:#3b5351;line-height:1.5;font-size:11px}
      .npl-finance h4{font-size:13px;margin:0}
      .npl-finance strong{font-size:16px;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
      .npl-finance small{font-size:11px;color:#606d63}
      .npl-finance a,.npl-inspector a{color:#256f74}
      .npl-projects{margin:0 20px 8px;padding:5px 10px;background:#fffaef;border:1px solid #dcd4be;border-radius:5px;max-height:32vh;overflow:auto;flex:none}
      .npl-projects summary{cursor:pointer;padding:4px 0;font-weight:600}
      .npl-projects details{margin-left:12px;border-left:2px solid #cbd8ce;padding-left:9px}
      .npl-projects ul{margin:3px 0 8px;padding:0;list-style:none}
      .npl-projects li{display:flex;flex-wrap:wrap;align-items:baseline;gap:3px 9px;padding:3px 0}
      .npl-projects small,.npl-projects code{color:#586965;font-size:11px}
      .npl-directory{margin-top:10px;border:1px solid #cfcbb4;border-radius:5px;background:#fffaec}
      .npl-directory summary{padding:7px 12px;cursor:pointer;color:#3a6267;font-weight:600}
      .npl-directory>div{display:grid;grid-template-columns:minmax(105px,.55fr) 1.8fr;gap:2px 12px;margin:0 12px;padding:7px 0;border-top:1px solid #e2dcca;font-size:12px}
      .npl-directory small{grid-column:2;color:#63736c}
      .npl-finance{font-size:12px}
      .npl-tray{margin-top:18px}
      .npl-tray h4,.npl-tray>p{margin:8px 0;font-size:12px;color:#50665d}
      .npl-tray .npl-ticket{display:block;margin:0;padding:0;border:0;border-top:1px solid #ded5be;border-radius:0;background:#fffaf0}
      .npl-ticket>summary{display:flex;align-items:baseline;gap:10px;padding:9px 10px;cursor:pointer;list-style:none}
      .npl-ticket>summary::before{content:'›';color:#4f7167}
      .npl-ticket[open]>summary::before{content:'⌄'}
      .npl-ticket>summary small{font-variant-numeric:tabular-nums;color:#626e68}
      .npl-ticket>summary b{font-size:13px;font-weight:550;flex:1;min-width:0;overflow-wrap:anywhere}
      .npl-chip[data-state=working]{background:#d7ecdf;color:#22573d}
      .npl-ticket-body,.npl-ledger-lines{display:grid;gap:6px;overflow-wrap:anywhere}
      .npl-ticket-body{padding:2px 14px 12px 28px;color:#445852;font-size:12px}
      .npl-ticket-body p{margin:0;white-space:pre-wrap}
      .npl-ticket-body select{max-width:100%;justify-self:start}
      .npl-chip[data-state=review]{background:#f7e8b6;color:#5e4817}
      .npl-chip[data-state=returned]{background:#f8e0d2;color:#7f3924}
      .npl-attention{margin:0 20px 7px;padding:7px 10px;display:flex;flex-wrap:wrap;align-items:baseline;gap:5px 12px;
        background:var(--dsw-alias-bg-layer-1);border:1px solid var(--dsw-alias-border-l1);border-radius:6px;max-height:24vh;overflow:auto;flex:none}
      .npl-attention-group>summary,.npl-ticket-history>summary{cursor:pointer;font-weight:550}
      .npl-attention-items{display:flex;flex-wrap:wrap;gap:4px;padding:5px 0}
      .npl-attention-items .npl-btn{white-space:normal;text-align:left}
      .npl-attention .npl-btn{display:inline-flex;align-items:center;gap:5px;white-space:normal;text-align:left}
      .npl-signal{display:inline-grid;place-items:center;box-sizing:border-box;width:16px;height:16px;background:#624b39;color:#fff8e8;border:1px solid #fff2ce;border-radius:3px;font:bold 11px/1 system-ui;vertical-align:middle;flex:none}
      .npl-signal[data-signal=reply]{background:#8a531e;border-radius:7px 7px 7px 0}
      .npl-signal[data-signal=review]{background:#326c65;border-radius:1px}
      .npl-signal[data-signal=blocked]{background:#913f36;border-radius:50%}
      .npl-signal[data-signal=returned]{background:#66507c}
      .npl-signals{display:inline-flex;gap:1px}
      .npl-floor .npl-signals{position:absolute;bottom:100%;left:50%;transform:translateX(-50%)}
      .npl-map-viewport[data-label-level=overview] .npl-figure:has(.npl-signals):not(:hover,:focus-within,[open],[data-npl-selected]) .npl-speech{display:none}
      .npl-figure[data-npl-selected] .npl-sprite{outline:2px solid #246259;outline-offset:-2px;border-radius:4px}
      .npl-floor .npl-figure[data-npl-selected] .npl-nameplate{visibility:visible;left:50%;top:calc(100% + .3cqw)}
      .npl-floor .npl-figure:is([open],[data-npl-selected]) .npl-action{visibility:visible;left:50%;top:calc(100% + .3cqw + 1.9em);background:#fff5df;padding:0 4px;border-radius:2px}
      .npl-map-viewport[data-label-level=overview] .npl-cell:not(:hover,:focus-within,[open])>summary{padding:5px;border-radius:50%;gap:0}
      .npl-map-viewport[data-label-level=overview] .npl-cell:not(:hover,:focus-within,[open]) .npl-role-label{display:none}
      .npl-delivery,.npl-review,.npl-ticket-history{border-top:1px solid #ded5be;padding-top:7px;margin-top:2px}
      .npl-delivery{display:grid;gap:5px}.npl-ticket-controls{display:flex;align-items:center;flex-wrap:wrap;gap:6px}
      .npl-review .npl-input{flex:1 1 14em;min-width:0}.npl-review-error{color:#9a302d}
      .npl-artifacts,.npl-ticket-history ol{margin:4px 0;padding-inline-start:18px}.npl-artifacts li,.npl-ticket-history li{margin:4px 0}
      .npl-artifacts li>*+*,.npl-ticket-history li>*+*{margin-inline-start:6px}.npl-delivery code{overflow-wrap:anywhere}
      .npl-ticket-history time,.npl-ticket-history small{color:#52665b}
      .npl-archive,.npl-context-ledger{margin-top:10px;border-top:1px solid #c9d3c7;padding-top:8px}
      .npl-archive>summary,.npl-ledger-details>summary,.npl-ledger-session>summary{cursor:pointer;padding:5px 0}
      .npl-archive>summary{font-weight:600}
      .npl-agent-costs{gap:2px}
      .npl-agent-cost{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:0 8px;font-size:11px;padding:1px 0}
      .npl-agent-cost-name{color:#384e50;font-weight:600;overflow-wrap:anywhere}
      .npl-agent-cost b{font-variant-numeric:tabular-nums;white-space:nowrap}
      .npl-agent-cost-meta{grid-column:1/-1;color:#6a6a55;font-size:10px}
      .npl-context-ledger p{margin:6px 0;color:#325f51}
      .npl-ledger-session{border-top:1px solid #ddd6c2}
      .npl-ledger-session summary b{float:right;color:#335c4f}
      .npl-ledger-lines{padding:5px 0 10px}
      .npl-composition{display:flex;height:7px;overflow:hidden;border-radius:2px;background:#ded4c1}
      .npl-composition i:nth-child(1){background:#476f67}
      .npl-composition i:nth-child(2){background:#c2814f}
      .npl-composition i:nth-child(3){background:#8197b2}
      @container (max-width:620px){.npl-dispatch{flex-wrap:wrap}.npl-dispatch input{flex:1 1 58%}.npl-dispatch select{max-width:36%}}
      .npl-figures{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:2px 8px;margin:0}
      .npl-figures dt{color:#596c61}
      .npl-figures dd{margin:0;font-variant-numeric:tabular-nums}
      .npl-trend{display:flex;gap:3px;align-items:end;height:26px;margin:4px 0;border-bottom:1px solid #b7c4b7}
      .npl-trend i{flex:1;min-width:0;max-width:24px;background:#648b80}
      .npl-session-id{display:block;overflow-wrap:anywhere}
      .npl-ledger-lines progress{width:100%;accent-color:#507761}
      .npl-inspector .npl-btn{justify-self:start}
    `;

    /** 产品名：界面上的名字。包名/槽位 id 仍叫 dsh-napoli（那是技术标识，不能混用）。 */
    const PRODUCT = '事务所';

    const POSES = ['idle', 'typing', 'reading', 'thinking', 'asking', 'handoff', 'walk', 'desk', 'coffee'];
    const ACTION_POSE = {
      '打字': 'typing', '敲命令': 'typing', '连远程': 'typing', '上网': 'typing',
      '翻文件': 'reading', '看图': 'reading', '记东西': 'reading',
      '派活': 'handoff', '交东西': 'handoff', '举牌等人': 'asking',
    };

    function spritePose(agent, workingTicket) {
      if (agent.status === 'blocked') return 'asking';
      if (agent.deviceActive !== false && ACTION_POSE[agent.action]) return ACTION_POSE[agent.action];
      if (agent.status === 'running' || workingTicket) return 'desk';
      return agent.action && !(agent.tool && agent.deviceActive === false) ? 'thinking' : 'idle';
    }

    function activity(agent, workingTicket) {
      if (agent.status === 'blocked') return '卡住';
      if (agent.status === 'running' || workingTicket) {
        if (agent.deviceActive !== false && (agent.tool || ACTION_POSE[agent.action]) && agent.action) return agent.action;
        return workingTicket ? '执行工单' : '在岗工作';
      }
      return agent.action || agent.activity || '空闲';
    }

    /**
     * 平面图相机：滚轮缩放、拖动平移。**不提供旋转** —— 等距位图没有第二个视角，
     * 转起来只会变成一张打斜的图（曾做过，已按用户要求移除）。
     *
     * 刻意写成不依赖 React 的挂载函数：宿主里由 useEffect 挂上，预览页把同一个
     * 函数嵌进 HTML 执行，两边只有一份交互逻辑。函数本身必须自足（预览会
     * Function.prototype.toString 它），所以辅助函数都留在内部。
     */
    function mountCamera(root, options) {
      const viewport = root && root.querySelector ? root.querySelector('.npl-map-viewport') : null;
      if (!viewport) return { destroy() {} };

      const size = String(viewport.getAttribute('data-size') || '600 360').split(/\s+/).map(Number);
      const width = size[0] || 600;
      const height = size[1] || 360;
      const ratio = height / width;
      const MIN_ZOOM = 0.5;
      const MAX_ZOOM = 3;
      const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
      // 视角固定正面：不需要按角度补缩放。
      const fitScale = () => 1;

      const zoomReadout = root.querySelector('[data-cam-readout="zoom"]');

      let zoom = clamp(Number(options && options.zoom) || 1, MIN_ZOOM, MAX_ZOOM);
      let panX = 0;
      let panY = 0;
      let view = [width, height];
      const drag = { id: null, x: 0, y: 0, panX: 0, panY: 0, moved: false };
      let suppressClickUntil = 0;

      const measure = () => {
        const rect = viewport.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) view = [rect.width, rect.height];
      };
      const limits = () => {
        const c = 1;
        const s = 0;
        const scale = zoom;
        // 视口里 floor 是 100%×100% 铺满的，所以基准尺寸用视口实际像素，而不是画布原始尺寸。
        const w = scale * (view[0] * c + view[1] * s);
        const h = scale * (view[0] * s + view[1] * c);
        return [Math.max(0, (w - view[0]) / 2), Math.max(0, (h - view[1]) / 2)];
      };
      const pullBack = () => {
        const [maxX, maxY] = limits();
        panX = clamp(panX, -maxX, maxX);
        panY = clamp(panY, -maxY, maxY);
      };
      const paint = () => {
        const scale = zoom;
        viewport.style.setProperty('--npl-scale', String(Math.round(scale * 10000) / 10000));
        viewport.style.setProperty('--npl-pan-x', Math.round(panX * 10) / 10 + 'px');
        viewport.style.setProperty('--npl-pan-y', Math.round(panY * 10) / 10 + 'px');
        viewport.setAttribute('data-cam-zoom', String(zoom));
        viewport.setAttribute('data-label-level', zoom > 1.05 ? 'roles' : 'overview');
        if (zoomReadout) zoomReadout.textContent = Math.round(zoom * 100) + '%';
      };
      // 以 (anchorX, anchorY)（相对视口中心）为锚点缩放，滚轮缩放时指针下的点不动。
      const zoomTo = (next, anchorX, anchorY) => {
        const fit = 1;
        const from = zoom * fit;
        zoom = clamp(next, MIN_ZOOM, MAX_ZOOM);
        const to = zoom * fit;
        if (from > 0 && to !== from) {
          const ux = (anchorX || 0) - panX;
          const uy = (anchorY || 0) - panY;
          panX += ux * (1 - to / from);
          panY += uy * (1 - to / from);
        }
        measure();
        pullBack();
        paint();
      };
      const reset = () => {
        zoom = 1;
        panX = 0;
        panY = 0;
        measure();
        paint();
      };

      const onWheel = (event) => {
        if (event.target?.closest?.('.npl-inspector')) return;
        event.preventDefault();
        measure();
        const rect = viewport.getBoundingClientRect();
        const x = event.clientX - rect.left - rect.width / 2;
        const y = event.clientY - rect.top - rect.height / 2;
        zoomTo(zoom * Math.exp(-event.deltaY * 0.0015), x, y);
      };
      const onPointerDown = (event) => {
        if (event.pointerType === 'mouse' && event.button !== 0) return;
        if (event.target && event.target.closest && event.target.closest('a,button,select,input,textarea,label,.npl-inspector')) return;
        measure();
        drag.id = event.pointerId;
        drag.x = event.clientX;
        drag.y = event.clientY;
        drag.panX = panX;
        drag.panY = panY;
        drag.moved = false;
        suppressClickUntil = 0;
        viewport.classList.remove('npl-dragging');
      };
      const onPointerMove = (event) => {
        if (drag.id !== event.pointerId) return;
        // 鼠标在窗口外松开时收不到 pointerup：残留的 drag 不能让悬停继续拖动地图。
        if (event.pointerType === 'mouse' && event.buttons === 0) {
          onPointerEnd(event);
          return;
        }
        const dx = event.clientX - drag.x;
        const dy = event.clientY - drag.y;
        if (!drag.moved) {
          if (Math.hypot(dx, dy) < 4) return;
          drag.moved = true;
          viewport.classList.add('npl-dragging');
          try {
            viewport.setPointerCapture(event.pointerId);
          } catch {}
        }
        if (event.cancelable) event.preventDefault();
        panX = drag.panX + dx;
        panY = drag.panY + dy;
        pullBack();
        paint();
      };
      const onPointerEnd = (event) => {
        if (drag.id !== event.pointerId) return;
        if (drag.moved) suppressClickUntil = Date.now() + 160;
        drag.id = null;
        viewport.classList.remove('npl-dragging');
        try {
          viewport.releasePointerCapture(event.pointerId);
        } catch {}
      };
      // 拖动结束后的 click 不应该再打开铭牌；按时间窗抑制，避免下一次正常点击被误吞。
      const onClickCapture = (event) => {
        if (Date.now() > suppressClickUntil) return;
        suppressClickUntil = 0;
        event.preventDefault();
        event.stopPropagation();
      };
      const onDoubleClick = (event) => {
        if (event.target && event.target.closest && event.target.closest('details')) return;
        reset();
      };
      const onKeyDown = (event) => {
        if (event.target?.closest?.('.npl-inspector')) return;
        const step = event.shiftKey ? 120 : 40;
        if (event.key === 'ArrowLeft' || event.key === 'ArrowRight' || event.key === 'ArrowUp' || event.key === 'ArrowDown') {
          event.preventDefault();
          if (event.key === 'ArrowLeft') panX -= step;
          else if (event.key === 'ArrowRight') panX += step;
          else if (event.key === 'ArrowUp') panY -= step;
          else panY += step;
          measure();
          pullBack();
          paint();
        } else if (event.key === '+' || event.key === '=') {
          event.preventDefault();
          zoomTo(zoom * 1.2, 0, 0);
        } else if (event.key === '-' || event.key === '_') {
          event.preventDefault();
          zoomTo(zoom / 1.2, 0, 0);
        } else if (event.key === '0') {
          event.preventDefault();
          reset();
        }
      };

      const actions = {
        out: () => zoomTo(zoom / 1.2, 0, 0),
        in: () => zoomTo(zoom * 1.2, 0, 0),
        reset,
      };
      const onClickControl = (event) => {
        const run = actions[event.currentTarget.getAttribute('data-cam-action')];
        if (!run) return;
        event.preventDefault();
        run();
      };
      const controls = Array.from(root.querySelectorAll('[data-cam-action]'));
      const onResize = () => {
        measure();
        pullBack();
        paint();
      };
      // 面板从隐藏到显示、侧栏拖动宽度都不一定触发 window resize。
      const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(onResize) : null;

      controls.forEach((button) => button.addEventListener('click', onClickControl));
      viewport.addEventListener('wheel', onWheel, { passive: false });
      viewport.addEventListener('pointerdown', onPointerDown);
      viewport.addEventListener('pointermove', onPointerMove);
      viewport.addEventListener('pointerup', onPointerEnd);
      viewport.addEventListener('pointercancel', onPointerEnd);
      window.addEventListener('pointerup', onPointerEnd);
      window.addEventListener('pointercancel', onPointerEnd);
      viewport.addEventListener('click', onClickCapture, true);
      viewport.addEventListener('dblclick', onDoubleClick);
      viewport.addEventListener('keydown', onKeyDown);
      window.addEventListener('resize', onResize);
      if (observer) observer.observe(viewport);

      measure();
      paint();
      return {
        destroy() {
          controls.forEach((button) => button.removeEventListener('click', onClickControl));
          viewport.removeEventListener('wheel', onWheel);
          viewport.removeEventListener('pointerdown', onPointerDown);
          viewport.removeEventListener('pointermove', onPointerMove);
          viewport.removeEventListener('pointerup', onPointerEnd);
          viewport.removeEventListener('pointercancel', onPointerEnd);
          window.removeEventListener('pointerup', onPointerEnd);
          window.removeEventListener('pointercancel', onPointerEnd);
          viewport.removeEventListener('click', onClickCapture, true);
          viewport.removeEventListener('dblclick', onDoubleClick);
          viewport.removeEventListener('keydown', onKeyDown);
          window.removeEventListener('resize', onResize);
          if (observer) observer.disconnect();
        },
        zoomTo,
        reset,
        state() {
          return { zoom, panX, panY };
        },
      };
    }

    const CAST = ['lead','product','design','frontend','backend','qa','growth','finance'];
    const FRAMES_PER_POSE = 4;
    const packedAtlas = { file: 'characters-v2.png', packed: true, variants: 3, poses: POSES.length };
    // Older DSH hosts keep the original PNG in memory until the plugin reloads.
    function useCharacterAtlas(file) {
      const [detected, setDetected] = useState(null);
      useEffect(() => {
        if (file === packedAtlas.file) return;
        const image = new Image();
        const legacyFile = 'characters.png';
        image.onload = () => {
          const width = image.naturalWidth, height = image.naturalHeight;
          if (width === 1280 && height === 1080) setDetected({ ...packedAtlas, file: legacyFile });
          if (width === 160 && (height === 5760 || height === 4480))
            setDetected({ file: legacyFile, packed: false, variants: 2, poses: height / (40 * CAST.length * 2) });
        };
        image.src = '/api/dsh-napoli/art/' + legacyFile;
        return () => { image.onload = null; };
      }, [file]);
      return file === packedAtlas.file ? packedAtlas : detected;
    }

    function Sprite({ agent, pose, portrait = false, atlas }) {
      const className = portrait ? 'npl-portrait' : 'npl-sprite';
      if (!atlas) return h('span', { className, 'aria-hidden': true }, Array.from(agent.name || '·')[0]);
      // Appearance follows the session through seat reassignments and workspace changes.
      let hash = 0;
      for (const char of agent.id) hash = (Math.imul(hash, 31) + char.charCodeAt(0)) >>> 0;
      const role = CAST.indexOf(agent.deskRole ?? agent.role);
      const style = role >= 0 ? role : hash % CAST.length;
      const variant = Math.floor(hash / CAST.length) % atlas.variants;
      const look = style * atlas.variants + variant;
      const rows = (atlas.packed ? 1 : CAST.length) * atlas.variants * atlas.poses;
      const columns = (atlas.packed ? CAST.length : 1) * FRAMES_PER_POSE;
      const frameX = frame => (100 * ((atlas.packed ? style * FRAMES_PER_POSE : 0) + frame) / (columns - 1)) + '%';
      const poseY = name => {
        const index = POSES.indexOf(name);
        const row = (atlas.packed ? variant : look) * atlas.poses + (index < atlas.poses ? index : 0);
        return 100 * row / (rows - 1) + '%';
      };
      return h('span', {
        className, 'data-pose': pose, 'data-look': look, 'aria-hidden': true,
        style: { backgroundImage: "url('/api/dsh-napoli/art/" + atlas.file + "')", backgroundSize: columns * 100 + '% ' + rows * 100 + '%', backgroundPositionY: poseY(pose),
          backgroundPositionX: frameX(0), '--first-frame': frameX(0), '--last-frame': frameX(FRAMES_PER_POSE - 1),
          '--walk-row': poseY('walk'),
          '--frame-dur': pose === 'coffee' ? '3s' : pose === 'idle' ? '2.2s' : pose === 'walk' ? '.32s' : '.72s' },
      });
    }

    function SessionWork({ agent, tickets = [], label }) {
      return h('div', { className: 'npl-session-work' },
        h('span', { title: agent.id }, '当前会话 · ' + (agent.conversationTitle || agent.realName || agent.name || agent.id)),
        h('small', null, [label, agent.deviceActive && agent.tool].filter(Boolean).join(' · ')),
        tickets.length ? tickets.map(t => h('span', { key: t.id }, '在做 · ' + t.id + ' · ' + t.title))
          : h('small', null, '暂无在做工单'));
    }

    function RoleHistory({ memory }) {
      return h('section', { className: 'npl-role-history' },
        h('b', null, '岗位近况 · 最近三件事'),
        memory?.length ? h('ol', null, memory.map((m, index) =>
          h('li', { key: index }, h('span', null, m.title),
            h('small', null, [m.result === 'completed' ? '已完成' : m.result, m.summary || '未记录结论'].filter(Boolean).join(' · ')))))
          : h('small', null, '暂无岗位记录'));
    }

    function CloseDetailsButton({ label = '关闭详情' }) {
      return h('button', { type: 'button', className: 'npl-inspector-close', 'aria-label': label,
        title: label + '（Esc）' }, '×');
    }

    function mountInspectors(root) {
      if (!root) return () => {};
      const selector = 'details[data-npl-inspector]';
      const close = (node, restoreFocus) => {
        node.open = false;
        if (restoreFocus) node.querySelector(':scope > summary')?.focus({ preventScroll: true });
      };
      const onClick = event => {
        if (event.target?.closest?.('.npl-map')) {
          for (const figure of root.querySelectorAll('[data-npl-selected]')) figure.removeAttribute('data-npl-selected');
        }
        const target = event.target?.closest?.('.npl-inspector-close');
        const card = target?.closest(selector);
        if (!card) return;
        event.preventDefault();
        event.stopPropagation();
        close(card, true);
      };
      const onKeyDown = event => {
        if (event.key !== 'Escape' || event.defaultPrevented) return;
        const card = event.target?.closest?.(selector + '[open]');
        if (!card) return;
        event.preventDefault();
        event.stopPropagation();
        close(card, true);
      };
      const onOutside = event => {
        for (const card of root.querySelectorAll('details[data-npl-inspector="map"][open]')) {
          if (!card.contains(event.target)) close(card, false);
        }
      };
      // Delegate so the same handlers survive character updates and preview DOM replacement.
      root.addEventListener('click', onClick);
      root.addEventListener('keydown', onKeyDown);
      root.ownerDocument.addEventListener('pointerdown', onOutside, true);
      return () => {
        root.removeEventListener('click', onClick);
        root.removeEventListener('keydown', onKeyDown);
        root.ownerDocument.removeEventListener('pointerdown', onOutside, true);
      };
    }

    function AgentFigure({ agent, spot, tickets, memory, signals, inAisle, upperRow, rest, route, atlas, layout }) {
      const workingTicket = Boolean(tickets?.length);
      const pose = rest?.pose ?? spritePose(agent, workingTicket);
      const label = rest?.label ?? activity(agent, workingTicket);
      const location = rest?.area ?? (inAisle ? 'aisle' : 'desk');
      const place = { pantry: '茶水间', meeting: '项目会议室' }[location] ?? agent.station ?? '过道';
      const figure = useRef(null);
      const lastRoute = useRef(null);
      useEffect(() => {
        const old = lastRoute.current;
        lastRoute.current = route;
        if (old && route && old !== route) return walkFigure(figure.current, old, route, layout);
      }, [route]);
      const bubble = agent.bubble && Date.now() - agent.bubble.at < 120000 ? agent.bubble.text : '';
      return h('details', { ref: figure, 'data-npl-inspector': 'map',
        className: 'npl-figure' + (inAisle ? ' npl-standing' : ''), style: spot && { ...spot, '--anchor-x': parseFloat(spot.left) + 'cqw' },
        'data-agent-id': agent.id, 'data-route': route, 'data-rest': rest?.area,
        'data-busy': agent.status === 'running' || (workingTicket && agent.status !== 'blocked') ? 'true' : undefined,
        'data-location': location,
        'data-upper': upperRow ? 'true' : undefined },
        h('summary', { title: [agent.name, label, ...signals.map(s => s.title)].join(' · '),
          'aria-label': [agent.name, label, ...signals.map(s => s.title), '查看详情'].join('，') },
          h(Sprite, { agent, pose, atlas }),
          signals.length ? h('span', { className:'npl-signals' }, signals.map(s => h(Signal, { key:s.code, group:s }))) : null,
          bubble ? h('span', { className: 'npl-speech' }, bubble) : null,
          h('span', { className: 'npl-nameplate' },
            h('b', null, place), h('span', null, agent.name)),
          h('span', { className: 'npl-action' }, label)),
        h('div', { className: 'npl-inspector' },
          h(CloseDetailsButton),
          h('div', { className: 'npl-identity' }, h(Sprite, { agent, pose: 'idle', portrait: true, atlas }), h('strong', null, agent.name)),
          h('span', null, [place, agent.roleLabel, agent.isSubagent || agent.parent ? '子 Agent' : '对话主 Agent', '＃' + agent.id.slice(-6)].filter(Boolean).join(' · ')),
          agent.projectTitle ? h('span', null, '工作区 · ' + agent.projectTitle) : null,
          agent.hostName && agent.hostName !== agent.name ? h('span', null, 'Agent 名称 · ' + agent.hostName) : null,
          agent.agentLabel && agent.agentLabel !== agent.hostName ? h('span', null, 'Agent 标签 · ' + agent.agentLabel) : null,
          h(SessionWork, { agent, tickets, label }),
          agent.parent ? h('span', null, '上级 · ' + agent.parent) : null,
          memory ? h(RoleHistory, { memory }) : null,
          agent.cwd ? h('small', null, agent.cwd) : null,
          Number.isFinite(agent.context?.ratio)
            ? h('span', { className: 'npl-context', title: `${agent.context.pressureTokens} / ${agent.context.contextWindow} tokens` },
                h('i', null, h('b', { style: { width: Math.min(100, Math.round(agent.context.ratio * 100)) + '%' } })),
                `上下文 ${Math.round(agent.context.ratio * 100)}%`)
            : null));
    }

    // The PNG generator and the actor layer share one tile coordinate system.
    function floorPixels(layout, [x, y, z = 0]) {
      return [layout.origin[0] + 2 * (x - y), layout.origin[1] + x + y - z];
    }
    function project(layout, foot) {
      const [x, y] = floorPixels(layout, foot);
      return [x * 100 / layout.size[0], y * 100 / layout.size[1]];
    }
    const position = ([x, y]) => ({ left: x + '%', top: y + '%' });
    const breaks = {
      meeting: [['thinking', '会议室待命 · 看白板'], ['reading', '会议室待命 · 翻笔记']],
      desk: [['thinking', '工位摸鱼 · 发会儿呆'], ['reading', '工位摸鱼 · 翻闲书'], ['coffee', '工位摸鱼 · 喝咖啡']],
      pantry: [['coffee', '茶水间待命 · 喝咖啡'], ['idle', '茶水间待命 · 歇一会儿']],
    };

    function planBreaks(members, layout, working, previous, now = Date.now(), random = Math.random) {
      const idle = members.filter(a => a.status === 'idle' && !a.action && !a.deviceActive && !working.has(a.id));
      const plan = new Map();
      // A 40 px sprite on the 600 px floor covers more than its isometric foot tile.
      // Reserve desks first so a member returning to work takes priority over a visitor.
      const occupied = new Map();
      const spriteSize = layout.size[0] / 15;
      for (const agent of members) {
        const desk = layout.stations[agent.station];
        if (desk) occupied.set(agent.id, floorPixels(layout, desk.foot));
      }
      const available = (id, foot) => {
        const [x, y] = floorPixels(layout, foot);
        for (const [owner, [ox, oy]] of occupied) {
          if (owner !== id && Math.abs(x - ox) < spriteSize && Math.abs(y - oy) < spriteSize) return false;
        }
        return true;
      };
      const counts = { desk: 0, meeting: 0, pantry: 0 };
      const pick = items => items[Math.floor(random() * items.length)];
      const reserve = (id, visit) => {
        plan.set(id, visit);
        occupied.set(id, floorPixels(layout, visit.foot));
        counts[visit.area]++;
      };
      for (const a of idle) {
        const old = previous.get(a.id);
        if (!old || old.until <= now || old.station !== a.station) continue;
        const places = old.area === 'desk' ? [layout.stations[a.station]?.foot] : layout.zones?.[old.area]?.places;
        if (places?.some(p => p && String(p) === String(old.foot)) && available(a.id, old.foot)) reserve(a.id, old);
      }
      // Give members without a desk first choice of the limited shared seats.
      const waiting = idle.filter(a => !plan.has(a.id)).sort((a,b) =>
        Number(!!a.station) - Number(!!b.station) || Number(previous.has(a.id)) - Number(previous.has(b.id)));
      for (const a of waiting) {
        const options = {
          meeting: layout.zones?.meeting?.places ?? [],
          desk: layout.stations[a.station] ? [layout.stations[a.station].foot] : [],
          pantry: layout.zones?.pantry?.places ?? [],
        };
        for (const area of Object.keys(options)) options[area] = options[area].filter(p => available(a.id, p));
        const areas = Object.keys(options).filter(area => options[area].length);
        if (!areas.length) continue;
        const other = areas.filter(area => area !== previous.get(a.id)?.area);
        const choices = other.length ? other : areas;
        const min = Math.min(...choices.map(area => counts[area]));
        const area = !previous.size && !counts.meeting && choices.includes('meeting')
          ? 'meeting' : pick(choices.filter(area => counts[area] === min));
        const [pose, label] = pick(breaks[area]);
        reserve(a.id, { area, foot: pick(options[area]), station: a.station, pose, label, until: now + 18000 + random() * 26000 });
      }
      return plan;
    }

    function figureRoute(layout, seat) {
      const zone = layout.zones?.[seat.area];
      const index = zone?.places?.findIndex(p => String(p) === String(seat.foot));
      const path = [seat.foot, ...(zone?.routes?.[index] ?? seat.via ?? [])];
      if (zone?.exit) path.push(zone.exit);
      path.push([path[path.length - 1][0], layout.corridorY]);
      return JSON.stringify(path.map(point => project(layout, point)));
    }

    function walkFigure(node, oldRoute, newRoute, layout) {
      if (!node?.animate || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
      const from = JSON.parse(oldRoute), to = JSON.parse(newRoute);
      // Join at the first common waypoint, including a destination on the other route.
      const joint = from.findIndex(p => to.some(q => p[0] === q[0] && p[1] === q[1]));
      if (joint >= 0) {
        to.length = to.findIndex(q => q[0] === from[joint][0] && q[1] === from[joint][1]);
        from.length = joint + 1;
      }
      const frames = [];
      let distance = 0;
      for (const [x,y] of [...from, ...to.reverse()]) {
        const last = frames.at(-1);
        if (last) {
          const step = Math.hypot(x - last.x, (y - last.y) * (layout ? layout.size[1] / layout.size[0] : 1));
          if (!step) continue;
          distance += step;
        }
        frames.push({ x, y, distance });
      }
      if (!distance) return;
      node.dataset.walking = 'true';
      const timing = { duration: Math.min(6500, distance * 85), easing: 'linear' };
      const animation = node.animate(frames.map(p => ({ left: p.x + '%', top: p.y + '%', offset: p.distance / distance })), timing);
      // Mirror the sprite at each turn in screen space, keeping its feet anchored.
      let direction = Math.sign(frames.find(p => p.x !== frames[0].x)?.x - frames[0].x) || 1;
      const facing = node.querySelector('summary .npl-sprite').animate(frames.map((p, i) => {
        const next = frames[i + 1];
        if (next && next.x !== p.x) direction = Math.sign(next.x - p.x);
        return { transform: 'translate(-50%,-95%) scaleX(' + direction + ')', offset: p.distance / distance, easing: 'steps(1,end)' };
      }), timing);
      // The illustration is flat. Cut the foreground partitions out of the
      // walking sprite and its shadow, leaving the inspector fully interactive.
      // Coordinates are relative to the bottom centre of the moving summary.
      const masks = [];
      if (layout?.partitions) {
        const [w,h] = layout.size, [ox,oy] = layout.origin;
        const walls = layout.partitions.map(([x,y,span,axis,glass]) => {
          const left = ox + 2*(x-y), top = oy + x+y, height = glass ? 20 : 8;
          const dx = axis === 'x' ? 2*span : -2*span;
          return {
            behind: (u,v) => axis === 'x' ? v < y : u < x,
            corners: [[left,top], [left,top-height], [left+dx,top+span-height], [left+dx,top+span]],
          };
        });
        for (let i=1; i<frames.length; i++) {
          const a = frames[i-1], b = frames[i];
          const diff = ((a.x+b.x)*w/200 - ox)/2, sum = (a.y+b.y)*h/200 - oy;
          // Routes cross the partition lines only in doorways. Duplicate
          // offsets switch the mask at turns without morphing unrelated walls.
          const front = walls.filter(wall => wall.behind((sum+diff)/2, (sum-diff)/2));
          for (const p of [a,b]) {
            const start = '-10cqw -10cqw';
            const path = [start, '15cqw -10cqw', '15cqw 15cqw', '-10cqw 15cqw', start];
            for (const wall of front) {
              const points = wall.corners.map(([x,y]) =>
                'calc(50% + ' + (100*x/w-p.x) + 'cqw) calc(100% + ' + ((100*y-p.y*h)/w) + 'cqw)');
              path.push(...points, points[0], start);
            }
            masks.push({ clipPath: 'polygon(evenodd,' + path.join(',') + ')', offset: p.distance/distance });
          }
        }
      }
      const mask = masks.length ? node.querySelector('summary').animate(masks, timing) : null;
      animation.onfinish = () => { delete node.dataset.walking; };
      return () => { animation.cancel(); facing.cancel(); mask?.cancel(); delete node.dataset.walking; };
    }
    const cny = new Intl.NumberFormat('zh-CN', { style: 'currency', currency: 'CNY', minimumFractionDigits: 2, maximumFractionDigits: 6 });
    function expenseAmount(report, compact = false) {
      if (!report?.available) return '用量服务未接入';
      if (report.low === null) return report.archive === 'loading' ? '正在汇总' : '暂无可计价用量';
      const amount = n => compact && n > 0 && n < 0.01 ? '<¥0.01' : compact ? '¥' + n.toFixed(2) : cny.format(n);
      return report.low === report.high ? amount(report.low) : amount(report.low) + ' – ' + amount(report.high);
    }

    const number = n => Number.isFinite(n) ? n.toLocaleString('zh-CN') : '暂无';
    const sessionLabel = a => [a.name, a.realName, a.id].filter(Boolean).join(' · ');

    function Figures({ rows }) {
      return h('dl', { className: 'npl-figures' }, rows.flatMap(([label, n]) =>
        [h('dt', { key: label }, label), h('dd', { key: label + '-value' }, number(n))]));
    }

    function ledgerName(agent, team) {
      const job = team?.[agent.deskRole ?? agent.role];
      const assignment = job?.station ? job.station + ' ' + job.label
        : agent.roleLabel ? agent.roleLabel + '（无固定工位）' : '未分配';
      return agent.name + ' · ' + assignment;
    }

    function ContextLedger({ agents, team }) {
      const ordered = [...agents].sort((a, b) => (b.context?.ratio ?? -1) - (a.context?.ratio ?? -1));
      const available = ordered.filter(a => Number.isFinite(a.context?.ratio));
      const peak = available[0];
      const names = new Map(agents.map(a => [a.id, [ledgerName(a, team), a.realName, a.id].filter(Boolean).join(' · ')]));
      return h('section', { className: 'npl-context-ledger' },
        h('h4', null, '角色上下文'),
        h('small', null, `在岗会话 ${agents.length} · 可测窗口 ${available.length}`),
        peak ? h('p', null, '占用最高 · ' + ledgerName(peak, team) + ' · ' + Math.round(peak.context.ratio * 100) + '%') : null,
        agents.length ? h('details', { className: 'npl-ledger-details', open: true }, h('summary', null, '按角色查看会话'), ordered.map(a => {
          const c = a.context;
          const parts = c?.breakdown;
          const usage = c?.usage;
          const history = c?.history;
          const ratio = c?.ratio;
          const sharedName = agents.some(other => other.id !== a.id && other.name === a.name);
          return h('details', { key: a.id, className: 'npl-ledger-session' },
            h('summary', null, h('span', null, ledgerName(a, team)),
              h('b', null, Number.isFinite(ratio) ? Math.round(ratio * 100) + '%' : '暂无读数'),
              sharedName ? h('small', { className: 'npl-session-id' }, (a.realName || a.id) + ' · ' + a.id.slice(-6)) : null),
            h('div', { className: 'npl-ledger-lines' },
              h('small', null, '会话 · ' + (a.realName || a.name) + ' · ' + a.id),
              a.parent ? h('small', null, '上级 · ' + (names.get(a.parent) || a.parent)) : null,
              Number.isFinite(ratio) ? h('progress', { max: 1, value: Math.min(1, ratio), 'aria-label': '最近请求窗口占用' }) : null,
              c ? h('span', null, '最近请求 / 窗口 · ' + number(c.pressureTokens) + ' / ' + number(c.contextWindow)) : null,
              Number.isFinite(c?.projectedTokens) ? h('span', null, '下一次预计 · ' + number(c.projectedTokens) + ' Token') : null,
              parts ? h('div', { className: 'npl-composition', 'aria-hidden': true }, [parts.systemTokens, parts.toolsTokens, parts.messageTokens].map((n,i) => h('i', { key:i, style:{flexGrow:n} }))) : null,
              parts ? h('div', null, h('b', null, '组成估算 · Token'),
                h(Figures, { rows: [['系统', parts.systemTokens], ['工具定义', parts.toolsTokens], ['消息', parts.messageTokens]] })) : null,
              usage ? h('div', null, h('b', null, '会话累计 · Token'),
                h(Figures, { rows: [['未缓存输入', usage.uncachedInputTokens], ['缓存读', usage.cacheReadTokens],
                  ['缓存写', usage.cacheWriteTokens], ['输出', usage.outputTokens]] })) : null,
              c?.stats ? h('span', null, number(c.stats.turns) + ' 轮 · ' + number(c.stats.steps) + ' 步') : null,
              history ? h('span', null, '本会话压缩 ' + history.compactions + ' 次 · 剪枝 ' + history.prunes + ' 次') : null,
              history?.samples?.length ? h('div', null, h('b', null, '近期请求输入 · Token'),
                h('div', { className: 'npl-trend', 'aria-hidden': true }, history.samples.map((n,i) =>
                  h('i', { key:i, title:number(n), style:{height:(100 * n / Math.max(1, ...history.samples)) + '%'} }))),
                h('small', null, history.samples.map(number).join(' → '))) : null));
        })) : null);
    }

    function FinancePanel({ report, scope, preview, agents, team }) {
      return h('section', { id: 'npl-finance', className: 'npl-finance', tabIndex: -1, 'aria-label': '财务账本' },
        h('h4', null, '财务账本' + (team?.finance?.name ? ' · ' + team.finance.name : '')),
        h('small', null, (preview ? '示例 · ' : '') + (scope ? baseName(scope) : '全部工作区') + ' · 模型费估算'),
        h('strong', { title: expenseAmount(report) }, expenseAmount(report, true)),
        report.unread ? h('small', null, report.unread + ' 个会话未读取') : null,
        h('span', null, report.sessions + ' 个会话 · 已计价 ' + report.priced + ' 次'),
        h('details', { className: 'npl-ledger-details' }, h('summary', null, '计价明细 · 未计价 ' + report.skipped + ' 次'),
          h('div', { className: 'npl-ledger-lines' },
            (report.unpricedRoutes || []).map(r => h('span', { key: r.model }, r.model + ' · ' + r.count + ' 次')),
            Number.isFinite(report.low) ? h('span', null, '估算金额 · ' + expenseAmount(report)) : null,
            report.archive !== 'ready' ? h('span', null, { loading: '历史会话汇总中', absent: '仅覆盖已加载会话', failed: '历史会话列表读取失败' }[report.archive]) : null,
            h('small', null, '官方调用按 2026-11-30 人民币价格及时段估算。' + (report.customRates ? '自定义路由采用配置费率。' : '') + '单独收费的工具另计。'),
            h('a', { href: 'https://platform.deepseek.com/usage', target: '_blank', rel: 'noopener noreferrer' }, '查看账户实扣账单'),
            h('a', { href: 'https://api-docs.deepseek.com/zh-cn/quick_start/pricing/', target: '_blank', rel: 'noopener noreferrer' }, '计价依据'))),
        h(AgentExpenses, { report, agents, team }),
        h(ContextLedger, { agents, team }));
    }

    /** 按 agent 分摊：这是谁花的钱、谁的上下文快满了。 */
    function AgentExpenses({ report, agents, team }) {
      const byId = new Map((report?.bySession || []).map(row => [row.id, row]));
      const rows = agents
        .map(agent => ({ agent, cost: byId.get(agent.id), ratio: agent.context?.ratio }))
        .filter(row => row.cost || Number.isFinite(row.ratio))
        .sort((a, b) => (b.cost?.low ?? 0) - (a.cost?.low ?? 0) || (b.ratio ?? 0) - (a.ratio ?? 0));
      if (!rows.length) return null;
      const money = n => '¥' + (Number(n) || 0).toFixed(n < 0.1 ? 4 : 2);
      // 默认展开：总账之外要一眼看到“谁花的”
      return h('details', { className: 'npl-ledger-details', open: true },
        h('summary', null, '按 agent 花费 · ' + rows.length + ' 位'),
        h('div', { className: 'npl-ledger-lines npl-agent-costs' },
          rows.map(({ agent, cost, ratio }) => h('div', { key: agent.id, className: 'npl-agent-cost' },
            h('span', { className: 'npl-agent-cost-name' }, ledgerName(agent, team)),
            h('b', null, cost ? money(cost.low) : '—'),
            h('small', { className: 'npl-agent-cost-meta' }, [
              cost ? `${cost.priced} 次计价` : '未计价',
              Number.isFinite(ratio) ? `上下文 ${Math.round(ratio * 100)}%` : null,
            ].filter(Boolean).join(' · '))),
          )),
        h('small', null, '按会话累计；未计价调用不计入金额（多为第三方路由未配置费率）。'));
    }

    // 技能库没有独立岗位：复用运营岗的角色造型（人型用运营那位，派活用 role: growth）。
    const librarian = { id: 'napoli-librarian', name: '技能管理员', role: 'growth' };
    const skillSources = new Map([
      ['project-dsh', '项目 · DSH'], ['project-agents', '项目 · Agents'], ['runtime', '插件注册'],
      ['user-dsh', '个人 · DSH'], ['user-agents', '个人 · Agents'], ['bundled', '内置'], ['custom', '自定义目录'],
    ]);

    function skillCategory(name) {
      if (/research|literature|citation|paper|arxiv|scholar|nature|statistic/.test(name)) return '科研';
      if (/code|git|development|test|debug|api|plugin|frontend|deploy/.test(name)) return '开发';
      if (/office|docx|pdf|sheet|slide|calendar|lark|excel/.test(name)) return '办公';
      return '其他';
    }

    function SkillStation({ layout, atlas, skills, managerName }) {
      const spot = layout.skillLibrary;
      const recent = Boolean(skills?.recentAt && Date.now() - skills.recentAt < 12000);
      const status = skills?.status;
      const count = status === 'ready' || status === 'partial' ? ' · ' + skills.items.length + ' 项' : '';
      const home = position(project(layout, spot.foot));
      const end = spot.walkTo && position(project(layout, spot.walkTo));
      const pin = position(project(layout, spot.pin));
      return h('details', { className:'npl-library', id:'npl-skill-station', 'data-npl-inspector':'map' },
        h('summary', { 'aria-label':[managerName, '技能管理员', '技能库' + count].filter(Boolean).join(' · '),
          title:[managerName, '技能管理员'].filter(Boolean).join(' · ') },
        h('span', { className: 'npl-skill-person', 'data-patrol': end && atlas && skills ? 'true' : undefined,
          'data-reading': recent ? 'true' : undefined,
          style: { ...home, ...(end && { '--home-x':home.left, '--home-y':home.top, '--end-x':end.left, '--end-y':end.top }) } },
          atlas && skills ? h(Sprite, { agent: librarian, pose: recent ? 'reading' : end ? 'walk' : 'idle', atlas }) : null),
        h('span', { className: 'npl-pin npl-skill-pin', style:pin,
          'data-recent': recent ? 'true' : undefined }, h('i', { 'aria-hidden': 'true' }), '技能库' + count)),
        h('div', { className:'npl-inspector', style:pin },
          h(CloseDetailsButton, { label:'关闭技能库详情' }), h('strong', null, '技能库' + count),
          h('span', null, ['管理员', managerName].filter(Boolean).join(' · ')),
          skills?.recentAt ? h('small', null, '最近加载 · ' + new Date(skills.recentAt).toLocaleString('zh-CN')) : null,
          h('a', { href:'#npl-skills' }, '查看完整技能清单')));
    }

    function SkillCatalog({ skills, workspace, preview }) {
      const items = skills?.items ?? [];
      const issue = {
        unavailable: '当前 DSH 未提供技能清单服务。',
        'unknown-scope': '工作区技能可用性未知。',
        error: '技能目录暂时读不到，会自动重试。',
        partial: '部分来源仍未返回，下面是目前发现的技能。',
      }[skills?.status];
      const skillTime = new Intl.DateTimeFormat('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
      const availability = skill => {
        if (skill.model === true && skill.user === true) return '模型和用户可调用';
        if (skill.model === true) return skill.user === false ? '仅模型可调用' : '模型可调用';
        if (skill.user === true) return skill.model === false ? '仅用户可调用' : '用户可调用';
        if (skill.model === false && skill.user === false) return '当前禁止调用';
        return '调用权限未知';
      };
      return h('details', { id: 'npl-skills', className: 'npl-skill-catalog', 'data-npl-inspector': 'inline' },
        h('summary', null, '技能管理员 · Skills 清单'),
        h('div', { className: 'npl-skill-content' },
          h(CloseDetailsButton, { label: '关闭技能清单' }),
          h('small', null, preview ? '示例目录' : workspace ? baseName(workspace) + ' · 工作区目录' : '共享目录 · 选择工作区可查看项目技能'),
          issue || !skills ? h('p', { role: 'status' }, issue ?? '正在读取技能目录…') : null,
          items.length ? h(React.Fragment, null,
            h('div', { className: 'npl-skill-filters' },
              h('input', { type: 'search', className: 'npl-input', 'data-skill-search': '', 'aria-label': '搜索技能', placeholder: '搜索技能名称或用途' }),
              h('select', { className: 'npl-input', 'data-skill-category': '', 'aria-label': '技能类别' },
                [['','全部类别'],['科研','科研'],['开发','开发'],['办公','办公'],['其他','其他']].map(([key,label]) =>
                  h('option', { key, value: key }, label)))),
            h('div', { className: 'npl-skill-list' },
              items.map(skill => h('details', { key: skill.name, 'data-skill-item': skillCategory(skill.name),
                'data-skill-keywords': [skill.name, skill.description, skill.whenToUse].join(' ').toLowerCase() },
                h('summary', null, skill.name, h('small', null, skillSources.get(skill.source) ?? (skill.source || '来源未知'))),
                h('p', null, skill.description || '暂无用途说明'),
                skill.whenToUse ? h('p', null, '适用场景 · ' + skill.whenToUse) : null,
                h('p', null, [availability(skill), skill.provider, skill.dependencies?.length ? '依赖 · ' + skill.dependencies.join('、') : '依赖信息未知'].filter(Boolean).join(' · ')),
                Number.isFinite(skill.lastUsedAt) ? h('p', null, '最近加载 · ' + skillTime.format(skill.lastUsedAt) + (skill.actor ? ' · ' + skill.actor : '')) : null))),
            h('p', { 'data-skill-empty': '', hidden: true, role: 'status' }, '没有匹配的技能。'))
            : skills?.status === 'ready' ? h('p', null, '当前目录没有技能。') : null));
    }

    function mountSkillLibrary(root) {
      if (!root?.querySelector) return () => {};
      const catalog = root.querySelector('#npl-skills');
      if (!catalog) return () => {};
      const search = catalog.querySelector('[data-skill-search]');
      const category = catalog.querySelector('[data-skill-category]');
      const filter = () => {
        let visible = 0;
        const query = search?.value.trim().toLowerCase() ?? '';
        for (const item of catalog.querySelectorAll('[data-skill-item]')) {
          item.hidden = Boolean((category?.value && item.dataset.skillItem !== category.value) || !item.dataset.skillKeywords.includes(query));
          if (!item.hidden) visible++;
        }
        const empty = catalog.querySelector('[data-skill-empty]');
        if (empty) empty.hidden = visible > 0;
      };
      const open = event => {
        const link = event.target.closest?.('a[href="#npl-skills"]');
        if (!link) return;
        event.preventDefault();
        const card = link.closest('details[data-npl-inspector="map"]');
        if (card) card.open = false;
        catalog.open = true;
        catalog.scrollIntoView({ block: 'nearest' });
        (search ?? catalog.querySelector('summary'))?.focus({ preventScroll: true });
      };
      root.addEventListener('click', open);
      search?.addEventListener('input', filter);
      category?.addEventListener('change', filter);
      filter();
      return () => {
        root.removeEventListener('click', open);
        search?.removeEventListener('input', filter);
        category?.removeEventListener('change', filter);
      };
    }

    function Workstation({ station, art, agent, layout, job, onAssign, finance, members, workByOwner, visits, memory }) {
      const pin = project(layout, art.pin);
      const waiting = agent && ((agent.tool === 'ask_user' && agent.deviceActive !== false) || agent.status === 'blocked');
      return h('details', { className: 'npl-cell npl-pin', 'data-npl-inspector': 'map',
        'data-station': station.id, 'data-upper': pin[1] < 50 ? 'true' : undefined, style: { ...position(pin), '--anchor-x': pin[0] + 'cqw' } },
        h('summary', { title: job.label + ' · 查看工位', 'aria-label': station.id + ' · ' + job.label + ' · 查看工位' },
          h('i', { className: 'npl-pin-light', 'data-state': waiting ? 'waiting' : agent ? 'present' : 'empty' }),
          h('span', { className:'npl-role-label' }, h('b', null, station.id), ' ' + job.short + '岗')),
        h('div', { className: 'npl-inspector' }, h(CloseDetailsButton), h('strong', null, [members[0]?.name, job.label].filter(Boolean).join(' · ')),
          h('span', null, job.duty), h('span', null, '交付 · ' + job.output),
          h('small', null, [layout.zones?.[art.zone]?.name, art.props].filter(Boolean).join(' · ')),
          agent && !members.includes(agent) ? h(SessionWork, { agent, tickets: workByOwner.get(agent.id), label: '借用工位 · ' + activity(agent) }) : null,
          members.length ? members.map(member => h(SessionWork, { key: member.id, agent: member, tickets: workByOwner.get(member.id),
            label: member.name + ' · ' + (visits.get(member.id)?.label ?? activity(member, workByOwner.has(member.id))) }))
            : h('small', null, '当前无岗位会话' + (agent ? '' : ' · 空工位')),
          h(RoleHistory, { memory }),
          job.id === 'finance' && finance ? h('strong', null, '模型费估算 · ' + expenseAmount(finance)) : null,
          job.id === 'finance' ? h('a', { href: '#npl-finance' }, '查看财务账本') : null,
          onAssign ? h('button', { type: 'button', className: 'npl-btn npl-btn-mini', onClick: () => onAssign(job.id) }, '按此岗位派活') : null));
    }

    // Only the water layer changes: keep its pixel-wave luminance, foreground art, sprites and labels.
    function workspaceWaterColor(workspace) {
      if (typeof workspace !== 'string' || !/^(?:\/|[a-z]:[\\/]|\\\\)/i.test(workspace)) return null;
      const key = workspace.replace(/[\\/]+$/, '') || '/';
      let hash = 2166136261;
      for (let i = 0; i < key.length; i++) hash = Math.imul(hash ^ key.charCodeAt(i), 16777619);
      // Spread similar project names across the palette; derive every tint solely from its path.
      hash = Math.imul(hash ^ (hash >>> 16), 0x7feb352d);
      hash = Math.imul(hash ^ (hash >>> 15), 0x846ca68b);
      hash = (hash ^ (hash >>> 16)) >>> 0;
      const hues = [22, 39, 67, 92, 124, 148, 166, 184, 207, 231, 255, 281, 312, 336];
      const hue = hues[hash % hues.length] + ((hash >>> 8) % 7 - 3);
      return `hsl(${hue} ${23 + ((hash >>> 16) % 12)}% 73%)`;
    }

    function Floor({ stations, liveAgents, aisle, roleSeats = [], tickets, attention, events, preview, layout, team, onAssign, onTalk, finance, previewVisits, workspace, projectTitle, skills }) {
      const waterColor = workspaceWaterColor(workspace);
      const atlas = useCharacterAtlas(layout.characterAtlas);
      const deskJobs = new Map(Object.entries(team).map(([id, job]) => [job.station, { ...job, id }]));
      const members = [...liveAgents, ...aisle];
      const workByOwner = new Map();
      for (const ticket of tickets) {
        if (!ticket.owner || ticket.status !== 'working') continue;
        if (!workByOwner.has(ticket.owner)) workByOwner.set(ticket.owner, []);
        workByOwner.get(ticket.owner).push(ticket);
      }
      const localVisits = useRef(new Map());
      const visitState = previewVisits ?? localVisits;
      const visits = planBreaks(members, layout, workByOwner, visitState.current);
      visitState.current = visits;
      const atDesks = liveAgents.filter(a => !visits.has(a.id) || visits.get(a.id).area === 'desk');
      const occupants = new Map(atDesks.map(a => [a.station, a]));
      const seats = new Map(atDesks.filter(a => layout.stations[a.station]).map(a => [a.id, layout.stations[a.station]]));
      for (const [id, visit] of visits) {
        if (visit.area === 'desk') continue;
        seats.set(id, visit);
      }
      const inAisle = aisle.filter(a => !seats.has(a.id));
      const history = new Map();
      for (const seat of roleSeats) {
        const role = seat.deskRole ?? seat.role;
        const records = [...(history.get(role) ?? []), ...(seat.memory ?? [])];
        history.set(role, records.sort((a, b) => (b.at ?? 0) - (a.at ?? 0)).slice(0, 3));
      }
      const roleOfMember = a => a.deskRole ?? a.role ?? (a.station === 'S0' ? 'lead' : null);
      const figureProfile = agent => {
        const role = roleOfMember(agent);
        return { tickets: workByOwner.get(agent.id), memory: team[role] ? history.get(role) ?? [] : undefined,
          signals: attention.filter(group => group.items.some(item => item.owner === agent.id)) };
      };
      const exchange = events.find(e => e.type === 'handover' && seats.get(e.from) && seats.get(e.to));
      const showExchange = exchange && Date.now() - exchange.at < 8500;
      const start = exchange && project(layout, seats.get(exchange.from).foot);
      const end = exchange && project(layout, seats.get(exchange.to).foot);
      const mapRef = useRef(null);
      useEffect(() => {
        const camera = mountCamera(mapRef.current);
        return () => camera.destroy();
      }, []);
      const camButton = (action, text, label) => h('button', {
        type: 'button',
        className: 'npl-cam-btn',
        'data-cam-action': action,
        'aria-label': label,
        title: label,
      }, text);
      return h('div', { className: 'npl-map', ref: mapRef },
        h('div', { className: 'npl-map-tools' },
          h('strong', null, (projectTitle || (workspace ? baseName(workspace) : '全部项目')) + ' · 办公室平面图'),
          h('label', null, h('input', { type: 'checkbox', name: 'hide-pins' }), '隐藏铭牌'),
          preview && exchange ? h('label', null, h('input', { type: 'checkbox', name: 'replay' }), '回放交接') : null,
          h('span', { className: 'npl-cam-hint' }, '滚轮缩放 · 拖动平移 · 双击复位'),
          h('div', { className: 'npl-cam', role: 'group', 'aria-label': '视角控制' },
            camButton('out', '−', '缩小'),
            h('span', { className: 'npl-cam-read', 'data-cam-readout': 'zoom', title: '缩放比例（100% = 适配当前视角）' }, '100%'),
            camButton('in', '+', '放大'),
            camButton('reset', '复位', '复位视角：正面、居中、100%'))),
        h('div', {
          className: 'npl-map-viewport',
          tabIndex: 0,
          role: 'region',
          title: '滚轮缩放 · 拖动平移 · 双击复位',
          'aria-label': '办公室平面图：滚轮缩放，拖动平移',
          'data-size': layout.size.join(' '),
          'data-label-level': 'overview',
          style: {
            aspectRatio: layout.size.join(' / '),
            ...(waterColor ? { '--npl-water-color': waterColor, '--npl-water-blend': 'luminosity' } : {}),
            '--npl-scale': '1',
            '--npl-pan-x': '0px',
            '--npl-pan-y': '0px',
          },
        },
          h('div', { className: 'npl-floor' },
            Object.entries(layout.zones || {}).filter(([, zone]) => zone.places).map(([id, zone]) => {
              const guests = members.filter(a => {
                const visit = visits.get(a.id);
                return visit && visit.area !== 'desk' ? visit.area === id : layout.stations[a.station]?.zone === id;
              });
              const roomName = id === 'pantry' ? '茶水间' : zone.name;
              return h('details', { key: id, className: 'npl-pin npl-pantry', 'data-npl-inspector': 'map', 'data-room': id, style: position(project(layout, zone.marker)) },
              h('summary', null, roomName + ' · ' + guests.length + (id === 'pantry' ? ' 人待命' : ' 人')),
              h('div', { className: 'npl-inspector' }, h(CloseDetailsButton), h('strong', null, roomName), guests.length ? guests.map(a =>
                h('div', { key: a.id }, h('span', null, [a.roleLabel, a.name, a.realName].filter((value, index, parts) => value && parts.indexOf(value) === index).join(' · ')),
                  onTalk ? h('button', { className: 'npl-btn npl-btn-mini', type: 'button', onClick: () => onTalk(a.id) }, '递话') : null))
                : '当前无人'));
            }),
            Object.entries(layout.zones || {}).filter(([,zone]) => !zone.places).map(([id, zone]) => h('span', {
              key: id, className: 'npl-zone', style: { ...position(project(layout, zone.marker)), '--zone-color': zone.color },
            }, zone.name)),
            stations.filter(s => layout.stations[s.id] && deskJobs.has(s.id)).map(station => {
              const job = deskJobs.get(station.id);
              return h(Workstation, { key: station.id, station, layout, finance, job, onAssign, art: layout.stations[station.id],
                agent: occupants.get(station.id), members: members.filter(a => roleOfMember(a) === job.id),
                workByOwner, visits, memory: history.get(job.id) });
            }),
            layout.skillLibrary ? h(SkillStation, { layout, atlas, skills, managerName:team.growth?.name }) : null,
            atDesks.map(agent => {
              const art = layout.stations[agent.station];
              if (!art?.lamp || !agent.deviceActive || agent.tool === 'ask_user' || agent.status === 'blocked') return null;
              return h('span', { key: agent.id, className: 'npl-equipment', style: { ...position(project(layout, art.lamp)), '--lamp-color': art.glow }, title: '工位活动 · ' + (agent.tool || agent.name) });
            }),
            members.map(agent => {
              const art = seats.get(agent.id);
              return art ? h(AgentFigure, { key: agent.id, agent, atlas, layout, rest: visits.get(agent.id), route: figureRoute(layout, art), spot: position(project(layout, art.foot)),
                upperRow: project(layout, art.foot)[1] < 50, ...figureProfile(agent) }) : null;
            }),
            exchange && (preview || showExchange) ? h('span', { key: exchange.id, className: 'npl-envelope' + (showExchange ? ' npl-transit' : ''),
              style: { '--from-x': start[0]+'%', '--from-y': start[1]+'%', '--to-x': end[0]+'%', '--to-y': end[1]+'%' },
              'aria-hidden': true }) : null)),
        inAisle.length ? h('div', { className: 'npl-aisle' }, h('b', null, '过道 · ' + inAisle.length),
          inAisle.map(agent => h(AgentFigure, { key: agent.id, agent, atlas, inAisle: true, ...figureProfile(agent) }))) : null);
    }

    const baseName = (path) => String(path || '').split('/').filter(Boolean).pop() || path || '未命名';

    /** 工作区切换：默认跟随宿主焦点，也能手动锁一个或看全部。 */
    function ScopeBar({ live = {}, projects = [], scope, onScope, onOpen, loading }) {
      const workspaces = live.workspaces || [];
      const selectedPath = scope === 'ALL' ? null : scope || live.scope;
      const selected = workspaces.find(w => w.path === selectedPath);
      const title = selectedPath ? selected?.title || baseName(selectedPath) : '全部项目';
      const current = scope ? title : '跟随当前 · ' + title;
      const byPath = new Map(projects.map(p => [p.path, p]));
      const switchTo = (value, label, hint) => h('button', {
        type:'submit', className:'npl-btn npl-btn-mini' + (value === scope ? ' npl-btn-on' : ''),
        'aria-pressed':value === scope, title:hint,
        name:value === 'ALL' ? 'all' : value ? 'workspace' : undefined,
        value:value === 'ALL' ? '1' : value || '',
        onClick:event => { event.preventDefault(); onScope(value); },
      }, label);
      return h('details', { className:'npl-scope' },
        h('summary', null, '工作区 · ' + current),
        h('form', { method:'get' },
          h('div', { className:'npl-scope-actions' },
            switchTo('ALL', '全部项目', '查看所有工作区'), switchTo(null, '跟随当前', '跟随当前对话的工作区')),
          workspaces.map(w => {
            const chats = byPath.get(w.path)?.conversations || w.chatLinks || [];
            const name = w.title || baseName(w.path);
            return h('div', { key:w.path, className:'npl-workspace' },
              h('details', null,
                h('summary', { title:w.path }, name + ' · ' + (w.conversationCount ?? chats.length) + ' 段对话'),
                chats.length ? h('ul', null, chats.map(c => h('li', { key:c.id },
                  onOpen && (c.canOpen ?? c.agents?.some(a => a.id === c.id))
                    ? h('button', { type:'button', className:'npl-chat-link', onClick:() => onOpen(c.id) }, c.title)
                    : c.title)))
                  : h('small', null, loading ? '正在读取历史对话…' : '暂无对话')),
              switchTo(w.path, w.path === selectedPath ? '当前办公室' : '进入办公室', name + ' · ' + w.path));
          })));
    }

    function ProjectDirectory({ projects, scope, loading, team, onOpen, onJump }) {
      const count = projects.reduce((n, p) => n + p.conversations.length, 0);
      const sessionList = p => p.conversations.length ? p.conversations.map(c =>
        h('details', { key:c.id },
          h('summary', null, c.title + ' · ' + c.agents.length + ' 个 Agent'),
          onOpen && c.agents.some(a => a.id === c.id) ? h('button', { className:'npl-btn npl-btn-mini', onClick:() => onOpen(c.id) }, '打开对话') : null,
          h('ul', null, c.agents.map(a => h('li', { key:a.id },
            a.status === 'offline' ? h('b', null, a.name) : h('button', { type:'button', className:'npl-btn npl-btn-mini',
              title:'在办公室查看 ' + a.name, 'data-npl-jump-kind':'agent', 'data-npl-jump-owner':a.id, 'data-npl-jump-id':a.id,
              onClick:() => onJump({ kind:'agent', id:a.id, owner:a.id }) }, a.name), h('code', { title:a.id }, '#' + a.id.slice(-6)),
            h('small', null, [a.isSubagent ? '子 Agent' : '对话主 Agent', team?.[a.role]?.label || a.role,
              a.hostName !== a.name && a.hostName, a.label !== a.name && a.label !== a.hostName && a.label,
              a.parent && '上级 #' + a.parent.slice(-6),
              ({ offline:'未在岗', running:'运行中', blocked:'等待输入', idle:'在岗待命' })[a.status] || a.status].filter(Boolean).join(' · ')))))))
        : h('small', null, loading ? '正在读取历史对话…' : '暂无对话');
      return h('details', { className:'npl-projects' },
        h('summary', null, '对话与 Agent · ' + count + ' 段对话' + (loading ? ' · 正在同步历史' : '')),
        projects.map(p => scope ? h('section', { key:p.path }, sessionList(p)) : h('details', { key:p.path || 'unknown' },
          h('summary', null, p.title + ' · ' + p.conversations.length + ' 段对话'), sessionList(p))));
    }

    const TICKET_LABEL = {
      inbox: '待派',
      queued: '排队',
      working: '在做',
      idle: '等下一步',
      review: '待验收',
      done: '完成',
      aborted: '中断',
      bounced: '被打回',
      returned: '待重新分派',
    };

    const elapsedOf = (ticket) => {
      if (!ticket.startedAt) return '';
      const ms = (ticket.endedAt ?? Date.now()) - ticket.startedAt;
      if (ms >= 86400000) return Math.floor(ms / 86400000) + ' 天';
      if (ms >= 3600000) return Math.floor(ms / 3600000) + ' 小时';
      if (ms < 60000) return `${Math.max(1, Math.round(ms / 1000))}s`;
      if (ms < 3600000) return `${Math.round(ms / 60000)}m`;
      return `${(ms / 3600000).toFixed(1)}h`;
    };

    const ACTION_LABELS = {
      create: '创建', handover: '移交', submit: '提交验收', approve: '验收通过',
      return: '退回补做', cancel: '中断', complete: '完成', retry: '重新派发',
    };

    const safeLink = value => {
      if (typeof value !== 'string' || !/^https?:\/\//i.test(value)) return null;
      try {
        const url = new URL(value);
        return url.username || url.password ? null : url.href;
      } catch { return null; }
    };

    // Only an explicitly reported absolute file inside the ticket's project may open here.
    const scopedArtifactPath = (path, cwd) => {
      if (typeof path !== 'string' || typeof cwd !== 'string' || /[\x00-\x1f\\]/.test(path)) return null;
      const root = cwd.replace(/\/+$/, '');
      if (!root.startsWith('/') || !path.startsWith(root + '/')) return null;
      if (path.split('/').some(part => part === '..' || part === '.')) return null;
      return path;
    };

    function DeliveryCard({ ticket: t, onOpenSession, onOpenFile, onCopy }) {
      const delivery = t.delivery;
      const summary = delivery?.summary || t.completionSummary;
      const sessionId = delivery?.sessionId || t.sessionId || t.owner;
      const artifacts = Array.isArray(delivery?.artifacts) ? delivery.artifacts : [];
      if (!summary && !sessionId && !artifacts.length) return null;
      return h('section', { className: 'npl-delivery', 'aria-label': '交付与会话' },
        h('b', null, delivery && (t.status === 'returned' || t.status === 'working') ? '上次交付与会话' : '交付与会话'),
        summary ? h('p', null, summary) : null,
        artifacts.length ? h('ul', { className: 'npl-artifacts' }, artifacts.slice(0, 12).map((artifact, i) => {
          if (!artifact || typeof artifact !== 'object') return null;
          const href = safeLink(artifact.url);
          const path = scopedArtifactPath(artifact.path, t.cwd);
          const commit = typeof artifact.commit === 'string' && /^(?:[0-9a-f]{7,40}|[0-9a-f]{64})$/i.test(artifact.commit) ? artifact.commit : null;
          const label = artifact.label || path || commit || href;
          if (!label || (!href && !path && !commit)) return null;
          return h('li', { key: i },
            href ? h('a', { href, target: '_blank', rel: 'noopener noreferrer' }, label)
              : path && sessionId && onOpenFile ? h('button', { type: 'button', className: 'npl-btn npl-btn-mini',
                onClick: () => onOpenFile(sessionId, path) }, '打开文件 · ' + label)
              : h('code', null, path || commit),
            !href && onCopy && (path || commit) ? h('button', { type: 'button', className: 'npl-btn npl-btn-mini',
              onClick: () => onCopy(path || commit, path ? '文件路径' : '提交号') }, '复制') : null);
        })) : null,
        sessionId ? h('div', { className: 'npl-ticket-controls' },
          onOpenSession ? h('button', { type: 'button', className: 'npl-btn npl-btn-mini',
            onClick: () => onOpenSession(sessionId) }, delivery?.sessionId ? '打开交付会话' : '打开负责会话') : null,
          onCopy ? h('button', { type: 'button', className: 'npl-btn npl-btn-mini', onClick: () => onCopy(sessionId, '会话 ID') }, '复制会话 ID')
            : h('code', { title: '会话 ID' }, sessionId)) : null);
    }

    function ReviewControls({ ticket, onReview }) {
      const [reason, setReason] = useState('');
      const [busy, setBusy] = useState(false);
      const [failure, setFailure] = useState('');
      const submitting = useRef(false);
      const submit = async decision => {
        if (submitting.current || (decision === 'return' && !reason.trim())) return;
        submitting.current = true;
        setBusy(true);
        setFailure('');
        try {
          await onReview(ticket, decision, reason.trim());
          setReason('');
        } catch (err) {
          setFailure(err.message || String(err));
        } finally {
          submitting.current = false;
          setBusy(false);
        }
      };
      return h('div', { className: 'npl-review', 'aria-label': '工单验收' },
        h('b', null, '验收此交付'),
        h('div', { className: 'npl-ticket-controls' },
          h('button', { type: 'button', className: 'npl-btn npl-btn-primary npl-approve', disabled: busy,
            onClick: () => submit('approve') }, '确认完成'),
          h('input', { className: 'npl-input npl-rework-reason', value: reason, maxLength: 600,
            'aria-label': '退回原因', placeholder: '退回时写清需要改什么', onChange: e => setReason(e.target.value) }),
          h('button', { type: 'button', className: 'npl-btn npl-rework', disabled: busy || !reason.trim(),
            onClick: () => submit('return') }, '退回补做')),
        failure ? h('small', { className: 'npl-review-error', role: 'alert' }, failure) : null);
    }

    /** 一张真实工单：交付信息、验收和时间线跟工单走。 */
    function TicketRow({ ticket: t, agents, onHandover, onReview, onOpenSession, onOpenFile, onCopy }) {
      const owner = agents.find(a => a.id === t.owner);
      const recipients = agents.filter(a => t.status === 'returned' || a.id !== t.owner);
      const timeline = Array.isArray(t.history) ? t.history : [];
      const person = id => !id ? '' : id === 'user' ? '你' : agents.find(a => a.id === id)?.name || id;
      return h('details', { className: 'npl-ticket', 'data-ticket-id': t.id },
        h('summary', null, h('small', null, t.id), h('b', null, t.title),
          h('small', { title:owner ? sessionLabel(owner) : t.roleLabel }, owner?.name || t.roleLabel || '未分工'),
          h('span', { className: 'npl-chip', 'data-state': t.status }, TICKET_LABEL[t.status] || t.status)),
        h('div', { className: 'npl-ticket-body' },
          h('p', null, t.spec || t.title),
          h('div', null, '负责人 · ' + (owner ? sessionLabel(owner) : t.owner || '未记录')),
          h('div', null, [t.roleLabel, elapsedOf(t), t.lastAction && '最近工具 · ' + t.lastAction].filter(Boolean).join(' / ')),
          h('small', null, '工作区 · ' + (t.cwd || '来源未知')),
          t.note || t.result ? h('small', null, t.note || t.result) : null,
          h(DeliveryCard, { ticket:t, onOpenSession, onOpenFile, onCopy }),
          t.status === 'review' && t.reviewVersion && onReview
            ? h(ReviewControls, { key: t.reviewVersion, ticket: t, onReview }) : null,
          timeline.length ? h('details', { className: 'npl-ticket-history' }, h('summary', null, '工单时间线 · ' + timeline.length),
            h('ol', null, timeline.slice(-20).map((item, i) => h('li', { key: i },
              h('b', null, ACTION_LABELS[item.action] || item.action),
              item.at ? h('time', null, new Date(item.at).toLocaleString('zh-CN', { hour12: false })) : null,
              [person(item.from), person(item.to)].filter(Boolean).length
                ? h('span', null, [person(item.from), person(item.to)].filter(Boolean).join(' → ')) : null,
              item.note ? h('small', null, item.note) : null)))) : null,
          onHandover && recipients.length > 0 && !closedTicket(t) && t.status !== 'review' ? h('select', {
            className: 'npl-input', value: '', 'aria-label': '移交 ' + t.id,
            onChange: e => onHandover(t.id, e.target.value),
          }, h('option', { value: '' }, '移交…'),
            recipients.map(a => h('option', { key: a.id, value: a.id }, sessionLabel(a)))) : null));
    }

    const closedTicket = t => t.status === 'done' || t.status === 'aborted';
    function TicketTray({ tickets, agents, ...actions }) {
      const pending = [], closed = [];
      for (const t of [...tickets].reverse()) (closedTicket(t) ? closed : pending).push(t);
      const row = t => h(TicketRow, { key: t.id, ticket: t, agents, ...actions });
      return h('section', { className: 'npl-tray' },
        h('h3', { className: 'npl-h3' }, '文件筐 · ' + tickets.length + ' 张工单'),
        pending.length ? h('div', null, h('h4', null, '未结 · ' + pending.length), pending.map(row))
          : h('p', null, '当前没有未结工单'),
        closed.length ? h('details', { className: 'npl-archive' }, h('summary', null, '已结束 · ' + closed.length + ' 张'), closed.map(row)) : null);
    }

    function focusOfficeItem(root, item) {
        const attr = item.kind === 'ticket' ? 'data-ticket-id' : 'data-agent-id';
        const node = Array.from(root?.querySelectorAll('details[' + attr + ']') || [])
          .find(el => el.getAttribute(attr) === String(item.id));
        if (!node) return;
        for (const figure of root.querySelectorAll('details[data-agent-id]')) {
          figure.toggleAttribute('data-npl-selected', figure.getAttribute('data-agent-id') === item.owner);
        }
        const archive = node.closest('.npl-archive');
        if (archive) archive.open = true;
        node.open = true;
        node.scrollIntoView?.({ block: 'nearest' });
        node.querySelector('summary')?.focus?.({ preventScroll: true });
    }

    function attentionGroups(tickets, agents) {
      const work = [...tickets].reverse();
      const ticketItems = status => work.filter(t => t.status === status)
        .map(t => ({ id:t.id, owner:t.owner, kind:'ticket', label:t.id + ' · ' + t.title,
          short:t.id + (status === 'review' ? ' 待验收' : ' 待重新分派') }));
      const awaiting = a => a.tool === 'ask_user' && a.deviceActive !== false;
      const agentItem = a => {
        const active = work.filter(t => t.owner === a.id && t.status === 'working');
        const short = a.name + (awaiting(a) ? '等你回复' : '已卡住');
        return active.length === 1 ? { id:active[0].id, owner:a.id, kind:'ticket', label:a.name + ' · ' + active[0].title, short }
          : { id:a.id, owner:a.id, kind:'agent', label:a.name, short };
      };
      const reply = agents.filter(awaiting).map(agentItem);
      const blocked = agents.filter(a => a.status === 'blocked' && !awaiting(a)).map(agentItem);
      return [
        { code:'reply', title:'等你回复', icon:'?', items:reply },
        { code:'review', title:'待验收', icon:'✓', items:ticketItems('review') },
        { code:'blocked', title:'卡住', icon:'!', items:blocked },
        { code:'returned', title:'待重新分派', icon:'↪', items:ticketItems('returned') },
      ].filter(group => group.items.length);
    }

    function Signal({ group }) {
      return h('span', { className:'npl-signal', 'data-signal':group.code, 'aria-hidden':'true' }, group.icon);
    }

    function AttentionQueue({ groups, onJump }) {
      if (!groups.length) return null;
      const button = (item, group, single) => h('button', {
        key:group.code + ':' + item.id, type:'button', className:'npl-btn npl-btn-mini', title:item.label,
        'data-npl-jump-kind':item.kind, 'data-npl-jump-id':item.id, 'data-npl-jump-owner':item.owner,
        onClick:() => onJump(item),
      }, single ? h(Signal, { group }) : null, single ? item.short : item.label);
      return h('section', { className: 'npl-attention', 'aria-label': '待处理' },
        h('b', null, '待处理'),
        groups.map(group => group.items.length === 1 ? button(group.items[0], group, true)
          : h('details', { key:group.code, className:'npl-attention-group' },
            h('summary', null, h(Signal, { group }), ' ' + group.title + ' · ' + group.items.length),
            h('div', { className:'npl-attention-items' }, group.items.map(item => button(item, group, false))))));
    }

    function EventItem(props) {
      const e = props.event;
      return h(
        'div',
        { className: 'npl-ev' },
        h('time', null, e.at ? new Date(e.at).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false }) : e.clock || ''),
        h('span', null, e.text || e.type || ''),
      );
    }

    /** 侧边栏图标：props 由宿主给 { size, active }。 */
    function OfficeIcon(props) {
      const size = typeof props?.size === 'number' ? props.size : 20;
      return h('svg', { width: size, height: size, viewBox: '0 0 24 24',
        shapeRendering: 'crispEdges', 'aria-hidden': true, style: { display: 'block' } },
        h('path', { fill: '#405e63', d: 'M2 9h2V6h15v2h2v13H3v-2H2z' }),
        h('path', { fill: '#f3d39a', d: 'M4 10h15v9H4z' }),
        h('path', { fill: '#e29765', d: 'M3 8h17v3H3z' }),
        h('path', { fill: '#fff0c5', d: 'M5 8h3v3H5z M11 8h3v3h-3z M17 8h2v3h-2z' }),
        h('path', { fill: '#6398a3', d: 'M5 12h6v5H5z M14 12h3v7h-3z' }),
        h('path', { fill: '#b5dbcf', d: 'M6 13h2v2H6z' }),
        h('path', { fill: '#6f956a', d: 'M1 13h1v-2h4v2h1v3H5v1H2v-1H1z' }),
        h('path', { fill: '#f6d367', d: 'M2 13h2v2H2z' }),
        h('path', { fill: '#ba7954', d: 'M2 17h4v3H2z' }),
        h('path', { fill: '#446e7b', d: 'M1 21h21v1H1z' }));
    }

    const REVIEW_ERRORS = {
      'review-required': '这张工单不在待验收状态，请刷新后再试。',
      'stale-review': '交付有更新，请查看最新版本后再验收。',
      'review-pending': '正在处理这次验收，请稍候。',
      'no-such-ticket': '当前工作区找不到这张工单。',
      'invalid-review-reason': '请填写 1 到 600 字的退回原因。',
    };

    function OfficePanel(props) {
      // initialSnap 只是给测试用的入口；宿主不会传它，正常挂载时是 null。
      const [snap, setSnap] = useState(props && props.initialSnap ? props.initialSnap : null);
      const [error, setError] = useState('');
      const panelRoot = useRef(null);

      // null = 跟随宿主焦点（你在哪个工作区和它说话，就看哪个）；字符串 = 手动锁定；'ALL' = 全部
      const [scope, setScope] = useState(props?.initialScope ?? null);
      const [draft, setDraft] = useState('');
      const draftInput = useRef(null);
      const chooseRole = id => {
        setDraftRole(id);
        draftInput.current?.focus();
      };
      const [draftRole, setDraftRole] = useState('');
      const [sending, setSending] = useState(false);
      const [notice, setNotice] = useState('');
      const [talkTarget, setTalkTarget] = useState('');
      const [talkDraft, setTalkDraft] = useState('');
      const [talking, setTalking] = useState(false);
      const talkPending = useRef(false);
      const talkInput = useRef(null);
      const chooseRecipient = id => {
        setTalkTarget(id);
        talkInput.current?.focus();
      };


      useEffect(() => {
        let active = true;
        let timer = 0;
        let ctrl = null;

        const poll = async () => {
          ctrl = new AbortController();
          try {
            const query =
              scope === 'ALL' ? '?all=1' : scope ? `?workspace=${encodeURIComponent(scope)}` : '';
            const res = await fetch(STATE_URL + query, {
              signal: ctrl.signal,
              headers: { accept: 'application/json' },
            });
            if (!res.ok) throw new Error('HTTP ' + res.status);
            const data = await res.json();
            if (active) {
              setSnap(data);
              setError('');
            }
          } catch (err) {
            if (active && err && err.name !== 'AbortError') {
              setError('连不上办公室：' + (err.message || String(err)));
            }
          }
          if (active) timer = setTimeout(poll, POLL_MS);
        };

        poll();
        return () => {
          active = false;
          clearTimeout(timer);
          if (ctrl) ctrl.abort();
        };
      }, [scope]);

      const scopeReady = scope === 'ALL' ? snap?.live?.scope == null : !scope || scope.replace(/\/+$/, '') === snap?.live?.scope?.replace(/\/+$/, '');
      const skillScope = snap?.live?.scope ?? null;
      const skillsEnabled = Boolean(snap?.officeLayout?.skillLibrary);
      const [skillReport, setSkillReport] = useState(props?.initialSkills ?? null);
      const skills = scopeReady && skillReport?.scope === skillScope ? skillReport : null;
      useEffect(() => {
        if (!skillsEnabled || !scopeReady || props?.preview) return;
        const ctrl = new AbortController();
        let timer;
        const refresh = async () => {
          try {
            const query = skillScope ? '?workspace=' + encodeURIComponent(skillScope) : '';
            const res = await fetch(SKILLS_URL + query, { signal: ctrl.signal });
            if (!res.ok) throw new Error('HTTP ' + res.status);
            const report = await res.json();
            if (!ctrl.signal.aborted) setSkillReport(report);
          } catch {
            if (!ctrl.signal.aborted) setSkillReport({ scope: skillScope, status: 'error', items: [] });
          }
          if (!ctrl.signal.aborted) timer = setTimeout(refresh, 6500);
        };
        refresh();
        return () => { ctrl.abort(); clearTimeout(timer); };
      }, [skillScope, skillsEnabled, scopeReady, props?.preview]);
      useEffect(() => mountSkillLibrary(panelRoot.current), [skillsEnabled, skills]);
      useEffect(() => mountInspectors(panelRoot.current), [Boolean(snap)]);
      const jumpTo = item => focusOfficeItem(panelRoot.current, item);

      const copyText = async (text, label) => {
        try {
          if (!globalThis.navigator?.clipboard?.writeText) throw new Error('clipboard unavailable');
          await navigator.clipboard.writeText(text);
          setNotice('已复制' + label);
        } catch {
          setNotice('复制不可用：' + text);
        }
      };
      const openSession = props?.onOpenSession ? async sessionId => {
        try { await props.onOpenSession(sessionId); }
        catch (err) { setNotice('会话打不开：' + (err.message || String(err))); }
      } : null;
      const openFile = props?.onOpenFile ? async (sessionId, path) => {
        try { await props.onOpenFile(sessionId, path); }
        catch (err) { setNotice('文件打不开：' + (err.message || String(err))); }
      } : null;

      /** 派一件真活：POST /act {kind:'dispatch'} —— 真的起一个子智能体。 */
      const dispatchTask = async () => {
        const prompt = draft.trim();
        if (!prompt || sending) return;
        setSending(true);
        setNotice('');
        try {
          const res = await fetch(ACT_URL, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ kind: 'dispatch', workspace: snap.live?.scope, prompt, ...(draftRole ? { role: draftRole } : {}) }),
          });
          const data = await res.json();
          if (!res.ok || data.ok === false) throw new Error(data.error || `HTTP ${res.status}`);
          setDraft('');
          setNotice(data.ticketId ? `派出去了：${data.ticketId}` : '派出去了，工单正在登记');
        } catch (err) {
          setNotice(err.message === 'no-live-agent' ? '请先打开这个范围内的一段对话，再从办公室派活。' : '派不出去：' + (err.message || String(err)));
        } finally {
          setSending(false);
        }
      };

      /** 页面上的三个真动作：说话 / 叫停 / 移交。 */
      const post = async (body) => {
        if (!scopeReady) throw new Error('工作区正在切换，请稍候。');
        const res = await fetch(ACT_URL, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ ...body, workspace: snap.live?.scope }),
        });
        const data = await res.json();
        if (!res.ok || data.ok === false) throw new Error(data.error || `HTTP ${res.status}`);
        // Polling owns the displayed scope, including while a write is in flight.
        return data;
      };

      const review = async (ticket, decision, reason) => {
        try {
          const result = await post({ kind:'review', ticketId:ticket.id, decision, reason, reviewVersion:ticket.reviewVersion });
          setNotice(decision === 'approve' ? '已确认完成：' + ticket.id
            : result.status === 'working' || result.dispatched === true ? '已退回补做：' + ticket.id
            : '已记录退回：' + ticket.id + '，需要重新分派。');
        } catch (err) {
          throw new Error(REVIEW_ERRORS[err.message] || err.message || String(err));
        }
      };

      const talk = async (action) => {
        const text = talkDraft.trim();
        if (talkPending.current || (action === 'say' && !text)) return;
        const target = talkTarget || members[0]?.id;
        const recipient = members.find(a => a.id === target);
        if (talkTarget && !recipient) {
          setNotice('该会话已离开，请重新选择收件人');
          return;
        }
        if (!target) {
          setNotice('还没有在岗的 agent 可以说话');
          return;
        }
        if (!scopeReady) {
          setNotice('工作区正在切换，请稍候。');
          return;
        }
        talkPending.current = true;
        setTalking(true);
        try {
          if (action === 'say') {
            if (!recipient.parent && recipient.isSubagent !== true && props?.onPromptSession) {
              await props.onPromptSession(target, text);
            } else {
              await post({ kind: 'say', target, text });
            }
            setTalkDraft(draft => draft.trim() === text ? '' : draft);
            setNotice('话已经递到他的桌上');
          } else {
            await post({ kind: 'interrupt', target });
            setNotice('已叫停');
          }
        } catch (err) {
          const error = err.message || String(err);
          const reason = error === 'session-not-resumable' || /cannot be resumed/i.test(error)
            ? '这个会话无法续接，请打开原会话发送，或选择其他收件人。'
            : error === 'no-sender' || error === 'not-in-tree'
              ? '找不到能向此会话递话的同树成员，请打开原会话发送。' : error;
          setNotice((action === 'say' ? '递不过去：' : '停不下来：') + reason);
        } finally {
          talkPending.current = false;
          setTalking(false);
        }
      };

      const handover = async (ticketId, target) => {
        if (!target) return;
        try {
          await post({ kind: 'handover', ticketId, target });
          setNotice(`已把 ${ticketId} 移交给 ${target}`);
        } catch (err) {
          const reason = err.message === 'closed-during-handover' ? '投递期间原工单已结束，未更改归属' : err.message || String(err);
          setNotice('移交失败：' + reason);
        }
      };

      if (!snap) {
        return h(
          'div',
          { className: 'npl-root' },
          h('style', null, CSS),
          error
            ? h('div', { className: 'npl-err' }, error)
            : h('div', { className: 'npl-skeleton' }, '正在连上办公室…'),
        );
      }

      if (!scopeReady) return h('div', { className:'npl-root', ref:panelRoot },
        h('style', null, CSS), h(ScopeBar, { key:"workspaces", live:snap.live, projects:snap.projects, scope, onScope:setScope, onOpen:openSession }),
        h('div', { className:'npl-note', role:'status' }, error || '正在切换工作区…'));

      const stations = snap.stations || [];
      const liveAgents = snap.live?.agents || [];
      const aisle = snap.live?.aisle || [];
      const members = [...liveAgents, ...aisle];
      const tickets = snap.tickets || [];
      const attention = scopeReady ? attentionGroups(tickets, members) : [];
      const events = (snap.events || []).slice().reverse();
      return h(
        'div',
        { className: 'npl-root', ref: panelRoot },
        h('style', null, CSS),
        h(
          'header',
          { className: 'npl-head' },
          h(
            'div',
            { className: 'npl-title' },
            h('span', { className: 'npl-brand' }, h(OfficeIcon, { size: 22 })),
            PRODUCT,
          ),
          h(
            'div',
            { className: 'npl-meta' },
            liveAgents.length + aisle.length
              ? `${liveAgents.length + aisle.length} 个在岗 · ${(snap.tickets || []).length} 张工单`
              : snap.live?.available === false
                ? '未接入智能体服务'
                : `等待智能体上工 · ${(snap.tickets || []).length} 张工单`,
          ),
          h('div', { className: 'npl-spacer' }),
          h('div', { className: 'npl-meta' }, props?.preview ? '本地预览 · 示例快照' : '每 2 秒刷新'),
        ),
        snap.live?.available === false ? h('div', { className: 'npl-note' }, '此 profile 未接入智能体服务') : null,
        h(ScopeBar, { key:'workspaces', live:snap.live, projects:snap.projects, scope, onOpen:openSession, loading:snap.finance?.archive === 'loading', onScope: next => { setTalkTarget(''); setScope(next); } }),
        error ? h('div', { className: 'npl-note npl-note-error' }, error) : null,
        snap.storage?.warning ? h('div', { className: 'npl-note npl-note-error', role: 'status' }, snap.storage.warning) : null,
        snap.projects ? h(ProjectDirectory, { key:snap.live?.scope || 'ALL', projects:snap.projects, scope:snap.live?.scope,
          loading:snap.finance?.archive === 'loading', team:snap.team, onOpen:openSession, onJump:jumpTo }) : null,
        h(AttentionQueue, { groups:attention, onJump:jumpTo }),
        h(
          'div',
          { className: 'npl-body' },
          h(
            'section',
            { className: 'npl-main' },
            stations.length && snap.officeLayout && snap.team
              ? h(Floor, { stations, liveAgents, aisle, attention, workspace: snap.live?.scope, projectTitle:snap.live?.workspaces?.find(w => w.path === snap.live.scope)?.title, roleSeats: snap.live?.seats, tickets, events, preview: props?.preview, previewVisits: props?.previewVisits, layout: snap.officeLayout, team: snap.team, finance: snap.finance, skills, onTalk: props?.preview ? null : chooseRecipient, onAssign: props?.preview ? null : chooseRole })
              : h('div', { className: 'npl-empty' }, (snap.employees || []).map(emp =>
                  h('div', { key: emp.id }, [emp.station, emp.name, emp.roleLabel, emp.duty].filter(Boolean).join(' · ')))),
            skillsEnabled ? h(SkillCatalog, { skills, workspace: skillScope, preview: props?.preview }) : null,
            (snap.live?.seats || []).length
              ? h('details', { className: 'npl-directory' },
                  h('summary', null, `岗位记忆 · ${snap.live.seats.length} 个岗位`),
                  snap.live.seats.map((seat) => h('div', { key: seat.role },
                    h('b', null, seat.label + (seat.name ? ' · ' + seat.name : '')),
                    (seat.memory || []).length
                      ? seat.memory.map((m, i) => h('small', { key: i },
                          `${i + 1}. ${m.title}（${m.result}）${m.summary ? ' → ' + m.summary : ''}`))
                      : h('small', null, '还没有记录'))))
              : null,
            h('details', { className: 'npl-directory' }, h('summary', null, '岗位分工与交付物'),
              Object.values(snap.team || {}).map(job => h('div', { key: job.station },
                h('b', null, [job.station, job.name, job.label].filter(Boolean).join(' · ')), h('span', null, job.duty), h('small', null, '交付 · ' + job.output)))),
            props?.preview ? h('div', { className: 'npl-note' }, '本地预览可以查看角色和切换工作区。派活请打开 DeepSeek Harness 侧边栏的「事务所」。') : h(
              'div',
              { className: 'npl-dispatch' },
              h(
                'select',
                {
                  className: 'npl-input npl-select',
                  value: draftRole,
                  title: '给这次派活分配岗位（不选就按关键词推断）',
                  onChange: (e) => setDraftRole(e.target.value),
                },
                h('option', { value: '' }, '岗位：自动'),
                Object.entries(snap.team || {}).map(([id, job]) => h('option', { key: id, value: id }, job.label)),
              ),
              h('input', {
                className: 'npl-input', ref: draftInput,
                value: draft,
                placeholder: '派一件真活出去：写清验收标准（子 agent 看不到这里）',
                onChange: (e) => setDraft(e.target.value),
                onKeyDown: (e) => {
                  if (e.key === 'Enter') dispatchTask();
                },
              }),
              h(
                'button',
                {
                  type: 'button',
                  className: 'npl-btn npl-btn-primary',
                  disabled: sending || !draft.trim(),
                  onClick: dispatchTask,
                },
                sending ? '派出中…' : '派活',
              ),
            ),
            props?.preview ? null : h(
              'div',
              { className: 'npl-dispatch' },
              h(
                'select',
                {
                  className: 'npl-input npl-select',
                  value: talkTarget || members[0]?.id || '',
                  title: '跟哪个在岗 agent 说话',
                  onChange: (e) => setTalkTarget(e.target.value),
                },
                talkTarget && !members.some(a => a.id === talkTarget) ? h('option', { value: talkTarget, disabled: true }, '该会话已离开') : null,
                members.map((a) =>
                  h('option', { key: a.id, value: a.id }, sessionLabel(a)),
                ),
              ),
              h('input', {
                className: 'npl-input',
                ref: talkInput, value: talkDraft,
                placeholder: '给这个工位说一句话（它会读，并在下一轮响应）',
                onChange: (e) => setTalkDraft(e.target.value),
                onKeyDown: (e) => {
                  if (e.key === 'Enter') talk('say');
                },
              }),
              h('button', { type: 'button', className: 'npl-btn', onClick: () => talk('say'), disabled: talking || !talkDraft.trim() }, '递话'),
              h('button', { type: 'button', className: 'npl-btn', title: '叫停它正在跑的活', onClick: () => talk('interrupt'), disabled: talking }, '叫停'),
            ),
            notice ? h('div', { className: 'npl-note', role: 'status' }, notice) : null,
            h(TicketTray, { tickets, agents: members,
              onHandover: props?.preview || !scopeReady ? null : handover,
              onReview: props?.preview || !scopeReady ? null : review,
              onOpenSession: openSession, onOpenFile: openFile, onCopy: props?.preview ? null : copyText }),
          ),
          h(
            'aside',
            { className: 'npl-side' },
            snap.finance ? h(FinancePanel, { agents: members, team: snap.team, report: snap.finance, scope: snap.live?.scope, preview: props?.preview }) : null,
            h('h4', { className: 'npl-side-h' }, '办公室事件'),
            events.length
              ? events.map((e) => h(EventItem, { key: e.id, event: e }))
              : h('div', { className: 'npl-empty' }, '还没有事件。真实的 agent 一动，这里就有记录。'),
          ),
        ),
      );
    }

    return {
      // 预览页复用同一份相机交互（见 bin/preview.js）。
      mountCamera,
      mountSkillLibrary,
      mountInspectors,
      focusOfficeItem,
      planBreaks,
      figureRoute,
      walkFigure,
      inject: ['slots'],
      apply(ctx) {
        // Both the service lookup and properties on the host's RPC proxy can throw.
        const optionalMethod = (service, path) => {
          try {
            let owner = ctx.get?.(service);
            for (const part of path.slice(0, -1)) owner = owner?.[part];
            const method = owner?.[path.at(-1)];
            return typeof method === 'function' ? (...args) => Reflect.apply(method, owner, args) : null;
          } catch {
            return null;
          }
        };

        /** 渲染兜底：出错时把错误显示在面板里，而不是整块空白（也便于用户回报）。 */
        // 没有 React.Component（测试用的极简 React 替身）时不做边界，直接渲染子节点，
        // 否则多包一层元素会改变组件树的形状。
        const Boundary = React.Component
          ? class PanelBoundary extends React.Component {
              constructor(props) { super(props); this.state = { error: null }; }
              static getDerivedStateFromError(error) { return { error }; }
              componentDidCatch(error) {
                try { globalThis.console?.error?.('[dsh-napoli] 面板渲染出错', error); } catch {}
              }
              render() {
                if (this.state.error) {
                  return h('div', { role: 'alert', style: { padding: '16px 20px' } },
                    h('p', null, '事务所加载失败。' + String(this.state.error?.message ?? this.state.error)),
                    h('button', { type: 'button', onClick: () => this.setState({ error: null }) }, '重试'));
                }
                return this.props.children;
              }
            }
          : null;

        function HostedOfficePanel(props) {
          // Use the host's own public UI services where present; bare preview and older hosts still work.
          const onOpenSession = optionalMethod('uiWorkspace', ['openSession']);
          const openResourceIn = optionalMethod('sidebarRight', ['openResourceIn']);
          const openResource = optionalMethod('sidebarRight', ['openResource']);
          const prompt = optionalMethod('remote', ['session', 'prompt']);
          const onPromptSession = prompt ? async (sessionId, text) => {
            const result = await prompt({
              requestId: globalThis.crypto.randomUUID(), sessionId, mode: 'queue',
              content: [{ type: 'text', text }],
              clientTimeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
            });
            if (result?.ok !== true || result.value?.accepted !== true) {
              throw new Error(result?.error?.message || 'DSH 未确认接收消息，请在原会话核对。');
            }
          } : null;
          const onOpenFile = openResourceIn || (onOpenSession && openResource) ? async (id, path) => {
            const address = 'dsh-resource://file/session/' + encodeURIComponent(id) + '/' + path.split('/').map(encodeURIComponent).join('/');
            if (onOpenSession) await onOpenSession(id);
            return openResourceIn ? openResourceIn(id, address) : openResource(address);
          } : null;
          return h(OfficePanel, { ...props, onOpenSession, onOpenFile, onPromptSession });
        }
        function OfficeSlot(props) {
          return Boundary ? h(Boundary, null, h(HostedOfficePanel, props)) : HostedOfficePanel(props);
        }
        ctx.slots.inject('sidebar.panellist', () =>
          ctx.slots.register(
            {
              name: 'sidebar.panellist',
              id: 'dsh-napoli',
              order: 45,
              label: () => '事务所',
            },
            OfficeIcon,
          ),
        );
        ctx.slots.inject('main', () =>
          ctx.slots.register({ name: 'main', key: 'dsh-napoli' }, OfficeSlot),
        );
      },
    };
  },
});
