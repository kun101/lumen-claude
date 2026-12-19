// Runs the Pulse Analytics SDK (public/vendor/analytics.js, unmodified) in a Web Worker instead of on
// the page's main thread. The SDK computes a device fingerprint synchronously when it starts (about
// 0.2-0.4 s on a phone), which blocked the page's rendering and input handling; here it runs in the
// background.
//
// The SDK only needs a few things from `window` and `document`. The page (see the loader in
// index.html) sends their values: the same user agent, language, screen size and referrer, so the
// SDK computes the same session id, and the current location with every message, so each event has
// the same `path` as before. Navigations are forwarded too: the SDK's own history.pushState wrapper
// and popstate listener then record `page_view` exactly as on the main thread. Events are sent with
// fetch(keepalive) (workers have no sendBeacon), the SDK's documented fallback, to the same endpoint.
/* eslint-env worker */
var shim = null;
var popstateListeners = [];

function setLocation(location) {
  shim.location.pathname = location.pathname;
  shim.location.search = location.search;
}

self.onmessage = function (event) {
  var m = event.data;
  if (m.type === 'init') {
    shim = {
      navigator: { userAgent: m.env.userAgent, language: m.env.language },
      screen: m.env.screen,
      location: { pathname: m.env.location.pathname, search: m.env.location.search },
      history: { pushState: function () {} },
      addEventListener: function (type, listener) {
        if (type === 'popstate') popstateListeners.push(listener);
      },
      fetch: function (url, init) {
        return self.fetch(url, init);
      },
      pulseQueue: m.queue,
    };
    self.window = shim;
    self.document = { referrer: m.env.referrer };
    importScripts(m.src);
    return;
  }
  if (!shim || !shim.pulse) return;
  setLocation(m.location);
  if (m.type === 'track') shim.pulse.track(m.name, m.props);
  else if (m.type === 'pushState') shim.history.pushState();
  else if (m.type === 'popstate') for (var i = 0; i < popstateListeners.length; i++) popstateListeners[i]();
};
