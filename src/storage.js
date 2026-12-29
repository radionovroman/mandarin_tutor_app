window.StorageEngine = (function () {
    "use strict";
  
    const STORE = {
      learned: "mandarin_tutor_learned_v1",
      pinyin: "mandarin_tutor_pinyin_v1",
      sound: "mandarin_tutor_sound_v1",
      apiKey: "mandarin_tutor_apikey_v1",
      model: "mandarin_tutor_model_v1",
      customRows: "mandarin_tutor_custom_rows_v1"
    };
  
    function loadJSON(key, fallback) {
      try {
        const raw = localStorage.getItem(key);
        return raw ? JSON.parse(raw) : fallback;
      } catch (e) {
        return fallback;
      }
    }
  
    function saveJSON(key, val) {
      try {
        localStorage.setItem(key, JSON.stringify(val));
      } catch (e) {
        /* ignore quota/sandbox errors */
      }
    }
  
    function normalizeImportedRow(obj) {
      const zh = String(obj.zh || obj.chinese || "").trim();
      const en = String(obj.en || obj.english || "").trim();
      if (!zh) return null;
      const pinyin = String(obj.pinyin || "").trim();
      const note = String(obj.note || "Imported from sheet.").trim();
      const rawTiles = Array.isArray(obj.tiles) && obj.tiles.length
        ? obj.tiles
        : (zh.length <= 4 ? zh.split("") : zh.match(/.{1,2}/g) || [zh]);
      return {
        id: obj.id || ("imp_" + Date.now() + "_" + Math.floor(Math.random() * 100000)),
        zh,
        pinyin,
        en: en || zh,
        category: obj.category || "Everyday & Conversation",
        tiles: rawTiles,
        note,
        exampleZh: obj.exampleZh || zh,
        examplePinyin: obj.examplePinyin || pinyin,
        exampleEn: obj.exampleEn || en || zh
      };
    }
  
    function parseImportedText(raw) {
      const text = String(raw || "").trim();
      if (!text) return [];
      if (text.startsWith("[")) {
        try {
          const arr = JSON.parse(text);
          return Array.isArray(arr) ? arr.map(normalizeImportedRow).filter(Boolean) : [];
        } catch (e) {
          return [];
        }
      }
      const lines = text.split(/\r?\n/).filter(l => l.trim().length > 0);
      const delim = text.includes("\t") ? "\t" : ",";
      const out = [];
      lines.forEach((line, idx) => {
        const cols = line.split(delim).map(c => c.replace(/^"|"$/g, "").trim());
        if (idx === 0 && /^(zh|chinese|汉字|中文)/i.test(cols[0] || "")) return;
        const row = normalizeImportedRow({
          zh: cols[0] || "",
          pinyin: cols[1] || "",
          en: cols[2] || "",
          note: cols[4] || cols[3] || "",
          category: "Imported"
        });
        if (row) out.push(row);
      });
      return out;
    }
  
    function mergeImportedRows(entries, entryById, rows) {
      const seen = new Set(entries.map(e => (e.zh + "|" + e.en).toLowerCase()));
      const existingCustom = loadJSON(STORE.customRows, []);
      let added = 0;
      let skipped = 0;
      rows.forEach(r => {
        const key = (r.zh + "|" + r.en).toLowerCase();
        if (seen.has(key)) {
          skipped += 1;
          return;
        }
        seen.add(key);
        entries.push(r);
        entryById.set(r.id, r);
        existingCustom.push(r);
        added += 1;
      });
      saveJSON(STORE.customRows, existingCustom);
      return { added, skipped };
    }
  
    return { STORE, loadJSON, saveJSON, normalizeImportedRow, parseImportedText, mergeImportedRows };
  })();
  