/* Dhikr Farm — Quran Reader module (AlQuran Cloud API + audio + browser bookmarks) */
(function (global) {
  const FALLBACK_AYAHS = [
    {
      number: 1,
      arabic: "بِسْمِ ٱللَّهِ ٱلرَّحْمَـٰنِ ٱلرَّحِيمِ",
      transliteration: "Bismi Allahi ar-Rahmani ar-Rahim",
      translation: "In the name of God, the Gracious, the Merciful.",
      audio: "",
      englishAudio: ""
    },
    {
      number: 2,
      arabic: "ٱلْحَمْدُ لِلَّهِ رَبِّ ٱلْعَـٰلَمِينَ",
      transliteration: "Al-hamdu lillahi rabbi al-'alamin",
      translation: "Praise be to God, Lord of the Worlds.",
      audio: "",
      englishAudio: ""
    },
    {
      number: 3,
      arabic: "ٱلرَّحْمَـٰنِ ٱلرَّحِيمِ",
      transliteration: "Ar-Rahmani ar-Rahim",
      translation: "The Most Gracious, the Most Merciful.",
      audio: "",
      englishAudio: ""
    },
    {
      number: 4,
      arabic: "مَـٰلِكِ يَوْمِ ٱلدِّينِ",
      transliteration: "Maliki yawmi ad-din",
      translation: "Master of the Day of Judgment.",
      audio: "",
      englishAudio: ""
    }
  ];

  const FALLBACK_WBW_WORDS = {
    1: [
      { position: 1, arabic: "بِسْمِ", translit: "bis'mi", meaning: "In (the) name", audioUrl: "wbw/001_001_001.mp3" },
      { position: 2, arabic: "ٱللَّهِ", translit: "l-lahi", meaning: "(of) Allah", audioUrl: "wbw/001_001_002.mp3" },
      { position: 3, arabic: "ٱلرَّحْمَـٰنِ", translit: "l-raḥmāni", meaning: "the Most Gracious", audioUrl: "wbw/001_001_003.mp3" },
      { position: 4, arabic: "ٱلرَّحِيمِ", translit: "l-raḥīmi", meaning: "the Most Merciful", audioUrl: "wbw/001_001_004.mp3" }
    ],
    2: [
      { position: 1, arabic: "ٱلْحَمْدُ", translit: "al-ḥamdu", meaning: "All praises and thanks", audioUrl: "wbw/001_002_001.mp3" },
      { position: 2, arabic: "لِلَّهِ", translit: "lillahi", meaning: "(be) to Allah", audioUrl: "wbw/001_002_002.mp3" },
      { position: 3, arabic: "رَبِّ", translit: "rabbi", meaning: "(the) Lord", audioUrl: "wbw/001_002_003.mp3" },
      { position: 4, arabic: "ٱلْعَـٰلَمِينَ", translit: "l-ʿālamīna", meaning: "(of) the universe", audioUrl: "wbw/001_002_004.mp3" }
    ],
    3: [
      { position: 1, arabic: "ٱلرَّحْمَـٰنِ", translit: "al-raḥmāni", meaning: "The Most Gracious", audioUrl: "wbw/001_003_001.mp3" },
      { position: 2, arabic: "ٱلرَّحِيمِ", translit: "l-raḥīmi", meaning: "the Most Merciful", audioUrl: "wbw/001_003_002.mp3" }
    ],
    4: [
      { position: 1, arabic: "مَـٰلِكِ", translit: "māliki", meaning: "(The) Master", audioUrl: "wbw/001_004_001.mp3" },
      { position: 2, arabic: "يَوْمِ", translit: "yawmi", meaning: "(of the) Day", audioUrl: "wbw/001_004_002.mp3" },
      { position: 3, arabic: "ٱلدِّينِ", translit: "l-dīni", meaning: "(of) the Judgment", audioUrl: "wbw/001_004_003.mp3" }
    ]
  };

  // Pre-generated full-Quran Clear Qur'an (Talal Itani) audio spoken by Lewis (en-gb · 0.9x, 24 kbps HE-AAC .m4a)
  const ITANI_LEWIS_BASE_URL = "https://dhikr-quran-audio.pages.dev";
  const DEFAULT_RECITER_ID = "ar.husary";
  const DEFAULT_QDC_RECITER = { qdcId: 6, name: "Mahmoud Khalil Al-Husary", fallbackUsed: true };
  const SILENT_WAV_DATA_URI =
    "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=";

  let appState = null;
  let loadedChapter = null;
  let loadedReciter = null;
  let loadedTranslation = null;
  let currentAyahs = [];
  let audioEl = null;
  const audioPreloadCache = new Map();
  let activeUtterance = null;
  let isPlaying = false;
  let hasPausedSession = false;
  let playIndex = 0;
  let playToken = 0;
  let loadToken = 0;
  let bookmarksOpen = false;
  let lastReadAdvancePrevIdx = -1;
  let lastReadAdvanceAt = 0;

  // Pre-generated Talal Itani (Lewis) Surah audio + millisecond timings state
  let itaniTimingsMap = null; // { "1": [[startMs, endMs], ...], ... }
  let itaniTimingsPromise = null;
  let itaniAudioEl = null;
  let itaniAudioUnlocked = false;
  let itaniRafId = null;

  // Word-by-Word Spotlight Mode state (100% millisecond-synced via QDC segments + 60fps rAF)
  let viewMode = "read"; // "read" (Verses) | "wbw" (Words)
  let wbwSpeed = 1; // 1 | 0.75
  let wbwActiveWordPos = 1;
  let wbwRafId = null;
  let wbwLoadToken = 0;
  let wbwChapterData = null; // { chapter, qdcId, reciterName, fallbackUsed, wordsByAyah, audioUrl, timingsByAyah, loading }
  let wbwAudioEl = null;
  let wbwWordAudioEl = null;
  let wbwWordAudioToken = 0;
  let wbwAdvancing = false;
  let wbwSeekReady = true;
  const wbwWordsCache = new Map(); // chapter -> { wordsByAyah: Map, totalPages, loadedPages: Set }
  const wbwAudioCache = new Map(); // "ch:qdcId" -> { audioUrl, timingsByAyah: Map }

  function cleanText(str) {
    return String(str || "").replace(/^\uFEFF/, "").trim();
  }

  function isSaheehSelected() {
    return getSelectedTranslation() === "en.sahih";
  }

  function isItaniSelected() {
    return getSelectedTranslation() === "en.itani";
  }

  function syncVoiceModeLabels() {
    const modeSel = document.getElementById("quran-mode");
    const itani = isItaniSelected();
    const saheeh = isSaheehSelected();
    if (modeSel) {
      const label = itani ? "Lewis" : saheeh ? "Ibrahim Walk" : "Device Voice";
      const biOpt = modeSel.querySelector('option[value="bilingual"]');
      const enOpt = modeSel.querySelector('option[value="english"]');
      if (biOpt) biOpt.textContent = `Arabic + English (${label})`;
      if (enOpt) enOpt.textContent = `English Only (${label})`;
    }
    const voiceWrap = document.getElementById("quran-device-voice-wrap");
    if (voiceWrap) {
      voiceWrap.classList.toggle("hidden", itani || saheeh);
    }
  }

  function getItaniAudioEl() {
    if (!itaniAudioEl) {
      itaniAudioEl = new Audio();
      itaniAudioEl.preload = "auto";
    }
    return itaniAudioEl;
  }

  function unlockItaniAudio() {
    if (itaniAudioUnlocked || !isItaniSelected() || getVoiceMode() === "arabic") return;
    const el = getItaniAudioEl();
    try {
      const hadSrc = Boolean(el.src && el.src !== SILENT_WAV_DATA_URI);
      el.muted = true;
      if (!hadSrc) el.src = SILENT_WAV_DATA_URI;
      const p = el.play();
      if (p && typeof p.then === "function") {
        p.then(() => {
          if (!isPlaying || el.src === SILENT_WAV_DATA_URI) {
            el.pause();
          }
          el.muted = false;
          itaniAudioUnlocked = true;
        }).catch(() => {
          el.muted = false;
        });
      }
    } catch (_) {
      el.muted = false;
    }
  }

  function getItaniSurahAudioUrl(chapter) {
    return `${ITANI_LEWIS_BASE_URL}/${String(Number(chapter) || 1).padStart(3, "0")}.m4a`;
  }

  async function ensureItaniTimings() {
    if (itaniTimingsMap) return itaniTimingsMap;
    if (itaniTimingsPromise) return itaniTimingsPromise;
    itaniTimingsPromise = fetch(`${ITANI_LEWIS_BASE_URL}/timings.json`)
      .then((res) => {
        if (!res.ok) throw new Error(`Timings HTTP ${res.status}`);
        return res.json();
      })
      .then((json) => {
        itaniTimingsMap = json?.chapters || json || null;
        return itaniTimingsMap;
      })
      .catch(() => {
        itaniTimingsPromise = null;
        return null;
      });
    return itaniTimingsPromise;
  }

  function primeItaniChapter(chapter) {
    if (!chapter) return;
    ensureItaniTimings().catch(() => {});
    const el = getItaniAudioEl();
    const url = getItaniSurahAudioUrl(chapter);
    if (el.src !== url) {
      el.src = url;
      el.preload = "auto";
      try { el.load(); } catch (_) {}
    }
  }

  function stopItaniAudio() {
    if (itaniRafId) {
      cancelAnimationFrame(itaniRafId);
      itaniRafId = null;
    }
    if (itaniAudioEl) {
      itaniAudioEl.onended = null;
      itaniAudioEl.onerror = null;
      itaniAudioEl.muted = false;
      try { itaniAudioEl.pause(); } catch (_) {}
    }
  }

  async function playItaniAyahSegment(chapter, ayahNumber, token) {
    const timings = await ensureItaniTimings();
    if (token !== null && (!isPlaying || token !== playToken)) return true;
    const list = timings?.[String(chapter)];
    const seg = Array.isArray(list) ? list[Number(ayahNumber) - 1] : null;
    if (!Array.isArray(seg) || seg.length < 2 || seg[1] <= seg[0]) {
      return false;
    }

    const url = getItaniSurahAudioUrl(chapter);
    const startSec = Math.max(0, seg[0] / 1000);
    const endSec = Math.max(startSec + 0.05, seg[1] / 1000);
    const el = getItaniAudioEl();

    return new Promise((resolve) => {
      let finished = false;
      let safetyTimer = null;

      const done = (ok) => {
        if (finished) return;
        finished = true;
        clearTimeout(safetyTimer);
        if (itaniRafId) {
          cancelAnimationFrame(itaniRafId);
          itaniRafId = null;
        }
        el.removeEventListener("seeked", onSeeked);
        el.removeEventListener("loadedmetadata", onMeta);
        el.onended = null;
        el.onerror = null;
        el.muted = false;
        try { el.pause(); } catch (_) {}
        resolve(ok);
      };

      const watchEnd = () => {
        if (finished) return;
        if (token !== null && (!isPlaying || token !== playToken)) {
          done(true);
          return;
        }
        if (el.currentTime >= endSec - 0.025 || el.ended) {
          done(true);
          return;
        }
        itaniRafId = requestAnimationFrame(watchEnd);
      };

      const startPlaying = () => {
        if (finished) return;
        if (token !== null && (!isPlaying || token !== playToken)) {
          done(true);
          return;
        }
        el.muted = false;
        el.playbackRate = wbwSpeed;
        el.play()
          .then(() => {
            if (!finished) itaniRafId = requestAnimationFrame(watchEnd);
          })
          .catch(() => done(false));
      };

      const onSeeked = () => {
        clearTimeout(safetyTimer);
        el.removeEventListener("seeked", onSeeked);
        startPlaying();
      };

      const doSeek = () => {
        if (finished) return;
        if (el.readyState >= 1 && !el.seeking && Math.abs(el.currentTime - startSec) < 0.06) {
          startPlaying();
          return;
        }
        el.muted = true;
        try { el.pause(); } catch (_) {}
        el.addEventListener("seeked", onSeeked);
        safetyTimer = setTimeout(() => {
          if (!finished && !el.seeking) onSeeked();
        }, 650);
        try {
          el.currentTime = startSec;
        } catch (_) {
          onSeeked();
        }
      };

      const onMeta = () => {
        el.removeEventListener("loadedmetadata", onMeta);
        doSeek();
      };

      el.onended = () => done(true);
      el.onerror = () => done(false);

      if (el.src !== url) {
        el.src = url;
        el.preload = "auto";
        try { el.load(); } catch (_) {}
      }

      if (el.readyState >= 1) {
        doSeek();
      } else {
        el.muted = true;
        el.addEventListener("loadedmetadata", onMeta);
        safetyTimer = setTimeout(() => {
          if (!finished && el.readyState < 1) done(false);
        }, 4500);
        el.play()
          .then(() => {
            if (!finished && el.readyState >= 1) {
              el.removeEventListener("loadedmetadata", onMeta);
              doSeek();
            }
          })
          .catch(() => {
            if (!finished && el.readyState < 1) {
              // Wait briefly for loadedmetadata before falling back
            }
          });
      }
    });
  }

  function getSelectedDeviceVoiceId() {
    return document.getElementById("quran-device-voice")?.value || "";
  }

  function makeVoiceKey(v) {
    return `${v.voiceURI || ""}|${v.name || ""}|${v.lang || ""}`;
  }

  function isEnglishVoice(v) {
    const lang = String(v.lang || "").trim();
    const name = String(v.name || "");
    return /^en(?:g)?(?:[-_]|$)/i.test(lang) || /\benglish\b/i.test(name);
  }

  function getAllDeviceVoices() {
    if (!("speechSynthesis" in window)) return { english: [], other: [], total: 0 };
    const all = window.speechSynthesis.getVoices() || [];
    const seen = new Set();
    const unique = [];
    for (const v of all) {
      if (!v || (!v.name && !v.voiceURI)) continue;
      const key = makeVoiceKey(v);
      if (seen.has(key)) continue;
      seen.add(key);
      unique.push(v);
    }
    const score = (v) => {
      const n = v.name || "";
      if (/enhanced|premium|natural|neural/i.test(n)) return 0;
      if (/siri|google|samsung/i.test(n)) return 1;
      if (v.default) return 2;
      return 3;
    };
    const english = unique.filter(isEnglishVoice);
    const other = unique.filter((v) => !isEnglishVoice(v));
    english.sort((a, b) => score(a) - score(b) || (a.name || "").localeCompare(b.name || "") || (a.lang || "").localeCompare(b.lang || ""));
    other.sort((a, b) => (a.lang || "").localeCompare(b.lang || "") || (a.name || "").localeCompare(b.name || ""));
    return { english, other, total: unique.length };
  }

  let lastVoiceSignature = "";

  function populateDeviceVoices(force = false) {
    const sel = document.getElementById("quran-device-voice");
    if (!sel) return;
    const { english, other, total } = getAllDeviceVoices();
    const sig = english.map(makeVoiceKey).join(";") + "||" + other.map(makeVoiceKey).join(";");
    if (!force && sig === lastVoiceSignature && sel.options.length > 1) return;
    lastVoiceSignature = sig;

    const savedId = appState?.quran?.deviceVoice || sel.value || "";
    const buildOpt = (v) => {
      const key = makeVoiceKey(v);
      const langTag = v.lang ? ` (${v.lang})` : "";
      const defTag = v.default ? " • Default" : "";
      return `<option value="${escapeHtml(key)}">${escapeHtml(v.name || v.voiceURI)}${escapeHtml(langTag)}${defTag}</option>`;
    };

    const parts = [`<option value="">System Default Voice${total ? ` (${total} available)` : ""}</option>`];
    if (english.length) {
      parts.push(`<optgroup label="English Voices (${english.length})">${english.map(buildOpt).join("")}</optgroup>`);
    }
    if (other.length) {
      parts.push(`<optgroup label="All Other Device Voices (${other.length})">${other.map(buildOpt).join("")}</optgroup>`);
    }
    sel.innerHTML = parts.join("");

    if (savedId) {
      const match =
        Array.from(sel.options).find((o) => o.value === savedId) ||
        Array.from(sel.options).find((o) => o.value.startsWith(`${savedId}|`) || o.value.includes(`|${savedId}|`));
      sel.value = match ? match.value : "";
    } else {
      sel.value = "";
    }
  }

  function escapeHtml(str) {
    return String(str || "").replace(/[&<>'"]/g, (ch) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      "'": "&#39;",
      '"': "&quot;"
    }[ch]));
  }

  function getChapterName(num) {
    return global.DhikrFarmData.QURAN_CHAPTERS[(Number(num) || 1) - 1] || `Surah ${num}`;
  }

  function getSelectedChapter() {
    return Number(document.getElementById("quran-chapter")?.value || 1);
  }

  function normalizeReciterId(id) {
    const list = global.DhikrFarmData?.QURAN_RECITERS || [];
    if (id && list.some((r) => r.id === id)) return id;
    return DEFAULT_RECITER_ID;
  }

  function getSelectedReciter() {
    return normalizeReciterId(document.getElementById("quran-reciter")?.value);
  }

  function getSelectedTranslation() {
    return document.getElementById("quran-translation")?.value || "en.itani";
  }

  function getVoiceMode() {
    return document.getElementById("quran-mode")?.value || "arabic";
  }

  function getPlaybackFlow() {
    return document.getElementById("quran-flow")?.value || "auto-next";
  }

  function getPlaybackSpeed() {
    const val = Number(document.getElementById("quran-speed")?.value || wbwSpeed || 1);
    return val === 0.75 ? 0.75 : 1;
  }

  function saveQuranPrefs() {
    if (!appState) return;
    appState.quran.reciter = getSelectedReciter();
    appState.quran.translation = getSelectedTranslation();
    appState.quran.deviceVoice = getSelectedDeviceVoiceId();
    appState.quran.mode = getVoiceMode();
    appState.quran.flow = getPlaybackFlow();
    appState.quran.viewMode = viewMode;
    appState.quran.speed = getPlaybackSpeed();
    global.DhikrFarmStore.saveState(appState);
  }

  function getWbwReciterInfo() {
    const recId = getSelectedReciter();
    const list = global.DhikrFarmData?.QURAN_RECITERS || [];
    const found = list.find((r) => r.id === recId);
    if (found?.qdcId) {
      return { qdcId: found.qdcId, name: found.name, fallbackUsed: false };
    }
    return { ...DEFAULT_QDC_RECITER };
  }

  function getWbwAudioEl() {
    if (!wbwAudioEl) {
      wbwAudioEl = new Audio();
      wbwAudioEl.preload = "auto";
    }
    return wbwAudioEl;
  }

  function parseQdcVerseWords(versesArr, targetMap) {
    for (const v of versesArr || []) {
      const ayahNum = Number(v.verse_number);
      if (!ayahNum) continue;
      const words = (v.words || [])
        .filter((w) => w && w.char_type_name === "word")
        .map((w, i) => ({
          position: Number(w.position) || i + 1,
          arabic: cleanText(w.text_uthmani || w.text || ""),
          translit: cleanText(w.transliteration?.text || ""),
          meaning: cleanText(w.translation?.text || ""),
          audioUrl: w.audio_url || ""
        }));
      targetMap.set(ayahNum, words);
    }
  }

  async function fetchWbwWordsPage(chapter, pageNum, entry) {
    if (entry.loadedPages.has(pageNum)) return;
    const url = `https://api.qurancdn.com/api/qdc/verses/by_chapter/${chapter}?words=true&word_fields=text_uthmani&per_page=50&page=${pageNum}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`QDC words HTTP ${res.status}`);
    const json = await res.json();
    parseQdcVerseWords(json?.verses, entry.wordsByAyah);
    entry.loadedPages.add(pageNum);
    if (json?.pagination?.total_pages) {
      entry.totalPages = Number(json.pagination.total_pages) || 1;
    }
  }

  async function ensureWbwPageForAyah(chapter, ayahNum) {
    const entry = wbwWordsCache.get(chapter);
    if (!entry) return;
    const neededPage = Math.max(1, Math.ceil((Number(ayahNum) || 1) / 50));
    if (!entry.loadedPages.has(neededPage)) {
      await fetchWbwWordsPage(chapter, neededPage, entry);
    }
  }

  async function fetchWbwAudioTimings(chapter, qdcId) {
    const key = `${chapter}:${qdcId}`;
    if (wbwAudioCache.has(key)) return wbwAudioCache.get(key);
    const url = `https://api.qurancdn.com/api/qdc/audio/reciters/${qdcId}/audio_files?chapter=${chapter}&segments=true`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`QDC audio HTTP ${res.status}`);
    const json = await res.json();
    const af = (json?.audio_files || [])[0];
    if (!af?.audio_url) throw new Error("Missing QDC audio_url");

    const timingsByAyah = new Map();
    for (const vt of af.verse_timings || []) {
      const parts = String(vt.verse_key || "").split(":");
      const ayahNum = Number(parts[1]);
      if (!ayahNum) continue;
      const from = Number(vt.timestamp_from) || 0;
      const to = Number(vt.timestamp_to) || 0;
      const segs = (vt.segments || [])
        .filter((s) => Array.isArray(s) && s.length >= 3 && Number(s[2]) > Number(s[1]))
        .map((s) => [Number(s[0]), Number(s[1]), Number(s[2])])
        .sort((a, b) => a[1] - b[1]);
      const startMs = segs.length ? Math.max(0, Math.min(from, segs[0][1])) : Math.max(0, from);
      timingsByAyah.set(ayahNum, { from, to, startMs, segments: segs });
    }
    const result = { audioUrl: af.audio_url, timingsByAyah };
    wbwAudioCache.set(key, result);
    return result;
  }

  async function loadWbwForCurrentChapter(targetAyahNum = null) {
    const ch = loadedChapter || getSelectedChapter();
    const recInfo = getWbwReciterInfo();
    const myToken = ++wbwLoadToken;
    const ayahNum = targetAyahNum || currentAyahs[playIndex]?.number || 1;
    const neededPage = Math.max(1, Math.ceil(ayahNum / 50));

    // Reuse cached chapter data immediately if already loaded for same chapter & reciter
    const existingWords = wbwWordsCache.get(ch);
    const existingAudio = wbwAudioCache.get(`${ch}:${recInfo.qdcId}`);
    if (existingWords?.loadedPages.has(neededPage) && existingAudio) {
      wbwChapterData = {
        chapter: ch,
        qdcId: recInfo.qdcId,
        reciterName: recInfo.name,
        fallbackUsed: recInfo.fallbackUsed,
        wordsByAyah: existingWords.wordsByAyah,
        audioUrl: existingAudio.audioUrl,
        timingsByAyah: existingAudio.timingsByAyah,
        loading: false
      };
      primeWbwAudioElement(existingAudio.audioUrl);
      if (viewMode === "wbw") renderWbwCard();
      return true;
    }

    wbwChapterData = {
      chapter: ch,
      qdcId: recInfo.qdcId,
      reciterName: recInfo.name,
      fallbackUsed: recInfo.fallbackUsed,
      wordsByAyah: existingWords?.wordsByAyah || new Map(),
      audioUrl: existingAudio?.audioUrl || "",
      timingsByAyah: existingAudio?.timingsByAyah || new Map(),
      loading: true
    };
    if (viewMode === "wbw") renderWbwCard();

    try {
      let wordsEntry = existingWords;
      if (!wordsEntry) {
        wordsEntry = { wordsByAyah: new Map(), totalPages: 1, loadedPages: new Set() };
        wbwWordsCache.set(ch, wordsEntry);
      }
      const [_, audioData] = await Promise.all([
        fetchWbwWordsPage(ch, neededPage, wordsEntry),
        fetchWbwAudioTimings(ch, recInfo.qdcId)
      ]);
      if (myToken !== wbwLoadToken) return false;

      wbwChapterData = {
        chapter: ch,
        qdcId: recInfo.qdcId,
        reciterName: recInfo.name,
        fallbackUsed: recInfo.fallbackUsed,
        wordsByAyah: wordsEntry.wordsByAyah,
        audioUrl: audioData.audioUrl,
        timingsByAyah: audioData.timingsByAyah,
        loading: false
      };
      primeWbwAudioElement(audioData.audioUrl);
      if (viewMode === "wbw") renderWbwCard();

      // Silently prefetch any remaining pages for long surahs (e.g., Al-Baqarah) in background
      if (wordsEntry.totalPages > 1) {
        const rest = [];
        for (let p = 1; p <= wordsEntry.totalPages; p++) {
          if (!wordsEntry.loadedPages.has(p)) {
            rest.push(fetchWbwWordsPage(ch, p, wordsEntry).catch(() => {}));
          }
        }
        if (rest.length) Promise.all(rest);
      }
      return true;
    } catch (err) {
      if (myToken !== wbwLoadToken) return false;
      console.warn("WBW fetch fallback:", err);
      const fallbackMap = new Map();
      if (ch === 1) {
        for (const [k, v] of Object.entries(FALLBACK_WBW_WORDS)) {
          fallbackMap.set(Number(k), v);
        }
      }
      wbwChapterData = {
        chapter: ch,
        qdcId: recInfo.qdcId,
        reciterName: recInfo.name,
        fallbackUsed: recInfo.fallbackUsed,
        wordsByAyah: fallbackMap,
        audioUrl: "",
        timingsByAyah: new Map(),
        loading: false,
        offlineError: true
      };
      if (viewMode === "wbw") renderWbwCard();
      return false;
    }
  }

  function primeWbwAudioElement(url) {
    if (!url || isPlaying) return;
    const el = getWbwAudioEl();
    if (el.src !== url) {
      el.src = url;
      el.preload = "auto";
      try { el.load(); } catch (_) {}
    }
  }

  function syncViewModeUI() {
    const readBtn = document.getElementById("quran-view-read-btn");
    const wbwBtn = document.getElementById("quran-view-wbw-btn");
    const readBody = document.getElementById("quran-body");
    const wbwBody = document.getElementById("quran-wbw-body");
    const isWbw = viewMode === "wbw";

    readBtn?.classList.toggle("active", !isWbw);
    readBtn?.setAttribute("aria-selected", String(!isWbw));
    wbwBtn?.classList.toggle("active", isWbw);
    wbwBtn?.setAttribute("aria-selected", String(isWbw));
    if (bookmarksOpen) {
      readBody?.classList.add("hidden");
      wbwBody?.classList.add("hidden");
    } else {
      readBody?.classList.toggle("hidden", isWbw);
      wbwBody?.classList.toggle("hidden", !isWbw);
    }
  }

  function setViewMode(nextMode, save = true) {
    const normalized = nextMode === "wbw" ? "wbw" : "read";
    if (viewMode === normalized) {
      syncViewModeUI();
      return;
    }
    stopListening(false);
    viewMode = normalized;
    syncViewModeUI();
    if (save) saveQuranPrefs();
    global.DhikrFarmSound?.haptic("light", appState?.settings?.hapticsEnabled !== false);

    if (viewMode === "wbw") {
      playIndex = Math.max(0, Math.min(playIndex, Math.max(0, currentAyahs.length - 1)));
      wbwActiveWordPos = 1;
      loadWbwForCurrentChapter(currentAyahs[playIndex]?.number || 1);
    } else if (currentAyahs.length) {
      requestAnimationFrame(() => highlightAyah(playIndex, { smooth: false }));
    }
  }

  function syncSurahNavButtons(chapter) {
    const ch = Math.max(1, Math.min(114, Number(chapter) || 1));
    const prevBtn = document.getElementById("quran-prev-surah-btn");
    const nextBtn = document.getElementById("quran-next-surah-btn");
    if (prevBtn) {
      prevBtn.disabled = ch <= 1;
      prevBtn.title = ch > 1 ? `Previous: ${ch - 1}. ${getChapterName(ch - 1)}` : "First Surah";
    }
    if (nextBtn) {
      nextBtn.disabled = ch >= 114;
      nextBtn.title = ch < 114 ? `Next: ${ch + 1}. ${getChapterName(ch + 1)}` : "Last Surah";
    }
  }

  function setStatus(message) {
    const body = document.getElementById("quran-body");
    if (body) {
      body.classList.remove("has-ayahs");
      body.style.removeProperty("--quran-center-pad-bottom");
      body.innerHTML = `<div class="empty-note">${escapeHtml(message)}</div>`;
    }
  }

  async function loadChapter(chapter = 1, reciter = DEFAULT_RECITER_ID, translation = null) {
    stopListening(true, true);
    const myToken = ++loadToken;
    const ch = Math.max(1, Math.min(114, Number(chapter) || 1));
    const rec = normalizeReciterId(reciter);
    const tr = translation || getSelectedTranslation();
    loadedChapter = ch;
    loadedReciter = rec;
    loadedTranslation = tr;
    const surahLbl = document.getElementById("quran-active-surah");
    if (surahLbl) surahLbl.textContent = `${ch}. ${getChapterName(ch)}`;
    syncSurahNavButtons(ch);
    setStatus(`Loading Surah ${ch}. ${getChapterName(ch)}...`);

    try {
      const useWalk = tr === "en.sahih";
      const editions = useWalk
        ? `quran-uthmani,${tr},en.transliteration,${rec},en.walk`
        : `quran-uthmani,${tr},en.transliteration,${rec}`;
      const url = `https://api.alquran.cloud/v1/surah/${ch}/editions/${editions}`;
      const res = await fetch(url);
      if (myToken !== loadToken) return false;
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      if (myToken !== loadToken) return false;
      const [arabic, english, translit, audio, enAudio] = json.data || [];
      if (!arabic?.ayahs || !english?.ayahs) throw new Error("Unexpected response");

      currentAyahs = arabic.ayahs.map((a, idx) => ({
        number: idx + 1,
        arabic: cleanText(a.text),
        translation: cleanText(english.ayahs[idx]?.text || ""),
        transliteration: cleanText(translit?.ayahs?.[idx]?.text || ""),
        audio: audio?.ayahs?.[idx]?.audio || "",
        englishAudio: useWalk ? (enAudio?.ayahs?.[idx]?.audio || "") : ""
      }));
      if (tr === "en.itani" && getVoiceMode() !== "arabic") {
        primeItaniChapter(ch);
      }
      playIndex = Math.max(0, Math.min(playIndex, Math.max(0, currentAyahs.length - 1)));
      renderAyahs(currentAyahs);
      if (viewMode === "wbw") {
        wbwActiveWordPos = 1;
        await loadWbwForCurrentChapter(currentAyahs[playIndex]?.number || 1);
      }
      return true;
    } catch (err) {
      if (myToken !== loadToken) return false;
      console.warn("Quran fetch fallback:", err);
      currentAyahs = FALLBACK_AYAHS;
      renderAyahs(currentAyahs, "Offline preview shown. Connect to the internet for all 114 surahs and recitations.");
      if (viewMode === "wbw") {
        wbwActiveWordPos = 1;
        await loadWbwForCurrentChapter(1);
      }
      return false;
    }
  }

  async function goToSurah(targetChapter, { autoPlay = false } = {}) {
    const ch = Math.max(1, Math.min(114, Number(targetChapter) || 1));
    if (ch === loadedChapter && !autoPlay && currentAyahs.length) return;
    global.DhikrFarmSound?.haptic("light", appState?.settings?.hapticsEnabled !== false);

    // Clear active search filter if the target surah isn't in the filtered dropdown
    const searchInput = document.getElementById("quran-surah-search");
    const chapterSelect = document.getElementById("quran-chapter");
    if (chapterSelect && !Array.from(chapterSelect.options).some((o) => Number(o.value) === ch)) {
      if (searchInput) searchInput.value = "";
      chapterSelect.innerHTML = global.DhikrFarmData.QURAN_CHAPTERS.map(
        (name, idx) => `<option value="${idx + 1}">${idx + 1}. ${name}</option>`
      ).join("");
    }
    if (chapterSelect) chapterSelect.value = String(ch);

    playIndex = 0;
    const expectedPlayToken = playToken + 1; // loadChapter calls stopListening() once synchronously
    const ok = await loadChapter(ch, getSelectedReciter(), getSelectedTranslation());
    if (autoPlay && ok && currentAyahs.length && playToken === expectedPlayToken) {
      startListening(0);
    }
  }

  function getBookmarks() {
    if (!appState) return [];
    if (!Array.isArray(appState.quran.bookmarks)) appState.quran.bookmarks = [];
    return appState.quran.bookmarks;
  }

  function isAyahBookmarked(chapter, ayahNum) {
    return getBookmarks().some((b) => Number(b.chapter) === Number(chapter) && Number(b.ayah) === Number(ayahNum));
  }

  function syncQuranCenterPadding() {
    const container = document.getElementById("quran-body");
    if (!container || !container.classList.contains("has-ayahs")) return;
    const h = container.clientHeight;
    if (h < 60) return;

    const lastEl = document.getElementById(`quran-ayah-${Math.max(0, currentAyahs.length - 1)}`);
    const lastH = lastEl?.offsetHeight || 160;
    const padBottom = lastH >= h - 28 ? 24 : Math.max(24, Math.round((h - lastH) / 2));
    container.style.setProperty("--quran-center-pad-bottom", `${padBottom}px`);
  }

  function centerAyahInScroll(el, smooth = true) {
    const container = document.getElementById("quran-body");
    if (!container || !el || container.clientHeight < 60) return;
    syncQuranCenterPadding();
    const cRect = container.getBoundingClientRect();
    const eRect = el.getBoundingClientRect();
    const elTopInScroll = container.scrollTop + (eRect.top - cRect.top);
    let targetTop;
    if (eRect.height >= container.clientHeight - 24) {
      // Very long ayah (e.g., 2:282): align top comfortably so reading starts from the beginning
      targetTop = Math.max(0, elTopInScroll - 14);
    } else {
      targetTop = Math.max(0, elTopInScroll - (container.clientHeight - eRect.height) / 2);
    }
    container.scrollTo({
      top: targetTop,
      behavior: smooth ? "smooth" : "auto"
    });
  }

  function renderAyahs(ayahs, bannerMsg = "") {
    const body = document.getElementById("quran-body");
    if (!body) return;
    const ch = loadedChapter || getSelectedChapter();
    playIndex = Math.max(0, Math.min(playIndex, Math.max(0, ayahs.length - 1)));
    body.classList.toggle("has-ayahs", ayahs.length > 0);

    const note = bannerMsg ? `<div class="quran-offline-note">${escapeHtml(bannerMsg)}</div>` : "";
    body.innerHTML =
      note +
      ayahs
        .map((a, idx) => {
          const saved = isAyahBookmarked(ch, a.number);
          const isCur = idx === playIndex;
          return `
          <article class="ayah-card ${isCur ? "is-current" : ""} ${isCur && isPlaying ? "is-playing" : ""}" id="quran-ayah-${idx}" data-idx="${idx}" tabindex="0" aria-current="${isCur ? "true" : "false"}">
            <div class="ayah-head">
              <span class="ayah-num">${ch}:${a.number}</span>
              <div class="ayah-head-actions">
                <button class="btn-mini btn-bm-ayah ${saved ? "is-saved" : ""}" type="button" data-bm-idx="${idx}" title="${saved ? "Remove bookmark" : "Bookmark this ayah"}" aria-label="${saved ? "Remove bookmark" : "Bookmark this ayah"}">
                  <span class="material-symbols-rounded mi mi-ayah-bm" aria-hidden="true">${saved ? "bookmark" : "bookmark_add"}</span>
                </button>
              </div>
            </div>
            <div class="ayah-arabic" dir="rtl">${escapeHtml(a.arabic)}</div>
            ${a.transliteration ? `<div class="ayah-translit">${escapeHtml(a.transliteration)}</div>` : ""}
            <div class="ayah-translation">${escapeHtml(a.translation)}</div>
          </article>
        `;
        })
        .join("") +
      `
      <nav class="quran-surah-footer" aria-label="Continue to previous or next surah">
        ${
          ch > 1
            ? `<button class="sv-btn sv-btn-muted quran-surah-nav-btn btn-with-icon" type="button" data-go-surah="${ch - 1}">
                <span class="material-symbols-rounded mi mi-btn" aria-hidden="true">arrow_back</span>
                <span>Previous · ${ch - 1}. ${escapeHtml(getChapterName(ch - 1))}</span>
              </button>`
            : `<span class="quran-surah-nav-spacer"></span>`
        }
        ${
          ch < 114
            ? `<button class="sv-btn sv-btn-green quran-surah-nav-btn btn-with-icon" type="button" data-go-surah="${ch + 1}">
                <span>Continue · ${ch + 1}. ${escapeHtml(getChapterName(ch + 1))}</span>
                <span class="material-symbols-rounded mi mi-btn" aria-hidden="true">arrow_forward</span>
              </button>`
            : `<span class="quran-surah-end-note">Completed Surah 114 · An-Nas</span>`
        }
      </nav>
      `;

    body.querySelectorAll(".ayah-card").forEach((card) => {
      card.addEventListener("click", (ev) => {
        if (ev.target.closest("button, a, input, select")) return;
        const idx = Number(card.getAttribute("data-idx"));
        handleAyahCardClick(idx);
      });
      card.addEventListener("keydown", (ev) => {
        if (ev.target.closest("button, a, input, select")) return;
        if (ev.key === "Enter" || ev.key === " ") {
          ev.preventDefault();
          const idx = Number(card.getAttribute("data-idx"));
          handleAyahCardClick(idx);
        }
      });
    });

    body.querySelectorAll("[data-bm-idx]").forEach((btn) => {
      btn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        const idx = Number(btn.getAttribute("data-bm-idx"));
        toggleAyahBookmark(idx);
      });
    });

    body.querySelectorAll("[data-go-surah]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const nextCh = Number(btn.getAttribute("data-go-surah"));
        goToSurah(nextCh);
      });
    });

    if (viewMode === "read" && !bookmarksOpen && ayahs.length) {
      requestAnimationFrame(() => highlightAyah(playIndex, { smooth: false }));
    }
  }

  function highlightAyah(idx, { smooth = true } = {}) {
    if (!currentAyahs.length) return;
    const clamped = Math.max(0, Math.min(Number(idx) || 0, currentAyahs.length - 1));
    document.querySelectorAll(".ayah-card.is-current, .ayah-card.is-playing").forEach((el) => {
      el.classList.remove("is-current", "is-playing");
      el.setAttribute("aria-current", "false");
    });
    const el = document.getElementById(`quran-ayah-${clamped}`);
    if (el) {
      el.classList.add("is-current");
      if (isPlaying) el.classList.add("is-playing");
      el.setAttribute("aria-current", "true");
      centerAyahInScroll(el, smooth);
    }
  }

  async function stepReadAyah(delta) {
    if (!currentAyahs.length) return;
    const ch = loadedChapter || getSelectedChapter();
    const wasPlaying = isPlaying;
    const prevIdx = playIndex;
    const targetIdx = playIndex + delta;

    if (targetIdx < 0) {
      if (ch > 1) await goToSurah(ch - 1, { autoPlay: wasPlaying });
      return;
    }
    if (targetIdx >= currentAyahs.length) {
      if (ch < 114) await goToSurah(ch + 1, { autoPlay: wasPlaying });
      return;
    }

    global.DhikrFarmSound?.haptic("light", appState?.settings?.hapticsEnabled !== false);
    if (delta > 0) {
      lastReadAdvancePrevIdx = prevIdx;
      lastReadAdvanceAt = performance.now();
    } else {
      lastReadAdvancePrevIdx = -1;
      lastReadAdvanceAt = 0;
    }
    playIndex = targetIdx;
    if (wasPlaying) {
      startListening(playIndex);
    } else {
      highlightAyah(playIndex, { smooth: true });
    }
  }

  function handleAyahCardClick(idx) {
    if (!currentAyahs.length || viewMode !== "read") return;
    const safeIdx = Math.max(0, Math.min(Number(idx) || 0, currentAyahs.length - 1));

    // Clicking the current centered ayah advances to the next ayah (matching Words mode!).
    // Also guard rapid taps while the previous card is still sliding out of center.
    const rapidFollowUp =
      safeIdx === lastReadAdvancePrevIdx &&
      performance.now() - lastReadAdvanceAt < 380;

    if (safeIdx === playIndex || rapidFollowUp) {
      stepReadAyah(1);
      return;
    }

    const wasPlaying = isPlaying;
    lastReadAdvancePrevIdx = -1;
    lastReadAdvanceAt = 0;
    global.DhikrFarmSound?.haptic("light", appState?.settings?.hapticsEnabled !== false);
    playIndex = safeIdx;
    if (wasPlaying) {
      startListening(playIndex);
    } else {
      highlightAyah(playIndex, { smooth: true });
    }
  }

  function setNextEnabled(enabled) {
    const btn = document.getElementById("quran-next-btn");
    if (btn) btn.disabled = !enabled;
  }

  function stopListening(clear = true, resetSession = false) {
    const wasPlaying = isPlaying;
    isPlaying = false;
    wbwAdvancing = false;
    if (resetSession) {
      hasPausedSession = false;
    } else if (wasPlaying && clear) {
      hasPausedSession = true;
    }
    playToken += 1;
    if (wbwRafId) {
      cancelAnimationFrame(wbwRafId);
      wbwRafId = null;
    }
    if (audioEl) {
      audioEl.onended = null;
      audioEl.onerror = null;
      audioEl.pause();
      audioEl.src = "";
      audioEl = null;
    }
    if (wbwAudioEl) {
      wbwAudioEl.onended = null;
      wbwAudioEl.onerror = null;
      wbwAudioEl.muted = false;
      try { wbwAudioEl.pause(); } catch (_) {}
    }
    if (wbwWordAudioEl) {
      wbwWordAudioToken += 1;
      try {
        wbwWordAudioEl.onended = null;
        wbwWordAudioEl.onerror = null;
        wbwWordAudioEl.pause();
        wbwWordAudioEl.removeAttribute("src");
        wbwWordAudioEl.load();
      } catch (_) {}
      wbwWordAudioEl = null;
    }
    wbwSeekReady = true;
    audioPreloadCache.clear();
    stopItaniAudio();
    if ("speechSynthesis" in window) {
      activeUtterance = null;
      window.speechSynthesis.cancel();
    }
    setNextEnabled(false);
    syncWbwPlaybackButtons();
    if (clear) {
      document.querySelectorAll(".ayah-card.is-playing").forEach((el) => el.classList.remove("is-playing"));
    }
  }

  function startListening(fromIdx = null) {
    if (!currentAyahs.length) return;
    if (viewMode === "wbw") {
      startWbwListening(fromIdx);
      return;
    }
    stopListening(false);
    const token = ++playToken;
    isPlaying = true;
    hasPausedSession = false;
    playIndex = fromIdx !== null ? fromIdx : Math.min(playIndex, currentAyahs.length - 1);
    syncWbwPlaybackButtons();
    playCurrentAyah(token);
  }

  function playNextManual() {
    if (playIndex >= currentAyahs.length) return;
    if (viewMode === "wbw") {
      startWbwListening(playIndex);
      return;
    }
    const token = ++playToken;
    isPlaying = true;
    hasPausedSession = false;
    setNextEnabled(false);
    syncWbwPlaybackButtons();
    playCurrentAyah(token);
  }

  /* ==================== WORD-BY-WORD SPOTLIGHT VIEW & 100% MILLISECOND SYNC ==================== */
  function getCurrentWbwWords() {
    const ayah = currentAyahs[playIndex];
    if (!ayah || !wbwChapterData) return [];
    const list = wbwChapterData.wordsByAyah?.get(ayah.number) || [];
    if (list.length) return list;
    // Clean split fallback if offline on an uncached surah
    const arParts = ayah.arabic.split(/\s+/).filter(Boolean);
    const trParts = (ayah.transliteration || "").split(/\s+/).filter(Boolean);
    return arParts.map((ar, idx) => ({
      position: idx + 1,
      arabic: ar,
      translit: trParts[idx] || "",
      meaning: "",
      audioUrl: ""
    }));
  }

  function syncWbwPlaybackButtons() {
    const listenBtn = document.getElementById("quran-listen-btn");
    if (listenBtn) {
      listenBtn.classList.toggle("sv-btn-green", !isPlaying);
      listenBtn.classList.toggle("sv-btn-amber", isPlaying);
      listenBtn.classList.remove("sv-btn-danger");
      if (isPlaying) {
        listenBtn.innerHTML = `<span class="material-symbols-rounded mi mi-btn" aria-hidden="true">pause</span><span>Pause</span>`;
        listenBtn.setAttribute("aria-label", "Pause recitation");
      } else if (hasPausedSession) {
        listenBtn.innerHTML = `<span class="material-symbols-rounded mi mi-btn" aria-hidden="true">play_arrow</span><span>Resume</span>`;
        listenBtn.setAttribute("aria-label", "Resume recitation");
      } else {
        listenBtn.innerHTML = `<span class="material-symbols-rounded mi mi-btn" aria-hidden="true">play_arrow</span><span>Listen</span>`;
        listenBtn.setAttribute("aria-label", "Listen to recitation");
      }
    }
    const card = document.getElementById("wbw-spotlight-card");
    if (card) card.classList.toggle("is-playing", isPlaying);
  }

  function setWbwActiveWord(pos, scrollChip = false) {
    const words = getCurrentWbwWords();
    if (!words.length) return;
    const word = words.find((w) => w.position === pos) || words[0];
    if (!word) return;
    wbwActiveWordPos = word.position;

    const arEl = document.getElementById("wbw-spot-arabic");
    const trEl = document.getElementById("wbw-spot-translit");
    const mnEl = document.getElementById("wbw-spot-meaning");
    const spotBox = document.getElementById("wbw-spot-hero");

    if (arEl) arEl.textContent = word.arabic;
    if (trEl) trEl.textContent = word.translit || "—";
    if (mnEl) mnEl.textContent = word.meaning || "Direct word meaning";
    if (spotBox) {
      spotBox.classList.remove("word-pulse");
      void spotBox.offsetWidth;
      spotBox.classList.add("word-pulse");
    }

    const strip = document.getElementById("wbw-word-strip");
    if (strip) {
      let activeChip = null;
      strip.querySelectorAll(".wbw-chip").forEach((chip) => {
        const isCurrent = Number(chip.getAttribute("data-wbw-pos")) === word.position;
        chip.classList.toggle("is-active", isCurrent);
        chip.setAttribute("aria-current", isCurrent ? "true" : "false");
        if (isCurrent) activeChip = chip;
      });
      // Scroll ONLY inside the word strip itself — and ONLY when the chips actually overflow the strip!
      // Never call chip.scrollIntoView(), which scrolls the outer modal and shifts the card under your finger.
      if (activeChip && scrollChip && strip.scrollHeight > strip.clientHeight + 2) {
        const chipTop = activeChip.offsetTop;
        const chipBot = chipTop + activeChip.offsetHeight;
        const targetTop = Math.max(0, chipTop - (strip.clientHeight - activeChip.offsetHeight) / 2);
        if (chipTop < strip.scrollTop + 4 || chipBot > strip.scrollTop + strip.clientHeight - 4) {
          strip.scrollTo({ top: targetTop, behavior: "smooth" });
        }
      }
    }
  }

  function getWordClipUrl(word) {
    if (!word) return "";
    if (word.audioUrl) {
      return word.audioUrl.startsWith("http")
        ? word.audioUrl
        : `https://audio.qurancdn.com/${word.audioUrl.replace(/^\/+/, "")}`;
    }
    const ch = loadedChapter || getSelectedChapter();
    const ayahNum = currentAyahs[playIndex]?.number || playIndex + 1;
    const pos = Number(word.position) || 1;
    return `https://audio.qurancdn.com/wbw/${String(ch).padStart(3, "0")}_${String(ayahNum).padStart(3, "0")}_${String(pos).padStart(3, "0")}.mp3`;
  }

  function stopWordClip() {
    wbwWordAudioToken += 1;
    if (wbwWordAudioEl) {
      try {
        wbwWordAudioEl.onended = null;
        wbwWordAudioEl.onerror = null;
        wbwWordAudioEl.pause();
        wbwWordAudioEl.removeAttribute("src");
        wbwWordAudioEl.load();
      } catch (_) {}
      wbwWordAudioEl = null;
    }
    document.getElementById("wbw-hear-word-btn")?.classList.remove("is-speaking");
  }

  function playSingleWbwWord(word, forceClip = false) {
    if (!word) return;
    global.DhikrFarmSound?.haptic("light", appState?.settings?.hapticsEnabled !== false);
    const ayah = currentAyahs[playIndex];
    const timing = wbwChapterData?.timingsByAyah?.get(ayah?.number);

    // When seeking inside active synced full-surah playback (e.g. tapping a chip while playing)
    if (!forceClip && isPlaying && wbwAudioEl && !wbwAudioEl.paused && timing) {
      const seg = timing.segments.find((s) => s[0] === word.position);
      if (seg) {
        setWbwActiveWord(word.position, true);
        seekWbwAudioAndSync(seg[1] / 1000, playToken);
        return;
      }
    }

    // Dedicated Listen button: pause full recitation cleanly if active so two voices never collide
    if (forceClip && isPlaying) {
      stopListening(false);
    }

    stopWordClip();
    setWbwActiveWord(word.position, false);

    const clipUrl = getWordClipUrl(word);
    if (!clipUrl) return;

    const myWordToken = ++wbwWordAudioToken;
    const hearBtn = document.getElementById("wbw-hear-word-btn");
    hearBtn?.classList.add("is-speaking");

    const wEl = new Audio(clipUrl);
    wEl.preload = "auto";
    wEl.playbackRate = wbwSpeed;
    wbwWordAudioEl = wEl;

    const cleanup = () => {
      if (myWordToken === wbwWordAudioToken) {
        document.getElementById("wbw-hear-word-btn")?.classList.remove("is-speaking");
      }
    };
    wEl.onended = cleanup;
    wEl.onerror = cleanup;
    wEl.play().catch(cleanup);
  }

  function focusWbwWord(word) {
    if (!word) return;
    global.DhikrFarmSound?.haptic("light", appState?.settings?.hapticsEnabled !== false);
    // When full recitation is playing, tapping a chip seeks right to that exact word!
    if (isPlaying && wbwAudioEl && !wbwAudioEl.paused) {
      playSingleWbwWord(word, false);
      return;
    }
    // When reading silently on your own, simply spotlight that word without auto-playing audio
    stopWordClip();
    setWbwActiveWord(word.position, false);
  }

  function advanceWbwWord() {
    const words = getCurrentWbwWords();
    if (!words.length) return;
    const idx = Math.max(0, words.findIndex((w) => w.position === wbwActiveWordPos));
    global.DhikrFarmSound?.haptic("light", appState?.settings?.hapticsEnabled !== false);

    if (idx + 1 < words.length) {
      const nextWord = words[idx + 1];
      if (isPlaying && wbwAudioEl && !wbwAudioEl.paused) {
        playSingleWbwWord(nextWord, false);
      } else {
        stopWordClip();
        setWbwActiveWord(nextWord.position, true);
      }
      return;
    }

    // At the last word of the ayah: advance cleanly to Next Ayah
    stopWordClip();
    stepWbwAyah(1);
  }

  function renderWbwCard() {
    const container = document.getElementById("quran-wbw-body");
    if (!container) return;
    if (!currentAyahs.length) {
      container.innerHTML = `<div class="empty-note">Loading Surah...</div>`;
      return;
    }

    playIndex = Math.max(0, Math.min(playIndex, currentAyahs.length - 1));
    const ch = loadedChapter || getSelectedChapter();
    const ayah = currentAyahs[playIndex];
    const total = currentAyahs.length;
    const pct = Math.round(((playIndex + 1) / Math.max(1, total)) * 100);
    const saved = isAyahBookmarked(ch, ayah.number);
    const isLoading = Boolean(wbwChapterData?.loading);
    const words = getCurrentWbwWords();
    const activeWord = words.find((w) => w.position === wbwActiveWordPos) || words[0] || {
      position: 1,
      arabic: ayah.arabic,
      translit: ayah.transliteration,
      meaning: ""
    };
    wbwActiveWordPos = activeWord.position;

    const isLastAyah = playIndex >= total - 1;
    const nextLabel = isLastAyah && ch < 114 ? "Next Surah" : "Next Ayah";
    const nextDisabled = isLastAyah && ch >= 114;

    container.innerHTML = `
      <div class="wbw-card ${isPlaying ? "is-playing" : ""}" id="wbw-spotlight-card">
        <div class="wbw-progress-track" aria-hidden="true">
          <div class="wbw-progress-fill" style="width:${pct}%"></div>
        </div>

        <div class="wbw-card-head">
          <span class="wbw-head-spacer" aria-hidden="true"></span>
          <div class="wbw-ayah-counter">
            <strong>Ayah ${ayah.number} / ${total}</strong>
            ${wbwChapterData?.offlineError ? `<span class="wbw-sync-note">Offline preview</span>` : ""}
          </div>
          <button class="sv-btn sv-btn-muted wbw-icon-ctrl btn-bm-ayah ${saved ? "is-saved" : ""}" id="wbw-bm-btn" type="button" data-bm-idx="${playIndex}" title="${saved ? "Remove bookmark" : "Bookmark this ayah"}" aria-label="${saved ? "Remove bookmark" : "Bookmark this ayah"}">
            <span class="material-symbols-rounded mi mi-ayah-bm" aria-hidden="true">${saved ? "bookmark" : "bookmark_add"}</span>
          </button>
        </div>

        ${
          isLoading && !words.length
            ? `<div class="empty-note">Loading words...</div>`
            : `
          <div class="wbw-spotlight-hero" id="wbw-spot-hero" role="button" tabindex="0" aria-label="Next word">
            <div class="wbw-spot-top">
              <button class="sv-btn sv-btn-amber btn-with-icon wbw-hear-btn" id="wbw-hear-word-btn" type="button" title="Listen to this word" aria-label="Listen to this word">
                <span class="material-symbols-rounded mi mi-btn" aria-hidden="true">volume_up</span>
                <span>Listen</span>
              </button>
            </div>
            <div class="wbw-spot-arabic" id="wbw-spot-arabic" dir="rtl" lang="ar">${escapeHtml(activeWord.arabic)}</div>
            <div class="wbw-spot-translit" id="wbw-spot-translit">${escapeHtml(activeWord.translit || "—")}</div>
            <div class="wbw-spot-meaning" id="wbw-spot-meaning">${escapeHtml(activeWord.meaning || "Direct word meaning")}</div>
          </div>

          <div class="wbw-strip-wrap">
            <div class="wbw-word-strip" id="wbw-word-strip" dir="ltr" role="list">
              ${words
                .map((w) => {
                  const active = w.position === activeWord.position;
                  return `
                    <button class="wbw-chip ${active ? "is-active" : ""}" type="button" role="listitem" data-wbw-pos="${w.position}" aria-current="${active ? "true" : "false"}">
                      <span class="wbw-chip-translit">${escapeHtml(w.translit || w.arabic)}</span>
                      <span class="wbw-chip-arabic" dir="rtl" lang="ar">${escapeHtml(w.arabic)}</span>
                    </button>
                  `;
                })
                .join("")}
            </div>
          </div>

          <div class="wbw-verse-context" id="wbw-verse-context">
            <div class="wbw-verse-en-label">Full Ayah Meaning</div>
            <div class="wbw-verse-en">${escapeHtml(ayah.translation)}</div>
          </div>
        `
        }
      </div>

      <nav class="wbw-nav-bar" aria-label="Ayah navigation">
        <button class="sv-btn sv-btn-muted btn-with-icon wbw-nav-btn" id="wbw-prev-btn" type="button" ${playIndex <= 0 && ch <= 1 ? "disabled" : ""}>
          <span class="material-symbols-rounded mi mi-btn" aria-hidden="true">arrow_back</span>
          <span>${playIndex <= 0 && ch > 1 ? "Prev Surah" : "Prev Ayah"}</span>
        </button>
        <button class="sv-btn sv-btn-green btn-with-icon wbw-nav-btn" id="wbw-next-btn" type="button" ${nextDisabled ? "disabled" : ""}>
          <span>${nextLabel}</span>
          <span class="material-symbols-rounded mi mi-btn" aria-hidden="true">arrow_forward</span>
        </button>
      </nav>
    `;

    document.getElementById("wbw-bm-btn")?.addEventListener("click", () => {
      toggleAyahBookmark(playIndex);
    });

    document.getElementById("wbw-hear-word-btn")?.addEventListener("click", (ev) => {
      ev.stopPropagation();
      const curList = getCurrentWbwWords();
      const curW = curList.find((w) => w.position === wbwActiveWordPos) || curList[0];
      playSingleWbwWord(curW, true);
    });

    const spotHeroEl = document.getElementById("wbw-spot-hero");
    spotHeroEl?.addEventListener("click", () => advanceWbwWord());
    spotHeroEl?.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter" || ev.key === " ") {
        ev.preventDefault();
        advanceWbwWord();
      }
    });

    container.querySelectorAll(".wbw-chip").forEach((chip) => {
      chip.addEventListener("click", () => {
        const pos = Number(chip.getAttribute("data-wbw-pos"));
        const curList = getCurrentWbwWords();
        const picked = curList.find((w) => w.position === pos);
        focusWbwWord(picked);
      });
    });

    document.getElementById("wbw-prev-btn")?.addEventListener("click", () => stepWbwAyah(-1));
    document.getElementById("wbw-next-btn")?.addEventListener("click", () => stepWbwAyah(1));

    // Keep the Words stage neatly anchored at top when changing ayahs without jumping mid-click
    container.scrollTop = 0;
  }

  async function stepWbwAyah(delta) {
    const ch = loadedChapter || getSelectedChapter();
    const wasPlaying = isPlaying;
    const targetIdx = playIndex + delta;

    if (targetIdx < 0) {
      if (ch > 1) await goToSurah(ch - 1, { autoPlay: wasPlaying });
      return;
    }
    if (targetIdx >= currentAyahs.length) {
      if (ch < 114) await goToSurah(ch + 1, { autoPlay: wasPlaying });
      return;
    }

    stopListening(false);
    playIndex = targetIdx;
    wbwActiveWordPos = 1;
    global.DhikrFarmSound?.haptic("light", appState?.settings?.hapticsEnabled !== false);

    const ayahNum = currentAyahs[playIndex]?.number || playIndex + 1;
    await ensureWbwPageForAyah(ch, ayahNum).catch(() => {});
    renderWbwCard();

    if (wasPlaying) {
      startWbwListening(playIndex);
    }
  }

  async function startWbwListening(fromIdx = null) {
    if (!currentAyahs.length) return;
    stopListening(false);
    const token = ++playToken;
    isPlaying = true;
    hasPausedSession = false;
    wbwAdvancing = false;
    playIndex = fromIdx !== null ? Math.max(0, Math.min(fromIdx, currentAyahs.length - 1)) : Math.min(playIndex, currentAyahs.length - 1);
    wbwActiveWordPos = 1;

    const ch = loadedChapter || getSelectedChapter();
    const recInfo = getWbwReciterInfo();
    const ayah = currentAyahs[playIndex];
    const mode = getVoiceMode();

    // English-only mode in Word-by-Word view
    if (mode === "english") {
      renderWbwCard();
      await runWbwEnglishOnlyLoop(token);
      return;
    }

    // Ensure QDC word timings & audio match BOTH current chapter AND selected reciter!
    const needsLoad =
      !wbwChapterData ||
      wbwChapterData.chapter !== ch ||
      wbwChapterData.qdcId !== recInfo.qdcId ||
      !wbwChapterData.audioUrl ||
      !wbwChapterData.timingsByAyah?.size;

    if (needsLoad) {
      renderWbwCard();
      await loadWbwForCurrentChapter(ayah.number);
      if (!isPlaying || token !== playToken) return;
    }
    await ensureWbwPageForAyah(ch, ayah.number).catch(() => {});
    if (!isPlaying || token !== playToken) return;

    const timing = wbwChapterData?.timingsByAyah?.get(ayah.number);
    if (!wbwChapterData?.audioUrl || !timing) {
      // Fallback cleanly to standard per-ayah playback if QDC audio is unreachable offline
      playCurrentAyah(token);
      return;
    }

    renderWbwCard();
    syncWbwPlaybackButtons();
    if (mode === "bilingual") {
      if (loadedTranslation === "en.itani") primeItaniChapter(ch);
      else if (loadedTranslation === "en.sahih" && ayah?.englishAudio) preloadAudioUrl(ayah.englishAudio);
    }
    startWbwChapterAudioAt(timing.startMs / 1000, token);
  }

  async function runWbwEnglishOnlyLoop(token) {
    const ch = loadedChapter || getSelectedChapter();
    if (loadedTranslation === "en.itani") primeItaniChapter(ch);
    while (isPlaying && token === playToken) {
      const ayah = currentAyahs[playIndex];
      if (!ayah) break;
      renderWbwCard();
      const nextAyah = currentAyahs[playIndex + 1];
      if (loadedTranslation === "en.sahih" && nextAyah?.englishAudio) preloadAudioUrl(nextAyah.englishAudio);
      const ctxBox = document.getElementById("wbw-verse-context");
      ctxBox?.classList.add("is-speaking-en");
      await playEnglishVoice(ayah, token);
      ctxBox?.classList.remove("is-speaking-en");
      if (!isPlaying || token !== playToken) return;

      if (getPlaybackFlow() === "perayah") {
        isPlaying = false;
        syncWbwPlaybackButtons();
        setNextEnabled(playIndex + 1 < currentAyahs.length);
        return;
      }
      if (playIndex + 1 < currentAyahs.length) {
        playIndex += 1;
        wbwActiveWordPos = 1;
        await ensureWbwPageForAyah(loadedChapter || getSelectedChapter(), currentAyahs[playIndex].number).catch(() => {});
        await wait(160);
      } else if (getPlaybackFlow() === "auto-next" && (loadedChapter || 1) < 114) {
        await wait(450);
        if (!isPlaying || token !== playToken) return;
        await goToSurah((loadedChapter || 1) + 1, { autoPlay: true });
        return;
      } else {
        stopListening(false, true);
        return;
      }
    }
  }

  function seekWbwAudioAndSync(startSec, token) {
    const el = getWbwAudioEl();
    const targetSec = Math.max(0, Number(startSec) || 0);
    wbwSeekReady = false;
    el.playbackRate = wbwSpeed;

    const finishSeek = () => {
      if (!isPlaying || token !== playToken) return;
      el.muted = false;
      wbwSeekReady = true;
      runWbwSyncLoop(token);
    };

    // Already within 80ms of target -> play immediately with zero mute flicker
    if (el.readyState >= 1 && !el.seeking && Math.abs(el.currentTime - targetSec) < 0.08) {
      el.muted = false;
      el.play().then(finishSeek).catch(() => {
        if (token === playToken) stopListening(false);
      });
      return;
    }

    let settled = false;
    let safetyTimer = null;
    const onSeeked = () => {
      if (settled) return;
      settled = true;
      el.removeEventListener("seeked", onSeeked);
      clearTimeout(safetyTimer);
      if (!isPlaying || token !== playToken) return;
      el.muted = false;
      wbwSeekReady = true;
      el.play().then(() => {
        if (isPlaying && token === playToken) runWbwSyncLoop(token);
      }).catch(() => {
        if (token === playToken) stopListening(false);
      });
    };

    const doSeek = () => {
      if (!isPlaying || token !== playToken) return;
      el.addEventListener("seeked", onSeeked);
      // Safety net if browser reports already at target and doesn't emit seeked
      safetyTimer = setTimeout(() => {
        if (!settled && !el.seeking) onSeeked();
      }, 450);
      try {
        el.currentTime = targetSec;
      } catch (_) {
        onSeeked();
      }
    };

    // Mute strictly during seek so user NEVER hears a blip of Ayah 1 or previous ayah!
    el.muted = true;
    if (el.readyState >= 1) {
      try { el.pause(); } catch (_) {}
      doSeek();
    } else {
      const onMeta = () => {
        el.removeEventListener("loadedmetadata", onMeta);
        if (!isPlaying || token !== playToken) return;
        doSeek();
      };
      el.addEventListener("loadedmetadata", onMeta);
      // Unlock audio inside user gesture on iOS Safari, then pause & seek cleanly on metadata
      el.play().then(() => {
        if (!settled && el.readyState >= 1) {
          el.removeEventListener("loadedmetadata", onMeta);
          try { el.pause(); } catch (_) {}
          doSeek();
        }
      }).catch(() => {
        el.removeEventListener("loadedmetadata", onMeta);
        el.muted = false;
        wbwSeekReady = true;
        if (token === playToken) stopListening(false);
      });
    }
  }

  function startWbwChapterAudioAt(startSec, token) {
    const el = getWbwAudioEl();
    const url = wbwChapterData?.audioUrl;
    if (!url) return;

    el.onended = () => {
      if (!isPlaying || token !== playToken || wbwAdvancing || !wbwSeekReady) return;
      handleWbwAyahBoundary(token, true);
    };
    el.onerror = () => {
      if (token === playToken) stopListening(false);
    };

    if (el.src !== url) {
      el.src = url;
      try { el.load(); } catch (_) {}
    }
    seekWbwAudioAndSync(startSec, token);
  }

  function runWbwSyncLoop(token) {
    if (wbwRafId) cancelAnimationFrame(wbwRafId);
    const tick = () => {
      if (!isPlaying || token !== playToken || viewMode !== "wbw") {
        wbwRafId = null;
        return;
      }
      if (wbwAdvancing || !wbwSeekReady) {
        wbwRafId = requestAnimationFrame(tick);
        return;
      }
      const el = wbwAudioEl;
      const ayah = currentAyahs[playIndex];
      const timing = wbwChapterData?.timingsByAyah?.get(ayah?.number);
      if (!el || !ayah || !timing) {
        wbwRafId = null;
        return;
      }
      if (el.seeking) {
        wbwRafId = requestAnimationFrame(tick);
        return;
      }

      const nowMs = el.currentTime * 1000;

      // Guard against stale audio clock still outside the current ayah range
      if (nowMs < timing.startMs - 500) {
        wbwRafId = requestAnimationFrame(tick);
        return;
      }

      // Monotonic 60fps word lookup (handles small pauses & missing-word segments cleanly with zero wrong-word jumps!)
      const segs = timing.segments;
      if (segs && segs.length) {
        let matchedPos = null;
        if (nowMs < segs[0][1]) {
          matchedPos = segs[0][0];
        } else {
          for (let i = 0; i < segs.length; i++) {
            const [pos, sMs, eMs] = segs[i];
            if (nowMs >= sMs - 20 && nowMs <= eMs + 15) {
              matchedPos = pos;
              break;
            }
            if (nowMs >= sMs - 20) {
              matchedPos = pos;
            }
          }
        }
        if (matchedPos !== null && matchedPos !== wbwActiveWordPos) {
          setWbwActiveWord(matchedPos, true);
        }
      }

      // Check ayah end boundary
      if (!el.paused && timing.to > 0 && nowMs >= timing.to - 25) {
        handleWbwAyahBoundary(token, false);
        return;
      }

      wbwRafId = requestAnimationFrame(tick);
    };
    wbwRafId = requestAnimationFrame(tick);
  }

  async function handleWbwAyahBoundary(token, endedNaturally) {
    if (!isPlaying || token !== playToken || wbwAdvancing) return;
    wbwAdvancing = true;

    const el = wbwAudioEl;
    const ayah = currentAyahs[playIndex];
    const ch = loadedChapter || getSelectedChapter();
    const timing = wbwChapterData?.timingsByAyah?.get(ayah?.number);
    const mode = getVoiceMode();
    const flow = getPlaybackFlow();

    // Bilingual mode: pause Arabic chapter audio, speak English translation, then continue
    if (mode === "bilingual" && ayah) {
      try { el?.pause(); } catch (_) {}
      const ctxBox = document.getElementById("wbw-verse-context");
      ctxBox?.classList.add("is-speaking-en");
      await playEnglishVoice(ayah, token);
      ctxBox?.classList.remove("is-speaking-en");
      if (!isPlaying || token !== playToken) return;
    }

    // 1. Pause Per Ayah mode
    if (flow === "perayah") {
      try { el?.pause(); } catch (_) {}
      if (playIndex + 1 < currentAyahs.length) {
        playIndex += 1;
        wbwActiveWordPos = 1;
        await ensureWbwPageForAyah(ch, currentAyahs[playIndex].number).catch(() => {});
        renderWbwCard();
        setNextEnabled(true);
      }
      isPlaying = false;
      wbwAdvancing = false;
      syncWbwPlaybackButtons();
      return;
    }

    // 3. Advance to next ayah in this Surah seamlessly (zero audio pause when Arabic-only!)
    if (!endedNaturally && playIndex + 1 < currentAyahs.length) {
      playIndex += 1;
      wbwActiveWordPos = 1;
      const nextAyah = currentAyahs[playIndex];
      await ensureWbwPageForAyah(ch, nextAyah.number).catch(() => {});
      if (!isPlaying || token !== playToken) return;
      renderWbwCard();
      syncWbwPlaybackButtons();
      wbwAdvancing = false;

      if (mode === "bilingual") {
        if (loadedTranslation === "en.sahih" && nextAyah?.englishAudio) preloadAudioUrl(nextAyah.englishAudio);
        const nextTiming = wbwChapterData?.timingsByAyah?.get(nextAyah.number);
        seekWbwAudioAndSync((nextTiming?.startMs || 0) / 1000, token);
      } else {
        runWbwSyncLoop(token);
      }
      return;
    }

    // 4. End of Surah -> Auto-advance to next Surah if Auto Play + Next Surah is chosen
    if (flow === "auto-next" && ch < 114) {
      try { el?.pause(); } catch (_) {}
      await wait(450);
      if (!isPlaying || token !== playToken) return;
      wbwAdvancing = false;
      await goToSurah(ch + 1, { autoPlay: true });
      return;
    }

    wbwAdvancing = false;
    stopListening(false, true);
  }

  async function playCurrentAyah(token) {
    if (!isPlaying || token !== playToken) return;
    if (playIndex >= currentAyahs.length) {
      if (getPlaybackFlow() === "auto-next" && (loadedChapter || 1) < 114) {
        await wait(550);
        if (!isPlaying || token !== playToken) return;
        await goToSurah((loadedChapter || 1) + 1, { autoPlay: true });
        return;
      }
      playIndex = Math.max(0, currentAyahs.length - 1);
      stopListening(true, true);
      if (viewMode === "read") highlightAyah(playIndex, { smooth: true });
      return;
    }
    const ayah = currentAyahs[playIndex];
    const mode = getVoiceMode();
    highlightAyah(playIndex);

    // Preload next Arabic MP3 & matching English audio while current ayah plays so transitions have zero buffering pause
    if (mode === "bilingual") {
      if (loadedTranslation === "en.itani") primeItaniChapter(loadedChapter || getSelectedChapter());
      else if (loadedTranslation === "en.sahih" && ayah.englishAudio) preloadAudioUrl(ayah.englishAudio);
    } else if (mode === "english" && loadedTranslation === "en.itani") {
      primeItaniChapter(loadedChapter || getSelectedChapter());
    }
    const nextAyah = currentAyahs[playIndex + 1];
    if (nextAyah) {
      if (mode !== "english" && nextAyah.audio) preloadAudioUrl(nextAyah.audio);
      if (mode === "english" && loadedTranslation === "en.sahih" && nextAyah.englishAudio) {
        preloadAudioUrl(nextAyah.englishAudio);
      }
    }

    if (mode !== "english") {
      await playAudioUrl(ayah.audio);
      if (!isPlaying || token !== playToken) return;
    }

    if (mode === "bilingual" || mode === "english") {
      await playEnglishVoice(ayah, token);
      if (!isPlaying || token !== playToken) return;
    }

    playIndex += 1;
    if (getPlaybackFlow() === "perayah") {
      isPlaying = false;
      setNextEnabled(playIndex < currentAyahs.length);
      syncWbwPlaybackButtons();
      if (playIndex < currentAyahs.length && viewMode === "read") {
        highlightAyah(playIndex, { smooth: true });
      }
      return;
    }
    await wait(180);
    if (!isPlaying || token !== playToken) return;
    playCurrentAyah(token);
  }

  function preloadAudioUrl(url) {
    if (!url || audioPreloadCache.has(url)) return;
    if (audioPreloadCache.size >= 4) {
      const oldest = audioPreloadCache.keys().next().value;
      audioPreloadCache.delete(oldest);
    }
    const a = new Audio();
    a.preload = "auto";
    a.src = url;
    try { a.load(); } catch (_) {}
    audioPreloadCache.set(url, a);
  }

  function playAudioUrl(url) {
    return new Promise((resolve) => {
      if (!url) return resolve(false);
      if (audioEl) {
        audioEl.onended = null;
        audioEl.onerror = null;
        audioEl.pause();
        audioEl.src = "";
      }
      const cached = audioPreloadCache.get(url);
      if (cached) audioPreloadCache.delete(url);
      const audio = cached || new Audio(url);
      try { audio.currentTime = 0; } catch (_) {}
      audio.playbackRate = wbwSpeed;
      audioEl = audio;
      audio.onended = () => resolve(true);
      audio.onerror = () => resolve(false);
      audio.play().catch(() => resolve(false));
    });
  }

  async function playEnglishVoice(ayah, token = null) {
    // 1. Clear Qur'an (Talal Itani): pre-generated Lewis (en-gb · 0.9x) Surah .m4a stream
    if (loadedTranslation === "en.itani") {
      const ch = loadedChapter || getSelectedChapter();
      const ok = await playItaniAyahSegment(ch, ayah.number, token);
      if (ok || (token !== null && (!isPlaying || token !== playToken))) return;
    }
    // 2. Saheeh International (Standard): Ibrahim Walk studio MP3
    if (loadedTranslation === "en.sahih" && ayah.englishAudio) {
      const ok = await playAudioUrl(ayah.englishAudio);
      if (ok || (token !== null && (!isPlaying || token !== playToken))) return;
    }
    // 3. All other translations (and offline fallback): Device Voice
    if (ayah.translation) {
      await speakEnglish(ayah.translation);
    }
  }

  function resolveChosenEnglishVoice() {
    if (!("speechSynthesis" in window)) return null;
    const chosenId = getSelectedDeviceVoiceId() || appState?.quran?.deviceVoice || "";
    if (!chosenId) return null; // Keep unset so browser/OS respects phone's System Default voice!
    const voices = window.speechSynthesis.getVoices() || [];
    return (
      voices.find((v) => makeVoiceKey(v) === chosenId) ||
      voices.find((v) => v.voiceURI === chosenId) ||
      voices.find((v) => v.name === chosenId) ||
      null
    );
  }

  function speakEnglish(text) {
    return new Promise((resolve) => {
      if (!("speechSynthesis" in window) || !text) return resolve();
      const synth = window.speechSynthesis;
      const runSpeak = () => {
        const utt = new SpeechSynthesisUtterance(text);
        const voice = resolveChosenEnglishVoice();
        if (voice) {
          utt.voice = voice;
          utt.lang = voice.lang || "en-US";
        } else {
          utt.lang = /^en/i.test(navigator.language || "") ? navigator.language : "en-US";
        }
        utt.rate = wbwSpeed === 0.75 ? 0.78 : 0.94;
        activeUtterance = utt;
        let done = false;
        const finish = () => {
          if (done) return;
          done = true;
          if (activeUtterance === utt) activeUtterance = null;
          resolve();
        };
        utt.onend = finish;
        utt.onerror = finish;
        try { synth.resume(); } catch (_) {}
        synth.speak(utt);
      };

      // On iOS Safari, calling cancel() immediately before speak() can drop the utterance unless given a brief tick
      if (synth.speaking || synth.pending) {
        synth.cancel();
        setTimeout(runSpeak, 50);
      } else {
        runSpeak();
      }
    });
  }

  function wait(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  function syncAyahBookmarkButtons() {
    const ch = loadedChapter || getSelectedChapter();
    document.querySelectorAll("[data-bm-idx]").forEach((btn) => {
      const idx = Number(btn.getAttribute("data-bm-idx"));
      const ayahNum = currentAyahs[idx]?.number || idx + 1;
      const saved = isAyahBookmarked(ch, ayahNum);
      btn.classList.toggle("is-saved", saved);
      btn.title = saved ? "Remove bookmark" : "Bookmark this ayah";
      const ic = btn.querySelector(".mi-ayah-bm");
      if (ic) ic.textContent = saved ? "bookmark" : "bookmark_add";
    });
  }

  function addBookmarkAt(chapter, ayahNumber, showFeedback = true) {
    if (!appState) return;
    const list = getBookmarks();
    const existingIdx = list.findIndex((b) => Number(b.chapter) === Number(chapter) && Number(b.ayah) === Number(ayahNumber));
    const entry = {
      id: `bm-${chapter}-${ayahNumber}-${Date.now()}`,
      chapter: Number(chapter),
      ayah: Number(ayahNumber),
      reciter: getSelectedReciter(),
      translation: getSelectedTranslation(),
      mode: getVoiceMode(),
      flow: getPlaybackFlow(),
      savedAt: Date.now()
    };
    if (existingIdx >= 0) {
      list.splice(existingIdx, 1);
      list.unshift(entry);
    } else {
      list.unshift(entry);
      if (list.length > 30) list.pop();
    }
    global.DhikrFarmStore.saveState(appState);
    global.DhikrFarmSound?.haptic("light", appState.settings?.hapticsEnabled !== false);
    syncAyahBookmarkButtons();
    renderBookmarkStatus(showFeedback ? `Saved ${getChapterName(chapter)} ${chapter}:${ayahNumber}` : null);
  }

  function toggleAyahBookmark(idx) {
    if (!appState) return;
    const ch = loadedChapter || getSelectedChapter();
    const ayahNum = currentAyahs[idx]?.number || idx + 1;
    const list = getBookmarks();
    const existingIdx = list.findIndex((b) => Number(b.chapter) === Number(ch) && Number(b.ayah) === Number(ayahNum));
    if (existingIdx >= 0) {
      list.splice(existingIdx, 1);
      global.DhikrFarmStore.saveState(appState);
      global.DhikrFarmSound?.haptic("light", appState.settings?.hapticsEnabled !== false);
      syncAyahBookmarkButtons();
      renderBookmarkStatus(`Removed ${getChapterName(ch)} ${ch}:${ayahNum}`);
    } else {
      playIndex = idx;
      addBookmarkAt(ch, ayahNum, true);
      if (viewMode === "read" && !isPlaying) {
        highlightAyah(playIndex, { smooth: true });
      }
    }
  }

  function formatBookmarkTime(ts) {
    const n = Number(ts);
    if (!Number.isFinite(n) || n <= 0) return "Saved earlier";
    try {
      return new Intl.DateTimeFormat(undefined, {
        month: "short",
        day: "numeric",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit"
      }).format(new Date(n));
    } catch (_) {
      return new Date(n).toLocaleString();
    }
  }

  function removeBookmarkById(id) {
    if (!appState) return;
    appState.quran.bookmarks = getBookmarks().filter((b) => b.id !== id);
    global.DhikrFarmStore.saveState(appState);
    global.DhikrFarmSound?.haptic("light", appState.settings?.hapticsEnabled !== false);
    syncAyahBookmarkButtons();
    renderBookmarkStatus("Bookmark removed.");
  }

  function clearBookmark() {
    if (!appState) return;
    appState.quran.bookmarks = [];
    global.DhikrFarmStore.saveState(appState);
    global.DhikrFarmSound?.haptic("light", appState.settings?.hapticsEnabled !== false);
    syncAyahBookmarkButtons();
    renderBookmarkStatus("All bookmarks cleared.");
  }

  function setBookmarksScreenOpen(open) {
    bookmarksOpen = Boolean(open);
    const readerHead = document.getElementById("quran-reader-head");
    const bmHead = document.getElementById("quran-bookmarks-head");
    const actionsBar = document.getElementById("quran-actions-bar");
    const optsPanel = document.getElementById("quran-options-panel");
    const bmView = document.getElementById("quran-bookmarks-view");

    readerHead?.classList.toggle("hidden", bookmarksOpen);
    bmHead?.classList.toggle("hidden", !bookmarksOpen);
    actionsBar?.classList.toggle("hidden", bookmarksOpen);
    optsPanel?.classList.toggle("bm-screen-hidden", bookmarksOpen);
    bmView?.classList.toggle("hidden", !bookmarksOpen);

    syncViewModeUI();

    if (bookmarksOpen) {
      renderBookmarksScreen();
      if (bmView) bmView.scrollTop = 0;
    } else if (viewMode === "read" && currentAyahs.length) {
      requestAnimationFrame(() => highlightAyah(playIndex, { smooth: false }));
    }
  }

  function closeBookmarksIfOpen() {
    if (!bookmarksOpen) return false;
    setBookmarksScreenOpen(false);
    return true;
  }

  function renderBookmarksScreen() {
    const view = document.getElementById("quran-bookmarks-view");
    const sub = document.getElementById("quran-bookmarks-sub");
    const list = getBookmarks();

    if (sub) {
      if (!list.length) sub.textContent = "Tap the bookmark icon on any ayah to save it";
      else if (list.length === 1) sub.textContent = "1 saved bookmark";
      else sub.textContent = `${list.length} saved bookmarks`;
    }
    if (!view) return;

    if (!list.length) {
      view.innerHTML = `
        <div class="quran-bm-empty">
          <span class="material-symbols-rounded mi quran-bm-empty-ic" aria-hidden="true">bookmark_add</span>
          <h3>No Bookmarks Yet</h3>
          <p>Tap the bookmark icon on any ayah while reading to save your spot here.</p>
        </div>
      `;
      return;
    }

    view.innerHTML = `
      <div class="quran-bm-list" role="list">
        ${list
          .map((b) => {
            const ch = Number(b.chapter) || 1;
            const ayahNum = Number(b.ayah) || 1;
            const surahName = getChapterName(ch);
            const timeLabel = formatBookmarkTime(b.savedAt);
            return `
              <div class="quran-bm-card" role="listitem">
                <button class="quran-bm-jump" type="button" data-jump-bm-id="${escapeHtml(b.id)}">
                  <div class="quran-bm-main">
                    <div class="quran-bm-top">
                      <span class="quran-bm-surah">${ch}. ${escapeHtml(surahName)}</span>
                      <span class="quran-bm-ayah-pill">Ayah ${ayahNum}</span>
                    </div>
                    <div class="quran-bm-time">
                      <span class="material-symbols-rounded mi" aria-hidden="true">schedule</span>
                      <span>${escapeHtml(timeLabel)}</span>
                    </div>
                  </div>
                </button>
                <button class="quran-bm-del-btn" type="button" data-del-bm-id="${escapeHtml(b.id)}" title="Delete bookmark" aria-label="Delete bookmark for ${ch}. ${escapeHtml(surahName)} Ayah ${ayahNum}">
                  <span class="material-symbols-rounded mi" aria-hidden="true">delete</span>
                </button>
              </div>
            `;
          })
          .join("")}
      </div>
      <div class="quran-bm-footer">
        <button class="sv-btn sv-btn-danger btn-with-icon" id="quran-clear-bm-btn" type="button">
          <span class="material-symbols-rounded mi mi-btn" aria-hidden="true">delete_sweep</span>
          <span>Clear All Bookmarks</span>
        </button>
      </div>
    `;

    view.querySelectorAll("[data-jump-bm-id]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.getAttribute("data-jump-bm-id");
        const bm = getBookmarks().find((x) => x.id === id);
        if (bm) jumpToBookmark(bm);
      });
    });

    view.querySelectorAll("[data-del-bm-id]").forEach((btn) => {
      btn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        const id = btn.getAttribute("data-del-bm-id");
        if (id) removeBookmarkById(id);
      });
    });

    document.getElementById("quran-clear-bm-btn")?.addEventListener("click", clearBookmark);
  }

  async function jumpToBookmark(bm) {
    if (!bm) return;
    global.DhikrFarmSound?.haptic("light", appState?.settings?.hapticsEnabled !== false);
    setBookmarksScreenOpen(false);
    const chSel = document.getElementById("quran-chapter");
    const recSel = document.getElementById("quran-reciter");
    const trSel = document.getElementById("quran-translation");
    const modeSel = document.getElementById("quran-mode");
    const flowSel = document.getElementById("quran-flow");
    if (chSel) chSel.value = String(bm.chapter || 1);
    if (recSel) recSel.value = normalizeReciterId(bm.reciter || appState?.quran?.reciter);
    if (trSel) trSel.value = bm.translation || appState?.quran?.translation || "en.itani";
    if (modeSel) modeSel.value = bm.mode || appState?.quran?.mode || "arabic";
    if (flowSel) flowSel.value = bm.flow || appState?.quran?.flow || "auto-next";
    syncVoiceModeLabels();

    playIndex = Math.max(0, (bm.ayah || 1) - 1);
    await loadChapter(
      bm.chapter || 1,
      recSel?.value || DEFAULT_RECITER_ID,
      trSel?.value || "en.itani"
    );
    playIndex = Math.max(0, Math.min((bm.ayah || 1) - 1, Math.max(0, currentAyahs.length - 1)));
    if (viewMode === "wbw") {
      wbwActiveWordPos = 1;
      await ensureWbwPageForAyah(bm.chapter || 1, bm.ayah || 1).catch(() => {});
      renderWbwCard();
    } else {
      requestAnimationFrame(() => highlightAyah(playIndex, { smooth: false }));
    }
  }

  function renderBookmarksBar() {
    const badge = document.getElementById("quran-bm-count");
    const btn = document.getElementById("quran-bookmarks-btn");
    const list = getBookmarks();
    if (badge) {
      badge.textContent = String(list.length);
      badge.classList.toggle("hidden", list.length === 0);
    }
    if (btn) {
      btn.setAttribute(
        "aria-label",
        list.length ? `Open saved bookmarks (${list.length})` : "Open saved bookmarks"
      );
    }
    if (bookmarksOpen) {
      renderBookmarksScreen();
    }
  }

  function renderBookmarkStatus(tempText = null) {
    renderBookmarksBar();
    if (tempText) {
      const toast = document.getElementById("toast");
      if (toast) {
        toast.textContent = tempText;
        toast.classList.remove("hidden");
        clearTimeout(renderBookmarkStatus._timer);
        renderBookmarkStatus._timer = setTimeout(() => toast.classList.add("hidden"), 1800);
      }
    }
  }

  function initQuranUI(state) {
    appState = state;
    const chapterSelect = document.getElementById("quran-chapter");
    const reciterSelect = document.getElementById("quran-reciter");
    const translationSelect = document.getElementById("quran-translation");
    const deviceVoiceSelect = document.getElementById("quran-device-voice");
    const modeSelect = document.getElementById("quran-mode");
    const flowSelect = document.getElementById("quran-flow");
    const speedSelect = document.getElementById("quran-speed");
    const searchInput = document.getElementById("quran-surah-search");

    function populateSurahs(filter = "") {
      if (!chapterSelect) return;
      const q = filter.trim().toLowerCase();
      const prevVal = chapterSelect.value || String(getBookmarks()[0]?.chapter || 1);
      const opts = global.DhikrFarmData.QURAN_CHAPTERS.map((name, idx) => ({
        num: idx + 1,
        name
      })).filter((s) => !q || s.name.toLowerCase().includes(q) || String(s.num).includes(q));

      chapterSelect.innerHTML = opts.length
        ? opts.map((s) => `<option value="${s.num}">${s.num}. ${s.name}</option>`).join("")
        : `<option value="${Number(prevVal) || 1}" disabled>No matching surah</option>`;

      if (opts.some((o) => String(o.num) === prevVal)) {
        chapterSelect.value = prevVal;
      }
    }

    populateSurahs();

    if (reciterSelect) {
      reciterSelect.innerHTML = global.DhikrFarmData.QURAN_RECITERS.map(
        (r) => `<option value="${r.id}">${r.name}</option>`
      ).join("");
    }

    if (translationSelect && Array.isArray(global.DhikrFarmData.QURAN_TRANSLATIONS)) {
      translationSelect.innerHTML = global.DhikrFarmData.QURAN_TRANSLATIONS.map(
        (t) => `<option value="${t.id}">${t.name}</option>`
      ).join("");
    }

    // Hydrate saved preferences & latest bookmark if present
    const bm = getBookmarks()[0];
    if (chapterSelect && bm?.chapter) chapterSelect.value = String(bm.chapter);
    if (reciterSelect) reciterSelect.value = normalizeReciterId(appState?.quran?.reciter || bm?.reciter);
    if (translationSelect) translationSelect.value = appState?.quran?.translation || bm?.translation || "en.itani";
    if (modeSelect) modeSelect.value = appState?.quran?.mode || bm?.mode || "arabic";
    if (flowSelect) flowSelect.value = appState?.quran?.flow || bm?.flow || "auto-next";
    wbwSpeed = Number(appState?.quran?.speed) === 0.75 ? 0.75 : 1;
    if (speedSelect) speedSelect.value = String(wbwSpeed);
    viewMode = appState?.quran?.viewMode === "wbw" ? "wbw" : "read";
    syncViewModeUI();
    document.getElementById("quran-view-read-btn")?.addEventListener("click", () => setViewMode("read", true));
    document.getElementById("quran-view-wbw-btn")?.addEventListener("click", () => setViewMode("wbw", true));
    window.addEventListener("keydown", (ev) => {
      if (bookmarksOpen) return;
      const modal = document.getElementById("quran-modal");
      if (!modal || modal.classList.contains("hidden")) return;
      const tag = document.activeElement?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (viewMode === "wbw") {
        if (ev.key === "ArrowLeft") {
          ev.preventDefault();
          stepWbwAyah(-1);
        } else if (ev.key === "ArrowRight") {
          ev.preventDefault();
          stepWbwAyah(1);
        }
      } else if (viewMode === "read") {
        if (ev.key === "ArrowUp" || ev.key === "ArrowLeft") {
          ev.preventDefault();
          stepReadAyah(-1);
        } else if (ev.key === "ArrowDown" || ev.key === "ArrowRight") {
          ev.preventDefault();
          stepReadAyah(1);
        }
      }
    });
    let resizeCenterTimer = null;
    window.addEventListener("resize", () => {
      if (viewMode !== "read" || bookmarksOpen || !currentAyahs.length) return;
      const modal = document.getElementById("quran-modal");
      if (!modal || modal.classList.contains("hidden")) return;
      clearTimeout(resizeCenterTimer);
      resizeCenterTimer = setTimeout(() => {
        highlightAyah(playIndex, { smooth: false });
      }, 90);
    });
    populateDeviceVoices(true);
    if ("speechSynthesis" in window) {
      const refreshVoices = () => populateDeviceVoices(false);
      window.speechSynthesis.onvoiceschanged = refreshVoices;
      window.speechSynthesis.addEventListener?.("voiceschanged", refreshVoices);
      setTimeout(refreshVoices, 200);
      setTimeout(refreshVoices, 800);
      setTimeout(refreshVoices, 2000);
    }
    deviceVoiceSelect?.addEventListener("focus", () => populateDeviceVoices(false));
    deviceVoiceSelect?.addEventListener("pointerdown", () => populateDeviceVoices(false));
    syncVoiceModeLabels();
    syncSurahNavButtons(getSelectedChapter());

    searchInput?.addEventListener("input", () => populateSurahs(searchInput.value));
    chapterSelect?.addEventListener("change", () => {
      playIndex = 0;
      loadChapter(getSelectedChapter(), getSelectedReciter(), getSelectedTranslation());
    });
    reciterSelect?.addEventListener("change", () => {
      saveQuranPrefs();
      loadChapter(getSelectedChapter(), getSelectedReciter(), getSelectedTranslation());
    });
    translationSelect?.addEventListener("change", () => {
      syncVoiceModeLabels();
      populateDeviceVoices();
      saveQuranPrefs();
      loadChapter(getSelectedChapter(), getSelectedReciter(), getSelectedTranslation());
    });
    deviceVoiceSelect?.addEventListener("change", saveQuranPrefs);
    document.getElementById("quran-test-voice-btn")?.addEventListener("click", () => {
      stopListening(false);
      speakEnglish("In the name of God, the Gracious, the Merciful.");
    });
    modeSelect?.addEventListener("change", () => {
      saveQuranPrefs();
      if (isItaniSelected() && getVoiceMode() !== "arabic") {
        primeItaniChapter(loadedChapter || getSelectedChapter());
      }
    });
    flowSelect?.addEventListener("change", saveQuranPrefs);
    speedSelect?.addEventListener("change", () => {
      wbwSpeed = getPlaybackSpeed();
      if (wbwAudioEl) wbwAudioEl.playbackRate = wbwSpeed;
      if (audioEl) audioEl.playbackRate = wbwSpeed;
      if (itaniAudioEl) itaniAudioEl.playbackRate = wbwSpeed;
      saveQuranPrefs();
    });

    document.getElementById("quran-prev-surah-btn")?.addEventListener("click", () => {
      goToSurah((loadedChapter || getSelectedChapter()) - 1);
    });
    document.getElementById("quran-next-surah-btn")?.addEventListener("click", () => {
      goToSurah((loadedChapter || getSelectedChapter()) + 1);
    });

    document.getElementById("quran-listen-btn")?.addEventListener("click", () => {
      unlockItaniAudio();
      if (isPlaying) {
        stopListening();
      } else {
        startListening(playIndex);
      }
    });
    document.getElementById("quran-next-btn")?.addEventListener("click", () => {
      unlockItaniAudio();
      playNextManual();
    });
    document.getElementById("quran-bookmarks-btn")?.addEventListener("click", () => {
      global.DhikrFarmSound?.haptic("light", appState?.settings?.hapticsEnabled !== false);
      setBookmarksScreenOpen(true);
    });
    document.getElementById("quran-bookmarks-back-btn")?.addEventListener("click", () => {
      global.DhikrFarmSound?.haptic("light", appState?.settings?.hapticsEnabled !== false);
      setBookmarksScreenOpen(false);
    });

    // Collapsible options drawer (collapsed by default on mobile to maximize reading space!)
    const optsPanel = document.getElementById("quran-options-panel");
    const optsToggle = document.getElementById("quran-toggle-options-btn");
    const syncOptionsBtn = () => {
      if (!optsPanel || !optsToggle) return;
      const collapsed = optsPanel.classList.contains("is-collapsed");
      optsToggle.setAttribute("aria-expanded", String(!collapsed));
      optsToggle.innerHTML = collapsed
        ? `<span class="material-symbols-rounded mi mi-btn" aria-hidden="true">tune</span><span>Options</span><span class="material-symbols-rounded mi mi-btn" aria-hidden="true">expand_more</span>`
        : `<span>Hide Options</span><span class="material-symbols-rounded mi mi-btn" aria-hidden="true">expand_less</span>`;
    };
    if (optsPanel && window.innerWidth > 768) {
      optsPanel.classList.remove("is-collapsed");
    }
    syncOptionsBtn();

    optsToggle?.addEventListener("click", () => {
      optsPanel?.classList.toggle("is-collapsed");
      syncOptionsBtn();
      if (!optsPanel?.classList.contains("is-collapsed")) {
        populateDeviceVoices();
      }
      if (viewMode === "read" && !bookmarksOpen && currentAyahs.length) {
        requestAnimationFrame(() => highlightAyah(playIndex, { smooth: true }));
      }
    });

    // Tapping the active Surah name in the header also opens/closes options for quick Surah switching
    document.getElementById("quran-active-surah")?.addEventListener("click", () => {
      optsPanel?.classList.toggle("is-collapsed");
      syncOptionsBtn();
      if (viewMode === "read" && !bookmarksOpen && currentAyahs.length) {
        requestAnimationFrame(() => highlightAyah(playIndex, { smooth: true }));
      }
    });

    document.fonts?.ready?.then(() => {
      const modal = document.getElementById("quran-modal");
      if (viewMode === "read" && !bookmarksOpen && currentAyahs.length && modal && !modal.classList.contains("hidden")) {
        highlightAyah(playIndex, { smooth: false });
      }
    });

    populateDeviceVoices();
    syncVoiceModeLabels();
    renderBookmarkStatus();
  }

  function onOpen() {
    setBookmarksScreenOpen(false);
    // Always default options to hidden on mobile phones when opening Quran for maximum reading space
    const optsPanel = document.getElementById("quran-options-panel");
    const optsToggle = document.getElementById("quran-toggle-options-btn");
    if (optsPanel && window.innerWidth <= 768) {
      optsPanel.classList.add("is-collapsed");
      if (optsToggle) {
        optsToggle.setAttribute("aria-expanded", "false");
        optsToggle.innerHTML = `<span class="material-symbols-rounded mi mi-btn" aria-hidden="true">tune</span><span>Options</span><span class="material-symbols-rounded mi mi-btn" aria-hidden="true">expand_more</span>`;
      }
    }
    populateDeviceVoices();
    syncViewModeUI();
    syncVoiceModeLabels();
    renderBookmarkStatus();
    const ch = getSelectedChapter();
    const rec = getSelectedReciter();
    const tr = getSelectedTranslation();
    if (loadedChapter !== ch || loadedReciter !== rec || loadedTranslation !== tr || !currentAyahs.length) {
      loadChapter(ch, rec, tr);
    } else if (viewMode === "wbw") {
      loadWbwForCurrentChapter(currentAyahs[playIndex]?.number || 1);
    } else if (currentAyahs.length) {
      requestAnimationFrame(() => highlightAyah(playIndex, { smooth: false }));
    }
  }

  function setState(state) {
    appState = state;
    populateDeviceVoices();
    syncVoiceModeLabels();
    renderBookmarkStatus();
  }

  function onClose() {
    stopListening(true, true);
    setBookmarksScreenOpen(false);
  }

  global.DhikrFarmQuran = {
    initQuranUI,
    setState,
    onOpen,
    onClose,
    closeBookmarksIfOpen
  };
})(window);
