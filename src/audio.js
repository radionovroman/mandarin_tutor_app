window.AudioEngine = (function () {
    "use strict";
  
    let audioCtx = null;
    let voicesCache = [];
    let speechToken = 0;
    let pauseTimer = null;
  
    function cacheVoices() {
      if (!("speechSynthesis" in window)) return [];
      try {
        const v = window.speechSynthesis.getVoices();
        if (v && v.length) voicesCache = v;
      } catch (e) {}
      return voicesCache;
    }
  
    if ("speechSynthesis" in window) {
      try {
        cacheVoices();
        window.speechSynthesis.onvoiceschanged = cacheVoices;
      } catch (e) {}
    }
  
    function stopAllAudio() {
      speechToken += 1;
      if (pauseTimer) {
        clearTimeout(pauseTimer);
        pauseTimer = null;
      }
      try {
        if ("speechSynthesis" in window) window.speechSynthesis.cancel();
      } catch (e) {}
    }
  
    function playChime(soundOn) {
      if (!soundOn) return;
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        if (!audioCtx) audioCtx = new AC();
        if (audioCtx.state === "suspended") audioCtx.resume();
        const now = audioCtx.currentTime;
        [587.33, 880].forEach((freq, i) => {
          const osc = audioCtx.createOscillator();
          const gain = audioCtx.createGain();
          osc.type = "sine";
          osc.frequency.setValueAtTime(freq, now + i * 0.11);
          gain.gain.setValueAtTime(0.001, now + i * 0.11);
          gain.gain.exponentialRampToValueAtTime(0.11, now + i * 0.11 + 0.02);
          gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.11 + 0.25);
          osc.connect(gain);
          gain.connect(audioCtx.destination);
          osc.start(now + i * 0.11);
          osc.stop(now + i * 0.11 + 0.26);
        });
      } catch (e) {}
    }
  
    function speakZh(text, rate, onDone, tokenOverride, soundOn) {
      if (!soundOn || !text || !("speechSynthesis" in window)) {
        if (onDone) onDone();
        return;
      }
      const myToken = tokenOverride !== null && tokenOverride !== undefined ? tokenOverride : ++speechToken;
      try {
        if (window.speechSynthesis.paused) window.speechSynthesis.resume();
        const utter = new SpeechSynthesisUtterance(text);
        utter.lang = "zh-CN";
        utter.rate = rate;
        const vs = cacheVoices();
        const zhVoice = vs.find(v => /zh[-_]?CN/i.test(v.lang)) || vs.find(v => /^zh/i.test(v.lang));
        if (zhVoice) utter.voice = zhVoice;
        utter.onend = () => {
          if (myToken === speechToken && onDone) onDone();
        };
        utter.onerror = () => {
          if (myToken === speechToken && onDone) onDone();
        };
        window.speechSynthesis.speak(utter);
      } catch (e) {
        if (onDone) onDone();
      }
    }
  
    function speakFresh(text, rate, soundOn) {
      stopAllAudio();
      const tok = ++speechToken;
      speakZh(text, rate, null, tok, soundOn);
    }
  
    function playChainedCompletion(lastWord, fullSentence, soundOn) {
      stopAllAudio();
      const tok = ++speechToken;
      playChime(soundOn);
      speakZh(lastWord, 1.0, () => {
        pauseTimer = setTimeout(() => {
          if (tok === speechToken) {
            speakZh(fullSentence, 0.95, null, tok, soundOn);
          }
        }, 350);
      }, tok, soundOn);
    }
  
    return { stopAllAudio, playChime, speakZh, speakFresh, playChainedCompletion };
  })();
  