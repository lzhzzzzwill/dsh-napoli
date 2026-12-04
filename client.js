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
 */
window.__ModuleLoader__.load({
  id: 'dsh-napoli',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useState, useEffect, useRef } = React;

    const STATE_URL = '/api/dsh-napoli/state';
    const ACT_URL = '/api/dsh-napoli/act';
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
      .npl-scope{display:flex;align-items:center;gap:6px;flex-wrap:wrap;padding:0 20px 9px;flex:none}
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
      .npl-scope{padding-top:9px}
      .npl-main{padding-top:12px}
      .npl-cell,.npl-figure{position:absolute;width:0;height:0}
      .npl-figure .npl-sprite,.npl-nameplate,.npl-action,.npl-speech{position:absolute;display:block}
      .npl-figure{z-index:2}
      .npl-figure:focus-within,.npl-figure[open]{z-index:5}
      .npl-figure summary{list-style:none;cursor:pointer;outline:0}
      .npl-figure summary::-webkit-details-marker{display:none}
      /* 地板转，人不倒：精灵以脚底为轴反向抵消，和铭牌一样。
         * 这就是“平面旋转”：转的是桌面上的那张图，站着的人永远朝上。 */
      .npl-figure .npl-sprite{left:.1cqw;top:2cqw;width:6.6667cqw;aspect-ratio:1;background-image:url('/api/dsh-napoli/art/characters.png');image-rendering:pixelated;animation:npl-frames var(--frame-dur,.92s) steps(4,jump-none) infinite;transform-origin:50% 100%}
      @keyframes npl-frames{from{background-position-x:0%}to{background-position-x:100%}}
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
      .npl-portrait{display:block;flex:none;width:56px;height:56px;background:#d8e6da url('/api/dsh-napoli/art/characters.png') no-repeat;image-rendering:pixelated;border-radius:4px}
      .npl-standing .npl-speech{display:none}
      .npl-standing .npl-inspector{bottom:100%;left:0;transform:none;min-width:120px}
      .npl-side{width:clamp(180px,19%,275px);box-sizing:border-box}
      .npl-ev span{overflow-wrap:anywhere}
      @container (max-width:1050px){.npl-cam-hint{display:none}}
      @container (max-width:880px){.npl-body{overflow:auto;display:block}.npl-main,.npl-side{overflow:visible}.npl-side{display:block;width:auto;margin:0 20px;border-left:none;border-top:1px solid var(--dsw-alias-border-l1);padding:14px 0}.npl-prog{width:auto}.npl-ticket{flex-wrap:wrap}.npl-cam-hint{display:none}}
      @media(prefers-reduced-motion:reduce){.npl-figure{transition:none}.npl-figure .npl-sprite{animation:none}.npl-map-viewport{transition:none}}
      .npl-map{background:#c1e4df;border:2px solid #63868a;border-radius:7px;overflow:hidden}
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
      .npl-map-viewport{position:relative;overflow:hidden;max-width:100%;background:#c1e4df;touch-action:none;cursor:grab;user-select:none;-webkit-user-select:none;transition:--npl-scale .18s ease-out,--npl-pan-x .18s ease-out,--npl-pan-y .18s ease-out}
      .npl-map-viewport:focus-visible{outline:3px solid #2864b4;outline-offset:-3px}
      .npl-map-viewport.npl-dragging{cursor:grabbing;transition:none}
      .npl-floor{position:absolute;left:50%;top:50%;width:100%;height:100%;container-type:inline-size;isolation:isolate;image-rendering:pixelated;background:#c1e4df url('/api/dsh-napoli/art/napoli-office.png') center/100% 100% no-repeat;color:#e8dfc9;transform-origin:50% 50%;transform:translate(-50%,-50%) translate(var(--npl-pan-x,0px),var(--npl-pan-y,0px)) scale(var(--npl-scale,1));will-change:transform;backface-visibility:hidden}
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
      .npl-floor .npl-figure summary{position:absolute;bottom:0;left:-2.05cqw;width:4.1cqw;height:5.7cqw}
      .npl-floor .npl-figure .npl-sprite{left:50%;top:100%;width:6.6667cqw;transform:translate(-50%,-95%);filter:drop-shadow(1px 1px 0 #65513a66)}
      .npl-floor .npl-figure[data-facing=left] .npl-sprite{transform:translate(-50%,-95%) scaleX(-1)}
      .npl-floor .npl-figure summary::before{content:"";position:absolute;left:.5cqw;bottom:-.26cqw;width:3.1cqw;height:.86cqw;border-radius:50%;background:#15182070}
      .npl-floor .npl-figure .npl-nameplate,.npl-floor .npl-figure .npl-action{visibility:hidden}
      .npl-floor .npl-figure:is(:hover,:focus-within,[open]) .npl-nameplate{visibility:visible;left:50%;top:calc(100% + .3cqw);color:#fff0c9}
      .npl-floor .npl-figure .npl-speech{left:calc(50% + 2.3cqw);top:calc(100% - 7cqw);font-size:clamp(9px,1.15cqw,13px);color:#453925}
      .npl-floor .npl-figure .npl-inspector{bottom:8cqw}
      .npl-floor .npl-figure[data-upper="true"] .npl-inspector{top:3.6cqw;bottom:auto}
      .npl-floor .npl-figure .npl-nameplate,.npl-floor .npl-figure .npl-action{transform:translateX(-50%)}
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
      .npl-directory{margin-top:10px;border:1px solid #cfcbb4;border-radius:5px;background:#fffaec}
      .npl-directory summary{padding:7px 12px;cursor:pointer;color:#3a6267;font-weight:600}
      .npl-directory>div{display:grid;grid-template-columns:minmax(105px,.55fr) 1.8fr;gap:2px 12px;margin:0 12px;padding:7px 0;border-top:1px solid #e2dcca;font-size:12px}
      .npl-directory small{grid-column:2;color:#63736c}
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

    function spritePose(agent) {
      if (agent.status === 'blocked') return 'asking';
      const deskPose = CAST.includes(agent.deskRole ?? agent.role) ? 'desk' : 'thinking';
      if (agent.tool && agent.deviceActive === false) return agent.status === 'running' ? deskPose : 'idle';
      return ACTION_POSE[agent.action] || (agent.status === 'running' ? deskPose : agent.action ? 'thinking' : 'idle');
    }

    function activity(agent) {
      if (agent.status === 'blocked') return '卡住';
      if (agent.status === 'running' && (!agent.action || (agent.tool && agent.deviceActive === false))) return '在岗工作';
      return agent.action || agent.activity || (agent.status === 'running' ? '在干' : '空闲');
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
    function Sprite({ agent, pose, portrait = false }) {
      // Appearance follows the session through seat reassignments and workspace changes.
      let hash = 0;
      for (const char of agent.id) hash = (Math.imul(hash, 31) + char.charCodeAt(0)) >>> 0;
      const role = CAST.indexOf(agent.deskRole ?? agent.role);
      const style = role >= 0 ? role : hash % CAST.length;
      const look = style * 2 + (Math.floor(hash / CAST.length) % 2);
      const rows = CAST.length * 2 * POSES.length;
      const row = look * POSES.length + POSES.indexOf(pose);
      return h('span', {
        className: portrait ? 'npl-portrait' : 'npl-sprite', 'data-pose': pose, 'data-look': look, 'aria-hidden': true,
        style: { backgroundSize: '400% ' + rows * 100 + '%', backgroundPositionY: (100 * row / (rows - 1)) + '%',
          '--frame-dur': pose === 'coffee' ? '3s' : pose === 'idle' ? '2.2s' : pose === 'walk' ? '.32s' : '.72s' },
      });
    }

    function SessionWork({ agent, tickets = [], label }) {
      return h('div', { className: 'npl-session-work' },
        h('span', { title: agent.id }, '当前会话 · ' + (agent.realName || agent.name || agent.id)),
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

    function AgentFigure({ agent, spot, tickets, memory, inAisle, upperRow, resting }) {
      const pose = resting ? 'coffee' : spritePose(agent);
      const label = resting ? '茶水间待命' : activity(agent);
      const bubble = agent.bubble && Date.now() - agent.bubble.at < 120000 ? agent.bubble.text : '';
      return h('details', { className: 'npl-figure' + (inAisle ? ' npl-standing' : ''), style: spot && { ...spot, '--anchor-x': parseFloat(spot.left) + 'cqw' },
        'data-facing': 'right',
        'data-busy': agent.status === 'running' ? 'true' : undefined,
        'data-location': resting ? 'pantry' : inAisle ? 'aisle' : 'desk',
        'data-upper': upperRow ? 'true' : undefined },
        h('summary', { title: agent.name + ' · ' + label, 'aria-label': agent.name + '，' + label + '，查看详情' },
          h(Sprite, { agent, pose }),
          bubble ? h('span', { className: 'npl-speech' }, bubble) : null,
          h('span', { className: 'npl-nameplate' },
            h('b', null, resting ? '茶水间' : agent.station || '过道'), h('span', null, agent.name)),
          h('span', { className: 'npl-action' }, label)),
        h('div', { className: 'npl-inspector' },
          h('div', { className: 'npl-identity' }, h(Sprite, { agent, pose: 'idle', portrait: true }), h('strong', null, agent.name)),
          h('span', null, [resting ? '茶水间' : agent.station || '过道', agent.roleLabel, agent.parent ? '子智能体' : '主智能体', agent.preset].filter(Boolean).join(' · ')),
          h(SessionWork, { agent, tickets, label }),
          agent.parent ? h('span', null, '上级 · ' + agent.parent) : null,
          memory ? h(RoleHistory, { memory }) : null,
          agent.cwd ? h('small', null, agent.cwd) : null,
          agent.context
            ? h('span', { className: 'npl-context', title: `${agent.context.pressureTokens} / ${agent.context.contextWindow} tokens` },
                h('i', null, h('b', { style: { width: Math.round(agent.context.ratio * 100) + '%' } })),
                `上下文 ${Math.round(agent.context.ratio * 100)}%`)
            : null));
    }

    // The PNG generator and the actor layer share one tile coordinate system.
    function project(layout, [x, y, z = 0]) {
      return [(layout.origin[0] + 2 * (x - y)) * 100 / layout.size[0],
        (layout.origin[1] + x + y - z) * 100 / layout.size[1]];
    }
    const position = ([x, y]) => ({ left: x + '%', top: y + '%' });
    const cny = new Intl.NumberFormat('zh-CN', { style: 'currency', currency: 'CNY', minimumFractionDigits: 2, maximumFractionDigits: 6 });
    function expenseAmount(report) {
      if (!report?.available) return '用量服务未接入';
      if (report.low === null) return report.archive === 'loading' ? '正在汇总' : '暂无可计价用量';
      return report.low === report.high ? cny.format(report.low) : cny.format(report.low) + ' – ' + cny.format(report.high);
    }

    function FinancePanel({ report, scope, preview }) {
      return h('section', { id: 'npl-finance', className: 'npl-finance', tabIndex: -1, 'aria-label': '财务账本' },
        h('h4', null, '财务账本'), h('small', null, (preview ? '示例 · ' : '') + (scope ? baseName(scope) : '全部工作区') + ' · 模型费估算'),
        h('strong', null, expenseAmount(report)),
        h('span', null, report.sessions + ' 个会话 · 已计价 ' + report.priced + ' 次 · 未计价 ' + report.skipped + ' 次'),
        report.unpricedRoutes?.length ? h('details', null, h('summary', null, '未计价调用明细'),
          report.unpricedRoutes.map(r => h('div', { key: r.model }, r.model + ' · ' + r.count + ' 次'))) : null,
        report.unread ? h('span', null, report.unread + ' 个会话未读取') : null,
        report.archive !== 'ready' ? h('span', null, { loading: '历史会话汇总中', absent: '仅覆盖已加载会话', failed: '历史会话列表读取失败' }[report.archive]) : null,
        h('small', null, '按 2026-11-30 人民币定价及调用时段估算；时段未知时显示区间。' + (report.customRates ? '自定义路由采用配置费率。' : '') + '单独收费的工具另计。'),
        h('div', null, h('a', { href: 'https://platform.deepseek.com/usage', target: '_blank', rel: 'noopener noreferrer' }, '查看账户实扣账单'),
          ' · ', h('a', { href: 'https://api-docs.deepseek.com/zh-cn/quick_start/pricing/', target: '_blank', rel: 'noopener noreferrer' }, '计价依据')));
    }

    function Workstation({ station, art, agent, layout, job, onAssign, finance, members, workByOwner, restingIds, memory }) {
      const pin = project(layout, art.pin);
      const waiting = agent && ((agent.tool === 'ask_user' && agent.deviceActive !== false) || agent.status === 'blocked');
      return h('details', { className: 'npl-cell npl-pin', 'data-upper': pin[1] < 50 ? 'true' : undefined, style: { ...position(pin), '--anchor-x': pin[0] + 'cqw' } },
        h('summary', { title: job.label + ' · 查看工位' },
          h('i', { className: 'npl-pin-light', 'data-state': waiting ? 'waiting' : agent ? 'present' : 'empty' }),
          h('b', null, station.id), job.short + '岗'),
        h('div', { className: 'npl-inspector' }, h('strong', null, [job.name, job.label].filter(Boolean).join(' · ')),
          h('span', null, job.duty), h('span', null, '交付 · ' + job.output),
          h('small', null, [layout.zones?.[art.zone]?.name, art.props].filter(Boolean).join(' · ')),
          agent && !members.includes(agent) ? h(SessionWork, { agent, tickets: workByOwner.get(agent.id), label: '借用工位 · ' + activity(agent) }) : null,
          members.length ? members.map(member => h(SessionWork, { key: member.id, agent: member, tickets: workByOwner.get(member.id),
            label: restingIds.has(member.id) ? '茶水间待命' : activity(member) }))
            : h('small', null, '当前无岗位会话' + (agent ? '' : ' · 空工位')),
          h(RoleHistory, { memory }),
          job.id === 'finance' && finance ? h('strong', null, '模型费估算 · ' + expenseAmount(finance)) : null,
          job.id === 'finance' ? h('a', { href: '#npl-finance' }, '查看财务账本') : null,
          onAssign ? h('button', { type: 'button', className: 'npl-btn npl-btn-mini', onClick: () => onAssign(job.id) }, '按此岗位派活') : null));
    }

    function Floor({ stations, liveAgents, aisle, roleSeats = [], tickets, events, preview, layout, team, onAssign, onTalk, finance }) {
      const deskJobs = new Map(Object.entries(team).map(([id, job]) => [job.station, { ...job, id }]));
      const members = [...liveAgents, ...aisle];
      const pantry = layout.zones?.pantry;
      const resting = pantry?.places ? members.filter(a => a.status === 'idle' && !a.deviceActive && !a.action).sort((a,b) => a.id.localeCompare(b.id)) : [];
      const visibleResting = resting.slice(0, pantry?.places?.length ?? 0);
      const restingIds = new Set(resting.map(a => a.id));
      const atDesks = liveAgents.filter(a => !restingIds.has(a.id));
      const inAisle = aisle.filter(a => !restingIds.has(a.id));
      const occupants = new Map(atDesks.map(a => [a.station, a]));
      const seats = new Map(atDesks.map(a => [a.id, layout.stations[a.station]]));
      visibleResting.forEach((a,i) => seats.set(a.id, { foot: pantry.places[i] }));
      const workByOwner = new Map();
      for (const ticket of tickets) {
        if (!ticket.owner || ticket.status !== 'working') continue;
        if (!workByOwner.has(ticket.owner)) workByOwner.set(ticket.owner, []);
        workByOwner.get(ticket.owner).push(ticket);
      }
      const history = new Map();
      for (const seat of roleSeats) {
        const role = seat.deskRole ?? seat.role;
        const records = [...(history.get(role) ?? []), ...(seat.memory ?? [])];
        history.set(role, records.sort((a, b) => (b.at ?? 0) - (a.at ?? 0)).slice(0, 3));
      }
      const roleOfMember = a => a.deskRole ?? a.role ?? (a.station === 'S0' ? 'lead' : null);
      const figureProfile = agent => {
        const role = roleOfMember(agent);
        return { tickets: workByOwner.get(agent.id), memory: team[role] ? history.get(role) ?? [] : undefined };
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
          h('strong', null, '办公室平面图'),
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
          style: {
            aspectRatio: layout.size.join(' / '),
            '--npl-scale': '1',
            '--npl-pan-x': '0px',
            '--npl-pan-y': '0px',
          },
        },
          h('div', { className: 'npl-floor' },
            pantry?.places ? h('details', { className: 'npl-pin npl-pantry', style: position(project(layout, pantry.marker)) },
              h('summary', null, '茶水间 · ' + resting.length + ' 人待命'),
              h('div', { className: 'npl-inspector' }, resting.length ? resting.map(a =>
                h('div', { key: a.id }, h('span', null, [a.roleLabel, a.name, a.realName].filter((value, index, parts) => value && parts.indexOf(value) === index).join(' · ')),
                  onTalk ? h('button', { className: 'npl-btn npl-btn-mini', type: 'button', onClick: () => onTalk(a.id) }, '递话') : null))
                : '当前无人待命')) : null,
            Object.entries(layout.zones || {}).filter(([id]) => id !== 'pantry' || !pantry?.places).map(([id, zone]) => h('span', {
              key: id, className: 'npl-zone', style: { ...position(project(layout, zone.marker)), '--zone-color': zone.color },
            }, zone.name)),
            stations.filter(s => layout.stations[s.id] && deskJobs.has(s.id)).map(station => {
              const job = deskJobs.get(station.id);
              return h(Workstation, { key: station.id, station, layout, finance, job, onAssign, art: layout.stations[station.id],
                agent: occupants.get(station.id), members: members.filter(a => roleOfMember(a) === job.id),
                workByOwner, restingIds, memory: history.get(job.id) });
            }),
            atDesks.map(agent => {
              const art = layout.stations[agent.station];
              if (!art?.lamp || !agent.deviceActive || agent.tool === 'ask_user' || agent.status === 'blocked') return null;
              return h('span', { key: agent.id, className: 'npl-equipment', style: { ...position(project(layout, art.lamp)), '--lamp-color': art.glow }, title: '工位活动 · ' + (agent.tool || agent.name) });
            }),
            atDesks.map(agent => {
              const art = layout.stations[agent.station];
              return art ? h(AgentFigure, { key: agent.id, agent, spot: position(project(layout, art.foot)),
                upperRow: project(layout, art.foot)[1] < 50, ...figureProfile(agent) }) : null;
            }),
            visibleResting.map((agent, i) =>
              h(AgentFigure, { key: agent.id, agent, resting: true, spot: position(project(layout, pantry.places[i])), ...figureProfile(agent) })),
            exchange && (preview || showExchange) ? h('span', { key: exchange.id, className: 'npl-envelope' + (showExchange ? ' npl-transit' : ''),
              style: { '--from-x': start[0]+'%', '--from-y': start[1]+'%', '--to-x': end[0]+'%', '--to-y': end[1]+'%' },
              'aria-hidden': true }) : null)),
        inAisle.length ? h('div', { className: 'npl-aisle' }, h('b', null, '过道 · ' + inAisle.length),
          inAisle.map(agent => h(AgentFigure, { key: agent.id, agent, inAisle: true, ...figureProfile(agent) }))) : null);
    }

    const baseName = (path) => String(path || '').split('/').filter(Boolean).pop() || path || '未命名';

    /** 工作区切换：默认跟随宿主焦点，也能手动锁一个或看全部。 */
    function ScopeBar(props) {
      const live = props.live || {};
      const workspaces = Array.isArray(live.workspaces) ? live.workspaces : [];
      if (!workspaces.length) return null;
      const scope = props.scope;
      const chip = (key, label, count, value, title) =>
        h(
          'button',
          {
            key,
            type: 'submit',
            name: value === 'ALL' ? 'all' : value ? 'workspace' : undefined,
            value: value === 'ALL' ? '1' : value || '',
            className: 'npl-btn npl-btn-mini' + (value === scope ? ' npl-btn-on' : ''),
            title,
            onClick: (event) => { event.preventDefault(); props.onScope(value); },
          },
          count === undefined ? label : `${label} ${count}`,
        );
      return h(
        'form',
        { className: 'npl-scope', method: 'get' },
        h('span', { className: 'npl-live-h' }, '范围'),
        chip('follow', '跟随当前', undefined, null, '跟着你正在对话的工作区'),
        workspaces.slice()
          .sort((a, b) => b.count - a.count)
          .map((w) => chip(w.path, baseName(w.path), w.count, w.path, w.path)),
        chip('all', '全部', undefined, 'ALL', '所有工作区（会很挤）'),
      );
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
    };

    const elapsedOf = (ticket) => {
      if (!ticket.startedAt) return '';
      const ms = (ticket.endedAt ?? Date.now()) - ticket.startedAt;
      if (ms < 60000) return `${Math.max(1, Math.round(ms / 1000))}s`;
      if (ms < 3600000) return `${Math.round(ms / 60000)}m`;
      return `${(ms / 3600000).toFixed(1)}h`;
    };

    /** 一张真实的工单：来自子智能体任务，不是页面捏的。 */
    function TicketRow(props) {
      const t = props.ticket;
      const label = TICKET_LABEL[t.status] || t.status;
      const tone =
        t.status === 'done' ? 'state-success-primary' : t.status === 'aborted' ? 'state-error-primary' : t.status === 'idle' ? 'state-idle-primary' : 'brand-primary';
      return h(
        'div',
        { className: 'npl-ticket' },
        h('span', { className: 'npl-ticket-id' }, t.id),
        h('span', { className: 'npl-ticket-title', title: t.spec || t.title }, t.title),
        h(
          'span',
          { className: 'npl-chip' },
          h('i', { className: 'npl-live-dot', style: { background: 'var(--dsw-alias-' + tone + ')' } }),
          label,
        ),
        h('span', { className: 'npl-chip' }, t.roleLabel || '未分工'),
        t.lastAction ? h('span', { className: 'npl-chip' }, t.lastAction) : null,
        h('span', { className: 'npl-prog' }, h('b', null, elapsedOf(t))),
        props.agents && props.onHandover && t.status !== 'done'
          ? h('select', {
              className: 'npl-input npl-select npl-select-mini',
              value: '',
              title: '把这张工单移交给谁',
              onChange: (e) => props.onHandover(t.id, e.target.value),
            }, h('option', { value: '' }, '移交…'),
              props.agents.filter((a) => a.id !== t.owner).map((a) => h('option', { key: a.id, value: a.id }, a.name)))
          : null,
      );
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

    function OfficePanel(props) {
      // initialSnap 只是给测试用的入口；宿主不会传它，正常挂载时是 null。
      const [snap, setSnap] = useState(props && props.initialSnap ? props.initialSnap : null);
      const [error, setError] = useState('');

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
            body: JSON.stringify({ kind: 'dispatch', prompt, ...(draftRole ? { role: draftRole } : {}) }),
          });
          const data = await res.json();
          if (!res.ok || data.ok === false) throw new Error(data.error || `HTTP ${res.status}`);
          setDraft('');
          setNotice(data.ticketId ? `派出去了：${data.ticketId}` : '派出去了，工单正在登记');
        } catch (err) {
          setNotice('派不出去：' + (err.message || String(err)));
        } finally {
          setSending(false);
        }
      };

      /** 页面上的三个真动作：说话 / 叫停 / 移交。 */
      const post = async (body) => {
        const res = await fetch(ACT_URL, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(body),
        });
        const data = await res.json();
        if (!res.ok || data.ok === false) throw new Error(data.error || `HTTP ${res.status}`);
        if (data.state) setSnap(data.state);
        return data;
      };

      const talk = async (action) => {
        const target = talkTarget || (snap?.live?.agents ?? [])[0]?.id;
        if (!target) {
          setNotice('还没有在岗的 agent 可以说话');
          return;
        }
        try {
          if (action === 'say') {
            const text = talkDraft.trim();
            if (!text) return;
            await post({ kind: 'say', target, text });
            setTalkDraft('');
            setNotice('话已经递到他的桌上');
          } else {
            await post({ kind: 'interrupt', target });
            setNotice('已叫停');
          }
        } catch (err) {
          setNotice((action === 'say' ? '递不过去：' : '停不下来：') + (err.message || String(err)));
        }
      };

      const handover = async (ticketId, target) => {
        if (!target) return;
        try {
          await post({ kind: 'handover', ticketId, target });
          setNotice(`已把 ${ticketId} 移交给 ${target}`);
        } catch (err) {
          setNotice('移交失败：' + (err.message || String(err)));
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

      const stations = snap.stations || [];
      const liveAgents = snap.live?.agents || [];
      const aisle = snap.live?.aisle || [];
      const tickets = snap.tickets || [];
      const events = (snap.events || []).slice().reverse();
      return h(
        'div',
        { className: 'npl-root' },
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
        h(ScopeBar, { live: snap.live, scope, onScope: setScope }),
        error ? h('div', { className: 'npl-note npl-note-error' }, error) : null,
        h(
          'div',
          { className: 'npl-body' },
          h(
            'section',
            { className: 'npl-main' },
            stations.length && snap.officeLayout && snap.team
              ? h(Floor, { stations, liveAgents, aisle, roleSeats: snap.live?.seats, tickets, events, preview: props?.preview, layout: snap.officeLayout, team: snap.team, finance: snap.finance, onTalk: props?.preview ? null : chooseRecipient, onAssign: props?.preview ? null : chooseRole })
              : h('div', { className: 'npl-empty' }, (snap.employees || []).map(emp =>
                  h('div', { key: emp.id }, [emp.station, emp.name, emp.roleLabel, emp.duty].filter(Boolean).join(' · ')))),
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
                  value: talkTarget,
                  title: '跟哪个在岗 agent 说话',
                  onChange: (e) => setTalkTarget(e.target.value),
                },
                (snap.live?.agents ?? []).concat(snap.live?.aisle ?? []).map((a) =>
                  h('option', { key: a.id, value: a.id }, a.name + (a.station ? ` · ${a.station}` : '')),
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
              h('button', { type: 'button', className: 'npl-btn', onClick: () => talk('say'), disabled: !talkDraft.trim() }, '递话'),
              h('button', { type: 'button', className: 'npl-btn', title: '叫停它正在跑的活', onClick: () => talk('interrupt') }, '叫停'),
            ),
            notice ? h('div', { className: 'npl-note' }, notice) : null,
            h('h3', { className: 'npl-h3' }, `文件筐 · ${tickets.length} 张工单`),
            tickets.length
              ? tickets.map((t) => h(TicketRow, { key: t.id, ticket: t, agents: (snap.live?.agents ?? []).concat(snap.live?.aisle ?? []), onHandover: props?.preview ? null : handover }))
              : h('div', { className: 'npl-empty' }, '文件筐是空的：还没有真实的活。让 agent 派一个子任务，它就会出现在这里。'),
          ),
          h(
            'aside',
            { className: 'npl-side' },
            snap.finance ? h(FinancePanel, { report: snap.finance, scope: snap.live?.scope, preview: props?.preview }) : null,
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
      inject: ['slots'],
      apply(ctx) {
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
          ctx.slots.register({ name: 'main', key: 'dsh-napoli' }, OfficePanel),
        );
      },
    };
  },
});
