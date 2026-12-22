// =========================================================================
// app.js — לוגיקת המשחקים, דפי ההסבר וכרטיסיית ההסבר הצפה
// =========================================================================

(() => {
  'use strict';

  const $ = id => document.getElementById(id);

  // ---------- 0. כרטיסיית הסבר צפה (לא חוסמת) לטעויות בכל המשחקים ----------
  const hintCardEl = $('hint-card');
  const hintCardTitleEl = $('hint-card-title');
  const hintCardBodyEl = $('hint-card-body');
  const hintCloseBtn = $('hint-close-btn');

  function showHintCard(title, html) {
    hintCardTitleEl.textContent = title;
    hintCardBodyEl.innerHTML = html;
    hintCardEl.classList.add('show');
    hintCardEl.setAttribute('aria-hidden', 'false');
  }

  function hideHintCard() {
    hintCardEl.classList.remove('show');
    hintCardEl.setAttribute('aria-hidden', 'true');
  }

  hintCloseBtn.addEventListener('click', hideHintCard);

  // ---------- 1. כלי עזר וניווט ----------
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

  function getUnitWords(unitId, dedupe = true) {
    const raw = unitId === 'all' ? VOCAB : VOCAB.filter(w => w.unit === unitId);
    if (!dedupe) return raw;
    const seen = new Set();
    return raw.filter(w => {
      if (seen.has(w.ar)) return false;
      seen.add(w.ar);
      return true;
    });
  }

  function populateUnitSelect(el) {
    el.innerHTML = '';
    UNITS.forEach(u => {
      const opt = document.createElement('option');
      opt.value = u.id;
      opt.textContent = u.label;
      el.appendChild(opt);
    });
  }

  function findPronoun(key) {
    return PRONOUNS.find(p => p.key === key);
  }

  function getFilteredVerbs(val) {
    if (val === 'all') return VERBS;
    if (val === 'course') return VERBS.filter(v => v.src === 'deck' || v.src === 'booklet');
    return VERBS.filter(v => v.b === Number(val));
  }

  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      hideHintCard();
      const target = btn.dataset.tab;
      document.querySelectorAll('.tab-btn').forEach(b => b.classList.toggle('active', b === btn));
      document.querySelectorAll('.panel').forEach(p => p.classList.toggle('active', p.id === 'panel-' + target));
    });
  });

  // ---------- 2. משחק זיכרון ----------
  const memUnitEl = $('mem-unit');
  const memGridEl = $('memory-grid');
  const memMatchedEl = $('mem-matched');
  const memTotalEl = $('mem-total');
  const memMovesEl = $('mem-moves');
  const memWinBanner = $('mem-win-banner');
  const memWinText = $('mem-win-text');
  const memPeekBtn = $('mem-peek-btn');

  populateUnitSelect(memUnitEl);

  let memPairsCount = 8;
  let memFlipped = [];
  let memMatched = 0;
  let memTotal = 8;
  let memMoves = 0;
  let memPendingReset = false;
  let memResetTimer = null;
  let memPeekTimer = null;
  let memIsPeeking = false;
  let memSelectedWords = [];

  function clearMemReset() {
    if (memResetTimer) {
      clearTimeout(memResetTimer);
      memResetTimer = null;
    }
    if (memPendingReset && memFlipped.length === 2) {
      memFlipped.forEach(c => c.classList.remove('flipped', 'wrong'));
      memFlipped = [];
      memPendingReset = false;
    }
  }

  function startMemoryGame() {
    hideHintCard();
    clearMemReset();
    if (memPeekTimer) {
      clearTimeout(memPeekTimer);
      memPeekTimer = null;
    }
    memIsPeeking = false;
    memPeekBtn.disabled = false;

    const pool = shuffle(getUnitWords(memUnitEl.value, true));
    memTotal = Math.min(memPairsCount, pool.length);
    memSelectedWords = pool.slice(0, memTotal);
    memMatched = 0;
    memMoves = 0;
    memFlipped = [];
    memPendingReset = false;

    memMatchedEl.textContent = '0';
    memTotalEl.textContent = String(memTotal);
    memMovesEl.textContent = '0';
    memWinBanner.classList.remove('show');

    const deck = [];
    memSelectedWords.forEach((w, i) => {
      deck.push({ pairId: i, lang: 'ar', text: w.ar });
      deck.push({ pairId: i, lang: 'he', text: w.he });
    });

    memGridEl.className = 'memory-grid cols-' + (memTotal <= 6 ? 6 : memTotal <= 8 ? 8 : memTotal <= 10 ? 10 : 12);
    memGridEl.innerHTML = '';

    shuffle(deck).forEach(cardData => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'mem-card lang-' + cardData.lang;
      btn.dataset.pairId = String(cardData.pairId);
      btn.dataset.lang = cardData.lang;

      const back = document.createElement('span');
      back.className = 'card-back';
      const mark = document.createElement('span');
      mark.className = 'card-back-mark';
      mark.textContent = '؟';
      const sub = document.createElement('span');
      sub.className = 'card-back-sub';
      sub.textContent = 'לחצו לפתיחה';
      back.append(mark, sub);

      const front = document.createElement('span');
      front.className = 'card-front';
      const tag = document.createElement('span');
      tag.className = 'lang-tag';
      tag.textContent = cardData.lang === 'ar' ? 'ערבית' : 'עברית';
      const txt = document.createElement('span');
      txt.textContent = cardData.text;
      front.append(tag, txt);

      btn.append(back, front);
      btn.addEventListener('click', () => handleMemoryCardClick(btn));
      memGridEl.appendChild(btn);
    });
  }

  function handleMemoryCardClick(cardEl) {
    if (memIsPeeking || cardEl.classList.contains('matched')) return;
    if (memPendingReset) clearMemReset();
    if (cardEl.classList.contains('flipped')) return;

    cardEl.classList.add('flipped');
    memFlipped.push(cardEl);

    if (memFlipped.length === 2) {
      memMoves += 1;
      memMovesEl.textContent = String(memMoves);

      const [a, b] = memFlipped;
      const isMatch = a.dataset.pairId === b.dataset.pairId && a.dataset.lang !== b.dataset.lang;

      if (isMatch) {
        a.classList.remove('flipped');
        b.classList.remove('flipped');
        a.classList.add('matched');
        b.classList.add('matched');
        memFlipped = [];
        memMatched += 1;
        memMatchedEl.textContent = String(memMatched);

        if (memMatched === memTotal) {
          memWinText.textContent = `התאמתם את כל ${memTotal} הזוגות ב-${memMoves} מהלכים.`;
          memWinBanner.classList.add('show');
        }
      } else {
        a.classList.add('wrong');
        b.classList.add('wrong');

        const wa = memSelectedWords[Number(a.dataset.pairId)];
        const wb = memSelectedWords[Number(b.dataset.pairId)];
        const bodyHtml = wa === wb
          ? 'שני הקלפים הם מאותו זוג, אך באותה השפה.'
          : `<ul><li><strong class="arabic">${wa.ar}</strong> = ${wa.he}</li><li><strong class="arabic">${wb.ar}</strong> = ${wb.he}</li></ul>`;
        showHintCard('💡 לא זוג תואם — הפירוש הנכון:', bodyHtml);

        memPendingReset = true;
        memResetTimer = setTimeout(() => {
          a.classList.remove('flipped', 'wrong');
          b.classList.remove('flipped', 'wrong');
          memFlipped = [];
          memPendingReset = false;
          memResetTimer = null;
        }, 950);
      }
    }
  }

  memPeekBtn.addEventListener('click', () => {
    if (memIsPeeking || memMatched === memTotal) return;
    clearMemReset();
    memIsPeeking = true;
    memPeekBtn.disabled = true;
    const cards = memGridEl.querySelectorAll('.mem-card:not(.matched)');
    cards.forEach(c => c.classList.add('peeking'));
    memPeekTimer = setTimeout(() => {
      cards.forEach(c => c.classList.remove('peeking'));
      memIsPeeking = false;
      memPeekBtn.disabled = false;
      memPeekTimer = null;
    }, 2000);
  });

  document.querySelectorAll('#mem-pairs-group .pill-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#mem-pairs-group .pill-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      memPairsCount = Number(btn.dataset.pairs);
      startMemoryGame();
    });
  });

  memUnitEl.addEventListener('change', startMemoryGame);
  $('mem-restart-btn').addEventListener('click', startMemoryGame);
  $('mem-win-restart').addEventListener('click', startMemoryGame);

  // ---------- 3. תרגול מהיר (ערבית → עברית) ----------
  const quizUnitEl = $('quiz-unit');
  const quizCountEl = $('quiz-count');
  const quizIdxEl = $('quiz-idx');
  const quizTotalEl = $('quiz-total');
  const quizScoreEl = $('quiz-score');
  const quizProgressEl = $('quiz-progress');
  const quizBadgeEl = $('quiz-badge-unit');
  const quizPromptEl = $('quiz-prompt');
  const quizOptionsEl = $('quiz-options');
  const quizFeedbackEl = $('quiz-feedback');
  const quizNextBtn = $('quiz-next-btn');
  const quizCardEl = $('quiz-card');
  const quizDoneBanner = $('quiz-done-banner');
  const quizDoneText = $('quiz-done-text');

  populateUnitSelect(quizUnitEl);
  let quizQueue = [], quizCurrent = 0, quizScore = 0, quizAnswered = false;

  function startQuiz() {
    hideHintCard();
    const pool = shuffle(getUnitWords(quizUnitEl.value, true));
    quizQueue = quizCountEl.value === 'all' ? pool : pool.slice(0, Number(quizCountEl.value));
    quizCurrent = 0;
    quizScore = 0;
    quizAnswered = false;
    quizScoreEl.textContent = '0';
    quizDoneBanner.classList.remove('show');
    quizCardEl.style.display = 'block';
    renderQuizQuestion();
  }

  function renderQuizQuestion() {
    const word = quizQueue[quizCurrent];
    quizAnswered = false;
    quizIdxEl.textContent = String(quizCurrent + 1);
    quizTotalEl.textContent = String(quizQueue.length);
    quizProgressEl.style.width = ((quizCurrent / quizQueue.length) * 100) + '%';
    quizBadgeEl.textContent = UNIT_SHORT[word.unit] || '';
    quizPromptEl.textContent = word.ar;
    quizFeedbackEl.className = 'feedback-box';
    quizFeedbackEl.innerHTML = '';
    quizNextBtn.style.display = 'none';

    const distractors = [];
    const seenHe = new Set([word.he]);
    const candidates = shuffle(getUnitWords(quizUnitEl.value === 'all' ? 'all' : quizUnitEl.value, true)).concat(shuffle(VOCAB));
    for (const c of candidates) {
      if (!seenHe.has(c.he)) {
        seenHe.add(c.he);
        distractors.push({ he: c.he, ar: c.ar });
        if (distractors.length === 3) break;
      }
    }

    const opts = shuffle([{ he: word.he, ar: word.ar, correct: true }, ...distractors.map(d => ({ ...d, correct: false }))]);
    quizOptionsEl.innerHTML = '';

    opts.forEach(opt => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'opt-btn';
      btn.textContent = opt.he;
      btn.dataset.correct = opt.correct ? '1' : '0';
      btn.addEventListener('click', () => {
        if (quizAnswered) return;
        quizAnswered = true;
        quizOptionsEl.querySelectorAll('.opt-btn').forEach(b => {
          b.disabled = true;
          if (b.dataset.correct === '1') b.classList.add('correct');
        });
        if (opt.correct) {
          quizScore += 1;
          quizScoreEl.textContent = String(quizScore);
          quizFeedbackEl.className = 'feedback-box show ok';
          quizFeedbackEl.innerHTML = `<strong>נכון מאוד! ✓</strong> <span class="arabic">${word.ar}</span> = ${word.he}`;
        } else {
          btn.classList.add('wrong');
          quizFeedbackEl.className = 'feedback-box show err';
          quizFeedbackEl.innerHTML = '<strong>לא בדיוק.</strong>';
          showHintCard('💡 התרגום הנכון', `התרגום של <strong class="arabic">${word.ar}</strong> הוא <strong>${word.he}</strong>.<br>״${opt.he}״ בערבית הוא <span class="arabic">${opt.ar}</span>.`);
        }
        quizNextBtn.textContent = quizCurrent + 1 < quizQueue.length ? 'לשאלה הבאה ←' : 'לסיכום הסבב ←';
        quizNextBtn.style.display = 'inline-flex';
      });
      quizOptionsEl.appendChild(btn);
    });
  }

  quizNextBtn.addEventListener('click', () => {
    hideHintCard();
    if (quizCurrent + 1 < quizQueue.length) {
      quizCurrent += 1;
      renderQuizQuestion();
    } else {
      quizProgressEl.style.width = '100%';
      quizCardEl.style.display = 'none';
      quizDoneText.textContent = `עניתם נכון על ${quizScore} מתוך ${quizQueue.length} מילים.`;
      quizDoneBanner.classList.add('show');
    }
  });
  quizUnitEl.addEventListener('change', startQuiz);
  quizCountEl.addEventListener('change', startQuiz);
  $('quiz-restart-btn').addEventListener('click', startQuiz);
  $('quiz-done-restart').addEventListener('click', startQuiz);

  // ---------- 4. רשימת מילים עם חיפוש ----------
  const glossarySearchEl = $('glossary-search');
  const glossaryUnitEl = $('glossary-unit');
  const glossaryListEl = $('glossary-list');
  const glossaryCountEl = $('glossary-count');
  populateUnitSelect(glossaryUnitEl);

  function renderGlossary() {
    const q = glossarySearchEl.value.trim();
    const qLower = q.toLowerCase();
    const qNorm = stripDiacritics(q);
    const unit = glossaryUnitEl.value;
    const list = VOCAB.filter(w =>
      (unit === 'all' || w.unit === unit) &&
      (!q || w.he.toLowerCase().includes(qLower) || stripDiacritics(w.ar).includes(qNorm))
    );
    glossaryCountEl.textContent = `${list.length} מילים`;
    glossaryListEl.innerHTML = list.length ? '' : '<div class="empty-msg">לא נמצאו מילים תואמות לחיפוש.</div>';
    list.forEach(w => {
      const row = document.createElement('div');
      row.className = 'glossary-item';
      row.innerHTML = `<div class="glossary-ar">${w.ar}</div><div class="glossary-he">${w.he}</div><span class="glossary-unit">${UNIT_SHORT[w.unit] || ''}</span>`;
      glossaryListEl.appendChild(row);
    });
  }
  glossarySearchEl.addEventListener('input', renderGlossary);
  glossaryUnitEl.addEventListener('change', renderGlossary);

  // ---------- 5. משחק أَل הידיעה ----------
  const alTypeSelect = $('al-type-select');
  const alCountSelect = $('al-count-select');
  const alShowTrans = $('al-show-trans');
  const alIdxEl = $('al-idx');
  const alTotalEl = $('al-total');
  const alScoreEl = $('al-score');
  const alProgressEl = $('al-progress');
  const alBadgeSrc = $('al-badge-source');
  const alBadgeType = $('al-badge-type');
  const alPromptEl = $('al-prompt');
  const alTransEl = $('al-translation');
  const alOptionsEl = $('al-options');
  const alFeedbackEl = $('al-feedback');
  const alNextBtn = $('al-next-btn');
  const alCardEl = $('al-card');
  const alDoneBanner = $('al-done-banner');
  const alDoneText = $('al-done-text');

  let alSource = 'all', alQueue = [], alCurrent = 0, alScore = 0, alAnswered = false;
  const TYPE_LABELS = { start: 'תחילת משפט / מילה', mid: 'אמצע משפט', double: '2 מילות יידוע' };

  function generateAlOptions(item) {
    const t = item.t;
    const flipPos = p => (p === 'start' ? 'mid' : 'start');
    const flipMode = m => (m === 'moon' ? 'sun' : 'moon');
    function render(cfg) {
      let html = item.tpl;
      let plain = item.tpl;
      cfg.forEach((c, i) => {
        const w = buildAlWord(c.pos, c.mode, t[i].f, t[i].v, t[i].r);
        plain = plain.replace('{' + i + '}', w);
        html = html.replace('{' + i + '}', '<span class="opt-hl">' + w + '</span>');
      });
      return { html, plain };
    }
    const correctCfg = t.map(x => ({ pos: x.pos, mode: x.mode }));
    const correctBuilt = render(correctCfg);
    const seen = new Set([correctBuilt.plain]);
    const options = [{ html: correctBuilt.html, plain: correctBuilt.plain, isCorrect: true }];

    function tryAdd(cfg) {
      if (options.length >= 3) return;
      const b = render(cfg);
      if (!seen.has(b.plain)) {
        seen.add(b.plain);
        options.push({ html: b.html, plain: b.plain, isCorrect: false });
      }
    }

    if (t.length === 1) {
      tryAdd([{ pos: flipPos(t[0].pos), mode: t[0].mode }]);
      tryAdd([{ pos: t[0].pos, mode: flipMode(t[0].mode) }]);
    } else {
      tryAdd(correctCfg.map((c, i) => (i === 1 ? { ...c, pos: flipPos(c.pos) } : { ...c })));
      tryAdd(correctCfg.map((c, i) => (i === 0 ? { ...c, mode: flipMode(c.mode) } : { ...c })));
      tryAdd(correctCfg.map(c => ({ pos: flipPos(c.pos), mode: c.mode })));
      tryAdd(correctCfg.map(c => ({ pos: c.pos, mode: flipMode(c.mode) })));
      tryAdd(correctCfg.map(c => ({ pos: flipPos(c.pos), mode: flipMode(c.mode) })));
    }
    return shuffle(options);
  }

  function renderAlPromptHtml(item) {
    let html = item.tpl;
    item.t.forEach((x, i) => {
      html = html.replace('{' + i + '}', '<span class="al-target">ال' + x.f + x.v + x.r + '</span>');
    });
    return html;
  }

  function buildAlExplanationHtml(item) {
    return '<ul>' + item.t.map(x => {
      const w = buildAlWord(x.pos, x.mode, x.f, x.v, x.r);
      const posDesc = x.pos === 'start'
        ? 'תחילת משפט/מילה ← <span class="arabic">أَ</span> (נשמעת)'
        : 'אמצע משפט ← <span class="arabic">ٱ</span> (ווסלה, לא נשמעת)';
      const modeDesc = x.mode === 'moon'
        ? `ירחית (<span class="arabic">${x.f}</span>) ← <span class="arabic">لْ</span> נשמעת עם סוכון`
        : `שמשית (<span class="arabic">${x.f}</span>) ← <span class="arabic">ل</span> שותקת + שַׁדָּה (<span class="arabic">ّ</span>)`;
      return `<li><strong class="arabic">${w}</strong>: ${posDesc} | ${modeDesc}.</li>`;
    }).join('') + '</ul>';
  }

  function startAlGame() {
    hideHintCard();
    let filtered = shuffle(AL_ITEMS.filter(item =>
      (alSource === 'all' || item.src === alSource) &&
      (alTypeSelect.value === 'all' || item.type === alTypeSelect.value)
    ));
    if (alCountSelect.value !== 'all') filtered = filtered.slice(0, Number(alCountSelect.value));
    alQueue = filtered;
    alCurrent = 0;
    alScore = 0;
    alAnswered = false;
    alScoreEl.textContent = '0';
    alDoneBanner.classList.remove('show');
    alCardEl.style.display = 'block';
    if (!alQueue.length) {
      alTotalEl.textContent = '0';
      alIdxEl.textContent = '0';
      alPromptEl.textContent = 'אין שאלות בסינון הזה';
      alOptionsEl.innerHTML = '';
      alFeedbackEl.classList.remove('show');
      alNextBtn.style.display = 'none';
      return;
    }
    renderAlQuestion();
  }

  function renderAlQuestion() {
    const item = alQueue[alCurrent];
    alAnswered = false;
    alIdxEl.textContent = String(alCurrent + 1);
    alTotalEl.textContent = String(alQueue.length);
    alProgressEl.style.width = ((alCurrent / alQueue.length) * 100) + '%';
    alBadgeSrc.textContent = item.src === 'deck' ? 'מהמצגת' : 'מהחוברת';
    alBadgeType.textContent = TYPE_LABELS[item.type];
    alPromptEl.innerHTML = renderAlPromptHtml(item);
    alTransEl.textContent = alShowTrans.checked ? `תרגום: ${item.he}` : '';
    alTransEl.style.display = alShowTrans.checked ? 'block' : 'none';
    alFeedbackEl.className = 'feedback-box';
    alFeedbackEl.innerHTML = '';
    alNextBtn.style.display = 'none';
    alOptionsEl.innerHTML = '';

    generateAlOptions(item).forEach(opt => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'opt-btn al-opt';
      btn.innerHTML = opt.html;
      btn.dataset.correct = opt.isCorrect ? '1' : '0';
      btn.addEventListener('click', () => {
        if (alAnswered) return;
        alAnswered = true;
        alOptionsEl.querySelectorAll('.opt-btn').forEach(b => {
          b.disabled = true;
          if (b.dataset.correct === '1') b.classList.add('correct');
        });
        const expHtml = `(${item.he})` + buildAlExplanationHtml(item);
        if (opt.isCorrect) {
          alScore += 1;
          alScoreEl.textContent = String(alScore);
          alFeedbackEl.className = 'feedback-box show ok';
          alFeedbackEl.innerHTML = `<strong>מדויק! ✓</strong> ${expHtml}`;
        } else {
          btn.classList.add('wrong');
          alFeedbackEl.className = 'feedback-box show err';
          alFeedbackEl.innerHTML = '<strong>לא מדויק.</strong>';
          showHintCard('💡 הניקוד הנכון של أَل הידיעה', expHtml);
        }
        alNextBtn.textContent = alCurrent + 1 < alQueue.length ? 'לשאלה הבאה ←' : 'לסיכום הסבב ←';
        alNextBtn.style.display = 'inline-flex';
      });
      alOptionsEl.appendChild(btn);
    });
  }

  alNextBtn.addEventListener('click', () => {
    hideHintCard();
    if (alCurrent + 1 < alQueue.length) {
      alCurrent += 1;
      renderAlQuestion();
    } else {
      alProgressEl.style.width = '100%';
      alCardEl.style.display = 'none';
      alDoneText.textContent = `עניתם נכון על ${alScore} מתוך ${alQueue.length} שאלות.`;
      alDoneBanner.classList.add('show');
    }
  });
  alShowTrans.addEventListener('change', () => {
    if (alQueue[alCurrent]) {
      alTransEl.textContent = alShowTrans.checked ? `תרגום: ${alQueue[alCurrent].he}` : '';
      alTransEl.style.display = alShowTrans.checked ? 'block' : 'none';
    }
  });
  document.querySelectorAll('#al-source-group .pill-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#al-source-group .pill-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      alSource = btn.dataset.source;
      startAlGame();
    });
  });
  alTypeSelect.addEventListener('change', startAlGame);
  alCountSelect.addEventListener('change', startAlGame);
  $('al-restart-btn').addEventListener('click', startAlGame);
  $('al-done-restart').addEventListener('click', startAlGame);

  // ---------- 6. דף הסבר أَل הידיעה ----------
  const algMoonEl = $('alg-moon-letters');
  const algSunEl = $('alg-sun-letters');
  const algWordSelect = $('alg-word-select');
  const algPreviewRule = $('alg-preview-rule');
  const algPreviewStart = $('alg-preview-start');
  const algPreviewMid = $('alg-preview-mid');
  const algExamplesTbody = $('alg-examples-tbody');
  let algFilterMode = 'all';

  function initAlGuide() {
    algMoonEl.textContent = MOON_LETTERS.join(' · ');
    algSunEl.textContent = SUN_LETTERS.join(' · ');

    algWordSelect.innerHTML = AL_GUIDE_WORDS.map((w, idx) =>
      `<option value="${idx}">${w.f + w.v + w.r} – ${w.he} (${w.mode === 'moon' ? 'ירחית' : 'שמשית'})</option>`
    ).join('');

    renderAlGuidePreview();
    renderAlGuideTable();
  }

  function renderAlGuidePreview() {
    const w = AL_GUIDE_WORDS[Number(algWordSelect.value) || 0];
    algPreviewRule.innerHTML = w.mode === 'moon'
      ? `🌙 אות ירחית (<span class="arabic">${w.f}</span>) ← <span class="arabic">لْ</span> נשמעת`
      : `☀️ אות שמשית (<span class="arabic">${w.f}</span>) ← <span class="arabic">ل</span> שותקת + <span class="arabic">ّ</span>`;
    algPreviewStart.textContent = buildAlWord('start', w.mode, w.f, w.v, w.r);
    algPreviewMid.textContent = buildAlWord('mid', w.mode, w.f, w.v, w.r);
  }

  function renderAlGuideTable() {
    const rows = AL_GUIDE_WORDS.filter(w => algFilterMode === 'all' || w.mode === algFilterMode);
    algExamplesTbody.innerHTML = rows.map(w => `
      <tr>
        <td class="ar-cell">${w.f + w.v + w.r}</td>
        <td style="font-weight:700;">${w.he}</td>
        <td><span class="badge ${w.mode === 'moon' ? 'indigo' : 'amber'}">${w.mode === 'moon' ? '🌙 ירחית' : '☀️ שמשית'} (${w.f})</span></td>
        <td class="ar-cell">${buildAlWord('start', w.mode, w.f, w.v, w.r)}</td>
        <td class="ar-cell">${buildAlWord('mid', w.mode, w.f, w.v, w.r)}</td>
      </tr>
    `).join('');
  }

  algWordSelect.addEventListener('change', renderAlGuidePreview);
  document.querySelectorAll('#alg-filter-group .pill-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#alg-filter-group .pill-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      algFilterMode = btn.dataset.mode;
      renderAlGuideTable();
    });
  });

  // ---------- 7. משחק כינויי שייכות ----------
  const possCountEl = $('poss-count');
  const possIdxEl = $('poss-idx');
  const possTotalEl = $('poss-total');
  const possScoreEl = $('poss-score');
  const possProgressEl = $('poss-progress');
  const possBadgeGender = $('poss-badge-gender');
  const possBadgeNoun = $('poss-badge-noun');
  const possPromptEl = $('poss-prompt');
  const possSubEl = $('poss-sub');
  const possOptionsEl = $('poss-options');
  const possFeedbackEl = $('poss-feedback');
  const possNextBtn = $('poss-next-btn');
  const possCardEl = $('poss-card');
  const possDoneBanner = $('poss-done-banner');
  const possDoneText = $('poss-done-text');

  let possGender = 'all', possQueue = [], possCurrent = 0, possScore = 0, possAnswered = false;

  function startPossGame() {
    hideHintCard();
    const nounsPool = possGender === 'all' ? POSS_NOUNS : POSS_NOUNS.filter(n => n.g === possGender);
    const allPairs = [];
    nounsPool.forEach(noun => POSS_SUFFIXES.forEach(suf => allPairs.push({ noun, suf })));
    possQueue = shuffle(allPairs).slice(0, Math.min(Number(possCountEl.value), allPairs.length));
    possCurrent = 0;
    possScore = 0;
    possAnswered = false;
    possScoreEl.textContent = '0';
    possDoneBanner.classList.remove('show');
    possCardEl.style.display = 'block';
    renderPossQuestion();
  }

  function renderPossQuestion() {
    const { noun, suf } = possQueue[possCurrent];
    possAnswered = false;
    possIdxEl.textContent = String(possCurrent + 1);
    possTotalEl.textContent = String(possQueue.length);
    possProgressEl.style.width = ((possCurrent / possQueue.length) * 100) + '%';
    possBadgeGender.textContent = noun.g === 'm' ? 'זכר' : 'נקבה (ة ← ت)';
    possBadgeNoun.innerHTML = `<span class="arabic">${noun.base}</span>`;
    possPromptEl.textContent = `${noun.art} ${suf.label}`;
    possSubEl.innerHTML = `שם העצם הבסיסי: <span class="arabic">${noun.base}</span> (${noun.he})`;
    possFeedbackEl.className = 'feedback-box';
    possFeedbackEl.innerHTML = '';
    possNextBtn.style.display = 'none';

    const correctAr = possPlain(noun, suf.key);
    const seen = new Set([correctAr]);
    const opts = [{ arText: correctAr, isCorrect: true, kind: 'ok', sufKey: suf.key }];

    const useTaTrap = noun.g === 'f' && Math.random() < 0.65;
    if (useTaTrap) {
      const taTrap = noun.base + suf.suf;
      if (!seen.has(taTrap)) {
        seen.add(taTrap);
        opts.push({ arText: taTrap, isCorrect: false, kind: 'ta', sufKey: suf.key });
      }
    } else {
      const alTrap = noun.trapAl + suf.suf;
      if (!seen.has(alTrap)) {
        seen.add(alTrap);
        opts.push({ arText: alTrap, isCorrect: false, kind: 'al', sufKey: suf.key });
      }
    }

    const candKeys = shuffle(suf.confusers).concat(shuffle(POSS_SUFFIXES.map(s => s.key)));
    for (const k of candKeys) {
      if (opts.length >= 4) break;
      const txt = possPlain(noun, k);
      if (!seen.has(txt)) {
        seen.add(txt);
        opts.push({ arText: txt, isCorrect: false, kind: 'suf', sufKey: k });
      }
    }

    possOptionsEl.innerHTML = '';
    shuffle(opts).forEach(opt => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'opt-btn ar-opt poss-opt';
      btn.textContent = opt.arText;
      btn.dataset.correct = opt.isCorrect ? '1' : '0';
      btn.addEventListener('click', () => {
        if (possAnswered) return;
        possAnswered = true;
        possOptionsEl.querySelectorAll('.opt-btn').forEach(b => {
          b.disabled = true;
          if (b.dataset.correct === '1') b.classList.add('correct');
        });
        const femNote = noun.g === 'f' ? ' · בנקבה <span class="arabic">ة</span> הופכת ל-<span class="arabic">ت</span>' : '';
        const ruleLine = `<strong class="arabic">${possHtml(noun, suf.key)}</strong> = ${noun.art} ${suf.label} (סיומת <span class="arabic suf-hl">${suf.display}</span>, ללא <span class="arabic">ال</span>${femNote}).`;
        if (opt.isCorrect) {
          possScore += 1;
          possScoreEl.textContent = String(possScore);
          possFeedbackEl.className = 'feedback-box show ok';
          possFeedbackEl.innerHTML = `<strong>מדויק! ✓</strong> ${ruleLine}`;
        } else {
          btn.classList.add('wrong');
          possFeedbackEl.className = 'feedback-box show err';
          possFeedbackEl.innerHTML = '<strong>לא מדויק.</strong>';
          let why = '';
          if (opt.kind === 'al') why = 'שם עם כינוי קניין הוא כבר מיודע — לא מוסיפים <span class="arabic">ال</span>!<br>';
          else if (opt.kind === 'ta') why = 'בשם עצם בנקבה שמסתיים ב-<span class="arabic">ة</span>, היא הופכת ל-<span class="arabic">ت</span> לפני הסיומת.<br>';
          else {
            const wrongSuf = findPoss(opt.sufKey);
            why = `בחרתם <span class="arabic">${opt.arText}</span> (${noun.art} ${wrongSuf.label}).<br>`;
          }
          showHintCard('💡 הסבר כינוי השייכות הנכון', `${why}${ruleLine}`);
        }
        possNextBtn.textContent = possCurrent + 1 < possQueue.length ? 'לשאלה הבאה ←' : 'לסיכום הסבב ←';
        possNextBtn.style.display = 'inline-flex';
      });
      possOptionsEl.appendChild(btn);
    });
  }

  possNextBtn.addEventListener('click', () => {
    hideHintCard();
    if (possCurrent + 1 < possQueue.length) {
      possCurrent += 1;
      renderPossQuestion();
    } else {
      possProgressEl.style.width = '100%';
      possCardEl.style.display = 'none';
      possDoneText.textContent = `עניתם נכון על ${possScore} מתוך ${possQueue.length} שאלות.`;
      possDoneBanner.classList.add('show');
    }
  });
  document.querySelectorAll('#poss-gender-group .pill-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#poss-gender-group .pill-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      possGender = btn.dataset.gender;
      startPossGame();
    });
  });
  possCountEl.addEventListener('change', startPossGame);
  $('poss-restart-btn').addEventListener('click', startPossGame);
  $('poss-done-restart').addEventListener('click', startPossGame);

  // ---------- 8. דף הסבר כינויי שייכות ----------
  const possGuideNounSelect = $('poss-guide-noun-select');
  const possGuideMeta = $('poss-guide-meta');
  const possGuideCol = $('poss-guide-col');
  const possGuideTbody = $('poss-guide-tbody');

  function initPossGuide() {
    possGuideNounSelect.innerHTML = POSS_NOUNS.map((n, idx) =>
      `<option value="${idx}">${n.base} – ${n.he} (${n.g === 'm' ? 'זכר' : 'נקבה'})</option>`
    ).join('');
    renderPossGuideTable();
  }

  function renderPossGuideTable() {
    const noun = POSS_NOUNS[Number(possGuideNounSelect.value) || 0];
    possGuideCol.innerHTML = `<span class="arabic" style="font-size:1.3rem;">${noun.base}</span>`;
    possGuideMeta.innerHTML = noun.g === 'm'
      ? `זכר · <span class="arabic">${noun.base}</span> (ללא <span class="arabic">ال</span>)`
      : `נקבה · <span class="arabic">ة ← ت</span> לפני הסיומת`;
    possGuideTbody.innerHTML = POSS_SUFFIXES.map(s => `
      <tr>
        <td style="font-weight:700;">${s.label}</td>
        <td class="suf-cell">${s.display}</td>
        <td class="ar-cell">${possHtml(noun, s.key)}</td>
        <td style="color:var(--text-muted); font-weight:600;">${noun.art} ${s.label}</td>
      </tr>
    `).join('');
  }
  possGuideNounSelect.addEventListener('change', renderPossGuideTable);

  // ---------- 9. משחק תרגום משפטים עם בנק מילים בעברית ----------
  const stCatEl = $('st-cat');
  const stCountEl = $('st-count');
  const stShowHintEl = $('st-show-hint');
  const stIdxEl = $('st-idx');
  const stTotalEl = $('st-total');
  const stScoreEl = $('st-score');
  const stProgressEl = $('st-progress');
  const stBadgeCat = $('st-badge-cat');
  const stPromptEl = $('st-prompt');
  const stHintLine = $('st-hint-line');
  const stAnswerZone = $('st-answer-zone');
  const stBankZone = $('st-bank-zone');
  const stCheckBtn = $('st-check-btn');
  const stClearBtn = $('st-clear-btn');
  const stFeedbackEl = $('st-feedback');
  const stNextBtn = $('st-next-btn');
  const stCardEl = $('st-card');
  const stDoneBanner = $('st-done-banner');
  const stDoneText = $('st-done-text');

  let stQueue = [], stCurrent = 0, stScore = 0, stAnswered = false;
  let stBank = [];     // [{ id, text }]
  let stSelected = []; // [bankIndex]

  function startSentTransGame() {
    hideHintCard();
    let pool = shuffle(SENTENCE_TRANS.filter(s => stCatEl.value === 'all' || s.cat === stCatEl.value));
    if (stCountEl.value !== 'all') pool = pool.slice(0, Number(stCountEl.value));
    stQueue = pool;
    stCurrent = 0;
    stScore = 0;
    stAnswered = false;
    stScoreEl.textContent = '0';
    stDoneBanner.classList.remove('show');
    stCardEl.style.display = 'block';
    renderSentTransQuestion();
  }

  function renderSentBuilderZones() {
    const usedSet = new Set(stSelected);

    // Answer zone
    stAnswerZone.innerHTML = '';
    if (!stSelected.length) {
      const ph = document.createElement('span');
      ph.className = 'answer-placeholder';
      ph.textContent = 'לחצו על מילים למטה כדי להרכיב את התרגום בעברית (לחיצה על מילה כאן תחזיר אותה למטה)';
      stAnswerZone.appendChild(ph);
    } else {
      stSelected.forEach((bankIdx, pos) => {
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'word-chip selected';
        chip.textContent = stBank[bankIdx].text;
        chip.disabled = stAnswered;
        chip.addEventListener('click', () => {
          if (stAnswered) return;
          stSelected.splice(pos, 1);
          renderSentBuilderZones();
        });
        stAnswerZone.appendChild(chip);
      });
    }

    // Bank zone
    stBankZone.innerHTML = '';
    stBank.forEach((item, bankIdx) => {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'word-chip' + (usedSet.has(bankIdx) ? ' used' : '');
      chip.textContent = item.text;
      chip.disabled = stAnswered || usedSet.has(bankIdx);
      chip.addEventListener('click', () => {
        if (stAnswered || usedSet.has(bankIdx)) return;
        stSelected.push(bankIdx);
        renderSentBuilderZones();
      });
      stBankZone.appendChild(chip);
    });
  }

  function renderSentTransQuestion() {
    const item = stQueue[stCurrent];
    stAnswered = false;
    stSelected = [];
    stBank = shuffle([...item.he, ...item.dist].map((text, id) => ({ id, text })));

    stIdxEl.textContent = String(stCurrent + 1);
    stTotalEl.textContent = String(stQueue.length);
    stProgressEl.style.width = ((stCurrent / stQueue.length) * 100) + '%';
    stBadgeCat.textContent = SENT_CAT_LABELS[item.cat] || '';
    stPromptEl.textContent = item.ar;

    stHintLine.innerHTML = `רמז: ${item.hint}`;
    stHintLine.style.display = stShowHintEl.checked ? 'block' : 'none';

    stAnswerZone.className = 'answer-zone';
    stFeedbackEl.className = 'feedback-box';
    stFeedbackEl.innerHTML = '';
    stCheckBtn.disabled = false;
    stClearBtn.disabled = false;
    stNextBtn.style.display = 'none';

    renderSentBuilderZones();
  }

  stCheckBtn.addEventListener('click', () => {
    if (stAnswered) return;
    if (!stSelected.length) {
      showHintCard('💡 לא נבחרו מילים', 'לחצו על המילים מבנק המילים כדי להרכיב את התרגום בעברית לפני הלחיצה על "בדיקה".');
      return;
    }

    const item = stQueue[stCurrent];
    const userAnswer = stSelected.map(i => stBank[i].text).join(' ').trim();
    const correctAnswer = item.he.join(' ').trim();
    const isCorrect = userAnswer === correctAnswer;

    stAnswered = true;
    stCheckBtn.disabled = true;
    stClearBtn.disabled = true;
    renderSentBuilderZones();

    if (isCorrect) {
      stScore += 1;
      stScoreEl.textContent = String(stScore);
      stAnswerZone.classList.add('ok');
      stFeedbackEl.className = 'feedback-box show ok';
      stFeedbackEl.innerHTML = `<strong>מדויק! ✓</strong> ${correctAnswer}<br>${item.note}`;
    } else {
      stAnswerZone.classList.add('err');
      stFeedbackEl.className = 'feedback-box show err';
      stFeedbackEl.innerHTML = `<strong>לא מדויק.</strong> התרגום הנכון: <strong>${correctAnswer}</strong>`;
      showHintCard(
        '💡 התרגום הנכון והסבר',
        `<strong>התרגום הנכון:</strong> ${correctAnswer}<br><strong>בחרתם:</strong> ${userAnswer}<br><strong>הסבר:</strong> ${item.note} (${item.hint})`
      );
    }

    stNextBtn.textContent = stCurrent + 1 < stQueue.length ? 'למשפט הבא ←' : 'לסיכום הסבב ←';
    stNextBtn.style.display = 'inline-flex';
  });

  stClearBtn.addEventListener('click', () => {
    if (stAnswered) return;
    stSelected = [];
    renderSentBuilderZones();
  });

  stNextBtn.addEventListener('click', () => {
    hideHintCard();
    if (stCurrent + 1 < stQueue.length) {
      stCurrent += 1;
      renderSentTransQuestion();
    } else {
      stProgressEl.style.width = '100%';
      stCardEl.style.display = 'none';
      stDoneText.textContent = `תרגמתם נכון ${stScore} מתוך ${stQueue.length} משפטים.`;
      stDoneBanner.classList.add('show');
    }
  });

  stShowHintEl.addEventListener('change', () => {
    stHintLine.style.display = stShowHintEl.checked ? 'block' : 'none';
  });
  stCatEl.addEventListener('change', startSentTransGame);
  stCountEl.addEventListener('change', startSentTransGame);
  $('st-restart-btn').addEventListener('click', startSentTransGame);
  $('st-done-restart').addEventListener('click', startSentTransGame);

  // ---------- 10. משחק שינוי מין / גוף ----------
  const smTypeEl = $('sm-type');
  const smCountEl = $('sm-count');
  const smShowTransEl = $('sm-show-trans');
  const smIdxEl = $('sm-idx');
  const smTotalEl = $('sm-total');
  const smScoreEl = $('sm-score');
  const smProgressEl = $('sm-progress');
  const smBadgeFrom = $('sm-badge-from');
  const smBadgeTo = $('sm-badge-to');
  const smInstructionEl = $('sm-instruction');
  const smPromptEl = $('sm-prompt');
  const smTransEl = $('sm-translation');
  const smOptionsEl = $('sm-options');
  const smFeedbackEl = $('sm-feedback');
  const smNextBtn = $('sm-next-btn');
  const smCardEl = $('sm-card');
  const smDoneBanner = $('sm-done-banner');
  const smDoneText = $('sm-done-text');

  let smQueue = [], smCurrent = 0, smScore = 0, smAnswered = false;

  function startSentMorphGame() {
    hideHintCard();
    let pool = shuffle(MORPH_ITEMS.filter(m => smTypeEl.value === 'all' || m.type === smTypeEl.value));
    if (smCountEl.value !== 'all') pool = pool.slice(0, Number(smCountEl.value));
    smQueue = pool;
    smCurrent = 0;
    smScore = 0;
    smAnswered = false;
    smScoreEl.textContent = '0';
    smDoneBanner.classList.remove('show');
    smCardEl.style.display = 'block';
    renderSentMorphQuestion();
  }

  function renderSentMorphQuestion() {
    const item = smQueue[smCurrent];
    smAnswered = false;
    smIdxEl.textContent = String(smCurrent + 1);
    smTotalEl.textContent = String(smQueue.length);
    smProgressEl.style.width = ((smCurrent / smQueue.length) * 100) + '%';
    smBadgeFrom.textContent = `מקור: ${item.from}`;
    smBadgeTo.textContent = `יעד: ${item.to}`;
    smInstructionEl.textContent = item.instr;
    smPromptEl.textContent = item.ar;
    smTransEl.textContent = smShowTransEl.checked ? `תרגום המקור: ${item.he}` : '';
    smTransEl.style.display = smShowTransEl.checked ? 'block' : 'none';
    smFeedbackEl.className = 'feedback-box';
    smFeedbackEl.innerHTML = '';
    smNextBtn.style.display = 'none';

    const seen = new Set([item.correct]);
    const opts = [{ text: item.correct, isCorrect: true }];
    item.wrong.forEach(w => {
      if (!seen.has(w)) {
        seen.add(w);
        opts.push({ text: w, isCorrect: false });
      }
    });

    smOptionsEl.innerHTML = '';
    shuffle(opts).forEach(opt => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'opt-btn ar-opt morph-opt';
      btn.textContent = opt.text;
      btn.dataset.correct = opt.isCorrect ? '1' : '0';
      btn.addEventListener('click', () => {
        if (smAnswered) return;
        smAnswered = true;
        smOptionsEl.querySelectorAll('.opt-btn').forEach(b => {
          b.disabled = true;
          if (b.dataset.correct === '1') b.classList.add('correct');
        });
        const expHtml = `<strong>תשובה נכונה:</strong> <span class="arabic">${item.correct}</span><br><strong>הסבר:</strong> ${item.note}`;
        if (opt.isCorrect) {
          smScore += 1;
          smScoreEl.textContent = String(smScore);
          smFeedbackEl.className = 'feedback-box show ok';
          smFeedbackEl.innerHTML = `<strong>מדויק! ✓</strong> ${item.note}`;
        } else {
          btn.classList.add('wrong');
          smFeedbackEl.className = 'feedback-box show err';
          smFeedbackEl.innerHTML = '<strong>לא מדויק.</strong>';
          showHintCard('💡 למה זו טעות ומה התשובה הנכונה', expHtml);
        }
        smNextBtn.textContent = smCurrent + 1 < smQueue.length ? 'לשאלה הבאה ←' : 'לסיכום הסבב ←';
        smNextBtn.style.display = 'inline-flex';
      });
      smOptionsEl.appendChild(btn);
    });
  }

  smNextBtn.addEventListener('click', () => {
    hideHintCard();
    if (smCurrent + 1 < smQueue.length) {
      smCurrent += 1;
      renderSentMorphQuestion();
    } else {
      smProgressEl.style.width = '100%';
      smCardEl.style.display = 'none';
      smDoneText.textContent = `המרתם נכון ${smScore} מתוך ${smQueue.length} משפטים.`;
      smDoneBanner.classList.add('show');
    }
  });
  smShowTransEl.addEventListener('change', () => {
    if (smQueue[smCurrent]) {
      smTransEl.textContent = smShowTransEl.checked ? `תרגום המקור: ${smQueue[smCurrent].he}` : '';
      smTransEl.style.display = smShowTransEl.checked ? 'block' : 'none';
    }
  });
  smTypeEl.addEventListener('change', startSentMorphGame);
  smCountEl.addEventListener('change', startSentMorphGame);
  $('sm-restart-btn').addEventListener('click', startSentMorphGame);
  $('sm-done-restart').addEventListener('click', startSentMorphGame);

  // ---------- 11. משחק הטיות הפועל בעבר ----------
  const vcSourceEl = $('vc-source');
  const vcCountEl = $('vc-count');
  const vcIdxEl = $('vc-idx');
  const vcTotalEl = $('vc-total');
  const vcScoreEl = $('vc-score');
  const vcProgressEl = $('vc-progress');
  const vcBadgeBinyan = $('vc-badge-binyan');
  const vcBadgeSrc = $('vc-badge-src');
  const vcPromptEl = $('vc-prompt');
  const vcSubEl = $('vc-sub');
  const vcOptionsEl = $('vc-options');
  const vcFeedbackEl = $('vc-feedback');
  const vcNextBtn = $('vc-next-btn');
  const vcCardEl = $('vc-card');
  const vcDoneBanner = $('vc-done-banner');
  const vcDoneText = $('vc-done-text');
  let vcQueue = [], vcCurrent = 0, vcScore = 0, vcAnswered = false;

  function startVerbConjGame() {
    hideHintCard();
    const allPairs = [];
    getFilteredVerbs(vcSourceEl.value).forEach(verb =>
      PRONOUNS.forEach((pron, pIdx) => allPairs.push({ verb, pron, pIdx }))
    );
    vcQueue = shuffle(allPairs).slice(0, Math.min(Number(vcCountEl.value), allPairs.length));
    vcCurrent = 0;
    vcScore = 0;
    vcAnswered = false;
    vcScoreEl.textContent = '0';
    vcDoneBanner.classList.remove('show');
    vcCardEl.style.display = 'block';
    if (!vcQueue.length) {
      vcPromptEl.textContent = 'אין פעלים בסינון הזה';
      vcOptionsEl.innerHTML = '';
      return;
    }
    renderVerbConjQuestion();
  }

  function renderVerbConjQuestion() {
    const { verb, pron, pIdx } = vcQueue[vcCurrent];
    const binyan = BINYAN_BY_NUM[verb.b];
    vcAnswered = false;
    vcIdxEl.textContent = String(vcCurrent + 1);
    vcTotalEl.textContent = String(vcQueue.length);
    vcProgressEl.style.width = ((vcCurrent / vcQueue.length) * 100) + '%';
    vcBadgeBinyan.innerHTML = `בניין <span class="arabic">${binyan.name}</span>`;
    vcBadgeSrc.textContent = VERB_SRC_LABELS[verb.src];
    vcPromptEl.textContent = verb.he[pIdx];
    vcSubEl.innerHTML = `בסיס הפועל: <span class="arabic">${verb.stem + FATHA}</span> (${verb.baseHe})`;
    vcFeedbackEl.className = 'feedback-box';
    vcFeedbackEl.innerHTML = '';
    vcNextBtn.style.display = 'none';

    const chosenKeys = [pron.key];
    shuffle(pron.confusers).slice(0, 2).forEach(k => { if (!chosenKeys.includes(k)) chosenKeys.push(k); });
    shuffle(PRONOUNS.map(p => p.key)).forEach(k => { if (chosenKeys.length < 4 && !chosenKeys.includes(k)) chosenKeys.push(k); });

    vcOptionsEl.innerHTML = '';
    shuffle(chosenKeys.map(k => ({ pron: findPronoun(k), arText: conjPlain(verb.stem, k), isCorrect: k === pron.key }))).forEach(opt => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'opt-btn ar-opt';
      btn.textContent = opt.arText;
      btn.dataset.correct = opt.isCorrect ? '1' : '0';
      btn.addEventListener('click', () => {
        if (vcAnswered) return;
        vcAnswered = true;
        vcOptionsEl.querySelectorAll('.opt-btn').forEach(b => {
          b.disabled = true;
          if (b.dataset.correct === '1') b.classList.add('correct');
        });
        const ruleText = `גוף <strong>${pron.he}</strong> (<span class="arabic">${pron.ar}</span>) ← סיומת <span class="arabic suf-hl">${pron.sufDisplay}</span><br>צורה נכונה: <strong class="arabic">${conjHtml(verb.stem, pron.key)}</strong> (${verb.he[pIdx]})`;
        if (opt.isCorrect) {
          vcScore += 1;
          vcScoreEl.textContent = String(vcScore);
          vcFeedbackEl.className = 'feedback-box show ok';
          vcFeedbackEl.innerHTML = `<strong>מדויק! ✓</strong> ${ruleText}`;
        } else {
          btn.classList.add('wrong');
          const chosenHe = verb.he[PRONOUNS.findIndex(p => p.key === opt.pron.key)];
          vcFeedbackEl.className = 'feedback-box show err';
          vcFeedbackEl.innerHTML = '<strong>לא מדויק.</strong>';
          showHintCard('💡 ההטיה הנכונה בעבר', `בחרתם <span class="arabic">${opt.arText}</span> (${chosenHe} – ${opt.pron.he}).<br>${ruleText}`);
        }
        vcNextBtn.textContent = vcCurrent + 1 < vcQueue.length ? 'לשאלה הבאה ←' : 'לסיכום הסבב ←';
        vcNextBtn.style.display = 'inline-flex';
      });
      vcOptionsEl.appendChild(btn);
    });
  }

  vcNextBtn.addEventListener('click', () => {
    hideHintCard();
    if (vcCurrent + 1 < vcQueue.length) {
      vcCurrent += 1;
      renderVerbConjQuestion();
    } else {
      vcProgressEl.style.width = '100%';
      vcCardEl.style.display = 'none';
      vcDoneText.textContent = `עניתם נכון על ${vcScore} מתוך ${vcQueue.length} הטיות.`;
      vcDoneBanner.classList.add('show');
    }
  });
  vcSourceEl.addEventListener('change', startVerbConjGame);
  vcCountEl.addEventListener('change', startVerbConjGame);
  $('vc-restart-btn').addEventListener('click', startVerbConjGame);
  $('vc-done-restart').addEventListener('click', startVerbConjGame);

  // ---------- 12. משחק זיהוי בניין ----------
  const vbSourceEl = $('vb-source');
  const vbPersonModeEl = $('vb-person-mode');
  const vbCountEl = $('vb-count');
  const vbShowTrans = $('vb-show-trans');
  const vbIdxEl = $('vb-idx');
  const vbTotalEl = $('vb-total');
  const vbScoreEl = $('vb-score');
  const vbProgressEl = $('vb-progress');
  const vbBadgePron = $('vb-badge-pron');
  const vbBadgeSrc = $('vb-badge-src');
  const vbPromptEl = $('vb-prompt');
  const vbTransEl = $('vb-translation');
  const vbOptionsEl = $('vb-options');
  const vbFeedbackEl = $('vb-feedback');
  const vbNextBtn = $('vb-next-btn');
  const vbCardEl = $('vb-card');
  const vbDoneBanner = $('vb-done-banner');
  const vbDoneText = $('vb-done-text');
  let vbQueue = [], vbCurrent = 0, vbScore = 0, vbAnswered = false;

  function startVerbBinyanGame() {
    hideHintCard();
    const pool = getFilteredVerbs(vbSourceEl.value);
    const count = Number(vbCountEl.value);
    const allItems = [];
    if (vbPersonModeEl.value === 'huwa') {
      const huwaIdx = PRONOUNS.findIndex(p => p.key === 'huwa');
      shuffle(pool).forEach(verb => allItems.push({ verb, pron: PRONOUNS[huwaIdx], pIdx: huwaIdx }));
    } else {
      for (let r = 0; r < 3; r++) {
        shuffle(pool).forEach(verb => {
          const pIdx = Math.floor(Math.random() * PRONOUNS.length);
          allItems.push({ verb, pron: PRONOUNS[pIdx], pIdx });
        });
      }
    }
    vbQueue = allItems.slice(0, Math.min(count, allItems.length));
    vbCurrent = 0;
    vbScore = 0;
    vbAnswered = false;
    vbScoreEl.textContent = '0';
    vbDoneBanner.classList.remove('show');
    vbCardEl.style.display = 'block';
    if (!vbQueue.length) {
      vbPromptEl.textContent = 'אין פעלים בסינון הזה';
      vbOptionsEl.innerHTML = '';
      return;
    }
    renderVerbBinyanQuestion();
  }

  function renderVerbBinyanQuestion() {
    const { verb, pron, pIdx } = vbQueue[vbCurrent];
    const targetB = BINYAN_BY_NUM[verb.b];
    vbAnswered = false;
    vbIdxEl.textContent = String(vbCurrent + 1);
    vbTotalEl.textContent = String(vbQueue.length);
    vbProgressEl.style.width = ((vbCurrent / vbQueue.length) * 100) + '%';
    vbBadgePron.textContent = `גוף: ${pron.he}`;
    vbBadgeSrc.textContent = VERB_SRC_LABELS[verb.src];
    vbPromptEl.innerHTML = conjHtml(verb.stem, pron.key);
    vbTransEl.textContent = vbShowTrans.checked
      ? `תרגום: ${verb.he[pIdx]}`
      : 'זהו את הבניין (שימו לב לאותיות המוספות ולניקוד)';
    vbFeedbackEl.className = 'feedback-box';
    vbFeedbackEl.innerHTML = '';
    vbNextBtn.style.display = 'none';

    const chosen = [verb.b];
    shuffle(targetB.confusers).forEach(n => { if (chosen.length < 4 && !chosen.includes(n)) chosen.push(n); });
    shuffle(ACTIVE_BINYAN_NUMS).forEach(n => { if (chosen.length < 4 && !chosen.includes(n)) chosen.push(n); });

    vbOptionsEl.innerHTML = '';
    shuffle(chosen.map(n => ({ binyan: BINYAN_BY_NUM[n], isCorrect: n === verb.b }))).forEach(opt => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'opt-btn ar-opt';
      btn.textContent = opt.binyan.name;
      btn.dataset.correct = opt.isCorrect ? '1' : '0';
      btn.addEventListener('click', () => {
        if (vbAnswered) return;
        vbAnswered = true;
        vbOptionsEl.querySelectorAll('.opt-btn').forEach(b => {
          b.disabled = true;
          if (b.dataset.correct === '1') b.classList.add('correct');
        });
        const details = `<strong class="arabic">${targetB.name}</strong> (בניין ${targetB.num}) · צורת בסיס: <span class="arabic">${verb.stem + FATHA}</span> (${verb.he[pIdx]})<br>סימן היכר: ${targetB.mark}`;
        if (opt.isCorrect) {
          vbScore += 1;
          vbScoreEl.textContent = String(vbScore);
          vbFeedbackEl.className = 'feedback-box show ok';
          vbFeedbackEl.innerHTML = `<strong>מדויק! ✓</strong> ${details}`;
        } else {
          btn.classList.add('wrong');
          vbFeedbackEl.className = 'feedback-box show err';
          vbFeedbackEl.innerHTML = '<strong>לא מדויק.</strong>';
          showHintCard('💡 הבניין הנכון', `בחרתם <span class="arabic">${opt.binyan.name}</span>, אך התשובה הנכונה היא ${details}`);
        }
        vbNextBtn.textContent = vbCurrent + 1 < vbQueue.length ? 'לשאלה הבאה ←' : 'לסיכום הסבב ←';
        vbNextBtn.style.display = 'inline-flex';
      });
      vbOptionsEl.appendChild(btn);
    });
  }

  vbNextBtn.addEventListener('click', () => {
    hideHintCard();
    if (vbCurrent + 1 < vbQueue.length) {
      vbCurrent += 1;
      renderVerbBinyanQuestion();
    } else {
      vbProgressEl.style.width = '100%';
      vbCardEl.style.display = 'none';
      vbDoneText.textContent = `זיהיתם נכון ${vbScore} מתוך ${vbQueue.length} בניינים.`;
      vbDoneBanner.classList.add('show');
    }
  });
  vbShowTrans.addEventListener('change', () => {
    const cur = vbQueue[vbCurrent];
    if (cur) {
      vbTransEl.textContent = vbShowTrans.checked
        ? `תרגום: ${cur.verb.he[cur.pIdx]}`
        : 'זהו את הבניין (שימו לב לאותיות המוספות ולניקוד)';
    }
  });
  vbSourceEl.addEventListener('change', startVerbBinyanGame);
  vbPersonModeEl.addEventListener('change', startVerbBinyanGame);
  vbCountEl.addEventListener('change', startVerbBinyanGame);
  $('vb-restart-btn').addEventListener('click', startVerbBinyanGame);
  $('vb-done-restart').addEventListener('click', startVerbBinyanGame);

  // ---------- 13. דף הסבר הטיות הפועל ורשימת הבניינים ----------
  const guideVerbSelect = $('guide-verb-select');
  const guideVerbCol = $('guide-verb-col');
  const guideVerbMeta = $('guide-verb-meta');
  const guideTableBody = $('guide-table-body');

  function initVerbGuide() {
    guideVerbSelect.innerHTML = VERBS.map((v, i) =>
      `<option value="${i}">${v.stem + FATHA} – ${v.baseHe} (${BINYAN_BY_NUM[v.b].name})</option>`
    ).join('');
    renderVerbGuideTable();
  }

  function renderVerbGuideTable() {
    const verb = VERBS[Number(guideVerbSelect.value) || 0];
    const binyan = BINYAN_BY_NUM[verb.b];
    guideVerbCol.innerHTML = `<span class="arabic" style="font-size:1.3rem;">${verb.stem + FATHA}</span>`;
    guideVerbMeta.innerHTML = `בניין <span class="arabic">${binyan.name}</span> (${binyan.num}) · ${VERB_SRC_LABELS[verb.src]}`;
    guideTableBody.innerHTML = PRONOUNS.map((p, i) => `
      <tr>
        <td class="ar-cell">${p.ar}</td>
        <td style="font-weight:700;">${p.he}</td>
        <td class="suf-cell">${p.sufDisplay}</td>
        <td class="ar-cell">${conjHtml(verb.stem, p.key)}</td>
        <td style="color:var(--text-muted); font-weight:600;">${verb.he[i]}</td>
      </tr>
    `).join('');
  }
  guideVerbSelect.addEventListener('change', renderVerbGuideTable);

  const binyanSearchEl = $('binyan-search');
  const binyanFilterEl = $('binyan-filter');
  const binyanCardsGrid = $('binyan-cards-grid');
  const binyanCountChip = $('binyan-count-chip');
  const verbBankList = $('verb-bank-list');
  const verbBankCount = $('verb-bank-count');

  function renderBinyanimPage() {
    const q = binyanSearchEl.value.trim();
    const qLower = q.toLowerCase();
    const qNorm = stripDiacritics(q);
    const courseOnly = binyanFilterEl.value === 'course';

    const fb = BINYANIM.filter(b =>
      !q ||
      stripDiacritics(b.name).includes(qNorm) ||
      (b.exampleStem && stripDiacritics(b.exampleStem).includes(qNorm)) ||
      b.exampleHe.toLowerCase().includes(qLower) ||
      b.meaning.toLowerCase().includes(qLower) ||
      stripDiacritics(b.meaning).includes(qNorm) ||
      b.mark.toLowerCase().includes(qLower) ||
      stripDiacritics(b.mark).includes(qNorm) ||
      String(b.num) === q
    );

    binyanCountChip.textContent = `${fb.length} בניינים`;
    binyanCardsGrid.innerHTML = fb.length ? '' : '<div class="empty-msg" style="grid-column:1/-1;">לא נמצאו בניינים תואמים לחיפוש.</div>';

    fb.forEach(b => {
      const card = document.createElement('article');
      card.className = 'binyan-card' + (b.rare ? ' rare' : '');
      const ex = b.exampleStem
        ? `<div class="binyan-example"><span class="ar-ex">${b.exampleStem + FATHA}</span><span style="font-weight:700;color:#1e3a5f;">${b.exampleHe}</span></div>`
        : `<div class="binyan-example"><span style="font-weight:700;color:var(--text-muted);">${b.exampleHe}</span></div>`;
      const det = b.exampleStem
        ? `<details class="binyan-details"><summary>▾ הצג נטיית כל 10 הגופים (${b.exampleStem + FATHA})</summary><div class="mini-conj-grid">${PRONOUNS.map(p => `<div class="mini-conj-item"><span>${p.he}</span><span class="ar-mini">${conjHtml(b.exampleStem, p.key)}</span></div>`).join('')}</div></details>`
        : '';
      card.innerHTML = `<div class="binyan-head"><span class="binyan-name">${b.name}</span><span class="binyan-num">בניין ${b.num}${b.rare ? ' · נדיר' : ''}</span></div>${ex}<div class="binyan-desc">${b.meaning}</div><div class="binyan-mark">סימן היכר: ${b.mark}</div>${det}`;
      binyanCardsGrid.appendChild(card);
    });

    const fv = VERBS.filter(v =>
      (!courseOnly || v.src !== 'extra') &&
      (!q || stripDiacritics(v.stem).includes(qNorm) || stripDiacritics(BINYAN_BY_NUM[v.b].name).includes(qNorm) || v.baseHe.toLowerCase().includes(qLower) || VERB_SRC_LABELS[v.src].includes(q))
    );

    verbBankCount.textContent = `${fv.length} פעלים`;
    verbBankList.innerHTML = fv.length ? '' : '<div class="empty-msg">לא נמצאו פעלים תואמים לחיפוש.</div>';
    fv.forEach(v => {
      const row = document.createElement('div');
      row.className = 'verb-list-item';
      row.innerHTML = `<div class="glossary-ar">${v.stem + FATHA}</div><div class="glossary-he">${v.baseHe}</div><span class="binyan-pill">${BINYAN_BY_NUM[v.b].name}</span><span class="glossary-unit">${VERB_SRC_LABELS[v.src]}</span>`;
      verbBankList.appendChild(row);
    });
  }
  binyanSearchEl.addEventListener('input', renderBinyanimPage);
  binyanFilterEl.addEventListener('change', renderBinyanimPage);

  // ---------- INIT ----------
  startMemoryGame();
  startQuiz();
  renderGlossary();
  startAlGame();
  initAlGuide();
  startPossGame();
  initPossGuide();
  startSentTransGame();
  startSentMorphGame();
  startVerbConjGame();
  startVerbBinyanGame();
  initVerbGuide();
  renderBinyanimPage();
})();
