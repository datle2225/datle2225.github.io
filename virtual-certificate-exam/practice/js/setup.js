/* setup.js — trang cài đặt ôn luyện */
(function () {
  'use strict';
  const { esc } = VCE;
  const $ = s => document.querySelector(s);
  const $$ = s => Array.from(document.querySelectorAll(s));

  const examId = VCE.param('exam');
  const preset = VCE.param('preset');
  $('#back').innerHTML = UI.icon('arrowLeft') + '<span>Đổi chứng chỉ</span>';

  if (!examId) { location.replace('index.html'); return; }

  const PREFS_KEY = 'vce.prefs.' + examId;
  let exam, stats, total;
  let state;

  VCE.loadExam(examId).then(init).catch(err => {
    $('#app').innerHTML = `<div class="alert alert-error">${esc(err.message)}</div><a class="btn" href="index.html">${UI.icon('arrowLeft')} Về danh sách chứng chỉ</a>`;
  });

  function defaults() {
    return {
      mode: 'practice',
      sel: 'random',
      randCount: Math.min(total, 20),
      rangeFrom: 1,
      rangeTo: Math.min(total, 50),
      list: '',
      unseenLimit: Math.min(total, 50),
      tags: [],
      timerOn: false,
      minutesPerQ: 1.5,
      timerMin: 30,
      timerManual: false,
      shuffleQ: true,
      shuffleA: false,
      instant: false,
      pass: exam.pass_score || 850,
    };
  }

  function init(e) {
    exam = e;
    total = exam.questions.length;
    stats = VCE.history.stats(examId);
    document.title = `${exam.exam_name} — Cài đặt ôn luyện`;

    $('#app').innerHTML = $('#tpl').innerHTML;
    $('#crumb-exam').textContent = exam.exam_code || exam.exam_name;
    $('#exam-name').textContent = exam.exam_name;
    $('#exam-sub').textContent = `${exam.exam_code} · ${total} câu hỏi · ${exam.questions.filter(q => q.correct.length > 1).length} câu nhiều đáp án`;
    $$('[data-icon]').forEach(el => { el.innerHTML = UI.icon(el.dataset.icon); });
    $('#start').innerHTML = UI.icon('play') + '<span>Bắt đầu</span>';

    state = Object.assign(defaults(), VCE.LS.get(PREFS_KEY, {}));
    if (preset === 'wrong' && stats.wrongNow.length) state.sel = 'wrong';
    if (state.sel === 'wrong' && !stats.wrongNow.length) state.sel = 'random';
    if (state.sel === 'unseen' && stats.seen.size >= total) state.sel = 'random';
    state.tags = (state.tags || []).filter(t => exam.tags.includes(t));

    renderResume();
    bind();
    renderHistory();
    sync();
  }

  function renderResume() {
    const s = VCE.session.get();
    if (!s || s.status !== 'running') return;
    $('#resume').innerHTML = `
      <div class="banner">
        <div class="grow"><b>Bạn còn một bài đang làm dở: ${esc(s.examName)}</b><br><small>Bắt đầu bài mới sẽ thay thế bài đó.</small></div>
        <a class="btn solid" href="exam.html">${UI.icon('resume')} Tiếp tục bài cũ</a>
      </div>`;
  }

  // ---------- Bind controls ----------
  function bind() {
    // Mode
    $$('.option-card').forEach(card => card.addEventListener('click', () => {
      state.mode = card.dataset.mode;
      if (state.mode === 'exam' && !state.timerOn) state.timerOn = true;
      sync();
    }));

    // Tabs
    $$('#sel-tabs button').forEach(b => b.addEventListener('click', () => { state.sel = b.dataset.sel; sync(); }));

    // Random
    const range = $('#rand-range');
    range.max = total;
    $('#rand-count').max = total;
    range.addEventListener('input', () => { state.randCount = +range.value; sync(); });
    $('#rand-count').addEventListener('input', e => { const v = +e.target.value; if (v >= 1) { state.randCount = Math.min(v, total); sync(true); } });
    $('#rand-count').addEventListener('blur', () => sync());
    const chipVals = [10, 20, 40, 65, 75, 80].filter(n => n < total).concat([total]);
    $('#rand-chips').innerHTML = chipVals.map(n => `<button type="button" class="chip" data-n="${n}">${n === total ? 'Tất cả (' + n + ')' : n + ' câu'}</button>`).join('');
    $$('#rand-chips .chip').forEach(c => c.addEventListener('click', () => { state.randCount = +c.dataset.n; sync(); }));

    // Range
    ['from', 'to'].forEach(k => {
      const el = $('#range-' + k);
      el.max = total;
      el.addEventListener('input', () => { state[k === 'from' ? 'rangeFrom' : 'rangeTo'] = +el.value; sync(true); });
    });

    // List
    $('#list-input').addEventListener('input', e => { state.list = e.target.value; sync(true); });

    // Wrong / unseen
    $('#wrong-info').innerHTML = stats.wrongNow.length
      ? `Có <b>${stats.wrongNow.length}</b> câu bạn trả lời sai ở lần làm gần nhất của câu đó. Luyện lại đến khi đúng hết nhé!`
      : 'Chưa có câu sai nào — hãy làm vài bài trước.';
    const unseen = total - stats.seen.size;
    $('#unseen-info').innerHTML = `Còn <b>${unseen}</b>/${total} câu bạn chưa từng làm.`;
    $('#unseen-limit').max = Math.max(unseen, 1);
    $('#unseen-limit').addEventListener('input', e => { state.unseenLimit = +e.target.value; sync(true); });

    // Tags
    if (exam.tags.length) {
      $('#tags-block').classList.remove('hidden');
      const tagCount = {};
      exam.questions.forEach(q => q.tags.forEach(t => { tagCount[t] = (tagCount[t] || 0) + 1; }));
      $('#tags').innerHTML = exam.tags.map(t => `<button type="button" class="chip" data-tag="${esc(t)}">${esc(t)} <span class="count">${tagCount[t]}</span></button>`).join('');
      $$('#tags .chip').forEach(c => c.addEventListener('click', () => {
        const t = c.dataset.tag;
        state.tags = state.tags.includes(t) ? state.tags.filter(x => x !== t) : state.tags.concat(t);
        sync();
      }));
      $('#tags-clear').addEventListener('click', () => { state.tags = []; sync(); });
    }

    // Options
    $('#timer-on').addEventListener('change', e => { state.timerOn = e.target.checked; sync(); });
    $('#timer-min').addEventListener('input', e => { state.timerMin = +e.target.value; state.timerManual = true; sync(true); });
    $('#shuffle-q').addEventListener('change', e => { state.shuffleQ = e.target.checked; sync(); });
    $('#shuffle-a').addEventListener('change', e => { state.shuffleA = e.target.checked; sync(); });
    $('#instant').addEventListener('change', e => { state.instant = e.target.checked; sync(); });
    $('#pass').addEventListener('input', e => { state.pass = +e.target.value; sync(true); });

    $('#start').addEventListener('click', start);
    $('#form').addEventListener('submit', e => { e.preventDefault(); start(); });
    $('#form').addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); start(); } });
  }

  // ---------- Selection logic ----------
  function tagFilter(q) {
    return !state.tags.length || q.tags.some(t => state.tags.includes(t));
  }

  function pickQuestions() {
    const qs = exam.questions;
    let ids = [], error = '';
    switch (state.sel) {
      case 'random': {
        const pool = qs.filter(tagFilter).map(q => q.idx);
        ids = VCE.shuffle(pool).slice(0, Math.max(1, state.randCount || 0));
        if (!pool.length) error = 'Không có câu nào thuộc chủ đề đã chọn.';
        // giữ thứ tự gốc nếu không đảo câu hỏi
        if (!state.shuffleQ) ids.sort((a, b) => a - b);
        return { ids, error, count: Math.min(pool.length, Math.max(1, state.randCount || 0)) };
      }
      case 'range': {
        let a = state.rangeFrom || 1, b = state.rangeTo || total;
        if (a < 1 || b < 1 || a > total || b > total) error = `Số câu phải nằm trong 1–${total}.`;
        a = Math.min(Math.max(a, 1), total); b = Math.min(Math.max(b, 1), total);
        if (a > b) [a, b] = [b, a];
        ids = qs.slice(a - 1, b).filter(tagFilter).map(q => q.idx);
        break;
      }
      case 'list': {
        ids = VCE.parseNumberList(state.list, total).map(n => n - 1).filter(i => tagFilter(qs[i]));
        if (!state.list.trim()) error = 'Nhập danh sách câu, vd: 1, 5, 12-20.';
        break;
      }
      case 'wrong':
        ids = stats.wrongNow.filter(i => qs[i] && tagFilter(qs[i]));
        break;
      case 'unseen': {
        const pool = qs.filter(q => !stats.seen.has(q.idx) && tagFilter(q)).map(q => q.idx);
        ids = pool.slice(0, Math.max(1, state.unseenLimit || pool.length));
        break;
      }
    }
    if (!ids.length && !error) error = 'Không có câu hỏi nào phù hợp với lựa chọn này.';
    if (state.shuffleQ) ids = VCE.shuffle(ids);
    return { ids, error, count: ids.length };
  }

  function suggestedMinutes(n) {
    return Math.max(1, Math.ceil(n * state.minutesPerQ));
  }

  // ---------- Render ----------
  // soft = đang gõ trong input, không ghi đè giá trị của chính input đó
  function sync(soft) {
    const active = document.activeElement;
    const setVal = (sel, v) => { const el = $(sel); if (!(soft && el === active)) el.value = v; };

    $$('.option-card').forEach(c => {
      const on = c.dataset.mode === state.mode;
      c.classList.toggle('checked', on);
      c.querySelector('input').checked = on;
    });

    $$('#sel-tabs button').forEach(b => {
      b.classList.toggle('active', b.dataset.sel === state.sel);
      b.setAttribute('aria-selected', b.dataset.sel === state.sel);
    });
    $('#sel-tabs [data-sel="wrong"]').disabled = !stats.wrongNow.length;
    $('#sel-tabs [data-sel="wrong"]').textContent = 'Câu đang sai' + (stats.wrongNow.length ? ` (${stats.wrongNow.length})` : '');
    $('#sel-tabs [data-sel="unseen"]').disabled = stats.seen.size >= total;
    $$('.pane').forEach(p => p.classList.toggle('active', p.dataset.pane === state.sel));

    setVal('#rand-range', state.randCount);
    setVal('#rand-count', state.randCount);
    $$('#rand-chips .chip').forEach(c => c.classList.toggle('active', +c.dataset.n === state.randCount));
    setVal('#range-from', state.rangeFrom);
    setVal('#range-to', state.rangeTo);
    setVal('#list-input', state.list);
    setVal('#unseen-limit', state.unseenLimit);
    $$('#tags .chip').forEach(c => c.classList.toggle('active', state.tags.includes(c.dataset.tag)));

    const pick = pickQuestions();
    const n = pick.count;

    if (!state.timerManual) state.timerMin = suggestedMinutes(n);
    $('#timer-on').checked = state.timerOn;
    $('#timer-sub').style.display = state.timerOn ? '' : 'none';
    setVal('#timer-min', state.timerMin);
    const timerChips = [
      { label: '1 phút/câu', v: Math.max(1, n) },
      { label: '1.5 phút/câu', v: suggestedMinutes(n) },
      { label: '2 phút/câu', v: Math.max(1, n * 2) },
    ];
    $('#timer-chips').innerHTML = timerChips.map(c => `<button type="button" class="chip ${state.timerMin === c.v ? 'active' : ''}" data-v="${c.v}">${c.label}</button>`).join('');
    $$('#timer-chips .chip').forEach(c => c.addEventListener('click', () => { state.timerMin = +c.dataset.v; state.timerManual = true; sync(); }));

    $('#shuffle-q').checked = state.shuffleQ;
    $('#shuffle-a').checked = state.shuffleA;
    $('#instant').checked = state.instant;
    $('#instant').disabled = state.mode !== 'practice';
    $('#instant-row').style.opacity = state.mode === 'practice' ? 1 : .5;
    setVal('#pass', state.pass);

    // Summary
    $('#sum-exam').textContent = exam.exam_name;
    $('#sum-count').textContent = n;
    $('#sum-mode').textContent = state.mode === 'exam' ? 'Thi thử' : 'Luyện tập';
    $('#sum-time').textContent = state.timerOn ? VCE.fmtDuration(state.timerMin * 60) : 'Không giới hạn';
    const multi = pick.ids.filter(i => exam.questions[i].correct.length > 1).length;
    $('#sum-multi').textContent = state.sel === 'random' ? '~' + Math.round(n * exam.questions.filter(q => q.correct.length > 1).length / total) : multi;
    $('#sum-pass').textContent = state.pass + ' / 1000';
    const passBad = !(state.pass >= 100 && state.pass <= 1000);
    const timerBad = state.timerOn && !(state.timerMin >= 1);
    const err = pick.error || (passBad ? 'Điểm đạt phải trong khoảng 100–1000.' : '') || (timerBad ? 'Thời gian phải ít nhất 1 phút.' : '');
    $('#sum-warn').textContent = err;
    $('#start').disabled = !!err || !n;
    $('#start span').textContent = state.mode === 'exam' ? `Bắt đầu thi thử (${n} câu)` : `Bắt đầu luyện tập (${n} câu)`;

    VCE.LS.set(PREFS_KEY, state);
    return pick;
  }

  function renderHistory() {
    const list = VCE.history.forExam(examId);
    if (!list.length) {
      $('#history').innerHTML = '<li class="muted" style="font-size:13px">Chưa có lần làm nào.</li>';
      $('#history-clear').style.display = 'none';
      return;
    }
    $('#history').innerHTML = list.slice(0, 8).map(a => `
      <li>
        <span class="score ${a.passed ? '' : ''}" style="color:${a.passed ? 'var(--success)' : 'var(--danger)'}">${a.score}</span>
        <span class="meta">${a.mode === 'exam' ? 'Thi thử' : 'Luyện tập'} · ${a.correct}/${a.total} đúng<br>${VCE.fmtDate(a.date)}</span>
        <a class="btn btn-ghost" style="padding:4px 10px" href="result.html?attempt=${encodeURIComponent(a.id)}">Xem</a>
      </li>`).join('');
    $('#history-clear').onclick = () => UI.modal({
      title: 'Xoá lịch sử làm bài?',
      body: '<p>Toàn bộ lịch sử, thống kê câu sai/chưa làm của đề này sẽ bị xoá.</p>',
      actions: [{ label: 'Huỷ' }, { label: 'Xoá lịch sử', cls: 'btn-primary', onClick: () => { VCE.history.clear(examId); location.reload(); } }],
    });
  }

  // ---------- Start ----------
  function start() {
    const pick = sync();
    if (pick.error || !pick.ids.length) return;
    const go = () => {
      const order = {};
      pick.ids.forEach(i => {
        const keys = exam.questions[i].options.map(o => o.key);
        order[i] = state.shuffleA ? VCE.shuffle(keys) : keys;
      });
      const timeLimit = state.timerOn ? Math.round(state.timerMin * 60) : 0;
      VCE.session.save({
        id: 'a' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
        examId,
        examCode: exam.exam_code,
        examName: exam.exam_name,
        mode: state.mode,
        instant: state.mode === 'practice' && state.instant,
        qids: pick.ids,
        order,
        answers: {},
        flags: [],
        seen: [],
        revealed: [],
        cur: 0,
        view: 'question',
        reviewList: null,
        timeLimit,
        remaining: timeLimit,
        elapsed: 0,
        passScore: state.pass,
        startedAt: Date.now(),
        status: 'running',
      });
      location.href = 'exam.html';
    };
    const s = VCE.session.get();
    if (s && s.status === 'running') {
      UI.modal({
        title: 'Thay thế bài đang làm?',
        body: `<p>Bài <b>${esc(s.examName)}</b> đang làm dở sẽ bị huỷ.</p>`,
        actions: [{ label: 'Huỷ' }, { label: 'Bắt đầu bài mới', cls: 'btn-primary', onClick: go }],
      });
    } else go();
  }
})();
