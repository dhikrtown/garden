/* Dhikr Farm — App Controller (Cozy Stardew Farm Home + True 1-by-1 Planting) */
(function (global) {
  let state = null;
  let farmHome = null;
  let adhkarPlantContext = null;
  let adhkarTransitionTimer = null;
  let toastTimer = null;

  function escapeHtml(str) {
    return String(str || "").replace(/[&<>'"]/g, (ch) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      "'": "&#39;",
      '"': "&quot;"
    }[ch]));
  }

  function showToast(msg) {
    const el = document.getElementById("toast");
    if (!el) return;
    el.textContent = msg;
    el.classList.remove("hidden");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.add("hidden"), 2300);
  }

  /* ============ SCREEN NAVIGATION ============ */
  function showScreen(screenId) {
    document.getElementById("farm-home-view").classList.toggle("hidden", screenId !== "farm-home-view");
    document.getElementById("planting-view").classList.toggle("hidden", screenId !== "planting-view");
    if (screenId === "farm-home-view") {
      farmHome?.resize();
    } else {
      farmHome?.cancelPendingArrival();
    }
  }

  function isPlantingScreenOpen() {
    return !document.getElementById("planting-view").classList.contains("hidden");
  }

  function anyModalOpen() {
    return document.querySelectorAll(".modal-backdrop:not(.hidden)").length > 0;
  }

  /* ============ HUD & LOG ============ */
  function updateHUD() {
    const total = state.stats.totalPlanted || 0;
    const today = state.stats.todayCount || 0;
    const streak = state.stats.streak || 0;

    const totalEl = document.getElementById("hud-total");
    const todayEl = document.getElementById("hud-today");
    const streakEl = document.getElementById("hud-streak");
    if (totalEl) totalEl.textContent = String(total);
    if (todayEl) todayEl.textContent = String(today);
    if (streakEl) streakEl.textContent = String(streak);
  }

  /* ============ MODALS ============ */
  function openModal(id) {
    document.getElementById(id)?.classList.remove("hidden");
    if (id === "quran-modal") global.DhikrFarmQuran.onOpen();
    if (id === "dua-modal") global.DhikrFarmDua?.onOpen();
    if (id === "salah-modal") global.DhikrFarmSalah.loadSalah(state);
    if (id === "qibla-modal") global.DhikrFarmSalah.openQiblaModal?.();
    if (id === "settings-modal") updateHUD();
  }

  function closeModal(id) {
    document.getElementById(id)?.classList.add("hidden");
    if (id === "quran-modal") global.DhikrFarmQuran.onClose();
    if (id === "qibla-modal") global.DhikrFarmSalah.closeQiblaModal?.();
  }

  let dialogueOrder = [];
  let dialoguePos = 0;

  // Lightweight 1-slot daily cache (~1 KB forever — overwritten each new day, zero growth!)
  const DAILY_CACHE_KEY = "dhikrFarmDaily_v1";
  const DAILY_AYAH_REFS = [
    "2:152", "2:153", "2:186", "2:286", "3:139", "3:159", "3:173", "3:200",
    "7:56", "9:40", "9:51", "13:28", "14:7", "16:97", "16:128", "20:46",
    "20:114", "29:69", "31:17", "33:41", "39:53", "40:60", "41:34", "49:10",
    "55:60", "65:3", "65:7", "93:4", "93:5", "94:5", "94:6"
  ];
  const DAILY_BUKHARI_NUMS = [
    1, 10, 13, 69, 481, 1417, 5027, 5641, 5986, 6021,
    6035, 6114, 6116, 6125, 6307, 6407, 6412, 6465, 7505
  ];
  let dailyReminders = null;

  function todayKey() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }

  function dayNumber() {
    const d = new Date();
    return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000);
  }

  function loadDailyCache() {
    try {
      const raw = localStorage.getItem(DAILY_CACHE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object" ? parsed : null;
    } catch (_) {
      return null;
    }
  }

  function saveDailyCache(entry) {
    try {
      localStorage.setItem(DAILY_CACHE_KEY, JSON.stringify(entry));
    } catch (_) {}
  }

  function cleanHadithText(text) {
    let t = String(text || "")
      .replace(/^\uFEFF/, "")
      .replace(/\s*\(See Hadith No\.?\s*\d*\)\s*$/i, "")
      .replace(/\s+/g, " ")
      .trim();
    // Close unmatched opening double-quote if source edition dropped trailing quote
    const quotes = (t.match(/"/g) || []).length;
    if (quotes % 2 === 1) t += '"';
    if (t && !/[.!?"]$/.test(t)) t += ".";
    return t;
  }

  async function refreshDailyReminders() {
    const today = todayKey();
    const translation = state?.quran?.translation || "en.itani";
    const cached = loadDailyCache();
    if (cached) dailyReminders = cached;

    if (cached && cached.date === today && cached.translation === translation && cached.ayah && cached.hadith) {
      return;
    }

    const dayIdx = dayNumber();
    const ayahRef = DAILY_AYAH_REFS[dayIdx % DAILY_AYAH_REFS.length];
    const bukhariNum = DAILY_BUKHARI_NUMS[dayIdx % DAILY_BUKHARI_NUMS.length];
    const nextEntry = {
      date: today,
      translation,
      ayah: cached?.date === today && cached.translation === translation ? cached.ayah : null,
      hadith: cached?.date === today ? cached.hadith : null
    };

    const tasks = [];
    if (!nextEntry.ayah) {
      tasks.push(
        fetch(`https://api.alquran.cloud/v1/ayah/${ayahRef}/${translation}`)
          .then((r) => (r.ok ? r.json() : null))
          .then((j) => {
            const d = j?.data;
            const txt = String(d?.text || "").replace(/^\uFEFF/, "").trim();
            if (txt && d?.surah) {
              nextEntry.ayah = `"${txt}" — Surah ${d.surah.englishName} (${d.surah.number}:${d.numberInSurah})`;
            }
          })
          .catch(() => {})
      );
    }

    if (!nextEntry.hadith) {
      tasks.push(
        fetch(`https://cdn.jsdelivr.net/gh/fawazahmed0/hadith-api@1/editions/eng-bukhari/${bukhariNum}.json`)
          .then((r) => (r.ok ? r.json() : null))
          .then((j) => {
            const h = j?.hadiths?.[0];
            const txt = cleanHadithText(h?.text);
            if (txt) {
              nextEntry.hadith = `${txt} (Sahih al-Bukhari ${bukhariNum})`;
            }
          })
          .catch(() => {})
      );
    }

    await Promise.all(tasks);
    if (nextEntry.ayah || nextEntry.hadith) {
      dailyReminders = nextEntry;
      saveDailyCache(nextEntry);
      dialogueOrder = [];
    }
  }

  function buildVerifiedSayings() {
    const total = state.stats?.totalPlanted || 0;
    const today = state.stats?.todayCount || 0;
    const nextSalahText = document.getElementById("hud-next-salah")?.textContent?.trim() || "";
    const hasLiveSalah = nextSalahText && nextSalahText !== "Salah" && !nextSalahText.includes("Loading");

    const items = [];
    if (dailyReminders?.ayah) {
      items.push({ tag: "Daily Ayah", text: dailyReminders.ayah });
    }
    if (dailyReminders?.hadith) {
      items.push({ tag: "Daily Hadith", text: dailyReminders.hadith });
    }
    const duaSummary = global.DhikrFarmDua?.getDailyReminderSummary?.(state);
    if (duaSummary) {
      items.push({
        tag: `${duaSummary.windowLabel} Reminder`,
        text: duaSummary.promptText
      });
    }

    items.push(
      {
        tag: "Prayer Reminder",
        text: hasLiveSalah
          ? `Next prayer is ${nextSalahText}. Making wudu a little early brings calm to your Salah.`
          : "Guard your five daily prayers — Salah brings peace to the heart and light to your day."
      },
      {
        tag: "Sunnah",
        text: "Say 'Bismillah' before eating, eat with your right hand, and eat from what is nearest to you.",
        source: "Sahih al-Bukhari 5376"
      },
      {
        tag: "Sunnah",
        text: "Smiling at your brother or sister is an act of charity (Sadaqah).",
        source: "Jami' at-Tirmidhi 1956"
      },
      {
        tag: "Sunnah",
        text: "Say 'Alhamdulillah' after eating or drinking — Allah is pleased with the servant who praises Him for every meal.",
        source: "Sahih Muslim 2734"
      },
      {
        tag: "Sunnah",
        text: "Spread the greeting of peace — Assalamu Alaikum — to those you know and those you do not know.",
        source: "Sahih al-Bukhari 12"
      },
      {
        tag: "Sunnah",
        text: "Recite Ayat al-Kursi before sleep for Allah's protection through the night.",
        source: "Sahih al-Bukhari 2311"
      },
      {
        tag: "Sunnah",
        text: "Begin daily actions like wearing shoes, combing hair, and making wudu with the right side.",
        source: "Sahih al-Bukhari 168"
      },
      {
        tag: "5 Pillars",
        text: "Shahadah — Testifying there is no deity worthy of worship except Allah, and Muhammad ﷺ is His Messenger.",
        source: "Pillar 1 of Islam"
      },
      {
        tag: "5 Pillars",
        text: "Salah — Establishing the five daily prayers (Fajr, Dhuhr, Asr, Maghrib, and Isha) on time.",
        source: "Pillar 2 of Islam"
      },
      {
        tag: "5 Pillars",
        text: "Zakah — Giving obligatory charity from eligible wealth to purify it and help those in need.",
        source: "Pillar 3 of Islam"
      },
      {
        tag: "5 Pillars",
        text: "Sawm — Fasting the blessed month of Ramadan from dawn (Fajr) until sunset (Maghrib).",
        source: "Pillar 4 of Islam"
      },
      {
        tag: "5 Pillars",
        text: "Hajj — Making the pilgrimage to the Ka'bah in Makkah once in a lifetime if able.",
        source: "Pillar 5 of Islam"
      },
      {
        tag: "Did You Know?",
        text: "The Quran has 114 surahs — the longest is Al-Baqarah (286 ayahs) and the shortest is Al-Kawthar (3 ayahs)."
      },
      {
        tag: "Did You Know?",
        text: "Every surah begins with 'Bismillahir-Rahmanir-Rahim' except Surah At-Tawbah (Surah 9)."
      },
      {
        tag: "Did You Know?",
        text: "The very first word revealed to Prophet Muhammad ﷺ in Cave Hira was 'Iqra' — Read!",
        source: "Surah Al-'Alaq 96:1"
      },
      {
        tag: "Did You Know?",
        text: "'SubhanAllahi wa bihamdihi, SubhanAllahil-'Azim' is light on the tongue, heavy on the Scale, and beloved to Allah.",
        source: "Sahih al-Bukhari 6406"
      },
      {
        tag: "Did You Know?",
        text: "Saying 'SubhanAllahi wa bihamdihi' 100 times a day forgives minor sins, even if like sea foam.",
        source: "Sahih al-Bukhari 6405"
      },
      {
        tag: "Did You Know?",
        text: "Every letter recited from the Quran earns a good deed multiplied tenfold.",
        source: "Jami' at-Tirmidhi 2910"
      },
      {
        tag: "Reminder",
        text: "“Verily, in the remembrance of Allah do hearts find rest.”",
        source: "Surah Ar-Ra'd 13:28"
      },
      {
        tag: "Reminder",
        text: "The most beloved deeds to Allah are those done consistently, even if small.",
        source: "Sahih al-Bukhari 6464"
      },
      {
        tag: "Reminder",
        text: "Whoever says 'SubhanAllahi al-'Azim wa bihamdihi' has a date palm planted for them in Paradise.",
        source: "Jami' at-Tirmidhi 3464"
      },
      {
        tag: "Garden Update",
        text: total > 0
          ? "MashaAllah! Keep your remembrance blooming every day."
          : "Welcome to your Dhikr Garden! Tap Plant Dhikr below to sow your first tree.",
        showStats: true
      }
    );
    return items;
  }

  function splitDialogueSource(item) {
    let text = String(item?.text || "").trim();
    let source = String(item?.source || "").trim();
    if (!source) {
      const dashM = text.match(/\s+[—–-]\s+(Surah [^\n]+)$/);
      if (dashM) {
        source = dashM[1].trim();
        text = text.slice(0, dashM.index).trim();
      } else {
        const parenM = text.match(/\s+\(((?:Sahih|Jami'|Sunan|Surah|Al-)[^()]{3,60})\)\s*$/);
        if (parenM) {
          source = parenM[1].trim();
          text = text.slice(0, parenM.index).trim();
        }
      }
    }
    if (text.length > 220) {
      text = text.slice(0, 217).replace(/\s+\S*$/, "") + "…";
    }
    return { text, source };
  }

  function applyCharacterDialogue(item) {
    const tagEl = document.getElementById("char-dialogue-tag");
    const nameEl = document.getElementById("char-dialogue-name");
    const textEl = document.getElementById("char-dialogue-text");
    const srcEl = document.getElementById("char-dialogue-source");
    const statsEl = document.getElementById("char-dialogue-stats");
    const { text, source } = splitDialogueSource(item);
    const showStats = Boolean(item?.showStats);

    if (nameEl) nameEl.textContent = "Assalamu Alaikum!";
    if (tagEl) tagEl.textContent = item?.tag || "Reminder";
    if (textEl) {
      textEl.textContent = text;
      textEl.classList.toggle("hidden", !text);
    }
    if (srcEl) {
      srcEl.textContent = source;
      srcEl.classList.toggle("hidden", !source);
    }
    if (statsEl) {
      statsEl.classList.toggle("hidden", !showStats);
      if (showStats) {
        const streakEl = document.getElementById("char-stat-streak");
        const totalEl = document.getElementById("char-stat-total");
        const todayEl = document.getElementById("char-stat-today");
        if (streakEl) streakEl.textContent = (state.stats?.streak || 0).toLocaleString();
        if (totalEl) totalEl.textContent = (state.stats?.totalPlanted || 0).toLocaleString();
        if (todayEl) todayEl.textContent = (state.stats?.todayCount || 0).toLocaleString();
      }
    }
  }

  function showNextCharacterSaying() {
    const items = buildVerifiedSayings();
    if (!dialogueOrder.length || dialoguePos >= dialogueOrder.length) {
      dialogueOrder = items.map((_, i) => i);
      for (let i = dialogueOrder.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [dialogueOrder[i], dialogueOrder[j]] = [dialogueOrder[j], dialogueOrder[i]];
      }
      dialoguePos = 0;
    }
    const item = items[dialogueOrder[dialoguePos % dialogueOrder.length]] || items[0];
    dialoguePos += 1;
    applyCharacterDialogue(item);
  }

  function buildRecordAnnouncement() {
    const total = state.stats?.totalPlanted || 0;
    const today = state.stats?.todayCount || 0;

    if (total > 0 && today > 0) {
      return {
        tag: "Your Record",
        text: "MashaAllah! Your Dhikr Garden is blooming today.",
        showStats: true
      };
    }

    if (total > 0) {
      return {
        tag: "Your Record",
        text: "Welcome back! Tap Plant Dhikr below to grow your garden today.",
        showStats: true
      };
    }

    return {
      tag: "Your Record",
      text: "Welcome to your Dhikr Garden! Tap Plant Dhikr below to sow your first tree.",
      showStats: true
    };
  }

  function openCharacterDialogue(customEntry = null) {
    const overlay = document.getElementById("character-dialogue");
    if (!overlay) return;
    const isFemale = (state.character?.gender || "female") === "female";
    const portrait = document.getElementById("char-dialogue-portrait");

    if (portrait) {
      portrait.src = isFemale
        ? global.DhikrAssets.getAssetPath("sister_portrait")
        : global.DhikrAssets.getAssetPath("brother_portrait");
    }

    if (customEntry) {
      applyCharacterDialogue(customEntry);
    } else {
      showNextCharacterSaying();
    }

    farmHome?.pauseCharacter();
    if (!customEntry?.silent) {
      global.DhikrFarmSound.playWaterTap(state.settings?.soundEnabled !== false);
      global.DhikrFarmSound.haptic("light", state.settings?.hapticsEnabled !== false);
    }
    overlay.classList.remove("hidden");
  }

  function announceSessionRecord() {
    if (isPlantingScreenOpen() || anyModalOpen()) return;
    const record = buildRecordAnnouncement();
    openCharacterDialogue({ ...record, silent: true });
  }

  function closeCharacterDialogue() {
    const overlay = document.getElementById("character-dialogue");
    if (!overlay || overlay.classList.contains("hidden")) return;
    overlay.classList.add("hidden");
    farmHome?.resumeCharacter();
  }

  function closeAllModals() {
    closeCharacterDialogue();
    ["plant-modal", "harvest-modal", "salah-modal", "quran-modal", "dua-modal", "settings-modal", "about-modal", "qibla-modal"].forEach(closeModal);
  }

  /* ============ PLANT DHIKR MODAL (PRE-ADDED LIST + CUSTOM) ============ */
  function openPlantModal(startOnNewTab = false) {
    switchPlantTab(startOnNewTab ? "new" : "pick");
    renderDhikrSeedLists();
    openModal("plant-modal");
  }

  function switchPlantTab(tab) {
    const isNew = tab === "new";
    document.getElementById("tab-pick-btn").classList.toggle("active", !isNew);
    document.getElementById("tab-new-btn").classList.toggle("active", isNew);
    document.getElementById("tab-pick-panel").classList.toggle("hidden", isNew);
    document.getElementById("tab-new-panel").classList.toggle("hidden", !isNew);
    if (isNew) {
      document.getElementById("new-dhikr-name")?.focus();
    }
  }

  function getChosenTargetCount(fallback = 33) {
    const val = parseInt(document.getElementById("plant-target-input")?.value, 10);
    return Number.isFinite(val) && val > 0 ? val : fallback;
  }

  function renderDhikrSeedLists() {
    const q = (document.getElementById("dhikr-search")?.value || "").trim().toLowerCase();
    const matches = (d) =>
      !q ||
      d.name.toLowerCase().includes(q) ||
      (d.arabic || "").includes(q) ||
      (d.meaning || "").toLowerCase().includes(q);

    const customList = (state.customDhikrs || []).filter(matches);
    const builtInList = global.DhikrFarmData.DEFAULT_DHIKR.filter(matches);

    const customSection = document.getElementById("custom-dhikr-section");
    const customContainer = document.getElementById("custom-dhikr-list");
    const builtInContainer = document.getElementById("builtin-dhikr-list");

    customSection.classList.toggle("hidden", customList.length === 0);
    customContainer.innerHTML = customList.map((d) => renderSeedCard(d, true)).join("");
    builtInContainer.innerHTML = builtInList.length
      ? builtInList.map((d) => renderSeedCard(d, false)).join("")
      : `<div class="empty-note">No dhikr matched. Click "+ Add New Dhikr" to create your own!</div>`;

    document.querySelectorAll("[data-select-dhikr]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.getAttribute("data-select-dhikr");
        const dhikr = global.DhikrFarmStore.findDhikrById(state, id);
        if (!dhikr) return;
        closeModal("plant-modal");
        beginPlantingSession(dhikr, getChosenTargetCount(dhikr.defaultTarget || 33));
      });
    });

    document.querySelectorAll("[data-delete-dhikr]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.getAttribute("data-delete-dhikr");
        global.DhikrFarmStore.deleteCustomDhikr(state, id);
        renderDhikrSeedLists();
        updateHUD();
        showToast("Custom dhikr removed.");
      });
    });
  }

  function renderSeedCard(d, isCustom) {
    const planted = global.DhikrFarmStore.getDhikrCount(state, d.id);
    const golden = Math.floor(planted / global.DhikrFarmStore.GOLDEN_MILESTONE);
    const sprUrl = global.DhikrPlantingField.getSpriteUrl(`tree_${d.plantStyle || "olive"}`);
    const summaryText = d.meaning && d.desc
      ? `${d.meaning} — ${d.desc}`
      : (d.meaning || d.desc || "");
    return `
      <div class="dhikr-card">
        <div class="dhikr-card-top">
          <img class="dhikr-sprite-preview" src="${sprUrl}" alt="" />
          <div class="dhikr-card-head-text">
            <div class="dhikr-card-title">${escapeHtml(d.name)}</div>
            <div class="dhikr-count-tag">Planted: ${planted}${golden ? ` • <span class="material-symbols-rounded mi mi-star-inline" aria-hidden="true">star</span> ${golden} Golden` : ""}</div>
          </div>
        </div>
        ${d.arabic ? `<div class="dhikr-card-arabic" dir="rtl">${escapeHtml(d.arabic)}</div>` : ""}
        ${summaryText ? `<div class="dhikr-card-meaning">${escapeHtml(summaryText)}</div>` : ""}
        <div class="dhikr-card-foot">
          ${isCustom ? `<button class="sv-btn sv-btn-danger" type="button" data-delete-dhikr="${escapeHtml(d.id)}">Delete</button>` : "<span></span>"}
          <button class="sv-btn sv-btn-green" type="button" data-select-dhikr="${escapeHtml(d.id)}">Start Planting</button>
        </div>
      </div>
    `;
  }

  function initCustomDhikrForm() {
    const speciesBox = document.getElementById("new-dhikr-species");
    const styleInput = document.getElementById("new-dhikr-style");

    speciesBox.innerHTML = global.DhikrFarmData.PLANT_STYLES.map((p, i) => {
      const url = global.DhikrPlantingField.getSpriteUrl(p.sprite);
      return `
        <button type="button" class="species-btn ${i === 0 ? "active" : ""}" data-style="${p.id}" title="${escapeHtml(p.name)}" aria-label="${escapeHtml(p.name)}">
          <img src="${url}" alt="${escapeHtml(p.name)}" />
        </button>
      `;
    }).join("");

    speciesBox.querySelectorAll(".species-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        speciesBox.querySelectorAll(".species-btn").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        styleInput.value = btn.getAttribute("data-style");
      });
    });

    document.getElementById("new-dhikr-form").addEventListener("submit", (ev) => {
      ev.preventDefault();
      const name = document.getElementById("new-dhikr-name").value.trim();
      if (!name) return;

      const target = Math.max(1, Number(document.getElementById("new-dhikr-target").value) || 33);
      const created = global.DhikrFarmStore.addCustomDhikr(state, {
        name,
        arabic: document.getElementById("new-dhikr-arabic").value,
        meaning: document.getElementById("new-dhikr-meaning").value,
        defaultTarget: target,
        plantStyle: styleInput.value || "olive"
      });

      const startNow = document.getElementById("new-dhikr-start-now").checked;
      ev.target.reset();
      document.getElementById("new-dhikr-target").value = "33";
      document.getElementById("new-dhikr-start-now").checked = true;

      if (startNow) {
        closeModal("plant-modal");
        beginPlantingSession(created, target);
        showToast(`Created "${created.name}" — tap to plant!`);
      } else {
        switchPlantTab("pick");
        renderDhikrSeedLists();
        showToast(`Saved "${created.name}" to your dhikr list.`);
      }
    });
  }

  /* ============ 1-BY-1 PLANTING SESSION & HARVEST ============ */
  function syncPlantingChromeForMode() {
    const isAdhkar = Boolean(adhkarPlantContext);
    const hotbar = document.querySelector(".planting-bottom-bar .sv-hotbar");
    const switchBtn = document.getElementById("plant-switch-btn");
    const backIcon = document.getElementById("plant-back-farm-icon");
    const backLabel = document.getElementById("plant-back-farm-label");
    if (hotbar) hotbar.classList.toggle("is-adhkar-mode", isAdhkar);
    if (switchBtn) switchBtn.classList.toggle("hidden", isAdhkar);
    if (backIcon) backIcon.textContent = isAdhkar ? "arrow_back" : "cottage";
    if (backLabel) backLabel.textContent = isAdhkar ? "Back to Adhkar" : "Back to Home";
  }

  function resolveAdhkarStepDhikr(step) {
    const existing = step.dhikrId ? global.DhikrFarmStore.findDhikrById(state, step.dhikrId) : null;
    if (existing) {
      return {
        ...existing,
        name: step.name || existing.name,
        arabic: step.arabic || existing.arabic,
        meaning: step.meaning || existing.meaning,
        plantStyle: step.plantStyle || existing.plantStyle
      };
    }
    return {
      id: step.dhikrId || `adhkar-${Date.now()}`,
      name: step.name || "DHIKR",
      arabic: step.arabic || "",
      meaning: step.meaning || "",
      desc: "",
      defaultTarget: step.count || 33,
      plantStyle: step.plantStyle || "olive",
      transient: true
    };
  }

  function startCurrentAdhkarStep() {
    if (!adhkarPlantContext) return;
    clearTimeout(adhkarTransitionTimer);
    adhkarTransitionTimer = null;
    const { categoryTitle, steps, stepIndex } = adhkarPlantContext;
    const step = steps[stepIndex];
    if (!step) return;
    const dhikr = resolveAdhkarStepDhikr(step);
    const totalSteps = steps.length;
    const hasMoreSteps = stepIndex + 1 < totalSteps;
    const contextLabel =
      totalSteps > 1
        ? `${categoryTitle} • Step ${stepIndex + 1} of ${totalSteps}`
        : categoryTitle;
    adhkarPlantContext.stepPlanted = 0;
    adhkarPlantContext.transitioning = false;
    // Brief grace guard on subsequent steps so a lingering thumb tap from the previous step
    // cannot accidentally consume a short next step (e.g. the final 1x Tahlil of Tasbih Fatimah)
    adhkarPlantContext.stepReadyAt = stepIndex > 0 ? Date.now() + 450 : 0;
    syncPlantingChromeForMode();
    global.DhikrFarmSound.playPlantSeed(state.settings.soundEnabled !== false);
    global.DhikrPlantingField.startSession(dhikr, step.target, {
      contextLabel,
      doneButtonLabel: hasMoreSteps ? "Next Dhikr..." : "Done!"
    });
    showScreen("planting-view");
  }

  function exitAdhkarPlantingToList(completed = false) {
    clearTimeout(adhkarTransitionTimer);
    adhkarTransitionTimer = null;
    const ctx = adhkarPlantContext;
    adhkarPlantContext = null;
    global.DhikrPlantingField.stopSession();
    syncPlantingChromeForMode();
    showScreen("farm-home-view");
    if (!ctx) return;
    const modal = document.getElementById("dua-modal");
    if (modal) modal.classList.remove("hidden");
    global.DhikrFarmDua?.returnFromPlanting?.(ctx.categoryId, ctx.itemId, completed, ctx.itemTitle);
  }

  function beginAdhkarPlantingSession(config) {
    if (!config || !Array.isArray(config.steps) || !config.steps.length) return;
    clearTimeout(adhkarTransitionTimer);
    adhkarTransitionTimer = null;
    closeModal("dua-modal");
    adhkarPlantContext = {
      categoryId: config.categoryId,
      categoryTitle: config.categoryTitle || "Adhkar",
      itemId: config.itemId,
      itemTitle: config.itemTitle || "Dhikr",
      itemTarget: Math.max(1, Number(config.itemTarget) || 1),
      baseItemCount: Math.max(0, Number(config.baseItemCount) || 0),
      steps: config.steps.map((s) => ({
        ...s,
        target: Math.max(1, Number(s.target ?? s.count) || 1)
      })),
      stepIndex: 0,
      stepPlanted: 0,
      transitioning: false
    };
    startCurrentAdhkarStep();
  }

  function beginPlantingSession(dhikr, targetCount) {
    clearTimeout(adhkarTransitionTimer);
    adhkarTransitionTimer = null;
    adhkarPlantContext = null;
    syncPlantingChromeForMode();
    global.DhikrFarmSound.playPlantSeed(state.settings.soundEnabled !== false);
    global.DhikrPlantingField.startSession(dhikr, targetCount, { contextLabel: "" });
    showScreen("planting-view");
  }

  function triggerOnePlant(clientX = null, clientY = null) {
    // Ignore rapid stray taps while transitioning between steps or just as a new step appears
    if (adhkarPlantContext?.transitioning) return;
    if (adhkarPlantContext?.stepReadyAt && Date.now() < adhkarPlantContext.stepReadyAt) return;

    global.DhikrPlantingField.handlePlantTap(state, clientX, clientY, {
      onPlanted(res) {
        updateHUD();
        if (adhkarPlantContext) {
          adhkarPlantContext.stepPlanted += 1;
          const curStep = adhkarPlantContext.steps[adhkarPlantContext.stepIndex];
          if (curStep?.syncItemCount) {
            const nextCount = Math.min(
              adhkarPlantContext.itemTarget,
              adhkarPlantContext.baseItemCount + adhkarPlantContext.stepPlanted
            );
            global.DhikrFarmDua?.syncAdhkarItemCount?.(adhkarPlantContext.itemId, nextCount);
          }
          if (curStep && adhkarPlantContext.stepPlanted >= curStep.target) {
            adhkarPlantContext.transitioning = true;
          }
        }
        if (res.goldenUnlocked) {
          showToast(`Golden Tree bloomed at ${res.dhikrTotal} trees!`);
        }
      },
      onComplete(sess) {
        if (adhkarPlantContext) {
          const nextIdx = adhkarPlantContext.stepIndex + 1;
          if (nextIdx < adhkarPlantContext.steps.length) {
            adhkarPlantContext.stepIndex = nextIdx;
            const nextStep = adhkarPlantContext.steps[nextIdx];
            const nextDhikr = resolveAdhkarStepDhikr(nextStep);
            showToast(
              `Step ${nextIdx + 1} of ${adhkarPlantContext.steps.length}: ${nextDhikr.name} (${nextStep.target}×)`
            );
            adhkarTransitionTimer = setTimeout(() => {
              if (adhkarPlantContext && adhkarPlantContext.stepIndex === nextIdx) {
                startCurrentAdhkarStep();
              }
            }, 260);
          } else {
            exitAdhkarPlantingToList(true);
          }
          return;
        }
        showHarvestModal(sess);
      },
      onGoalReopen(sess) {
        // Never exit Adhkar planting on an extra tap — step progression is strictly driven by onComplete
        if (adhkarPlantContext) return;
        showHarvestModal(sess);
      }
    });
  }

  function showHarvestModal(sess) {
    const d = sess.dhikr;
    document.getElementById("harvest-name").textContent = d.name;
    const ar = document.getElementById("harvest-arabic");
    ar.textContent = d.arabic || "";
    ar.classList.toggle("hidden", !d.arabic);

    const mn = document.getElementById("harvest-meaning");
    mn.textContent = d.meaning || d.desc || "May Allah accept your remembrance and fill your heart with peace.";

    document.getElementById("harvest-stats").textContent =
      `Planted this session: ${sess.count} • Total for this dhikr: ${sess.dhikrTotal}`;
    const defAdd = String(d.defaultTarget || 33);
    document.getElementById("harvest-add-input").value = defAdd;
    document.querySelectorAll("[data-harvest-add]").forEach((btn) => {
      btn.classList.toggle("active", btn.getAttribute("data-harvest-add") === defAdd);
    });

    openModal("harvest-modal");
  }

  /* ============ SETTINGS & BACKUP ============ */
  function initSettingsUI() {
    const genderEl = document.getElementById("setting-gender");
    const soundEl = document.getElementById("setting-sound");
    const hapticsEl = document.getElementById("setting-haptics");
    const skyEl = document.getElementById("setting-sky");

    const syncSettingsControls = () => {
      if (genderEl) genderEl.value = state.character?.gender || "female";
      soundEl.checked = state.settings.soundEnabled !== false;
      if (hapticsEl) hapticsEl.checked = state.settings.hapticsEnabled !== false;
      skyEl.value = state.settings.skyMode || "auto";
    };

    if (genderEl) {
      genderEl.addEventListener("change", () => {
        state.character.gender = genderEl.value;
        state.character.chosen = true;
        global.DhikrFarmStore.saveState(state);
        showToast(genderEl.value === "female" ? "Switched to Sister (Hijab)" : "Switched to Brother (Kufi)");
      });
    }

    syncSettingsControls();

    soundEl.addEventListener("change", () => {
      state.settings.soundEnabled = soundEl.checked;
      global.DhikrFarmStore.saveState(state);
    });

    hapticsEl?.addEventListener("change", () => {
      state.settings.hapticsEnabled = hapticsEl.checked;
      global.DhikrFarmStore.saveState(state);
      if (hapticsEl.checked) global.DhikrFarmSound.haptic("tap", true);
    });

    skyEl.addEventListener("change", () => {
      state.settings.skyMode = skyEl.value;
      global.DhikrFarmStore.saveState(state);
    });

    document.getElementById("btn-open-about")?.addEventListener("click", () => {
      global.DhikrFarmSound?.haptic("light", state.settings?.hapticsEnabled !== false);
      closeModal("settings-modal");
      openModal("about-modal");
    });

    document.getElementById("btn-export-json").addEventListener("click", () => {
      const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `dhikr-farm-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      showToast("Farm backup downloaded.");
    });

    document.getElementById("input-import-json").addEventListener("change", (ev) => {
      const file = ev.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(String(reader.result || "{}"));
          if (!parsed || typeof parsed !== "object") throw new Error("Invalid file");
          localStorage.setItem(global.DhikrFarmStore.STORAGE_KEY, JSON.stringify(parsed));
          state = global.DhikrFarmStore.loadState();
          farmHome.setState(state);
          global.DhikrFarmQuran.setState(state);
          global.DhikrFarmDua?.setState(state);
          global.DhikrFarmSalah.setState(state);
          syncSettingsControls();
          updateHUD();
          closeModal("settings-modal");
          showToast("Farm backup restored!");
        } catch {
          showToast("Could not import that backup file.");
        }
      };
      reader.readAsText(file);
      ev.target.value = "";
    });

    document.getElementById("btn-reset-farm").addEventListener("click", () => {
      if (!window.confirm("Reset all planted trees, streaks, and custom dhikrs saved in this browser?")) return;
      try {
        localStorage.removeItem(global.DhikrFarmStore.STORAGE_KEY);
      } catch (_) {}
      state = global.DhikrFarmStore.loadState();
      farmHome.setState(state);
      global.DhikrFarmQuran.setState(state);
      global.DhikrFarmDua?.setState(state);
      global.DhikrFarmSalah.setState(state);
      syncSettingsControls();
      clearTimeout(adhkarTransitionTimer);
      adhkarTransitionTimer = null;
      adhkarPlantContext = null;
      syncPlantingChromeForMode();
      global.DhikrPlantingField.stopSession();
      showScreen("farm-home-view");
      updateHUD();
      closeModal("settings-modal");
      showToast("Farm reset.");
    });
  }

  /* ============ BOOTSTRAP ============ */
  function init() {
    state = global.DhikrFarmStore.loadState();

    // Populate Welcome modal character previews from unified hand-inked sprite renderer
    const fPrev = document.getElementById("preview-gender-female");
    const mPrev = document.getElementById("preview-gender-male");
    if (fPrev) fPrev.src = global.DhikrAssets.getAssetPath("farmer_female_down");
    if (mPrev) mPrev.src = global.DhikrAssets.getAssetPath("farmer_male_down");

    // Initialize Autonomous Mobile-First Arabian Farm Home Canvas
    const homeCanvas = document.getElementById("farm-home-canvas");
    farmHome = new global.StardewFarmHome(homeCanvas, {
      onCharacterClick: () => openCharacterDialogue(),
      onFieldClick: () => farmHome.goToDestination("grove", "Planting!", () => openPlantModal(false)),
      onFarmhouseClick: () => farmHome.goToDestination("cottage", "Salah Times", () => openModal("salah-modal")),
      onDuaClick: () => farmHome.goToDestination("dua", "Dua & Adhkar", () => openModal("dua-modal")),
      onQuranClick: () => farmHome.goToDestination("quran", "Quran", () => openModal("quran-modal")),
      onQiblaClick: () => {
        global.DhikrFarmSound?.haptic("light", state.settings?.hapticsEnabled !== false);
        openModal("qibla-modal");
      }
    });
    farmHome.setState(state);

    // Character tap dialogue (uses sister_portrait.png / brother_portrait.png + Continue)
    const charOverlay = document.getElementById("character-dialogue");
    document.getElementById("char-dialogue-continue")?.addEventListener("click", closeCharacterDialogue);
    charOverlay?.addEventListener("click", (ev) => {
      if (ev.target === charOverlay) closeCharacterDialogue();
    });

    // Hotbar & HUD bindings — character walks smoothly to each destination before opening!
    const tapHaptic = () => global.DhikrFarmSound.haptic("light", state.settings?.hapticsEnabled !== false);
    document.getElementById("dock-plant").addEventListener("click", () => {
      tapHaptic();
      farmHome.goToDestination("grove", "Planting!", () => openPlantModal(false));
    });
    document.getElementById("dock-salah").addEventListener("click", () => {
      tapHaptic();
      farmHome.goToDestination("cottage", "Salah Times", () => openModal("salah-modal"));
    });
    document.getElementById("hud-salah-btn").addEventListener("click", () => {
      tapHaptic();
      farmHome.goToDestination("cottage", "Salah Times", () => openModal("salah-modal"));
    });
    document.getElementById("dock-quran").addEventListener("click", () => {
      tapHaptic();
      farmHome.goToDestination("quran", "Quran", () => openModal("quran-modal"));
    });
    document.getElementById("btn-dua-reminders")?.addEventListener("click", () => {
      tapHaptic();
      openModal("dua-modal");
    });
    document.getElementById("btn-settings").addEventListener("click", () => {
      tapHaptic();
      openModal("settings-modal");
    });

    // Planting field interactions (tap anywhere on field OR press Plant +1 button OR Spacebar!)
    const plantingScrollEl = document.getElementById("planting-scroll");
    plantingScrollEl.addEventListener("selectstart", (ev) => ev.preventDefault());
    plantingScrollEl.addEventListener("click", (ev) => {
      window.getSelection?.()?.removeAllRanges?.();
      triggerOnePlant(ev.clientX, ev.clientY);
    });
    document.getElementById("plant-tap-btn").addEventListener("click", () => triggerOnePlant());
    document.getElementById("plant-switch-btn").addEventListener("click", () => openPlantModal(false));
    document.getElementById("plant-back-farm-btn").addEventListener("click", () => {
      if (adhkarPlantContext) {
        exitAdhkarPlantingToList(false);
        return;
      }
      global.DhikrPlantingField.stopSession();
      showScreen("farm-home-view");
    });

    // Harvest / Goal Reached modal actions (quick +10/+33/+99 chips, custom Add More, or Change Dhikr)
    document.querySelectorAll("[data-harvest-add]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const add = parseInt(btn.getAttribute("data-harvest-add"), 10) || 33;
        document.querySelectorAll("[data-harvest-add]").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        const inp = document.getElementById("harvest-add-input");
        if (inp) inp.value = String(add);
        closeModal("harvest-modal");
        global.DhikrPlantingField.extendSession(add);
      });
    });
    document.getElementById("harvest-more-btn").addEventListener("click", () => {
      const add = parseInt(document.getElementById("harvest-add-input").value, 10) || 33;
      closeModal("harvest-modal");
      global.DhikrPlantingField.extendSession(add);
    });
    document.getElementById("harvest-new-btn").addEventListener("click", () => {
      closeModal("harvest-modal");
      openPlantModal(false);
    });
    document.getElementById("harvest-farm-btn").addEventListener("click", () => {
      closeModal("harvest-modal");
      global.DhikrPlantingField.stopSession();
      showScreen("farm-home-view");
    });

    // Plant modal tabs & target presets
    document.getElementById("tab-pick-btn").addEventListener("click", () => switchPlantTab("pick"));
    document.getElementById("tab-new-btn").addEventListener("click", () => switchPlantTab("new"));
    document.getElementById("cancel-new-dhikr").addEventListener("click", () => switchPlantTab("pick"));
    document.getElementById("dhikr-search").addEventListener("input", renderDhikrSeedLists);

    document.querySelectorAll("[data-target-preset]").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.querySelectorAll("[data-target-preset]").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        document.getElementById("plant-target-input").value = btn.getAttribute("data-target-preset");
      });
    });

    // Close modals
    document.querySelectorAll("[data-close-modal]").forEach((btn) => {
      btn.addEventListener("click", () => closeModal(btn.getAttribute("data-close-modal")));
    });
    document.querySelectorAll(".modal-backdrop").forEach((backdrop) => {
      backdrop.addEventListener("click", (ev) => {
        if (ev.target === backdrop && backdrop.id !== "welcome-modal") {
          closeModal(backdrop.id);
        }
      });
    });

    // Keyboard shortcuts (Space plants 1 tree in Planting View; Escape closes modals)
    window.addEventListener("keydown", (ev) => {
      const tag = document.activeElement?.tagName;
      const inInput = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
      if (ev.key === "Escape") {
        if (adhkarPlantContext && isPlantingScreenOpen()) {
          exitAdhkarPlantingToList(false);
          return;
        }
        if (global.DhikrFarmQuran?.closeBookmarksIfOpen?.()) {
          return;
        }
        if (global.DhikrFarmDua?.closeDetailIfOpen?.()) {
          return;
        }
        closeAllModals();
        return;
      }
      if (ev.code === "Space" && !ev.repeat && !inInput && isPlantingScreenOpen() && !anyModalOpen()) {
        ev.preventDefault();
        triggerOnePlant();
      }
    });

    initCustomDhikrForm();
    initSettingsUI();
    initWelcomeModal();
    initPWA();
    global.DhikrFarmSalah.initSalahUI(state);
    global.DhikrFarmQuran.initQuranUI(state);
    global.DhikrFarmDua?.initDuaUI(state);
    updateHUD();

    // Handle deep links from Push Notifications (e.g., #open=dua:morning or SW postMessage)
    const handleOpenTarget = (raw) => {
      if (!raw) return;
      clearTimeout(adhkarTransitionTimer);
      adhkarTransitionTimer = null;
      if (adhkarPlantContext || isPlantingScreenOpen()) {
        adhkarPlantContext = null;
        global.DhikrPlantingField.stopSession();
        syncPlantingChromeForMode();
        showScreen("farm-home-view");
      }
      closeAllModals();
      if (raw === "salah") {
        openModal("salah-modal");
      } else if (raw === "dua") {
        openModal("dua-modal");
      } else if (raw.startsWith("dua:")) {
        const cat = raw.slice(4);
        document.getElementById("dua-modal")?.classList.remove("hidden");
        global.DhikrFarmDua?.onOpen(cat);
      }
    };

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.addEventListener("message", (ev) => {
        if (ev.data?.type === "DHIKR_OPEN" && ev.data.open) {
          handleOpenTarget(ev.data.open);
        }
      });
    }

    const hashOpen = window.location.hash.match(/^#open=(.+)$/);
    if (hashOpen) {
      const target = decodeURIComponent(hashOpen[1]);
      try { history.replaceState(null, "", window.location.pathname + window.location.search); } catch (_) {}
      setTimeout(() => handleOpenTarget(target), 220);
    } else if (!state.character?.chosen && window.location.hash !== "#home") {
      openModal("welcome-modal");
    } else {
      setTimeout(() => announceSessionRecord(), 360);
    }

    // Re-show record prompt when returning to an installed PWA after >= 5 min away or on a new day
    let hiddenAt = 0;
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") {
        hiddenAt = Date.now();
        return;
      }
      if (!hiddenAt || !state.character?.chosen) return;
      const awayMs = Date.now() - hiddenAt;
      hiddenAt = 0;
      const dayChanged = state.stats?.todayDate !== todayKey();
      if (dayChanged) {
        state = global.DhikrFarmStore.loadState();
        farmHome.setState(state);
        global.DhikrFarmQuran.setState(state);
        global.DhikrFarmDua?.setState?.(state);
        global.DhikrFarmSalah.setState(state);
        updateHUD();
      }
      const charOverlayEl = document.getElementById("character-dialogue");
      const alreadyOpen = charOverlayEl && !charOverlayEl.classList.contains("hidden");
      if ((awayMs >= 5 * 60 * 1000 || dayChanged) && !alreadyOpen) {
        announceSessionRecord();
      }
    });

    // Pre-fetch next Salah time & 1-slot daily Ayah/Hadith reminder (overwritten each day, zero growth)
    global.DhikrFarmSalah.loadSalah(state)
      .then(() => global.DhikrFarmDua?.setState?.(state))
      .catch(() => {});
    refreshDailyReminders().catch(() => {});
  }

  function initWelcomeModal() {
    // First-session gender cards
    let picked = state.character?.gender || "female";
    const cards = document.querySelectorAll("[data-pick-gender]");
    const syncCards = () => {
      cards.forEach((btn) => {
        btn.classList.toggle("active", btn.getAttribute("data-pick-gender") === picked);
      });
    };
    syncCards();

    cards.forEach((btn) => {
      btn.addEventListener("click", () => {
        picked = btn.getAttribute("data-pick-gender") || "female";
        state.character.gender = picked;
        syncCards();
      });
    });

    document.getElementById("welcome-start-btn")?.addEventListener("click", () => {
      state.character.gender = picked;
      state.character.chosen = true;
      global.DhikrFarmStore.saveState(state);
      const genderSelect = document.getElementById("setting-gender");
      if (genderSelect) genderSelect.value = picked;
      closeModal("welcome-modal");
      setTimeout(() => announceSessionRecord(), 240);
    });
  }

  /* ============ INSTALLABLE PWA & OFFLINE SERVICE WORKER ============ */
  function initPWA() {
    const installBtn = document.getElementById("btn-install-pwa");
    const statusHint = document.getElementById("pwa-status-hint");
    let deferredPrompt = null;

    const isStandalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      window.navigator.standalone === true;
    const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) && !window.MSStream;
    const canRegisterSW =
      "serviceWorker" in navigator &&
      (location.protocol === "https:" ||
        location.hostname === "localhost" ||
        location.hostname === "127.0.0.1");

    if (canRegisterSW) {
      navigator.serviceWorker
        .register("./sw.js")
        .then((reg) => {
          reg.update?.().catch(() => {});
          if (statusHint && !deferredPrompt && !isStandalone) {
            statusHint.textContent = isIOS
              ? "Offline ready — tap Safari Share then Add to Home Screen"
              : "Offline ready — you can install from your browser menu";
          }
        })
        .catch(() => {});
    } else if (statusHint && location.protocol === "file:") {
      statusHint.textContent = "Serve over HTTPS or localhost to enable offline install";
    }

    if (isStandalone && statusHint) {
      statusHint.textContent = "Installed on your device and ready offline";
    }

    window.addEventListener("beforeinstallprompt", (ev) => {
      ev.preventDefault();
      deferredPrompt = ev;
      installBtn?.classList.remove("hidden");
      if (statusHint) {
        statusHint.textContent = "Install Dhikr Farm on your device for instant offline access";
      }
    });

    installBtn?.addEventListener("click", async () => {
      if (!deferredPrompt) return;
      deferredPrompt.prompt();
      try {
        const choice = await deferredPrompt.userChoice;
        if (choice?.outcome === "accepted") {
          showToast("Dhikr Farm installed!");
        }
      } catch (_) {}
      deferredPrompt = null;
      installBtn.classList.add("hidden");
    });

    window.addEventListener("appinstalled", () => {
      deferredPrompt = null;
      installBtn?.classList.add("hidden");
      if (statusHint) statusHint.textContent = "Installed on your device and ready offline";
    });
  }

  global.DhikrFarmApp = {
    beginAdhkarPlantingSession
  };

  document.addEventListener("DOMContentLoaded", init);
})(window);
