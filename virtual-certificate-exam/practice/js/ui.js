/* ui.js — icon SVG, modal, toast dùng chung cho trang catalog & setup */
(function (global) {
  'use strict';
  const p = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const ICONS = {
    search: p('<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>'),
    play: p('<path d="M7 4v16l13-8z"/>'),
    book: p('<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5z"/><path d="M4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5"/>'),
    timer: p('<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2.5M9 2h6"/>'),
    upload: p('<path d="M12 16V4M7 9l5-5 5 5"/><path d="M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/>'),
    github: p('<path d="M9 19c-4.3 1.4-4.3-2.5-6-3m12 5v-3.5c0-1 .1-1.4-.5-2 2.8-.3 5.5-1.4 5.5-6a4.6 4.6 0 0 0-1.3-3.2 4.2 4.2 0 0 0-.1-3.2s-1.1-.3-3.5 1.3a12.3 12.3 0 0 0-6.2 0C6.5 2.8 5.4 3.1 5.4 3.1a4.2 4.2 0 0 0-.1 3.2A4.6 4.6 0 0 0 4 9.5c0 4.6 2.7 5.7 5.5 6-.6.6-.6 1.2-.5 2V21"/>'),
    x: p('<path d="M18 6 6 18M6 6l12 12"/>'),
    trash: p('<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/>'),
    history: p('<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5M12 7v5l3 2"/>'),
    resume: p('<path d="M5 12h14M13 6l6 6-6 6"/>'),
    target: p('<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>'),
    arrowLeft: p('<path d="M19 12H5M11 18l-6-6 6-6"/>'),
    refresh: p('<path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/>'),
    shuffle: p('<path d="M16 3h5v5M4 20 21 3M21 16v5h-5M15 15l6 6M4 4l5 5"/>'),
  };

  function icon(name) { return ICONS[name] || ''; }

  // Màu avatar ổn định theo mã đề
  function avatarColor(seed) {
    const palette = ['#2f5bea', '#0e9f6e', '#d97706', '#7c3aed', '#db2777', '#0891b2', '#dc2626', '#4f46e5'];
    let h = 0;
    for (const c of String(seed)) h = (h * 31 + c.charCodeAt(0)) >>> 0;
    return palette[h % palette.length];
  }
  function initials(code) {
    const s = String(code || '?').replace(/^exam\s+/i, '').replace(/[^A-Za-z0-9]/g, ' ').trim();
    const parts = s.split(/\s+/);
    return (parts.length > 1 ? parts[0].slice(0, 3) : s.slice(0, 3)).toUpperCase();
  }

  function modal({ title, body, actions, onOpen, wide }) {
    const wrap = document.createElement('div');
    wrap.className = 'modal-backdrop';
    wrap.innerHTML = `
      <div class="modal" role="dialog" aria-modal="true" aria-label="${VCE.esc(title)}" ${wide ? 'style="max-width:680px"' : ''}>
        <header><h2>${VCE.esc(title)}</h2><button class="btn btn-ghost" data-close aria-label="Đóng">${icon('x')}</button></header>
        <div class="body">${body}</div>
        <footer></footer>
      </div>`;
    const footer = wrap.querySelector('footer');
    const close = () => { wrap.remove(); document.removeEventListener('keydown', onKey); };
    const onKey = e => { if (e.key === 'Escape') close(); };
    (actions || []).forEach(a => {
      const b = document.createElement('button');
      b.className = 'btn ' + (a.cls || '');
      b.textContent = a.label;
      b.onclick = () => { if (!a.onClick || a.onClick(wrap) !== false) close(); };
      footer.appendChild(b);
    });
    if (!footer.children.length) footer.remove();
    wrap.addEventListener('click', e => { if (e.target === wrap || e.target.closest('[data-close]')) close(); });
    document.addEventListener('keydown', onKey);
    document.body.appendChild(wrap);
    if (onOpen) onOpen(wrap, close);
    const first = wrap.querySelector('input, select, .btn-primary');
    if (first) first.focus();
    return { el: wrap, close };
  }

  let toastTimer;
  function toast(msg) {
    let t = document.querySelector('.toast');
    if (!t) { t = document.createElement('div'); t.className = 'toast'; document.body.appendChild(t); }
    t.textContent = msg;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.remove(), 2600);
  }

  global.UI = { icon, avatarColor, initials, modal, toast };
})(window);
