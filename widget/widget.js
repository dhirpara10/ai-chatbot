// ===========================================================================
// Embeddable chat widget — one-line install, config fetched automatically.
//
// A business drops in ONE bare line, with nothing to fill in:
//
//   <script src="https://your-backend/widget/widget.js"></script>
//
// On load the widget figures out its backend (the origin it was served from)
// and fetches its settings from  <backend>/api/widget-config  — name, brand
// colour, greeting, and Supabase details all live on the server, not in the
// business's HTML. Everything renders inside a Shadow DOM (isolated from the
// host page) and is responsive: a corner panel on desktop, full-screen on phones.
// ===========================================================================
(function () {
  'use strict';

  // Guard against being embedded twice on the same page.
  if (window.__chatWidgetLoaded) return;
  window.__chatWidgetLoaded = true;

  // --- Find this <script> so we know where the backend is ------------------
  var thisScript =
    document.currentScript ||
    (function () {
      var all = document.getElementsByTagName('script');
      for (var i = all.length - 1; i >= 0; i--) {
        if (all[i].src && all[i].src.indexOf('widget.js') !== -1) return all[i];
      }
      return null;
    })();

  // Backend defaults to wherever this script was served from (optional override).
  var backend =
    (thisScript && thisScript.dataset && thisScript.dataset.backend) ||
    (thisScript ? new URL(thisScript.src).origin : 'http://localhost:3000');

  // Sensible fallbacks used if the config request fails.
  var DEFAULTS = {
    name: 'Chat',
    accent: '#0b74de',
    greeting: 'Hi! How can I help you today?',
    supabaseUrl: '',
    supabaseKey: '',
  };

  // --- Fetch config from the backend, then build the widget ----------------
  fetch(backend + '/api/widget-config')
    .then(function (r) { return r.ok ? r.json() : {}; })
    .catch(function () { return {}; })
    .then(function (cfg) {
      cfg = cfg || {};
      initWidget({
        backend: backend,
        name: cfg.name || DEFAULTS.name,
        accent: cfg.accent || DEFAULTS.accent,
        greeting: cfg.greeting || DEFAULTS.greeting,
        supabaseUrl: cfg.supabaseUrl || DEFAULTS.supabaseUrl,
        supabaseKey: cfg.supabaseKey || DEFAULTS.supabaseKey,
      });
    });

  // =========================================================================
  function initWidget(CFG) {
    var sessionId =
      (window.crypto && crypto.randomUUID && crypto.randomUUID()) ||
      'sess-' + Date.now() + '-' + Math.random().toString(16).slice(2);

    function escapeHtml(s) {
      return String(s).replace(/[&<>"]/g, function (c) {
        return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
      });
    }

    // --- Isolated Shadow DOM host ------------------------------------------
    var host = document.createElement('div');
    host.id = 'ai-chat-widget-host';
    document.body.appendChild(host);
    var root = host.attachShadow({ mode: 'open' });

    root.innerHTML = [
      '<style>',
      '  :host, * { box-sizing: border-box; }',
      '  .launcher {',
      '    position: fixed; right: 20px; bottom: 20px; z-index: 2147483000;',
      '    width: 60px; height: 60px; border-radius: 50%; border: 0; cursor: pointer;',
      '    background: ' + CFG.accent + '; color: #fff; font-size: 26px;',
      '    box-shadow: 0 6px 20px rgba(0,0,0,0.25); display: flex; align-items: center; justify-content: center;',
      '  }',
      '  .panel {',
      '    position: fixed; right: 20px; bottom: 92px; z-index: 2147483000;',
      '    width: 380px; height: 560px; max-height: calc(100vh - 120px);',
      '    background: #fff; border-radius: 16px; overflow: hidden; display: none;',
      '    flex-direction: column; box-shadow: 0 12px 40px rgba(0,0,0,0.25);',
      '    font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif;',
      '  }',
      '  .panel.open { display: flex; }',
      '  .header {',
      '    background: ' + CFG.accent + '; color: #fff; padding: 14px 16px;',
      '    font-weight: 600; font-size: 15px; display: flex; justify-content: space-between; align-items: center;',
      '  }',
      '  .header .close { background: transparent; border: 0; color: #fff; font-size: 20px; cursor: pointer; line-height: 1; }',
      '  .log { flex: 1; overflow-y: auto; padding: 12px; background: #f7f7f8; }',
      '  .msg { margin: 8px 0; display: flex; }',
      '  .msg .bubble { padding: 9px 13px; border-radius: 16px; max-width: 82%; white-space: pre-wrap; line-height: 1.4; font-size: 14px; }',
      '  .customer { justify-content: flex-end; }',
      '  .customer .bubble { background: ' + CFG.accent + '; color: #fff; border-bottom-right-radius: 4px; }',
      '  .bot .bubble { background: #e9e9eb; color: #111; border-bottom-left-radius: 4px; }',
      '  .human .bubble { background: #d6f5d6; color: #111; border-bottom-left-radius: 4px; }',
      '  .note { justify-content: center; }',
      '  .note .bubble { background: transparent; color: #888; font-size: 12px; font-style: italic; }',
      '  .inputbar { display: flex; gap: 8px; padding: 10px; border-top: 1px solid #eee; background: #fff; }',
      '  .inputbar input { flex: 1; padding: 10px 12px; border: 1px solid #ccc; border-radius: 20px; font-size: 14px; outline: none; }',
      '  .inputbar input:focus { border-color: ' + CFG.accent + '; }',
      '  .inputbar button { border: 0; border-radius: 20px; padding: 0 16px; background: ' + CFG.accent + '; color: #fff; cursor: pointer; font-size: 14px; }',
      '  .inputbar button:disabled { opacity: 0.5; cursor: default; }',
      '  @media (max-width: 480px) {',
      '    .panel { right: 0; bottom: 0; top: 0; left: 0; width: 100%; height: 100%; max-height: 100%; border-radius: 0; }',
      '    .launcher { right: 16px; bottom: 16px; }',
      '  }',
      '</style>',
      '<button class="launcher" aria-label="Open chat">💬</button>',
      '<div class="panel" role="dialog" aria-label="Chat">',
      '  <div class="header"><span>' + escapeHtml(CFG.name) + '</span><button class="close" aria-label="Close">×</button></div>',
      '  <div class="log"></div>',
      '  <div class="inputbar">',
      '    <input type="text" placeholder="Type a message…" autocomplete="off" />',
      '    <button class="send" type="button">Send</button>',
      '  </div>',
      '</div>',
    ].join('\n');

    var launcher = root.querySelector('.launcher');
    var panel = root.querySelector('.panel');
    var closeBtn = root.querySelector('.close');
    var log = root.querySelector('.log');
    var input = root.querySelector('input');
    var sendBtn = root.querySelector('.send');

    var greeted = false;
    var realtimeSubscribed = false;

    function addMessage(who, text) {
      var row = document.createElement('div');
      row.className = 'msg ' + who;
      var bubble = document.createElement('div');
      bubble.className = 'bubble';
      bubble.textContent = text;
      row.appendChild(bubble);
      log.appendChild(row);
      log.scrollTop = log.scrollHeight;
      return row;
    }

    function openPanel() {
      panel.classList.add('open');
      if (!greeted) { greeted = true; addMessage('bot', CFG.greeting); }
      input.focus();
    }
    function closePanel() { panel.classList.remove('open'); }

    launcher.addEventListener('click', function () {
      panel.classList.contains('open') ? closePanel() : openPanel();
    });
    closeBtn.addEventListener('click', closePanel);

    // --- Realtime: the owner's WhatsApp reply lands here -------------------
    function loadSupabase() {
      return new Promise(function (resolve, reject) {
        if (window.supabase && window.supabase.createClient) return resolve(window.supabase);
        var s = document.createElement('script');
        s.src = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2';
        s.onload = function () { resolve(window.supabase); };
        s.onerror = function () { reject(new Error('Supabase failed to load')); };
        document.head.appendChild(s);
      });
    }

    function subscribeToHumanReplies() {
      if (realtimeSubscribed) return;
      if (!CFG.supabaseUrl || !CFG.supabaseKey) {
        console.warn('[widget] Supabase not configured — live human reply disabled.');
        return;
      }
      realtimeSubscribed = true;
      loadSupabase()
        .then(function (sb) {
          sb.createClient(CFG.supabaseUrl, CFG.supabaseKey)
            .channel('chat-' + sessionId)
            .on(
              'postgres_changes',
              { event: 'UPDATE', schema: 'public', table: 'escalations', filter: 'session_id=eq.' + sessionId },
              function (payload) {
                var reply = payload.new && payload.new.owner_reply;
                if (reply) addMessage('human', reply);
              }
            )
            .subscribe();
        })
        .catch(function (err) {
          console.error('[widget]', err);
          addMessage('note', '(Live reply unavailable right now.)');
        });
    }

    // --- Sending a message -------------------------------------------------
    function send() {
      var text = input.value.trim();
      if (!text) return;
      addMessage('customer', text);
      input.value = '';
      sendBtn.disabled = true;
      var typing = addMessage('note', 'typing…');

      fetch(CFG.backend + '/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ session_id: sessionId, message: text }),
      })
        .then(function (res) {
          if (!res.ok) throw new Error('HTTP ' + res.status);
          return res.json();
        })
        .then(function (data) {
          typing.remove();
          if (data.type === 'answer') {
            addMessage('bot', data.answer);
          } else if (data.type === 'escalated') {
            addMessage('note', 'Let me get a team member to help with that — one moment…');
            subscribeToHumanReplies();
          }
        })
        .catch(function (err) {
          typing.remove();
          console.error('[widget]', err);
          addMessage('note', 'Sorry — something went wrong. Please try again.');
        })
        .then(function () {
          sendBtn.disabled = false;
          input.focus();
        });
    }

    sendBtn.addEventListener('click', send);
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); send(); }
    });
  }
})();
