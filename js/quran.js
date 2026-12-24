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

  let appState = null;
  let loadedChapter = null;
  let loadedReciter = null;
  let loadedTranslation = null;
  let currentAyahs = [];
  let audioEl = null;
  const audioPreloadCache = new Map();
  let activeUtterance = null;
  let isPlaying = false;
  let playIndex = 0;
  let playToken = 0;
  let loadToken = 0;

  function cleanText(str) {
    return String(str || "").replace(/^\uFEFF/, "").trim();
  }

  function isSaheehSelected() {
    return getSelectedTranslation() === "en.sahih";
  }

  function syncVoiceModeLabels() {
    const modeSel = document.getElementById("quran-mode");
    const saheeh = isSaheehSelected();
    if (modeSel) {
      const label = saheeh ? "Ibrahim Walk" : "Device Voice";
      const biOpt = modeSel.querySelector('option[value="bilingual"]');
      const enOpt = modeSel.querySelector('option[value="english"]');
      if (biOpt) biOpt.textContent = `Arabic + English (${label})`;
      if (enOpt) enOpt.textContent = `English Only (${label})`;
    }
    const voiceWrap = document.getElementById("quran-device-voice-wrap");
    if (voiceWrap) {
      voiceWrap.classList.toggle("hidden", saheeh);
    }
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
    if (!("speechSynthesis" in window)) return [];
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

  function getSelectedReciter() {
    return document.getElementById("quran-reciter")?.value || "ar.alafasy";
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

  function saveQuranPrefs() {
    if (!appState) return;
    appState.quran.reciter = getSelectedReciter();
    appState.quran.translation = getSelectedTranslation();
    appState.quran.deviceVoice = getSelectedDeviceVoiceId();
    appState.quran.mode = getVoiceMode();
    appState.quran.flow = getPlaybackFlow();
    global.DhikrFarmStore.saveState(appState);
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
      body.innerHTML = `<div class="empty-note">${escapeHtml(message)}</div>`;
    }
  }

  async function loadChapter(chapter = 1, reciter = "ar.alafasy", translation = null) {
    stopListening();
    const myToken = ++loadToken;
    const ch = Math.max(1, Math.min(114, Number(chapter) || 1));
    const tr = translation || getSelectedTranslation();
    loadedChapter = ch;
    loadedReciter = reciter;
    loadedTranslation = tr;
    const surahLbl = document.getElementById("quran-active-surah");
    if (surahLbl) surahLbl.textContent = `${ch}. ${getChapterName(ch)}`;
    syncSurahNavButtons(ch);
    setStatus(`Loading Surah ${ch}. ${getChapterName(ch)}...`);

    try {
      const useWalk = tr === "en.sahih";
      const editions = useWalk
        ? `quran-uthmani,${tr},en.transliteration,${reciter},en.walk`
        : `quran-uthmani,${tr},en.transliteration,${reciter}`;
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
      renderAyahs(currentAyahs);
      const body = document.getElementById("quran-body");
      if (body) body.scrollTop = 0;
      return true;
    } catch (err) {
      if (myToken !== loadToken) return false;
      console.warn("Quran fetch fallback:", err);
      currentAyahs = FALLBACK_AYAHS;
      renderAyahs(currentAyahs, "Offline preview shown. Connect to the internet for all 114 surahs and recitations.");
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

  function renderAyahs(ayahs, bannerMsg = "") {
    const body = document.getElementById("quran-body");
    if (!body) return;
    const ch = loadedChapter || getSelectedChapter();

    const note = bannerMsg ? `<div class="quran-offline-note">${escapeHtml(bannerMsg)}</div>` : "";
    body.innerHTML =
      note +
      ayahs
        .map((a, idx) => {
          const saved = isAyahBookmarked(ch, a.number);
          return `
          <article class="ayah-card" id="quran-ayah-${idx}" data-idx="${idx}">
            <div class="ayah-head">
              <span class="ayah-num">${ch}:${a.number}</span>
              <div class="ayah-head-actions">
                <button class="btn-mini btn-bm-ayah ${saved ? "is-saved" : ""}" type="button" data-bm-idx="${idx}" title="${saved ? "Remove bookmark" : "Bookmark this ayah"}" aria-label="${saved ? "Remove bookmark" : "Bookmark this ayah"}">
                  <span class="material-symbols-rounded mi mi-ayah-bm" aria-hidden="true">${saved ? "bookmark" : "bookmark_add"}</span>
                </button>
                <button class="btn-mini" type="button" data-play-idx="${idx}">Play</button>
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

    body.querySelectorAll("[data-play-idx]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = Number(btn.getAttribute("data-play-idx"));
        startListening(idx);
      });
    });

    body.querySelectorAll("[data-bm-idx]").forEach((btn) => {
      btn.addEventListener("click", () => {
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
  }

  function highlightAyah(idx) {
    document.querySelectorAll(".ayah-card.is-playing").forEach((el) => el.classList.remove("is-playing"));
    const el = document.getElementById(`quran-ayah-${idx}`);
    if (el) {
      el.classList.add("is-playing");
      el.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }

  function setNextEnabled(enabled) {
    const btn = document.getElementById("quran-next-btn");
    if (btn) btn.disabled = !enabled;
  }

  function stopListening(clear = true) {
    isPlaying = false;
    playToken += 1;
    if (audioEl) {
      audioEl.onended = null;
      audioEl.onerror = null;
      audioEl.pause();
      audioEl.src = "";
      audioEl = null;
    }
    audioPreloadCache.clear();
    if ("speechSynthesis" in window) {
      activeUtterance = null;
      window.speechSynthesis.cancel();
    }
    setNextEnabled(false);
    if (clear) {
      document.querySelectorAll(".ayah-card.is-playing").forEach((el) => el.classList.remove("is-playing"));
    }
  }

  function startListening(fromIdx = null) {
    if (!currentAyahs.length) return;
    stopListening(false);
    const token = ++playToken;
    isPlaying = true;
    playIndex = fromIdx !== null ? fromIdx : Math.min(playIndex, currentAyahs.length - 1);
    playCurrentAyah(token);
  }

  function playNextManual() {
    if (playIndex >= currentAyahs.length) return;
    const token = ++playToken;
    isPlaying = true;
    setNextEnabled(false);
    playCurrentAyah(token);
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
      stopListening();
      return;
    }
    const ayah = currentAyahs[playIndex];
    const mode = getVoiceMode();
    highlightAyah(playIndex);

    // Preload the matching English MP3 & next ayah while current ayah plays so transitions have zero buffering pause
    if (mode === "bilingual" && loadedTranslation === "en.sahih" && ayah.englishAudio) {
      preloadAudioUrl(ayah.englishAudio);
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
      await playEnglishVoice(ayah);
      if (!isPlaying || token !== playToken) return;
    }

    playIndex += 1;
    if (getPlaybackFlow() === "perayah") {
      isPlaying = false;
      setNextEnabled(playIndex < currentAyahs.length);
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
      audioEl = audio;
      audio.onended = () => resolve(true);
      audio.onerror = () => resolve(false);
      audio.play().catch(() => resolve(false));
    });
  }

  async function playEnglishVoice(ayah) {
    // Only use Ibrahim Walk studio audio when Saheeh International is selected; otherwise use device voice
    if (loadedTranslation === "en.sahih" && ayah.englishAudio) {
      const ok = await playAudioUrl(ayah.englishAudio);
      if (ok) return;
    }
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
          // Do NOT force utt.voice so iOS/Android/desktop use the user's OS default voice setting
          utt.lang = /^en/i.test(navigator.language || "") ? navigator.language : "en-US";
        }
        utt.rate = 0.94;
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
    }
  }

  function saveBookmark(showFeedback = true) {
    if (!appState) return;
    const ayahNumber = currentAyahs[Math.max(0, Math.min(playIndex, currentAyahs.length - 1))]?.number || 1;
    addBookmarkAt(getSelectedChapter(), ayahNumber, showFeedback);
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
    syncAyahBookmarkButtons();
    renderBookmarkStatus("All bookmarks cleared.");
  }

  async function jumpToBookmark(bm) {
    if (!bm) return;
    global.DhikrFarmSound?.haptic("light", appState?.settings?.hapticsEnabled !== false);
    const chSel = document.getElementById("quran-chapter");
    const recSel = document.getElementById("quran-reciter");
    const trSel = document.getElementById("quran-translation");
    const modeSel = document.getElementById("quran-mode");
    const flowSel = document.getElementById("quran-flow");
    if (chSel) chSel.value = String(bm.chapter || 1);
    if (recSel) recSel.value = bm.reciter || appState?.quran?.reciter || "ar.alafasy";
    if (trSel) trSel.value = bm.translation || appState?.quran?.translation || "en.itani";
    if (modeSel) modeSel.value = bm.mode || appState?.quran?.mode || "arabic";
    if (flowSel) flowSel.value = bm.flow || appState?.quran?.flow || "auto-next";
    syncVoiceModeLabels();

    await loadChapter(
      bm.chapter || 1,
      recSel?.value || "ar.alafasy",
      trSel?.value || "en.itani"
    );
    playIndex = Math.max(0, (bm.ayah || 1) - 1);
    highlightAyah(playIndex);
  }

  async function continueBookmark() {
    const list = getBookmarks();
    if (!list.length) return;
    await jumpToBookmark(list[0]);
  }

  function renderBookmarksBar() {
    const bar = document.getElementById("quran-bookmarks-bar");
    if (!bar) return;
    const list = getBookmarks();
    bar.classList.toggle("hidden", list.length === 0);
    if (!list.length) {
      bar.innerHTML = "";
      return;
    }
    bar.innerHTML = list
      .map(
        (b) => `
        <div class="quran-bm-chip">
          <button class="quran-bm-jump" type="button" data-bm-jump="${escapeHtml(b.id)}">
            <span class="material-symbols-rounded mi mi-bm-chip" aria-hidden="true">bookmark</span>
            <span>${escapeHtml(getChapterName(b.chapter))} ${b.chapter}:${b.ayah}</span>
          </button>
          <button class="quran-bm-del" type="button" data-bm-del="${escapeHtml(b.id)}" aria-label="Remove bookmark">×</button>
        </div>
      `
      )
      .join("");

    bar.querySelectorAll("[data-bm-jump]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.getAttribute("data-bm-jump");
        const bm = getBookmarks().find((x) => x.id === id);
        if (bm) jumpToBookmark(bm);
      });
    });
    bar.querySelectorAll("[data-bm-del]").forEach((btn) => {
      btn.addEventListener("click", () => {
        removeBookmarkById(btn.getAttribute("data-bm-del"));
      });
    });
  }

  function renderBookmarkStatus(tempText = null) {
    const label = document.getElementById("quran-bookmark-label");
    const contBtn = document.getElementById("quran-continue-btn");
    const clearBtn = document.getElementById("quran-clear-bm-btn");
    const list = getBookmarks();
    const latest = list[0] || null;

    if (contBtn) contBtn.disabled = !latest;
    if (clearBtn) clearBtn.disabled = !latest;
    renderBookmarksBar();

    if (!label) return;
    if (tempText) {
      label.textContent = tempText;
      setTimeout(() => renderBookmarkStatus(null), 1600);
      return;
    }
    if (!latest) {
      label.textContent = "No bookmarks saved yet";
    } else if (list.length === 1) {
      label.textContent = `1 bookmark • ${getChapterName(latest.chapter)} ${latest.chapter}:${latest.ayah}`;
    } else {
      label.textContent = `${list.length} bookmarks • Latest: ${getChapterName(latest.chapter)} ${latest.chapter}:${latest.ayah}`;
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
    if (reciterSelect) reciterSelect.value = appState?.quran?.reciter || bm?.reciter || "ar.alafasy";
    if (translationSelect) translationSelect.value = appState?.quran?.translation || bm?.translation || "en.itani";
    if (modeSelect) modeSelect.value = appState?.quran?.mode || bm?.mode || "arabic";
    if (flowSelect) flowSelect.value = appState?.quran?.flow || bm?.flow || "auto-next";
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
    modeSelect?.addEventListener("change", saveQuranPrefs);
    flowSelect?.addEventListener("change", saveQuranPrefs);

    document.getElementById("quran-prev-surah-btn")?.addEventListener("click", () => {
      goToSurah((loadedChapter || getSelectedChapter()) - 1);
    });
    document.getElementById("quran-next-surah-btn")?.addEventListener("click", () => {
      goToSurah((loadedChapter || getSelectedChapter()) + 1);
    });

    document.getElementById("quran-listen-btn")?.addEventListener("click", () => startListening(playIndex));
    document.getElementById("quran-next-btn")?.addEventListener("click", playNextManual);
    document.getElementById("quran-stop-btn")?.addEventListener("click", () => stopListening());
    document.getElementById("quran-save-bm-btn")?.addEventListener("click", () => saveBookmark(true));
    document.getElementById("quran-continue-btn")?.addEventListener("click", continueBookmark);
    document.getElementById("quran-clear-bm-btn")?.addEventListener("click", clearBookmark);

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
    });

    // Tapping the active Surah name in the header also opens/closes options for quick Surah switching
    document.getElementById("quran-active-surah")?.addEventListener("click", () => {
      optsPanel?.classList.toggle("is-collapsed");
      syncOptionsBtn();
    });

    populateDeviceVoices();
    syncVoiceModeLabels();
    renderBookmarkStatus();
  }

  function onOpen() {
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
    syncVoiceModeLabels();
    renderBookmarkStatus();
    const ch = getSelectedChapter();
    const rec = getSelectedReciter();
    const tr = getSelectedTranslation();
    if (loadedChapter !== ch || loadedReciter !== rec || loadedTranslation !== tr || !currentAyahs.length) {
      loadChapter(ch, rec, tr);
    }
  }

  function setState(state) {
    appState = state;
    populateDeviceVoices();
    syncVoiceModeLabels();
    renderBookmarkStatus();
  }

  function onClose() {
    stopListening();
  }

  global.DhikrFarmQuran = {
    initQuranUI,
    setState,
    onOpen,
    onClose
  };
})(window);
