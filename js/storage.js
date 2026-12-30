/* Dhikr Farm — Browser localStorage Persistence for 1-by-1 Tree Planting */
(function (global) {
  const STORAGE_KEY = "dhikrFarmCozy_v1";
  const GOLDEN_MILESTONE = 100; // Every 100 trees of a dhikr spawns a Golden Tree on the farm!

  function todayStr() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }

  function yesterdayStr(baseStr) {
    const [y, m, d] = baseStr.split("-").map(Number);
    const dt = new Date(y, m - 1, d);
    dt.setDate(dt.getDate() - 1);
    return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
  }

  function createDefaultState() {
    return {
      version: 1,
      customDhikrs: [],
      // Total planted trees per dhikrId: { "builtin-subhanallah": 33, ... }
      plantedCounts: {},
      stats: {
        totalPlanted: 0,
        todayCount: 0,
        todayDate: todayStr(),
        streak: 0,
        bestStreak: 0,
        lastActiveDate: null
      },
      settings: {
        soundEnabled: true,
        hapticsEnabled: true,
        skyMode: "auto" // auto | dawn | day | sunset | night
      },
      character: {
        gender: "female", // female (hijab) | male (kufi)
        chosen: false
      },
      salah: {
        mode: "auto",
        city: "Manila",
        country: "Philippines",
        method: 3,
        alarms: {
          enabled: false,
          offsetMins: 0,
          Fajr: true,
          Dhuhr: true,
          Asr: true,
          Maghrib: true,
          Isha: true
        }
      },
      quran: {
        bookmarks: [],
        reciter: "ar.husary",
        translation: "en.itani",
        mode: "arabic",
        flow: "auto-next",
        viewMode: "read",
        speed: 1
      },
      dua: {
        date: todayStr(),
        salahSlot: null,
        counts: {},
        completedDays: 0,
        lastCompletedDate: null
      }
    };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return createDefaultState();
      const parsed = JSON.parse(raw);
      const base = createDefaultState();
      const merged = {
        ...base,
        ...parsed,
        customDhikrs: Array.isArray(parsed.customDhikrs) ? parsed.customDhikrs : [],
        plantedCounts: parsed.plantedCounts && typeof parsed.plantedCounts === "object" ? parsed.plantedCounts : {},
        stats: { ...base.stats, ...(parsed.stats || {}) },
        settings: { ...base.settings, ...(parsed.settings || {}) },
        character: { ...base.character, ...(parsed.character || {}) },
        salah: {
          ...base.salah,
          ...(parsed.salah || {}),
          alarms: { ...base.salah.alarms, ...(parsed.salah?.alarms || {}) }
        },
        quran: {
          ...base.quran,
          ...(parsed.quran || {})
        },
        dua: {
          ...base.dua,
          ...(parsed.dua || {}),
          counts: parsed.dua?.counts && typeof parsed.dua.counts === "object" ? { ...parsed.dua.counts } : {}
        }
      };
      delete merged.farmTrees;

      // Migrate removed Mishary reciter cleanly to Mahmoud Khalil Al-Husary
      if (!merged.quran.reciter || merged.quran.reciter === "ar.alafasy") {
        merged.quran.reciter = "ar.husary";
      }
      // Migrate removed translations cleanly to Clear Qur'an (Talal Itani)
      const validTranslations = new Set(["en.itani", "en.sahih", "en.yusufali", "en.pickthall"]);
      if (!validTranslations.has(merged.quran.translation)) {
        merged.quran.translation = "en.itani";
      }
      if (merged.quran.englishVoice === "ibrahim" && merged.quran.translation === "en.sahih") {
        if (merged.quran.mode === "bilingual") merged.quran.mode = "bilingual-ibrahim";
        else if (merged.quran.mode === "english") merged.quran.mode = "english-ibrahim";
      }
      if (merged.quran.translation !== "en.sahih") {
        if (merged.quran.mode === "bilingual-ibrahim") merged.quran.mode = "bilingual";
        else if (merged.quran.mode === "english-ibrahim") merged.quran.mode = "english";
      }
      delete merged.quran.englishVoice;
      delete merged.quran.deviceVoice;
      delete merged.dua.reminderEnabled;

      // Migrate legacy single Quran bookmark -> multiple bookmarks list cleanly
      if (!Array.isArray(merged.quran.bookmarks)) {
        merged.quran.bookmarks = [];
      }
      if (merged.quran.bookmark && merged.quran.bookmark.chapter) {
        const legacy = merged.quran.bookmark;
        const dup = merged.quran.bookmarks.some(
          (b) => b.chapter === legacy.chapter && b.ayah === legacy.ayah
        );
        if (!dup) {
          merged.quran.bookmarks.unshift({
            id: `bm-legacy-${legacy.chapter}-${legacy.ayah}`,
            chapter: legacy.chapter,
            ayah: legacy.ayah || 1,
            reciter: legacy.reciter && legacy.reciter !== "ar.alafasy" ? legacy.reciter : "ar.husary",
            mode: legacy.mode || "arabic",
            flow: legacy.flow || "auto",
            savedAt: legacy.savedAt || Date.now()
          });
        }
        delete merged.quran.bookmark;
      }
      merged.quran.bookmarks.forEach((b) => {
        if (!b.reciter || b.reciter === "ar.alafasy") b.reciter = "ar.husary";
        if (b.translation && !validTranslations.has(b.translation)) b.translation = "en.itani";
        if (b.translation && b.translation !== "en.sahih") {
          if (b.mode === "bilingual-ibrahim") b.mode = "bilingual";
          else if (b.mode === "english-ibrahim") b.mode = "english";
        }
      });

      const today = todayStr();
      if (merged.dua.date !== today) {
        merged.dua.date = today;
        for (const k of Object.keys(merged.dua.counts)) {
          if (!k.startsWith("salah-")) delete merged.dua.counts[k];
        }
      }
      if (merged.stats.todayDate !== today) {
        merged.stats.todayDate = today;
        merged.stats.todayCount = 0;
        const yest = yesterdayStr(today);
        if (merged.stats.lastActiveDate && merged.stats.lastActiveDate !== today && merged.stats.lastActiveDate !== yest) {
          merged.stats.streak = 0;
        }
      }
      return merged;
    } catch (err) {
      console.warn("Could not load saved Dhikr Farm state:", err);
      return createDefaultState();
    }
  }

  function saveState(state) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      return true;
    } catch (err) {
      console.warn("Could not save Dhikr Farm state:", err);
      return false;
    }
  }

  function getAllDhikrs(state) {
    return [...global.DhikrFarmData.DEFAULT_DHIKR, ...(state.customDhikrs || [])];
  }

  function findDhikrById(state, id) {
    if (!id) return null;
    return getAllDhikrs(state).find((d) => d.id === id) || null;
  }

  function getDhikrCount(state, dhikrId) {
    return Number(state.plantedCounts?.[dhikrId] || 0);
  }

  /**
   * Plants ONE single tree for `dhikrId`!
   * Updates per-dhikr count, daily count, streak, and checks golden milestone.
   */
  function plantOneTree(state, dhikrId, allowTransient = false) {
    const dhikr = findDhikrById(state, dhikrId);
    if (!dhikr && !allowTransient) return { goldenUnlocked: false, dhikrTotal: 0 };

    const nextDhikrTotal = getDhikrCount(state, dhikrId) + 1;
    state.plantedCounts[dhikrId] = nextDhikrTotal;

    const isGolden = nextDhikrTotal % GOLDEN_MILESTONE === 0;

    state.stats.totalPlanted += 1;
    const today = todayStr();
    if (state.stats.todayDate !== today) {
      state.stats.todayDate = today;
      state.stats.todayCount = 0;
    }
    state.stats.todayCount += 1;

    if (state.stats.lastActiveDate !== today) {
      const yest = yesterdayStr(today);
      if (state.stats.lastActiveDate === yest) {
        state.stats.streak += 1;
      } else {
        state.stats.streak = 1;
      }
      state.stats.lastActiveDate = today;
      if (state.stats.streak > state.stats.bestStreak) {
        state.stats.bestStreak = state.stats.streak;
      }
    }

    saveState(state);
    return {
      goldenUnlocked: isGolden,
      dhikrTotal: nextDhikrTotal
    };
  }

  function addCustomDhikr(state, payload) {
    const id = `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const entry = {
      id,
      name: payload.name.trim(),
      arabic: (payload.arabic || "").trim(),
      meaning: (payload.meaning || "").trim(),
      desc: (payload.desc || "").trim(),
      defaultTarget: Math.max(1, Number(payload.defaultTarget) || 33),
      plantStyle: payload.plantStyle || "olive",
      builtIn: false,
      createdAt: Date.now()
    };
    state.customDhikrs.push(entry);
    saveState(state);
    return entry;
  }

  function deleteCustomDhikr(state, id) {
    state.customDhikrs = state.customDhikrs.filter((d) => d.id !== id);
    delete state.plantedCounts[id];
    saveState(state);
  }

  global.DhikrFarmStore = {
    STORAGE_KEY,
    GOLDEN_MILESTONE,
    loadState,
    saveState,
    createDefaultState,
    getAllDhikrs,
    findDhikrById,
    getDhikrCount,
    plantOneTree,
    addCustomDhikr,
    deleteCustomDhikr
  };
})(window);
