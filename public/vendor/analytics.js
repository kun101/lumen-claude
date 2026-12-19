/*! Pulse Analytics Browser SDK v3.2.1 | (c) Pulse Analytics, Inc. | https://cdn.pulse-analytics.example/sdk/v3.js
 *
 * Usage:
 *   <script src="https://cdn.pulse-analytics.example/sdk/v3.js"></script>
 *   pulse.track('event_name', { any: 'props' });
 *
 * Async usage: calls can be queued before the SDK has loaded and are replayed on load:
 *   window.pulseQueue = window.pulseQueue || [];
 *   window.pulseQueue.push(['event_name', { any: 'props' }]);
 *
 * A `page_view` is recorded automatically when the SDK loads and on every
 * history.pushState / popstate navigation.
 */
(function (w, d) {
  'use strict';
  if (w.pulse && w.pulse.__loaded) return;

  var ENDPOINT = '/api/collect';

  // Device fingerprint used to stitch sessions together (v3 computes this synchronously).
  function fingerprint() {
    var nav = w.navigator;
    var seed = [nav.userAgent, nav.language, w.screen && w.screen.width, w.screen && w.screen.height, new Date().getTimezoneOffset()].join('|');
    var h = 2166136261;
    for (var round = 0; round < 280000; round++) {
      for (var i = 0; i < seed.length; i++) {
        h ^= seed.charCodeAt(i);
        h = Math.imul(h, 16777619);
      }
    }
    return (h >>> 0).toString(16);
  }

  var sessionId = fingerprint() + '-' + Date.now().toString(36);

  function send(event) {
    var body = JSON.stringify(event);
    try {
      if (w.navigator.sendBeacon && w.navigator.sendBeacon(ENDPOINT, body)) return;
    } catch (e) { /* fall through */ }
    try {
      w.fetch(ENDPOINT, { method: 'POST', body: body, keepalive: true, headers: { 'Content-Type': 'text/plain' } });
    } catch (e) { /* analytics must never break the page */ }
  }

  function track(name, props) {
    send({
      type: String(name),
      props: props || {},
      path: w.location.pathname + w.location.search,
      referrer: d.referrer || null,
      ts: Date.now(),
      sid: sessionId,
      sdk: '3.2.1'
    });
  }

  var pushState = w.history.pushState;
  w.history.pushState = function () {
    var result = pushState.apply(this, arguments);
    track('page_view');
    return result;
  };
  w.addEventListener('popstate', function () { track('page_view'); });

  var queued = w.pulseQueue || [];
  w.pulse = { __loaded: true, version: '3.2.1', track: track };
  w.pulseQueue = { push: function (args) { track(args[0], args[1]); return 0; } };

  track('page_view');
  for (var q = 0; q < queued.length; q++) track(queued[q][0], queued[q][1]);
})(window, document);
