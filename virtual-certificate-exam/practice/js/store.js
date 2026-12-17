/*
 * store.js — lớp dữ liệu dùng chung cho mọi trang trong /practice.
 *
 * Nguồn đề thi (cùng định dạng JSON với thư mục /exams ở root):
 *   1. local  : đọc manifest data/exams.json rồi fetch ../exams/<file>.json
 *               (cần chạy qua web server, ví dụ `python3 -m http.server` ở root)
 *   2. github : giống app gốc — đọc thư mục exams/ của repo private qua GitHub API + token
 *   3. import : người dùng chọn file .json trên máy, được lưu trong IndexedDB
 *
 * Trạng thái (lưu trên trình duyệt):
 *   localStorage  vce.session  — bài đang làm (để reload/tiếp tục)
 *   localStorage  vce.history  — lịch sử các lần thi theo từng đề
 *   localStorage  vce.github   — cấu hình GitHub (token chỉ lưu nếu người dùng chọn ghi nhớ)
 *   IndexedDB     vce/exams    — cache nội dung đề từ GitHub và đề import
 */
(function (global) {
  'use strict';

  const KEYS = {
    session: 'vce.session',
    history: 'vce.history',
    github: 'vce.github',
    githubToken: 'vce.github.token',
    meta: 'vce.meta',
  };
  const HISTORY_LIMIT = 30;
  const CONFIG = Object.assign({ localManifest: 'data/exams.json', github: {} }, global.VCE_CONFIG || {});

  // ---------- localStorage helpers ----------
  const LS = {
    get(key, def) {
      try {
        const v = localStorage.getItem(key);
        return v == null ? def : JSON.parse(v);
      } catch (e) { return def; }
    },
    set(key, value) {
      try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch (e) { console.warn('localStorage full?', e); return false; }
    },
    del(key) { localStorage.removeItem(key); },
  };

  // ---------- IndexedDB (cache đề) ----------
  let dbPromise = null;
  function db() {
    if (!('indexedDB' in global)) return Promise.reject(new Error('IndexedDB không khả dụng'));
    if (!dbPromise) {
      dbPromise = new Promise((resolve, reject) => {
        const req = indexedDB.open('vce', 1);
        req.onupgradeneeded = () => req.result.createObjectStore('exams', { keyPath: 'id' });
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
    }
    return dbPromise;
  }
  function idbTx(mode, fn) {
    return db().then(d => new Promise((resolve, reject) => {
      const tx = d.transaction('exams', mode);
      const req = fn(tx.objectStore('exams'));
      tx.oncomplete = () => resolve(req && req.result);
      tx.onerror = () => reject(tx.error);
    }));
  }
  const cache = {
    get: id => idbTx('readonly', s => s.get(id)).catch(() => undefined),
    put: rec => idbTx('readwrite', s => s.put(rec)).catch(e => console.warn(e)),
    del: id => idbTx('readwrite', s => s.delete(id)).catch(e => console.warn(e)),
    all: () => idbTx('readonly', s => s.getAll()).catch(() => []),
  };

  // ---------- Utils ----------
  const esc = s => String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  const nl2br = s => esc(String(s == null ? '' : s).trim()).replace(/\r?\n/g, '<br>');

  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function fmtTime(sec) {
    sec = Math.max(0, Math.floor(sec));
    const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
    return [h, m, s].map(n => String(n).padStart(2, '0')).join(':');
  }

  function fmtDuration(sec) {
    sec = Math.max(0, Math.round(sec));
    const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60);
    if (h) return `${h} giờ ${m} phút`;
    if (m) return `${m} phút`;
    return `${sec} giây`;
  }

  function fmtDate(ts) {
    const d = new Date(ts);
    return d.toLocaleDateString('vi-VN') + ' ' + d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
  }

  // "1,3, 5-8" -> [1,3,5,6,7,8]
  function parseNumberList(str, max) {
    const out = [];
    String(str || '').split(/[,;\s]+/).forEach(part => {
      if (!part) return;
      const m = part.match(/^(\d+)\s*-\s*(\d+)$/);
      if (m) {
        let a = +m[1], b = +m[2];
        if (a > b) [a, b] = [b, a];
        for (let i = a; i <= b; i++) out.push(i);
      } else if (/^\d+$/.test(part)) out.push(+part);
    });
    return [...new Set(out)].filter(n => n >= 1 && n <= max);
  }

  function param(name) {
    return new URLSearchParams(location.search).get(name);
  }

  // ---------- Chuẩn hoá dữ liệu đề ----------
  // Định dạng gốc: { exam_code, exam_name, content: [{ question_number, question_content,
  //   answers_content: ["A. ...", ...], right_answer: "A,C", explanation, tags? }] }
  function normalizeExam(raw, id) {
    if (!raw || !Array.isArray(raw.content)) throw new Error('File không đúng định dạng đề thi (thiếu "content").');
    const questions = raw.content.map((q, idx) => {
      const options = (q.answers_content || []).map((a, i) => {
        const s = String(a);
        const m = s.match(/^\s*([A-Za-z])\s*[.)]\s*([\s\S]*)$/);
        return m ? { key: m[1].toUpperCase(), text: m[2] } : { key: String.fromCharCode(65 + i), text: s };
      });
      const correct = String(q.right_answer || '').split(/[,\s]+/).map(s => s.trim().toUpperCase()).filter(Boolean);
      return {
        idx,
        number: q.question_number || `QUESTION ${idx + 1}`,
        text: q.question_content || '',
        options,
        correct,
        explanation: q.explanation || '',
        tags: Array.isArray(q.tags) ? q.tags : [],
      };
    });
    const tagCount = {};
    questions.forEach(q => q.tags.forEach(t => { tagCount[t] = (tagCount[t] || 0) + 1; }));
    return {
      id,
      exam_code: raw.exam_code || '',
      exam_name: raw.exam_name || raw.exam_code || id,
      pass_score: raw.pass_score,
      time_limit: raw.time_limit,
      questions,
      tags: Object.keys(tagCount).sort((a, b) => tagCount[b] - tagCount[a]),
    };
  }

  function summarize(raw, id, extra) {
    const content = raw.content || [];
    const tags = {};
    content.forEach(q => (q.tags || []).forEach(t => { tags[t] = (tags[t] || 0) + 1; }));
    return Object.assign({
      id,
      exam_code: raw.exam_code || '',
      exam_name: raw.exam_name || id,
      count: content.length,
      multi_count: content.filter(q => String(q.right_answer || '').split(',').length > 1).length,
      tags: Object.keys(tags).sort((a, b) => tags[b] - tags[a]),
    }, extra || {});
  }

  // ---------- GitHub source ----------
  const github = {
    config() {
      const cfg = LS.get(KEYS.github, null);
      if (!cfg) return null;
      const token = sessionStorage.getItem(KEYS.githubToken) || cfg.token || '';
      return Object.assign({ branch: 'main', path: 'exams' }, cfg, { token });
    },
    save(cfg, remember) {
      const stored = { owner: cfg.owner, repo: cfg.repo, branch: cfg.branch || 'main', path: cfg.path || 'exams', remember: !!remember };
      if (remember) stored.token = cfg.token; else sessionStorage.setItem(KEYS.githubToken, cfg.token || '');
      if (remember) sessionStorage.removeItem(KEYS.githubToken);
      LS.set(KEYS.github, stored);
    },
    clear() { LS.del(KEYS.github); sessionStorage.removeItem(KEYS.githubToken); },
    defaults() { return Object.assign({ owner: '', repo: '', branch: 'main', path: 'exams', token: '', remember: false }, CONFIG.github || {}); },
    headers(cfg, raw) {
      const h = { Accept: raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json' };
      if (cfg.token) h.Authorization = 'Bearer ' + cfg.token;
      return h;
    },
    async list(cfg) {
      const url = `https://api.github.com/repos/${encodeURIComponent(cfg.owner)}/${encodeURIComponent(cfg.repo)}/contents/${cfg.path.split('/').map(encodeURIComponent).join('/')}?ref=${encodeURIComponent(cfg.branch)}`;
      const res = await fetch(url, { headers: github.headers(cfg), cache: 'no-cache' });
      if (res.status === 401) throw new Error('Token GitHub không hợp lệ hoặc đã hết hạn.');
      if (res.status === 404) throw new Error(`Không thấy ${cfg.owner}/${cfg.repo}@${cfg.branch}/${cfg.path} — repo private cần token có quyền đọc (Contents: Read-only).`);
      if (!res.ok) throw new Error(`GitHub trả về ${res.status} — kiểm tra owner/repo/branch/token.`);
      const items = await res.json();
      return items.filter(it => it.type === 'file' && /\.json$/i.test(it.name));
    },
    async fetchFile(cfg, path) {
      const url = `https://api.github.com/repos/${encodeURIComponent(cfg.owner)}/${encodeURIComponent(cfg.repo)}/contents/${path.split('/').map(encodeURIComponent).join('/')}?ref=${encodeURIComponent(cfg.branch)}`;
      const res = await fetch(url, { headers: github.headers(cfg, true), cache: 'no-cache' });
      if (!res.ok) throw new Error(`Không tải được ${path} (HTTP ${res.status}).`);
      return JSON.parse(await res.text());
    },
  };

  // ---------- GitHub cache ----------
  // Đề tải từ GitHub được cache trong IndexedDB kèm `sha` (mã phiên bản file của GitHub).
  // Mỗi lần mở trang, danh sách file được lấy lại 1 lần; file nào đổi sha thì tải lại.
  const ghId = (cfg, path) => `gh:${cfg.owner}/${cfg.repo}@${cfg.branch}:${path}`;
  const ghPath = id => id.slice(id.indexOf(':', 3) + 1);
  let ghListPromise = null;
  function ghList(cfg, force) {
    if (force || !ghListPromise) {
      ghListPromise = github.list(cfg);
      ghListPromise.catch(() => { ghListPromise = null; });
    }
    return ghListPromise;
  }

  async function fetchGithubExam(cfg, id, path, sha) {
    const raw = await github.fetchFile(cfg, path);
    await cache.put({ id, source: 'github', raw, sha: sha || null, savedAt: Date.now() });
    const meta = LS.get(KEYS.meta, {});
    meta[id] = summarize(raw, id, { source: 'github', file: path, sha: sha || null });
    LS.set(KEYS.meta, meta);
    delete memo[id];
    return raw;
  }

  async function clearGithubCache() {
    const all = await cache.all();
    await Promise.all(all.filter(r => r.source === 'github').map(r => cache.del(r.id)));
    LS.del(KEYS.meta);
    ghListPromise = null;
    Object.keys(memo).forEach(k => { if (k.startsWith('gh:')) delete memo[k]; });
  }

  // ---------- Catalog ----------
  // Trả về { exams: [...], errors: [...] }
  async function listExams() {
    const exams = [];
    const errors = [];

    // 1) local manifest (tắt khi CONFIG.localManifest = null, vd bản deploy GitHub Pages)
    if (CONFIG.localManifest) try {
      const res = await fetch(CONFIG.localManifest, { cache: 'no-cache' });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const data = await res.json();
      (data.exams || []).forEach(e => exams.push(Object.assign({ source: 'local' }, e)));
    } catch (e) {
      errors.push({ source: 'local', message: location.protocol === 'file:'
        ? 'Đang mở bằng file:// nên trình duyệt chặn đọc đề. Hãy chạy một web server ở thư mục gốc (vd: python3 -m http.server) rồi mở /practice/, hoặc dùng "Nhập file JSON".'
        : 'Không đọc được data/exams.json (' + e.message + ').' });
    }

    // 2) GitHub — tải lại những file mới hoặc đã thay đổi (sha khác) để số câu luôn đúng
    const cfg = github.config();
    if (cfg && cfg.owner && cfg.repo) {
      try {
        const files = await ghList(cfg, true);
        const old = LS.get(KEYS.meta, {});
        await Promise.all(files.map(f => {
          const id = ghId(cfg, f.path);
          if (old[id] && old[id].sha && old[id].sha === f.sha) return null;
          return fetchGithubExam(cfg, id, f.path, f.sha).catch(e => errors.push({ source: 'github', message: `${f.name}: ${e.message}` }));
        }));
        const meta = LS.get(KEYS.meta, {});
        files.forEach(f => {
          const id = ghId(cfg, f.path);
          exams.push(Object.assign({
            id, source: 'github', file: f.path,
            exam_code: f.name.replace(/\.json$/i, ''), exam_name: f.name, count: null, tags: [],
          }, meta[id] || {}, { source: 'github', file: f.path }));
        });
      } catch (e) {
        errors.push({ source: 'github', message: e.message });
      }
    }

    // 3) imported files
    const imported = await cache.all();
    imported.filter(r => r.source === 'import').forEach(r => exams.push(Object.assign({ source: 'import' }, r.summary)));

    return { exams, errors };
  }

  async function importFile(file) {
    const text = await file.text();
    let raw;
    try { raw = JSON.parse(text); } catch (e) { throw new Error('File không phải JSON hợp lệ.'); }
    normalizeExam(raw, 'tmp'); // validate
    const id = 'file:' + file.name.replace(/\.json$/i, '');
    const summary = summarize(raw, id, { source: 'import', file: file.name });
    await cache.put({ id, source: 'import', raw, summary, savedAt: Date.now() });
    return summary;
  }

  async function removeImported(id) { await cache.del(id); }

  const memo = {};
  async function loadExam(id) {
    if (memo[id]) return memo[id];
    let raw;
    if (id.startsWith('local:')) {
      if (!CONFIG.localManifest) throw new Error('Nguồn đề local không được bật ở bản này.');
      const res = await fetch(CONFIG.localManifest, { cache: 'no-cache' });
      const data = await res.json();
      const entry = (data.exams || []).find(e => e.id === id);
      if (!entry) throw new Error('Không tìm thấy đề ' + id);
      const r = await fetch(entry.file, { cache: 'no-cache' });
      if (!r.ok) throw new Error('Không tải được ' + entry.file);
      raw = await r.json();
      if (entry.pass_score && !raw.pass_score) raw.pass_score = entry.pass_score;
    } else if (id.startsWith('gh:')) {
      const path = ghPath(id);
      const rec = await cache.get(id);
      const cfg = github.config();
      let latest = null, listed = false;
      if (cfg) {
        try {
          const f = (await ghList(cfg)).find(x => x.path === path);
          listed = true;
          latest = f ? f.sha : null;
        } catch (e) { /* offline / token hết hạn: dùng bản cache nếu có */ }
      }
      if (rec && rec.raw && (!listed || (latest && rec.sha === latest))) raw = rec.raw;
      else {
        if (!cfg) throw new Error('Chưa cấu hình GitHub.');
        raw = await fetchGithubExam(cfg, id, path, latest);
      }
    } else if (id.startsWith('file:')) {
      const rec = await cache.get(id);
      if (!rec) throw new Error('Đề đã import không còn trong trình duyệt. Hãy nhập lại file.');
      raw = rec.raw;
    } else {
      throw new Error('Mã đề không hợp lệ: ' + id);
    }
    memo[id] = normalizeExam(raw, id);
    return memo[id];
  }

  // ---------- Session (bài đang làm) ----------
  const session = {
    get: () => LS.get(KEYS.session, null),
    save: s => LS.set(KEYS.session, s),
    clear: () => LS.del(KEYS.session),
  };

  // ---------- Chấm điểm ----------
  function isCorrect(question, chosen) {
    if (!chosen || chosen.length !== question.correct.length) return false;
    return question.correct.every(k => chosen.includes(k));
  }

  function grade(exam, s) {
    const byIdx = {};
    exam.questions.forEach(q => { byIdx[q.idx] = q; });
    let correct = 0, answered = 0;
    const wrong = [], tagStats = {};
    s.qids.forEach(qid => {
      const q = byIdx[qid];
      const chosen = s.answers[qid] || [];
      const ok = isCorrect(q, chosen);
      if (chosen.length) answered++;
      if (ok) correct++; else wrong.push(qid);
      q.tags.forEach(t => {
        tagStats[t] = tagStats[t] || { total: 0, correct: 0 };
        tagStats[t].total++;
        if (ok) tagStats[t].correct++;
      });
    });
    const total = s.qids.length;
    const score = total ? Math.round(correct / total * 1000) : 0;
    return { correct, answered, total, score, wrong, tagStats, passed: score >= s.passScore };
  }

  // ---------- History ----------
  const history = {
    all: () => LS.get(KEYS.history, {}),
    forExam: id => (LS.get(KEYS.history, {})[id] || []),
    add(attempt) {
      const h = LS.get(KEYS.history, {});
      h[attempt.examId] = [attempt].concat(h[attempt.examId] || []).slice(0, HISTORY_LIMIT);
      LS.set(KEYS.history, h);
    },
    find(attemptId) {
      const h = LS.get(KEYS.history, {});
      for (const k in h) {
        const a = h[k].find(x => x.id === attemptId);
        if (a) return a;
      }
      return null;
    },
    clear(examId) {
      const h = LS.get(KEYS.history, {});
      delete h[examId];
      LS.set(KEYS.history, h);
    },
    // Thống kê tổng hợp cho trang chọn chứng chỉ / setting
    stats(examId) {
      const list = history.forExam(examId);
      const seen = new Set(), lastResult = {};
      // duyệt từ cũ -> mới để lastResult là kết quả gần nhất
      list.slice().reverse().forEach(a => {
        a.qids.forEach(q => {
          seen.add(q);
          lastResult[q] = (a.wrong || []).includes(q) ? 'wrong' : 'right';
        });
      });
      const wrongNow = Object.keys(lastResult).filter(k => lastResult[k] === 'wrong').map(Number);
      const exams = list.filter(a => a.mode === 'exam');
      return {
        attempts: list.length,
        last: list[0] || null,
        best: list.reduce((b, a) => (!b || a.score > b.score ? a : b), null),
        lastExam: exams[0] || null,
        seen,
        wrongNow,
      };
    },
  };

  global.VCE = {
    CONFIG, LS, KEYS, cache, esc, nl2br, shuffle, fmtTime, fmtDuration, fmtDate, parseNumberList, param,
    normalizeExam, listExams, importFile, removeImported, loadExam, clearGithubCache,
    github, session, history, grade, isCorrect,
  };
})(window);
