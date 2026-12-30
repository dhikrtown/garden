/* Dhikr Farm — Cozy RPG Daily Quest Board for Dua & Adhkar + Per-Salah & Daily Auto-Reset */
(function (global) {
  let appState = null;
  let activeCategoryId = "morning";
  let screenView = "board"; // "board" (Daily Quest Overview) | "detail" (Active Adhkar Checklist)
  let reminderIntervalId = null;

  function isChecklistCategory(catId) {
    return catId !== "daily" && catId !== "rabbana";
  }

  function todayStr() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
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

  function getCategories() {
    return global.DhikrFarmDuaData?.DUA_CATEGORIES || [];
  }

  function getCategory(id) {
    return getCategories().find((c) => c.id === id) || getCategories()[0] || null;
  }

  function getSalahPeriod() {
    if (global.DhikrFarmSalah?.getCurrentPrayerPeriod) {
      return global.DhikrFarmSalah.getCurrentPrayerPeriod();
    }
    const now = new Date();
    const h = now.getHours();
    const fmt = (d) =>
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    if (h < 5) {
      const y = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
      return { prayer: "Isha", slotKey: `${fmt(y)}:Isha`, nextPrayer: "Fajr", nextTime: "5:00 AM" };
    }
    if (h < 12) return { prayer: "Fajr", slotKey: `${fmt(now)}:Fajr`, nextPrayer: "Dhuhr", nextTime: "12:00 PM" };
    if (h < 15) return { prayer: "Dhuhr", slotKey: `${fmt(now)}:Dhuhr`, nextPrayer: "Asr", nextTime: "3:30 PM" };
    if (h < 18) return { prayer: "Asr", slotKey: `${fmt(now)}:Asr`, nextPrayer: "Maghrib", nextTime: "6:00 PM" };
    if (h < 19) return { prayer: "Maghrib", slotKey: `${fmt(now)}:Maghrib`, nextPrayer: "Isha", nextTime: "7:30 PM" };
    return { prayer: "Isha", slotKey: `${fmt(now)}:Isha`, nextPrayer: "Fajr", nextTime: "5:00 AM" };
  }

  function formatResetCountdown() {
    const now = new Date();
    const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 0);
    const diffMins = Math.max(1, Math.round((midnight - now) / 60000));
    const hrs = Math.floor(diffMins / 60);
    const mins = diffMins % 60;
    if (hrs <= 0) return `${mins}m`;
    return `${hrs}h ${String(mins).padStart(2, "0")}m`;
  }

  function ensureDuaState(state) {
    const target = state || appState;
    if (!target) return null;
    if (!target.dua || typeof target.dua !== "object") {
      target.dua = {
        date: todayStr(),
        salahSlot: null,
        counts: {},
        completedDays: 0,
        lastCompletedDate: null
      };
    }
    if ("reminderEnabled" in target.dua) {
      delete target.dua.reminderEnabled;
    }
    if (!target.dua.counts || typeof target.dua.counts !== "object") {
      target.dua.counts = {};
    }

    let dirty = false;
    const today = todayStr();
    // 1. Daily reset at midnight for Morning, Evening, Before Sleep & Daily Duas (even if incomplete)
    if (target.dua.date !== today) {
      target.dua.date = today;
      for (const key of Object.keys(target.dua.counts)) {
        if (!key.startsWith("salah-")) delete target.dua.counts[key];
      }
      dirty = true;
    }

    // 2. Per-prayer reset for After Salah whenever a new Salah time enters (Fajr, Dhuhr, Asr, Maghrib, Isha)
    const period = getSalahPeriod();
    if (period?.slotKey && target.dua.salahSlot !== period.slotKey) {
      target.dua.salahSlot = period.slotKey;
      for (const key of Object.keys(target.dua.counts)) {
        if (key.startsWith("salah-")) delete target.dua.counts[key];
      }
      dirty = true;
    }

    if (dirty) {
      global.DhikrFarmStore?.saveState(target);
    }
    return target.dua;
  }

  function getItemCount(itemId, state = null) {
    const dua = ensureDuaState(state);
    return Math.max(0, Number(dua?.counts?.[itemId] || 0));
  }

  function getVisibleCategoryItems(catId) {
    const cat = getCategory(catId);
    if (!cat) return [];
    if (cat.id !== "salah") return cat.items;
    const prayer = getSalahPeriod()?.prayer;
    if (!prayer) return cat.items;
    return cat.items.filter((item) => !Array.isArray(item.prayers) || item.prayers.includes(prayer));
  }

  function getCategoryProgress(catId, state = null) {
    const items = getVisibleCategoryItems(catId);
    if (!items.length) return { done: 0, total: 0, anyStarted: false, allDone: false };
    let done = 0;
    let anyStarted = false;
    for (const item of items) {
      const c = getItemCount(item.id, state);
      if (c > 0) anyStarted = true;
      if (c >= (item.count || 1)) done += 1;
    }
    const total = items.length;
    return { done, total, anyStarted, allDone: total > 0 && done >= total };
  }

  function getActiveWindowCategoryId() {
    const h = new Date().getHours();
    if (h >= 4 && h < 15) return "morning";
    if (h >= 15 && h < 21) return "evening";
    return "sleep";
  }

  function getDailyReminderSummary(state = null) {
    const h = new Date().getHours();
    let categoryId = "morning";
    let windowLabel = "Morning Adhkar";
    let windowTip = "Best between Fajr and Sunrise";

    if (h >= 4 && h < 15) {
      categoryId = "morning";
      windowLabel = "Morning Adhkar";
      windowTip = h < 12 ? "Best between Fajr and Sunrise" : "You can still complete your Morning Adhkar today";
    } else if (h >= 15 && h < 21) {
      categoryId = "evening";
      windowLabel = "Evening Adhkar";
      windowTip = "Best between Asr and Maghrib";
    } else {
      categoryId = "sleep";
      windowLabel = "Before Sleep Adhkar";
      windowTip = "End your night in peace & protection";
    }

    const prog = getCategoryProgress(categoryId, state);
    const remaining = Math.max(0, prog.total - prog.done);
    let promptText = "";
    if (prog.allDone) {
      promptText = `MashaAllah! All ${prog.total} ${windowLabel} completed today. May Allah keep you protected.`;
    } else if (prog.done > 0) {
      promptText = `${windowLabel}: ${prog.done}/${prog.total} done today (${remaining} left). Tap the house (Dua) to continue.`;
    } else {
      promptText = `${windowTip}. Tap the cozy house (Dua) to start your ${windowLabel}.`;
    }

    return {
      categoryId,
      windowLabel,
      windowTip,
      done: prog.done,
      total: prog.total,
      remaining,
      allDone: prog.allDone,
      promptText
    };
  }

  function showDuaToast(msg) {
    const el = document.getElementById("toast");
    if (!el) return;
    el.textContent = msg;
    el.classList.remove("hidden");
    clearTimeout(showDuaToast._timer);
    showDuaToast._timer = setTimeout(() => el.classList.add("hidden"), 2500);
  }

  function syncScreenVisibility() {
    const isDetail = screenView === "detail";
    const showProgress = isDetail && isChecklistCategory(activeCategoryId);
    document.getElementById("dua-board-head")?.classList.toggle("hidden", isDetail);
    document.getElementById("dua-board-view")?.classList.toggle("hidden", isDetail);
    document.getElementById("dua-detail-head")?.classList.toggle("hidden", !isDetail);
    document.getElementById("dua-detail-progress")?.classList.toggle("hidden", !showProgress);
    document.getElementById("dua-list-body")?.classList.toggle("hidden", !isDetail);
  }

  function formatLinesHtml(str) {
    return escapeHtml(str)
      .replace(/\n\n+/g, '<span class="dua-para-gap" aria-hidden="true"></span>')
      .replace(/\n/g, "<br />");
  }

  function syncReminderBell() {
    ensureDuaState();
    const hudBtn = document.getElementById("btn-dua-reminders");
    const hudDot = document.getElementById("hud-dua-dot");
    const rem = getDailyReminderSummary();
    const hasPending = Boolean(rem && !rem.allDone);
    if (hudDot) hudDot.classList.toggle("hidden", !hasPending);
    if (hudBtn) {
      hudBtn.title = rem
        ? `${rem.windowLabel}: ${rem.done}/${rem.total} done today`
        : "Dua & Adhkar";
      hudBtn.setAttribute(
        "aria-label",
        rem ? `Dua and Adhkar — ${rem.windowLabel} ${rem.done} of ${rem.total} done today` : "Open Dua and Adhkar"
      );
    }
  }

  function renderQuestBoard() {
    const view = document.getElementById("dua-board-view");
    if (!view) return;
    const dua = ensureDuaState();
    syncReminderBell();

    const cats = getCategories();
    const dailyPillarIds = ["morning", "evening", "salah", "sleep"];
    let pillarsDone = 0;
    for (const pid of dailyPillarIds) {
      if (getCategoryProgress(pid).allDone) pillarsDone += 1;
    }
    const pillarPct = Math.round((pillarsDone / dailyPillarIds.length) * 100);
    const activeWindowId = getActiveWindowCategoryId();
    const resetIn = formatResetCountdown();
    const daysBadge =
      dua?.completedDays > 0
        ? `<span class="dua-ledger-streak"><span class="material-symbols-rounded mi" aria-hidden="true">local_fire_department</span>${dua.completedDays}d</span>`
        : "";

    view.innerHTML = `
      <section class="dua-ledger-card" aria-label="Today's Adhkar summary">
        <div class="dua-ledger-top">
          <div class="dua-ledger-title-group">
            <span class="dua-ledger-label">TODAY'S ADHKAR</span>
            ${daysBadge}
          </div>
          <span class="dua-reset-clock">
            <span class="material-symbols-rounded mi" aria-hidden="true">schedule</span>
            <span>Resets in ${escapeHtml(resetIn)}</span>
          </span>
        </div>
        <div class="dua-ledger-bar-row">
          <div class="dua-ledger-track">
            <div class="dua-ledger-fill" style="width:${pillarPct}%"></div>
            <span class="dua-ledger-bar-text">${pillarsDone} of ${dailyPillarIds.length} completed today</span>
          </div>
        </div>
      </section>

      <div class="dua-quest-list" role="list">
        ${cats
          .map((cat) => {
            const checklist = isChecklistCategory(cat.id);
            const p = checklist ? getCategoryProgress(cat.id) : { done: 0, total: cat.items.length, allDone: false };
            const pct = p.total ? Math.round((p.done / p.total) * 100) : 0;
            const isNow = checklist && cat.id === activeWindowId && !p.allDone;
            const btnLabel = !checklist ? "Read" : p.allDone ? "Done" : p.done > 0 ? "Resume" : "Go";
            const btnClass = !checklist ? "" : p.allDone ? "is-done" : p.done > 0 ? "is-progress" : "";
            return `
              <div class="dua-quest-row ${p.allDone ? "is-done" : ""} ${isNow ? "is-active-now" : ""}" role="listitem" data-open-cat="${escapeHtml(cat.id)}" tabindex="0">
                <div class="dua-quest-icon ${p.allDone ? "is-done" : ""}" aria-hidden="true">
                  <span class="material-symbols-rounded mi">${p.allDone ? "check_circle" : escapeHtml(cat.icon)}</span>
                </div>
                <div class="dua-quest-main">
                  <div class="dua-quest-title-row">
                    <h3 class="dua-quest-title">${escapeHtml(cat.title)}</h3>
                    ${isNow ? `<span class="dua-now-pill">Now</span>` : ""}
                  </div>
                  ${
                    checklist
                      ? `
                    <div class="dua-quest-bar-wrap">
                      <div class="dua-quest-track">
                        <div class="dua-quest-fill" style="width:${pct}%"></div>
                      </div>
                      <span class="dua-quest-count">${p.done}/${p.total}</span>
                    </div>
                  `
                      : ""
                  }
                </div>
                <button class="sv-btn sv-btn-green dua-quest-go ${btnClass}" type="button" data-open-cat="${escapeHtml(cat.id)}" aria-label="Open ${escapeHtml(cat.title)}">
                  ${p.allDone ? `<span class="material-symbols-rounded mi" aria-hidden="true">check</span>` : ""}
                  <span>${btnLabel}</span>
                </button>
              </div>
            `;
          })
          .join("")}
      </div>
    `;

    const openHandler = (id) => {
      if (!id) return;
      global.DhikrFarmSound?.haptic?.("light", appState?.settings?.hapticsEnabled !== false);
      openCategory(id);
    };

    view.querySelectorAll(".dua-quest-row").forEach((row) => {
      row.addEventListener("click", (ev) => {
        if (ev.target.closest("button")) return;
        openHandler(row.getAttribute("data-open-cat"));
      });
      row.addEventListener("keydown", (ev) => {
        if (ev.key === "Enter" || ev.key === " ") {
          ev.preventDefault();
          openHandler(row.getAttribute("data-open-cat"));
        }
      });
    });

    view.querySelectorAll("button[data-open-cat]").forEach((btn) => {
      btn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        openHandler(btn.getAttribute("data-open-cat"));
      });
    });
  }

  function renderDetailHeader() {
    const cat = getCategory(activeCategoryId);
    const checklist = isChecklistCategory(activeCategoryId);
    const prog = checklist ? getCategoryProgress(activeCategoryId) : { done: 0, total: cat?.items?.length || 0, anyStarted: false };
    const pct = prog.total ? Math.round((prog.done / prog.total) * 100) : 0;

    const titleEl = document.getElementById("dua-detail-title");
    const subEl = document.getElementById("dua-detail-sub");
    const fillEl = document.getElementById("dua-cat-fill");
    const resetBtn = document.getElementById("dua-cat-reset-btn");

    if (titleEl && cat) {
      titleEl.innerHTML = `<span class="material-symbols-rounded mi mi-title mi-leaf" aria-hidden="true">${escapeHtml(cat.icon)}</span><span>${escapeHtml(cat.title)}</span>`;
    }
    if (subEl && cat) {
      subEl.textContent = checklist ? `${prog.done} / ${prog.total} done` : `${prog.total} duas`;
    }
    if (fillEl) fillEl.style.width = `${pct}%`;
    if (resetBtn) resetBtn.classList.toggle("hidden", !checklist || !prog.anyStarted);
  }

  function scrollToNextIncomplete(afterIdx) {
    const items = getVisibleCategoryItems(activeCategoryId);
    const body = document.getElementById("dua-list-body");
    if (!items.length || !body) return;
    let nextIdx = -1;
    for (let i = afterIdx + 1; i < items.length; i++) {
      const it = items[i];
      if (getItemCount(it.id) < (it.count || 1)) {
        nextIdx = i;
        break;
      }
    }
    if (nextIdx < 0) return;
    const nextEl = document.getElementById(`dua-item-${items[nextIdx].id}`);
    if (!nextEl) return;
    const cRect = body.getBoundingClientRect();
    const eRect = nextEl.getBoundingClientRect();
    const elTopInScroll = body.scrollTop + (eRect.top - cRect.top);
    const targetTop =
      eRect.height >= body.clientHeight - 24
        ? Math.max(0, elTopInScroll - 12)
        : Math.max(0, elTopInScroll - (body.clientHeight - eRect.height) / 2);
    body.scrollTo({ top: targetTop, behavior: "smooth" });
  }

  function incrementDua(itemId, idx) {
    const dua = ensureDuaState();
    const cat = getCategory(activeCategoryId);
    const item = cat?.items?.find((x) => x.id === itemId);
    if (!dua || !item) return;

    const target = item.count || 1;
    const cur = getItemCount(itemId);
    if (cur >= target) return;

    const next = cur + 1;
    dua.counts[itemId] = next;

    const soundOn = appState?.settings?.soundEnabled !== false;
    const hapticOn = appState?.settings?.hapticsEnabled !== false;

    if (next >= target) {
      global.DhikrFarmSound?.playPlantSeed?.(soundOn);
      global.DhikrFarmSound?.haptic?.("success", hapticOn);
    } else {
      global.DhikrFarmSound?.playWaterTap?.(soundOn);
      global.DhikrFarmSound?.haptic?.("light", hapticOn);
    }

    const prog = getCategoryProgress(activeCategoryId);
    const today = todayStr();
    if (prog.allDone && dua.lastCompletedDate !== today) {
      dua.lastCompletedDate = today;
      dua.completedDays = (Number(dua.completedDays) || 0) + 1;
    }

    global.DhikrFarmStore?.saveState(appState);

    updateCardDOM(item, next);
    renderDetailHeader();
    syncReminderBell();

    if (next >= target) {
      if (prog.allDone) {
        showDuaToast(`MashaAllah! ${cat.title} completed.`);
      } else {
        setTimeout(() => scrollToNextIncomplete(idx), 180);
      }
    }
  }

  function resetSingleDua(itemId) {
    const dua = ensureDuaState();
    const cat = getCategory(activeCategoryId);
    const item = cat?.items?.find((x) => x.id === itemId);
    if (!dua || !item) return;
    delete dua.counts[itemId];
    global.DhikrFarmStore?.saveState(appState);
    global.DhikrFarmSound?.haptic?.("light", appState?.settings?.hapticsEnabled !== false);
    updateCardDOM(item, 0);
    renderDetailHeader();
    syncReminderBell();
  }

  function resetCategoryToday() {
    const dua = ensureDuaState();
    const cat = getCategory(activeCategoryId);
    if (!dua || !cat) return;
    for (const item of cat.items) {
      delete dua.counts[item.id];
    }
    global.DhikrFarmStore?.saveState(appState);
    global.DhikrFarmSound?.haptic?.("light", appState?.settings?.hapticsEnabled !== false);
    renderDetailHeader();
    renderCards();
    syncReminderBell();
    showDuaToast(`Reset ${cat.title}.`);
  }

  function updateCardDOM(item, count) {
    const card = document.getElementById(`dua-item-${item.id}`);
    if (!card) return;
    const target = item.count || 1;
    const done = count >= target;
    card.classList.toggle("is-done", done);
    card.classList.remove("dua-pulse");
    void card.offsetWidth;
    card.classList.add("dua-pulse");

    const pill = card.querySelector(".dua-count-pill");
    if (pill) {
      pill.classList.toggle("is-done", done);
      pill.innerHTML = done
        ? `<span class="material-symbols-rounded mi" aria-hidden="true">check_circle</span><span>Done${target > 1 ? ` (${target}×)` : ""}</span>`
        : target > 1
        ? `<span>${count} / ${target}</span>`
        : `<span class="material-symbols-rounded mi" aria-hidden="true">radio_button_unchecked</span><span>Tap</span>`;
    }

    const undoBtn = card.querySelector(".dua-undo-btn");
    if (undoBtn) {
      undoBtn.classList.toggle("hidden", count === 0);
    }

    const plantRow = card.querySelector(".dua-plant-row");
    if (plantRow) {
      plantRow.classList.toggle("hidden", done);
      const plantLbl = plantRow.querySelector(".dua-plant-label");
      if (plantLbl && !done) {
        plantLbl.textContent = getPlantButtonLabel(item, count);
      }
    }
  }

  function getPlantButtonLabel(item, currentCount) {
    const steps = Array.isArray(item.plantSteps) ? item.plantSteps : [];
    if (!steps.length) return "Plant Dhikr";
    if (steps.length > 1) {
      const sum = steps.reduce((acc, s) => acc + (Number(s.count) || 0), 0);
      return `Plant Dhikr (${sum}×)`;
    }
    const target = item.count || steps[0].count || 1;
    const remaining = Math.max(1, target - Math.max(0, Number(currentCount) || 0));
    return currentCount > 0 && remaining < target
      ? `Plant Remaining (${remaining}×)`
      : `Plant Dhikr (${target}×)`;
  }

  function launchPlantForItem(itemId) {
    const cat = getCategory(activeCategoryId);
    const item = cat?.items?.find((x) => x.id === itemId);
    if (!cat || !item || !Array.isArray(item.plantSteps) || !item.plantSteps.length) return;
    const currentCount = getItemCount(item.id);
    const target = item.count || 1;
    if (currentCount >= target) return;

    const steps = item.plantSteps.map((s) => {
      if (item.plantSteps.length === 1 && s.syncItemCount) {
        return { ...s, target: Math.max(1, target - currentCount) };
      }
      return { ...s, target: Math.max(1, Number(s.count) || 1) };
    });

    global.DhikrFarmSound?.haptic?.("light", appState?.settings?.hapticsEnabled !== false);
    global.DhikrFarmApp?.beginAdhkarPlantingSession?.({
      categoryId: cat.id,
      categoryTitle: cat.title,
      itemId: item.id,
      itemTitle: item.title,
      itemTarget: target,
      baseItemCount: currentCount,
      steps
    });
  }

  function syncAdhkarItemCount(itemId, count) {
    const dua = ensureDuaState();
    if (!dua || !itemId) return;
    dua.counts[itemId] = Math.max(0, Number(count) || 0);
    global.DhikrFarmStore?.saveState(appState);
    syncReminderBell();
  }

  function returnFromPlanting(catId, itemId, completed, itemTitle) {
    const dua = ensureDuaState();
    const cat = getCategory(catId);
    const item = cat?.items?.find((x) => x.id === itemId);
    if (completed && dua && item) {
      dua.counts[item.id] = item.count || 1;
      const prog = getCategoryProgress(catId);
      const today = todayStr();
      if (prog.allDone && dua.lastCompletedDate !== today) {
        dua.lastCompletedDate = today;
        dua.completedDays = (Number(dua.completedDays) || 0) + 1;
      }
      global.DhikrFarmStore?.saveState(appState);
    }

    activeCategoryId = catId;
    screenView = "detail";
    syncScreenVisibility();
    renderDetailHeader();
    renderCards();
    syncReminderBell();

    const visibleItems = getVisibleCategoryItems(catId);
    const itemIdx = visibleItems.findIndex((x) => x.id === itemId);
    if (completed) {
      const prog = getCategoryProgress(catId);
      if (prog.allDone) {
        showDuaToast(`MashaAllah! ${cat?.title || "Adhkar"} completed.`);
      } else {
        showDuaToast(`${itemTitle || "Dhikr"} planted & completed!`);
        if (itemIdx >= 0) {
          requestAnimationFrame(() => scrollToNextIncomplete(itemIdx));
        }
      }
    } else if (itemIdx >= 0) {
      const cardEl = document.getElementById(`dua-item-${itemId}`);
      const body = document.getElementById("dua-list-body");
      if (cardEl && body) {
        requestAnimationFrame(() => {
          const cRect = body.getBoundingClientRect();
          const eRect = cardEl.getBoundingClientRect();
          const top = body.scrollTop + (eRect.top - cRect.top) - 12;
          body.scrollTo({ top: Math.max(0, top), behavior: "auto" });
        });
      }
    }
  }

  function renderCards() {
    const body = document.getElementById("dua-list-body");
    const cat = getCategory(activeCategoryId);
    if (!body || !cat) return;
    const checklist = isChecklistCategory(cat.id);
    const items = getVisibleCategoryItems(cat.id);

    body.innerHTML =
      items
        .map((item, idx) => {
          const target = item.count || 1;
          const count = checklist ? getItemCount(item.id) : 0;
          const done = checklist && count >= target;
          const hasPlant = checklist && Array.isArray(item.plantSteps) && item.plantSteps.length > 0;
          const pillHtml = done
            ? `<span class="material-symbols-rounded mi" aria-hidden="true">check_circle</span><span>Done${target > 1 ? ` (${target}×)` : ""}</span>`
            : target > 1
            ? `<span>${count} / ${target}</span>`
            : `<span class="material-symbols-rounded mi" aria-hidden="true">radio_button_unchecked</span><span>Tap</span>`;

          return `
            <article class="dua-card ${checklist ? (done ? "is-done" : "") : "is-readonly"}" id="dua-item-${escapeHtml(item.id)}" data-dua-id="${escapeHtml(item.id)}" data-dua-idx="${idx}" ${checklist ? 'tabindex="0"' : ""}>
              <div class="dua-card-head">
                <div class="dua-card-title-wrap">
                  <span class="dua-card-num">${idx + 1}</span>
                  <h3 class="dua-card-title">${escapeHtml(item.title)}</h3>
                </div>
                ${
                  checklist
                    ? `
                  <div class="dua-card-actions">
                    <button class="dua-undo-btn ${count === 0 ? "hidden" : ""}" type="button" data-dua-undo="${escapeHtml(item.id)}" title="Reset count" aria-label="Reset count for ${escapeHtml(item.title)}">
                      <span class="material-symbols-rounded mi" aria-hidden="true">restart_alt</span>
                    </button>
                    <span class="dua-count-pill ${done ? "is-done" : ""}">${pillHtml}</span>
                  </div>
                `
                    : ""
                }
              </div>
              <div class="dua-arabic" dir="rtl" lang="ar">${formatLinesHtml(item.arabic)}</div>
              <div class="dua-translit">${formatLinesHtml(item.transliteration)}</div>
              <div class="dua-translation">${formatLinesHtml(item.translation)}</div>
              ${
                hasPlant
                  ? `
                <div class="dua-plant-row ${done ? "hidden" : ""}">
                  <button class="sv-btn sv-btn-green btn-with-icon dua-plant-btn" type="button" data-dua-plant="${escapeHtml(item.id)}">
                    <span class="material-symbols-rounded mi mi-btn" aria-hidden="true">eco</span>
                    <span class="dua-plant-label">${escapeHtml(getPlantButtonLabel(item, count))}</span>
                  </button>
                </div>
              `
                  : ""
              }
              ${
                item.virtue
                  ? `
                <details class="dua-virtue-box">
                  <summary class="dua-virtue-toggle">
                    <span class="material-symbols-rounded mi" aria-hidden="true">auto_stories</span>
                    <span>Virtue &amp; Reference</span>
                  </summary>
                  <p class="dua-virtue-text">${escapeHtml(item.virtue)}</p>
                </details>
              `
                  : ""
              }
            </article>
          `;
        })
        .join("") +
      `
      <div class="dua-detail-footer">
        <button class="sv-btn sv-btn-muted btn-with-icon" id="dua-footer-back-btn" type="button">
          <span class="material-symbols-rounded mi mi-btn" aria-hidden="true">arrow_back</span>
          <span>Back to All Adhkar</span>
        </button>
      </div>
      `;

    if (checklist) {
      body.querySelectorAll(".dua-card").forEach((card) => {
        card.addEventListener("click", (ev) => {
          if (ev.target.closest("button, details, summary, a")) return;
          const id = card.getAttribute("data-dua-id");
          const idx = Number(card.getAttribute("data-dua-idx"));
          incrementDua(id, idx);
        });
        card.addEventListener("keydown", (ev) => {
          if (ev.target.closest("button, details, summary, a")) return;
          if (ev.key === "Enter" || ev.key === " ") {
            ev.preventDefault();
            const id = card.getAttribute("data-dua-id");
            const idx = Number(card.getAttribute("data-dua-idx"));
            incrementDua(id, idx);
          }
        });
      });

      body.querySelectorAll("[data-dua-undo]").forEach((btn) => {
        btn.addEventListener("click", (ev) => {
          ev.stopPropagation();
          const id = btn.getAttribute("data-dua-undo");
          resetSingleDua(id);
        });
      });

      body.querySelectorAll("[data-dua-plant]").forEach((btn) => {
        btn.addEventListener("click", (ev) => {
          ev.stopPropagation();
          launchPlantForItem(btn.getAttribute("data-dua-plant"));
        });
      });
    }

    document.getElementById("dua-footer-back-btn")?.addEventListener("click", () => {
      global.DhikrFarmSound?.haptic?.("light", appState?.settings?.hapticsEnabled !== false);
      showBoard();
    });
  }

  function showBoard() {
    screenView = "board";
    syncScreenVisibility();
    renderQuestBoard();
    const board = document.getElementById("dua-board-view");
    if (board) board.scrollTop = 0;
  }

  function openCategory(catId) {
    activeCategoryId = catId;
    screenView = "detail";
    syncScreenVisibility();
    renderDetailHeader();
    renderCards();
    const body = document.getElementById("dua-list-body");
    if (body) body.scrollTop = 0;
  }

  function closeDetailIfOpen() {
    const modal = document.getElementById("dua-modal");
    if (!modal || modal.classList.contains("hidden")) return false;
    if (screenView !== "detail") return false;
    showBoard();
    return true;
  }

  function initDuaUI(state) {
    appState = state;
    ensureDuaState(state);
    syncReminderBell();

    document.getElementById("dua-back-btn")?.addEventListener("click", () => {
      global.DhikrFarmSound?.haptic?.("light", appState?.settings?.hapticsEnabled !== false);
      showBoard();
    });
    document.getElementById("dua-cat-reset-btn")?.addEventListener("click", resetCategoryToday);

    // Live check every 60s for prayer rollover, midnight reset & reset countdown updates
    clearInterval(reminderIntervalId);
    reminderIntervalId = setInterval(() => {
      const prevSlot = appState?.dua?.salahSlot;
      const prevDate = appState?.dua?.date;
      ensureDuaState();
      syncReminderBell();
      const modal = document.getElementById("dua-modal");
      if (modal && !modal.classList.contains("hidden")) {
        if (screenView === "board") {
          renderQuestBoard();
        } else if (appState?.dua?.salahSlot !== prevSlot || appState?.dua?.date !== prevDate) {
          renderDetailHeader();
          renderCards();
        }
      }
    }, 60 * 1000);
  }

  function setState(state) {
    appState = state;
    ensureDuaState(state);
    syncReminderBell();
    const modal = document.getElementById("dua-modal");
    if (modal && !modal.classList.contains("hidden")) {
      if (screenView === "detail") {
        renderDetailHeader();
        renderCards();
      } else {
        renderQuestBoard();
      }
    }
  }

  function onOpen(preferredCategoryId = null) {
    ensureDuaState();
    if (preferredCategoryId) {
      openCategory(preferredCategoryId);
    } else {
      showBoard();
    }
  }

  global.DhikrFarmDua = {
    initDuaUI,
    setState,
    onOpen,
    closeDetailIfOpen,
    getDailyReminderSummary,
    getCategoryProgress,
    syncAdhkarItemCount,
    returnFromPlanting
  };
})(window);
