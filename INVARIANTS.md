# INVARIANTS — Mandarin AI Tutor

What must keep working. Source of truth is `data/mandarin_vocab.json`, `src/*.js`, and the HTML shell inside `build.py`. `python3 build.py` writes `dist/mandarin_tutor.html`. A change that exists only in `dist/` is lost on the next build.

Paste the relevant section into a change request. Do not "fix" sheet typos, storage keys, or spoiler rules unless that section is explicitly in scope.

## Controls present

Global header (always visible):

- Pinyin: ON/OFF (`togglePinyinBtn`) — default ON, persisted
- Sound: ON/OFF (`toggleSoundBtn`) — default ON, persisted; turning OFF stops all audio
- Stop Audio (`stopAudioBtn`)
- + Import more rows (`openImportBtn`) → modal: file `.csv/.tsv/.json/.txt`, paste area, Import & Save Rows, Clear Custom Rows, Close (also click backdrop)

Tabs (`data-tab`, one panel visible): Study Deck `deck` (default) · Flashcards `flashcards` · Quiz `quiz` · Sentence Builder `builder` · Tracing `trace` · Learned & Review `learned` (count badge) · AI Drills & Writing Lab `lab`

Deck card actions: `1.0x`, `0.65x`, Trace (opens the trace sheet on that entry, char 0), Note & Example (toggle), Mark Learned / Unmark.

Deck filters: search (zh, pinyin, or en), category (All + the six sheet categories), status All / Unlearned Only / Learned Only. Badge: "N shown".

Flashcards: filter Unlearned Only (default) / All Entries / Learned Only; progress `i / n`; card tap or Flip; Prev; Skip / New; Mark Learned & Next; front Listen 1.0x + 0.65x; back example 1.0x + 0.65x. Front shows zh + pinyin. Back shows en, note, example zh / pinyin / en.

Quiz: direction ZH → EN (`zh2en`, default) or EN → ZH (`en2zh`); score badge `Score: N | Streak: N` (session only); 4 options; Listen 1.0x + 0.65x on the prompt; after an answer, note + example with 1.0x / 0.65x; Skip / Next Question; Mark Learned.

Sentence Builder (unlearned only): English prompt; answer zone; word bank; Clear; Check Order; Mark Learned & Next; Skip / New. Solved state reveals zh, pinyin, note, example, plus Listen 1.0x / 0.65x on the sentence and the example. Empty state when every entry is learned. Badge: "Unlearned left: N".

Tracing: entry select; char buttons; progress `i / n`; canvas; Prev Char; Next Char; Listen; Guide ON/OFF (default ON, not persisted); Undo; Clear. Pinyin + English of the entry stay visible.

Learned: list of learned cards with Unmark (Re-offer); Unmark All.

Lab: Fill-in-the-Blank (`cloze`), Mini-Dialogue (`dialogue`), Reverse Translation (`reverse`); writing textarea; Evaluate Sentence; Insert Target Words.

AI drawer (closed by default, below every tab): model select (`gemini-2.5-flash` default, also `gemini-2.0-flash`, `gemini-1.5-flash`), optional API key (password field), context line, chat, Send (button or Enter).

Toast: short confirmation, auto-hides.

## Data invariants

Seed is exactly 50 rows, ids `m01`–`m50`, in `data/mandarin_vocab.json`, injected as `window.__SEED_VOCAB__`. Each row has `id`, `zh`, `pinyin`, `en`, `category`, `tiles`, `note`, `exampleZh`, `examplePinyin`, `exampleEn`.

`"".join(tiles) === zh` for every seed row. Builder success is that exact string compare (no spaces, no normalization). Notes already record sheet typos; the `zh` / `tiles` strings stay as written, including m06 (no 有), m22 (栏), m38 (上).

Categories, and the deck `<select>` values, stay: Everyday & Conversation, Grammar & Patterns, Education & Work, Culture & History, Food & Travel, Tech & Social.

Runtime list = seed copy, then saved custom rows whose `id` is not already present. Learned state is a set of ids. Marking learned never deletes a row. Unmark puts that id back into unlearned pools. Unmark All clears the whole set.

localStorage keys (renaming them drops user data):

- `mandarin_tutor_learned_v1` — string array of ids, default `[]`
- `mandarin_tutor_pinyin_v1` — boolean, default `true`
- `mandarin_tutor_sound_v1` — boolean, default `true`
- `mandarin_tutor_apikey_v1` — string, default `""`
- `mandarin_tutor_model_v1` — string, default `gemini-2.5-flash`
- `mandarin_tutor_custom_rows_v1` — row array, default `[]`

Not persisted: quiz score/streak, flashcard index and flip, builder tile placement, trace strokes, guide toggle, AI chat transcript, deck filters.

Import: JSON array, or delimited text (tab if any tab exists, otherwise comma). A header row is skipped when column 0 matches `zh|chinese|汉字|中文`. Mapped columns: 0 zh, 1 pinyin, 2 en, note = column 4 if present else column 3 (a Russian column in the 5-column sheet layout is not stored). Row kept only if `zh` is non-empty. Missing fields: `en` falls back to `zh`, category `Everyday & Conversation` for JSON / `Imported` for delimited, note `Imported from sheet.`, `tiles` from the file or else per-character when `zh` length ≤ 4 else chunks of 2, examples fall back to the row itself. New ids look like `imp_<time>_<rand>`.

