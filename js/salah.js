/* Dhikr Farm — Salah Times & Alarm Scheduler (AlAdhan API + Philippine cities + calendar alarms) */
(function (global) {
  const PRAYERS = ["Fajr", "Sunrise", "Dhuhr", "Asr", "Maghrib", "Isha"];
  const ALARM_PRAYERS = ["Fajr", "Dhuhr", "Asr", "Maghrib", "Isha"];
  const FALLBACK_COORDS = { latitude: 14.5995, longitude: 120.9842, label: "Manila, Philippines" };
  // Live self-hosted Cloudflare Worker serving auto-updating Salah .ics feeds (auto-deletes finished prayers)
  const CUSTOM_WEBCAL_ORIGIN = "https://dhikr-farm-salah-calendar.dhikrtown.workers.dev";

  let appState = null;
  let lastTimings = null;
  let lastLocationLabel = "Manila, Philippines";
  let lastCoords = null;
  let promptedMoveKey = null;
  let countdownTimer = null;
  let alarmCheckTimer = null;
  const firedAlarmKeys = new Set();

  function cleanTimeStr(raw) {
    if (!raw) return "--:--";
    return String(raw).split(" ")[0].trim();
  }

  function toTwelveHour(raw) {
    const clean = cleanTimeStr(raw);
    const parts = clean.split(":").map(Number);
    if (parts.length < 2 || Number.isNaN(parts[0]) || Number.isNaN(parts[1])) return clean;
    const h24 = parts[0];
    const m = parts[1];
    const suffix = h24 >= 12 ? "PM" : "AM";
    const h12 = h24 % 12 || 12;
    return `${h12}:${String(m).padStart(2, "0")} ${suffix}`;
  }

  function parseMinutes(raw) {
    const clean = cleanTimeStr(raw);
    const [h, m] = clean.split(":").map(Number);
    if (Number.isNaN(h) || Number.isNaN(m)) return null;
    return h * 60 + m;
  }

  function getNextPrayerInfo(timings) {
    if (!timings) return null;
    const now = new Date();
    const nowMin = now.getHours() * 60 + now.getMinutes();
    const ordered = ["Fajr", "Dhuhr", "Asr", "Maghrib", "Isha"];

    for (const name of ordered) {
      const mins = parseMinutes(timings[name]);
      if (mins !== null && mins > nowMin) {
        const diff = mins - nowMin;
        return {
          name,
          time: toTwelveHour(timings[name]),
          diffMins: diff
        };
      }
    }
    // Otherwise Fajr tomorrow
    const fajrMin = parseMinutes(timings.Fajr);
    const diff = fajrMin !== null ? 24 * 60 - nowMin + fajrMin : 0;
    return {
      name: "Fajr",
      time: toTwelveHour(timings.Fajr),
      diffMins: diff
    };
  }

  function formatCountdown(mins) {
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    if (h <= 0) return `in ${m}m`;
    return `in ${h}h ${m}m`;
  }

  function findNearestKnownCity(lat, lng) {
    const cities = global.DhikrFarmData?.POPULAR_CITIES || [];
    let best = null;
    let bestDist = Infinity;
    for (const c of cities) {
      if (typeof c.lat !== "number" || typeof c.lng !== "number") continue;
      const d = Math.hypot(c.lat - lat, c.lng - lng);
      if (d < bestDist) {
        bestDist = d;
        best = c;
      }
    }
    // ~0.45 deg is ~50km radius
    return best && bestDist <= 0.45 ? `${best.city}, ${best.country}` : null;
  }

  async function resolveCityLabel(lat, lng) {
    try {
      const res = await fetch(
        `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${encodeURIComponent(lat)}&longitude=${encodeURIComponent(lng)}&localityLanguage=en`
      );
      if (res.ok) {
        const geo = await res.json();
        const city = geo.city || geo.locality || geo.principalSubdivision || "";
        const country = geo.countryName || "";
        if (city && country) return `${city}, ${country}`;
        if (city) return city;
      }
    } catch (_) {}
    return findNearestKnownCity(lat, lng) || "Your location";
  }

  function getBrowserCoords() {
    return new Promise((resolve) => {
      if (!navigator.geolocation) {
        resolve(FALLBACK_COORDS);
        return;
      }
      navigator.geolocation.getCurrentPosition(
        async (pos) => {
          const lat = pos.coords.latitude;
          const lng = pos.coords.longitude;
          const label = await resolveCityLabel(lat, lng);
          resolve({ latitude: lat, longitude: lng, label });
        },
        () => resolve(FALLBACK_COORDS),
        { enableHighAccuracy: false, timeout: 6000, maximumAge: 1000 * 60 * 60 * 4 }
      );
    });
  }

  function renderSalahCards(timings) {
    const grid = document.getElementById("salah-grid");
    if (!grid) return;
    const next = getNextPrayerInfo(timings);

    grid.innerHTML = PRAYERS.map((name) => {
      const isNext = next && next.name === name;
      return `
        <div class="salah-card ${isNext ? "is-next" : ""}">
          <div class="salah-card-name">${name}${isNext ? ' <span class="badge-next">Next</span>' : ""}</div>
          <div class="salah-card-time">${toTwelveHour(timings[name])}</div>
        </div>
      `;
    }).join("");

    updateNextBanner();
  }

  function updateNextBanner() {
    if (!lastTimings) return;
    const next = getNextPrayerInfo(lastTimings);
    if (!next) return;

    const banner = document.getElementById("salah-next-banner");
    if (banner) {
      banner.textContent = `Next: ${next.name} at ${next.time} (${formatCountdown(next.diffMins)})`;
    }

    const hudChip = document.getElementById("hud-next-salah");
    if (hudChip) {
      hudChip.textContent = `${next.name} ${next.time}`;
    }
  }

  async function fetchTimings(url, labelText, state) {
    const metaEl = document.getElementById("salah-meta");
    const grid = document.getElementById("salah-grid");
    if (metaEl) metaEl.textContent = `Loading prayer times for ${labelText}...`;
    if (grid && !lastTimings) {
      grid.innerHTML = `<div class="empty-note">Fetching today's prayer schedule...</div>`;
    }

    try {
      const res = await fetch(url.toString());
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      const timings = json?.data?.timings;
      if (!timings) throw new Error("Missing timings");

      lastTimings = timings;
      lastLocationLabel = labelText;
      const meta = json?.data?.meta;
      if (meta && typeof meta.latitude === "number" && typeof meta.longitude === "number") {
        lastCoords = { latitude: meta.latitude, longitude: meta.longitude, label: labelText };
      }
      const dateStr = json?.data?.date?.readable || "Today";
      const hijri = json?.data?.date?.hijri;
      const hijriStr = hijri ? `${hijri.day} ${hijri.month?.en || ""} ${hijri.year} AH` : "";

      if (state?.salah) {
        state.salah.cached = {
          timings,
          label: labelText,
          dateStr,
          hijriStr,
          lat: lastCoords?.latitude,
          lng: lastCoords?.longitude
        };
        global.DhikrFarmStore.saveState(state);
      }

      if (metaEl) {
        metaEl.textContent = `${labelText} • ${dateStr}${hijriStr ? ` • ${hijriStr}` : ""}`;
      }
      renderSalahCards(timings);
      checkCalendarLocationMoved(lastCoords?.latitude, lastCoords?.longitude, labelText);

      clearInterval(countdownTimer);
      countdownTimer = setInterval(updateNextBanner, 30000);
      startAlarmScheduler();
    } catch (err) {
      console.warn("Salah fetch failed:", err);
      const cached = state?.salah?.cached;
      if (!lastTimings && cached?.timings) {
        lastTimings = cached.timings;
        renderSalahCards(cached.timings);
        clearInterval(countdownTimer);
        countdownTimer = setInterval(updateNextBanner, 30000);
      }
      if (metaEl) {
        metaEl.textContent = lastTimings
          ? `Offline — showing saved times for ${cached?.label || labelText}${cached?.dateStr ? ` (${cached.dateStr})` : ""}`
          : "Could not load prayer times right now. Check connection or try another city.";
      }
      if (grid && !lastTimings) {
        grid.innerHTML = `<div class="empty-note">Offline — connect to the internet once to save your Salah times.</div>`;
      }
    }
  }

  async function loadSalah(state, forceMode = null) {
    const mode = forceMode || state.salah.mode || "auto";
    const method = state.salah.method || 3;

    if (mode === "manual" && state.salah.city && state.salah.country) {
      const url = new URL("https://api.aladhan.com/v1/timingsByCity");
      url.searchParams.set("city", state.salah.city);
      url.searchParams.set("country", state.salah.country);
      url.searchParams.set("method", String(method));
      await fetchTimings(url, `${state.salah.city}, ${state.salah.country}`, state);
    } else {
      const coords = await getBrowserCoords();
      lastCoords = coords;
      const url = new URL("https://api.aladhan.com/v1/timings");
      url.searchParams.set("latitude", String(coords.latitude));
      url.searchParams.set("longitude", String(coords.longitude));
      url.searchParams.set("method", String(method));
      await fetchTimings(url, coords.label, state);
    }
  }

  function getAlarmConfig() {
    if (!appState) {
      return { enabled: false, offsetMins: 0, Fajr: true, Dhuhr: true, Asr: true, Maghrib: true, Isha: true };
    }
    if (!appState.salah.alarms) {
      appState.salah.alarms = { enabled: false, offsetMins: 0, Fajr: true, Dhuhr: true, Asr: true, Maghrib: true, Isha: true };
    }
    return appState.salah.alarms;
  }

  function firePrayerAlarm(prayerName, timeLabel, isTest = false) {
    const soundOn = appState?.settings?.soundEnabled !== false;
    const hapticsOn = appState?.settings?.hapticsEnabled !== false;
    global.DhikrFarmSound?.playSalahAlarm(soundOn);
    global.DhikrFarmSound?.haptic("alarm", hapticsOn);

    const title = isTest ? "Salah Alarm Test" : `Time for ${prayerName} Prayer`;
    const body = isTest
      ? `Alarms are active for ${lastLocationLabel}. May Allah bless your prayers.`
      : `${prayerName} (${timeLabel}) — ${lastLocationLabel}. Come to prayer and remembrance.`;

    if ("Notification" in window && Notification.permission === "granted") {
      try {
        new Notification(title, { body, icon: "assets/icons/icon-192.png" });
      } catch (_) {}
    }

    const toast = document.getElementById("toast");
    if (toast) {
      toast.textContent = isTest ? "Salah alarm chime & vibration tested!" : `${title} (${timeLabel})`;
      toast.classList.remove("hidden");
      setTimeout(() => toast.classList.add("hidden"), 4500);
    }
  }

  function checkSalahAlarms() {
    const cfg = getAlarmConfig();
    if (!cfg.enabled || !lastTimings) return;

    const now = new Date();
    const todayKey = `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`;
    const nowMin = now.getHours() * 60 + now.getMinutes();
    const offset = Math.max(0, Number(cfg.offsetMins) || 0);

    for (const prayer of ALARM_PRAYERS) {
      if (!cfg[prayer]) continue;
      const pMin = parseMinutes(lastTimings[prayer]);
      if (pMin === null) continue;
      const triggerMin = (pMin - offset + 1440) % 1440;
      const key = `${todayKey}-${prayer}-${triggerMin}`;
      if (nowMin === triggerMin && !firedAlarmKeys.has(key)) {
        firedAlarmKeys.add(key);
        firePrayerAlarm(prayer, toTwelveHour(lastTimings[prayer]), false);
      }
    }
  }

  function startAlarmScheduler() {
    clearInterval(alarmCheckTimer);
    alarmCheckTimer = setInterval(checkSalahAlarms, 15000);
    checkSalahAlarms();
  }

  function syncAlarmUI() {
    const cfg = getAlarmConfig();
    const toggle = document.getElementById("salah-alarm-toggle");
    const offsetSel = document.getElementById("salah-alarm-offset");
    const statusEl = document.getElementById("salah-alarm-status");
    if (toggle) toggle.checked = Boolean(cfg.enabled);
    if (offsetSel) offsetSel.value = String(cfg.offsetMins || 0);

    document.querySelectorAll("[data-alarm-prayer]").forEach((btn) => {
      const p = btn.getAttribute("data-alarm-prayer");
      btn.classList.toggle("active", Boolean(cfg[p]));
      btn.setAttribute("aria-pressed", String(Boolean(cfg[p])));
    });

    if (statusEl) {
      const activeList = ALARM_PRAYERS.filter((p) => cfg[p]);
      if (!cfg.enabled) {
        statusEl.textContent = "In-app chimes ring while open; use Calendar Alerts below so your phone alerts you even when closed.";
      } else if (!activeList.length) {
        statusEl.textContent = "Select at least one prayer below.";
      } else {
        const permNote =
          "Notification" in window && Notification.permission === "denied"
            ? " (Notifications blocked — in-app chime & vibration active)"
            : "";
        statusEl.textContent = `In-app alerts active for ${activeList.join(", ")}${cfg.offsetMins ? ` (${cfg.offsetMins}m early)` : ""}${permNote}`;
      }
    }
  }

  const WEBCAL_EVENT_INDEX = { Fajr: 0, Dhuhr: 2, Asr: 3, Maghrib: 4, Isha: 5 };

  async function resolveCurrentCoords() {
    if (lastCoords && typeof lastCoords.latitude === "number" && typeof lastCoords.longitude === "number") {
      return lastCoords;
    }
    const cached = appState?.salah?.cached;
    if (cached && typeof cached.lat === "number" && typeof cached.lng === "number") {
      lastCoords = { latitude: cached.lat, longitude: cached.lng, label: cached.label || lastLocationLabel };
      return lastCoords;
    }
    // Match against known city presets if manual city is set
    if (appState?.salah?.mode === "manual" && appState.salah.city) {
      const target = appState.salah.city.trim().toLowerCase();
      const preset = (global.DhikrFarmData?.POPULAR_CITIES || []).find(
        (c) => c.city.toLowerCase() === target
      );
      if (preset) {
        lastCoords = { latitude: preset.lat, longitude: preset.lng, label: `${preset.city}, ${preset.country}` };
        return lastCoords;
      }
      // Refresh timingsByCity once to get exact meta.latitude / meta.longitude from AlAdhan
      await loadSalah(appState, "manual");
      if (lastCoords) return lastCoords;
    }
    const coords = await getBrowserCoords();
    lastCoords = coords;
    return coords;
  }

  async function buildLiveWebcalUrl() {
    const cfg = getAlarmConfig();
    const activePrayers = ALARM_PRAYERS.filter((p) => cfg[p]);
    if (!activePrayers.length) return null;

    const coords = await resolveCurrentCoords();
    const method = appState?.salah?.method || 3;
    const offset = Math.max(0, Number(cfg.offsetMins) || 0);
    const label = coords.label || lastLocationLabel;

    let httpsUrl;
    if (CUSTOM_WEBCAL_ORIGIN) {
      const origin = CUSTOM_WEBCAL_ORIGIN.replace(/\/+$/, "");
      const params = new URLSearchParams({
        lat: Number(coords.latitude).toFixed(4),
        lng: Number(coords.longitude).toFixed(4),
        method: String(method),
        alarm: String(offset),
        prayers: activePrayers.join(","),
        label: label.split(",")[0].trim()
      });
      if (appState?.salah?.mode === "manual" && appState.salah.city && appState.salah.country) {
        params.set("city", appState.salah.city);
        params.set("country", appState.salah.country);
      }
      httpsUrl = `${origin}/salah.ics?${params.toString()}`;
    } else {
      const eventsParam = activePrayers.map((p) => WEBCAL_EVENT_INDEX[p]).join(",");
      const params = new URLSearchParams({
        latitude: Number(coords.latitude).toFixed(4),
        longitude: Number(coords.longitude).toFixed(4),
        method: String(method),
        alarm: String(offset),
        events: eventsParam
      });
      httpsUrl = `https://pray.ahmedelywa.com/api/prayer-times.ics?${params.toString()}`;
    }

    return {
      webcal: httpsUrl.replace(/^https?:\/\//i, "webcal://"),
      https: httpsUrl,
      lat: coords.latitude,
      lng: coords.longitude,
      label,
      prayers: activePrayers
    };
  }

  function distanceKm(lat1, lng1, lat2, lng2) {
    const toRad = (d) => (d * Math.PI) / 180;
    const R = 6371;
    const dLat = toRad(lat2 - lat1);
    const dLng = toRad(lng2 - lng1);
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  function checkCalendarLocationMoved(lat, lng, currentLabel) {
    const banner = document.getElementById("salah-cal-moved-banner");
    const sub = appState?.salah?.calendarSub;
    if (!sub || typeof sub.lat !== "number" || typeof sub.lng !== "number" || typeof lat !== "number" || typeof lng !== "number") {
      if (banner) banner.classList.add("hidden");
      return;
    }

    const km = distanceKm(sub.lat, sub.lng, lat, lng);
    const moved = km >= 35;
    if (!moved) {
      if (banner) banner.classList.add("hidden");
      return;
    }

    const fromName = (sub.label || "your previous city").split(",")[0];
    const toName = (currentLabel || "your new location").split(",")[0];
    const msg = `Location changed (${fromName} → ${toName}). Tap a calendar button below to subscribe to ${toName}'s times and remove the old calendar.`;
    if (banner) {
      banner.textContent = msg;
      banner.classList.remove("hidden");
    }

    const moveKey = `${fromName}->${toName}`;
    if (promptedMoveKey !== moveKey) {
      promptedMoveKey = moveKey;
      const toast = document.getElementById("toast");
      if (toast) {
        toast.textContent = `Location changed to ${toName} — open Salah Times to update your live calendar!`;
        toast.classList.remove("hidden");
        setTimeout(() => toast.classList.add("hidden"), 5000);
      }
    }
  }

  async function handleCalendarSubscribe(platform) {
    const hint = document.getElementById("salah-calendar-hint");
    const toast = document.getElementById("toast");
    const showMsg = (msg) => {
      if (hint) hint.textContent = msg;
      if (toast) {
        toast.textContent = msg;
        toast.classList.remove("hidden");
        setTimeout(() => toast.classList.add("hidden"), 4500);
      }
    };

    try {
      const feed = await buildLiveWebcalUrl();
      if (!feed) {
        showMsg("Select at least one prayer chip above before subscribing.");
        return;
      }
      global.DhikrFarmSound?.haptic("light", appState?.settings?.hapticsEnabled !== false);

      if (appState?.salah) {
        appState.salah.calendarSub = {
          lat: Number(feed.lat),
          lng: Number(feed.lng),
          label: feed.label,
          subscribedAt: Date.now()
        };
        global.DhikrFarmStore.saveState(appState);
        checkCalendarLocationMoved(feed.lat, feed.lng, feed.label);
      }

      if (platform === "apple") {
        window.location.href = feed.webcal;
        showMsg(`Opening live Prayer Times subscription for ${feed.label} in Calendar! Tap Subscribe to keep daily times auto-updated.`);
      } else if (platform === "google") {
        const gcalUrl = `https://calendar.google.com/calendar/r?cid=${encodeURIComponent(feed.webcal)}`;
        window.open(gcalUrl, "_blank", "noopener");
        showMsg(`Opening Google Calendar subscription for ${feed.label} — tap Add to auto-sync daily times & clear past days.`);
      } else {
        if (navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(feed.webcal);
          showMsg(`Live calendar link copied for ${feed.label}! Paste it in Apple, Google, Samsung, or Outlook -> Subscribe by URL.`);
        } else {
          window.prompt("Copy this live Salah calendar URL:", feed.webcal);
        }
      }
    } catch (err) {
      console.warn("Calendar subscription error:", err);
      showMsg("Could not build the live calendar link right now. Please try again.");
    }
  }

  function setState(state) {
    appState = state;
    const cityInput = document.getElementById("salah-city");
    const countryInput = document.getElementById("salah-country");
    if (cityInput) cityInput.value = state.salah?.city || "Manila";
    if (countryInput) countryInput.value = state.salah?.country || "Philippines";
    if (state.salah?.cached?.timings && !lastTimings) {
      lastTimings = state.salah.cached.timings;
      lastLocationLabel = state.salah.cached.label || `${state.salah.city || "Manila"}, ${state.salah.country || "Philippines"}`;
      renderSalahCards(lastTimings);
      startAlarmScheduler();
    }
    syncAlarmUI();
  }

  function initSalahUI(state) {
    appState = state;
    const presetSelect = document.getElementById("salah-preset");
    const cityInput = document.getElementById("salah-city");
    const countryInput = document.getElementById("salah-country");
    const form = document.getElementById("salah-form");
    const autoBtn = document.getElementById("salah-auto-btn");

    if (presetSelect) {
      const phCities = global.DhikrFarmData.POPULAR_CITIES
        .map((c, i) => ({ ...c, idx: i }))
        .filter((c) => c.country === "Philippines");
      const intlCities = global.DhikrFarmData.POPULAR_CITIES
        .map((c, i) => ({ ...c, idx: i }))
        .filter((c) => c.country !== "Philippines");

      presetSelect.innerHTML =
        `<option value="">Select a Philippine or global city...</option>` +
        `<optgroup label="Philippines">` +
        phCities.map((c) => `<option value="${c.idx}">${c.city}, Philippines</option>`).join("") +
        `</optgroup>` +
        `<optgroup label="International">` +
        intlCities.map((c) => `<option value="${c.idx}">${c.city}, ${c.country}</option>`).join("") +
        `</optgroup>`;

      presetSelect.addEventListener("change", () => {
        const idx = Number(presetSelect.value);
        const picked = global.DhikrFarmData.POPULAR_CITIES[idx];
        if (!picked || !appState) return;
        if (cityInput) cityInput.value = picked.city;
        if (countryInput) countryInput.value = picked.country;
        appState.salah.mode = "manual";
        appState.salah.city = picked.city;
        appState.salah.country = picked.country;
        lastCoords = { latitude: picked.lat, longitude: picked.lng, label: `${picked.city}, ${picked.country}` };
        global.DhikrFarmStore.saveState(appState);
        global.DhikrFarmSound?.haptic("light", appState.settings?.hapticsEnabled !== false);
        loadSalah(appState, "manual");
      });
    }

    setState(state);

    if (form) {
      form.addEventListener("submit", (ev) => {
        ev.preventDefault();
        const city = (cityInput?.value || "").trim();
        const country = (countryInput?.value || "").trim();
        if (!city || !country || !appState) return;
        appState.salah.mode = "manual";
        appState.salah.city = city;
        appState.salah.country = country;
        lastCoords = null;
        global.DhikrFarmStore.saveState(appState);
        global.DhikrFarmSound?.haptic("light", appState.settings?.hapticsEnabled !== false);
        loadSalah(appState, "manual");
      });
    }

    if (autoBtn) {
      autoBtn.addEventListener("click", () => {
        if (!appState) return;
        appState.salah.mode = "auto";
        lastCoords = null;
        global.DhikrFarmStore.saveState(appState);
        global.DhikrFarmSound?.haptic("light", appState.settings?.hapticsEnabled !== false);
        loadSalah(appState, "auto");
      });
    }

    // Alarm Controls
    const alarmToggle = document.getElementById("salah-alarm-toggle");
    alarmToggle?.addEventListener("change", async () => {
      const cfg = getAlarmConfig();
      cfg.enabled = alarmToggle.checked;
      if (cfg.enabled && "Notification" in window && Notification.permission === "default") {
        try {
          await Notification.requestPermission();
        } catch (_) {}
      }
      global.DhikrFarmStore.saveState(appState);
      global.DhikrFarmSound?.haptic("light", appState.settings?.hapticsEnabled !== false);
      syncAlarmUI();
      if (cfg.enabled) startAlarmScheduler();
    });

    const offsetSel = document.getElementById("salah-alarm-offset");
    offsetSel?.addEventListener("change", () => {
      const cfg = getAlarmConfig();
      cfg.offsetMins = Number(offsetSel.value) || 0;
      global.DhikrFarmStore.saveState(appState);
      syncAlarmUI();
    });

    document.querySelectorAll("[data-alarm-prayer]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const p = btn.getAttribute("data-alarm-prayer");
        const cfg = getAlarmConfig();
        cfg[p] = !cfg[p];
        global.DhikrFarmStore.saveState(appState);
        global.DhikrFarmSound?.haptic("light", appState.settings?.hapticsEnabled !== false);
        syncAlarmUI();
      });
    });

    document.getElementById("salah-alarm-test-btn")?.addEventListener("click", () => {
      firePrayerAlarm("Prayer", "", true);
    });

    document.getElementById("salah-sub-apple-btn")?.addEventListener("click", () => {
      handleCalendarSubscribe("apple");
    });

    document.getElementById("salah-sub-google-btn")?.addEventListener("click", () => {
      handleCalendarSubscribe("google");
    });

    document.getElementById("salah-sub-copy-btn")?.addEventListener("click", () => {
      handleCalendarSubscribe("copy");
    });
  }

  global.DhikrFarmSalah = {
    initSalahUI,
    setState,
    loadSalah
  };
})(window);
