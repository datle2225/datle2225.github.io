/*
 * exam.js — trình làm bài mô phỏng Pearson VUE.
 *
 * Hai chế độ hoạt động:
 *   - Bài đang làm   : exam.html               (đọc VCE.session)
 *   - Xem lại bài cũ : exam.html?attempt=ID&q=N (đọc lịch sử, chỉ đọc, hiện đáp án)
 *
 * Màn hình:
 *   view = 'question' : câu hỏi + đáp án
 *   view = 'review'   : Review Screen (danh sách câu, Incomplete / Unseen, flag)
 */
(async function () {
  'use strict';
  const { esc } = VCE;
  const $ = s => document.querySelector(s);
  const content = $('#pv-content');
  const main = $('#pv-main');

  PV.applyZoom(0);
  document.querySelectorAll('[data-zoom]').forEach(b => b.addEventListener('click', () => PV.applyZoom(+b.dataset.zoom)));

  // ---------- Load state ----------
  const attemptId = VCE.param('attempt');
  const readOnly = !!attemptId;
  let S;
  if (readOnly) {
    const a = VCE.history.find(attemptId);
    if (!a) return fatal('This attempt could not be found in your history.', 'index.html', 'Back to certificates');
    S = Object.assign({}, a, { cur: 0, view: 'question', reviewList: null });
    const q = parseInt(VCE.param('q'), 10);
    if (q >= 0 && q < S.qids.length) S.cur = q;
    if (VCE.param('view') === 'review') S.view = 'review';
  } else {
    S = VCE.session.get();
    if (!S || S.status !== 'running') return fatal('There is no exam in progress.', 'index.html', 'Choose a certificate');
    S.seen = S.seen || []; S.flags = S.flags || []; S.revealed = S.revealed || []; S.answers = S.answers || {};
  }

  let exam;
  try { exam = await VCE.loadExam(S.examId); } catch (e) { return fatal(e.message, 'index.html', 'Back to certificates'); }
  const byIdx = {};
  exam.questions.forEach(q => { byIdx[q.idx] = q; });
  S.qids = S.qids.filter(id => byIdx[id]);
  if (!S.qids.length) return fatal('This exam contains no questions.', 'index.html', 'Back');
  S.cur = Math.min(S.cur || 0, S.qids.length - 1);

  document.title = `${S.examName} — ${readOnly ? 'Answer Review' : 'Exam'}`;
  $('#pv-title').textContent = S.examCode && !S.examName.includes(S.examCode) ? `${S.examCode}: ${S.examName}` : S.examName;

  // ---------- Helpers ----------
  const total = S.qids.length;
  const qid = pos => S.qids[pos];
  const question = pos => byIdx[qid(pos)];
  const chosen = pos => S.answers[qid(pos)] || [];
  const isFlagged = pos => S.flags.includes(qid(pos));
  const isSeen = pos => S.seen.includes(qid(pos));
  const isComplete = pos => chosen(pos).length === question(pos).correct.length;
  const isRight = pos => VCE.isCorrect(question(pos), chosen(pos));
  const isRevealed = pos => readOnly || S.revealed.includes(qid(pos));
  const orderOf = pos => {
    const q = question(pos);
    const keys = (S.order && S.order[qid(pos)]) || q.options.map(o => o.key);
    return keys.map(k => q.options.find(o => o.key === k)).filter(Boolean);
  };
  const letterOf = (pos, key) => String.fromCharCode(65 + orderOf(pos).findIndex(o => o.key === key));
  let finished = false;
  const save = () => { if (!readOnly && !finished) VCE.session.save(S); };

  function fatal(msg, href, label) {
    $('#pv-title').textContent = 'Exam';
    $('#pv-toolbar').classList.add('hidden');
    content.innerHTML = `<div class="pv-error"><p>${esc(msg)}</p><p><a href="${href}">${esc(label)}</a></p></div>`;
    $('#pv-nav-right').innerHTML = PV.navBtn({ id: 'nav-home', label: label, icon: 'home' });
    $('#nav-home').onclick = () => { location.href = href; };
  }

  // ---------- Toolbar ----------
  const modeTag = $('#pv-mode');
  if (readOnly) { modeTag.textContent = 'Answer Review'; modeTag.className = 'pv-mode-tag review'; }
  else if (S.mode === 'practice') { modeTag.textContent = 'Practice Mode'; modeTag.className = 'pv-mode-tag practice'; }
  else { modeTag.textContent = 'Exam Simulation'; }

  const pauseBtn = $('#pv-pause');
  if (readOnly) {
    pauseBtn.innerHTML = PV.ICON.prev + '<span>Score Report</span>';
    pauseBtn.onclick = () => { location.href = 'result.html?attempt=' + encodeURIComponent(S.id); };
  } else {
    pauseBtn.innerHTML = PV.ICON.pause + '<span>Tạm dừng<span class="lbl-long"> &amp; thoát</span></span>';
    pauseBtn.title = 'Lưu tiến độ, dừng đồng hồ và quay lại danh sách. Có thể tiếp tục sau.';
    pauseBtn.onclick = () => { save(); location.href = 'setup.html?exam=' + encodeURIComponent(S.examId); };
  }

  const flagBtn = $('#pv-flag');
  flagBtn.setAttribute('aria-keyshortcuts', 'Alt+F');
  flagBtn.dataset.key = 'F';
  flagBtn.addEventListener('click', () => { if (!readOnly && S.view === 'question') toggleFlag(S.cur); });

  function toggleFlag(pos) {
    const id = qid(pos);
    const i = S.flags.indexOf(id);
    if (i >= 0) S.flags.splice(i, 1); else S.flags.push(id);
    save();
    render();
  }

  // ---------- Timer ----------
  const timerEl = $('#pv-timer');
  let timerHidden = false;
  timerEl.addEventListener('click', () => { timerHidden = !timerHidden; renderTimer(); });
  function renderTimer() {
    if (readOnly) {
      timerEl.innerHTML = `${PV.ICON.clock}<span>Time Used:</span><b>${VCE.fmtTime(S.elapsed || 0)}</b>`;
      return;
    }
    const limited = S.timeLimit > 0;
    const val = limited ? S.remaining : S.elapsed;
    timerEl.innerHTML = `${PV.ICON.clock}<span>${limited ? 'Time Remaining:' : 'Time Elapsed:'}</span><b>${timerHidden ? '••:••:••' : VCE.fmtTime(val)}</b>`;
    timerEl.classList.toggle('low', limited && S.remaining <= 300);
  }
  let ticking = null;
  if (!readOnly) {
    ticking = setInterval(() => {
      S.elapsed = (S.elapsed || 0) + 1;
      if (S.timeLimit > 0) {
        S.remaining = Math.max(0, (S.remaining == null ? S.timeLimit : S.remaining) - 1);
        if (S.remaining === 300) PV.dialog({ title: 'Time Warning', icon: 'warn', html: '<p>You have 5 minutes remaining.</p>' });
        if (S.remaining <= 0) { save(); renderTimer(); return timeUp(); }
      }
      save();
      renderTimer();
    }, 1000);
  }

  async function timeUp() {
    clearInterval(ticking);
    await PV.dialog({ title: 'Time Expired', icon: 'warn', html: '<p>The time allotted for this exam has expired.</p><p>Click OK to see your score report.</p>' });
    finish();
  }

  // ---------- Navigation ----------
  function goTo(pos, keepList) {
    if (!keepList) S.reviewList = null;
    S.cur = pos;
    S.view = 'question';
    save();
    render(true);
  }
  function showReviewScreen() {
    S.view = 'review';
    S.reviewList = null;
    save();
    render(true);
  }
  function listNav() {
    const list = S.reviewList || null;
    if (!list) return { prev: S.cur > 0 ? S.cur - 1 : null, next: S.cur < total - 1 ? S.cur + 1 : 'end' };
    const i = list.indexOf(S.cur);
    return { prev: i > 0 ? list[i - 1] : null, next: i >= 0 && i < list.length - 1 ? list[i + 1] : 'end' };
  }
  function next() {
    const n = listNav().next;
    if (n === 'end') showReviewScreen(); else goTo(n, true);
  }
  function prev() {
    const p = listNav().prev;
    if (p != null) goTo(p, true);
  }
  async function reviewSubset(kind) {
    let list = [];
    for (let i = 0; i < total; i++) {
      if (kind === 'all') list.push(i);
      else if (kind === 'incomplete' && !isComplete(i)) list.push(i);
      else if (kind === 'flagged' && isFlagged(i)) list.push(i);
      else if (kind === 'incorrect' && !isRight(i)) list.push(i);
    }
    if (!list.length) {
      const what = { incomplete: 'incomplete', flagged: 'flagged', incorrect: 'incorrect' }[kind];
      await PV.dialog({ title: 'Review', html: `<p>There are no ${what} questions to review.</p>` });
      return;
    }
    S.reviewList = list;
    goTo(list[0], true);
  }

  // ---------- Answering ----------
  async function choose(pos, key) {
    if (readOnly) return;
    const q = question(pos);
    const id = qid(pos);
    let cur = (S.answers[id] || []).slice();
    if (q.correct.length === 1) {
      cur = [key];
    } else if (cur.includes(key)) {
      cur = cur.filter(k => k !== key);
    } else {
      if (cur.length >= q.correct.length) {
        renderOptions();
        await PV.dialog({
          title: 'Too Many Responses', icon: 'warn',
          html: `<p>You have selected too many responses. This question requires ${PV.choiceWord(q.correct.length)} (${q.correct.length}) responses.</p><p>Deselect a response before selecting another one.</p>`,
        });
        return;
      }
      cur.push(key);
    }
    if (cur.length) S.answers[id] = cur; else delete S.answers[id];
    if (S.mode === 'practice' && S.instant && cur.length === q.correct.length && !S.revealed.includes(id)) S.revealed.push(id);
    save();
    renderOptions();
  }

  function toggleReveal() {
    if (readOnly || S.mode !== 'practice') return;
    const id = qid(S.cur);
    const i = S.revealed.indexOf(id);
    if (i >= 0) S.revealed.splice(i, 1); else S.revealed.push(id);
    save();
    render();
  }

  // ---------- Finish ----------
  async function confirmEnd() {
    const incomplete = S.qids.filter((_, i) => !isComplete(i)).length;
    const unseen = S.qids.filter((_, i) => !isSeen(i)).length;
    const parts = [];
    if (incomplete) parts.push(`<p><b>You have ${incomplete} incomplete question${incomplete > 1 ? 's' : ''}${unseen ? ` (${unseen} unseen)` : ''}.</b></p>`);
    const ok = await PV.dialog({
      title: 'End Review', icon: 'warn',
      html: parts.join('') + '<p>You have chosen to end the review. If you click <b>Yes</b>, your exam will be scored and you will NOT be able to return to the questions or change your answers.</p><p>Are you sure you want to end the review?</p>',
      buttons: [{ label: 'Yes', value: true, primary: true }, { label: 'No', value: false }],
    });
    if (ok) finish();
  }

  function finish() {
    if (finished) return;
    clearInterval(ticking);
    finished = true;
    const g = VCE.grade(exam, S);
    const attempt = {
      id: S.id,
      examId: S.examId,
      examCode: S.examCode,
      examName: S.examName,
      mode: S.mode,
      date: Date.now(),
      startedAt: S.startedAt,
      elapsed: S.elapsed || 0,
      timeLimit: S.timeLimit || 0,
      qids: S.qids,
      order: S.order,
      answers: S.answers,
      flags: S.flags,
      passScore: S.passScore,
      instant: S.instant,
      correct: g.correct,
      answered: g.answered,
      total: g.total,
      score: g.score,
      passed: g.passed,
      wrong: g.wrong,
      tagStats: g.tagStats,
    };
    VCE.history.add(attempt);
    VCE.session.clear();
    location.replace('result.html?attempt=' + encodeURIComponent(attempt.id) + '&new=1');
  }

  // ---------- Rendering ----------
  function render(scrollTop) {
    renderTimer();
    if (S.view === 'review') renderReview(); else renderQuestion();
    if (scrollTop) { main.scrollTop = 0; main.focus({ preventScroll: true }); }
  }

  function renderQuestion() {
    const pos = S.cur;
    const q = question(pos);
    if (!readOnly && !isSeen(pos)) { S.seen.push(qid(pos)); save(); }

    $('#pv-counter').innerHTML = `${PV.ICON.doc}<b>${pos + 1}</b>&nbsp;of&nbsp;<b>${total}</b>`;
    flagBtn.classList.remove('hidden');
    flagBtn.disabled = readOnly;
    flagBtn.setAttribute('aria-pressed', isFlagged(pos));
    flagBtn.innerHTML = `<span class="box"></span>${PV.ICON.flag}<span><u>F</u>lag for Review</span>`;

    const needs = q.correct.length;
    const hasChooseHint = /choose\s+(two|three|four|five|\d)|select\s+(two|three|four|five|\d)/i.test(q.text);
    content.innerHTML = `
      <div class="pv-question">
        <div class="pv-qhead">
          <span>${esc(q.number)}</span>
          ${isFlagged(pos) ? `<span class="flagged">${PV.ICON.flag}Flagged</span>` : ''}
          ${S.reviewList ? `<span>· Reviewing ${S.reviewList.indexOf(pos) + 1} of ${S.reviewList.length}</span>` : ''}
        </div>
        <div class="pv-stem">${PV.rich(q.text)}</div>
        ${needs > 1 && !hasChooseHint ? `<div class="pv-instr">(Choose ${PV.choiceWord(needs)}.)</div>` : ''}
        <fieldset class="pv-options" id="pv-options" role="${needs > 1 ? 'group' : 'radiogroup'}" aria-label="Answers"></fieldset>
        <div id="pv-feedback"></div>
      </div>`;
    renderOptions();
    renderQuestionNav();
  }

  function renderOptions() {
    const pos = S.cur;
    const q = question(pos);
    const box = $('#pv-options');
    if (!box) return;
    const picked = chosen(pos);
    const reveal = isRevealed(pos);
    const type = q.correct.length > 1 ? 'checkbox' : 'radio';
    box.classList.toggle('locked', readOnly);
    box.innerHTML = orderOf(pos).map((o, i) => {
      const sel = picked.includes(o.key);
      const right = q.correct.includes(o.key);
      let cls = sel ? 'selected' : '';
      let mark = '';
      if (reveal && right) { cls += ' is-correct'; mark = '<span class="mark">Correct answer</span>'; }
      else if (reveal && sel && !right) { cls += ' is-wrong'; mark = '<span class="mark">Your answer</span>'; }
      const letter = String.fromCharCode(65 + i);
      return `
        <label class="pv-option ${cls}">
          <input type="${type}" name="pv-answer" value="${esc(o.key)}" ${sel ? 'checked' : ''} ${readOnly ? 'disabled' : ''}>
          <span class="key">${letter}.</span>
          <span class="txt">${PV.rich(o.text)}</span>
          ${mark}
        </label>`;
    }).join('');
    box.querySelectorAll('input').forEach(inp => {
      inp.addEventListener('click', e => {
        e.preventDefault();
        choose(pos, inp.value);
      });
    });

    // feedback & giải thích
    const fb = $('#pv-feedback');
    if (reveal) {
      const answered = picked.length > 0;
      const ok = VCE.isCorrect(q, picked);
      const correctLetters = q.correct.map(k => letterOf(pos, k)).sort().join(', ');
      const verdict = !answered
        ? `<div class="pv-verdict none">Not answered. Correct answer: ${correctLetters}</div>`
        : ok ? `<div class="pv-verdict ok">✔ Correct</div>`
          : `<div class="pv-verdict bad">✘ Incorrect — correct answer: ${correctLetters}</div>`;
      const expl = String(q.explanation || '').replace(/^Explanation\/Reference:\s*/i, '').trim();
      fb.innerHTML = verdict + `
        <div class="pv-explain">
          <h4>Explanation</h4>
          <div class="body">${expl ? PV.rich(expl) : '<i>No explanation available for this question.</i>'}</div>
          ${q.tags.length ? `<div class="tags">${q.tags.map(t => `<span>${esc(t)}</span>`).join('')}</div>` : ''}
        </div>`;
    } else fb.innerHTML = '';
    // nút Show Answer có thể đổi nhãn khi chấm ngay
    const sa = $('#nav-show');
    if (sa) sa.querySelector('span').innerHTML = reveal ? '<u>H</u>ide Answer' : '<u>S</u>how Answer';
    if (sa) sa.dataset.key = reveal ? 'H' : 'S';
  }

  function renderQuestionNav() {
    const nav = listNav();
    const left = [];
    if (readOnly) {
      left.push(PV.navBtn({ id: 'nav-report', label: 'Score &Report', icon: 'list' }));
    } else if (S.mode === 'practice') {
      left.push(PV.navBtn({ id: 'nav-show', label: isRevealed(S.cur) ? '&Hide Answer' : '&Show Answer', icon: 'eye' }));
    }
    $('#pv-nav-left').innerHTML = left.join('');
    $('#pv-nav-right').innerHTML = [
      PV.navBtn({ id: 'nav-prev', label: '&Previous', icon: 'prev', disabled: nav.prev == null }),
      PV.navBtn({ id: 'nav-next', label: '&Next', icon: 'next', iconRight: true, title: nav.next === 'end' ? 'Go to the Review Screen' : '' }),
      PV.navBtn({ id: 'nav-review', label: 'Re&view Screen', icon: 'grid', longLabel: true, title: 'Review Screen (Alt+V)' }),
    ].join('');
    $('#nav-prev').onclick = prev;
    $('#nav-next').onclick = next;
    $('#nav-review').onclick = showReviewScreen;
    if ($('#nav-show')) $('#nav-show').onclick = toggleReveal;
    if ($('#nav-report')) $('#nav-report').onclick = () => { location.href = 'result.html?attempt=' + encodeURIComponent(S.id); };
  }

  function renderReview() {
    $('#pv-counter').innerHTML = `${PV.ICON.doc}<b>Review Screen</b>`;
    flagBtn.classList.add('hidden');

    const incomplete = S.qids.filter((_, i) => !isComplete(i)).length;
    const unseen = S.qids.filter((_, i) => !isSeen(i)).length;
    const flagged = S.flags.filter(id => S.qids.includes(id)).length;
    const incorrect = readOnly ? S.qids.filter((_, i) => !isRight(i)).length : 0;

    const items = S.qids.map((id, i) => {
      let status = '', cls = '';
      if (readOnly) {
        if (isRight(i)) { status = 'Correct'; cls = 'ok'; }
        else if (!chosen(i).length) { status = 'Not answered'; cls = 'bad'; }
        else { status = 'Incorrect'; cls = 'bad'; }
      } else if (!isSeen(i)) { status = 'Unseen'; cls = 'unseen'; }
      else if (!isComplete(i)) { status = 'Incomplete'; }
      return `
        <div class="pv-review-item ${isFlagged(i) ? 'flagged' : ''} ${i === S.cur ? 'current' : ''}">
          <button type="button" class="flagcell" data-flag="${i}" ${readOnly ? 'disabled' : ''} title="${isFlagged(i) ? 'Flagged for review — click to remove the flag' : 'Click to flag for review'}" aria-label="Flag question ${i + 1}" aria-pressed="${isFlagged(i)}">${PV.ICON.flag}</button>
          <button type="button" class="qlink" data-go="${i}">Question ${i + 1}</button>
          <span class="status ${cls}">${status}</span>
        </div>`;
    }).join('');

    const intro = readOnly
      ? `<p>Below is a summary of your answers. You can review your questions in three (3) different ways.</p>
         <p>The buttons in the lower right-hand corner correspond to these choices:</p>
         <ol><li>Review all of your questions and answers.</li><li>Review questions that you answered incorrectly.</li><li>Review questions that you flagged for review.</li></ol>
         <p>You may also click on a question number to link directly to its location in the exam.</p>`
      : `<p>Below is a summary of your answers. You can review your questions in three (3) different ways.</p>
         <p>The buttons in the lower right-hand corner correspond to these choices:</p>
         <ol><li>Review all of your questions and answers.</li><li>Review questions that are incomplete.</li><li>Review questions that are flagged for review. (Click the flag icon to change the flag for review status.)</li></ol>
         <p>You may also click on a question number to link directly to its location in the exam.</p>`;

    content.innerHTML = `
      <div class="pv-review">
        <h2>Review Screen</h2>
        <div class="instructions">${intro}</div>
        <div class="pv-section-head">
          <span>Section 1 — ${esc(S.examName)}</span>
          <span class="counts">
            <span>Questions: ${total}</span>
            ${readOnly ? `<span>Incorrect: ${incorrect}</span>` : `<span>Incomplete: ${incomplete}</span><span>Unseen: ${unseen}</span>`}
            <span>Flagged: ${flagged}</span>
          </span>
        </div>
        <div class="pv-review-grid">${items}</div>
      </div>`;

    content.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => goTo(+b.dataset.go)));
    content.querySelectorAll('[data-flag]').forEach(b => b.addEventListener('click', () => toggleFlag(+b.dataset.flag)));

    $('#pv-nav-left').innerHTML = readOnly ? PV.navBtn({ id: 'nav-report', label: 'Score &Report', icon: 'list' }) : '';
    $('#pv-nav-right').innerHTML = [
      PV.navBtn({ id: 'rv-all', label: 'Review &All', icon: 'list' }),
      readOnly
        ? PV.navBtn({ id: 'rv-incorrect', label: 'Review &Incorrect', icon: 'warn', disabled: !incorrect })
        : PV.navBtn({ id: 'rv-incomplete', label: 'Review &Incomplete', icon: 'help', disabled: !incomplete }),
      PV.navBtn({ id: 'rv-flagged', label: 'Review F&lagged', icon: 'flag', disabled: !flagged }),
      readOnly ? '' : PV.navBtn({ id: 'rv-end', label: '&End Review', icon: 'stop' }),
    ].join('');
    $('#rv-all').onclick = () => reviewSubset('all');
    if ($('#rv-incomplete')) $('#rv-incomplete').onclick = () => reviewSubset('incomplete');
    if ($('#rv-incorrect')) $('#rv-incorrect').onclick = () => reviewSubset('incorrect');
    $('#rv-flagged').onclick = () => reviewSubset('flagged');
    if ($('#rv-end')) $('#rv-end').onclick = confirmEnd;
    if ($('#nav-report')) $('#nav-report').onclick = () => { location.href = 'result.html?attempt=' + encodeURIComponent(S.id); };
  }

  // ---------- Keyboard ----------
  document.addEventListener('keydown', e => {
    if (document.querySelector('.pv-dialog-backdrop')) return;
    if (e.altKey && !e.ctrlKey && !e.metaKey && e.key && e.key.length === 1) {
      const k = (e.code && e.code.startsWith('Key') ? e.code.slice(3) : e.key).toUpperCase();
      const btn = Array.from(document.querySelectorAll('[data-key]')).find(b => b.dataset.key === k && !b.disabled && b.offsetParent !== null);
      if (btn) { e.preventDefault(); btn.click(); }
      return;
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const tag = (e.target.tagName || '').toLowerCase();
    if (tag === 'input' && e.target.type !== 'radio' && e.target.type !== 'checkbox') return;
    if (S.view !== 'question') return;
    if (e.key === 'ArrowRight' && tag !== 'input') { e.preventDefault(); next(); return; }
    if (e.key === 'ArrowLeft' && tag !== 'input') { e.preventDefault(); prev(); return; }
    if (readOnly) return;
    const opts = orderOf(S.cur);
    let idx = -1;
    if (/^[a-h]$/i.test(e.key)) idx = e.key.toUpperCase().charCodeAt(0) - 65;
    else if (/^[1-9]$/.test(e.key)) idx = +e.key - 1;
    if (idx >= 0 && idx < opts.length) { e.preventDefault(); choose(S.cur, opts[idx].key); }
  });

  if (!readOnly) window.addEventListener('beforeunload', save);

  render(true);
})();
