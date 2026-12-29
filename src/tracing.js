window.TraceEngine = (function () {
    "use strict";
  
    let canvas = null;
    let ctx = null;
    let activeChar = "";
    let showGuide = true;
    let strokes = [];
    let currentStroke = null;
    let isDrawing = false;
  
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
      return size;
    }
  
    function getPoint(e) {
      const rect = canvas.getBoundingClientRect();
      return {
        x: e.clientX - rect.left,
        y: e.clientY - rect.top
      };
    }
  
    function redraw() {
      if (!canvas || !ctx) return;
      const size = parseFloat(canvas.style.width) || 320;
      ctx.clearRect(0, 0, size, size);
  
      // Tianzige (field grid) guide lines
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
  
      // Faint character guide
      if (showGuide && activeChar) {
        ctx.save();
        ctx.fillStyle = "rgba(148, 163, 184, 0.32)";
        ctx.font = `700 ${Math.round(size * 0.72)}px "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(activeChar, size / 2, size / 2 + size * 0.03);
        ctx.restore();
      }
  
      // User strokes
      ctx.save();
      ctx.strokeStyle = "#0f172a";
      ctx.lineWidth = Math.max(8, Math.round(size * 0.032));
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      strokes.forEach((stroke) => {
        if (!stroke.length) return;
        ctx.beginPath();
        ctx.moveTo(stroke[0].x, stroke[0].y);
        for (let i = 1; i < stroke.length; i++) {
          ctx.lineTo(stroke[i].x, stroke[i].y);
        }
        ctx.stroke();
      });
      ctx.restore();
    }
  
    function bindEvents() {
      if (!canvas || canvas.dataset.traceBound === "1") return;
      canvas.dataset.traceBound = "1";
  
      canvas.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        canvas.setPointerCapture(e.pointerId);
        isDrawing = true;
        currentStroke = [getPoint(e)];
        strokes.push(currentStroke);
        redraw();
      });
  
      canvas.addEventListener("pointermove", (e) => {
        if (!isDrawing || !currentStroke) return;
        e.preventDefault();
        currentStroke.push(getPoint(e));
        redraw();
      });
  
      const endStroke = () => {
        isDrawing = false;
        currentStroke = null;
      };
      canvas.addEventListener("pointerup", endStroke);
      canvas.addEventListener("pointercancel", endStroke);
      canvas.addEventListener("pointerleave", endStroke);
    }
  
    function mount(char) {
      activeChar = char || "";
      strokes = [];
      setupCanvas();
      bindEvents();
      redraw();
    }
  
    function clear() {
      strokes = [];
      redraw();
    }
  
    function undo() {
      strokes.pop();
      redraw();
    }
  
    function setGuide(on) {
      showGuide = !!on;
      redraw();
    }
  
    function isGuideOn() {
      return showGuide;
    }
  
    return { mount, clear, undo, setGuide, isGuideOn };
  })();
  