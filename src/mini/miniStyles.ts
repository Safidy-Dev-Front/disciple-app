/** Feuille de style autonome de la fenêtre flottante (le CSS de l'app n'y est pas chargé). */
export const MINI_CSS = `
:root { color-scheme: light; }
* { box-sizing: border-box; }
html, body { margin: 0; height: 100%; background: #e8e8e8; color: #0a0a0a;
  font: 13px/1.35 'Space Grotesk Variable', 'Space Grotesk', -apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Inter', 'Segoe UI', Roboto, sans-serif;
  -webkit-font-smoothing: antialiased; overflow: hidden; }
#mini-root { height: 100%; }
.mini { height: 100%; display: flex; flex-direction: column; gap: 6px; padding: 12px 14px;
  border-top: 3px solid #cfcfcf; }
.mini-running { border-top-color: #e5484d; }
.mini-paused { border-top-color: #f5a623; }
.mini-head { display: flex; justify-content: space-between; gap: 8px; color: #8a8a8a; font-size: 11.5px; }
.mini-cat { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.mini-dot::before { content: ''; display: inline-block; width: 7px; height: 7px; margin-right: 6px;
  border-radius: 50%; background: #8a8a8a; vertical-align: 1px; }
.mini-running .mini-dot::before { background: #e5484d; }
.mini-paused .mini-dot::before { background: #f5a623; }
.mini-time { font: 500 44px/1.05 'Space Grotesk Variable', 'Space Grotesk', -apple-system, 'Helvetica Neue', sans-serif;
  font-variant-numeric: tabular-nums; letter-spacing: -0.04em; text-align: center; }
.mini-detail { text-align: center; color: #0a0a0a; font-size: 12px; min-height: 16px;
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.mini-day { display: flex; align-items: center; gap: 8px; color: #8a8a8a; font-size: 11px;
  font-variant-numeric: tabular-nums; }
.mini-bar { flex: 1; height: 5px; border-radius: 99px; background: #d4d4d4; overflow: hidden; }
.mini-bar > div { height: 100%; background: #0a0a0a; }
.mini-bar > div.ok { background: #1f8f4e; }
.mini-actions { display: flex; gap: 6px; margin-top: auto; }
button { flex: 1; font: inherit; font-weight: 500; color: #0a0a0a; background: #f7f7f7;
  border: 1px solid #fbfbfb; border-radius: 999px; padding: 7px 10px; cursor: pointer; }
button:hover { background: #ffffff; }
button.primary { background: #0a0a0a; border-color: #0a0a0a; color: #f5f5f5; }
button.ghost { flex: 0 0 auto; background: transparent; color: #8a8a8a; }
.mini-alert { height: 100%; display: flex; flex-direction: column; gap: 6px; justify-content: center; }
.mini-alert strong { font-size: 15px; color: #0a0a0a; }
.mini-alert-goal strong { color: #1f8f4e; }
.mini-alert span { color: #5a5a5a; }
.mini-alert button { flex: 0 0 auto; margin-top: 4px; background: #0a0a0a; border-color: #0a0a0a; color: #f5f5f5; }

/* Android : fenêtre flottante Picture-in-Picture (16:9, tailles en unités d'écran). */
body.in-pip > ion-app { visibility: hidden; }
.native-pip { position: fixed; inset: 0; z-index: 2147483647; background: #e8e8e8; }
.mini-compact { gap: 2vh; padding: 7vh 7vw 8vh; border-top-width: 2.4vh; justify-content: space-between; }
.mini-compact .mini-head { font-size: 10vh; }
.mini-compact .mini-time { font-size: 42vh; line-height: 1; text-align: left; letter-spacing: -0.05em; }
.mini-compact .mini-detail { font-size: 10vh; min-height: 0; text-align: left; }
.mini-compact .mini-day { font-size: 8.5vh; gap: 3vw; }
.mini-compact .mini-bar { height: 2.6vh; }
.mini-banner { font-weight: 600; color: #0a0a0a; }
.mini-banner-goal { color: #1f8f4e; }
.mini-banner-target, .mini-banner-block { color: #e5484d; }
`;
