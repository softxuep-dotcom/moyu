// Poki 的加载画面：三格无字漫画直接写在网页里，引擎还没下载完就能看到（没有单独的"开始"界面）。
// 打包（build-platform.mjs）和本地预览（vite.config.js）共用。
export const SPLASH_CSS = `
  #splash {
    position: fixed; inset: 0; z-index: 5; transition: opacity .25s;
    background: url(assets/loading.jpg) center / contain no-repeat #FCEEDF;
  }
  #splash.done { opacity: 0; pointer-events: none; }
  #splash b {
    position: absolute; left: 0; right: 0; top: calc(50% - min(75vw, 50vh) * .86); text-align: center; color: #473A35;
    font: 600 min(13vw, 8.6vh)/1 "Nunito", "Segoe UI", system-ui, -apple-system, Roboto, "Helvetica Neue", Arial, sans-serif;
    -webkit-text-stroke: .1em #fff; paint-order: stroke fill;
  }
  #splash i {
    position: absolute; left: 50%; top: calc(50% + min(75vw, 50vh) * .88); width: min(54vw, 34vh); height: min(4vw, 2.6vh); transform: translateX(-50%);
    box-sizing: border-box; border: 2px solid #473A35; border-radius: 99px; background: #FFF5E7; overflow: hidden;
  }
  #splash u { display: block; height: 100%; width: 30%; background: #497461; transition: width .2s; animation: splash 4s ease-out; }
  @keyframes splash { from { width: 4% } }
`;
export function pokiSplash(html) {
  return html.replace('</style>', SPLASH_CSS + '</style>')
    .replace('<div id="game"></div>', '<div id="game"></div>\n<div id="splash"><b>Slack Off</b><i><u id="bar"></u></i></div>');
}
