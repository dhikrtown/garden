/* Dhikr Farm — Natural Open-Field 1-by-1 Planting Mode
 * Painterly estate grass meadow, smooth auto-centering to the active plant line,
 * juicy tree-pop animation, and goal-reached completion callback.
 */
(function (global) {
  let sessionToken = 0;
  let session = {
    active: false,
    dhikr: null,
    target: 33,
    count: 0,
    contextLabel: "",
    doneButtonLabel: "+ Add More",
    goldenIndices: new Set()
  };

  function getSpriteUrl(key) {
    return global.DhikrAssets.getAssetPath(key);
  }

  function getSlotsPerRow() {
    return window.innerWidth <= 640 ? 3 : 4;
  }

  function centerSlotInViewport(slot, smooth = true) {
    const scrollEl = document.getElementById("planting-scroll");
    if (!scrollEl || !slot) return;
    const slotRect = slot.getBoundingClientRect();
    const scRect = scrollEl.getBoundingClientRect();
    const targetTop =
      scrollEl.scrollTop +
      (slotRect.top - scRect.top) -
      scRect.height * 0.46 +
      slotRect.height * 0.5;
    scrollEl.scrollTo({
      top: Math.max(0, targetTop),
      behavior: smooth ? "smooth" : "auto"
    });
  }

  function markActiveRow(slotIdx) {
    document.querySelectorAll(".plant-row.is-current-row").forEach((r) => r.classList.remove("is-current-row"));
    const slot = document.getElementById(`plant-slot-${slotIdx}`);
    const row = slot?.closest(".plant-row");
    if (row) row.classList.add("is-current-row");
  }

  let lastPerRow = getSlotsPerRow();

  function buildFieldGrid(container) {
    container.innerHTML = "";
    const perRow = getSlotsPerRow();
    lastPerRow = perRow;
    const rows = Math.ceil(session.target / perRow);

    for (let r = 0; r < rows; r++) {
      const rowEl = document.createElement("div");
      rowEl.className = "plant-row";
      rowEl.style.gridTemplateColumns = `repeat(${perRow}, var(--slot-size))`;

      // Full-width horizontal Gate.png stone strip running right behind every row's tree trunks
      const strip = document.createElement("div");
      strip.className = "row-gate-strip";
      strip.setAttribute("aria-hidden", "true");
      rowEl.appendChild(strip);

      for (let c = 0; c < perRow; c++) {
        const idx = r * perRow + c;
        if (idx >= session.target) break;
        const slot = document.createElement("div");
        slot.className = "plant-slot";
        slot.id = `plant-slot-${idx}`;

        // Keep vertical baseline locked to the horizontal Gate.png path so trunks & roots never float
        const jitterX = Math.round(Math.sin(idx * 12.9898) * 2);
        slot.style.setProperty("--jx", `${jitterX}px`);
        slot.style.setProperty("--jy", `0px`);

        rowEl.appendChild(slot);
      }

      container.appendChild(rowEl);
    }
  }

  function renderTreeIntoSlot(idx, isGolden, animate = true) {
    const slot = document.getElementById(`plant-slot-${idx}`);
    if (!slot) return null;
    const styleKey = isGolden ? "tree_golden" : `tree_${session.dhikr?.plantStyle || "olive"}`;
    const treeUrl = getSpriteUrl(styleKey);
    const swayDelay = ((idx * 0.47) % 3.6).toFixed(2);

    slot.classList.add("is-planted");
    if (isGolden) slot.classList.add("is-golden");
    slot.innerHTML = `
      <img class="tree-shadow-img" src="assets/image_12.png" alt="" aria-hidden="true" />
      <div class="tree-pop ${animate ? "do-pop" : ""}">
        <img class="pixel-tree-img" style="animation-delay: -${swayDelay}s" src="${treeUrl}" alt="Planted tree ${idx + 1}" />
      </div>
      ${isGolden ? `<span class="golden-star-badge material-symbols-rounded" aria-hidden="true">star</span>` : ""}
    `;
    return slot;
  }

  function spawnTapFloater(container, clientX, clientY, countNum, isGolden) {
    const rect = container.getBoundingClientRect();
    const floater = document.createElement("div");
    floater.className = `tap-floater ${isGolden ? "is-golden" : ""}`;
    const lx = clientX ? clientX - rect.left : rect.width / 2;
    const ly = clientY ? clientY - rect.top : rect.height / 2;
    floater.style.left = `${lx}px`;
    floater.style.top = `${ly}px`;
    floater.innerHTML = isGolden
      ? `<span class="material-symbols-rounded mi mi-star-floater" aria-hidden="true">star</span> ${countNum} GOLDEN!`
      : `${countNum}`;
    container.appendChild(floater);
    setTimeout(() => floater.remove(), 820);
  }

  function updateSessionHUD() {
    const d = session.dhikr;
    if (!d) return;
    const ctxEl = document.getElementById("plant-hud-context");
    if (ctxEl) {
      ctxEl.textContent = session.contextLabel || "";
      ctxEl.classList.toggle("hidden", !session.contextLabel);
    }

    const nameEl = document.getElementById("plant-hud-name");
    nameEl.textContent = d.name;
    nameEl.classList.toggle("is-long", d.name.length > 48);

    const mn = document.getElementById("plant-hud-meaning");
    mn.textContent = d.meaning || d.desc || "";
    mn.classList.toggle("hidden", !(d.meaning || d.desc));

    const ar = document.getElementById("plant-hud-arabic");
    ar.textContent = d.arabic || "";
    ar.classList.toggle("hidden", !d.arabic);

    document.getElementById("plant-hud-count").textContent = `${session.count} / ${session.target}`;
    const pct = Math.min(100, (session.count / Math.max(1, session.target)) * 100);
    document.getElementById("plant-hud-progress").style.width = `${pct}%`;
    const hint = document.querySelector(".planting-hint-banner");
    if (hint) hint.classList.toggle("hidden", session.count > 0);
    const tapLabel = document.getElementById("plant-tap-btn-label");
    if (tapLabel) {
      tapLabel.textContent = session.count >= session.target ? (session.doneButtonLabel || "+ Add More") : "Plant +1";
    }
  }

  function startSession(dhikr, targetCount, options = {}) {
    sessionToken += 1;
    session = {
      active: true,
      dhikr,
      target: Math.max(1, Math.min(1000, Number(targetCount) || dhikr.defaultTarget || 33)),
      count: 0,
      contextLabel: options?.contextLabel || "",
      doneButtonLabel: options?.doneButtonLabel || "+ Add More",
      goldenIndices: new Set()
    };

    const grid = document.getElementById("planting-grid");
    buildFieldGrid(grid);
    updateSessionHUD();
    markActiveRow(0);

    // Center row 1 smoothly in the planting meadow as soon as the screen renders
    requestAnimationFrame(() => {
      const firstSlot = document.getElementById("plant-slot-0");
      centerSlotInViewport(firstSlot, false);
    });
  }

  function extendSession(additionalCount) {
    const add = Math.max(1, Math.min(500, Number(additionalCount) || 33));
    const prevCount = session.count;
    session.target += add;
    session.active = true;

    const grid = document.getElementById("planting-grid");
    buildFieldGrid(grid);
    for (let i = 0; i < prevCount; i++) {
      renderTreeIntoSlot(i, session.goldenIndices.has(i), false);
    }
    updateSessionHUD();
    markActiveRow(prevCount);

    requestAnimationFrame(() => {
      const nextSlot = document.getElementById(`plant-slot-${prevCount}`);
      centerSlotInViewport(nextSlot, true);
    });
  }

  function isAtGoal() {
    return Boolean(!session.active && session.dhikr && session.count >= session.target);
  }

  function handlePlantTap(state, clientX, clientY, callbacks) {
    if (!session.dhikr) return;
    // Never get stuck if user dismissed the Goal Reached modal — tapping re-opens Add More / Change Dhikr!
    if (isAtGoal()) {
      if (callbacks?.onGoalReopen) {
        const dhikrTotal = global.DhikrFarmStore.getDhikrCount(state, session.dhikr.id);
        callbacks.onGoalReopen({ ...session, dhikrTotal });
      }
      return;
    }
    if (!session.active || session.count >= session.target) return;

    const result = global.DhikrFarmStore.plantOneTree(state, session.dhikr.id, Boolean(session.dhikr?.transient));
    const idx = session.count;
    session.count += 1;
    if (result.goldenUnlocked) session.goldenIndices.add(idx);

    const slot = renderTreeIntoSlot(idx, result.goldenUnlocked, true);
    updateSessionHUD();

    const soundOn = state.settings.soundEnabled !== false;
    const hapticsOn = state.settings.hapticsEnabled !== false;
    if (result.goldenUnlocked) {
      global.DhikrFarmSound.playMilestone(soundOn);
      global.DhikrFarmSound.haptic("milestone", hapticsOn);
    } else {
      global.DhikrFarmSound.playWaterTap(soundOn);
      global.DhikrFarmSound.haptic("tap", hapticsOn);
    }

    const grid = document.getElementById("planting-grid");
    spawnTapFloater(grid, clientX, clientY, session.count, result.goldenUnlocked);

    // Center smoothly on the newly planted line!
    markActiveRow(idx);
    centerSlotInViewport(slot, true);

    if (callbacks?.onPlanted) {
      callbacks.onPlanted(result);
    }

    if (session.count >= session.target) {
      session.active = false;
      const completedToken = sessionToken;
      global.DhikrFarmSound.playMilestone(soundOn);
      global.DhikrFarmSound.haptic("milestone", hapticsOn);
      if (callbacks?.onComplete) {
        const snapshot = { ...session, dhikrTotal: result.dhikrTotal };
        // Brief beat so the final tree finishes its spring pop before transitioning!
        setTimeout(() => {
          if (completedToken === sessionToken) {
            callbacks.onComplete(snapshot);
          }
        }, 340);
      }
    }
  }

  function stopSession() {
    sessionToken += 1;
    session.active = false;
  }

  // Rebuild grid cleanly if user rotates phone / resizes across mobile<->desktop column breakpoint mid-session
  let resizeTimer = null;
  window.addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      if (!session.dhikr) return;
      const nextPerRow = getSlotsPerRow();
      if (nextPerRow === lastPerRow) return;
      const grid = document.getElementById("planting-grid");
      if (!grid || !grid.childElementCount) return;
      buildFieldGrid(grid);
      for (let i = 0; i < session.count; i++) {
        renderTreeIntoSlot(i, session.goldenIndices.has(i), false);
      }
      const focusIdx = Math.max(0, Math.min(session.count - 1, session.target - 1));
      markActiveRow(focusIdx);
      centerSlotInViewport(document.getElementById(`plant-slot-${focusIdx}`), false);
    }, 120);
  });

  global.DhikrPlantingField = {
    startSession,
    extendSession,
    handlePlantTap,
    stopSession,
    getSpriteUrl
  };
})(window);
