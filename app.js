// =========================================================================
// app.js — לוגיקת המשחקים, דפי ההסבר, אבחון שגיאות וכרטיסיית הסבר צפה
// =========================================================================
(() => {
  'use strict';

  const $ = id => document.getElementById(id);
  const on = (id, ev, fn) => { const el = $(id); if (el) el.addEventListener(ev, fn); };

  function reportError(msg) {
    if (typeof window.__showAppError === 'function') window.__showAppError(msg);
    else console.error(msg);
  }

  function runSafe(label, fn) {
    try { fn(); }
    catch (err) {
      reportError(`תקלה בטעינת "${label}": ${err && err.message ? err.message : err}`);
      console.error(label, err);
    }
  }

  // ---------- 0. כרטיסיית הסבר צפה (לא חוסמת) ----------
  const hintCard = $('hint-card'), hintTitle = $('hint-card-title'), hintBody = $('hint-card-body');
  function showHintCard(title, html) {
    if (!hintCard) return;
    hintTitle.textContent = title;
    hintBody.innerHTML = html;
    hintCard.classList.add('show');
    hintCard.setAttribute('aria-hidden', 'false');
  }
  function hideHintCard() {
    if (!hintCard) return;
    hintCard.classList.remove('show');
    hintCard.setAttribute('aria-hidden', 'true');
  }
  on('hint-close-btn', 'click', hideHintCard);

  // ---------- 1. החלפת לשוניות (פועל גם לפני בדיקת data.js) ----------
  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      hideHintCard();
      const target = btn.dataset.tab;
      document.querySelectorAll('.tab-btn').forEach(b => b.classList.toggle('active', b === btn));
      document.querySelectorAll('.panel').forEach(p => p.classList.toggle('active', p.id === 'panel-' + target));
    });
  });

  // ---------- 2. בדיקת טעינה מלאה של data.js ----------
  const REQUIRED = [
    ['UNITS', () => typeof UNITS !== 'undefined'],
    ['UNIT_SHORT', () => typeof UNIT_SHORT !== 'undefined'],
    ['VOCAB', () => typeof VOCAB !== 'undefined'],
    ['FATHA', () => typeof FATHA !== 'undefined'],
    ['MOON_LETTERS', () => typeof MOON_LETTERS !== 'undefined'],
    ['SUN_LETTERS', () => typeof SUN_LETTERS !== 'undefined'],
    ['AL_GUIDE_WORDS', () => typeof AL_GUIDE_WORDS !== 'undefined'],
    ['AL_ITEMS', () => typeof AL_ITEMS !== 'undefined'],
    ['buildAlWord', () => typeof buildAlWord === 'function'],
    ['POSS_SUFFIXES', () => typeof POSS_SUFFIXES !== 'undefined'],
    ['POSS_NOUNS', () => typeof POSS_NOUNS !== 'undefined'],
    ['findPoss', () => typeof findPoss === 'function'],
    ['possPlain', () => typeof possPlain === 'function'],
    ['possHtml', () => typeof possHtml === 'function'],
    ['PRONOUNS', () => typeof PRONOUNS !== 'undefined'],
    ['conjPlain', () => typeof conjPlain === 'function'],
    ['conjHtml', () => typeof conjHtml === 'function'],
    ['BINYANIM', () => typeof BINYANIM !== 'undefined'],
    ['BINYAN_BY_NUM', () => typeof BINYAN_BY_NUM !== 'undefined'],
    ['ACTIVE_BINYAN_NUMS', () => typeof ACTIVE_BINYAN_NUMS !== 'undefined'],
    ['VERB_SRC_LABELS', () => typeof VERB_SRC_LABELS !== 'undefined'],
    ['VERBS', () => typeof VERBS !== 'undefined'],
    ['SENT_CAT_LABELS', () => typeof SENT_CAT_LABELS !== 'undefined'],
    ['SENTENCE_TRANS', () => typeof SENTENCE_TRANS !== 'undefined'],
    ['MORPH_ITEMS', () => typeof MORPH_ITEMS !== 'undefined']
  ];
  const missing = REQUIRED.filter(([, ok]) => !ok()).map(([k]) => k);
  if (missing.length) {
    reportError(
      'הקובץ data.js לא נטען במלואו (חסרים: ' + missing.join(', ') + ').\n' +
      'ודאו ש-data.js ב-GitHub מלא ולא נחתך, ואז בצעו רענון מלא (Cmd+Shift+R או Ctrl+Shift+R).'
    );
    return;
  }

  // ---------- 3. כלי עזר ----------
  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function stripDiacritics(str) {
    return str
      .replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED]/g, '')
      .replace(/[\u0671\u0623\u0625\u0622]/g, 'ا')
      .toLowerCase()
      .trim();
  }

  function getUnitWords(unitId) {
    const raw = unitId === 'all' ? VOCAB : VOCAB.filter(w => w.unit === unitId);
    const seen = new Set();
    return raw.filter(w => (seen.has(w.ar) ? false : (seen.add(w.ar), true)));
  }

  function populateUnitSelect(el) {
    el.innerHTML = '';
    UNITS.forEach(u => {
      const o = document.createElement('option');
      o.value = u.id;
      o.textContent = u.label;
      el.appendChild(o);
    });
  }

  function bindPills(groupId, onPick) {
    document.querySelectorAll(`#${groupId} .pill-btn`).forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll(`#${groupId} .pill-btn`).forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        onPick(btn);
      });
    });
  }

  function findPronoun(key) { return PRONOUNS.find(p => p.key === key); }

  function getFilteredVerbs(val) {
    if (val === 'all') return VERBS;
    if (val === 'course') return VERBS.filter(v => v.src === 'deck' || v.src === 'booklet');
    return VERBS.filter(v => v.b === Number(val));
  }

  function resetFeedback(fbEl, nextBtn) {
    fbEl.className = 'feedback-box';
    fbEl.innerHTML = '';
    if (nextBtn) nextBtn.style.display = 'none';
  }

  function finishRound(progressEl, cardEl, bannerEl, textEl, msg) {
    progressEl.style.width = '100%';
    cardEl.style.display = 'none';
    textEl.textContent = msg;
    bannerEl.classList.add('show');
  }

  // ---------- 4. משחק זיכרון ----------
  const memUnit = $('mem-unit'), memGrid = $('memory-grid'), memPeek = $('mem-peek-btn');
  populateUnitSelect(memUnit);
  let memPairs = 8, memFlipped = [], memMatched = 0, memTotal = 8, memMoves = 0;
  let memPending = false, memResetT = null, memPeekT = null, memPeeking = false, memWords = [];

  function clearMemReset() {
    if (memResetT) { clearTimeout(memResetT); memResetT = null; }
    if (memPending && memFlipped.length === 2) {
      memFlipped.forEach(c => c.classList.remove('flipped', 'wrong'));
      memFlipped = [];
      memPending = false;
    }
  }

  function startMemory() {
    hideHintCard();
    clearMemReset();
    if (memPeekT) { clearTimeout(memPeekT); memPeekT = null; }
    memPeeking = false;
    memPeek.disabled = false;

    const pool = shuffle(getUnitWords(memUnit.value));
    memTotal = Math.min(memPairs, pool.length);
    memWords = pool.slice(0, memTotal);
    memMatched = 0; memMoves = 0; memFlipped = []; memPending = false;
    $('mem-matched').textContent = '0';
    $('mem-total').textContent = String(memTotal);
    $('mem-moves').textContent = '0';
    $('mem-win-banner').classList.remove('show');

    const deck = [];
    memWords.forEach((w, i) => {
      deck.push({ pairId: i, lang: 'ar', text: w.ar });
      deck.push({ pairId: i, lang: 'he', text: w.he });
    });

    memGrid.className = 'memory-grid cols-' + (memTotal <= 6 ? 6 : memTotal <= 8 ? 8 : memTotal <= 10 ? 10 : 12);
    memGrid.innerHTML = '';

    shuffle(deck).forEach(d => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'mem-card lang-' + d.lang;
      btn.dataset.pairId = String(d.pairId);
      btn.dataset.lang = d.lang;

      const back = document.createElement('span'); back.className = 'card-back';
      const mark = document.createElement('span'); mark.className = 'card-back-mark'; mark.textContent = '؟';
      const sub = document.createElement('span'); sub.className = 'card-back-sub'; sub.textContent = 'לחצו לפתיחה';
      back.appendChild(mark); back.appendChild(sub);

      const front = document.createElement('span'); front.className = 'card-front';
      const tag = document.createElement('span'); tag.className = 'lang-tag';
      tag.textContent = d.lang === 'ar' ? 'ערבית' : 'עברית';
      const txt = document.createElement('span'); txt.textContent = d.text;
      front.appendChild(tag); front.appendChild(txt);

      btn.appendChild(back); btn.appendChild(front);
      btn.addEventListener('click', () => flipMemCard(btn));
      memGrid.appendChild(btn);
    });
  }

  function flipMemCard(el) {
    if (memPeeking || el.classList.contains('matched')) return;
    if (memPending) clearMemReset();
    if (el.classList.contains('flipped')) return;

    el.classList.add('flipped');
    memFlipped.push(el);
    if (memFlipped.length < 2) return;

    memMoves += 1;
    $('mem-moves').textContent = String(memMoves);
    const [a, b] = memFlipped;
    if (a.dataset.pairId === b.dataset.pairId && a.dataset.lang !== b.dataset.lang) {
      a.classList.remove('flipped'); b.classList.remove('flipped');
      a.classList.add('matched'); b.classList.add('matched');
      memFlipped = []; memMatched += 1;
      $('mem-matched').textContent = String(memMatched);
      if (memMatched === memTotal) {
        $('mem-win-text').textContent = `התאמתם את כל ${memTotal} הזוגות ב-${memMoves} מהלכים.`;
        $('mem-win-banner').classList.add('show');
      }
    } else {
      a.classList.add('wrong'); b.classList.add('wrong');
      const wa = memWords[Number(a.dataset.pairId)], wb = memWords[Number(b.dataset.pairId)];
      const html = wa === wb
        ? 'שני הקלפים הם מאותו זוג, אך באותה השפה.'
        : `<ul><li><strong class="arabic">${wa.ar}</strong> = ${wa.he}</li><li><strong class="arabic">${wb.ar}</strong> = ${wb.he}</li></ul>`;
      showHintCard('💡 לא זוג תואם — הפירוש הנכון:', html);
      memPending = true;
      memResetT = setTimeout(() => {
        a.classList.remove('flipped', 'wrong'); b.classList.remove('flipped', 'wrong');
        memFlipped = []; memPending = false; memResetT = null;
      }, 950);
    }
  }

  memPeek.addEventListener('click', () => {
    if (memPeeking || memMatched === memTotal) return;
    clearMemReset();
    memPeeking = true; memPeek.disabled = true;
    const cards = memGrid.querySelectorAll('.mem-card:not(.matched)');
    cards.forEach(c => c.classList.add('peeking'));
    memPeekT = setTimeout(() => {
      cards.forEach(c => c.classList.remove('peeking'));
      memPeeking = false; memPeek.disabled = false; memPeekT = null;
    }, 2000);
  });
  bindPills('mem-pairs-group', btn => { memPairs = Number(btn.dataset.pairs); startMemory(); });
  memUnit.addEventListener('change', startMemory);
  on('mem-restart-btn', 'click', startMemory);
  on('mem-win-restart', 'click', startMemory);

  // ---------- 5. תרגול מהיר ----------
  const qUnit = $('quiz-unit'), qCount = $('quiz-count'), qCard = $('quiz-card'), qFb = $('quiz-feedback'), qNext = $('quiz-next-btn');
  populateUnitSelect(qUnit);
  let qQueue = [], qIdx = 0, qScore = 0, qDone = false;

  function startQuiz() {
    hideHintCard();
    const pool = shuffle(getUnitWords(qUnit.value));
    qQueue = qCount.value === 'all' ? pool : pool.slice(0, Number(qCount.value));
    qIdx = 0; qScore = 0; qDone = false;
    $('quiz-score').textContent = '0';
    $('quiz-done-banner').classList.remove('show');
    qCard.style.display = 'block';
    if (!qQueue.length) {
      $('quiz-idx').textContent = '0'; $('quiz-total').textContent = '0';
      $('quiz-prompt').textContent = 'אין מילים ביחידה זו'; $('quiz-options').innerHTML = '';
      resetFeedback(qFb, qNext); return;
    }
    renderQuiz();
  }

  function renderQuiz() {
    const w = qQueue[qIdx]; qDone = false;
    $('quiz-idx').textContent = String(qIdx + 1);
    $('quiz-total').textContent = String(qQueue.length);
    $('quiz-progress').style.width = ((qIdx / qQueue.length) * 100) + '%';
    $('quiz-badge-unit').textContent = UNIT_SHORT[w.unit] || '';
    $('quiz-prompt').textContent = w.ar;
    resetFeedback(qFb, qNext);

    const dist = [], seen = new Set([w.he]);
    for (const c of shuffle(getUnitWords(qUnit.value)).concat(shuffle(VOCAB))) {
      if (!seen.has(c.he)) { seen.add(c.he); dist.push({ he: c.he, ar: c.ar }); if (dist.length === 3) break; }
    }
    const optsBox = $('quiz-options'); optsBox.innerHTML = '';
    shuffle([{ he: w.he, ar: w.ar, ok: true }, ...dist.map(d => ({ ...d, ok: false }))]).forEach(opt => {
      const btn = document.createElement('button');
      btn.type = 'button'; btn.className = 'opt-btn'; btn.textContent = opt.he;
      btn.dataset.ok = opt.ok ? '1' : '0';
      btn.addEventListener('click', () => {
        if (qDone) return; qDone = true;
        optsBox.querySelectorAll('.opt-btn').forEach(b => { b.disabled = true; if (b.dataset.ok === '1') b.classList.add('correct'); });
        if (opt.ok) {
          qScore += 1; $('quiz-score').textContent = String(qScore);
          qFb.className = 'feedback-box show ok';
          qFb.innerHTML = `<strong>נכון מאוד! ✓</strong> <span class="arabic">${w.ar}</span> = ${w.he}`;
        } else {
          btn.classList.add('wrong'); qFb.className = 'feedback-box show err'; qFb.innerHTML = '<strong>לא בדיוק.</strong>';
          showHintCard('💡 התרגום הנכון', `התרגום של <strong class="arabic">${w.ar}</strong> הוא <strong>${w.he}</strong>.<br>״${opt.he}״ בערבית הוא <span class="arabic">${opt.ar}</span>.`);
        }
        qNext.textContent = qIdx + 1 < qQueue.length ? 'לשאלה הבאה ←' : 'לסיכום הסבב ←';
        qNext.style.display = 'inline-flex';
      });
      optsBox.appendChild(btn);
    });
  }

  qNext.addEventListener('click', () => {
    hideHintCard();
    if (qIdx + 1 < qQueue.length) { qIdx += 1; renderQuiz(); }
    else finishRound($('quiz-progress'), qCard, $('quiz-done-banner'), $('quiz-done-text'), `עניתם נכון על ${qScore} מתוך ${qQueue.length} מילים.`);
  });
  qUnit.addEventListener('change', startQuiz);
  qCount.addEventListener('change', startQuiz);
  on('quiz-restart-btn', 'click', startQuiz);
  on('quiz-done-restart', 'click', startQuiz);

  // ---------- 6. רשימת מילים ----------
  const gSearch = $('glossary-search'), gUnit = $('glossary-unit');
  populateUnitSelect(gUnit);
  function renderGlossary() {
    const q = gSearch.value.trim(), ql = q.toLowerCase(), qn = stripDiacritics(q), u = gUnit.value;
    const list = VOCAB.filter(w => (u === 'all' || w.unit === u) && (!q || w.he.toLowerCase().includes(ql) || stripDiacritics(w.ar).includes(qn)));
    $('glossary-count').textContent = `${list.length} מילים`;
    const box = $('glossary-list');
    box.innerHTML = list.length ? '' : '<div class="empty-msg">לא נמצאו מילים תואמות לחיפוש.</div>';
    list.forEach(w => {
      const row = document.createElement('div'); row.className = 'glossary-item';
      row.innerHTML = `<div class="glossary-ar">${w.ar}</div><div class="glossary-he">${w.he}</div><span class="glossary-unit">${UNIT_SHORT[w.unit] || ''}</span>`;
      box.appendChild(row);
    });
  }
  gSearch.addEventListener('input', renderGlossary);
  gUnit.addEventListener('change', renderGlossary);

  // ---------- 7. משחק أَل הידיעה ----------
  const alType = $('al-type-select'), alCount = $('al-count-select'), alTransChk = $('al-show-trans');
  const alCard = $('al-card'), alFb = $('al-feedback'), alNext = $('al-next-btn');
  const TYPE_LBL = { start: 'תחילת משפט / מילה', mid: 'אמצע משפט', double: '2 מילות יידוע' };
  let alSrc = 'all', alQueue = [], alIdx = 0, alScore = 0, alDone = false;

  function genAlOpts(item) {
    const t = item.t, fp = p => (p === 'start' ? 'mid' : 'start'), fm = m => (m === 'moon' ? 'sun' : 'moon');
    const build = cfg => {
      let html = item.tpl, plain = item.tpl;
      cfg.forEach((c, i) => {
        const w = buildAlWord(c.pos, c.mode, t[i].f, t[i].v, t[i].r);
        plain = plain.replace('{' + i + '}', w);
        html = html.replace('{' + i + '}', '<span class="opt-hl">' + w + '</span>');
      });
      return { html, plain };
    };
    const base = t.map(x => ({ pos: x.pos, mode: x.mode }));
    const ok = build(base), seen = new Set([ok.plain]), out = [{ html: ok.html, plain: ok.plain, ok: true }];
    const add = cfg => { if (out.length < 3) { const b = build(cfg); if (!seen.has(b.plain)) { seen.add(b.plain); out.push({ html: b.html, plain: b.plain, ok: false }); } } };
    if (t.length === 1) {
      add([{ pos: fp(t[0].pos), mode: t[0].mode }]);
      add([{ pos: t[0].pos, mode: fm(t[0].mode) }]);
    } else {
      add(base.map((c, i) => (i === 1 ? { ...c, pos: fp(c.pos) } : { ...c })));
      add(base.map((c, i) => (i === 0 ? { ...c, mode: fm(c.mode) } : { ...c })));
      add(base.map(c => ({ pos: fp(c.pos), mode: c.mode })));
      add(base.map(c => ({ pos: c.pos, mode: fm(c.mode) })));
      add(base.map(c => ({ pos: fp(c.pos), mode: fm(c.mode) })));
    }
    return shuffle(out);
  }

  function startAl() {
    hideHintCard();
    let pool = shuffle(AL_ITEMS.filter(x => (alSrc === 'all' || x.src === alSrc) && (alType.value === 'all' || x.type === alType.value)));
    if (alCount.value !== 'all') pool = pool.slice(0, Number(alCount.value));
    alQueue = pool; alIdx = 0; alScore = 0; alDone = false;
    $('al-score').textContent = '0'; $('al-done-banner').classList.remove('show'); alCard.style.display = 'block';
    if (!alQueue.length) {
      $('al-idx').textContent = '0'; $('al-total').textContent = '0';
      $('al-prompt').textContent = 'אין שאלות בסינון הזה'; $('al-options').innerHTML = '';
      resetFeedback(alFb, alNext); return;
    }
    renderAl();
  }

  function renderAl() {
    const it = alQueue[alIdx]; alDone = false;
    $('al-idx').textContent = String(alIdx + 1); $('al-total').textContent = String(alQueue.length);
    $('al-progress').style.width = ((alIdx / alQueue.length) * 100) + '%';
    $('al-badge-source').textContent = it.src === 'deck' ? 'מהמצגת' : 'מהחוברת';
    $('al-badge-type').textContent = TYPE_LBL[it.type];
    let pHtml = it.tpl;
    it.t.forEach((x, i) => { pHtml = pHtml.replace('{' + i + '}', '<span class="al-target">ال' + x.f + x.v + x.r + '</span>'); });
    $('al-prompt').innerHTML = pHtml;
    const tEl = $('al-translation');
    tEl.textContent = alTransChk.checked ? `תרגום: ${it.he}` : '';
    tEl.style.display = alTransChk.checked ? 'block' : 'none';
    resetFeedback(alFb, alNext);

    const optsBox = $('al-options'); optsBox.innerHTML = '';
    genAlOpts(it).forEach(opt => {
      const btn = document.createElement('button');
      btn.type = 'button'; btn.className = 'opt-btn al-opt'; btn.innerHTML = opt.html;
      btn.dataset.ok = opt.ok ? '1' : '0';
      btn.addEventListener('click', () => {
        if (alDone) return; alDone = true;
        optsBox.querySelectorAll('.opt-btn').forEach(b => { b.disabled = true; if (b.dataset.ok === '1') b.classList.add('correct'); });
        const exp = `(${it.he})<ul>` + it.t.map(x => {
          const w = buildAlWord(x.pos, x.mode, x.f, x.v, x.r);
          const pd = x.pos === 'start' ? 'תחילת משפט/מילה ← <span class="arabic">أَ</span> (נשמעת)' : 'אמצע משפט ← <span class="arabic">ٱ</span> (ווסלה, לא נשמעת)';
          const md = x.mode === 'moon' ? `ירחית (<span class="arabic">${x.f}</span>) ← <span class="arabic">لْ</span> נשמעת עם סוכון` : `שמשית (<span class="arabic">${x.f}</span>) ← <span class="arabic">ل</span> שותקת + שַׁדָּה (<span class="arabic">ّ</span>)`;
          return `<li><strong class="arabic">${w}</strong>: ${pd} | ${md}.</li>`;
        }).join('') + '</ul>';
        if (opt.ok) { alScore += 1; $('al-score').textContent = String(alScore); alFb.className = 'feedback-box show ok'; alFb.innerHTML = `<strong>מדויק! ✓</strong> ${exp}`; }
        else { btn.classList.add('wrong'); alFb.className = 'feedback-box show err'; alFb.innerHTML = '<strong>לא מדויק.</strong>'; showHintCard('💡 הניקוד הנכון של أَل הידיעה', exp); }
        alNext.textContent = alIdx + 1 < alQueue.length ? 'לשאלה הבאה ←' : 'לסיכום הסבב ←';
        alNext.style.display = 'inline-flex';
      });
      optsBox.appendChild(btn);
    });
  }

  alNext.addEventListener('click', () => {
    hideHintCard();
    if (alIdx + 1 < alQueue.length) { alIdx += 1; renderAl(); }
    else finishRound($('al-progress'), alCard, $('al-done-banner'), $('al-done-text'), `עניתם נכון על ${alScore} מתוך ${alQueue.length} שאלות.`);
  });
  alTransChk.addEventListener('change', () => {
    if (alQueue[alIdx]) { const el = $('al-translation'); el.textContent = alTransChk.checked ? `תרגום: ${alQueue[alIdx].he}` : ''; el.style.display = alTransChk.checked ? 'block' : 'none'; }
  });
  bindPills('al-source-group', btn => { alSrc = btn.dataset.source; startAl(); });
  alType.addEventListener('change', startAl); alCount.addEventListener('change', startAl);
  on('al-restart-btn', 'click', startAl); on('al-done-restart', 'click', startAl);

  // ---------- 8. דף הסבר أَل הידיעה ----------
  const algSel = $('alg-word-select'); let algMode = 'all';
  function renderAlgPreview() {
    const w = AL_GUIDE_WORDS[Number(algSel.value) || 0];
    $('alg-preview-rule').innerHTML = w.mode === 'moon'
      ? `🌙 אות ירחית (<span class="arabic">${w.f}</span>) ← <span class="arabic">لْ</span> נשמעת`
      : `☀️ אות שמשית (<span class="arabic">${w.f}</span>) ← <span class="arabic">ل</span> שותקת + <span class="arabic">ّ</span>`;
    $('alg-preview-start').textContent = buildAlWord('start', w.mode, w.f, w.v, w.r);
    $('alg-preview-mid').textContent = buildAlWord('mid', w.mode, w.f, w.v, w.r);
  }
  function renderAlgTable() {
    const rows = AL_GUIDE_WORDS.filter(w => algMode === 'all' || w.mode === algMode);
    $('alg-examples-tbody').innerHTML = rows.map(w =>
      `<tr><td class="ar-cell">${w.f + w.v + w.r}</td><td style="font-weight:700;">${w.he}</td>` +
      `<td><span class="badge ${w.mode === 'moon' ? 'indigo' : 'amber'}">${w.mode === 'moon' ? '🌙 ירחית' : '☀️ שמשית'} (${w.f})</span></td>` +
      `<td class="ar-cell">${buildAlWord('start', w.mode, w.f, w.v, w.r)}</td>` +
      `<td class="ar-cell">${buildAlWord('mid', w.mode, w.f, w.v, w.r)}</td></tr>`
    ).join('');
  }
  function initAlGuide() {
    $('alg-moon-letters').textContent = MOON_LETTERS.join(' · ');
    $('alg-sun-letters').textContent = SUN_LETTERS.join(' · ');
    algSel.innerHTML = AL_GUIDE_WORDS.map((w, i) => `<option value="${i}">${w.f + w.v + w.r} – ${w.he} (${w.mode === 'moon' ? 'ירחית' : 'שמשית'})</option>`).join('');
    renderAlgPreview(); renderAlgTable();
  }
  algSel.addEventListener('change', renderAlgPreview);
  bindPills('alg-filter-group', btn => { algMode = btn.dataset.mode; renderAlgTable(); });

  // ---------- 9. משחק כינויי שייכות ----------
  const pCount = $('poss-count'), pCard = $('poss-card'), pFb = $('poss-feedback'), pNext = $('poss-next-btn');
  let pGender = 'all', pQueue = [], pIdx = 0, pScore = 0, pDone = false;

  function startPoss() {
    hideHintCard();
    const nouns = pGender === 'all' ? POSS_NOUNS : POSS_NOUNS.filter(n => n.g === pGender);
    const pairs = [];
    nouns.forEach(noun => POSS_SUFFIXES.forEach(suf => pairs.push({ noun, suf })));
    pQueue = shuffle(pairs).slice(0, Math.min(Number(pCount.value), pairs.length));
    pIdx = 0; pScore = 0; pDone = false;
    $('poss-score').textContent = '0'; $('poss-done-banner').classList.remove('show'); pCard.style.display = 'block';
    if (!pQueue.length) { $('poss-prompt').textContent = 'אין שמות עצם בסינון הזה'; $('poss-options').innerHTML = ''; resetFeedback(pFb, pNext); return; }
    renderPoss();
  }

  function renderPoss() {
    const { noun, suf } = pQueue[pIdx]; pDone = false;
    $('poss-idx').textContent = String(pIdx + 1); $('poss-total').textContent = String(pQueue.length);
    $('poss-progress').style.width = ((pIdx / pQueue.length) * 100) + '%';
    $('poss-badge-gender').textContent = noun.g === 'm' ? 'זכר' : 'נקבה (ة ← ت)';
    $('poss-badge-noun').innerHTML = `<span class="arabic">${noun.base}</span>`;
    $('poss-prompt').textContent = `${noun.art} ${suf.label}`;
    $('poss-sub').innerHTML = `שם העצם הבסיסי: <span class="arabic">${noun.base}</span> (${noun.he})`;
    resetFeedback(pFb, pNext);

    const correctAr = possPlain(noun, suf.key), seen = new Set([correctAr]);
    const opts = [{ ar: correctAr, ok: true, kind: 'ok', key: suf.key }];
    if (noun.g === 'f' && Math.random() < 0.65) {
      const trap = noun.base + suf.suf;
      if (!seen.has(trap)) { seen.add(trap); opts.push({ ar: trap, ok: false, kind: 'ta', key: suf.key }); }
    } else {
      const trap = noun.trapAl + suf.suf;
      if (!seen.has(trap)) { seen.add(trap); opts.push({ ar: trap, ok: false, kind: 'al', key: suf.key }); }
    }
    for (const k of shuffle(suf.confusers).concat(shuffle(POSS_SUFFIXES.map(s => s.key)))) {
      if (opts.length >= 4) break;
      const txt = possPlain(noun, k);
      if (!seen.has(txt)) { seen.add(txt); opts.push({ ar: txt, ok: false, kind: 'suf', key: k }); }
    }

    const optsBox = $('poss-options'); optsBox.innerHTML = '';
    shuffle(opts).forEach(opt => {
      const btn = document.createElement('button');
      btn.type = 'button'; btn.className = 'opt-btn ar-opt poss-opt'; btn.textContent = opt.ar;
      btn.dataset.ok = opt.ok ? '1' : '0';
      btn.addEventListener('click', () => {
        if (pDone) return; pDone = true;
        optsBox.querySelectorAll('.opt-btn').forEach(b => { b.disabled = true; if (b.dataset.ok === '1') b.classList.add('correct'); });
        const fn = noun.g === 'f' ? ' · בנקבה <span class="arabic">ة</span> הופכת ל-<span class="arabic">ت</span>' : '';
        const rule = `<strong class="arabic">${possHtml(noun, suf.key)}</strong> = ${noun.art} ${suf.label} (סיומת <span class="arabic suf-hl">${suf.display}</span>, ללא <span class="arabic">ال</span>${fn}).`;
        if (opt.ok) { pScore += 1; $('poss-score').textContent = String(pScore); pFb.className = 'feedback-box show ok'; pFb.innerHTML = `<strong>מדויק! ✓</strong> ${rule}`; }
        else {
          btn.classList.add('wrong'); pFb.className = 'feedback-box show err'; pFb.innerHTML = '<strong>לא מדויק.</strong>';
          const why = opt.kind === 'al'
            ? 'שם עם כינוי קניין הוא כבר מיודע — לא מוסיפים <span class="arabic">ال</span>!<br>'
            : opt.kind === 'ta'
              ? 'בשם עצם בנקבה שמסתיים ב-<span class="arabic">ة</span>, היא הופכת ל-<span class="arabic">ت</span> לפני הסיומת.<br>'
              : `בחרתם <span class="arabic">${opt.ar}</span> (${noun.art} ${findPoss(opt.key).label}).<br>`;
          showHintCard('💡 הסבר כינוי השייכות הנכון', why + rule);
        }
        pNext.textContent = pIdx + 1 < pQueue.length ? 'לשאלה הבאה ←' : 'לסיכום הסבב ←';
        pNext.style.display = 'inline-flex';
      });
      optsBox.appendChild(btn);
    });
  }

  pNext.addEventListener('click', () => {
    hideHintCard();
    if (pIdx + 1 < pQueue.length) { pIdx += 1; renderPoss(); }
    else finishRound($('poss-progress'), pCard, $('poss-done-banner'), $('poss-done-text'), `עניתם נכון על ${pScore} מתוך ${pQueue.length} שאלות.`);
  });
  bindPills('poss-gender-group', btn => { pGender = btn.dataset.gender; startPoss(); });
  pCount.addEventListener('change', startPoss);
  on('poss-restart-btn', 'click', startPoss); on('poss-done-restart', 'click', startPoss);

  // ---------- 10. דף הסבר כינויי שייכות ----------
  const pgSel = $('poss-guide-noun-select');
  function renderPossGuide() {
    const n = POSS_NOUNS[Number(pgSel.value) || 0];
    $('poss-guide-col').innerHTML = `<span class="arabic" style="font-size:1.3rem;">${n.base}</span>`;
    $('poss-guide-meta').innerHTML = n.g === 'm' ? `זכר · <span class="arabic">${n.base}</span> (ללא <span class="arabic">ال</span>)` : 'נקבה · <span class="arabic">ة ← ت</span> לפני הסיומת';
    $('poss-guide-tbody').innerHTML = POSS_SUFFIXES.map(s =>
      `<tr><td style="font-weight:700;">${s.label}</td><td class="suf-cell">${s.display}</td>` +
      `<td class="ar-cell">${possHtml(n, s.key)}</td><td style="color:var(--text-muted);font-weight:600;">${n.art} ${s.label}</td></tr>`
    ).join('');
  }
  function initPossGuide() {
    pgSel.innerHTML = POSS_NOUNS.map((n, i) => `<option value="${i}">${n.base} – ${n.he} (${n.g === 'm' ? 'זכר' : 'נקבה'})</option>`).join('');
    renderPossGuide();
  }
  pgSel.addEventListener('change', renderPossGuide);

  // ---------- 11. תרגום משפטים (בנק מילים בעברית) ----------
  const stCat = $('st-cat'), stCount = $('st-count'), stHintChk = $('st-show-hint'), stCard = $('st-card');
  const stAns = $('st-answer-zone'), stBankEl = $('st-bank-zone'), stCheck = $('st-check-btn'), stClear = $('st-clear-btn');
  const stFb = $('st-feedback'), stNext = $('st-next-btn');
  let stQueue = [], stIdx = 0, stScore = 0, stDone = false, stBank = [], stSel = [];

  function startSentTrans() {
    hideHintCard();
    let pool = shuffle(SENTENCE_TRANS.filter(s => stCat.value === 'all' || s.cat === stCat.value));
    if (stCount.value !== 'all') pool = pool.slice(0, Number(stCount.value));
    stQueue = pool; stIdx = 0; stScore = 0; stDone = false;
    $('st-score').textContent = '0'; $('st-done-banner').classList.remove('show'); stCard.style.display = 'block';
    if (!stQueue.length) {
      $('st-idx').textContent = '0'; $('st-total').textContent = '0';
      $('st-prompt').textContent = 'אין משפטים בסינון הזה'; stAns.innerHTML = ''; stBankEl.innerHTML = '';
      stCheck.disabled = true; stClear.disabled = true; resetFeedback(stFb, stNext); return;
    }
    renderSentTrans();
  }

  function renderBuilderZones() {
    const used = new Set(stSel);
    stAns.innerHTML = '';
    if (!stSel.length) {
      const ph = document.createElement('span'); ph.className = 'answer-placeholder';
      ph.textContent = 'לחצו על מילים למטה כדי להרכיב את התרגום בעברית (לחיצה על מילה כאן תחזיר אותה למטה)';
      stAns.appendChild(ph);
    } else {
      stSel.forEach((bi, pos) => {
        const chip = document.createElement('button');
        chip.type = 'button'; chip.className = 'word-chip selected'; chip.textContent = stBank[bi].text; chip.disabled = stDone;
        chip.addEventListener('click', () => { if (!stDone) { stSel.splice(pos, 1); renderBuilderZones(); } });
        stAns.appendChild(chip);
      });
    }
    stBankEl.innerHTML = '';
    stBank.forEach((item, bi) => {
      const chip = document.createElement('button');
      chip.type = 'button'; chip.className = 'word-chip' + (used.has(bi) ? ' used' : '');
      chip.textContent = item.text; chip.disabled = stDone || used.has(bi);
      chip.addEventListener('click', () => { if (!stDone && !used.has(bi)) { stSel.push(bi); renderBuilderZones(); } });
      stBankEl.appendChild(chip);
    });
  }

  function renderSentTrans() {
    const it = stQueue[stIdx]; stDone = false; stSel = [];
    stBank = shuffle([...it.he, ...it.dist].map((text, id) => ({ id, text })));
    $('st-idx').textContent = String(stIdx + 1); $('st-total').textContent = String(stQueue.length);
    $('st-progress').style.width = ((stIdx / stQueue.length) * 100) + '%';
    $('st-badge-cat').textContent = SENT_CAT_LABELS[it.cat] || '';
    $('st-prompt').textContent = it.ar;
    const hLine = $('st-hint-line'); hLine.innerHTML = `רמז: ${it.hint}`; hLine.style.display = stHintChk.checked ? 'block' : 'none';
    stAns.className = 'answer-zone'; stCheck.disabled = false; stClear.disabled = false;
    resetFeedback(stFb, stNext);
    renderBuilderZones();
  }

  stCheck.addEventListener('click', () => {
    if (stDone) return;
    if (!stSel.length) { showHintCard('💡 לא נבחרו מילים', 'לחצו על המילים מבנק המילים כדי להרכיב את התרגום בעברית לפני הבדיקה.'); return; }
    const it = stQueue[stIdx];
    const userAns = stSel.map(i => stBank[i].text).join(' ').trim();
    const okAns = it.he.join(' ').trim();
    stDone = true; stCheck.disabled = true; stClear.disabled = true;
    renderBuilderZones();
    if (userAns === okAns) {
      stScore += 1; $('st-score').textContent = String(stScore); stAns.classList.add('ok');
      stFb.className = 'feedback-box show ok'; stFb.innerHTML = `<strong>מדויק! ✓</strong> ${okAns}<br>${it.note}`;
    } else {
      stAns.classList.add('err'); stFb.className = 'feedback-box show err';
      stFb.innerHTML = `<strong>לא מדויק.</strong> התרגום הנכון: <strong>${okAns}</strong>`;
      showHintCard('💡 התרגום הנכון והסבר', `<strong>התרגום הנכון:</strong> ${okAns}<br><strong>בחרתם:</strong> ${userAns}<br><strong>הסבר:</strong> ${it.note} (${it.hint})`);
    }
    stNext.textContent = stIdx + 1 < stQueue.length ? 'למשפט הבא ←' : 'לסיכום הסבב ←';
    stNext.style.display = 'inline-flex';
  });
  stClear.addEventListener('click', () => { if (!stDone) { stSel = []; renderBuilderZones(); } });
  stNext.addEventListener('click', () => {
    hideHintCard();
    if (stIdx + 1 < stQueue.length) { stIdx += 1; renderSentTrans(); }
    else finishRound($('st-progress'), stCard, $('st-done-banner'), $('st-done-text'), `תרגמתם נכון ${stScore} מתוך ${stQueue.length} משפטים.`);
  });
  stHintChk.addEventListener('change', () => { $('st-hint-line').style.display = stHintChk.checked ? 'block' : 'none'; });
  stCat.addEventListener('change', startSentTrans); stCount.addEventListener('change', startSentTrans);
  on('st-restart-btn', 'click', startSentTrans); on('st-done-restart', 'click', startSentTrans);

  // ---------- 12. שינוי מין וגוף ----------
  const smType = $('sm-type'), smCount = $('sm-count'), smTransChk = $('sm-show-trans');
  const smCard = $('sm-card'), smFb = $('sm-feedback'), smNext = $('sm-next-btn');
  let smQueue = [], smIdx = 0, smScore = 0, smDone = false;

  function startSentMorph() {
    hideHintCard();
    let pool = shuffle(MORPH_ITEMS.filter(m => smType.value === 'all' || m.type === smType.value));
    if (smCount.value !== 'all') pool = pool.slice(0, Number(smCount.value));
    smQueue = pool; smIdx = 0; smScore = 0; smDone = false;
    $('sm-score').textContent = '0'; $('sm-done-banner').classList.remove('show'); smCard.style.display = 'block';
    if (!smQueue.length) {
      $('sm-idx').textContent = '0'; $('sm-total').textContent = '0';
      $('sm-prompt').textContent = 'אין שאלות בסינון הזה'; $('sm-options').innerHTML = '';
      resetFeedback(smFb, smNext); return;
    }
    renderSentMorph();
  }

  function renderSentMorph() {
    const it = smQueue[smIdx]; smDone = false;
    $('sm-idx').textContent = String(smIdx + 1); $('sm-total').textContent = String(smQueue.length);
    $('sm-progress').style.width = ((smIdx / smQueue.length) * 100) + '%';
    $('sm-badge-from').textContent = `מקור: ${it.from}`; $('sm-badge-to').textContent = `יעד: ${it.to}`;
    $('sm-instruction').textContent = it.instr; $('sm-prompt').textContent = it.ar;
    const tEl = $('sm-translation');
    tEl.textContent = smTransChk.checked ? `תרגום המקור: ${it.he}` : '';
    tEl.style.display = smTransChk.checked ? 'block' : 'none';
    resetFeedback(smFb, smNext);

    const seen = new Set([it.correct]), opts = [{ text: it.correct, ok: true }];
    it.wrong.forEach(w => { if (!seen.has(w)) { seen.add(w); opts.push({ text: w, ok: false }); } });
    const optsBox = $('sm-options'); optsBox.innerHTML = '';
    shuffle(opts).forEach(opt => {
      const btn = document.createElement('button');
      btn.type = 'button'; btn.className = 'opt-btn ar-opt morph-opt'; btn.textContent = opt.text;
      btn.dataset.ok = opt.ok ? '1' : '0';
      btn.addEventListener('click', () => {
        if (smDone) return; smDone = true;
        optsBox.querySelectorAll('.opt-btn').forEach(b => { b.disabled = true; if (b.dataset.ok === '1') b.classList.add('correct'); });
        if (opt.ok) { smScore += 1; $('sm-score').textContent = String(smScore); smFb.className = 'feedback-box show ok'; smFb.innerHTML = `<strong>מדויק! ✓</strong> ${it.note}`; }
        else { btn.classList.add('wrong'); smFb.className = 'feedback-box show err'; smFb.innerHTML = '<strong>לא מדויק.</strong>'; showHintCard('💡 למה זו טעות ומה התשובה הנכונה', `<strong>תשובה נכונה:</strong> <span class="arabic">${it.correct}</span><br><strong>הסבר:</strong> ${it.note}`); }
        smNext.textContent = smIdx + 1 < smQueue.length ? 'לשאלה הבאה ←' : 'לסיכום הסבב ←';
        smNext.style.display = 'inline-flex';
      });
      optsBox.appendChild(btn);
    });
  }

  smNext.addEventListener('click', () => {
    hideHintCard();
    if (smIdx + 1 < smQueue.length) { smIdx += 1; renderSentMorph(); }
    else finishRound($('sm-progress'), smCard, $('sm-done-banner'), $('sm-done-text'), `המרתם נכון ${smScore} מתוך ${smQueue.length} משפטים.`);
  });
  smTransChk.addEventListener('change', () => {
    if (smQueue[smIdx]) { const el = $('sm-translation'); el.textContent = smTransChk.checked ? `תרגום המקור: ${smQueue[smIdx].he}` : ''; el.style.display = smTransChk.checked ? 'block' : 'none'; }
  });
  smType.addEventListener('change', startSentMorph); smCount.addEventListener('change', startSentMorph);
  on('sm-restart-btn', 'click', startSentMorph); on('sm-done-restart', 'click', startSentMorph);

  // ---------- 13. הטיות הפועל בעבר ----------
  const vcSrc = $('vc-source'), vcCount = $('vc-count'), vcCard = $('vc-card'), vcFb = $('vc-feedback'), vcNext = $('vc-next-btn');
  let vcQueue = [], vcIdx = 0, vcScore = 0, vcDone = false;

  function startVerbConj() {
    hideHintCard();
    const pairs = [];
    getFilteredVerbs(vcSrc.value).forEach(verb => PRONOUNS.forEach((pron, pIdx) => pairs.push({ verb, pron, pIdx })));
    vcQueue = shuffle(pairs).slice(0, Math.min(Number(vcCount.value), pairs.length));
    vcIdx = 0; vcScore = 0; vcDone = false;
    $('vc-score').textContent = '0'; $('vc-done-banner').classList.remove('show'); vcCard.style.display = 'block';
    if (!vcQueue.length) { $('vc-idx').textContent = '0'; $('vc-total').textContent = '0'; $('vc-prompt').textContent = 'אין פעלים בסינון הזה'; $('vc-options').innerHTML = ''; resetFeedback(vcFb, vcNext); return; }
    renderVerbConj();
  }

  function renderVerbConj() {
    const { verb, pron, pIdx } = vcQueue[vcIdx]; vcDone = false;
    $('vc-idx').textContent = String(vcIdx + 1); $('vc-total').textContent = String(vcQueue.length);
    $('vc-progress').style.width = ((vcIdx / vcQueue.length) * 100) + '%';
    $('vc-badge-binyan').innerHTML = `בניין <span class="arabic">${BINYAN_BY_NUM[verb.b].name}</span>`;
    $('vc-badge-src').textContent = VERB_SRC_LABELS[verb.src];
    $('vc-prompt').textContent = verb.he[pIdx];
    $('vc-sub').innerHTML = `בסיס הפועל: <span class="arabic">${verb.stem + FATHA}</span> (${verb.baseHe})`;
    resetFeedback(vcFb, vcNext);

    const keys = [pron.key];
    shuffle(pron.confusers).slice(0, 2).forEach(k => { if (!keys.includes(k)) keys.push(k); });
    shuffle(PRONOUNS.map(p => p.key)).forEach(k => { if (keys.length < 4 && !keys.includes(k)) keys.push(k); });

    const optsBox = $('vc-options'); optsBox.innerHTML = '';
    shuffle(keys.map(k => ({ pron: findPronoun(k), ar: conjPlain(verb.stem, k), ok: k === pron.key }))).forEach(opt => {
      const btn = document.createElement('button');
      btn.type = 'button'; btn.className = 'opt-btn ar-opt'; btn.textContent = opt.ar;
      btn.dataset.ok = opt.ok ? '1' : '0';
      btn.addEventListener('click', () => {
        if (vcDone) return; vcDone = true;
        optsBox.querySelectorAll('.opt-btn').forEach(b => { b.disabled = true; if (b.dataset.ok === '1') b.classList.add('correct'); });
        const rule = `גוף <strong>${pron.he}</strong> (<span class="arabic">${pron.ar}</span>) ← סיומת <span class="arabic suf-hl">${pron.sufDisplay}</span><br>צורה נכונה: <strong class="arabic">${conjHtml(verb.stem, pron.key)}</strong> (${verb.he[pIdx]})`;
        if (opt.ok) { vcScore += 1; $('vc-score').textContent = String(vcScore); vcFb.className = 'feedback-box show ok'; vcFb.innerHTML = `<strong>מדויק! ✓</strong> ${rule}`; }
        else {
          btn.classList.add('wrong'); vcFb.className = 'feedback-box show err'; vcFb.innerHTML = '<strong>לא מדויק.</strong>';
          const chosenHe = verb.he[PRONOUNS.findIndex(p => p.key === opt.pron.key)];
          showHintCard('💡 ההטיה הנכונה בעבר', `בחרתם <span class="arabic">${opt.ar}</span> (${chosenHe} – ${opt.pron.he}).<br>${rule}`);
        }
        vcNext.textContent = vcIdx + 1 < vcQueue.length ? 'לשאלה הבאה ←' : 'לסיכום הסבב ←';
        vcNext.style.display = 'inline-flex';
      });
      optsBox.appendChild(btn);
    });
  }

  vcNext.addEventListener('click', () => {
    hideHintCard();
    if (vcIdx + 1 < vcQueue.length) { vcIdx += 1; renderVerbConj(); }
    else finishRound($('vc-progress'), vcCard, $('vc-done-banner'), $('vc-done-text'), `עניתם נכון על ${vcScore} מתוך ${vcQueue.length} הטיות.`);
  });
  vcSrc.addEventListener('change', startVerbConj); vcCount.addEventListener('change', startVerbConj);
  on('vc-restart-btn', 'click', startVerbConj); on('vc-done-restart', 'click', startVerbConj);

  // ---------- 14. זיהוי בניין ----------
  const vbSrc = $('vb-source'), vbMode = $('vb-person-mode'), vbCount = $('vb-count'), vbTransChk = $('vb-show-trans');
  const vbCard = $('vb-card'), vbFb = $('vb-feedback'), vbNext = $('vb-next-btn');
  let vbQueue = [], vbIdx = 0, vbScore = 0, vbDone = false;

  function startVerbBinyan() {
    hideHintCard();
    const pool = getFilteredVerbs(vbSrc.value), cnt = Number(vbCount.value), items = [];
    if (vbMode.value === 'huwa') {
      const hi = PRONOUNS.findIndex(p => p.key === 'huwa');
      shuffle(pool).forEach(verb => items.push({ verb, pron: PRONOUNS[hi], pIdx: hi }));
    } else {
      for (let r = 0; r < 3; r++) shuffle(pool).forEach(verb => {
        const pi = Math.floor(Math.random() * PRONOUNS.length);
        items.push({ verb, pron: PRONOUNS[pi], pIdx: pi });
      });
    }
    vbQueue = items.slice(0, Math.min(cnt, items.length)); vbIdx = 0; vbScore = 0; vbDone = false;
    $('vb-score').textContent = '0'; $('vb-done-banner').classList.remove('show'); vbCard.style.display = 'block';
    if (!vbQueue.length) { $('vb-idx').textContent = '0'; $('vb-total').textContent = '0'; $('vb-prompt').textContent = 'אין פעלים בסינון הזה'; $('vb-options').innerHTML = ''; resetFeedback(vbFb, vbNext); return; }
    renderVerbBinyan();
  }

  function renderVerbBinyan() {
    const { verb, pron, pIdx } = vbQueue[vbIdx], tb = BINYAN_BY_NUM[verb.b]; vbDone = false;
    $('vb-idx').textContent = String(vbIdx + 1); $('vb-total').textContent = String(vbQueue.length);
    $('vb-progress').style.width = ((vbIdx / vbQueue.length) * 100) + '%';
    $('vb-badge-pron').textContent = `גוף: ${pron.he}`; $('vb-badge-src').textContent = VERB_SRC_LABELS[verb.src];
    $('vb-prompt').innerHTML = conjHtml(verb.stem, pron.key);
    $('vb-translation').textContent = vbTransChk.checked ? `תרגום: ${verb.he[pIdx]}` : 'זהו את הבניין (שימו לב לאותיות המוספות ולניקוד)';
    resetFeedback(vbFb, vbNext);

    const nums = [verb.b];
    shuffle(tb.confusers).forEach(n => { if (nums.length < 4 && !nums.includes(n)) nums.push(n); });
    shuffle(ACTIVE_BINYAN_NUMS).forEach(n => { if (nums.length < 4 && !nums.includes(n)) nums.push(n); });

    const optsBox = $('vb-options'); optsBox.innerHTML = '';
    shuffle(nums.map(n => ({ b: BINYAN_BY_NUM[n], ok: n === verb.b }))).forEach(opt => {
      const btn = document.createElement('button');
      btn.type = 'button'; btn.className = 'opt-btn ar-opt'; btn.textContent = opt.b.name;
      btn.dataset.ok = opt.ok ? '1' : '0';
      btn.addEventListener('click', () => {
        if (vbDone) return; vbDone = true;
        optsBox.querySelectorAll('.opt-btn').forEach(b => { b.disabled = true; if (b.dataset.ok === '1') b.classList.add('correct'); });
        const det = `<strong class="arabic">${tb.name}</strong> (בניין ${tb.num}) · בסיס: <span class="arabic">${verb.stem + FATHA}</span> (${verb.he[pIdx]})<br>סימן היכר: ${tb.mark}`;
        if (opt.ok) { vbScore += 1; $('vb-score').textContent = String(vbScore); vbFb.className = 'feedback-box show ok'; vbFb.innerHTML = `<strong>מדויק! ✓</strong> ${det}`; }
        else { btn.classList.add('wrong'); vbFb.className = 'feedback-box show err'; vbFb.innerHTML = '<strong>לא מדויק.</strong>'; showHintCard('💡 הבניין הנכון', `בחרתם <span class="arabic">${opt.b.name}</span>, אך התשובה הנכונה היא ${det}`); }
        vbNext.textContent = vbIdx + 1 < vbQueue.length ? 'לשאלה הבאה ←' : 'לסיכום הסבב ←';
        vbNext.style.display = 'inline-flex';
      });
      optsBox.appendChild(btn);
    });
  }

  vbNext.addEventListener('click', () => {
    hideHintCard();
    if (vbIdx + 1 < vbQueue.length) { vbIdx += 1; renderVerbBinyan(); }
    else finishRound($('vb-progress'), vbCard, $('vb-done-banner'), $('vb-done-text'), `זיהיתם נכון ${vbScore} מתוך ${vbQueue.length} בניינים.`);
  });
  vbTransChk.addEventListener('change', () => {
    const c = vbQueue[vbIdx];
    if (c) $('vb-translation').textContent = vbTransChk.checked ? `תרגום: ${c.verb.he[c.pIdx]}` : 'זהו את הבניין (שימו לב לאותיות המוספות ולניקוד)';
  });
  vbSrc.addEventListener('change', startVerbBinyan); vbMode.addEventListener('change', startVerbBinyan); vbCount.addEventListener('change', startVerbBinyan);
  on('vb-restart-btn', 'click', startVerbBinyan); on('vb-done-restart', 'click', startVerbBinyan);

  // ---------- 15. דף הסבר הטיות הפועל ורשימת הבניינים ----------
  const vgSel = $('guide-verb-select');
  function renderVerbGuide() {
    const v = VERBS[Number(vgSel.value) || 0], b = BINYAN_BY_NUM[v.b];
    $('guide-verb-col').innerHTML = `<span class="arabic" style="font-size:1.3rem;">${v.stem + FATHA}</span>`;
    $('guide-verb-meta').innerHTML = `בניין <span class="arabic">${b.name}</span> (${b.num}) · ${VERB_SRC_LABELS[v.src]}`;
    $('guide-table-body').innerHTML = PRONOUNS.map((p, i) =>
      `<tr><td class="ar-cell">${p.ar}</td><td style="font-weight:700;">${p.he}</td>` +
      `<td class="suf-cell">${p.sufDisplay}</td><td class="ar-cell">${conjHtml(v.stem, p.key)}</td>` +
      `<td style="color:var(--text-muted);font-weight:600;">${v.he[i]}</td></tr>`
    ).join('');
  }
  function initVerbGuide() {
    vgSel.innerHTML = VERBS.map((v, i) => `<option value="${i}">${v.stem + FATHA} – ${v.baseHe} (${BINYAN_BY_NUM[v.b].name})</option>`).join('');
    renderVerbGuide();
  }
  vgSel.addEventListener('change', renderVerbGuide);

  const bSearch = $('binyan-search'), bFilter = $('binyan-filter');
  function renderBinyanim() {
    const q = bSearch.value.trim(), ql = q.toLowerCase(), qn = stripDiacritics(q), courseOnly = bFilter.value === 'course';
    const fb = BINYANIM.filter(b =>
      !q || stripDiacritics(b.name).includes(qn) || (b.exampleStem && stripDiacritics(b.exampleStem).includes(qn)) ||
      b.exampleHe.toLowerCase().includes(ql) || b.meaning.toLowerCase().includes(ql) || stripDiacritics(b.meaning).includes(qn) ||
      b.mark.toLowerCase().includes(ql) || stripDiacritics(b.mark).includes(qn) || String(b.num) === q
    );
    $('binyan-count-chip').textContent = `${fb.length} בניינים`;
    const grid = $('binyan-cards-grid');
    grid.innerHTML = fb.length ? '' : '<div class="empty-msg" style="grid-column:1/-1;">לא נמצאו בניינים תואמים לחיפוש.</div>';
    fb.forEach(b => {
      const card = document.createElement('article');
      card.className = 'binyan-card' + (b.rare ? ' rare' : '');
      const ex = b.exampleStem
        ? `<div class="binyan-example"><span class="ar-ex">${b.exampleStem + FATHA}</span><span style="font-weight:700;color:#1e3a5f;">${b.exampleHe}</span></div>`
        : `<div class="binyan-example"><span style="font-weight:700;color:var(--text-muted);">${b.exampleHe}</span></div>`;
      const det = b.exampleStem
        ? `<details class="binyan-details"><summary>▾ הצג נטיית כל 10 הגופים (${b.exampleStem + FATHA})</summary><div class="mini-conj-grid">` +
          PRONOUNS.map(p => `<div class="mini-conj-item"><span>${p.he}</span><span class="ar-mini">${conjHtml(b.exampleStem, p.key)}</span></div>`).join('') +
          '</div></details>'
        : '';
      card.innerHTML = `<div class="binyan-head"><span class="binyan-name">${b.name}</span><span class="binyan-num">בניין ${b.num}${b.rare ? ' · נדיר' : ''}</span></div>${ex}<div class="binyan-desc">${b.meaning}</div><div class="binyan-mark">סימן היכר: ${b.mark}</div>${det}`;
      grid.appendChild(card);
    });

    const fv = VERBS.filter(v =>
      (!courseOnly || v.src !== 'extra') &&
      (!q || stripDiacritics(v.stem).includes(qn) || stripDiacritics(BINYAN_BY_NUM[v.b].name).includes(qn) ||
        v.baseHe.toLowerCase().includes(ql) || VERB_SRC_LABELS[v.src].includes(q))
    );
    $('verb-bank-count').textContent = `${fv.length} פעלים`;
    const list = $('verb-bank-list');
    list.innerHTML = fv.length ? '' : '<div class="empty-msg">לא נמצאו פעלים תואמים לחיפוש.</div>';
    fv.forEach(v => {
      const row = document.createElement('div'); row.className = 'verb-list-item';
      row.innerHTML = `<div class="glossary-ar">${v.stem + FATHA}</div><div class="glossary-he">${v.baseHe}</div><span class="binyan-pill">${BINYAN_BY_NUM[v.b].name}</span><span class="glossary-unit">${VERB_SRC_LABELS[v.src]}</span>`;
      list.appendChild(row);
    });
  }
  bSearch.addEventListener('input', renderBinyanim);
  bFilter.addEventListener('change', renderBinyanim);

  // ---------- INIT ----------
  runSafe('משחק זיכרון', startMemory);
  runSafe('תרגול מהיר', startQuiz);
  runSafe('רשימת מילים', renderGlossary);
  runSafe('أَل הידיעה', startAl);
  runSafe('הסבר יידוע', initAlGuide);
  runSafe('כינויי שייכות', startPoss);
  runSafe('הסבר שייכות', initPossGuide);
  runSafe('תרגום משפטים', startSentTrans);
  runSafe('שינוי מין וגוף', startSentMorph);
  runSafe('הטיה בעבר', startVerbConj);
  runSafe('זיהוי בניין', startVerbBinyan);
  runSafe('הסבר הטיות', initVerbGuide);
  runSafe('הבניינים', renderBinyanim);
})();
