/* Dhikr Farm — Salah Times & Alarm Scheduler (AlAdhan API + Philippine cities + calendar alarms) */
(function (global) {
  const PRAYERS = ["Fajr", "Sunrise", "Dhuhr", "Asr", "Maghrib", "Isha"];
  const ALARM_PRAYERS = ["Fajr", "Dhuhr", "Asr", "Maghrib", "Isha"];
  const FALLBACK_COORDS = { latitude: 14.5995, longitude: 120.9842, label: "Manila, Philippines" };
  // Live self-hosted Cloudflare Worker serving auto-updating Salah .ics feeds + Free Web Push
  const CUSTOM_WEBCAL_ORIGIN = "https://dhikr-farm-salah-calendar.dhikrtown.workers.dev";
  // Public VAPID key (safe & designed to be public; pre-filled so iOS pushManager.subscribe() runs synchronously inside the tap gesture!)
  const DEFAULT_VAPID_PUBLIC_KEY = "BLzDFBM3vg7n2sgP31qJC4XLN62SBtl7Vj2Dk1XT54rKGFzvYhF7t_5YTSxSZ5ZEqpDNB-vM9gppozh5pqv5KxU";

  let appState = null;
  let lastTimings = null;
  let lastLocationLabel = "Manila, Philippines";
  let lastCoords = null;
  let promptedMoveKey = null;
  let countdownTimer = null;
  let alarmCheckTimer = null;
  let cachedVapidPublicKey = null;
  let pushSyncState = "idle"; // idle | syncing | active | ios-needs-install | unsupported | denied | error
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

  function getCurrentPrayerPeriod() {
    const timings = lastTimings || appState?.salah?.cached?.timings || {
      Fajr: "05:00",
      Dhuhr: "12:00",
      Asr: "15:30",
      Maghrib: "18:00",
      Isha: "19:30"
    };
    const now = new Date();
    const nowMin = now.getHours() * 60 + now.getMinutes();
    const ordered = ["Fajr", "Dhuhr", "Asr", "Maghrib", "Isha"];
    const fmtDate = (d) =>
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

    let currentPrayer = null;
    let nextPrayer = null;
    let nextTime = "";
    for (const name of ordered) {
      const mins = parseMinutes(timings[name]);
      if (mins !== null && nowMin >= mins) {
        currentPrayer = name;
      } else if (mins !== null && !nextPrayer) {
        nextPrayer = name;
        nextTime = toTwelveHour(timings[name]);
      }
    }

    if (!currentPrayer) {
      const yest = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
      return {
        prayer: "Isha",
        slotKey: `${fmtDate(yest)}:Isha`,
        nextPrayer: "Fajr",
        nextTime: toTwelveHour(timings.Fajr)
      };
    }

    if (!nextPrayer) {
      nextPrayer = "Fajr";
      nextTime = toTwelveHour(timings.Fajr);
    }

    return {
      prayer: currentPrayer,
      slotKey: `${fmtDate(now)}:${currentPrayer}`,
      nextPrayer,
      nextTime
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

  function getFreshGpsCoords() {
    return new Promise((resolve, reject) => {
      if (!navigator.geolocation) {
        reject(new Error("unsupported"));
        return;
      }
      navigator.geolocation.getCurrentPosition(
        async (pos) => {
          const lat = pos.coords.latitude;
          const lng = pos.coords.longitude;
          const accuracy = typeof pos.coords.accuracy === "number" ? Math.round(pos.coords.accuracy) : null;
          const label = await resolveCityLabel(lat, lng);
          resolve({ latitude: lat, longitude: lng, label, accuracy, fromGps: true });
        },
        (err) => reject(err || new Error("denied")),
        { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 }
      );
    });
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
          resolve({ latitude: lat, longitude: lng, label, fromGps: true });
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
    const hudBtn = document.getElementById("hud-salah-btn");
    if (hudBtn) {
      hudBtn.setAttribute(
        "aria-label",
        `Next prayer: ${next.name} at ${next.time} (${formatCountdown(next.diffMins)}). Open Salah Times.`
      );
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
      // Keep background Web Push location in sync automatically when Salah or Dua push is enabled
      if (getAlarmConfig().enabled || appState?.dua?.reminderEnabled) {
        syncWebPushSubscription(false).catch(() => {});
      }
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

  async function loadSalah(state, forceMode = null, presetCoords = null) {
    const mode = forceMode || state.salah.mode || "auto";
    const method = state.salah.method || 3;

    if (mode === "manual" && state.salah.city && state.salah.country) {
      const url = new URL("https://api.aladhan.com/v1/timingsByCity");
      url.searchParams.set("city", state.salah.city);
      url.searchParams.set("country", state.salah.country);
      url.searchParams.set("method", String(method));
      await fetchTimings(url, `${state.salah.city}, ${state.salah.country}`, state);
    } else {
      const coords = presetCoords || (await getBrowserCoords());
      lastCoords = coords;
      const url = new URL("https://api.aladhan.com/v1/timings");
      url.searchParams.set("latitude", String(coords.latitude));
      url.searchParams.set("longitude", String(coords.longitude));
      url.searchParams.set("method", String(method));
      await fetchTimings(url, coords.label, state);
    }
    if (qiblaModalOpen) updateQiblaStaticUI();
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

    // Avoid duplicate local Notification when background Web Push is already handling OS alerts
    if (!isTest && pushSyncState !== "active" && "Notification" in window && Notification.permission === "granted") {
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
        statusEl.textContent = "Turn on for automatic daily prayer push alerts.";
      } else if (!activeList.length) {
        statusEl.textContent = "Select at least one prayer below.";
      } else {
        const earlyTxt = cfg.offsetMins ? ` (${cfg.offsetMins}m early)` : "";
        if (pushSyncState === "syncing") {
          statusEl.textContent = `Connecting push alerts for ${activeList.join(", ")}...`;
        } else if (pushSyncState === "active") {
          statusEl.textContent = `Push alerts active for ${activeList.join(", ")}${earlyTxt}.`;
        } else if (pushSyncState === "ios-needs-install") {
          statusEl.textContent = `In-app alerts on for ${activeList.join(", ")}. On iPhone, tap Share → Add to Home Screen to enable push alerts.`;
        } else if (pushSyncState === "denied" || ("Notification" in window && Notification.permission === "denied")) {
          statusEl.textContent = `Notifications blocked in phone settings — enable them for background alerts (in-app chime active).`;
        } else if (pushSyncState === "brave-blocked") {
          statusEl.textContent = `Brave blocked background push — enable "Use Google services for push messaging" in Brave Settings (or use Calendar below).`;
        } else if (pushSyncState === "unsupported") {
          statusEl.textContent = `In-app alerts active for ${activeList.join(", ")}${earlyTxt} (browser doesn't support background push — use Calendar below).`;
        } else if (pushSyncState === "error") {
          statusEl.textContent = `In-app alerts active for ${activeList.join(", ")}${earlyTxt} (reconnect online to sync background push).`;
        } else {
          statusEl.textContent = `Active for ${activeList.join(", ")}${earlyTxt}`;
        }
      }
    }
  }

  function urlBase64ToUint8Array(base64String) {
    const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
    const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
    const raw = atob(base64);
    const out = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
    return out;
  }

  function isStandalonePwa() {
    return (
      window.matchMedia?.("(display-mode: standalone)").matches ||
      window.navigator.standalone === true
    );
  }

  async function getVapidPublicKey() {
    if (cachedVapidPublicKey) return cachedVapidPublicKey;
    if (DEFAULT_VAPID_PUBLIC_KEY) {
      cachedVapidPublicKey = DEFAULT_VAPID_PUBLIC_KEY;
      return cachedVapidPublicKey;
    }
    const origin = CUSTOM_WEBCAL_ORIGIN.replace(/\/+$/, "");
    const res = await fetch(`${origin}/push/vapid-public-key`);
    if (!res.ok) throw new Error(`VAPID HTTP ${res.status}`);
    const json = await res.json();
    if (!json?.publicKey) throw new Error("Missing VAPID key");
    cachedVapidPublicKey = json.publicKey;
    return cachedVapidPublicKey;
  }

  async function getExistingPushSubscription() {
    if (!("serviceWorker" in navigator) || !("PushManager" in window)) return null;
    try {
      const reg = await navigator.serviceWorker.ready;
      return await reg.pushManager.getSubscription();
    } catch (_) {
      return null;
    }
  }

  async function syncWebPushSubscription(requestPerm = false) {
    const cfg = getAlarmConfig();
    const activePrayers = ALARM_PRAYERS.filter((p) => cfg[p]);
    const salahOn = Boolean(cfg.enabled && activePrayers.length);
    const duaOn = Boolean(appState?.dua?.reminderEnabled);

    if (!salahOn && !duaOn) {
      await unsubscribeWebPush();
      return { sub: null, state: "idle" };
    }

    const ua = navigator.userAgent || "";
    const isIos = /iPhone|iPad|iPod/i.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    if (isIos && !isStandalonePwa()) {
      pushSyncState = "ios-needs-install";
      syncAlarmUI();
      return { sub: null, state: pushSyncState };
    }

    if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
      pushSyncState = "unsupported";
      syncAlarmUI();
      return { sub: null, state: pushSyncState };
    }

    if (Notification.permission === "denied") {
      pushSyncState = "denied";
      syncAlarmUI();
      return { sub: null, state: pushSyncState };
    }

    if (Notification.permission === "default") {
      if (!requestPerm) return { sub: null, state: "idle" };
      const perm = await Notification.requestPermission();
      if (perm !== "granted") {
        pushSyncState = "denied";
        syncAlarmUI();
        return { sub: null, state: pushSyncState };
      }
    }

    pushSyncState = "syncing";
    syncAlarmUI();

    try {
      const reg = await navigator.serviceWorker.ready;
      let sub = await reg.pushManager.getSubscription();
      if (!sub) {
        const pubKey = await getVapidPublicKey();
        sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(pubKey)
        });
      }

      const coords = await resolveCurrentCoords();
      const origin = CUSTOM_WEBCAL_ORIGIN.replace(/\/+$/, "");
      const payload = {
        subscription: sub.toJSON(),
        lat: Number(coords.latitude),
        lng: Number(coords.longitude),
        city: appState?.salah?.city || "",
        country: appState?.salah?.country || "",
        label: coords.label || lastLocationLabel,
        method: appState?.salah?.method || 3,
        offsetMins: Number(cfg.offsetMins) || 0,
        prayers: salahOn ? activePrayers : [],
        salahEnabled: salahOn,
        duaEnabled: duaOn
      };

      const res = await fetch(`${origin}/push/subscribe`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      if (!res.ok) throw new Error(`Subscribe HTTP ${res.status}`);

      pushSyncState = "active";
      syncAlarmUI();
      return { sub, state: "active" };
    } catch (err) {
      console.warn("Web Push sync failed:", err);
      const isBrave = Boolean(navigator.brave);
      if (isBrave && err?.name === "AbortError") {
        pushSyncState = "brave-blocked";
      } else {
        pushSyncState = "error";
      }
      syncAlarmUI();
      return { sub: null, state: pushSyncState };
    }
  }

  async function unsubscribeWebPush() {
    try {
      const sub = await getExistingPushSubscription();
      if (sub) {
        const origin = CUSTOM_WEBCAL_ORIGIN.replace(/\/+$/, "");
        await fetch(`${origin}/push/unsubscribe`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ endpoint: sub.endpoint })
        }).catch(() => {});
        await sub.unsubscribe().catch(() => {});
      }
    } catch (_) {}
    pushSyncState = "idle";
    syncAlarmUI();
  }

  async function triggerTestAlarmAndPush() {
    firePrayerAlarm("Prayer", "", true);
    const cfg = getAlarmConfig();
    if (!cfg.enabled) return;
    try {
      const existing = await getExistingPushSubscription();
      const sub = existing || (await syncWebPushSubscription(true))?.sub;
      if (!sub) return;
      const origin = CUSTOM_WEBCAL_ORIGIN.replace(/\/+$/, "");
      const res = await fetch(`${origin}/push/test`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          subscription: sub.toJSON(),
          label: lastLocationLabel
        })
      });
      if (res.ok) {
        const toast = document.getElementById("toast");
        if (toast) {
          toast.textContent = "Sent real background push notification to your phone!";
          toast.classList.remove("hidden");
          setTimeout(() => toast.classList.add("hidden"), 4500);
        }
      }
    } catch (err) {
      console.warn("Push test failed:", err);
    }
  }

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
    const httpsUrl = `${origin}/salah.ics?${params.toString()}`;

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
    const msg = `Location changed (${fromName} → ${toName}). Tap "Add Live Salah to Calendar" below to update to ${toName}'s times and remove the old calendar.`;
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

  function isAppleDevice() {
    const ua = navigator.userAgent || "";
    return (
      /iPad|iPhone|iPod|Macintosh|Mac OS X/i.test(ua) ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
    );
  }

  function isAndroidDevice() {
    return /Android/i.test(navigator.userAgent || "");
  }

  async function handleCalendarSubscribe() {
    const hint = document.getElementById("salah-calendar-hint");
    const toast = document.getElementById("toast");
    const showMsg = (msg) => {
      if (hint) hint.textContent = msg;
      if (toast) {
        toast.textContent = msg;
        toast.classList.remove("hidden");
        setTimeout(() => toast.classList.add("hidden"), 5000);
      }
    };

    try {
      const feed = await buildLiveWebcalUrl();
      if (!feed) {
        showMsg("Select at least one prayer chip above before adding to Calendar.");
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

      if (isAppleDevice()) {
        // iPhone / iPad / Mac: live auto-updating Apple Calendar subscription via webcal://
        const a = document.createElement("a");
        a.href = feed.webcal;
        document.body.appendChild(a);
        a.click();
        a.remove();
        showMsg(`Opening Apple Calendar for ${feed.label} — tap Subscribe, then check "Salah Times (${feed.label.split(",")[0]})" in Calendar.`);
      } else if (isAndroidDevice()) {
        // Android (Samsung Calendar, Google Calendar, etc.): download the 30-day .ics file directly so
        // Android's native "Open with..." sheet lets you pick Samsung Calendar OR Google Calendar!
        const dlUrl = `${feed.https}&download=1`;
        const a = document.createElement("a");
        a.href = dlUrl;
        a.setAttribute("download", "");
        document.body.appendChild(a);
        a.click();
        a.remove();
        showMsg(`Downloaded 30-day Salah calendar for ${feed.label} — tap Open and choose Samsung Calendar or Google Calendar!`);
      } else {
        // Desktop (Windows / Linux): live auto-updating Google Calendar web subscription
        const gcalUrl = `https://calendar.google.com/calendar/r?cid=${encodeURIComponent(feed.https)}`;
        window.open(gcalUrl, "_blank", "noopener");
        showMsg(`Opening Google Calendar for ${feed.label} — tap Add to auto-sync daily times.`);
      }
    } catch (err) {
      console.warn("Calendar subscription error:", err);
      showMsg("Could not build the calendar link right now. Please try again.");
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

    // Alarm Controls (syncs real Cloudflare Web Push + in-app chime!)
    const alarmToggle = document.getElementById("salah-alarm-toggle");
    alarmToggle?.addEventListener("change", async () => {
      const cfg = getAlarmConfig();
      cfg.enabled = alarmToggle.checked;
      global.DhikrFarmStore.saveState(appState);
      global.DhikrFarmSound?.haptic("light", appState.settings?.hapticsEnabled !== false);
      syncAlarmUI();
      if (cfg.enabled) {
        startAlarmScheduler();
        await syncWebPushSubscription(true);
      } else {
        await syncWebPushSubscription(false);
      }
    });

    const offsetSel = document.getElementById("salah-alarm-offset");
    offsetSel?.addEventListener("change", () => {
      const cfg = getAlarmConfig();
      cfg.offsetMins = Number(offsetSel.value) || 0;
      global.DhikrFarmStore.saveState(appState);
      syncAlarmUI();
      if (cfg.enabled) syncWebPushSubscription(false);
    });

    document.querySelectorAll("[data-alarm-prayer]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const p = btn.getAttribute("data-alarm-prayer");
        const cfg = getAlarmConfig();
        cfg[p] = !cfg[p];
        global.DhikrFarmStore.saveState(appState);
        global.DhikrFarmSound?.haptic("light", appState.settings?.hapticsEnabled !== false);
        syncAlarmUI();
        if (cfg.enabled) syncWebPushSubscription(false);
      });
    });

    document.getElementById("salah-alarm-test-btn")?.addEventListener("click", () => {
      triggerTestAlarmAndPush();
    });

    // Restore active badge if user already subscribed previously
    if (getAlarmConfig().enabled) {
      getExistingPushSubscription().then((sub) => {
        if (sub) {
          pushSyncState = "active";
          syncAlarmUI();
        }
      });
    }

    document.getElementById("salah-sub-calendar-btn")?.addEventListener("click", () => {
      handleCalendarSubscribe();
    });

    document.getElementById("qibla-calibrate-btn")?.addEventListener("click", () => {
      calibrateQiblaLocation();
    });

    // On Android touch devices, attach passive absolute compass silently so the floating sky Qibla points live too!
    const needsIosPerm = typeof window.DeviceOrientationEvent?.requestPermission === "function";
    const isTouchMobile =
      /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || "") ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    if (typeof window.DeviceOrientationEvent !== "undefined" && isTouchMobile && !needsIosPerm) {
      attachCompassListeners();
    }

    document.addEventListener("visibilitychange", () => {
      if (document.hidden) {
        detachCompassListeners();
      } else if (qiblaCompassEnabled) {
        attachCompassListeners();
      }
    });
  }

  /* ==================== QIBLA DIRECTION & LIVE COMPASS ==================== */
  const KAABA_LAT = 21.422487;
  const KAABA_LNG = 39.826206;
  let qiblaListenerActive = false;
  let qiblaCompassEnabled = false;
  let qiblaModalOpen = false;
  let qiblaWasAligned = false;
  let qiblaSmoothHeading = null;
  let qiblaNeedsFigure8 = false;
  let qiblaCalibrating = false;

  function computeQiblaBearing(lat, lng) {
    const toRad = (d) => (d * Math.PI) / 180;
    const phi1 = toRad(lat);
    const phi2 = toRad(KAABA_LAT);
    const dLam = toRad(KAABA_LNG - lng);
    const y = Math.sin(dLam);
    const x = Math.cos(phi1) * Math.tan(phi2) - Math.sin(phi1) * Math.cos(dLam);
    return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
  }

  function bearingToCardinal(deg) {
    const dirs = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"];
    return dirs[Math.round((((deg % 360) + 360) % 360) / 22.5) % 16];
  }

  function computeTiltCompensatedHeading(alpha, beta, gamma) {
    // When held fairly flat, (360 - alpha) is exact without Euler flip near beta = 0
    if (typeof beta !== "number" || typeof gamma !== "number" || (Math.abs(beta) <= 35 && Math.abs(gamma) <= 35)) {
      return (360 - alpha + 360) % 360;
    }
    const d2r = Math.PI / 180;
    const a = alpha * d2r;
    const b = beta * d2r;
    const g = gamma * d2r;
    const cA = Math.cos(a), sA = Math.sin(a);
    const sB = Math.sin(b);
    const cG = Math.cos(g), sG = Math.sin(g);
    const vx = -cA * sG - sA * sB * cG;
    const vy = -sA * sG + cA * sB * cG;
    if (Math.hypot(vx, vy) < 1e-4) {
      return (360 - alpha + 360) % 360;
    }
    return ((Math.atan2(vx, vy) * 180) / Math.PI + 360) % 360;
  }

  function getQiblaInfo() {
    let lat = FALLBACK_COORDS.latitude;
    let lng = FALLBACK_COORDS.longitude;
    let label = FALLBACK_COORDS.label;

    if (typeof lastCoords?.latitude === "number" && typeof lastCoords?.longitude === "number") {
      lat = lastCoords.latitude;
      lng = lastCoords.longitude;
      label = lastCoords.label || lastLocationLabel || label;
    } else if (appState?.salah?.mode === "manual" && appState.salah.city) {
      const target = appState.salah.city.trim().toLowerCase();
      const preset = (global.DhikrFarmData?.POPULAR_CITIES || []).find((c) => c.city.toLowerCase() === target);
      if (preset) {
        lat = preset.lat;
        lng = preset.lng;
        label = `${preset.city}, ${preset.country}`;
      } else if (typeof appState.salah.cached?.lat === "number" && typeof appState.salah.cached?.lng === "number") {
        lat = appState.salah.cached.lat;
        lng = appState.salah.cached.lng;
        label = appState.salah.cached.label || `${appState.salah.city}, ${appState.salah.country}`;
      }
    } else if (typeof appState?.salah?.cached?.lat === "number" && typeof appState?.salah?.cached?.lng === "number") {
      lat = appState.salah.cached.lat;
      lng = appState.salah.cached.lng;
      label = appState.salah.cached.label || lastLocationLabel || label;
    }

    const bearing = computeQiblaBearing(lat, lng);
    const rounded = Math.round(bearing) % 360;
    const distKm = Math.round(distanceKm(lat, lng, KAABA_LAT, KAABA_LNG));
    const hasLiveCompass = qiblaSmoothHeading !== null;
    const liveDiff = hasLiveCompass
      ? Math.abs((((bearing - qiblaSmoothHeading) + 540) % 360) - 180)
      : null;

    return {
      bearing,
      rounded,
      cardinal: bearingToCardinal(bearing),
      distanceKm: distKm,
      label,
      lat,
      lng,
      liveHeading: qiblaSmoothHeading,
      hasLiveCompass,
      isAligned: liveDiff !== null && liveDiff <= 7
    };
  }

  function updateQiblaStaticUI() {
    const info = getQiblaInfo();
    const locEl = document.getElementById("qibla-location-meta");
    const bearEl = document.getElementById("qibla-bearing-text");
    const distEl = document.getElementById("qibla-distance-text");
    const needle = document.getElementById("qibla-needle-group");
    if (locEl) locEl.textContent = `${info.label} → Makkah`;
    if (bearEl) bearEl.textContent = `${info.rounded}° ${info.cardinal}`;
    if (distEl) distEl.textContent = `${info.distanceKm.toLocaleString()} km to the Kaaba`;
    if (needle) needle.setAttribute("transform", `rotate(${info.bearing.toFixed(1)} 120 120)`);
    return info;
  }

  function handleCompassOrientation(ev) {
    let heading = null;
    if (typeof ev.webkitCompassHeading === "number" && !Number.isNaN(ev.webkitCompassHeading)) {
      heading = ev.webkitCompassHeading;
      qiblaNeedsFigure8 =
        typeof ev.webkitCompassAccuracy === "number" &&
        (ev.webkitCompassAccuracy < 0 || ev.webkitCompassAccuracy > 25);
    } else if (typeof ev.alpha === "number" && !Number.isNaN(ev.alpha)) {
      if (ev.absolute === true || ev.type === "deviceorientationabsolute") {
        heading = computeTiltCompensatedHeading(ev.alpha, ev.beta, ev.gamma);
        qiblaNeedsFigure8 = false;
      }
    }
    if (heading === null) return;
    const screenAngle = Number(window.screen?.orientation?.angle ?? window.orientation ?? 0) || 0;
    heading = (heading + screenAngle + 360) % 360;

    // Shortest-arc smoothing so crossing 359° <-> 0° never spins backwards
    if (qiblaSmoothHeading === null) {
      qiblaSmoothHeading = heading;
    } else {
      let delta = ((heading - qiblaSmoothHeading + 540) % 360) - 180;
      qiblaSmoothHeading = (qiblaSmoothHeading + delta * 0.25 + 360) % 360;
    }

    if (!qiblaModalOpen) return;

    const info = getQiblaInfo();
    const rose = document.getElementById("qibla-compass-rose");
    if (rose) {
      rose.setAttribute("transform", `rotate(${(-qiblaSmoothHeading).toFixed(1)} 120 120)`);
    }

    const diff = Math.abs((((info.bearing - qiblaSmoothHeading) + 540) % 360) - 180);
    const aligned = diff <= 7;
    const dialWrap = document.getElementById("qibla-dial-wrap");
    const statusEl = document.getElementById("qibla-status-pill");

    dialWrap?.classList.toggle("is-aligned", aligned);
    statusEl?.classList.toggle("is-aligned", aligned);

    if (aligned && !qiblaWasAligned) {
      global.DhikrFarmSound?.haptic("light", appState?.settings?.hapticsEnabled !== false);
    }
    qiblaWasAligned = aligned;

    if (statusEl && !qiblaCalibrating) {
      if (aligned) {
        statusEl.textContent = "Facing Qibla! May Allah accept your prayer.";
      } else {
        const turnDir = (((info.bearing - qiblaSmoothHeading) + 360) % 360) < 180 ? "right" : "left";
        const calTip = qiblaNeedsFigure8 ? " (wave phone in figure-8 to calibrate)" : "";
        statusEl.textContent = `Turn ${turnDir} ${Math.round(diff)}° toward the Kaaba${calTip}`;
      }
    }
  }

  function attachCompassListeners() {
    qiblaCompassEnabled = true;
    if (qiblaListenerActive) return;
    qiblaListenerActive = true;
    window.addEventListener("deviceorientationabsolute", handleCompassOrientation, true);
    window.addEventListener("deviceorientation", handleCompassOrientation, true);
  }

  function detachCompassListeners() {
    if (!qiblaListenerActive) return;
    window.removeEventListener("deviceorientationabsolute", handleCompassOrientation, true);
    window.removeEventListener("deviceorientation", handleCompassOrientation, true);
    qiblaListenerActive = false;
  }

  function closeQiblaModal() {
    qiblaModalOpen = false;
    qiblaWasAligned = false;
  }

  async function calibrateQiblaLocation() {
    if (qiblaCalibrating) return;
    const btn = document.getElementById("qibla-calibrate-btn");
    const statusEl = document.getElementById("qibla-status-pill");
    global.DhikrFarmSound?.haptic("light", appState?.settings?.hapticsEnabled !== false);

    qiblaCalibrating = true;
    if (btn) {
      btn.disabled = true;
      btn.innerHTML = `<span class="material-symbols-rounded mi mi-btn" aria-hidden="true">my_location</span><span>Calibrating...</span>`;
    }
    if (statusEl) {
      statusEl.classList.remove("is-aligned");
      statusEl.textContent = "Enabling live compass & detecting your GPS location...";
    }

    // 1. Enable live compass FIRST synchronously inside click gesture (required by iOS Safari!)
    let compassStatus = "unsupported"; // active | denied | unsupported
    const hasSensorApi = typeof window.DeviceOrientationEvent !== "undefined";
    const needsIosPerm = typeof window.DeviceOrientationEvent?.requestPermission === "function";
    const isTouchMobile =
      /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || "") ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

    if (hasSensorApi && (needsIosPerm || isTouchMobile)) {
      try {
        if (needsIosPerm) {
          const perm = await window.DeviceOrientationEvent.requestPermission();
          if (perm === "granted") {
            qiblaSmoothHeading = null;
            attachCompassListeners();
            compassStatus = "active";
          } else {
            compassStatus = "denied";
          }
        } else {
          qiblaSmoothHeading = null;
          attachCompassListeners();
          compassStatus = "active";
        }
      } catch (_) {
        compassStatus = "denied";
      }
    }

    // 2. Refresh exact high-accuracy GPS location & sync bearing + Salah times
    let gpsNote = "";
    try {
      const coords = await getFreshGpsCoords();
      lastCoords = coords;
      if (appState?.salah) {
        appState.salah.mode = "auto";
        appState.salah.cached = {
          ...(appState.salah.cached || {}),
          lat: coords.latitude,
          lng: coords.longitude,
          label: coords.label
        };
        global.DhikrFarmStore.saveState(appState);
      }
      const info = updateQiblaStaticUI();
      const accNote = coords.accuracy && coords.accuracy <= 200 ? ` (±${coords.accuracy}m)` : "";
      gpsNote = `Calibrated for ${info.label}${accNote} · ${info.rounded}° ${info.cardinal}`;
      if (appState) {
        loadSalah(appState, "auto", coords).catch(() => {});
      }
    } catch (err) {
      const code = err?.code;
      if (err?.message === "unsupported") {
        gpsNote = "GPS unavailable — using saved city";
      } else if (code === 1) {
        gpsNote = "Location permission blocked — using saved city";
      } else if (code === 3) {
        gpsNote = "GPS timed out — using saved city";
      } else {
        gpsNote = "Could not lock GPS — using saved city";
      }
    } finally {
      qiblaCalibrating = false;
      if (btn) {
        btn.disabled = false;
        btn.innerHTML = `<span class="material-symbols-rounded mi mi-btn" aria-hidden="true">my_location</span><span>Calibrate (Location &amp; Compass)</span>`;
      }
    }

    if (statusEl) {
      if (compassStatus === "active") {
        statusEl.textContent = `${gpsNote}. Live compass active — hold phone flat and turn gently.`;
      } else if (compassStatus === "denied") {
        statusEl.textContent = `${gpsNote}. Compass permission denied — align North (N) up.`;
      } else {
        statusEl.textContent = `${gpsNote}. Point North (N) up to align with Qibla.`;
      }
    }
  }

  function openQiblaModal() {
    qiblaModalOpen = true;
    updateQiblaStaticUI();
    const dialWrap = document.getElementById("qibla-dial-wrap");
    const statusEl = document.getElementById("qibla-status-pill");
    const rose = document.getElementById("qibla-compass-rose");

    dialWrap?.classList.remove("is-aligned");
    statusEl?.classList.remove("is-aligned");
    if (rose) {
      rose.setAttribute(
        "transform",
        `rotate(${qiblaSmoothHeading !== null ? (-qiblaSmoothHeading).toFixed(1) : "0"} 120 120)`
      );
    }

    const needsIosPerm = typeof window.DeviceOrientationEvent?.requestPermission === "function";
    const hasSensorApi = typeof window.DeviceOrientationEvent !== "undefined";
    const isTouchMobile =
      /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || "") ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

    if (qiblaSmoothHeading !== null) {
      if (statusEl) statusEl.textContent = "Live compass active — turn gently, or tap Calibrate to refresh GPS.";
    } else if (hasSensorApi && isTouchMobile && !needsIosPerm) {
      attachCompassListeners();
      if (statusEl) statusEl.textContent = "Hold phone flat and turn gently, or tap Calibrate to lock exact GPS.";
    } else if (needsIosPerm) {
      if (statusEl) statusEl.textContent = "Tap Calibrate below to turn on live compass & lock exact GPS.";
    } else {
      if (statusEl) statusEl.textContent = "Point North (N) up to align with Qibla, or tap Calibrate for exact location.";
    }
  }

  global.DhikrFarmSalah = {
    initSalahUI,
    setState,
    loadSalah,
    getCurrentPrayerPeriod,
    syncWebPushSubscription,
    getPushSyncState: () => pushSyncState,
    getQiblaInfo,
    openQiblaModal,
    closeQiblaModal
  };
})(window);
