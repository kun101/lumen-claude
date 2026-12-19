// Vite plugin (build only): lets the browser paint the server-rendered page before the app's
// JavaScript runs.
//
// The page arrives fully rendered (server/render.js), but a <script type="module"> runs as soon as
// the HTML has been parsed, which is often before the browser has produced its first frame (always
// when the script is cached or arrives with the HTML). Hydrating the page is a long task (~0.1-0.3 s
// on a mid-range phone), so the visitor kept looking at a blank screen until it was done.
//
// Instead, the bundle is fetched right away with <link rel="modulepreload"> (same priority, same
// time as before), and a small inline script adds the <script type="module"> once the document has
// been parsed and the next frame has been painted. The app then hydrates exactly as before, one
// frame later at most. In a background tab (no frames) it is added straight away.
export default function paintFirst() {
  return {
    name: 'lumen-paint-first',
    apply: (_config, { command, isSsrBuild }) => command === 'build' && !isSsrBuild,
    enforce: 'post',
    transformIndexHtml: {
      order: 'post',
      handler(html) {
        const tags = [...html.matchAll(/<script type="module" crossorigin src="(\/assets\/[^"]+\.js)"><\/script>/g)];
        if (tags.length !== 1) throw new Error(`lumen-paint-first: expected one module script in index.html, found ${tags.length}`);
        const [tag, src] = tags[0];
        const loader =
          `<link rel="modulepreload" crossorigin href="${src}">\n    <script>` +
          `(function(d){function run(){var s=d.createElement('script');s.type='module';s.crossOrigin='';s.src='${src}';d.head.appendChild(s)}` +
          `function start(){if(d.visibilityState==='hidden')run();else requestAnimationFrame(function(){setTimeout(run,0)})}` +
          `if(d.readyState==='loading')d.addEventListener('DOMContentLoaded',start);else start()})(document)</script>`;
        return html.replace(tag, loader);
      },
    },
  };
}
