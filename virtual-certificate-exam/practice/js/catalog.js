/* catalog.js — trang chọn chứng chỉ */
(function () {
  'use strict';
  const { esc } = VCE;
  const $ = s => document.querySelector(s);
  const SOURCE_LABEL = { local: 'Có sẵn', github: 'GitHub', import: 'Đã nhập' };

  let all = [];
  let filterSource = 'all';
  let query = '';

  $('#search-icon').outerHTML = UI.icon('search');
  $('#btn-github').innerHTML = UI.icon('github') + '<span>GitHub</span>';
  $('#btn-refresh').innerHTML = UI.icon('refresh') + '<span>Làm mới</span>';
  $('#btn-refresh').onclick = async () => {
    const b = $('#btn-refresh');
    b.disabled = true;
    await VCE.clearGithubCache();
    await load();
    b.disabled = false;
    UI.toast('Đã tải lại danh sách đề mới nhất.');
  };
  $('#btn-import').innerHTML = UI.icon('upload') + '<span>Nhập file JSON</span>';

  // ---------- Resume banner ----------
  function renderResume() {
    const s = VCE.session.get();
    const box = $('#resume');
    if (!s || s.status !== 'running') { box.innerHTML = ''; return; }
    const answered = Object.keys(s.answers || {}).filter(k => (s.answers[k] || []).length).length;
    box.innerHTML = `
      <div class="banner">
        <div>${UI.icon('history')}</div>
        <div class="grow">
          <b>Bạn đang làm dở: ${esc(s.examName)}</b><br>
          <small>${s.mode === 'exam' ? 'Thi thử' : 'Luyện tập'} · đã trả lời ${answered}/${s.qids.length} câu${s.timeLimit ? ' · còn ' + VCE.fmtTime(s.remaining) : ''}</small>
        </div>
        <button class="btn" id="discard">Bỏ bài này</button>
        <a class="btn solid" href="exam.html">${UI.icon('resume')} Tiếp tục làm bài</a>
      </div>`;
    $('#discard').onclick = () => {
      UI.modal({
        title: 'Bỏ bài đang làm?',
        body: '<p>Tiến độ của bài đang làm dở sẽ bị xoá và không được lưu vào lịch sử.</p>',
        actions: [{ label: 'Huỷ' }, { label: 'Bỏ bài', cls: 'btn-primary', onClick: () => { VCE.session.clear(); renderResume(); } }],
      });
    };
  }

  // ---------- Grid ----------
  function render() {
    const grid = $('#grid');
    const q = query.trim().toLowerCase();
    const list = all.filter(e =>
      (filterSource === 'all' || e.source === filterSource) &&
      (!q || (e.exam_code + ' ' + e.exam_name + ' ' + (e.file || '')).toLowerCase().includes(q)));

    const cards = list.map(cardHtml).join('');
    const addCard = `
      <div class="add-card" id="add-card" tabindex="0" role="button">
        ${UI.icon('upload')}
        <b>Thêm đề từ file JSON</b>
        <span style="font-size:13px">Kéo thả file vào đây hoặc bấm để chọn.<br>Cùng định dạng với thư mục <code>exams/</code>.</span>
      </div>`;
    grid.innerHTML = cards + addCard;
    if (!list.length && all.length) {
      grid.insertAdjacentHTML('afterbegin', `<div class="empty" style="grid-column:1/-1">Không có đề nào khớp “${esc(query)}”.</div>`);
    }

    grid.querySelectorAll('.exam-card').forEach(el => {
      el.addEventListener('click', e => {
        if (e.target.closest('[data-remove]')) return;
        if (e.target.closest('a')) return;
        location.href = 'setup.html?exam=' + encodeURIComponent(el.dataset.id);
      });
      el.addEventListener('keydown', e => { if (e.key === 'Enter') el.click(); });
    });
    grid.querySelectorAll('[data-remove]').forEach(b => b.addEventListener('click', () => {
      const id = b.dataset.remove;
      UI.modal({
        title: 'Xoá đề đã nhập?',
        body: '<p>Đề sẽ bị xoá khỏi trình duyệt này. Lịch sử làm bài vẫn được giữ.</p>',
        actions: [{ label: 'Huỷ' }, { label: 'Xoá', cls: 'btn-primary', onClick: async () => { await VCE.removeImported(id); load(); } }],
      });
    }));
    const add = $('#add-card');
    add.onclick = () => $('#file-input').click();
    add.onkeydown = e => { if (e.key === 'Enter') add.click(); };
    ['dragenter', 'dragover'].forEach(t => add.addEventListener(t, e => { e.preventDefault(); add.classList.add('drag'); }));
    ['dragleave', 'drop'].forEach(t => add.addEventListener(t, () => add.classList.remove('drag')));
    add.addEventListener('drop', e => { e.preventDefault(); importFiles(e.dataTransfer.files); });
  }

  function cardHtml(e) {
    const st = VCE.history.stats(e.id);
    const count = e.count;
    const pct = count ? Math.round(st.seen.size / count * 100) : 0;
    const last = st.last;
    const lastBadge = last
      ? `<span class="badge ${last.passed ? 'badge-pass' : 'badge-fail'}">${last.score}/1000</span>`
      : '';
    return `
      <article class="card exam-card" data-id="${esc(e.id)}" tabindex="0" aria-label="${esc(e.exam_name)}">
        ${e.source === 'import' ? `<button class="btn btn-ghost remove" data-remove="${esc(e.id)}" title="Xoá đề đã nhập">${UI.icon('trash')}</button>` : ''}
        <div class="head">
          <div class="exam-avatar" style="background:${UI.avatarColor(e.exam_code + e.exam_name)}">${esc(UI.initials(e.exam_code))}</div>
          <div style="min-width:0">
            <h3>${esc(e.exam_name)}</h3>
            <div class="code">${esc(e.exam_code)} <span class="badge badge-src">${SOURCE_LABEL[e.source] || e.source}</span> ${lastBadge}</div>
          </div>
        </div>
        <div class="stats">
          <div class="stat"><b>${count == null ? '—' : count}</b><span>câu hỏi</span></div>
          <div class="stat"><b>${st.attempts}</b><span>lần làm</span></div>
          <div class="stat"><b>${st.best ? st.best.score : '—'}</b><span>điểm cao nhất</span></div>
        </div>
        <div>
          <div class="progress-label"><span>Đã luyện ${st.seen.size}${count ? '/' + count : ''} câu</span><span>${count ? pct + '%' : ''}</span></div>
          <div class="progress"><div style="width:${pct}%"></div></div>
        </div>
        ${e.tags && e.tags.length ? `<div class="chips">${e.tags.slice(0, 4).map(t => `<span class="chip" style="cursor:default">${esc(t)}</span>`).join('')}${e.tags.length > 4 ? `<span class="chip" style="cursor:default">+${e.tags.length - 4}</span>` : ''}</div>` : ''}
        <div class="actions">
          <a class="btn btn-primary" href="setup.html?exam=${encodeURIComponent(e.id)}">${UI.icon('play')} Bắt đầu ôn luyện</a>
          ${st.wrongNow.length ? `<a class="btn" title="Luyện lại các câu đang sai" href="setup.html?exam=${encodeURIComponent(e.id)}&preset=wrong">${st.wrongNow.length} câu sai</a>` : ''}
        </div>
      </article>`;
  }

  function renderFilters() {
    const counts = all.reduce((m, e) => { m[e.source] = (m[e.source] || 0) + 1; return m; }, {});
    const sources = Object.keys(counts);
    if (sources.length < 2) { $('#source-filter').innerHTML = ''; return; }
    const chip = (key, label, n) => `<button class="chip ${filterSource === key ? 'active' : ''}" data-src="${key}">${label} <span class="count">${n}</span></button>`;
    $('#source-filter').innerHTML = chip('all', 'Tất cả', all.length) + sources.map(s => chip(s, SOURCE_LABEL[s] || s, counts[s])).join('');
    $('#source-filter').querySelectorAll('[data-src]').forEach(b => b.onclick = () => { filterSource = b.dataset.src; renderFilters(); render(); });
  }

  function renderConnect(errors) {
    const ghFailed = (errors || []).some(e => e.source === 'github');
    const needs = !VCE.CONFIG.localManifest && (!VCE.github.config() || ghFailed) && !all.some(e => e.source === 'github');
    let box = $('#connect');
    if (!box) { box = document.createElement('div'); box.id = 'connect'; $('#alerts').before(box); }
    if (!needs) { box.innerHTML = ''; return; }
    const d = VCE.github.defaults();
    box.innerHTML = `
      <div class="card card-pad" style="display:flex;gap:16px;align-items:center;flex-wrap:wrap;margin-bottom:22px">
        <div style="flex:1;min-width:240px">
          <h2 style="font-size:18px;margin-bottom:4px">Kết nối kho đề</h2>
          <p class="muted" style="font-size:14px">Đề thi nằm trong repo private <b>${esc(d.owner)}/${esc(d.repo)}</b>. Nhập GitHub token (quyền đọc nội dung repo) để tải danh sách đề — giống cách app gốc hỏi USERNAME/TOKEN. Hoặc nhập file JSON từ máy.</p>
        </div>
        <button class="btn btn-primary btn-lg" id="connect-btn">${UI.icon('github')} ${ghFailed ? 'Sửa kết nối GitHub' : 'Kết nối GitHub'}</button>
      </div>`;
    $('#connect-btn').onclick = () => openGithub();
  }

  function renderAlerts(errors) {
    $('#alerts').innerHTML = errors.map(e => `<div class="alert ${e.source === 'local' && all.length ? 'alert-warn' : 'alert-error'}"><b>${SOURCE_LABEL[e.source] || e.source}:</b> ${esc(e.message)}</div>`).join('');
  }

  async function load() {
    const { exams, errors } = await VCE.listExams();
    all = exams;
    renderConnect(errors);
    renderAlerts(errors);
    renderFilters();
    render();
  }

  // ---------- Import ----------
  async function importFiles(files) {
    let ok = 0;
    for (const f of files) {
      try { await VCE.importFile(f); ok++; } catch (e) { UI.toast(`${f.name}: ${e.message}`); }
    }
    if (ok) { UI.toast(`Đã nhập ${ok} đề.`); load(); }
  }
  $('#btn-import').onclick = () => $('#file-input').click();
  $('#file-input').onchange = e => { importFiles(e.target.files); e.target.value = ''; };

  // ---------- GitHub config ----------
  $('#btn-github').onclick = () => openGithub();
  function openGithub() {
    const cfg = VCE.github.config() || VCE.github.defaults();
    UI.modal({
      title: 'Lấy đề từ GitHub',
      body: `
        <p class="muted" style="font-size:14px">Dùng khi repo chứa đề là private (giống cách app gốc dùng USERNAME + TOKEN). Token cần quyền đọc nội dung repo (fine-grained: <i>Contents: Read-only</i>).</p>
        <div class="grid-2">
          <div class="field"><label for="gh-owner">Owner / Username</label><input class="input" id="gh-owner" value="${esc(cfg.owner)}" placeholder="vd: datle2225"></div>
          <div class="field"><label for="gh-repo">Repository</label><input class="input" id="gh-repo" value="${esc(cfg.repo)}"></div>
          <div class="field"><label for="gh-branch">Branch</label><input class="input" id="gh-branch" value="${esc(cfg.branch)}"></div>
          <div class="field"><label for="gh-path">Thư mục đề</label><input class="input" id="gh-path" value="${esc(cfg.path)}"></div>
        </div>
        <div class="field"><label for="gh-token">Personal access token</label><input class="input" id="gh-token" type="password" value="${esc(cfg.token)}" placeholder="github_pat_… (bỏ trống nếu repo public)" autocomplete="off"></div>
        <label class="check"><input type="checkbox" id="gh-remember" ${cfg.remember ? 'checked' : ''}> Ghi nhớ token trên trình duyệt này (nếu không chỉ giữ tới khi đóng tab)</label>`,
      actions: [
        ...(VCE.github.config() ? [{ label: 'Ngắt kết nối', cls: 'btn-danger', onClick: () => { VCE.github.clear(); load(); } }] : []),
        { label: 'Huỷ' },
        {
          label: 'Lưu & tải danh sách', cls: 'btn-primary', onClick: m => {
            const v = id => m.querySelector(id).value.trim();
            if (!v('#gh-owner') || !v('#gh-repo')) { UI.toast('Cần nhập owner và repository.'); return false; }
            VCE.github.save({ owner: v('#gh-owner'), repo: v('#gh-repo'), branch: v('#gh-branch') || 'main', path: v('#gh-path') || 'exams', token: v('#gh-token') }, m.querySelector('#gh-remember').checked);
            load();
          },
        },
      ],
    });
  }

  // ---------- Search ----------
  $('#search').addEventListener('input', e => { query = e.target.value; render(); });
  document.addEventListener('keydown', e => {
    if (e.key === '/' && document.activeElement.tagName !== 'INPUT') { e.preventDefault(); $('#search').focus(); }
  });

  renderResume();
  load();
})();
