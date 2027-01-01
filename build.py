import json
from pathlib import Path

ROOT = Path(__file__).parent
DATA_FILE = ROOT / "data" / "mandarin_vocab.json"
AUDIO_FILE = ROOT / "src" / "audio.js"
STORAGE_FILE = ROOT / "src" / "storage.js"
TRACING_FILE = ROOT / "src" / "tracing.js"
UI_FILE = ROOT / "src" / "ui.js"
OUT_FILE = ROOT / "dist" / "mandarin_tutor.html"

def main():
    vocab = json.loads(DATA_FILE.read_text(encoding="utf-8"))
    audio_js = AUDIO_FILE.read_text(encoding="utf-8")
    storage_js = STORAGE_FILE.read_text(encoding="utf-8")
    tracing_js = TRACING_FILE.read_text(encoding="utf-8")
    ui_js = UI_FILE.read_text(encoding="utf-8")

    html = f"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Mandarin Chinese AI Language Tutor</title>
  <style>
    :root {{
      --bg: #f4f6f9;
      --surface: #ffffff;
      --surface-alt: #f8fafc;
      --text: #0f172a;
      --muted: #475569;
      --border: #e2e8f0;
      --primary: #dc2626;
      --primary-dark: #b91c1c;
      --primary-soft: #fef2f2;
      --success: #059669;
      --success-soft: #ecfdf5;
      --warning: #d97706;
      --warning-soft: #fffbeb;
      --info: #2563eb;
      --info-soft: #eff6ff;
      --radius: 14px;
      --shadow: 0 2px 10px rgba(15, 23, 42, 0.06);
      --font: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
    }}
    * {{ box-sizing: border-box; margin: 0; padding: 0; }}
    body {{ font-family: var(--font); background: var(--bg); color: var(--text); line-height: 1.5; min-height: 100vh; padding-bottom: 24px; -webkit-tap-highlight-color: transparent; }}
    .app-shell {{ max-width: 960px; margin: 0 auto; padding: 10px 12px 24px; }}
    .app-header {{ background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius); padding: 12px 14px; box-shadow: var(--shadow); margin-bottom: 10px; }}
    .header-top {{ display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; }}
    .brand {{ display: flex; align-items: center; gap: 10px; }}
    .brand-icon {{ width: 36px; height: 36px; border-radius: 10px; background: linear-gradient(135deg, #dc2626, #991b1b); color: #fff; font-weight: 800; font-size: 18px; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }}
    .brand h1 {{ font-size: 1.05rem; font-weight: 800; color: var(--text); line-height: 1.2; }}
    .brand-sub {{ font-size: 0.72rem; color: var(--muted); }}
    .header-controls {{ display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }}
    .tabs-bar {{ display: flex; gap: 6px; overflow-x: auto; padding: 4px 2px 6px; margin-bottom: 10px; scrollbar-width: thin; }}
    .tab-btn {{ flex: 0 0 auto; padding: 8px 12px; border-radius: 10px; border: 1px solid var(--border); background: var(--surface); color: var(--muted); font-size: 0.8rem; font-weight: 600; cursor: pointer; transition: all 0.15s ease; white-space: nowrap; }}
    .tab-btn:hover {{ background: var(--surface-alt); color: var(--text); }}
    .tab-btn.active {{ background: var(--primary); border-color: var(--primary); color: #fff; }}
    .btn {{ display: inline-flex; align-items: center; justify-content: center; gap: 5px; padding: 7px 12px; border-radius: 10px; border: 1px solid var(--border); background: var(--surface); color: var(--text); font-size: 0.78rem; font-weight: 600; cursor: pointer; transition: background 0.15s ease, transform 0.08s ease; }}
    .btn:hover {{ background: var(--surface-alt); }}
    .btn:active {{ transform: scale(0.97); }}
    .btn-sm {{ padding: 5px 9px; font-size: 0.74rem; border-radius: 8px; }}
    .btn-primary {{ background: var(--primary); border-color: var(--primary); color: #fff; }}
    .btn-primary:hover {{ background: var(--primary-dark); }}
    .btn-success {{ background: var(--success); border-color: var(--success); color: #fff; }}
    .btn-success:hover {{ background: #047857; }}
    .btn-info {{ background: var(--info-soft); border-color: #bfdbfe; color: #1d4ed8; }}
    .btn-warning {{ background: var(--warning-soft); border-color: #fde68a; color: #92400e; }}
    .btn-toggle.on {{ background: var(--success-soft); border-color: #a7f3d0; color: #065f46; }}
    .btn-toggle.off {{ background: var(--surface-alt); border-color: var(--border); color: var(--muted); }}
    .tab-panel {{ display: none; }}
    .tab-panel.active {{ display: block; }}
    .card {{ background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius); padding: 16px; box-shadow: var(--shadow); }}
    .section-title {{ font-size: 0.95rem; font-weight: 700; margin-bottom: 10px; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; }}
    .badge {{ display: inline-block; padding: 3px 8px; border-radius: 999px; font-size: 0.7rem; font-weight: 700; background: var(--surface-alt); color: var(--muted); border: 1px solid var(--border); }}
    .badge-primary {{ background: var(--primary-soft); color: var(--primary-dark); border-color: #fecaca; }}
    .badge-success {{ background: var(--success-soft); color: #065f46; border-color: #a7f3d0; }}
    .badge-warning {{ background: var(--warning-soft); color: #92400e; border-color: #fde68a; }}
    .filters-row {{ display: grid; grid-template-columns: 1fr; gap: 8px; margin-bottom: 12px; }}
    @media (min-width: 600px) {{ .filters-row {{ grid-template-columns: 2fr 1fr 1fr; }} }}
    .input, .select, .textarea {{ width: 100%; padding: 8px 10px; border-radius: 10px; border: 1px solid var(--border); background: var(--surface-alt); color: var(--text); font-size: 0.85rem; font-family: inherit; }}
    .textarea {{ min-height: 76px; resize: vertical; }}
    .input:focus, .select:focus, .textarea:focus {{ outline: 2px solid #fca5a5; border-color: var(--primary); background: #fff; }}
    .deck-grid {{ display: grid; grid-template-columns: 1fr; gap: 10px; }}
    @media (min-width: 640px) {{ .deck-grid {{ grid-template-columns: repeat(2, 1fr); }} }}
    .entry-card {{ border: 1px solid var(--border); border-radius: 12px; padding: 12px; background: var(--surface); display: flex; flex-direction: column; gap: 8px; }}
    .entry-card.learned {{ border-color: #a7f3d0; background: #f0fdf4; }}
    .entry-top {{ display: flex; justify-content: space-between; align-items: flex-start; gap: 8px; }}
    .zh-text {{ font-size: 1.25rem; font-weight: 700; color: var(--text); letter-spacing: 0.02em; }}
    .pinyin-text {{ font-size: 0.82rem; color: var(--primary-dark); font-weight: 600; }}
    .en-text {{ font-size: 0.88rem; color: var(--muted); }}
    .hide-pinyin .pinyin-text {{ display: none !important; }}
    .entry-actions {{ display: flex; flex-wrap: wrap; gap: 6px; }}
    .note-box {{ background: var(--warning-soft); border: 1px solid #fde68a; border-radius: 10px; padding: 9px 11px; font-size: 0.8rem; color: #78350f; }}
    .example-box {{ background: var(--info-soft); border: 1px solid #bfdbfe; border-radius: 10px; padding: 9px 11px; font-size: 0.82rem; color: #1e3a8a; margin-top: 6px; }}
    .hidden {{ display: none !important; }}
    .flashcard-wrap {{ max-width: 560px; margin: 0 auto; }}
    .flashcard {{ min-height: 220px; border: 2px solid var(--border); border-radius: 16px; padding: 20px 16px; background: var(--surface-alt); display: flex; flex-direction: column; justify-content: center; align-items: center; text-align: center; cursor: pointer; gap: 10px; margin-bottom: 12px; transition: border-color 0.15s ease, background 0.15s ease; }}
    .flashcard:hover {{ border-color: #cbd5e1; }}
    .flashcard.flipped {{ background: #fff; border-color: #fca5a5; }}
    .fc-zh {{ font-size: 1.9rem; font-weight: 800; color: var(--text); }}
    .fc-hint {{ font-size: 0.72rem; color: var(--muted); margin-top: 6px; }}
    .quiz-prompt {{ background: var(--surface-alt); border: 1px solid var(--border); border-radius: 12px; padding: 16px; text-align: center; margin-bottom: 12px; }}
    .quiz-options {{ display: grid; grid-template-columns: 1fr; gap: 8px; margin-bottom: 12px; }}
    @media (min-width: 560px) {{ .quiz-options {{ grid-template-columns: repeat(2, 1fr); }} }}
    .quiz-opt {{ padding: 12px; border-radius: 10px; border: 1px solid var(--border); background: var(--surface); text-align: left; font-size: 0.88rem; font-weight: 600; cursor: pointer; color: var(--text); }}
    .quiz-opt:hover:not(:disabled) {{ border-color: var(--info); background: var(--info-soft); }}
    .quiz-opt.correct {{ background: var(--success-soft); border-color: var(--success); color: #065f46; }}
    .quiz-opt.wrong {{ background: var(--primary-soft); border-color: var(--primary); color: #991b1b; }}
    .builder-prompt {{ background: var(--warning-soft); border: 1px solid #fde68a; border-radius: 12px; padding: 14px; margin-bottom: 12px; }}
    .builder-prompt-label {{ font-size: 0.7rem; font-weight: 800; text-transform: uppercase; letter-spacing: 0.04em; color: #b45309; margin-bottom: 4px; }}
    .builder-en {{ font-size: 1.05rem; font-weight: 700; color: var(--text); }}
    .zone-label {{ font-size: 0.75rem; font-weight: 700; color: var(--muted); margin-bottom: 6px; }}
    .tile-zone {{ min-height: 58px; padding: 10px; border-radius: 12px; border: 2px dashed #cbd5e1; background: var(--surface-alt); display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin-bottom: 12px; }}
    .tile-zone.solved {{ border-style: solid; border-color: var(--success); background: var(--success-soft); }}
    .tile-bank {{ min-height: 52px; padding: 8px; border-radius: 12px; border: 1px solid var(--border); background: var(--surface); display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 12px; }}
    .tile {{ padding: 8px 14px; border-radius: 10px; border: 1px solid #cbd5e1; background: #fff; color: var(--text); font-size: 1.05rem; font-weight: 700; cursor: pointer; box-shadow: 0 1px 3px rgba(0, 0, 0, 0.06); user-select: none; }}
    .tile:hover {{ border-color: var(--primary); background: var(--primary-soft); }}
    .tile.in-answer {{ background: #0f172a; border-color: #0f172a; color: #fff; }}
    .builder-feedback {{ padding: 10px 12px; border-radius: 10px; font-size: 0.85rem; font-weight: 600; margin-bottom: 10px; }}
    .builder-feedback.ok {{ background: var(--success-soft); border: 1px solid #a7f3d0; color: #065f46; }}
    .builder-feedback.err {{ background: var(--primary-soft); border: 1px solid #fecaca; color: #991b1b; }}
    .bottom-bar {{ display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 8px; padding-top: 10px; border-top: 1px solid var(--border); margin-top: 8px; }}
    .lab-grid {{ display: grid; grid-template-columns: 1fr; gap: 12px; }}
    @media (min-width: 700px) {{ .lab-grid {{ grid-template-columns: 1fr 1fr; }} }}
    .drill-output {{ background: var(--surface-alt); border: 1px solid var(--border); border-radius: 10px; padding: 12px; font-size: 0.84rem; white-space: pre-wrap; margin-top: 10px; min-height: 90px; }}
    .trace-wrap {{ max-width: 560px; margin: 0 auto; text-align: center; }}
    .trace-chars {{ display: flex; flex-wrap: wrap; justify-content: center; gap: 6px; margin: 12px 0; }}
    .trace-char-btn {{ min-width: 42px; height: 42px; padding: 0 10px; border-radius: 10px; border: 1px solid var(--border); background: var(--surface); color: var(--text); font-size: 1.25rem; font-weight: 700; cursor: pointer; }}
    .trace-char-btn.active {{ background: var(--primary); border-color: var(--primary); color: #fff; }}
    .trace-char-btn.done {{ border-color: var(--success); box-shadow: inset 0 -4px 0 var(--success); }}
    .trace-char-btn.done::after {{ content: " ✓"; font-size: 0.75rem; }}
    #traceCanvas.done {{ border-color: var(--success); cursor: default; }}
    .trace-canvas-box {{ display: flex; justify-content: center; margin: 12px 0; }}
    .trace-status {{ min-height: 20px; font-size: 0.78rem; font-weight: 600; color: var(--muted); margin-bottom: 6px; }}
    .trace-status.ok {{ color: #065f46; }}
    .trace-status.err {{ color: #991b1b; }}
    #traceCanvas {{ border: 2px solid #cbd5e1; border-radius: 14px; background: #fff; touch-action: none; cursor: crosshair; box-shadow: inset 0 1px 4px rgba(15, 23, 42, 0.05); }}
    .trace-wrap .trace-close {{ display: none; }}
    .trace-sheet {{ width: min(100%, 520px); max-width: 100%; max-height: 94vh; max-height: 94dvh; margin: auto; padding: 0; border: none; border-radius: 16px; background: var(--surface); color: var(--text); overflow-y: auto; overscroll-behavior: contain; }}
    .trace-sheet::backdrop {{ background: rgba(15, 23, 42, 0.55); }}
    .trace-sheet .card {{ border: none; box-shadow: none; }}
    .trace-sheet .trace-close {{ display: inline-flex; }}
    .trace-sheet #traceEntrySelect {{ display: none; }}
    @media (max-width: 600px) {{ .trace-sheet {{ width: 100%; margin: auto 0 0; border-radius: 16px 16px 0 0; }} }}
    body.sheet-open {{ overflow: hidden; }}
    .ai-drawer {{ margin-top: 12px; background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius); box-shadow: var(--shadow); overflow: hidden; }}
    .ai-drawer-toggle {{ width: 100%; padding: 12px 14px; border: none; background: #0f172a; color: #fff; font-size: 0.85rem; font-weight: 700; cursor: pointer; display: flex; align-items: center; justify-content: space-between; text-align: left; }}
    .ai-drawer-body {{ padding: 12px 14px; border-top: 1px solid var(--border); background: var(--surface-alt); }}
    .ai-config-row {{ display: grid; grid-template-columns: 1fr; gap: 8px; margin-bottom: 10px; }}
    @media (min-width: 560px) {{ .ai-config-row {{ grid-template-columns: 180px 1fr; }} }}
    .ai-messages {{ background: #fff; border: 1px solid var(--border); border-radius: 10px; padding: 10px; max-height: 220px; overflow-y: auto; display: flex; flex-direction: column; gap: 8px; margin-bottom: 8px; font-size: 0.82rem; }}
    .msg {{ padding: 8px 10px; border-radius: 10px; max-width: 90%; white-space: pre-wrap; }}
    .msg.user {{ align-self: flex-end; background: var(--primary); color: #fff; }}
    .msg.ai {{ align-self: flex-start; background: var(--surface-alt); border: 1px solid var(--border); color: var(--text); }}
    .ai-input-row {{ display: flex; gap: 6px; }}
    .empty-state {{ text-align: center; padding: 24px 12px; color: var(--muted); font-size: 0.88rem; }}
    .toast {{ position: fixed; bottom: 16px; left: 50%; transform: translateX(-50%); background: #0f172a; color: #fff; padding: 8px 14px; border-radius: 999px; font-size: 0.8rem; font-weight: 600; z-index: 1000; box-shadow: 0 4px 14px rgba(0, 0, 0, 0.2); }}
  </style>
</head>
<body>
  <div class="app-shell">
    <header class="app-header">
      <div class="header-top">
        <div class="brand">
          <div class="brand-icon">汉</div>
          <div>
            <h1>Mandarin AI Tutor</h1>
            <div class="brand-sub" id="brandSubText">{len(vocab)} Sheet Entries • Audio &amp; Spaced Review</div>
          </div>
        </div>
        <div class="header-controls">
          <button type="button" id="togglePinyinBtn" class="btn btn-sm btn-toggle on">Pinyin: ON</button>
          <button type="button" id="toggleSoundBtn" class="btn btn-sm btn-toggle on">Sound: ON</button>
          <button type="button" id="stopAudioBtn" class="btn btn-sm btn-warning">Stop Audio</button>
          <button type="button" id="openImportBtn" class="btn btn-sm btn-info">+ Import more rows</button>
        </div>
      </div>
    </header>

    <nav class="tabs-bar" id="mainTabs" role="tablist" aria-label="Study modes">
      <button type="button" class="tab-btn active" data-tab="deck">Study Deck</button>
      <button type="button" class="tab-btn" data-tab="flashcards">Flashcards</button>
      <button type="button" class="tab-btn" data-tab="quiz">Quiz</button>
      <button type="button" class="tab-btn" data-tab="builder">Sentence Builder</button>
      <button type="button" class="tab-btn" data-tab="trace">Tracing</button>
      <button type="button" class="tab-btn" data-tab="learned">Learned &amp; Review (<span id="learnedTabCount">0</span>)</button>
      <button type="button" class="tab-btn" data-tab="lab">AI Drills &amp; Writing Lab</button>
    </nav>

    <section id="panel-deck" class="tab-panel active">
      <div class="card">
        <div class="section-title">
          <span>Study Deck</span>
          <span class="badge" id="deckCountBadge">{len(vocab)} shown</span>
        </div>
        <div class="filters-row">
          <input type="text" id="deckSearch" class="input" placeholder="Search Chinese, Pinyin, or English..." />
          <select id="deckCategory" class="select">
            <option value="All">All Categories</option>
            <option value="Everyday & Conversation">Everyday &amp; Conversation</option>
            <option value="Grammar & Patterns">Grammar &amp; Patterns</option>
            <option value="Education & Work">Education &amp; Work</option>
            <option value="Culture & History">Culture &amp; History</option>
            <option value="Food & Travel">Food &amp; Travel</option>
            <option value="Tech & Social">Tech &amp; Social</option>
          </select>
          <select id="deckStatus" class="select">
            <option value="all">All Status</option>
            <option value="unlearned">Unlearned Only</option>
            <option value="learned">Learned Only</option>
          </select>
        </div>
        <div id="deckGrid" class="deck-grid"></div>
      </div>
    </section>

    <section id="panel-flashcards" class="tab-panel">
      <div class="card flashcard-wrap">
        <div class="section-title">
          <span>Flashcards</span>
          <div style="display:flex;gap:6px;align-items:center;">
            <select id="fcFilter" class="select" style="width:auto;padding:4px 8px;font-size:0.75rem;">
              <option value="unlearned">Unlearned Only</option>
              <option value="all">All Entries</option>
              <option value="learned">Learned Only</option>
            </select>
            <span class="badge" id="fcProgress">1 / {len(vocab)}</span>
          </div>
        </div>
        <div id="flashcardBox" class="flashcard" tabindex="0" role="button" aria-label="Flip flashcard">
          <span class="badge badge-primary" id="fcCategory">Category</span>
          <div id="fcFront">
            <div class="fc-zh" id="fcZh"></div>
            <div class="pinyin-text" id="fcPinyin" style="font-size:1rem;margin-top:4px;"></div>
            <div style="margin-top:10px;">
              <button type="button" class="btn btn-sm btn-info" id="fcAudioBtn">Listen 1.0x</button>
              <button type="button" class="btn btn-sm" id="fcSlowBtn">0.65x</button>
            </div>
            <div class="fc-hint">Tap card to reveal English &amp; example</div>
          </div>
          <div id="fcBack" class="hidden" style="width:100%;">
            <div style="font-size:1.15rem;font-weight:700;margin-bottom:8px;" id="fcEn"></div>
            <div class="note-box" id="fcNote" style="text-align:left;"></div>
            <div class="example-box" style="text-align:left;">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;margin-bottom:4px;">
                <strong>Example</strong>
                <div>
                  <button type="button" class="btn btn-sm" id="fcExAudioBtn">1.0x</button>
                  <button type="button" class="btn btn-sm" id="fcExSlowBtn">0.65x</button>
                </div>
              </div>
              <div id="fcExZh" style="font-weight:700;"></div>
              <div class="pinyin-text" id="fcExPinyin"></div>
              <div id="fcExEn" style="font-size:0.78rem;"></div>
            </div>
          </div>
        </div>
        <div class="bottom-bar">
          <button type="button" class="btn" id="fcPrevBtn">Prev</button>
          <button type="button" class="btn btn-info" id="fcFlipBtn">Flip</button>
          <button type="button" class="btn btn-success" id="fcLearnNextBtn">Mark Learned &amp; Next</button>
          <button type="button" class="btn" id="fcSkipBtn">Skip / New</button>
          <button type="button" class="btn" id="fcTraceBtn">Trace</button>
        </div>
      </div>
    </section>

    <section id="panel-quiz" class="tab-panel">
      <div class="card" style="max-width:640px;margin:0 auto;">
        <div class="section-title">
          <span>Comprehension Quiz</span>
          <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;">
            <select id="quizDir" class="select" style="width:auto;padding:4px 8px;font-size:0.75rem;">
              <option value="zh2en">ZH → EN</option>
              <option value="en2zh">EN → ZH</option>
            </select>
            <span class="badge badge-success" id="quizScore">Score: 0 | Streak: 0</span>
          </div>
        </div>
        <div class="quiz-prompt">
          <div id="quizQuestion" class="zh-text" style="font-size:1.5rem;"></div>
          <div id="quizPromptPinyin" class="pinyin-text" style="margin-top:4px;"></div>
          <div style="margin-top:8px;">
            <button type="button" class="btn btn-sm btn-info" id="quizAudioBtn">Listen 1.0x</button>
            <button type="button" class="btn btn-sm" id="quizSlowBtn">0.65x</button>
            <button type="button" class="btn btn-sm" id="quizTraceBtn">Trace</button>
          </div>
        </div>
        <div id="quizOptions" class="quiz-options"></div>
        <div id="quizReveal" class="hidden">
          <div id="quizFeedback" class="builder-feedback"></div>
          <div class="note-box" id="quizNote"></div>
          <div class="example-box">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;margin-bottom:4px;">
              <strong>Usage Example</strong>
              <div>
                <button type="button" class="btn btn-sm" id="quizExAudioBtn">1.0x</button>
                <button type="button" class="btn btn-sm" id="quizExSlowBtn">0.65x</button>
              </div>
            </div>
            <div id="quizExZh" style="font-weight:700;"></div>
            <div class="pinyin-text" id="quizExPinyin"></div>
            <div id="quizExEn" style="font-size:0.78rem;"></div>
          </div>
        </div>
        <div class="bottom-bar">
          <button type="button" class="btn" id="quizSkipBtn">Skip / Next Question</button>
          <button type="button" class="btn btn-success" id="quizLearnBtn">Mark Learned</button>
        </div>
      </div>
    </section>

    <section id="panel-builder" class="tab-panel">
      <div class="card" style="max-width:680px;margin:0 auto;">
        <div class="section-title">
          <span>Sentence Builder</span>
          <span class="badge badge-warning" id="builderLeftBadge">Unlearned left: 0</span>
        </div>
        <div id="builderActiveView">
          <div class="builder-prompt">
            <div class="builder-prompt-label">Translate into Mandarin (Spoiler-Guarded)</div>
            <div class="builder-en" id="builderPromptEn"></div>
            <div style="font-size:0.72rem;color:#92400e;margin-top:4px;">Chinese &amp; Pinyin stay hidden until you solve the sentence.</div>
          </div>
          <div class="zone-label">Your Answer (tap a tile to remove it):</div>
          <div id="builderAnswer" class="tile-zone"></div>
          <div class="zone-label">Word Bank (tap tiles to hear &amp; build):</div>
          <div id="builderBank" class="tile-bank"></div>
          <div id="builderFeedback" class="builder-feedback hidden"></div>
          <div id="builderReveal" class="hidden" style="margin-bottom:10px;">
            <div class="example-box" style="margin-top:0;margin-bottom:6px;background:var(--success-soft);border-color:#a7f3d0;color:#065f46;">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;">
                <strong>Completed Sentence</strong>
                <div>
                  <button type="button" class="btn btn-sm" id="builderPlayFullBtn">Listen 1.0x</button>
                  <button type="button" class="btn btn-sm" id="builderSlowFullBtn">0.65x</button>
                  <button type="button" class="btn btn-sm" id="builderTraceBtn">Trace</button>
                </div>
              </div>
              <div id="builderRevealZh" class="zh-text" style="margin-top:4px;"></div>
              <div id="builderRevealPinyin" class="pinyin-text"></div>
            </div>
            <div class="note-box" id="builderRevealNote"></div>
            <div class="example-box">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;margin-bottom:4px;">
                <strong>Usage Example</strong>
                <div>
                  <button type="button" class="btn btn-sm" id="builderExAudioBtn">1.0x</button>
                  <button type="button" class="btn btn-sm" id="builderExSlowBtn">0.65x</button>
                </div>
              </div>
              <div id="builderExZh" style="font-weight:700;"></div>
              <div class="pinyin-text" id="builderExPinyin"></div>
              <div id="builderExEn" style="font-size:0.78rem;"></div>
            </div>
          </div>
          <div class="bottom-bar">
            <button type="button" class="btn" id="builderClearBtn">Clear</button>
            <button type="button" class="btn btn-info" id="builderCheckBtn">Check Order</button>
            <button type="button" class="btn btn-success" id="builderLearnNextBtn">Mark Learned &amp; Next</button>
            <button type="button" class="btn" id="builderSkipBtn">Skip / New</button>
          </div>
        </div>
        <div id="builderEmptyView" class="empty-state hidden">
          <p style="font-weight:700;margin-bottom:8px;">All unlearned builder sentences are marked Learned!</p>
          <p>Go to <strong>Learned &amp; Review</strong> to unmark any sentence and practice it again.</p>
        </div>
      </div>
    </section>

    <section id="panel-trace" class="tab-panel">
      <div class="card trace-wrap">
        <div class="section-title">
          <span>Character Tracing</span>
          <span style="display:flex;gap:8px;align-items:center;">
            <span class="badge badge-primary" id="traceProgress">1 / 1</span>
            <button type="button" class="btn btn-sm btn-primary trace-close" id="traceCloseBtn">Done</button>
          </span>
        </div>
        <select id="traceEntrySelect" class="select" aria-label="Select entry to trace"></select>
        <div id="traceMeta" style="margin-top:8px;">
          <div class="pinyin-text" id="tracePinyin"></div>
          <div class="en-text" id="traceEn"></div>
        </div>
        <div id="traceChars" class="trace-chars"></div>
        <div id="traceStatus" class="trace-status"></div>
        <div class="trace-canvas-box">
          <canvas id="traceCanvas" width="320" height="320" aria-label="Character tracing canvas"></canvas>
        </div>
        <div class="bottom-bar">
          <button type="button" class="btn btn-sm" id="tracePrevCharBtn">Prev Char</button>
          <button type="button" class="btn btn-sm" id="traceNextCharBtn">Next Char</button>
          <button type="button" class="btn btn-sm btn-info" id="traceListenBtn">Listen</button>
          <button type="button" class="btn btn-sm btn-toggle on" id="traceGuideBtn">Guide: ON</button>
          <button type="button" class="btn btn-sm btn-primary" id="traceHintBtn">Hint Order</button>
          <button type="button" class="btn btn-sm" id="traceUndoBtn">Undo</button>
          <button type="button" class="btn btn-sm btn-warning" id="traceClearBtn">Clear</button>
        </div>
      </div>
    </section>

    <section id="panel-learned" class="tab-panel">
      <div class="card">
        <div class="section-title">
          <span>Learned &amp; Review</span>
          <button type="button" class="btn btn-sm btn-warning" id="unmarkAllBtn">Unmark All</button>
        </div>
        <div id="learnedList" class="deck-grid"></div>
      </div>
    </section>

    <section id="panel-lab" class="tab-panel">
      <div class="lab-grid">
        <div class="card">
          <div class="section-title">Practice Drill Generator</div>
          <p style="font-size:0.8rem;color:var(--muted);margin-bottom:10px;">Generate a quick drill from random unlearned entries in your sheet.</p>
          <div style="display:flex;flex-wrap:wrap;gap:6px;">
            <button type="button" class="btn btn-sm btn-primary" data-drill="cloze">Fill-in-the-Blank</button>
            <button type="button" class="btn btn-sm btn-info" data-drill="dialogue">Mini-Dialogue</button>
            <button type="button" class="btn btn-sm btn-success" data-drill="reverse">Reverse Translation</button>
          </div>
          <div id="drillOutput" class="drill-output">Choose a drill mode above to start practicing.</div>
        </div>
        <div class="card">
          <div class="section-title">Writing Feedback Lab</div>
          <p style="font-size:0.8rem;color:var(--muted);margin-bottom:8px;">Write a Chinese sentence using words from your deck:</p>
          <textarea id="labInput" class="textarea" placeholder="Example: 我回了一趟中国，觉得很好玩。"></textarea>
          <div style="margin-top:8px;display:flex;gap:6px;flex-wrap:wrap;">
            <button type="button" class="btn btn-primary" id="labEvaluateBtn">Evaluate Sentence</button>
            <button type="button" class="btn" id="labSampleBtn">Insert Target Words</button>
          </div>
          <div id="labOutput" class="drill-output">Your feedback will appear here.</div>
        </div>
      </div>
    </section>

    <aside class="ai-drawer" aria-label="AI Tutor Chat Drawer">
      <button type="button" id="aiDrawerToggle" class="ai-drawer-toggle" aria-expanded="false">
        <span>Ask AI Tutor about this tab...</span>
        <span id="aiDrawerChevron">▼</span>
      </button>
      <div id="aiDrawerBody" class="ai-drawer-body hidden">
        <div class="ai-config-row">
          <select id="aiModelSelect" class="select" aria-label="Gemini model">
            <option value="gemini-2.5-flash" selected>gemini-2.5-flash</option>
            <option value="gemini-2.0-flash">gemini-2.0-flash</option>
            <option value="gemini-1.5-flash">gemini-1.5-flash</option>
          </select>
          <input type="password" id="aiKeyInput" class="input" placeholder="Optional Gemini API key (blank = local tutor fallback)" />
        </div>
        <div id="aiContextInfo" style="font-size:0.72rem;color:var(--muted);margin-bottom:6px;">Context: Study Deck</div>
        <div id="aiMessages" class="ai-messages"></div>
        <div class="ai-input-row">
          <input type="text" id="aiChatInput" class="input" placeholder="Ask about grammar, pinyin, or the current phrase..." />
          <button type="button" id="aiSendBtn" class="btn btn-primary">Send</button>
        </div>
      </div>
    </aside>
  </div>

  <dialog id="traceSheet" class="trace-sheet" aria-label="Trace characters"></dialog>

  <div id="toast" class="toast hidden"></div>

  <div id="importModal" class="hidden" style="position:fixed;inset:0;z-index:999;background:rgba(15,23,42,0.55);display:flex;align-items:center;justify-content:center;padding:12px;">
    <div class="card" style="width:100%;max-width:560px;max-height:90vh;overflow-y:auto;">
      <div class="section-title">
        <span>Import More Rows</span>
        <button type="button" id="closeImportBtn" class="btn btn-sm">Close</button>
      </div>
      <p style="font-size:0.8rem;color:var(--muted);margin-bottom:10px;">
        Upload a <strong>.csv, .tsv, .json, or .txt</strong> file, or paste rows directly from Google Sheets (columns: <em>Chinese, Pinyin, English, Russian, Note</em>). Duplicates are skipped automatically and your Learned marks stay intact.
      </p>
      <div style="margin-bottom:10px;">
        <label style="display:block;font-size:0.75rem;font-weight:700;margin-bottom:4px;">Option 1: Upload File</label>
        <input type="file" id="importFileInput" accept=".csv,.tsv,.json,.txt" class="input" />
      </div>
      <div style="margin-bottom:10px;">
        <label style="display:block;font-size:0.75rem;font-weight:700;margin-bottom:4px;">Option 2: Paste Rows</label>
        <textarea id="importPasteArea" class="textarea" rows="5" placeholder="你好&#9;nǐ hǎo&#9;Hello&#9;Привет&#9;Common greeting"></textarea>
      </div>
      <div id="importStatus" style="font-size:0.8rem;font-weight:600;color:#065f46;margin-bottom:10px;"></div>
      <div style="display:flex;justify-content:flex-end;gap:8px;flex-wrap:wrap;">
        <button type="button" id="clearImportedBtn" class="btn btn-sm btn-warning">Clear Custom Rows</button>
        <button type="button" id="runImportBtn" class="btn btn-primary">Import &amp; Save Rows</button>
      </div>
    </div>
  </div>

  <script>window.__SEED_VOCAB__ = {json.dumps(vocab, ensure_ascii=False)};</script>
  <script>{audio_js}</script>
  <script>{storage_js}</script>
  <script>{tracing_js}</script>
  <script>{ui_js}</script>
</body>
</html>
"""

    required_ids = [
        "togglePinyinBtn",
        "toggleSoundBtn",
        "stopAudioBtn",
        "openImportBtn",
        "mainTabs",
        "importModal",
        "aiDrawerToggle",
        "builderActiveView",
        "traceCanvas",
        "traceSheet",
    ]
    for req_id in required_ids:
        assert f'id="{req_id}"' in html, f"Build invariant failed: missing #{req_id}"
    assert len(vocab) >= 50, f"Build invariant failed: expected >= 50 vocab entries, got {len(vocab)}"

    OUT_FILE.parent.mkdir(parents=True, exist_ok=True)
    OUT_FILE.write_text(html, encoding="utf-8")
    print(f"Built {OUT_FILE} with {len(vocab)} entries. All invariants passed.")

if __name__ == "__main__":
    main()