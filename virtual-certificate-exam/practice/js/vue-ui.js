/* vue-ui.js — thành phần giao diện kiểu Pearson VUE dùng chung cho exam.html và result.html */
(function (global) {
  'use strict';
  const s = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const ICON = {
    clock: s('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
    doc: s('<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M8 13h8M8 17h5"/>'),
    flag: s('<path d="M5 21V4"/><path d="M5 4h11l-2 4 2 4H5"/>'),
    prev: s('<path d="M15 18l-6-6 6-6"/>'),
    next: s('<path d="M9 18l6-6-6-6"/>'),
    grid: s('<rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/>'),
    list: s('<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>'),
    help: s('<circle cx="12" cy="12" r="9"/><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3M12 17h.01"/>'),
    eye: s('<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8S1 12 1 12z"/><circle cx="12" cy="12" r="3"/>'),
    stop: s('<rect x="5" y="5" width="14" height="14"/>'),
    pause: s('<path d="M9 5v14M15 5v14"/>'),
    info: s('<circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/>'),
    warn: s('<path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/>'),
    home: s('<path d="M3 11l9-8 9 8M5 10v10h14V10"/>'),
    redo: s('<path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/>'),
    settings: s('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>'),
  };

  // Nút trên thanh điều hướng: label dạng "&Next" -> chữ sau & được gạch chân (phím tắt Alt+N)
  function navBtn({ id, label, icon, iconRight, title, disabled, longLabel }) {
    const m = label.match(/^(.*?)&(.)(.*)$/);
    const html = m ? `${VCE.esc(m[1])}<u>${VCE.esc(m[2])}</u>${VCE.esc(m[3])}` : VCE.esc(label);
    const key = m ? m[2].toUpperCase() : '';
    const text = longLabel ? `<span class="lbl-long">${html}</span>` : `<span>${html}</span>`;
    return `<button type="button" class="pv-nav-btn" id="${id}" ${key ? `data-key="${key}" aria-keyshortcuts="Alt+${key}"` : ''} ${title ? `title="${VCE.esc(title)}"` : ''} ${disabled ? 'disabled' : ''}>
      ${icon && !iconRight ? ICON[icon] : ''}${text}${icon && iconRight ? ICON[icon] : ''}</button>`;
  }

  // Hộp thoại kiểu Pearson VUE. buttons: [{label, value, primary}] -> Promise<value>
  function dialog({ title, html, buttons, icon }) {
    return new Promise(resolve => {
      const wrap = document.createElement('div');
      wrap.className = 'pv-dialog-backdrop';
      wrap.innerHTML = `
        <div class="pv-dialog" role="alertdialog" aria-modal="true" aria-labelledby="pv-dlg-title">
          <div class="head" id="pv-dlg-title">${VCE.esc(title)}</div>
          <div class="body"><div class="ico">${ICON[icon || 'info']}</div><div>${html}</div></div>
          <div class="foot"></div>
        </div>`;
      const foot = wrap.querySelector('.foot');
      const btns = buttons || [{ label: 'OK', value: true, primary: true }];
      const close = v => { wrap.remove(); document.removeEventListener('keydown', onKey, true); resolve(v); };
      const onKey = e => {
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(btns.length > 1 ? btns[btns.length - 1].value : btns[0].value); }
        else if (e.altKey || e.ctrlKey) { e.stopPropagation(); }
      };
      btns.forEach(b => {
        const el = document.createElement('button');
        el.type = 'button';
        el.className = 'pv-btn' + (b.primary ? ' primary' : '');
        el.textContent = b.label;
        el.onclick = () => close(b.value);
        foot.appendChild(el);
      });
      document.addEventListener('keydown', onKey, true);
      document.body.appendChild(wrap);
      (foot.querySelector('.primary') || foot.firstChild).focus();
    });
  }

  // Cỡ chữ vùng nội dung
  const ZOOM_KEY = 'vce.zoom';
  function applyZoom(delta) {
    let z = parseFloat(localStorage.getItem(ZOOM_KEY) || '1');
    if (delta) z = Math.min(1.6, Math.max(0.8, Math.round((z + delta * 0.1) * 10) / 10));
    localStorage.setItem(ZOOM_KEY, z);
    document.documentElement.style.setProperty('--pv-zoom', z);
  }

  function linkify(html) {
    return html.replace(/(https?:\/\/[^\s<]+[^\s<.,;:)'"])/g, '<a href="$1" target="_blank" rel="noopener noreferrer">$1</a>');
  }
  const rich = text => linkify(VCE.nl2br(text));

  function choiceWord(n) {
    return ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven'][n] || String(n);
  }

  global.PV = { ICON, navBtn, dialog, applyZoom, rich, choiceWord };
})(window);
