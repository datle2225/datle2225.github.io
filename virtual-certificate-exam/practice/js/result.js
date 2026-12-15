/* result.js — báo cáo điểm (Score Report) sau khi kết thúc bài */
(async function () {
  'use strict';
  const { esc } = VCE;
  const $ = s => document.querySelector(s);
  const content = $('#pv-content');
  PV.applyZoom(0);
  document.querySelectorAll('[data-zoom]').forEach(b => b.addEventListener('click', () => PV.applyZoom(+b.dataset.zoom)));
  $('#pv-print').onclick = () => window.print();

  const a = VCE.history.find(VCE.param('attempt'));
  if (!a) {
    content.innerHTML = '<div class="pv-error"><p>Không tìm thấy kết quả này trong lịch sử.</p><p><a href="index.html">Về danh sách chứng chỉ</a></p></div>';
    return;
  }
  let exam;
  try { exam = await VCE.loadExam(a.examId); } catch (e) {
    content.innerHTML = `<div class="pv-error"><p>${esc(e.message)}</p><p><a href="index.html">Về danh sách chứng chỉ</a></p></div>`;
    return;
  }
  const byIdx = {};
  exam.questions.forEach(q => { byIdx[q.idx] = q; });

  document.title = `Score Report — ${a.examName}`;
  $('#pv-title').textContent = a.examName;
  $('#pv-date').textContent = VCE.fmtDate(a.date);

  const orderOf = qid => (a.order && a.order[qid]) || byIdx[qid].options.map(o => o.key);
  const letters = (qid, keys) => keys.map(k => String.fromCharCode(65 + orderOf(qid).indexOf(k))).sort().join(', ');

  let filter = 'all';
  const rows = a.qids.map((qid, pos) => {
    const q = byIdx[qid];
    const ans = a.answers[qid] || [];
    const ok = VCE.isCorrect(q, ans);
    return { pos, qid, q, ans, ok, answered: ans.length > 0, flagged: (a.flags || []).includes(qid) };
  }).filter(r => r.q);

  const counts = {
    all: rows.length,
    wrong: rows.filter(r => !r.ok).length,
    right: rows.filter(r => r.ok).length,
    unanswered: rows.filter(r => !r.answered).length,
    flagged: rows.filter(r => r.flagged).length,
  };

  function render() {
    const pct = Math.min(100, a.score / 10);
    const passPct = a.passScore / 10;
    const tagRows = Object.keys(a.tagStats || {}).sort().map(t => {
      const s = a.tagStats[t];
      const p = Math.round(s.correct / s.total * 100);
      return `<tr><td>${esc(t)}</td><td>${s.correct}/${s.total}</td><td style="width:40%"><div class="bar"><div style="width:${p}%;background:${p >= passPct ? 'var(--pv-correct)' : 'var(--pv-wrong)'}"></div></div></td><td>${p}%</td></tr>`;
    }).join('');

    const visible = rows.filter(r =>
      filter === 'all' || (filter === 'wrong' && !r.ok) || (filter === 'right' && r.ok) ||
      (filter === 'unanswered' && !r.answered) || (filter === 'flagged' && r.flagged));
    const tableRows = visible.map(r => `
      <tr class="rowlink" data-pos="${r.pos}" tabindex="0">
        <td>${r.pos + 1}</td>
        <td class="hide-sm">${esc(r.q.number)}</td>
        <td><div class="q-preview">${esc(r.q.text)}</div></td>
        <td>${r.answered ? letters(r.qid, r.ans) : '<span class="na">—</span>'}</td>
        <td>${letters(r.qid, r.q.correct)}</td>
        <td>${r.ok ? '<span class="ok">Correct</span>' : r.answered ? '<span class="bad">Incorrect</span>' : '<span class="bad">Not answered</span>'}${r.flagged ? ' <span title="Flagged" style="color:var(--pv-flag)">⚑</span>' : ''}</td>
      </tr>`).join('');

    const filterBtn = (k, label) => `<button type="button" data-filter="${k}" class="${filter === k ? 'active' : ''}" ${counts[k] ? '' : 'disabled'}>${label} (${counts[k]})</button>`;

    content.innerHTML = `
      <div class="pv-report">
        <h2>Candidate Score Report</h2>
        <div class="sub">${esc(a.examCode)}${a.examCode ? ' · ' : ''}${a.mode === 'exam' ? 'Exam Simulation' : 'Practice Mode'}</div>

        <div class="pv-box">
          <div class="title">Result</div>
          <div class="inner">
            <table class="pv-kv">
              <tr><th>Exam</th><td>${esc(a.examName)}</td></tr>
              <tr><th>Date</th><td>${VCE.fmtDate(a.date)}</td></tr>
              <tr><th>Time used</th><td>${VCE.fmtTime(a.elapsed)}${a.timeLimit ? ' / ' + VCE.fmtTime(a.timeLimit) : ''}</td></tr>
              <tr><th>Questions</th><td>${a.total} · answered ${a.answered} · correct ${a.correct}</td></tr>
              <tr><th>Your score</th><td><b style="font-size:18px">${a.score}</b> (scale 0–1000)</td></tr>
              <tr><th>Passing score</th><td>${a.passScore}</td></tr>
              <tr><th>Grade</th><td><span class="pv-grade ${a.passed ? 'pass' : 'fail'}">${a.passed ? 'PASS' : 'FAIL'}</span></td></tr>
            </table>
            <div class="pv-scorebar" aria-hidden="true">
              <div class="fill ${a.passed ? 'pass' : 'fail'}" style="width:${pct}%"></div>
              <div class="passline" style="left:${passPct}%"><span>Pass ${a.passScore}</span></div>
              <div class="val">${a.score} / 1000</div>
            </div>
          </div>
        </div>

        ${tagRows ? `
        <div class="pv-box">
          <div class="title">Section-level performance (by topic)</div>
          <div class="inner" style="padding:0">
            <table class="pv-table"><thead><tr><th>Topic</th><th>Correct</th><th>Performance</th><th>%</th></tr></thead><tbody>${tagRows}</tbody></table>
          </div>
        </div>` : ''}

        <div class="pv-box">
          <div class="title">
            <span>Item review — click a row to see the question, your answer and the explanation</span>
            <span class="pv-filter">${filterBtn('all', 'All')}${filterBtn('wrong', 'Incorrect')}${filterBtn('right', 'Correct')}${filterBtn('unanswered', 'Not answered')}${filterBtn('flagged', 'Flagged')}</span>
          </div>
          <div class="inner" style="padding:0;overflow-x:auto">
            <table class="pv-table">
              <thead><tr><th>#</th><th class="hide-sm">Item</th><th>Question</th><th>Your answer</th><th>Correct</th><th>Result</th></tr></thead>
              <tbody>${tableRows || '<tr><td colspan="6" class="na">No items.</td></tr>'}</tbody>
            </table>
          </div>
        </div>
      </div>`;

    content.querySelectorAll('[data-filter]').forEach(b => b.onclick = () => { filter = b.dataset.filter; render(); });
    content.querySelectorAll('tr[data-pos]').forEach(tr => {
      const open = () => { location.href = `exam.html?attempt=${encodeURIComponent(a.id)}&q=${tr.dataset.pos}`; };
      tr.onclick = open;
      tr.onkeydown = e => { if (e.key === 'Enter') open(); };
    });
  }

  // ---------- Retake ----------
  function retake(qids) {
    const s = VCE.session.get();
    if (s && s.status === 'running' && !confirm('Bạn đang có một bài làm dở. Bắt đầu bài mới sẽ huỷ bài đó?')) return;
    // lần trước có đảo đáp án không? có thì đảo lại, không thì giữ thứ tự gốc
    const original = id => byIdx[id].options.map(o => o.key);
    const shuffled = !!a.order && a.qids.some(id => a.order[id] && a.order[id].join() !== original(id).join());
    const order = {};
    qids.forEach(id => { order[id] = shuffled ? VCE.shuffle(original(id)) : original(id); });
    const timeLimit = a.timeLimit ? Math.max(60, Math.round(a.timeLimit * qids.length / a.total)) : 0;
    VCE.session.save({
      id: 'a' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      examId: a.examId, examCode: a.examCode, examName: a.examName,
      mode: a.mode, instant: a.instant, qids: VCE.shuffle(qids), order,
      answers: {}, flags: [], seen: [], revealed: [], cur: 0, view: 'question', reviewList: null,
      timeLimit, remaining: timeLimit, elapsed: 0, passScore: a.passScore, startedAt: Date.now(), status: 'running',
    });
    location.href = 'exam.html';
  }

  const wrongIds = rows.filter(r => !r.ok).map(r => r.qid);
  $('#pv-nav-left').innerHTML = [
    PV.navBtn({ id: 'nav-home', label: '&Danh sách chứng chỉ', icon: 'home', longLabel: true }),
    PV.navBtn({ id: 'nav-setup', label: 'Cài đặ&t mới', icon: 'settings' }),
  ].join('');
  $('#pv-nav-right').innerHTML = [
    PV.navBtn({ id: 'nav-review', label: 'Re&view Answers', icon: 'grid' }),
    PV.navBtn({ id: 'nav-wrong', label: `Làm lại câu &sai (${wrongIds.length})`, icon: 'redo', disabled: !wrongIds.length }),
    PV.navBtn({ id: 'nav-again', label: 'Làm lại toàn &bộ', icon: 'redo', longLabel: true }),
  ].join('');
  $('#nav-home').onclick = () => { location.href = 'index.html'; };
  $('#nav-setup').onclick = () => { location.href = 'setup.html?exam=' + encodeURIComponent(a.examId); };
  $('#nav-review').onclick = () => { location.href = `exam.html?attempt=${encodeURIComponent(a.id)}&view=review`; };
  $('#nav-wrong').onclick = () => retake(wrongIds);
  $('#nav-again').onclick = () => retake(a.qids.slice());

  document.addEventListener('keydown', e => {
    if (!e.altKey || e.ctrlKey || e.metaKey) return;
    const k = (e.code && e.code.startsWith('Key') ? e.code.slice(3) : e.key).toUpperCase();
    const btn = Array.from(document.querySelectorAll('[data-key]')).find(b => b.dataset.key === k && !b.disabled);
    if (btn) { e.preventDefault(); btn.click(); }
  });

  render();
})();
