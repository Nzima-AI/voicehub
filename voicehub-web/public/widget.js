/**
 * VoiceHub embeddable chat widget.
 *
 * Usage (generated per-agent on /dashboard/agents/[agentId]/widget):
 *   <script
 *     src="https://your-app.vercel.app/widget.js"
 *     data-agent-token="AGENT_WIDGET_TOKEN"
 *     data-api-base="https://your-app.vercel.app"
 *     data-color="#0b3b3c"
 *   ></script>
 *
 * Self-contained: injects its own DOM + inline styles, no CSS/JS
 * dependencies on the host page. Session id persists in localStorage so a
 * returning visitor keeps their conversation.
 */
(function () {
  var scriptTag = document.currentScript;
  var TOKEN = scriptTag.getAttribute('data-agent-token');
  var API_BASE = scriptTag.getAttribute('data-api-base') || new URL(scriptTag.src).origin;
  var color = scriptTag.getAttribute('data-color') || '';
  var ACCENT = /^#[0-9a-f]{6}$/i.test(color) ? color : '#0b3b3c';

  if (!TOKEN || !API_BASE) {
    console.error('[voicehub-widget] Missing data-agent-token or data-api-base on the script tag.');
    return;
  }

  var SESSION_KEY = 'voicehub_widget_session_' + TOKEN;
  var sessionId = localStorage.getItem(SESSION_KEY);
  if (!sessionId) {
    sessionId = 'sess_' + Math.random().toString(36).slice(2) + Date.now();
    localStorage.setItem(SESSION_KEY, sessionId);
  }

  var HISTORY_KEY = 'voicehub_widget_history_' + TOKEN;
  var history = JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]');

  // Set while a team member owns the conversation: the AI is paused and we
  // poll for their replies instead. lastStaffT is the newest one shown.
  var HANDOFF_KEY = 'voicehub_widget_handoff_' + TOKEN;
  var handedOff = localStorage.getItem(HANDOFF_KEY) === '1';
  var lastStaffT = Number(localStorage.getItem(HANDOFF_KEY + '_t') || Date.now());
  var pollTimer = null;

  // --- DOM scaffolding -----------------------------------------------
  var bubble = document.createElement('button');
  bubble.setAttribute('aria-label', 'Open chat');
  bubble.style.cssText =
    'position:fixed;bottom:20px;right:20px;width:56px;height:56px;border-radius:50%;' +
    'background:' + ACCENT + ';color:#fff;border:none;font-size:24px;cursor:pointer;' +
    'box-shadow:0 4px 12px rgba(0,0,0,0.2);z-index:999999;';
  bubble.textContent = '💬';

  var panel = document.createElement('div');
  panel.style.cssText =
    'position:fixed;bottom:86px;right:20px;width:min(320px, calc(100vw - 40px));max-height:min(440px, calc(100dvh - 110px));background:#fff;' +
    'border-radius:12px;box-shadow:0 8px 30px rgba(0,0,0,0.2);display:none;flex-direction:column;' +
    'overflow:hidden;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;' +
    'z-index:999999;';

  var header = document.createElement('div');
  header.style.cssText = 'background:' + ACCENT + ';color:#fff;padding:12px 16px;font-weight:600;font-size:14px;';
  header.textContent = 'Chat with us';

  var voiceLink = document.createElement('a');
  voiceLink.href = API_BASE + '/widget/voice?token=' + encodeURIComponent(TOKEN);
  voiceLink.target = '_blank';
  voiceLink.rel = 'noopener noreferrer';
  voiceLink.textContent = 'Talk to us';
  voiceLink.style.cssText = 'display:none;padding:8px 12px;color:#222;text-decoration:underline;font-size:14px;';
  voiceLink.setAttribute('aria-label', 'Talk to us (opens in a new tab)');

  var messages = document.createElement('div');
  messages.style.cssText = 'flex:1;overflow-y:auto;padding:12px;font-size:14px;line-height:1.4;min-height:0;height:220px;max-height:300px;';

  var inputRow = document.createElement('div');
  inputRow.style.cssText = 'display:flex;border-top:1px solid #eee;padding:8px;gap:6px;';

  var input = document.createElement('input');
  input.type = 'text';
  input.placeholder = 'Type a message...';
  input.style.cssText = 'flex:1;border:1px solid #ddd;border-radius:6px;padding:8px;font-size:14px;';

  var sendBtn = document.createElement('button');
  sendBtn.textContent = 'Send';
  sendBtn.style.cssText = 'background:' + ACCENT + ';color:#fff;border:none;border-radius:6px;padding:8px 12px;cursor:pointer;font-size:13px;';

  inputRow.appendChild(input);
  inputRow.appendChild(sendBtn);
  panel.appendChild(header);
  panel.appendChild(voiceLink);
  panel.appendChild(messages);
  panel.appendChild(inputRow);
  document.body.appendChild(bubble);
  document.body.appendChild(panel);

  function renderMessage(role, text) {
    if (role === 'staff') {
      var label = document.createElement('div');
      label.textContent = 'Team member';
      label.style.cssText = 'font-size:11px;color:#888;margin:0 0 2px 2px;';
      messages.appendChild(label);
    }
    var row = document.createElement('div');
    row.style.cssText =
      'margin-bottom:8px;max-width:85%;padding:8px 10px;border-radius:8px;word-wrap:break-word;' +
      (role === 'user'
        ? 'background:' + ACCENT + ';color:#fff;margin-left:auto;'
        : role === 'staff'
          ? 'background:#fff;color:#222;border:1px solid ' + ACCENT + ';'
          : 'background:#f1f1f1;color:#222;');
    row.textContent = text;
    messages.appendChild(row);
    messages.scrollTop = messages.scrollHeight;
  }

  function persistHistory() {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(history.slice(-40))); // keep it bounded
  }

  history.forEach(function (turn) { renderMessage(turn.role, turn.text); });

  function setHandedOff(value) {
    handedOff = value;
    localStorage.setItem(HANDOFF_KEY, value ? '1' : '0');
    if (value) startPolling(); else stopPolling();
  }

  function pollStaffReplies() {
    fetch(API_BASE + '/api/widget/messages?token=' + encodeURIComponent(TOKEN) +
      '&sessionId=' + encodeURIComponent(sessionId) + '&since=' + lastStaffT)
      .then(function (r) { return r.json(); })
      .then(function (data) {
        (data.messages || []).forEach(function (m) {
          renderMessage('staff', m.text);
          history.push({ role: 'staff', text: m.text });
          lastStaffT = Math.max(lastStaffT, m.t);
        });
        localStorage.setItem(HANDOFF_KEY + '_t', String(lastStaffT));
        persistHistory();
        if (data.status && data.status !== 'HUMAN') setHandedOff(false);
      })
      .catch(function () { /* try again on the next tick */ });
  }

  function startPolling() {
    if (pollTimer || !opened) return;
    pollTimer = setInterval(pollStaffReplies, 5000);
    pollStaffReplies();
  }

  function stopPolling() {
    if (pollTimer) clearInterval(pollTimer);
    pollTimer = null;
  }

  var opened = false;
  bubble.addEventListener('click', function () {
    opened = !opened;
    panel.style.display = opened ? 'flex' : 'none';
    if (opened && handedOff) startPolling(); else stopPolling();

    if (opened) {
      fetch(API_BASE + '/api/widget/config?token=' + encodeURIComponent(TOKEN))
        .then(function (r) { return r.ok ? r.json() : {}; })
        .then(function (config) {
          header.textContent = config.agentName || 'Chat with us';
          voiceLink.style.display = config.voiceEnabled ? 'block' : 'none';
          if (config.firstMessage && history.length === 0) {
            history.push({ role: 'assistant', text: config.firstMessage });
            renderMessage('assistant', config.firstMessage);
            persistHistory();
          }
        })
        .catch(function () { /* silently skip the greeting if config fetch fails */ });
    }
  });

  function sendMessage() {
    var text = input.value.trim();
    if (!text) return;
    input.value = '';
    renderMessage('user', text);
    history.push({ role: 'user', text: text });
    persistHistory();

    var typingRow = document.createElement('div');
    typingRow.textContent = '...';
    typingRow.style.cssText = 'color:#999;font-size:13px;margin-bottom:8px;';
    messages.appendChild(typingRow);
    messages.scrollTop = messages.scrollHeight;

    fetch(API_BASE + '/api/widget/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ widgetToken: TOKEN, sessionId: sessionId, message: text }),
    })
      .then(function (r) { return r.json(); })
      .then(function (data) {
        typingRow.remove();
        if (data.handedOff && !handedOff) {
          lastStaffT = Date.now();
          localStorage.setItem(HANDOFF_KEY + '_t', String(lastStaffT));
        }
        // No reply while a team member owns the thread — theirs arrive via polling.
        if (data.reply || !data.handedOff) {
          var reply = data.reply || 'Sorry, something went wrong — please try again.';
          renderMessage('assistant', reply);
          history.push({ role: 'assistant', text: reply });
          persistHistory();
        }
        setHandedOff(!!data.handedOff);
      })
      .catch(function () {
        typingRow.remove();
        renderMessage('assistant', 'Sorry, something went wrong — please try again.');
      });
  }

  sendBtn.addEventListener('click', sendMessage);
  input.addEventListener('keydown', function (e) {
    if (e.key === 'Enter') sendMessage();
  });
})();
