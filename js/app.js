/* Dhikr Farm — App Controller (Cozy Stardew Farm Home + True 1-by-1 Planting) */
(function (global) {
  let state = null;
  let farmHome = null;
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

  function updatePlantStatsStrip() {
    const t = document.getElementById("log-total");
    const td = document.getElementById("log-today");
    const st = document.getElementById("log-streak");
    const bs = document.getElementById("log-best");
    if (t) t.textContent = String(state.stats.totalPlanted || 0);
    if (td) td.textContent = String(state.stats.todayCount || 0);
    if (st) st.textContent = `${state.stats.streak || 0}d`;
    if (bs) bs.textContent = `${state.stats.bestStreak || 0}d`;
  }

  /* ============ MODALS ============ */
  function openModal(id) {
    document.getElementById(id)?.classList.remove("hidden");
    if (id === "quran-modal") global.DhikrFarmQuran.onOpen();
    if (id === "salah-modal") global.DhikrFarmSalah.loadSalah(state);
    if (id === "qibla-modal") global.DhikrFarmSalah.openQiblaModal?.();
    if (id === "plant-modal") updatePlantStatsStrip();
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

    items.push(
      // Prayer Reminder (live when Salah times loaded!)
      {
        tag: "Prayer Reminder",
        text: hasLiveSalah
          ? `Next prayer: ${nextSalahText}. Making wudu a little early brings calm and focus to your Salah.`
          : "Guard your five daily prayers—Salah is the cool comfort of the eyes and the first deed asked about on the Day of Judgment."
      },
      // Short Verified Sunnah
      {
        tag: "Sunnah",
        text: "Say 'Bismillah' before eating, eat with your right hand, and eat from what is closest to you. (Sahih al-Bukhari 5376)"
      },
      {
        tag: "Sunnah",
        text: "Smiling at your brother or sister is an act of charity (Sadaqah). (Jami' at-Tirmidhi 1956)"
      },
      {
        tag: "Sunnah",
        text: "Say 'Alhamdulillah' after eating or drinking—Allah is pleased with the servant who praises Him for every meal. (Sahih Muslim 2734)"
      },
      {
        tag: "Sunnah",
        text: "Spread the greeting of peace—Assalamu Alaikum—to those you know and those you do not know. (Sahih al-Bukhari 12)"
      },
      {
        tag: "Sunnah",
        text: "Recite Ayat al-Kursi before going to sleep—a guardian from Allah will protect you through the night. (Sahih al-Bukhari 2311)"
      },
      {
        tag: "Sunnah",
        text: "Start daily actions like wearing shoes, combing hair, and purifying yourself with the right side. (Sahih al-Bukhari 168)"
      },
      // 5 Pillars of Islam (Sahih al-Bukhari 8)
      {
        tag: "5 Pillars of Islam",
        text: "Pillar 1 — Shahadah: Testifying that there is no deity worthy of worship except Allah, and Muhammad (peace be upon him) is His Messenger."
      },
      {
        tag: "5 Pillars of Islam",
        text: "Pillar 2 — Salah: Establishing the five daily prayers (Fajr, Dhuhr, Asr, Maghrib, and Isha) at their appointed times."
      },
      {
        tag: "5 Pillars of Islam",
        text: "Pillar 3 — Zakah: Giving obligatory charity from eligible wealth to purify it and support those in need."
      },
      {
        tag: "5 Pillars of Islam",
        text: "Pillar 4 — Sawm: Fasting the blessed month of Ramadan from dawn (Fajr) until sunset (Maghrib)."
      },
      {
        tag: "5 Pillars of Islam",
        text: "Pillar 5 — Hajj: Making the pilgrimage to the Sacred House (Ka'bah) in Makkah once in a lifetime if able."
      },
      // Verified "Did You Know?"
      {
        tag: "Did You Know?",
        text: "The Quran has 114 surahs. The longest is Surah Al-Baqarah (286 ayahs) and the shortest is Surah Al-Kawthar (3 ayahs)."
      },
      {
        tag: "Did You Know?",
        text: "Every surah in the Quran begins with 'Bismillahir-Rahmanir-Rahim' except Surah At-Tawbah (Surah 9)."
      },
      {
        tag: "Did You Know?",
        text: "The very first word revealed to Prophet Muhammad (peace be upon him) in Cave Hira was 'Iqra' — 'Read!' (Surah Al-'Alaq 96:1)."
      },
      {
        tag: "Did You Know?",
        text: "'SubhanAllahi wa bihamdihi, SubhanAllahil-'Azim' is light on the tongue, heavy on the Scale, and beloved to Allah. (Sahih al-Bukhari 6406)"
      },
      {
        tag: "Did You Know?",
        text: "Whoever says 'SubhanAllahi wa bihamdihi' 100 times in a day has their minor sins forgiven, even if like sea foam. (Sahih al-Bukhari 6405)"
      },
      {
        tag: "Did You Know?",
        text: "Reciting even one letter of the Quran earns a good deed, and each good deed is multiplied tenfold. (Jami' at-Tirmidhi 2910)"
      },
      // Gentle Reminders
      {
        tag: "Reminder",
        text: "\"Verily, in the remembrance of Allah do hearts find rest.\" — Surah Ar-Ra'd (13:28)"
      },
      {
        tag: "Reminder",
        text: "The most beloved deeds to Allah are those done consistently, even if they are small. (Sahih al-Bukhari 6464)"
      },
      {
        tag: "Reminder",
        text: "Whoever says 'SubhanAllahi al-'Azim wa bihamdihi' has a date palm planted for them in Paradise. (Jami' at-Tirmidhi 3464)"
      },
      {
        tag: "Garden Update",
        text: total > 0
          ? `MashAllah! You have planted ${total} remembrance tree${total === 1 ? "" : "s"} so far${today ? ` (${today} today)` : ""}. May Allah accept every one.`
          : "Welcome to your peaceful Dhikr Garden! Tap Plant Dhikr below to sow your first tree of remembrance."
      }
    );
    return items;
  }

  function showNextCharacterSaying() {
    const items = buildVerifiedSayings();
    if (!dialogueOrder.length || dialoguePos >= dialogueOrder.length) {
      dialogueOrder = items.map((_, i) => i);
      // Light Fisher-Yates shuffle so every visit feels fresh without repeats
      for (let i = dialogueOrder.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [dialogueOrder[i], dialogueOrder[j]] = [dialogueOrder[j], dialogueOrder[i]];
      }
      dialoguePos = 0;
    }
    const item = items[dialogueOrder[dialoguePos % dialogueOrder.length]] || items[0];
    dialoguePos += 1;

    const tagEl = document.getElementById("char-dialogue-tag");
    const nameEl = document.getElementById("char-dialogue-name");
    const textEl = document.getElementById("char-dialogue-text");
    if (nameEl) nameEl.textContent = "Assalamu Alaikum!";
    if (tagEl) tagEl.textContent = item.tag;
    if (textEl) textEl.textContent = item.text;
  }

  function buildRecordAnnouncement() {
    const total = state.stats?.totalPlanted || 0;
    const today = state.stats?.todayCount || 0;
    const streak = state.stats?.streak || 0;
    const bestStreak = state.stats?.bestStreak || 0;

    let topName = "";
    let topCount = 0;
    const allDhikrs = global.DhikrFarmStore.getAllDhikrs(state);
    for (const d of allDhikrs) {
      const c = global.DhikrFarmStore.getDhikrCount(state, d.id);
      if (c > topCount) {
        topCount = c;
        topName = d.name;
      }
    }

    if (total > 0) {
      const topNote = topName ? ` Most planted: ${topName} (${topCount.toLocaleString()}).` : "";
      return {
        tag: "Your Record",
        text: `Welcome back! You have planted ${total.toLocaleString()} tree${total === 1 ? "" : "s"} in total (${today.toLocaleString()} today), with a ${streak}-day streak and a best streak of ${bestStreak} day${bestStreak === 1 ? "" : "s"}.${topNote}`
      };
    }

    return {
      tag: "Your Record",
      text: "Welcome to your Dhikr Garden! Your record starts today at 0 trees — tap Plant Dhikr below to sow your very first tree of remembrance."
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
      const tagEl = document.getElementById("char-dialogue-tag");
      const nameEl = document.getElementById("char-dialogue-name");
      const textEl = document.getElementById("char-dialogue-text");
      if (nameEl) nameEl.textContent = "Assalamu Alaikum!";
      if (tagEl) tagEl.textContent = customEntry.tag || "Your Record";
      if (textEl) textEl.textContent = customEntry.text || "";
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
    ["plant-modal", "harvest-modal", "salah-modal", "quran-modal", "settings-modal", "about-modal", "qibla-modal"].forEach(closeModal);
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
  function beginPlantingSession(dhikr, targetCount) {
    global.DhikrFarmSound.playPlantSeed(state.settings.soundEnabled !== false);
    global.DhikrPlantingField.startSession(dhikr, targetCount);
    showScreen("planting-view");
  }

  function triggerOnePlant(clientX = null, clientY = null) {
    global.DhikrPlantingField.handlePlantTap(state, clientX, clientY, {
      onPlanted(res) {
        updateHUD();
        if (res.goldenUnlocked) {
          showToast(`Golden Tree bloomed at ${res.dhikrTotal} trees!`);
        }
      },
      onComplete(sess) {
        showHarvestModal(sess);
      },
      onGoalReopen(sess) {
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
      global.DhikrFarmSalah.setState(state);
      syncSettingsControls();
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
      onAboutClick: () => farmHome.goToDestination("about", "About", () => openModal("about-modal")),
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
        if (global.DhikrFarmQuran?.closeBookmarksIfOpen?.()) {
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
    updateHUD();

    // Show First-Session Character Picker if user hasn't chosen yet; otherwise announce session record right away!
    if (!state.character?.chosen && window.location.hash !== "#home") {
      openModal("welcome-modal");
    } else {
      setTimeout(() => announceSessionRecord(), 360);
    }

    // Pre-fetch next Salah time & 1-slot daily Ayah/Hadith reminder (overwritten each day, zero growth)
    global.DhikrFarmSalah.loadSalah(state).catch(() => {});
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

  document.addEventListener("DOMContentLoaded", init);
})(window);
