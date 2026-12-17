/* Dhikr Farm — Salah Times module (AlAdhan API + browser-saved location) */
(function (global) {
  const PRAYERS = ["Fajr", "Sunrise", "Dhuhr", "Asr", "Maghrib", "Isha"];
  const FALLBACK_COORDS = { latitude: 3.139, longitude: 101.6869, label: "Kuala Lumpur (default)" };

  let appState = null;
  let lastTimings = null;
  let countdownTimer = null;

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

  function getBrowserCoords() {
    return new Promise((resolve) => {
      if (!navigator.geolocation) {
        resolve(FALLBACK_COORDS);
        return;
      }
      navigator.geolocation.getCurrentPosition(
        (pos) =>
          resolve({
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
            label: "Your location"
          }),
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
      const dateStr = json?.data?.date?.readable || "Today";
      const hijri = json?.data?.date?.hijri;
      const hijriStr = hijri ? `${hijri.day} ${hijri.month?.en || ""} ${hijri.year} AH` : "";

      if (state?.salah) {
        state.salah.cached = { timings, label: labelText, dateStr, hijriStr };
        global.DhikrFarmStore.saveState(state);
      }

      if (metaEl) {
        metaEl.textContent = `${labelText} • ${dateStr}${hijriStr ? ` • ${hijriStr}` : ""}`;
      }
      renderSalahCards(timings);

      clearInterval(countdownTimer);
      countdownTimer = setInterval(updateNextBanner, 30000);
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
      const url = new URL("https://api.aladhan.com/v1/timings");
      url.searchParams.set("latitude", String(coords.latitude));
      url.searchParams.set("longitude", String(coords.longitude));
      url.searchParams.set("method", String(method));
      await fetchTimings(url, coords.label, state);
    }
  }

  function setState(state) {
    appState = state;
    const cityInput = document.getElementById("salah-city");
    const countryInput = document.getElementById("salah-country");
    if (cityInput) cityInput.value = state.salah?.city || "";
    if (countryInput) countryInput.value = state.salah?.country || "";
    if (state.salah?.cached?.timings && !lastTimings) {
      lastTimings = state.salah.cached.timings;
      renderSalahCards(lastTimings);
    }
  }

  function initSalahUI(state) {
    appState = state;
    const presetSelect = document.getElementById("salah-preset");
    const cityInput = document.getElementById("salah-city");
    const countryInput = document.getElementById("salah-country");
    const form = document.getElementById("salah-form");
    const autoBtn = document.getElementById("salah-auto-btn");

    if (presetSelect) {
      presetSelect.innerHTML =
        `<option value="">Quick city presets...</option>` +
        global.DhikrFarmData.POPULAR_CITIES.map(
          (c, i) => `<option value="${i}">${c.city}, ${c.country}</option>`
        ).join("");

      presetSelect.addEventListener("change", () => {
        const idx = Number(presetSelect.value);
        const picked = global.DhikrFarmData.POPULAR_CITIES[idx];
        if (!picked || !appState) return;
        if (cityInput) cityInput.value = picked.city;
        if (countryInput) countryInput.value = picked.country;
        appState.salah.mode = "manual";
        appState.salah.city = picked.city;
        appState.salah.country = picked.country;
        global.DhikrFarmStore.saveState(appState);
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
        global.DhikrFarmStore.saveState(appState);
        loadSalah(appState, "manual");
      });
    }

    if (autoBtn) {
      autoBtn.addEventListener("click", () => {
        if (!appState) return;
        appState.salah.mode = "auto";
        global.DhikrFarmStore.saveState(appState);
        loadSalah(appState, "auto");
      });
    }
  }

  global.DhikrFarmSalah = {
    initSalahUI,
    setState,
    loadSalah
  };
})(window);