Duplicate skip key is `(zh + "|" + en).toLowerCase()` against rows already in the list, not id. Import does not clear Learned. Clear Custom Rows deletes `custom_rows` storage and removes only in-memory rows whose id starts with `imp_`. Seed rows stay.

Quiz pool: unlearned entries when there are at least 4, otherwise the full list. One correct + 3 other entries, order shuffled. A correct pick adds 1 score and 1 streak and plays the chime; a wrong pick sets streak to 0 and does not change score. Options lock after the first pick. The correct option is marked either way. Skip loads a new question and keeps score/streak. Mark Learned then loads the next question.

Builder pool is unlearned only. Opening the tab keeps the current unlearned sentence. Skip / Mark Learned & Next picks a different unlearned row when more than one remains. Tiles are shuffled copies of `tiles`. Bank tap appends to the answer and speaks that tile at 1.0x. Answer tap returns that tile to the end of the bank. Clear reshuffles the full bank and empties the answer. When the bank is empty and the join equals `zh`, or Check Order matches, the sentence is solved and locks. A full but wrong order shows the retry message and leaves tiles in place.

Tracing characters are `Array.from(zh)` filtered to `U+4E00–U+9FFF`. Mounting a character clears strokes. Guide is a faint character plus a field-grid (tianzige). Strokes are pointer-drawn, Undo pops the last stroke, Clear wipes strokes only.

With stroke data, the guide is the real stroke shapes, each accepted stroke is replaced by its finished shape, and a character with every stroke accepted is marked finished and takes no more input until Clear or Undo. Finished marks last for the session and are not persisted. Freehand ink is a variable-width brush. Without stroke data, drawing stays freehand and is never marked finished. Drawing waits while stroke data is loading.

Speech: `zh-CN`, voice preference zh-CN then any `zh`. Rates: 1.0x and 0.65x on listen buttons; trace Listen 0.85; Check Order speaks the full sentence at 0.95; a tile that completes the sentence plays the chime, speaks that tile at 1.0, then the full sentence at 0.95 after 350ms. `speakFresh` and Stop Audio cancel in-flight speech so a chained callback does not continue. Sound OFF makes speak and chime no-ops.

Gemini: `POST https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key=…` with a tutor system instruction that includes the active-tab context. No key → local fallback from sheet fields (no network). Failed call → local tip, still no crash.

## UX invariants

One self-contained page. No account, no server. Max content width 960px; deck is 1 column, 2 from 640px; lab is 1 column, 2 from 700px. Tabs scroll horizontally. Buttons wrap. Touch targets stay tappable; the trace canvas uses `touch-action: none`.

Pinyin OFF adds `hide-pinyin` on `body`, which hides every `.pinyin-text` and leaves Chinese and English visible. Default visible.

Study Deck opens first. Switching tabs re-renders that mode. Trace from Deck, Flashcards, Quiz, Builder or Learned opens the trace sheet (`#traceSheet`) over the current tab at character 0. It does not switch tabs, move the page, or reset that tab. The sheet borrows the Tracing tab card (one canvas, no duplicate ids) and returns it on close (Done, Esc, backdrop). The entry select is hidden in the sheet. English is hidden there for an unflipped flashcard and an unanswered quiz. Quiz EN → ZH has no Trace before the answer; Builder has none before solving.

Learned cards are visually marked. Header subtitle is `{n} Sheet Entries • Audio & Spaced Review`. Learned tab count and builder "Unlearned left" track the same learned set.

Flashcard front hides English, note, and example until flip. Filter change resets to the first card, face-up. Prev / Skip wrap and land face-up. Empty pool copy: "All caught up!"

Quiz ZH → EN shows zh, pinyin, and English options. EN → ZH shows English only (pinyin hidden) and Chinese options. Feedback states the pair `zh = en` only after the user answers.

Sentence Builder prompt is English only, labeled spoiler-guarded. Chinese, pinyin, note, and example appear only after a correct build. The local tutor, while the sentence is unsolved, may give tile count and the grammar note, and must not print `zh`. The Gemini context line for an unsolved builder says not to spoil the Chinese answer unless asked. Quiz context names the answer only after `quizAnswered`.

Solved builder answer zone is locked (no further tile moves). Wrong Check Order copy stays "Keep trying! Check the word order and tap Check Order again." Auto-mismatch copy stays "Not quite the right order. Tap a tile in your answer to move it back."

AI drawer stays collapsed until opened; chevron and `aria-expanded` follow it. Context line updates on tab change and when builder/quiz/trace/flashcard content changes. Welcome message explains that a blank key uses built-in sheet notes.

Import reports `Added N new row(s); M duplicate(s) skipped.` Empty import: "Please upload a valid file or paste rows first." Clearing custom rows toasts "Custom rows cleared". Learned toasts: "Marked as Learned", "Returned to Unlearned pool", "Marked Learned", "Returned to active unlearned pool", "All entries unmarked".

User-facing strings are rendered as text (deck/search/chat/import), not as HTML.