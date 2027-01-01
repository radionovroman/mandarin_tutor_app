(function () {
  "use strict";

  const { STORE, loadJSON, saveJSON, parseImportedText, mergeImportedRows } = window.StorageEngine;
  const { stopAllAudio, playChime, speakZh, speakFresh, playChainedCompletion } = window.AudioEngine;

  const ENTRIES = Array.isArray(window.__SEED_VOCAB__) ? window.__SEED_VOCAB__.slice() : [];
  const entryById = new Map(ENTRIES.map(e => [e.id, e]));

  const state = {
    tab: "deck",
    showPinyin: loadJSON(STORE.pinyin, true),
    soundOn: loadJSON(STORE.sound, true),
    learned: new Set(loadJSON(STORE.learned, [])),
    fcIndex: 0,
    fcFlipped: false,
    fcPool: [],
    quizCurrent: null,
    quizOptions: [],
    quizAnswered: false,
    quizScore: 0,
    quizStreak: 0,
    builderCurrent: null,
    builderBank: [],
    builderAnswer: [],
    builderSolved: false,
    aiOpen: false,
    traceEntryId: ENTRIES[0] ? ENTRIES[0].id : null,
    traceCharIndex: 0,
    traceDone: new Set() // "entryId:charIndex", this session only
  };

  // Load previously imported custom rows from localStorage
  const savedCustomRows = loadJSON(STORE.customRows, []);
  if (Array.isArray(savedCustomRows)) {
    savedCustomRows.forEach(row => {
      if (row && row.zh && !entryById.has(row.id)) {
        ENTRIES.push(row);
        entryById.set(row.id, row);
      }
    });
  }

  function esc(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function shuffle(arr) {
    const copy = arr.slice();
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = copy[i];
      copy[i] = copy[j];
      copy[j] = tmp;
    }
    return copy;
  }

  let toastTimer = null;
  function toast(msg) {
    const el = document.getElementById("toast");
    el.textContent = msg;
    el.classList.remove("hidden");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.add("hidden"), 2000);
  }

  function setLearned(id, isLearned) {
    if (isLearned) state.learned.add(id);
    else state.learned.delete(id);
    saveJSON(STORE.learned, Array.from(state.learned));
    updateGlobalCounters();
  }

  function updateGlobalCounters() {
    document.getElementById("learnedTabCount").textContent = state.learned.size;
    const left = ENTRIES.filter(e => !state.learned.has(e.id)).length;
    document.getElementById("builderLeftBadge").textContent = "Unlearned left: " + left;
    const sub = document.getElementById("brandSubText");
    if (sub) sub.textContent = ENTRIES.length + " Sheet Entries • Audio & Spaced Review";
  }

  function applyTogglesUI() {
    document.body.classList.toggle("hide-pinyin", !state.showPinyin);
    const pyBtn = document.getElementById("togglePinyinBtn");
    pyBtn.textContent = "Pinyin: " + (state.showPinyin ? "ON" : "OFF");
    pyBtn.classList.toggle("on", state.showPinyin);
    pyBtn.classList.toggle("off", !state.showPinyin);

    const sBtn = document.getElementById("toggleSoundBtn");
    sBtn.textContent = "Sound: " + (state.soundOn ? "ON" : "OFF");
    sBtn.classList.toggle("on", state.soundOn);
    sBtn.classList.toggle("off", !state.soundOn);
  }

  function switchTab(tabName) {
    state.tab = tabName;
    document.querySelectorAll(".tab-btn").forEach(btn => {
      btn.classList.toggle("active", btn.getAttribute("data-tab") === tabName);
    });
    document.querySelectorAll(".tab-panel").forEach(panel => {
      panel.classList.toggle("active", panel.id === "panel-" + tabName);
    });
    if (tabName === "deck") renderDeck();
    if (tabName === "flashcards") renderFlashcard();
    if (tabName === "quiz" && !state.quizCurrent) loadNextQuiz();
    if (tabName === "builder") loadBuilder(false);
    if (tabName === "trace") renderTrace();
    if (tabName === "learned") renderLearned();
    updateAiContextLabel();
  }

  document.getElementById("mainTabs").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-tab]");
    if (!btn) return;
    switchTab(btn.getAttribute("data-tab"));
  });

  // Study Deck
  function renderDeck() {
    const q = document.getElementById("deckSearch").value.trim().toLowerCase();
    const cat = document.getElementById("deckCategory").value;
    const st = document.getElementById("deckStatus").value;

    const items = ENTRIES.filter(e => {
      if (cat !== "All" && e.category !== cat) return false;
      const isL = state.learned.has(e.id);
      if (st === "learned" && !isL) return false;
      if (st === "unlearned" && isL) return false;
      if (q && !(e.zh.includes(q) || e.pinyin.toLowerCase().includes(q) || e.en.toLowerCase().includes(q))) {
        return false;
      }
      return true;
    });

    document.getElementById("deckCountBadge").textContent = items.length + " shown";
    const grid = document.getElementById("deckGrid");

    if (!items.length) {
      grid.innerHTML = '<div class="empty-state">No entries match your filter.</div>';
      return;
    }

    grid.innerHTML = items.map(e => {
      const isL = state.learned.has(e.id);
      return `
        <div class="entry-card ${isL ? "learned" : ""}" data-id="${e.id}">
          <div class="entry-top">
            <div>
              <div class="zh-text">${esc(e.zh)}</div>
              <div class="pinyin-text">${esc(e.pinyin)}</div>
              <div class="en-text">${esc(e.en)}</div>
            </div>
            <span class="badge ${isL ? "badge-success" : ""}">${isL ? "Learned" : esc(e.category)}</span>
          </div>
          <div class="entry-actions">
            <button type="button" class="btn btn-sm btn-info" data-action="play" data-id="${e.id}">1.0x</button>
            <button type="button" class="btn btn-sm" data-action="slow" data-id="${e.id}">0.65x</button>
            <button type="button" class="btn btn-sm" data-action="trace" data-id="${e.id}">Trace</button>
            <button type="button" class="btn btn-sm" data-action="note" data-id="${e.id}">Note &amp; Example</button>
            <button type="button" class="btn btn-sm ${isL ? "btn-warning" : "btn-success"}" data-action="toggle-learn" data-id="${e.id}">
              ${isL ? "Unmark" : "Mark Learned"}
            </button>
          </div>
          <div class="hidden" id="deck-extra-${e.id}">
            <div class="note-box"><strong>Note:</strong> ${esc(e.note)}</div>
            <div class="example-box">
              <div style="font-weight:700;">${esc(e.exampleZh)}</div>
              <div class="pinyin-text">${esc(e.examplePinyin)}</div>
              <div>${esc(e.exampleEn)}</div>
            </div>
          </div>
        </div>
      `;
    }).join("");
  }

  document.getElementById("deckSearch").addEventListener("input", renderDeck);
  document.getElementById("deckCategory").addEventListener("change", renderDeck);
  document.getElementById("deckStatus").addEventListener("change", renderDeck);

  document.getElementById("deckGrid").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-action]");
    if (!btn) return;
    const id = btn.getAttribute("data-id");
    const entry = entryById.get(id);
    if (!entry) return;
    const action = btn.getAttribute("data-action");
    if (action === "play") speakFresh(entry.zh, 1.0, state.soundOn);
    if (action === "slow") speakFresh(entry.zh, 0.65, state.soundOn);
    if (action === "trace") {
      openTraceSheet(id);
    }
    if (action === "note") {
      const extra = document.getElementById("deck-extra-" + id);
      if (extra) extra.classList.toggle("hidden");
    }
    if (action === "toggle-learn") {
      const next = !state.learned.has(id);
      setLearned(id, next);
      renderDeck();
      toast(next ? "Marked as Learned" : "Returned to Unlearned pool");
    }
  });

  // Flashcards
  function buildFlashcardPool() {
    const filter = document.getElementById("fcFilter").value;
    state.fcPool = ENTRIES.filter(e => {
      if (filter === "unlearned") return !state.learned.has(e.id);
      if (filter === "learned") return state.learned.has(e.id);
      return true;
    });
    if (state.fcIndex >= state.fcPool.length) state.fcIndex = 0;
  }

  function renderFlashcard() {
    buildFlashcardPool();
    const prog = document.getElementById("fcProgress");
    const box = document.getElementById("flashcardBox");
    if (!state.fcPool.length) {
      prog.textContent = "0 / 0";
      document.getElementById("fcTraceBtn").classList.add("hidden");
      document.getElementById("fcCategory").textContent = "Done";
      document.getElementById("fcZh").textContent = "All caught up!";
      document.getElementById("fcPinyin").textContent = "";
      document.getElementById("fcFront").classList.remove("hidden");
      document.getElementById("fcBack").classList.add("hidden");
      return;
    }
    const entry = state.fcPool[state.fcIndex];
    document.getElementById("fcTraceBtn").classList.remove("hidden");
    prog.textContent = (state.fcIndex + 1) + " / " + state.fcPool.length;
    document.getElementById("fcCategory").textContent = entry.category;
    document.getElementById("fcZh").textContent = entry.zh;
    document.getElementById("fcPinyin").textContent = entry.pinyin;
    document.getElementById("fcEn").textContent = entry.en;
    document.getElementById("fcNote").textContent = entry.note;
    document.getElementById("fcExZh").textContent = entry.exampleZh;
    document.getElementById("fcExPinyin").textContent = entry.examplePinyin;
    document.getElementById("fcExEn").textContent = entry.exampleEn;

    box.classList.toggle("flipped", state.fcFlipped);
    document.getElementById("fcFront").classList.toggle("hidden", state.fcFlipped);
    document.getElementById("fcBack").classList.toggle("hidden", !state.fcFlipped);
  }

  function flipFlashcard() {
    if (!state.fcPool.length) return;
    state.fcFlipped = !state.fcFlipped;
    renderFlashcard();
  }

  document.getElementById("fcFilter").addEventListener("change", () => {
    state.fcIndex = 0;
    state.fcFlipped = false;
    renderFlashcard();
  });
  document.getElementById("flashcardBox").addEventListener("click", (e) => {
    if (e.target.closest("button")) return;
    flipFlashcard();
  });
  document.getElementById("fcFlipBtn").addEventListener("click", flipFlashcard);
  document.getElementById("fcPrevBtn").addEventListener("click", () => {
    if (!state.fcPool.length) return;
    state.fcIndex = (state.fcIndex - 1 + state.fcPool.length) % state.fcPool.length;
    state.fcFlipped = false;
    renderFlashcard();
  });
  document.getElementById("fcSkipBtn").addEventListener("click", () => {
    if (!state.fcPool.length) return;
    state.fcIndex = (state.fcIndex + 1) % state.fcPool.length;
    state.fcFlipped = false;
    renderFlashcard();
  });
  document.getElementById("fcLearnNextBtn").addEventListener("click", () => {
    if (!state.fcPool.length) return;
    const entry = state.fcPool[state.fcIndex];
    setLearned(entry.id, true);
    state.fcFlipped = false;
    toast("Marked Learned");
    renderFlashcard();
  });
  document.getElementById("fcAudioBtn").addEventListener("click", () => {
    const entry = state.fcPool[state.fcIndex];
    if (entry) speakFresh(entry.zh, 1.0, state.soundOn);
  });
  document.getElementById("fcSlowBtn").addEventListener("click", () => {
    const entry = state.fcPool[state.fcIndex];
    if (entry) speakFresh(entry.zh, 0.65, state.soundOn);
  });
  document.getElementById("fcExAudioBtn").addEventListener("click", () => {
    const entry = state.fcPool[state.fcIndex];
    if (entry) speakFresh(entry.exampleZh, 1.0, state.soundOn);
  });
  document.getElementById("fcExSlowBtn").addEventListener("click", () => {
    const entry = state.fcPool[state.fcIndex];
    if (entry) speakFresh(entry.exampleZh, 0.65, state.soundOn);
  });

  // Quiz
  function loadNextQuiz() {
    const pool = ENTRIES.filter(e => !state.learned.has(e.id));
    const source = pool.length >= 4 ? pool : ENTRIES;
    const target = source[Math.floor(Math.random() * source.length)];
    const distractors = shuffle(ENTRIES.filter(e => e.id !== target.id)).slice(0, 3);
    state.quizCurrent = target;
    state.quizOptions = shuffle([target, ...distractors]);
    state.quizAnswered = false;
    renderQuiz();
  }

  function renderQuiz() {
    const target = state.quizCurrent;
    if (!target) return;
    const dir = document.getElementById("quizDir").value;
    document.getElementById("quizScore").textContent = "Score: " + state.quizScore + " | Streak: " + state.quizStreak;

    const qEl = document.getElementById("quizQuestion");
    const pEl = document.getElementById("quizPromptPinyin");
    if (dir === "zh2en") {
      qEl.textContent = target.zh;
      pEl.textContent = target.pinyin;
      pEl.classList.remove("hidden");
    } else {
      qEl.textContent = target.en;
      pEl.textContent = "";
      pEl.classList.add("hidden");
    }

    const optBox = document.getElementById("quizOptions");
    optBox.innerHTML = state.quizOptions.map(opt => {
      const label = dir === "zh2en" ? esc(opt.en) : esc(opt.zh);
      return `<button type="button" class="quiz-opt" data-opt-id="${opt.id}">${label}</button>`;
    }).join("");

    document.getElementById("quizReveal").classList.add("hidden");
    document.getElementById("quizTraceBtn").classList.toggle("hidden", dir === "en2zh" && !state.quizAnswered);
    updateAiContextLabel();
  }

  document.getElementById("quizDir").addEventListener("change", renderQuiz);
  document.getElementById("quizOptions").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-opt-id]");
    if (!btn || state.quizAnswered) return;
    state.quizAnswered = true;
    document.getElementById("quizTraceBtn").classList.remove("hidden");
    const picked = btn.getAttribute("data-opt-id");
    const target = state.quizCurrent;
    const ok = picked === target.id;

    if (ok) {
      state.quizScore += 1;
      state.quizStreak += 1;
      playChime(state.soundOn);
      speakZh(target.zh, 1.0, null, null, state.soundOn);
    } else {
      state.quizStreak = 0;
    }
    document.getElementById("quizScore").textContent = "Score: " + state.quizScore + " | Streak: " + state.quizStreak;

    document.querySelectorAll(".quiz-opt").forEach(b => {
      b.disabled = true;
      const oid = b.getAttribute("data-opt-id");
      if (oid === target.id) b.classList.add("correct");
      else if (oid === picked && !ok) b.classList.add("wrong");
    });

    const fb = document.getElementById("quizFeedback");
    fb.className = "builder-feedback " + (ok ? "ok" : "err");
    fb.textContent = ok ? "Correct! " + target.zh + " = " + target.en : "Not quite. Answer: " + target.zh + " — " + target.en;
    document.getElementById("quizNote").textContent = target.note;
    document.getElementById("quizExZh").textContent = target.exampleZh;
    document.getElementById("quizExPinyin").textContent = target.examplePinyin;
    document.getElementById("quizExEn").textContent = target.exampleEn;
    document.getElementById("quizReveal").classList.remove("hidden");
  });

  document.getElementById("quizSkipBtn").addEventListener("click", loadNextQuiz);
  document.getElementById("quizLearnBtn").addEventListener("click", () => {
    if (!state.quizCurrent) return;
    setLearned(state.quizCurrent.id, true);
    toast("Marked Learned");
    loadNextQuiz();
  });
  document.getElementById("quizAudioBtn").addEventListener("click", () => {
    if (state.quizCurrent) speakFresh(state.quizCurrent.zh, 1.0, state.soundOn);
  });
  document.getElementById("quizSlowBtn").addEventListener("click", () => {
    if (state.quizCurrent) speakFresh(state.quizCurrent.zh, 0.65, state.soundOn);
  });
  document.getElementById("quizExAudioBtn").addEventListener("click", () => {
    if (state.quizCurrent) speakFresh(state.quizCurrent.exampleZh, 1.0, state.soundOn);
  });
  document.getElementById("quizExSlowBtn").addEventListener("click", () => {
    if (state.quizCurrent) speakFresh(state.quizCurrent.exampleZh, 0.65, state.soundOn);
  });

  // Sentence Builder
  function loadBuilder(forceNew) {
    updateGlobalCounters();
    const pool = ENTRIES.filter(e => !state.learned.has(e.id));
    const activeView = document.getElementById("builderActiveView");
    const emptyView = document.getElementById("builderEmptyView");

    if (!pool.length) {
      state.builderCurrent = null;
      activeView.classList.add("hidden");
      emptyView.classList.remove("hidden");
      return;
    }

    activeView.classList.remove("hidden");
    emptyView.classList.add("hidden");

    if (!forceNew && state.builderCurrent && !state.learned.has(state.builderCurrent.id)) {
      renderBuilder();
      return;
    }

    const candidates = pool.length > 1 && state.builderCurrent
      ? pool.filter(e => e.id !== state.builderCurrent.id)
      : pool;
    const pick = candidates[Math.floor(Math.random() * candidates.length)];
    state.builderCurrent = pick;
    state.builderBank = shuffle(pick.tiles.map((text, idx) => ({ key: idx + "-" + text, text })));
    state.builderAnswer = [];
    state.builderSolved = false;
    renderBuilder();
  }

  function renderBuilder() {
    const entry = state.builderCurrent;
    if (!entry) return;
    document.getElementById("builderPromptEn").textContent = entry.en;

    const ansBox = document.getElementById("builderAnswer");
    ansBox.classList.toggle("solved", state.builderSolved);
    ansBox.innerHTML = state.builderAnswer.length
      ? state.builderAnswer.map((t, i) => `<button type="button" class="tile in-answer" data-ans-idx="${i}">${esc(t.text)}</button>`).join("")
      : '<span style="font-size:0.78rem;color:var(--muted);">Tap Chinese tiles below to build the sentence...</span>';

    const bankBox = document.getElementById("builderBank");
    bankBox.innerHTML = state.builderBank.length
      ? state.builderBank.map((t, i) => `<button type="button" class="tile" data-bank-idx="${i}">${esc(t.text)}</button>`).join("")
      : '<span style="font-size:0.78rem;color:var(--muted);">All tiles placed.</span>';

    const fb = document.getElementById("builderFeedback");
    const reveal = document.getElementById("builderReveal");
    if (state.builderSolved) {
      fb.className = "builder-feedback ok";
      fb.textContent = "Great job! You built the exact sentence.";
      fb.classList.remove("hidden");
      document.getElementById("builderRevealZh").textContent = entry.zh;
      document.getElementById("builderRevealPinyin").textContent = entry.pinyin;
      document.getElementById("builderRevealNote").textContent = entry.note;
      document.getElementById("builderExZh").textContent = entry.exampleZh;
      document.getElementById("builderExPinyin").textContent = entry.examplePinyin;
      document.getElementById("builderExEn").textContent = entry.exampleEn;
      reveal.classList.remove("hidden");
    } else {
      fb.classList.add("hidden");
      reveal.classList.add("hidden");
    }
    updateAiContextLabel();
  }

  document.getElementById("builderBank").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-bank-idx]");
    if (!btn || !state.builderCurrent || state.builderSolved) return;
    const idx = Number(btn.getAttribute("data-bank-idx"));
    const tile = state.builderBank.splice(idx, 1)[0];
    state.builderAnswer.push(tile);

    const built = state.builderAnswer.map(t => t.text).join("");
    const isLast = state.builderBank.length === 0;
    const isMatch = built === state.builderCurrent.zh;

    if (isLast && isMatch) {
      state.builderSolved = true;
      renderBuilder();
      playChainedCompletion(tile.text, state.builderCurrent.zh, state.soundOn);
    } else {
      renderBuilder();
      speakFresh(tile.text, 1.0, state.soundOn);
      if (isLast && !isMatch) {
        const fb = document.getElementById("builderFeedback");
        fb.className = "builder-feedback err";
        fb.textContent = "Not quite the right order. Tap a tile in your answer to move it back.";
        fb.classList.remove("hidden");
      }
    }
  });

  document.getElementById("builderAnswer").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-ans-idx]");
    if (!btn || !state.builderCurrent || state.builderSolved) return;
    const idx = Number(btn.getAttribute("data-ans-idx"));
    const tile = state.builderAnswer.splice(idx, 1)[0];
    state.builderBank.push(tile);
    renderBuilder();
  });

  document.getElementById("builderClearBtn").addEventListener("click", () => {
    if (!state.builderCurrent) return;
    state.builderBank = shuffle(state.builderCurrent.tiles.map((text, idx) => ({ key: idx + "-" + text, text })));
    state.builderAnswer = [];
    state.builderSolved = false;
    renderBuilder();
  });

  document.getElementById("builderCheckBtn").addEventListener("click", () => {
    if (!state.builderCurrent) return;
    const built = state.builderAnswer.map(t => t.text).join("");
    const fb = document.getElementById("builderFeedback");
    if (built === state.builderCurrent.zh) {
      state.builderSolved = true;
      renderBuilder();
      playChime(state.soundOn);
      speakFresh(state.builderCurrent.zh, 0.95, state.soundOn);
    } else {
      fb.className = "builder-feedback err";
      fb.textContent = "Keep trying! Check the word order and tap Check Order again.";
      fb.classList.remove("hidden");
    }
  });

  document.getElementById("builderLearnNextBtn").addEventListener("click", () => {
    if (!state.builderCurrent) return;
    setLearned(state.builderCurrent.id, true);
    toast("Marked Learned");
    loadBuilder(true);
  });

  document.getElementById("builderSkipBtn").addEventListener("click", () => loadBuilder(true));
  document.getElementById("builderPlayFullBtn").addEventListener("click", () => {
    if (state.builderCurrent) speakFresh(state.builderCurrent.zh, 1.0, state.soundOn);
  });
  document.getElementById("builderSlowFullBtn").addEventListener("click", () => {
    if (state.builderCurrent) speakFresh(state.builderCurrent.zh, 0.65, state.soundOn);
  });
  document.getElementById("builderExAudioBtn").addEventListener("click", () => {
    if (state.builderCurrent) speakFresh(state.builderCurrent.exampleZh, 1.0, state.soundOn);
  });
  document.getElementById("builderExSlowBtn").addEventListener("click", () => {
    if (state.builderCurrent) speakFresh(state.builderCurrent.exampleZh, 0.65, state.soundOn);
  });

  // Character Tracing
  function getTraceChars(entry) {
    if (!entry || !entry.zh) return [];
    return Array.from(entry.zh).filter(ch => /[\u4e00-\u9fff]/.test(ch));
  }

  function populateTraceSelect() {
    const sel = document.getElementById("traceEntrySelect");
    if (!sel) return;
    sel.innerHTML = ENTRIES.map(e => `<option value="${e.id}">${esc(e.zh)} — ${esc(e.en)}</option>`).join("");
    if (!state.traceEntryId || !entryById.has(state.traceEntryId)) {
      state.traceEntryId = ENTRIES[0] ? ENTRIES[0].id : null;
    }
    if (state.traceEntryId) sel.value = state.traceEntryId;
  }

  function setTraceStatus(text, tone) {
    const el = document.getElementById("traceStatus");
    if (!el) return;
    el.textContent = text || "";
    el.className = "trace-status" + (tone === "ok" || tone === "err" ? " " + tone : "");
  }

  function markTraceButtons() {
    document.querySelectorAll("[data-trace-idx]").forEach(b => {
      b.classList.toggle("done", state.traceDone.has(state.traceEntryId + ":" + b.getAttribute("data-trace-idx")));
    });
  }

  function renderTrace() {
    if (!window.TraceEngine) return;
    populateTraceSelect();
    const entry = entryById.get(state.traceEntryId) || ENTRIES[0];
    if (!entry) return;
    const chars = getTraceChars(entry);
    if (state.traceCharIndex >= chars.length) state.traceCharIndex = 0;
    const activeChar = chars[state.traceCharIndex] || "";

    document.getElementById("tracePinyin").textContent = entry.pinyin;
    document.getElementById("traceEn").textContent = entry.en;
    document.getElementById("traceProgress").textContent = chars.length
      ? (state.traceCharIndex + 1) + " / " + chars.length
      : "0 / 0";

    document.getElementById("traceChars").innerHTML = chars.map((ch, i) => `
      <button type="button" class="trace-char-btn ${i === state.traceCharIndex ? "active" : ""}" data-trace-idx="${i}">${esc(ch)}</button>
    `).join("");

    const gBtn = document.getElementById("traceGuideBtn");
    const gOn = window.TraceEngine.isGuideOn();
    gBtn.textContent = "Guide: " + (gOn ? "ON" : "OFF");
    gBtn.classList.toggle("on", gOn);
    gBtn.classList.toggle("off", !gOn);

    window.TraceEngine.setStatusCallback(setTraceStatus);
    setTraceStatus("", "muted");
    const doneKey = entry.id + ":" + state.traceCharIndex;
    window.TraceEngine.setCompleteCallback(done => {
      if (done) state.traceDone.add(doneKey);
      else state.traceDone.delete(doneKey);
      markTraceButtons();
    });
    markTraceButtons();
    window.TraceEngine.mount(activeChar, state.traceDone.has(doneKey));
    updateAiContextLabel();
  }

  document.getElementById("traceEntrySelect").addEventListener("change", (e) => {
    state.traceEntryId = e.target.value;
    state.traceCharIndex = 0;
    renderTrace();
  });
  document.getElementById("traceChars").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-trace-idx]");
    if (!btn) return;
    state.traceCharIndex = Number(btn.getAttribute("data-trace-idx"));
    renderTrace();
  });
  document.getElementById("tracePrevCharBtn").addEventListener("click", () => {
    const chars = getTraceChars(entryById.get(state.traceEntryId));
    if (!chars.length) return;
    state.traceCharIndex = (state.traceCharIndex - 1 + chars.length) % chars.length;
    renderTrace();
  });
  document.getElementById("traceNextCharBtn").addEventListener("click", () => {
    const chars = getTraceChars(entryById.get(state.traceEntryId));
    if (!chars.length) return;
    state.traceCharIndex = (state.traceCharIndex + 1) % chars.length;
    renderTrace();
  });
  document.getElementById("traceListenBtn").addEventListener("click", () => {
    const chars = getTraceChars(entryById.get(state.traceEntryId));
    const ch = chars[state.traceCharIndex];
    if (ch) speakFresh(ch, 0.85, state.soundOn);
  });
  document.getElementById("traceGuideBtn").addEventListener("click", () => {
    if (!window.TraceEngine) return;
    const next = !window.TraceEngine.isGuideOn();
    window.TraceEngine.setGuide(next);
    const gBtn = document.getElementById("traceGuideBtn");
    gBtn.textContent = "Guide: " + (next ? "ON" : "OFF");
    gBtn.classList.toggle("on", next);
    gBtn.classList.toggle("off", !next);
  });
  document.getElementById("traceHintBtn").addEventListener("click", async () => {
    if (!window.TraceEngine || !window.TraceEngine.playHint) return;
    window.TraceEngine.setGuide(true);
    const gBtn = document.getElementById("traceGuideBtn");
    gBtn.textContent = "Guide: ON";
    gBtn.classList.toggle("on", true);
    gBtn.classList.toggle("off", false);
    const played = await window.TraceEngine.playHint();
    if (!played) {
      const msg = "Stroke data unavailable offline for this character";
      // A toast would be hidden behind the open sheet
      if (traceSheet.open) setTraceStatus(msg, "err");
      else toast(msg);
    }
  });
  document.getElementById("traceUndoBtn").addEventListener("click", () => {
    if (window.TraceEngine) window.TraceEngine.undo();
  });
  document.getElementById("traceClearBtn").addEventListener("click", () => {
    if (window.TraceEngine) window.TraceEngine.clear();
  });

  // Trace sheet: borrows the Tracing tab's card, so the current tab is never left
  const traceSheet = document.getElementById("traceSheet");
  const traceCard = document.querySelector("#panel-trace .trace-wrap");
  let pressedBackdrop = false;

  function openTraceSheet(id, hideEn) {
    if (!entryById.has(id) || traceSheet.open) return;
    state.traceEntryId = id;
    state.traceCharIndex = 0;
    traceSheet.appendChild(traceCard);
    document.getElementById("traceEn").classList.toggle("hidden", !!hideEn);
    document.body.classList.add("sheet-open");
    traceSheet.showModal(); // must be visible before the canvas is measured
    renderTrace();
  }

  traceSheet.addEventListener("close", () => {
    window.TraceEngine.mount(""); // stops hint animations
    document.getElementById("traceEn").classList.remove("hidden");
    document.getElementById("panel-trace").appendChild(traceCard);
    document.body.classList.remove("sheet-open");
    stopAllAudio();
    updateAiContextLabel();
  });
  traceSheet.addEventListener("pointerdown", e => { pressedBackdrop = e.target === traceSheet; });
  traceSheet.addEventListener("click", e => {
    if (pressedBackdrop && e.target === traceSheet) traceSheet.close();
  });
  document.getElementById("traceCloseBtn").addEventListener("click", () => traceSheet.close());

  document.getElementById("fcTraceBtn").addEventListener("click", () => {
    const entry = state.fcPool[state.fcIndex];
    if (entry) openTraceSheet(entry.id, !state.fcFlipped);
  });
  document.getElementById("quizTraceBtn").addEventListener("click", () => {
    if (state.quizCurrent) openTraceSheet(state.quizCurrent.id, !state.quizAnswered);
  });
  document.getElementById("builderTraceBtn").addEventListener("click", () => {
    if (state.builderCurrent && state.builderSolved) openTraceSheet(state.builderCurrent.id);
  });

  // Learned & Review
  function renderLearned() {
    const list = document.getElementById("learnedList");
    const items = ENTRIES.filter(e => state.learned.has(e.id));
    if (!items.length) {
      list.innerHTML = '<div class="empty-state">No learned entries yet. Mark items as Learned in any tab to track them here.</div>';
      return;
    }
    list.innerHTML = items.map(e => `
      <div class="entry-card learned">
        <div class="entry-top">
          <div>
            <div class="zh-text">${esc(e.zh)}</div>
            <div class="pinyin-text">${esc(e.pinyin)}</div>
            <div class="en-text">${esc(e.en)}</div>
          </div>
          <div class="entry-actions">
            <button type="button" class="btn btn-sm" data-trace-id="${e.id}">Trace</button>
            <button type="button" class="btn btn-sm btn-warning" data-unmark-id="${e.id}">Unmark (Re-offer)</button>
          </div>
        </div>
      </div>
    `).join("");
  }

  document.getElementById("learnedList").addEventListener("click", (e) => {
    const trace = e.target.closest("[data-trace-id]");
    if (trace) openTraceSheet(trace.getAttribute("data-trace-id"));
    const btn = e.target.closest("[data-unmark-id]");
    if (!btn) return;
    setLearned(btn.getAttribute("data-unmark-id"), false);
    renderLearned();
    toast("Returned to active unlearned pool");
  });

  document.getElementById("unmarkAllBtn").addEventListener("click", () => {
    state.learned.clear();
    saveJSON(STORE.learned, []);
    updateGlobalCounters();
    renderLearned();
    toast("All entries unmarked");
  });

  // AI Drills & Writing Lab
  function getUnlearnedSample(n) {
    const pool = ENTRIES.filter(e => !state.learned.has(e.id));
    return shuffle(pool.length >= n ? pool : ENTRIES).slice(0, n);
  }

  document.getElementById("panel-lab").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-drill]");
    if (!btn) return;
    const type = btn.getAttribute("data-drill");
    const sample = getUnlearnedSample(3);
    const out = document.getElementById("drillOutput");
    if (type === "cloze") {
      const item = sample[0];
      const blank = item.tiles[Math.min(1, item.tiles.length - 1)];
      const masked = item.zh.replace(blank, " ____ ");
      out.textContent = "Fill in the blank:\n\n" + masked + "\nMeaning: " + item.en + "\n\nAnswer: " + blank + " (" + item.pinyin + ")\nNote: " + item.note;
    } else if (type === "dialogue") {
      out.textContent = "Mini-Dialogue Practice:\n\nA: " + sample[0].exampleZh + "\n   (" + sample[0].exampleEn + ")\nB: " + sample[1].exampleZh + "\n   (" + sample[1].exampleEn + ")";
    } else {
      out.textContent = "Reverse Translation (English → Chinese):\n\n" + sample.map((s, i) => (i + 1) + ". " + s.en + "\n   Hint: " + s.note).join("\n\n");
    }
  });

  document.getElementById("labSampleBtn").addEventListener("click", () => {
    const sample = getUnlearnedSample(2);
    document.getElementById("labInput").value = sample[0].zh + "，" + sample[1].zh;
  });

  document.getElementById("labEvaluateBtn").addEventListener("click", async () => {
    const draft = document.getElementById("labInput").value.trim();
    const out = document.getElementById("labOutput");
    if (!draft) {
      out.textContent = "Please type a Chinese sentence first.";
      return;
    }
    const matched = ENTRIES.filter(e => draft.includes(e.zh) || e.tiles.some(t => t.length >= 2 && draft.includes(t)));
    const key = document.getElementById("aiKeyInput").value.trim();
    if (!key) {
      out.textContent = "Local Feedback:\nYour sentence: " + draft + "\n" +
        (matched.length
          ? "Detected sheet patterns:\n" + matched.slice(0, 3).map(m => "- " + m.zh + " (" + m.pinyin + "): " + m.note).join("\n")
          : "Tip: Try incorporating a pattern like 有一点, 一趟, or 读过 from your deck.") +
        "\n\n(Add an optional Gemini API key in the AI Tutor drawer below for full AI grading.)";
      return;
    }
    out.textContent = "Evaluating with Gemini...";
    try {
      const reply = await callGemini("Review this Mandarin learner sentence concisely (grammar, naturalness, pinyin): " + draft);
      out.textContent = reply;
    } catch (err) {
      out.textContent = "Could not reach Gemini API. Local tip: check particle usage (的/地/得) and word order (Time + Place + Verb).";
    }
  });

  // Collapsible Contextual AI Tutor Drawer
  function getContextSummary() {
    if (state.tab === "builder" && state.builderCurrent) {
      return "Sentence Builder — Meaning: " + state.builderCurrent.en + (state.builderSolved ? " | Solved: " + state.builderCurrent.zh : " (Unsolved, do not spoil the exact Chinese answer unless asked)");
    }
    if (state.tab === "trace") {
      const entry = entryById.get(state.traceEntryId) || ENTRIES[0];
      const chars = getTraceChars(entry);
      const ch = chars[state.traceCharIndex] || "";
      return entry
        ? "Tracing — character '" + ch + "' in " + entry.zh + " (" + entry.pinyin + "): " + entry.en
        : "Tracing tab";
    }
    if (state.tab === "flashcards" && state.fcPool[state.fcIndex]) {
      const e = state.fcPool[state.fcIndex];
      return "Flashcard — " + e.zh + " (" + e.pinyin + "): " + e.en;
    }
    if (state.tab === "quiz" && state.quizCurrent) {
      return "Quiz — " + (state.quizAnswered ? state.quizCurrent.zh + " = " + state.quizCurrent.en : "Active question");
    }
    return "Tab: " + state.tab + " (" + state.learned.size + "/" + ENTRIES.length + " learned)";
  }

  function updateAiContextLabel() {
    document.getElementById("aiContextInfo").textContent = "Context: " + getContextSummary();
  }

  function appendMessage(role, text) {
    const box = document.getElementById("aiMessages");
    const div = document.createElement("div");
    div.className = "msg " + role;
    div.textContent = text;
    box.appendChild(div);
    box.scrollTop = box.scrollHeight;
  }

  async function callGemini(prompt) {
    const key = document.getElementById("aiKeyInput").value.trim();
    const model = document.getElementById("aiModelSelect").value;
    const url = "https://generativelanguage.googleapis.com/v1beta/models/" + encodeURIComponent(model) + ":generateContent?key=" + encodeURIComponent(key);
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: "You are a helpful, concise Mandarin Chinese tutor. Active context: " + getContextSummary() }] },
        contents: [{ parts: [{ text: prompt }] }]
      })
    });
    if (!res.ok) throw new Error("API error " + res.status);
    const data = await res.json();
    return data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts[0]
      ? data.candidates[0].content.parts[0].text
      : "No response received.";
  }

  function localFallbackReply() {
    if (state.tab === "builder" && state.builderCurrent && !state.builderSolved) {
      return "Hint for \"" + state.builderCurrent.en + "\":\nIt uses " + state.builderCurrent.tiles.length + " tiles.\nGrammar note: " + state.builderCurrent.note;
    }
    if (state.tab === "trace") {
      const entry = entryById.get(state.traceEntryId) || ENTRIES[0];
      const chars = getTraceChars(entry);
      const ch = chars[state.traceCharIndex] || entry.zh;
      return "Tracing Tutor (" + ch + " from " + entry.zh + "):\nPinyin: " + entry.pinyin + "\nEnglish: " + entry.en + "\nNote: " + entry.note;
    }
    const active = (state.tab === "flashcards" && state.fcPool[state.fcIndex])
      || (state.tab === "quiz" && state.quizCurrent)
      || (state.tab === "builder" && state.builderCurrent)
      || ENTRIES[0];
    return "Local Tutor (" + active.zh + "):\nPinyin: " + active.pinyin + "\nEnglish: " + active.en + "\nNote: " + active.note + "\nExample: " + active.exampleZh + " (" + active.exampleEn + ")";
  }

  document.getElementById("aiDrawerToggle").addEventListener("click", () => {
    state.aiOpen = !state.aiOpen;
    document.getElementById("aiDrawerBody").classList.toggle("hidden", !state.aiOpen);
    document.getElementById("aiDrawerToggle").setAttribute("aria-expanded", String(state.aiOpen));
    document.getElementById("aiDrawerChevron").textContent = state.aiOpen ? "▲" : "▼";
    updateAiContextLabel();
  });

  document.getElementById("aiKeyInput").value = loadJSON(STORE.apiKey, "");
  document.getElementById("aiModelSelect").value = loadJSON(STORE.model, "gemini-2.5-flash");
  document.getElementById("aiKeyInput").addEventListener("change", (e) => saveJSON(STORE.apiKey, e.target.value.trim()));
  document.getElementById("aiModelSelect").addEventListener("change", (e) => saveJSON(STORE.model, e.target.value));

  async function sendAiMessage() {
    const inp = document.getElementById("aiChatInput");
    const q = inp.value.trim();
    if (!q) return;
    inp.value = "";
    appendMessage("user", q);
    const key = document.getElementById("aiKeyInput").value.trim();
    if (!key) {
      appendMessage("ai", localFallbackReply());
      return;
    }
    try {
      const reply = await callGemini(q);
      appendMessage("ai", reply);
    } catch (err) {
      appendMessage("ai", "API unavailable—local tip:\n" + localFallbackReply());
    }
  }

  document.getElementById("aiSendBtn").addEventListener("click", sendAiMessage);
  document.getElementById("aiChatInput").addEventListener("keydown", (e) => {
    if (e.key === "Enter") sendAiMessage();
  });

  // Global Header Controls
  document.getElementById("togglePinyinBtn").addEventListener("click", () => {
    state.showPinyin = !state.showPinyin;
    saveJSON(STORE.pinyin, state.showPinyin);
    applyTogglesUI();
  });

  document.getElementById("toggleSoundBtn").addEventListener("click", () => {
    state.soundOn = !state.soundOn;
    saveJSON(STORE.sound, state.soundOn);
    if (!state.soundOn) stopAllAudio();
    applyTogglesUI();
  });

  document.getElementById("stopAudioBtn").addEventListener("click", () => {
    stopAllAudio();
    toast("Audio stopped");
  });

  // Import More Rows Modal
  const importModal = document.getElementById("importModal");
  document.getElementById("openImportBtn").addEventListener("click", () => {
    document.getElementById("importStatus").textContent = "";
    importModal.classList.remove("hidden");
  });
  document.getElementById("closeImportBtn").addEventListener("click", () => {
    importModal.classList.add("hidden");
  });
  importModal.addEventListener("click", (e) => {
    if (e.target === importModal) importModal.classList.add("hidden");
  });
  document.getElementById("runImportBtn").addEventListener("click", async () => {
    const fileInp = document.getElementById("importFileInput");
    const pasteInp = document.getElementById("importPasteArea");
    let combined = [];
    if (fileInp.files && fileInp.files[0]) {
      const text = await fileInp.files[0].text();
      combined = combined.concat(parseImportedText(text));
    }
    if (pasteInp.value.trim()) {
      combined = combined.concat(parseImportedText(pasteInp.value));
    }
    if (!combined.length) {
      document.getElementById("importStatus").textContent = "Please upload a valid file or paste rows first.";
      return;
    }
    const { added, skipped } = mergeImportedRows(ENTRIES, entryById, combined);
    updateGlobalCounters();
    renderDeck();
    renderFlashcard();
    renderLearned();
    if (state.tab === "builder") loadBuilder(false);
    if (state.tab === "trace") renderTrace();
    const msg = "Added " + added + " new row" + (added === 1 ? "" : "s") + "; " + skipped + " duplicate" + (skipped === 1 ? "" : "s") + " skipped.";
    document.getElementById("importStatus").textContent = msg;
    toast(msg);
    fileInp.value = "";
    pasteInp.value = "";
  });
  document.getElementById("clearImportedBtn").addEventListener("click", () => {
    saveJSON(STORE.customRows, []);
    for (let i = ENTRIES.length - 1; i >= 0; i--) {
      if (String(ENTRIES[i].id).startsWith("imp_")) {
        entryById.delete(ENTRIES[i].id);
        ENTRIES.splice(i, 1);
      }
    }
    updateGlobalCounters();
    renderDeck();
    renderFlashcard();
    renderLearned();
    if (state.tab === "trace") renderTrace();
    document.getElementById("importStatus").textContent = "Custom imported rows cleared.";
    toast("Custom rows cleared");
  });

  // Initial render
  applyTogglesUI();
  updateGlobalCounters();
  renderDeck();
  appendMessage("ai", "Welcome! Ask me about the active word, pinyin, or grammar. Without an API key, I'll use instant built-in notes from your sheet.");
})();