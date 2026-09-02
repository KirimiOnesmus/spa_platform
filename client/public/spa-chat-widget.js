(function () {
  var script = document.currentScript;
  if (!script) return;
  var slug = script.getAttribute('data-slug');
  var api = (script.getAttribute('data-api') || 'http://127.0.0.1:3000/api/v1').replace(/\/+$/, '');
  if (!slug) return;

  var storageKey = 'spa.chat.' + slug;
  var sessionToken = null;
  try { sessionToken = window.localStorage.getItem(storageKey); } catch (e) { /* ignore */ }

  var root = document.createElement('div');
  root.id = 'spa-chat-widget';
  root.style.cssText = 'position:fixed;right:16px;bottom:16px;z-index:2147483000;font-family:system-ui,sans-serif;';
  document.body.appendChild(root);

  var open = false;
  var busy = false;
  var messages = [];
  var salon = null;

  function el(tag, attrs, children) {
    var node = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (key) {
      if (key === 'style') node.style.cssText = attrs[key];
      else if (key === 'onclick') node.onclick = attrs[key];
      else if (key.slice(0, 2) === 'on') node[key] = attrs[key];
      else node.setAttribute(key, attrs[key]);
    });
    (children || []).forEach(function (child) {
      if (child == null) return;
      node.appendChild(typeof child === 'string' ? document.createTextNode(child) : child);
    });
    return node;
  }

  function request(path, options) {
    var opts = options || {};
    var headers = Object.assign({ 'Content-Type': 'application/json' }, opts.headers || {});
    if (sessionToken) headers['X-Chat-Token'] = sessionToken;
    return fetch(api + path, {
      method: opts.method || 'GET',
      headers: headers,
      body: opts.body ? JSON.stringify(opts.body) : undefined,
    }).then(function (res) {
      return res.json().then(function (json) {
        if (!res.ok || json.ok === false) {
          throw new Error((json.error && json.error.message) || 'Chat request failed');
        }
        return json.data;
      });
    });
  }

  function render() {
    root.innerHTML = '';
    var button = el('button', {
      type: 'button',
      style: 'background:#4c1d95;color:#fff;border:0;border-radius:999px;padding:12px 16px;font-weight:600;cursor:pointer;',
      onclick: function () { open = !open; render(); },
    }, [open ? 'Close chat' : 'Chat with ' + (salon && salon.name ? salon.name : 'the salon')]);
    root.appendChild(button);
    if (!open) return;

    var panel = el('div', {
      style: 'margin-top:10px;width:320px;max-width:calc(100vw - 32px);background:#0f172a;color:#e2e8f0;border:1px solid #1e293b;border-radius:16px;overflow:hidden;',
    });
    var header = el('div', { style: 'padding:12px 14px;background:#4c1d95;color:#c9a227;font-size:13px;font-weight:600;' }, [
      (salon && salon.name) || 'Salon chat',
    ]);
    panel.appendChild(header);

    var body = el('div', { style: 'padding:12px;max-height:360px;overflow:auto;font-size:13px;' });
    if (!sessionToken) {
      var nameInput = el('input', { type: 'text', placeholder: 'Your name (optional)', style: 'width:100%;margin:6px 0;padding:8px;border-radius:8px;border:1px solid #334155;background:#020617;color:#e2e8f0;' });
      var phoneInput = el('input', { type: 'text', placeholder: 'Phone (optional)', style: 'width:100%;margin:6px 0;padding:8px;border-radius:8px;border:1px solid #334155;background:#020617;color:#e2e8f0;' });
      body.appendChild(el('p', { style: 'margin:0 0 8px;color:#94a3b8;' }, [
        'This chat is stored with the salon. Bookings are confirmed only after they are recorded and paid.',
      ]));
      body.appendChild(nameInput);
      body.appendChild(phoneInput);
      body.appendChild(el('button', {
        type: 'button',
        style: 'margin-top:8px;background:#4c1d95;color:#fff;border:0;border-radius:8px;padding:8px 12px;cursor:pointer;',
        onclick: function () {
          if (busy) return;
          busy = true;
          request('/public/chat/' + encodeURIComponent(slug) + '/session', {
            method: 'POST',
            body: { name: nameInput.value || undefined, phone: phoneInput.value || undefined },
          }).then(function (data) {
            sessionToken = data.sessionToken;
            messages = data.messages || [];
            try { window.localStorage.setItem(storageKey, sessionToken); } catch (e) { /* ignore */ }
          }).catch(function (err) {
            window.alert(err.message);
          }).finally(function () {
            busy = false;
            render();
          });
        },
      }, ['Start chat']));
    } else {
      messages.forEach(function (msg) {
        var mine = msg.sender_type === 'customer';
        body.appendChild(el('div', { style: 'margin:6px 0;text-align:' + (mine ? 'right' : 'left') + ';' }, [
          el('div', {
            style: 'display:inline-block;max-width:85%;padding:8px 10px;border-radius:12px;background:' + (mine ? '#4f46e5' : '#1e293b') + ';',
          }, [msg.body || '']),
        ]));
      });
      var draft = el('textarea', { rows: '3', placeholder: 'Write a message…', style: 'width:100%;margin-top:8px;padding:8px;border-radius:8px;border:1px solid #334155;background:#020617;color:#e2e8f0;' });
      body.appendChild(draft);
      body.appendChild(el('button', {
        type: 'button',
        style: 'margin-top:8px;background:#4c1d95;color:#fff;border:0;border-radius:8px;padding:8px 12px;cursor:pointer;',
        onclick: function () {
          var text = (draft.value || '').trim();
          if (!text || busy) return;
          busy = true;
          request('/public/chat/' + encodeURIComponent(slug) + '/messages', {
            method: 'POST',
            body: { body: text },
          }).then(function (data) {
            messages = data.messages || [];
          }).catch(function (err) {
            window.alert(err.message);
          }).finally(function () {
            busy = false;
            render();
          });
        },
      }, ['Send']));
    }
    panel.appendChild(body);
    root.appendChild(panel);
  }

  request('/public/chat/' + encodeURIComponent(slug)).then(function (data) {
    salon = data;
    render();
  }).catch(function () {
    salon = { name: 'Salon' };
    render();
  });
})();
