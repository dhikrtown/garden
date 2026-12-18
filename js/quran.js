/* Dhikr Farm — Quran Reader module (AlQuran Cloud API + audio + browser bookmarks) */
(function (global) {
  const FALLBACK_AYAHS = [
    {
      number: 1,
      arabic: "بِسْمِ ٱللَّهِ ٱلرَّحْمَـٰنِ ٱلرَّحِيمِ",
      transliteration: "Bismi Allahi ar-Rahmani ar-Rahim",
      translation: "In the name of Allah, the Entirely Merciful, the Especially Merciful.",
      audio: ""
    },
    {
      number: 2,
      arabic: "ٱلْحَمْدُ لِلَّهِ رَبِّ ٱلْعَـٰلَمِينَ",
      transliteration: "Al-hamdu lillahi rabbi al-'alamin",
      translation: "All praise is due to Allah, Lord of the worlds.",
      audio: ""
    },
    {
      number: 3,
      arabic: "ٱلرَّحْمَـٰنِ ٱلرَّحِيمِ",
      transliteration: "Ar-Rahmani ar-Rahim",
      translation: "The Entirely Merciful, the Especially Merciful,",
      audio: ""
    },
    {
      number: 4,
      arabic: "مَـٰلِكِ يَوْمِ ٱلدِّينِ",
      transliteration: "Maliki yawmi ad-din",
      translation: "Sovereign of the Day of Recompense.",
      audio: ""
    }
  ];

  let appState = null;
  let loadedChapter = null;
  let loadedReciter = null;
  let currentAyahs = [];
  let audioEl = null;
  let isPlaying = false;
  let playIndex = 0;
  let playToken = 0;
  let loadToken = 0;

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

  function getVoiceMode() {
    return document.getElementById("quran-mode")?.value || "arabic";
  }

  function getPlaybackFlow() {
    return document.getElementById("quran-flow")?.value || "auto";
  }

  function setStatus(message) {
    const body = document.getElementById("quran-body");
    if (body) {
      body.innerHTML = `<div class="empty-note">${escapeHtml(message)}</div>`;
    }
  }

  async function loadChapter(chapter = 1, reciter = "ar.alafasy") {
    stopListening();
    const myToken = ++loadToken;
    loadedChapter = chapter;
    loadedReciter = reciter;
    const surahLbl = document.getElementById("quran-active-surah");
    if (surahLbl) surahLbl.textContent = `${chapter}. ${getChapterName(chapter)}`;
    setStatus(`Loading Surah ${chapter}. ${getChapterName(chapter)}...`);

    try {
      const url = `https://api.alquran.cloud/v1/surah/${chapter}/editions/quran-uthmani,en.sahih,en.transliteration,${reciter}`;
      const res = await fetch(url);
      if (myToken !== loadToken) return;
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      if (myToken !== loadToken) return;
      const [arabic, english, translit, audio] = json.data || [];
      if (!arabic?.ayahs || !english?.ayahs) throw new Error("Unexpected response");

      currentAyahs = arabic.ayahs.map((a, idx) => ({
        number: idx + 1,
        arabic: a.text,
        translation: english.ayahs[idx]?.text || "",
        transliteration: translit?.ayahs?.[idx]?.text || "",
        audio: audio?.ayahs?.[idx]?.audio || ""
      }));
      renderAyahs(currentAyahs);
    } catch (err) {
      if (myToken !== loadToken) return;
      console.warn("Quran fetch fallback:", err);
      currentAyahs = FALLBACK_AYAHS;
      renderAyahs(currentAyahs, "Offline preview shown. Connect to the internet for all 114 surahs and recitations.");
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
        .join("");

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
    if ("speechSynthesis" in window) {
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
    if (!isPlaying || token !== playToken || playIndex >= currentAyahs.length) {
      if (token === playToken) stopListening();
      return;
    }
    const ayah = currentAyahs[playIndex];
    highlightAyah(playIndex);

    await playArabicAudio(ayah);
    if (!isPlaying || token !== playToken) return;

    if (getVoiceMode() === "bilingual" && ayah.translation) {
      await wait(250);
      if (!isPlaying || token !== playToken) return;
      await speakEnglish(ayah.translation);
    }
    if (!isPlaying || token !== playToken) return;

    playIndex += 1;
    if (getPlaybackFlow() === "perayah") {
      isPlaying = false;
      setNextEnabled(playIndex < currentAyahs.length);
      return;
    }
    await wait(360);
    if (!isPlaying || token !== playToken) return;
    playCurrentAyah(token);
  }

  function playArabicAudio(ayah) {
    return new Promise((resolve) => {
      if (!ayah.audio) return resolve();
      if (audioEl) {
        audioEl.onended = null;
        audioEl.onerror = null;
        audioEl.pause();
        audioEl.src = "";
      }
      audioEl = new Audio(ayah.audio);
      audioEl.onended = resolve;
      audioEl.onerror = resolve;
      audioEl.play().catch(resolve);
    });
  }

  function speakEnglish(text) {
    return new Promise((resolve) => {
      if (!("speechSynthesis" in window) || !text) return resolve();
      window.speechSynthesis.cancel();
      const utt = new SpeechSynthesisUtterance(text);
      const voices = window.speechSynthesis.getVoices().filter((v) => /^en/i.test(v.lang));
      if (voices[0]) utt.voice = voices[0];
      utt.rate = 0.92;
      utt.onend = resolve;
      utt.onerror = resolve;
      window.speechSynthesis.speak(utt);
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
    const modeSel = document.getElementById("quran-mode");
    const flowSel = document.getElementById("quran-flow");
    if (chSel) chSel.value = String(bm.chapter || 1);
    if (recSel) recSel.value = bm.reciter || "ar.alafasy";
    if (modeSel) modeSel.value = bm.mode || "arabic";
    if (flowSel) flowSel.value = bm.flow || "auto";

    await loadChapter(bm.chapter || 1, bm.reciter || "ar.alafasy");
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

    // Hydrate from latest bookmark if present
    const bm = getBookmarks()[0];
    if (bm) {
      if (chapterSelect) chapterSelect.value = String(bm.chapter || 1);
      if (reciterSelect) reciterSelect.value = bm.reciter || "ar.alafasy";
      const modeSel = document.getElementById("quran-mode");
      const flowSel = document.getElementById("quran-flow");
      if (modeSel) modeSel.value = bm.mode || "arabic";
      if (flowSel) flowSel.value = bm.flow || "auto";
    }

    searchInput?.addEventListener("input", () => populateSurahs(searchInput.value));
    chapterSelect?.addEventListener("change", () => {
      playIndex = 0;
      loadChapter(getSelectedChapter(), getSelectedReciter());
    });
    reciterSelect?.addEventListener("change", () => {
      loadChapter(getSelectedChapter(), getSelectedReciter());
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
    });

    // Tapping the active Surah name in the header also opens/closes options for quick Surah switching
    document.getElementById("quran-active-surah")?.addEventListener("click", () => {
      optsPanel?.classList.toggle("is-collapsed");
      syncOptionsBtn();
    });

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
    renderBookmarkStatus();
    const ch = getSelectedChapter();
    const rec = getSelectedReciter();
    if (loadedChapter !== ch || loadedReciter !== rec || !currentAyahs.length) {
      loadChapter(ch, rec);
    }
  }

  function setState(state) {
    appState = state;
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
