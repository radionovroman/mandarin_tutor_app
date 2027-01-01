window.TraceEngine = (function () {
  "use strict";

  let canvas = null;
  let ctx = null;
  let maskCanvas = null;
  let maskCtx = null;

  let activeChar = "";
  let showGuide = true;
  let strokes = [];
  let strokeChecks = []; // "ok"
  let currentStroke = null;
  let isDrawing = false;

  // Locked to the stroke index that failed; stays until that stroke passes, Undo/Clear, or Hint Order.
  let errorHintStrokeIndex = null;
  let blurRafId = null;
  let blurPhase = 0; // 0..1 motion along the failed stroke

  let animTimer = null;
  let animState = null; // { strokeIndex, progress, strokes }
  let referenceCache = new Map(); // char -> Array<Array<{x,y}>>
  let loadingChar = "";
  let statusCallback = null;
  let completeCallback = null;
  let lastTime = 0;

  // Stroke data for the active character: { medians, paths } or null
  function reference() {
    return referenceCache.get(activeChar) || null;
  }

  function isComplete() {
    const ref = reference();
    return !!ref && !isDrawing && strokes.length === ref.medians.length;
  }

  function notifyComplete() {
    if (typeof completeCallback === "function") completeCallback(isComplete());
    if (canvas) canvas.classList.toggle("done", isComplete());
  }

  function notifyStatus(text, tone) {
    if (typeof statusCallback === "function") {
      statusCallback(text || "", tone || "muted");
    }
  }

  function stopAnimation() {
    if (animTimer) {
      clearTimeout(animTimer);
      animTimer = null;
    }
    animState = null;
  }

  function stopBlurMotion() {
    if (blurRafId !== null) {
      cancelAnimationFrame(blurRafId);
      blurRafId = null;
    }
  }

  function startBlurMotion() {
    stopBlurMotion();
    let lastTime = performance.now();
    const durationMs = 1150;

    function step(now) {
      if (errorHintStrokeIndex === null || !showGuide || isDrawing) {
        blurRafId = null;
        return;
      }
      const dt = Math.min(80, now - lastTime);
      lastTime = now;
      blurPhase = (blurPhase + dt / durationMs) % 1;
      redraw();
      blurRafId = requestAnimationFrame(step);
    }

    blurRafId = requestAnimationFrame(step);
  }

  function setupCanvas() {
    canvas = document.getElementById("traceCanvas");
    if (!canvas) return null;
    ctx = canvas.getContext("2d");

    const rect = canvas.getBoundingClientRect();
    const size = Math.max(240, Math.min(rect.width || 320, 360));
    const dpr = window.devicePixelRatio || 1;
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    canvas.style.width = size + "px";
    canvas.style.height = size + "px";
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    if (!maskCanvas) {
      maskCanvas = document.createElement("canvas");
      maskCtx = maskCanvas.getContext("2d");
    }
    maskCanvas.width = size * dpr;
    maskCanvas.height = size * dpr;
    maskCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

    return size;
  }

  function getPoint(e) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top
    };
  }

  function normalizeMedians(medians) {
    if (!Array.isArray(medians) || !medians.length) return null;
    return medians.map(pts =>
      pts.map(([x, y]) => ({
        x: 0.08 + (x / 1024) * 0.84,
        y: 0.08 + ((900 - y) / 1024) * 0.84
      }))
    );
  }

  function ensureReference(char) {
    if (!char) return Promise.resolve(null);
    if (referenceCache.has(char)) {
      return Promise.resolve(referenceCache.get(char));
    }
    if (typeof fetch !== "function") {
      referenceCache.set(char, null);
      return Promise.resolve(null);
    }
    loadingChar = char;
    const url = "https://cdn.jsdelivr.net/npm/hanzi-writer-data@2.0/" + encodeURIComponent(char) + ".json";
    return fetch(url)
      .then(res => (res.ok ? res.json() : null))
      .then(data => {
        const norm = data && Array.isArray(data.medians) ? normalizeMedians(data.medians) : null;
        referenceCache.set(char, norm && Array.isArray(data.strokes)
          ? { medians: norm, paths: data.strokes.map(d => new Path2D(d)) }
          : null);
        if (loadingChar === char) {
          loadingChar = "";
          redraw();
        }
        return norm;
      })
      .catch(() => {
        referenceCache.set(char, null);
        if (loadingChar === char) loadingChar = "";
        return null;
      });
  }

  function getRefStrokes(size) {
    const ref = reference();
    if (!ref) return null;
    const norm = ref.medians;
    return norm.map(pts => pts.map(p => ({ x: p.x * size, y: p.y * size })));
  }

  function dist(a, b) {
    return Math.hypot(a.x - b.x, a.y - b.y);
  }

  function resample(pts, count) {
    if (!pts.length) return [];
    if (pts.length === 1) return Array.from({ length: count }, () => ({ ...pts[0] }));
    const lengths = [0];
    for (let i = 1; i < pts.length; i++) {
      lengths.push(lengths[i - 1] + dist(pts[i - 1], pts[i]));
    }
    const total = lengths[lengths.length - 1] || 1;
    const out = [];
    for (let k = 0; k < count; k++) {
      const target = (k / (count - 1)) * total;
      let i = 1;
      while (i < lengths.length - 1 && lengths[i] < target) i++;
      const segLen = lengths[i] - lengths[i - 1] || 1;
      const t = Math.max(0, Math.min(1, (target - lengths[i - 1]) / segLen));
      out.push({
        x: pts[i - 1].x + (pts[i].x - pts[i - 1].x) * t,
        y: pts[i - 1].y + (pts[i].y - pts[i - 1].y) * t
      });
    }
    return out;
  }

  function scoreStrokeAgainstRef(userPts, refPts, size) {
    if (!userPts || userPts.length < 2 || !refPts || refPts.length < 2) return false;
    const u = resample(userPts, 16);
    const r = resample(refPts, 16);

    const uVec = { x: u[u.length - 1].x - u[0].x, y: u[u.length - 1].y - u[0].y };
    const rVec = { x: r[r.length - 1].x - r[0].x, y: r[r.length - 1].y - r[0].y };
    const uLen = Math.hypot(uVec.x, uVec.y);
    const rLen = Math.hypot(rVec.x, rVec.y);
    if (uLen < size * 0.06) return false;
    if (rLen > size * 0.08) {
      const cos = (uVec.x * rVec.x + uVec.y * rVec.y) / (uLen * rLen);
      if (cos < 0.15) return false;
    }

    const startErr = dist(u[0], r[0]) / size;
    if (startErr > 0.30) return false;

    let sumDist = 0;
    for (let i = 0; i < u.length; i++) {
      sumDist += dist(u[i], r[i]);
    }
    return (sumDist / u.length) / size <= 0.26;
  }

  function evaluateCurrentStroke() {
    if (!canvas || !strokes.length) return;
    const idx = strokes.length - 1;
    const size = parseFloat(canvas.style.width) || 320;
    const refStrokes = getRefStrokes(size);

    if (!refStrokes) {
      strokeChecks[idx] = "ok";
      notifyStatus("Stroke " + (idx + 1) + " recorded.", "muted");
      return;
    }

    if (idx >= refStrokes.length) {
      strokes.pop();
      strokeChecks.pop();
      errorHintStrokeIndex = refStrokes.length - 1;
      blurPhase = 0;
      startBlurMotion();
      notifyStatus("Too many strokes — removed. Retry stroke " + refStrokes.length + ".", "err");
      return;
    }

    const ok = scoreStrokeAgainstRef(strokes[idx], refStrokes[idx], size);
    if (!ok) {
      strokes.pop();
      strokeChecks.pop();
      errorHintStrokeIndex = idx;
      blurPhase = 0;
      startBlurMotion();
      notifyStatus(
        "Wrong stroke order/direction — removed. Watch the blurred motion for stroke " + (idx + 1) + ".",
        "err"
      );
      return;
    }

    strokeChecks[idx] = "ok";
    if (errorHintStrokeIndex === idx) {
      errorHintStrokeIndex = null;
      stopBlurMotion();
    }

    if (idx + 1 === refStrokes.length) {
      notifyStatus("Finished ✓ All " + refStrokes.length + " strokes in order.", "ok");
    } else {
      notifyStatus("Stroke " + (idx + 1) + "/" + refStrokes.length + " OK.", "ok");
    }
  }

  // Fill one real stroke outline (data space is 1024 units, y pointing up)
  function fillGlyphStroke(target, path, size, color) {
    const k = (0.84 * size) / 1024;
    target.save();
    target.translate(0.08 * size, 0.08 * size + 900 * k);
    target.scale(k, -k);
    target.fillStyle = color;
    target.fill(path);
    target.restore();
  }

  // Slow or firm is thick, fast or light is thin
  function addPoint(stroke, e, size) {
    const p = getPoint(e);
    const prev = stroke[stroke.length - 1];
    const max = size * 0.062;
    if (!prev) {
      p.w = max * 0.55;
    } else {
      const d = dist(prev, p);
      if (d < 0.8) return;
      const speed = d / Math.max(1, e.timeStamp - lastTime); // px per ms
      const force = e.pointerType === "pen" && e.pressure > 0
        ? 0.3 + e.pressure
        : Math.max(0.4, 1.1 - speed * 0.45);
      p.w = prev.w * 0.65 + max * Math.min(1.15, force) * 0.35;
    }
    lastTime = e.timeStamp;
    stroke.push(p);
  }

  // Slanted oval nib stamped along the path
  function drawBrush(stroke) {
    ctx.save();
    ctx.fillStyle = "#111827";
    ctx.beginPath();
    stroke.forEach((p, i) => {
      const a = stroke[i - 1] || p;
      const steps = Math.max(1, Math.ceil(dist(a, p)));
      for (let s = 1; s <= steps; s++) {
        const t = s / steps;
        const x = a.x + (p.x - a.x) * t;
        const y = a.y + (p.y - a.y) * t;
        const r = (a.w + (p.w - a.w) * t) / 2;
        ctx.moveTo(x + r * Math.SQRT1_2, y - r * Math.SQRT1_2);
        ctx.ellipse(x, y, r, r * 0.65, -Math.PI / 4, 0, Math.PI * 2);
      }
    });
    ctx.fill();
    ctx.restore();
  }

  function sliceSegmentByPhase(pts, startPhase, endPhase) {
    if (!pts || pts.length < 2) return [];
    const total = (pts.length - 1);
    const s = Math.max(0, Math.min(total, startPhase * total));
    const e = Math.max(s, Math.min(total, endPhase * total));
    const out = [];
    const startIdx = Math.floor(s);
    const endIdx = Math.ceil(e);

    const interp = (tPos) => {
      const i = Math.min(total - 1, Math.floor(tPos));
      const frac = tPos - i;
      return {
        x: pts[i].x + (pts[i + 1].x - pts[i].x) * frac,
        y: pts[i].y + (pts[i + 1].y - pts[i].y) * frac
      };
    };

    out.push(interp(s));
    for (let i = startIdx + 1; i <= endIdx && i < pts.length; i++) {
      out.push(pts[i]);
    }
    out.push(interp(e));
    return out;
  }

  function drawMotionBlurErrorHint(size) {
    if (errorHintStrokeIndex === null || !activeChar || !maskCtx || isDrawing) return;
    const refStrokes = getRefStrokes(size);
    const targetStroke = refStrokes && refStrokes[errorHintStrokeIndex];
    if (!targetStroke || targetStroke.length < 2) return;

    const tailPhase = Math.max(0, blurPhase - 0.28);
    const seg = sliceSegmentByPhase(targetStroke, tailPhase, blurPhase);
    if (seg.length < 2) return;

    // Clip motion-blurred trail strictly inside the character glyph silhouette
    maskCtx.save();
    maskCtx.clearRect(0, 0, size, size);
    fillGlyphStroke(maskCtx, reference().paths[errorHintStrokeIndex], size, "#000000");

    maskCtx.globalCompositeOperation = "source-in";
    maskCtx.filter = "blur(7px)";
    maskCtx.strokeStyle = "rgba(220, 38, 38, 0.85)";
    maskCtx.lineWidth = Math.max(16, Math.round(size * 0.075));
    maskCtx.lineCap = "round";
    maskCtx.lineJoin = "round";
    maskCtx.beginPath();
    maskCtx.moveTo(seg[0].x, seg[0].y);
    for (let i = 1; i < seg.length; i++) {
      maskCtx.lineTo(seg[i].x, seg[i].y);
    }
    maskCtx.stroke();
    maskCtx.restore();

    ctx.save();
    ctx.drawImage(maskCanvas, 0, 0, size, size);
    ctx.restore();
  }

  function redraw() {
    if (!canvas || !ctx) return;
    const size = parseFloat(canvas.style.width) || 320;
    ctx.clearRect(0, 0, size, size);

    // Tianzige grid
    ctx.save();
    ctx.strokeStyle = "#e2e8f0";
    ctx.lineWidth = 1;
    ctx.strokeRect(0.5, 0.5, size - 1, size - 1);
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(size / 2, 0);
    ctx.lineTo(size / 2, size);
    ctx.moveTo(0, size / 2);
    ctx.lineTo(size, size / 2);
    ctx.stroke();
    ctx.restore();

    // Faint guide: the real stroke shapes, or a font glyph when there is no stroke data
    const ref = reference();
    if (showGuide && activeChar) {
      const faint = "rgba(148, 163, 184, 0.30)";
      if (ref) {
        ref.paths.forEach(path => fillGlyphStroke(ctx, path, size, faint));
      } else {
        ctx.save();
        ctx.fillStyle = faint;
        ctx.font = `700 ${Math.round(size * 0.72)}px "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(activeChar, size / 2, size / 2 + size * 0.03);
        ctx.restore();
      }
    }

    // Motion-blurred hint clipped inside glyph ONLY for the failed stroke while idle
    if (showGuide && errorHintStrokeIndex !== null && !isDrawing) {
      drawMotionBlurErrorHint(size);
    }

    // Accepted strokes become finished shapes; the one being drawn stays as brush ink
    const done = isComplete();
    strokes.forEach((stroke, i) => {
      if (ref && stroke !== currentStroke) {
        fillGlyphStroke(ctx, ref.paths[i], size, done ? "#047857" : "#111827");
      } else {
        drawBrush(stroke);
      }
    });

    // Animated Hint Order demo (only when user clicks Hint Order)
    if (animState && animState.strokes && animState.strokes.length) {
      const { strokeIndex, progress, strokes: demoStrokes } = animState;
      const pts = demoStrokes[strokeIndex];
      if (pts && pts.length) {
        const count = Math.max(1, Math.floor(pts.length * progress));
        ctx.save();
        ctx.strokeStyle = "rgba(220, 38, 38, 0.85)";
        ctx.lineWidth = Math.max(7, Math.round(size * 0.028));
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y);
        for (let i = 1; i < count; i++) {
          ctx.lineTo(pts[i].x, pts[i].y);
        }
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  function bindEvents() {
    if (!canvas || canvas.dataset.traceBound === "1") return;
    canvas.dataset.traceBound = "1";

    let pointerId = null;

    canvas.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      if (isDrawing || !activeChar || isComplete()) return; // finished characters are locked
      if (!referenceCache.has(activeChar)) {
        notifyStatus("Loading strokes, try again in a moment.", "muted");
        return;
      }
      stopAnimation();
      stopBlurMotion();
      canvas.setPointerCapture(e.pointerId);
      pointerId = e.pointerId;
      isDrawing = true;
      currentStroke = [];
      addPoint(currentStroke, e, parseFloat(canvas.style.width) || 320);
      strokes.push(currentStroke);
      strokeChecks.push("ok");
      redraw();
    });

    canvas.addEventListener("pointermove", (e) => {
      if (!isDrawing || e.pointerId !== pointerId) return;
      e.preventDefault();
      const size = parseFloat(canvas.style.width) || 320;
      const moves = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
      (moves.length ? moves : [e]).forEach(m => addPoint(currentStroke, m, size));
      redraw();
    });

    const endStroke = (e) => {
      if (!isDrawing || e.pointerId !== pointerId) return;
      isDrawing = false;
      currentStroke = null;
      if (e.type === "pointercancel") {
        strokes.pop();
        strokeChecks.pop();
      } else {
        evaluateCurrentStroke();
      }
      redraw();
      notifyComplete();
    };
    canvas.addEventListener("pointerup", endStroke);
    canvas.addEventListener("pointercancel", endStroke);
  }

  function mount(char, finished) {
    stopAnimation();
    stopBlurMotion();
    activeChar = char || "";
    strokes = [];
    strokeChecks = [];
    currentStroke = null;
    isDrawing = false;
    errorHintStrokeIndex = null;
    blurPhase = 0;
    setupCanvas();
    bindEvents();
    canvas.classList.remove("done");
    redraw();
    if (!activeChar) return;
    ensureReference(activeChar).then(() => {
      const ref = reference();
      if (activeChar !== char || !finished || !ref || strokes.length) return;
      strokes = ref.medians.map(() => []);
      strokeChecks = ref.medians.map(() => "ok");
      redraw();
      canvas.classList.add("done");
      notifyStatus("Finished ✓ Tap Clear to practise it again.", "ok");
    });
  }

  function clear() {
    stopAnimation();
    stopBlurMotion();
    strokes = [];
    strokeChecks = [];
    errorHintStrokeIndex = null;
    blurPhase = 0;
    redraw();
    notifyStatus("Cleared.", "muted");
    notifyComplete();
  }

  function undo() {
    stopAnimation();
    stopBlurMotion();
    strokes.pop();
    strokeChecks.pop();
    errorHintStrokeIndex = null;
    blurPhase = 0;
    redraw();
    notifyStatus("Undid last stroke.", "muted");
    notifyComplete();
  }

  function setGuide(on) {
    showGuide = !!on;
    if (!showGuide) {
      stopAnimation();
      stopBlurMotion();
      errorHintStrokeIndex = null;
    } else if (errorHintStrokeIndex !== null) {
      startBlurMotion();
    }
    redraw();
  }

  function isGuideOn() {
    return showGuide;
  }

  function runAnimation(demoStrokes) {
    const size = parseFloat(canvas.style.width) || 320;
    let sIdx = 0;
    let step = 0;
    const totalSteps = 10;

    function tick() {
      step += 1;
      animState = {
        strokeIndex: sIdx,
        progress: Math.min(1, step / totalSteps),
        strokes: demoStrokes
      };
      notifyStatus("Hint: stroke " + (sIdx + 1) + " of " + demoStrokes.length, "muted");
      redraw();

      if (step < totalSteps) {
        animTimer = setTimeout(tick, 32);
      } else if (sIdx + 1 < demoStrokes.length) {
        sIdx += 1;
        step = 0;
        animTimer = setTimeout(tick, 220);
      } else {
        animTimer = setTimeout(() => {
          animState = null;
          errorHintStrokeIndex = null;
          stopBlurMotion();
          redraw();
          notifyStatus("Your turn.", "muted");
        }, 450);
      }
    }

    tick();
  }

  function playHint() {
    stopAnimation();
    stopBlurMotion();
    if (!canvas || !activeChar) return Promise.resolve(false);
    const size = parseFloat(canvas.style.width) || 320;
    notifyStatus("Loading hint for '" + activeChar + "'...", "muted");
    return ensureReference(activeChar).then(() => {
      const demoStrokes = getRefStrokes(size);
      if (!demoStrokes || !demoStrokes.length) {
        redraw();
        return false;
      }
      runAnimation(demoStrokes);
      return true;
    });
  }

  function setStatusCallback(fn) {
    statusCallback = fn;
  }

  function setCompleteCallback(fn) {
    completeCallback = fn;
  }

  function isPassed() {
    const size = canvas ? (parseFloat(canvas.style.width) || 320) : 320;
    const refStrokes = getRefStrokes(size);
    if (!refStrokes || !refStrokes.length) return false;
    return errorHintStrokeIndex === null && strokes.length === refStrokes.length && strokeChecks.every(c => c === "ok");
  }

  return { mount, clear, undo, setGuide, isGuideOn, playHint, setStatusCallback, setCompleteCallback, isPassed };
})();