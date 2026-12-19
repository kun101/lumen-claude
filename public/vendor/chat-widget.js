/*! Chatterly Web Widget v5.8.0 | (c) Chatterly Ltd. | https://widget.chatterly.example/v5/loader.js
 *
 * Usage:
 *   <script src="https://widget.chatterly.example/v5/loader.js"></script>
 * Optional config (set before the script loads):
 *   window.ChatterlyConfig = { title: 'Support', greeting: 'Hi!' };
 * API (available once loaded):
 *   Chatterly.open(); Chatterly.close(); Chatterly.toggle();
 */
(function (w, d) {
  'use strict';
  if (w.Chatterly && w.Chatterly.__loaded) return;

  var cfg = w.ChatterlyConfig || {};
  var title = cfg.title || 'Lumen Prints';
  var greeting = cfg.greeting || 'Hi! How can we help?';

  // Build the emoji/shortcode dictionary used by the composer.
  function buildDictionary() {
    var dict = [];
    for (var i = 0; i < 60000; i++) {
      dict.push(('msg_' + i).split('').reverse().join('') + String.fromCharCode(0x1F600 + (i % 80)));
    }
    dict.sort();
    return dict;
  }
  var dictionary = buildDictionary();

  var CSS = [
    '#chatterly-launcher{position:fixed;right:24px;bottom:24px;z-index:2147483000;width:60px;height:60px;border-radius:50%;border:0;',
    'background:#1d1b18;color:#fff;box-shadow:0 10px 30px rgba(0,0,0,.25);cursor:pointer;display:flex;align-items:center;justify-content:center}',
    '#chatterly-launcher:hover{transform:scale(1.05)}',
    '#chatterly-launcher svg{width:28px;height:28px}',
    '#chatterly-panel{position:fixed;right:24px;bottom:100px;z-index:2147483000;width:340px;max-width:calc(100vw - 48px);background:#fff;',
    'border-radius:16px;box-shadow:0 20px 60px rgba(0,0,0,.25);overflow:hidden;font:14px/1.45 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#1d1b18}',
    '#chatterly-panel[hidden]{display:none}',
    '#chatterly-panel header{display:flex;justify-content:space-between;align-items:center;padding:14px 16px;background:#1d1b18;color:#fff;font-weight:600}',
    '#chatterly-panel header button{background:none;border:0;color:#fff;font-size:22px;line-height:1;cursor:pointer}',
    '#chatterly-panel .cht-body{padding:16px;height:240px;overflow-y:auto;background:#faf8f5}',
    '#chatterly-panel .cht-msg{background:#fff;border:1px solid #eee;border-radius:12px;padding:10px 12px;margin:0 0 10px;max-width:85%}',
    '#chatterly-panel .cht-msg.me{margin-left:auto;background:#1d1b18;color:#fff;border-color:#1d1b18}',
    '#chatterly-panel form{display:flex;gap:8px;padding:12px;border-top:1px solid #eee}',
    '#chatterly-panel input{flex:1;border:1px solid #ddd;border-radius:8px;padding:8px 10px;font:inherit}',
    '#chatterly-panel form button{border:0;border-radius:8px;background:#c2502b;color:#fff;padding:8px 14px;font:inherit;cursor:pointer}'
  ].join('');

  var ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>';

  var launcher, panel, body;

  function addMessage(text, mine) {
    var p = d.createElement('p');
    p.className = 'cht-msg' + (mine ? ' me' : '');
    p.textContent = text;
    body.appendChild(p);
    body.scrollTop = body.scrollHeight;
  }

  function open() { if (panel) { panel.hidden = false; launcher.setAttribute('aria-expanded', 'true'); } }
  function close() { if (panel) { panel.hidden = true; launcher.setAttribute('aria-expanded', 'false'); } }
  function toggle() { if (panel) (panel.hidden ? open : close)(); }

  function mount() {
    var style = d.createElement('style');
    style.textContent = CSS;
    d.head.appendChild(style);

    launcher = d.createElement('button');
    launcher.id = 'chatterly-launcher';
    launcher.type = 'button';
    launcher.setAttribute('aria-label', 'Open chat');
    launcher.setAttribute('aria-expanded', 'false');
    launcher.setAttribute('data-testid', 'chat-launcher');
    launcher.innerHTML = ICON;
    launcher.addEventListener('click', toggle);

    panel = d.createElement('div');
    panel.id = 'chatterly-panel';
    panel.hidden = true;
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', 'Chat with ' + title);
    panel.innerHTML = '<header><span></span><button type="button" aria-label="Close chat">&times;</button></header>' +
      '<div class="cht-body"></div><form><input aria-label="Message" placeholder="Type a message…" autocomplete="off"><button type="submit">Send</button></form>';
    panel.querySelector('header span').textContent = title;
    panel.querySelector('header button').addEventListener('click', close);
    body = panel.querySelector('.cht-body');
    addMessage(greeting, false);
    panel.querySelector('form').addEventListener('submit', function (e) {
      e.preventDefault();
      var input = panel.querySelector('input');
      var text = input.value.trim();
      if (!text) return;
      addMessage(text, true);
      input.value = '';
      setTimeout(function () { addMessage('Thanks! A member of our team will reply shortly.', false); }, 600);
    });

    d.body.appendChild(launcher);
    d.body.appendChild(panel);
  }

  if (d.body) mount();
  else d.addEventListener('DOMContentLoaded', mount);

  w.Chatterly = { __loaded: true, version: '5.8.0', open: open, close: close, toggle: toggle, _dictionarySize: dictionary.length };
})(window, document);
