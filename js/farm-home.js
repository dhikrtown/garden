/* Dhikr Farm — 2.5D Layered Coastal Mosque Garden Estate Engine
 * Uses coastal-garden-map-empty.png (1024x1792) + high-res atlas sprites:
 * - Grand Central Oak seated INSIDE a split back/front stone ring planter
 * - No pasted bridge or boat; Quran Pavilion on open lower-right sunlit lawn
 * - Wooden benches resting cleanly on paved plaza shoulders (never over gardens)
 * - True bench-sitting posture & strict edge-locked pathfinding (NEVER walks on water!)
 */
(function (global) {
  const MAP_ASPECT = 1024 / 1792;

  // =========================================================================
  // 1. 2.5D Y-SORTED SCENE OBJECTS
  // =========================================================================
  const SCENE_OBJECTS = [
    // Upper-Left Coastal Mosque (Salah Times landmark)
    { id: "mosque", key: "atlas_mosque", nx: 0.232, ny: 0.346, hFrac: 0.166, sortY: 0.332, shadowRx: 0.122, shadowRy: 0.019 },

    // Upper-Right Cozy Cottage
    { id: "cottage", key: "atlas_cottage", nx: 0.824, ny: 0.402, hFrac: 0.122, sortY: 0.386, shadowRx: 0.106, shadowRy: 0.017 },

    // Upper courtyard brass lamps cleanly outside the paved ring
    { id: "lampNW", key: "atlas_lamp", nx: 0.390, ny: 0.526, hFrac: 0.060, sortY: 0.526, glow: true, shadowRx: 0.014, shadowRy: 0.004 },
    { id: "lampNE", key: "atlas_lamp", nx: 0.664, ny: 0.526, hFrac: 0.060, sortY: 0.526, glow: true, shadowRx: 0.014, shadowRy: 0.004 },

    // Cozy Wooden Bench resting cleanly ON the wide sunlit NE paved cobblestone shoulder (zero gardens underneath!)
    { id: "benchR", key: "atlas_bench", nx: 0.706, ny: 0.562, hFrac: 0.036, sortY: 0.560, flipX: true, shadowRx: 0.036, shadowRy: 0.007 },

    // Grand Central Circular Courtyard — SPLIT Back/Front Stone Ring so Grand Oak grows INSIDE the circle!
    { id: "stoneRingBack",  key: "atlas_stone_ring", nx: 0.526, ny: 0.628, hFrac: 0.072, sortY: 0.576, clipHalf: "back",  noShadow: true },
    { id: "grandOak",       key: "atlas_grand_oak",  nx: 0.526, ny: 0.614, hFrac: 0.146, sortY: 0.598, sway: 1.0, shadowRx: 0.078, shadowRy: 0.014 },
    { id: "stoneRingFront", key: "atlas_stone_ring", nx: 0.526, ny: 0.628, hFrac: 0.072, sortY: 0.618, clipHalf: "front", noShadow: true },

    // Lower courtyard brass lamps cleanly outside the paved ring
    { id: "lampSW", key: "atlas_lamp", nx: 0.326, ny: 0.654, hFrac: 0.062, sortY: 0.654, glow: true, shadowRx: 0.015, shadowRy: 0.004 },
    { id: "lampSE", key: "atlas_lamp", nx: 0.728, ny: 0.654, hFrac: 0.062, sortY: 0.654, glow: true, shadowRx: 0.015, shadowRy: 0.004 },

    // Lower-Left Jasmine Pergola (Plant Dhikr landmark — uses the map's own lush wildflower garden beds below it!)
    { id: "pergola", key: "obj_pergola", nx: 0.188, ny: 0.742, hFrac: 0.116, sortY: 0.728, shadowRx: 0.106, shadowRy: 0.018 },

    // Lower-Right Domed Marble Pavilion (Quran landmark — seated cleanly on the wide open sunlit right lawn!)
    { id: "pavilion", key: "atlas_pavilion", nx: 0.818, ny: 0.752, hFrac: 0.144, sortY: 0.736, shadowRx: 0.100, shadowRy: 0.019 }
  ];

  const BENCH_BY_NODE = {
    stopBenchR: { id: "benchR", nx: 0.700, ny: 0.556, sortY: 0.562, face: "down" }
  };

  // =========================================================================
  // 2. STRICT DRY-STONE PATHWAY GRAPH (ZERO WATER, ZERO GARDENS, ZERO OBSTACLES!)
  // =========================================================================
  const WAYPOINTS = {
    // Upper Mosque Courtyard & Dry Cream Stone Crossing (y = 0.398 is strictly dry land between upper & lower water!)
    mosqueSteps:  { nx: 0.316, ny: 0.356, face: "up",    neighbors: ["upperTurnW"] },
    upperTurnW:   { nx: 0.368, ny: 0.388, face: "right", neighbors: ["mosqueSteps", "crossingW"] },
    crossingW:    { nx: 0.446, ny: 0.398, face: "right", neighbors: ["upperTurnW", "crossingMid"] },
    crossingMid:  { nx: 0.512, ny: 0.398, face: "right", neighbors: ["crossingW", "crossingE"] },
    crossingE:    { nx: 0.584, ny: 0.402, face: "right", neighbors: ["crossingMid", "eastCross"] },

    // Eastern Stone Path & Cozy Cottage Entrance
    eastCross:    { nx: 0.695, ny: 0.422, face: "right", neighbors: ["crossingE", "cottageSteps", "eastRoadMid"] },
    cottageSteps: { nx: 0.764, ny: 0.414, face: "up",    neighbors: ["eastCross"] },
    eastRoadMid:  { nx: 0.718, ny: 0.468, face: "down",  neighbors: ["eastCross", "plazaNEEntry"] },
    plazaNEEntry: { nx: 0.692, ny: 0.518, face: "down",  neighbors: ["eastRoadMid", "plazaNE"] },

    // Complete 360° Unobstructed Circular Cobblestone Ring around the Stone Planter & Grand Oak
    plazaN:       { nx: 0.526, ny: 0.538, face: "right", neighbors: ["plazaNW", "plazaNE"] },
    plazaNE:      { nx: 0.652, ny: 0.558, face: "down",  neighbors: ["plazaNEEntry", "plazaN", "plazaE", "stopBenchR"] },
    plazaE:       { nx: 0.712, ny: 0.598, face: "down",  neighbors: ["plazaNE", "plazaSE"] },
    plazaSE:      { nx: 0.652, ny: 0.638, face: "left",  neighbors: ["plazaE", "plazaS"] },
    plazaS:       { nx: 0.526, ny: 0.652, face: "down",  neighbors: ["plazaSE", "plazaSW", "lowerPath1"] },
    plazaSW:      { nx: 0.400, ny: 0.638, face: "up",    neighbors: ["plazaS", "plazaW"] },
    plazaW:       { nx: 0.340, ny: 0.598, face: "up",    neighbors: ["plazaSW", "plazaNW"] },
    plazaNW:      { nx: 0.400, ny: 0.558, face: "right", neighbors: ["plazaW", "plazaN"] },

    // Bench Sitting Spur (dead-end leaf stepping directly onto the NE wooden bench to sit!)
    stopBenchR:   { nx: 0.690, ny: 0.564, face: "down",  bench: true, neighbors: ["plazaNE"] },

    // Lower Sunlit Cream Stone Trails
    lowerPath1:   { nx: 0.516, ny: 0.706, face: "down",  neighbors: ["plazaS", "lowerForkTop"] },
    lowerForkTop: { nx: 0.506, ny: 0.732, face: "down",  neighbors: ["lowerPath1", "gardenPathMid", "lowerForkMid"] },

    // Jasmine Pergola Branch (Plant Dhikr)
    gardenPathMid:{ nx: 0.354, ny: 0.742, face: "left",  neighbors: ["lowerForkTop", "pergolaSteps"] },
    pergolaSteps: { nx: 0.296, ny: 0.752, face: "left",  neighbors: ["gardenPathMid"] },

    // Lower Center Crossroads -> Quran Marble Pavilion & South Trail
    lowerForkMid: { nx: 0.624, ny: 0.772, face: "down",  neighbors: ["lowerForkTop", "quranSteps", "southCross"] },
    quranSteps:   { nx: 0.706, ny: 0.768, face: "right", neighbors: ["lowerForkMid"] },

    // South Sunlit Garden Trail (strictly on cream stone, well east of the lower-left creek!)
    southCross:   { nx: 0.516, ny: 0.834, face: "down",  neighbors: ["lowerForkMid", "southBend"] },
    southBend:    { nx: 0.556, ny: 0.900, face: "down",  neighbors: ["southCross", "southEnd"] },
    southEnd:     { nx: 0.498, ny: 0.952, face: "down",  neighbors: ["southBend"] }
  };

  const IDLE_DESTS = [
    "plazaS", "plazaN", "stopBenchR",
    "mosqueSteps", "crossingMid", "cottageSteps",
    "quranSteps", "pergolaSteps", "southCross"
  ];

  // Exact curved creek polylines on coastal-garden-map-empty.png
  const UPPER_CREEK_ABOVE = [
    { nx: 0.635, ny: 0.326 },
    { nx: 0.592, ny: 0.352 },
    { nx: 0.556, ny: 0.374 },
    { nx: 0.532, ny: 0.386 }
  ];
  const UPPER_CREEK_BELOW = [
    { nx: 0.496, ny: 0.416 },
    { nx: 0.480, ny: 0.440 },
    { nx: 0.415, ny: 0.456 },
    { nx: 0.328, ny: 0.472 },
    { nx: 0.236, ny: 0.470 }
  ];
  const LOWER_CREEK = [
    { nx: 0.175, ny: 0.862 },
    { nx: 0.238, ny: 0.892 },
    { nx: 0.294, ny: 0.938 },
    { nx: 0.358, ny: 0.986 }
  ];

  // Painted trees & cypresses across terrain-base.jpg that gently sway in the coastal breeze!
  // Each patch is pre-feathered once from terrain-base.jpg for seamless 60fps sway with zero edges.
  const SWAYING_MAP_TREES = [
    // Far-left cypress grove & upper trees (strictly left/behind mosque)
    { nx: 0.036, ny: 0.262, rx: 0.032, ry: 0.044, amp: 0.058, speed: 1.55, phase: 0.2 },
    { nx: 0.080, ny: 0.244, rx: 0.030, ry: 0.046, amp: 0.062, speed: 1.48, phase: 0.9 },
    { nx: 0.142, ny: 0.222, rx: 0.034, ry: 0.046, amp: 0.056, speed: 1.60, phase: 1.6 },
    // Upper coastal oaks behind mosque & bay overlook
    { nx: 0.300, ny: 0.252, rx: 0.056, ry: 0.034, amp: 0.042, speed: 1.32, phase: 2.1 },
    { nx: 0.388, ny: 0.260, rx: 0.056, ry: 0.036, amp: 0.044, speed: 1.28, phase: 2.8 },
    { nx: 0.630, ny: 0.250, rx: 0.052, ry: 0.030, amp: 0.040, speed: 1.38, phase: 3.4 },
    // Upper-right cypresses & trees behind/beside cottage
    { nx: 0.722, ny: 0.278, rx: 0.058, ry: 0.036, amp: 0.044, speed: 1.40, phase: 4.1 },
    { nx: 0.900, ny: 0.238, rx: 0.032, ry: 0.048, amp: 0.062, speed: 1.62, phase: 4.7 },
    { nx: 0.952, ny: 0.244, rx: 0.032, ry: 0.048, amp: 0.060, speed: 1.52, phase: 5.3 },
    { nx: 0.950, ny: 0.308, rx: 0.048, ry: 0.036, amp: 0.045, speed: 1.34, phase: 0.6 },
    // Mid-left oak & cypress beside mini waterfall & plaza
    { nx: 0.046, ny: 0.356, rx: 0.054, ry: 0.038, amp: 0.045, speed: 1.30, phase: 1.3 },
    { nx: 0.088, ny: 0.420, rx: 0.030, ry: 0.042, amp: 0.060, speed: 1.56, phase: 2.4 },
    { nx: 0.046, ny: 0.474, rx: 0.054, ry: 0.040, amp: 0.044, speed: 1.26, phase: 3.1 },
    { nx: 0.124, ny: 0.588, rx: 0.032, ry: 0.044, amp: 0.062, speed: 1.58, phase: 3.8 },
    // Mid-right tall cypress & large right-edge oak
    { nx: 0.968, ny: 0.492, rx: 0.032, ry: 0.046, amp: 0.062, speed: 1.50, phase: 4.4 },
    { nx: 0.946, ny: 0.608, rx: 0.064, ry: 0.044, amp: 0.046, speed: 1.24, phase: 5.1 },
    // Center-right cypress above pavilion & lower foreground cypresses/oaks
    { nx: 0.684, ny: 0.690, rx: 0.028, ry: 0.036, amp: 0.058, speed: 1.64, phase: 1.9 },
    { nx: 0.068, ny: 0.822, rx: 0.038, ry: 0.052, amp: 0.060, speed: 1.46, phase: 2.7 },
    { nx: 0.922, ny: 0.870, rx: 0.038, ry: 0.052, amp: 0.062, speed: 1.52, phase: 3.5 },
    { nx: 0.735, ny: 0.940, rx: 0.042, ry: 0.052, amp: 0.058, speed: 1.42, phase: 4.9 }
  ];

  // Smooth perspective depth scaling as character walks further north (0.70x at mosque/crossing)
  // through the central courtyard (0.98x, proportional to street lamps) to foreground (1.24x)!
  function depthScale(ny) {
    const t = Math.max(0, Math.min(1, (ny - 0.34) / 0.60));
    return 0.70 + t * 0.54;
  }

  function edgeDist(a, b) {
    const pa = WAYPOINTS[a];
    const pb = WAYPOINTS[b];
    if (!pa || !pb) return 1;
    return Math.hypot((pb.nx - pa.nx) * MAP_ASPECT, pb.ny - pa.ny);
  }

  // Dijkstra shortest path by real visual distance (always stays strictly on valid dry stone edges!)
  function shortestPath(start, end) {
    if (start === end) return { path: [end], cost: 0 };
    const dist = { [start]: 0 };
    const prev = {};
    const unvisited = new Set(Object.keys(WAYPOINTS));

    while (unvisited.size) {
      let cur = null;
      let best = Infinity;
      for (const id of unvisited) {
        const d = dist[id] ?? Infinity;
        if (d < best) { best = d; cur = id; }
      }
      if (!cur || best === Infinity) break;
      if (cur === end) break;
      unvisited.delete(cur);

      for (const nb of WAYPOINTS[cur]?.neighbors || []) {
        if (!unvisited.has(nb)) continue;
        const nd = best + edgeDist(cur, nb);
        if (nd < (dist[nb] ?? Infinity)) {
          dist[nb] = nd;
          prev[nb] = cur;
        }
      }
    }

    if (dist[end] === undefined) return { path: [start], cost: Infinity };
    const path = [];
    let cur = end;
    while (cur) {
      path.unshift(cur);
      if (cur === start) break;
      cur = prev[cur];
    }
    return { path, cost: dist[end] };
  }

  function samplePolyline(pts, t) {
    const clamped = Math.max(0, Math.min(0.9999, t));
    const segs = pts.length - 1;
    const f = clamped * segs;
    const idx = Math.min(segs - 1, Math.floor(f));
    const u = f - idx;
    const a = pts[idx];
    const b = pts[idx + 1];
    return {
      nx: a.nx + (b.nx - a.nx) * u,
      ny: a.ny + (b.ny - a.ny) * u,
      dx: b.nx - a.nx,
      dy: b.ny - a.ny
    };
  }

  class StardewFarmHome {
    constructor(canvas, callbacks) {
      this.canvas = canvas;
      this.ctx = canvas.getContext("2d");
      this.callbacks = callbacks || {};
      this.state = null;
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.width = 0;
      this.height = 0;
      this.time = 0;
      this.hoveredZone = null;
      this.hoveringFarmer = false;
      this.farmerHitRect = null;
      this.mapRect = { x: 0, y: 0, w: 450, h: 800 };

      // Strictly edge-locked character state (NEVER cuts across water or gardens!)
      this.farmer = {
        nx: WAYPOINTS.plazaS.nx,
        ny: WAYPOINTS.plazaS.ny,
        currentNode: "plazaS",
        edgeFrom: "plazaS",
        edgeTo: null,
        pathQueue: [],
        dir: "down",
        animTime: 0,
        moving: false,
        sitting: false,
        sitBench: null,
        paused: false,
        idleTimer: 2.4,
        fastMode: false,
        arriveFace: "down",
        onArrive: null,
        statusBubble: null,
        bubbleTimer: 0
      };

      this.trail = [];
      this.trailTimer = 0;

      this.petals = Array.from({ length: 14 }, (_, i) => ({
        nx: 0.08 + ((i * 0.17) % 0.84),
        ny: 0.30 + ((i * 0.13) % 0.62),
        vx: 0.008 + (i % 4) * 0.003,
        vy: 0.005 + (i % 3) * 0.0025,
        phase: i * 1.37,
        size: 2.0 + (i % 3) * 0.8,
        kind: i % 3 === 0 ? "leaf" : i % 3 === 1 ? "petal" : "mote"
      }));

      this.butterflies = Array.from({ length: 5 }, (_, i) => ({
        nx: 0.18 + ((i * 0.16) % 0.64),
        ny: 0.38 + ((i * 0.12) % 0.44),
        phase: i * 1.7,
        speed: 0.6 + (i % 3) * 0.22,
        color: i % 2 === 0 ? "#fff9c4" : "#ffd6e5"
      }));

      this.zones = [];
      this.bindEvents();
      this.resize();
      this.start();
    }

    setState(state) {
      this.state = state;
    }

    pauseCharacter() {
      this.farmer.paused = true;
      this.farmer.moving = false;
      this.farmer.dir = "down";
    }

    cancelPendingArrival() {
      clearTimeout(this._arriveFailsafe);
      this._arriveFailsafe = null;
      this.farmer.onArrive = null;
      this.farmer.fastMode = false;
    }

    resumeCharacter() {
      this.farmer.paused = false;
      if (this.farmer.pathQueue.length === 0) {
        this.farmer.idleTimer = Math.min(this.farmer.idleTimer, 1.4);
      }
    }

    // Strict edge-locked routing: only routes via currentNode or active edge endpoints (edgeFrom / edgeTo)!
    planRouteTo(target) {
      // If sitting on a bench, stand up cleanly back at the bench's stone approach node first
      if (this.farmer.sitting) {
        const standPt = WAYPOINTS[this.farmer.currentNode];
        if (standPt) {
          this.farmer.nx = standPt.nx;
          this.farmer.ny = standPt.ny;
        }
        this.farmer.sitting = false;
        this.farmer.sitBench = null;
        this.farmer.edgeFrom = this.farmer.currentNode;
        this.farmer.edgeTo = null;
      }

      if (this.farmer.edgeTo && WAYPOINTS[this.farmer.edgeTo] && WAYPOINTS[this.farmer.edgeFrom]) {
        // Mid-segment: compare going back to edgeFrom vs continuing to edgeTo (NEVER cuts across terrain!)
        const pFrom = WAYPOINTS[this.farmer.edgeFrom];
        const pTo = WAYPOINTS[this.farmer.edgeTo];
        const dFrom = Math.hypot((pFrom.nx - this.farmer.nx) * MAP_ASPECT, pFrom.ny - this.farmer.ny);
        const dTo = Math.hypot((pTo.nx - this.farmer.nx) * MAP_ASPECT, pTo.ny - this.farmer.ny);

        const rFrom = shortestPath(this.farmer.edgeFrom, target);
        const rTo = shortestPath(this.farmer.edgeTo, target);

        if (dTo + rTo.cost <= dFrom + rFrom.cost) {
          return rTo.path; // starts with edgeTo, so she stays strictly on the current stone segment!
        } else {
          return rFrom.path; // reverses cleanly back to edgeFrom along the same stone segment!
        }
      }

      const start = WAYPOINTS[this.farmer.currentNode] ? this.farmer.currentNode : "plazaS";
      const res = shortestPath(start, target);
      return res.path.slice(1);
    }

    goToDestination(alias, bubbleText = null, onArrive = null) {
      this.farmer.paused = false;
      const mapAlias = {
        cottage: "mosqueSteps",
        mosque: "mosqueSteps",
        about: "cottageSteps",
        quran: "quranSteps",
        grove: "pergolaSteps",
        plaza: "plazaS"
      };
      const target = mapAlias[alias] || "plazaS";
      const queue = this.planRouteTo(target);

      clearTimeout(this._arriveFailsafe);
      this._arriveFailsafe = null;

      this.farmer.pathQueue = queue;
      this.farmer.fastMode = true;
      this.farmer.arriveFace = WAYPOINTS[target].face || "down";
      this.farmer.onArrive = onArrive;
      this.farmer.idleTimer = 4.2;

      if (bubbleText) {
        this.farmer.statusBubble = bubbleText;
        this.farmer.bubbleTimer = 1.6;
      }

      // Already standing right at destination
      if (this.farmer.pathQueue.length === 0 && typeof onArrive === "function") {
        this.farmer.onArrive = null;
        onArrive();
        return;
      }

      // Failsafe: if rAF is throttled (e.g., strict browser privacy/battery mode), still open the modal promptly!
      if (typeof onArrive === "function") {
        this._arriveFailsafe = setTimeout(() => {
          if (this.farmer.onArrive === onArrive) {
            const destPt = WAYPOINTS[target];
            if (destPt) {
              this.farmer.nx = destPt.nx;
              this.farmer.ny = destPt.ny;
              this.farmer.currentNode = target;
              this.farmer.edgeFrom = target;
              this.farmer.edgeTo = null;
            }
            this.farmer.pathQueue = [];
            this.farmer.moving = false;
            this.farmer.fastMode = false;
            this.farmer.onArrive = null;
            onArrive();
          }
        }, 1900);
      }
    }

    getSkyTheme() {
      const mode = this.state?.settings?.skyMode || "day";
      if (mode !== "auto") return mode;
      const hour = new Date().getHours();
      if (hour >= 19 || hour < 5) return "night";
      if ((hour >= 17 && hour < 19) || (hour >= 5 && hour < 7)) return "sunset";
      return "day";
    }

    resize() {
      const parent = this.canvas.parentElement;
      if (!parent) return;
      const rect = parent.getBoundingClientRect();
      this.width = Math.max(320, rect.width);
      this.height = Math.max(460, rect.height);
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.canvas.width = Math.floor(this.width * this.dpr);
      this.canvas.height = Math.floor(this.height * this.dpr);
      this.canvas.style.width = `${this.width}px`;
      this.canvas.style.height = `${this.height}px`;
      this.computeMapRect();
    }

    computeMapRect() {
      const viewAspect = this.width / this.height;
      let w, h, x, y;

      if (viewAspect < MAP_ASPECT) {
        // Lean / narrow phones (e.g. 360x800, 375x812, 390x844):
        // Fit FULL width so 0% of the Mosque, Pergola, Pavilion, or signposts are EVER cut off!
        // Anchor estate cleanly to the bottom and extend the serene blue coastal sky seamlessly above.
        w = this.width;
        h = w / MAP_ASPECT;
        x = 0;
        y = this.height - h;
      } else if (this.height < 520 && viewAspect > 1.25) {
        // Short landscape phones: compromise slightly on top ocean only (up to 14%) to keep the garden roomy
        h = this.height * 1.14;
        w = h * MAP_ASPECT;
        x = (this.width - w) / 2;
        y = this.height - h;
      } else {
        // Standard mobile, tablet & desktop: fit full estate height cleanly with lush cinema wings on sides
        h = this.height;
        w = h * MAP_ASPECT;
        x = (this.width - w) / 2;
        y = (this.height - h) / 2;
      }
      this.mapRect = { x, y, w, h };
    }

    hitFarmer(x, y) {
      const r = this.farmerHitRect;
      if (!r) return false;
      return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
    }

    bindEvents() {
      window.addEventListener("resize", () => this.resize());

      this.canvas.addEventListener("pointermove", (ev) => {
        const pos = this.pointerToLocal(ev);
        this.hoveringFarmer = this.hitFarmer(pos.x, pos.y);
        this.hoveredZone = this.hoveringFarmer ? null : this.hitZone(pos.x, pos.y);
        this.canvas.style.cursor = this.hoveringFarmer || this.hoveredZone ? "pointer" : "default";
      });

      this.canvas.addEventListener("pointerleave", () => {
        this.hoveredZone = null;
        this.hoveringFarmer = false;
        this.canvas.style.cursor = "default";
      });

      this.canvas.addEventListener("click", (ev) => {
        const pos = this.pointerToLocal(ev);

        if (this.hitFarmer(pos.x, pos.y)) {
          this.pauseCharacter();
          if (this.callbacks.onCharacterClick) {
            this.callbacks.onCharacterClick();
          }
          return;
        }

        const zone = this.hitZone(pos.x, pos.y);
        if (!zone) return;
        if (zone.id === "farmhouse" && this.callbacks.onFarmhouseClick) {
          this.callbacks.onFarmhouseClick();
        } else if (zone.id === "about" && this.callbacks.onAboutClick) {
          this.callbacks.onAboutClick();
        } else if (zone.id === "quran" && this.callbacks.onQuranClick) {
          this.callbacks.onQuranClick();
        } else if (zone.id === "field" && this.callbacks.onFieldClick) {
          this.callbacks.onFieldClick();
        }
      });
    }

    pointerToLocal(ev) {
      const rect = this.canvas.getBoundingClientRect();
      return { x: ev.clientX - rect.left, y: ev.clientY - rect.top };
    }

    hitZone(x, y) {
      for (let i = this.zones.length - 1; i >= 0; i--) {
        const z = this.zones[i];
        if (x >= z.x && x <= z.x + z.w && y >= z.y && y <= z.y + z.h) {
          return z;
        }
      }
      return null;
    }

    start() {
      let last = performance.now();
      const loop = (now) => {
        requestAnimationFrame(loop);
        // Safe clamped dt (protects against reduced-precision / jittered timers in privacy browsers like Brave)
        const rawDt = (now - last) / 1000;
        const dt = Number.isFinite(rawDt) ? Math.max(0.001, Math.min(0.05, rawDt)) : 0.016;
        last = now;
        try {
          this.update(dt);
          this.render();
        } catch (err) {
          console.error("FarmHome loop error:", err);
        }
      };
      requestAnimationFrame(loop);
    }

    update(dt) {
      this.time += dt;

      if (this.farmer.bubbleTimer > 0) {
        this.farmer.bubbleTimer -= dt;
        if (this.farmer.bubbleTimer <= 0) this.farmer.statusBubble = null;
      }

      if (!this.farmer.paused) {
        if (this.farmer.pathQueue.length > 0) {
          const nextId = this.farmer.pathQueue[0];
          const pt = WAYPOINTS[nextId];
          this.farmer.edgeTo = nextId;
          const dx = pt.nx - this.farmer.nx;
          const dy = pt.ny - this.farmer.ny;
          const vxDist = dx * MAP_ASPECT;
          const dist = Math.hypot(vxDist, dy);
          const pScale = depthScale(this.farmer.ny);
          const speed = (this.farmer.fastMode ? 0.36 : 0.072) * (0.76 + pScale * 0.24);

          if (dist <= 0.006) {
            this.farmer.nx = pt.nx;
            this.farmer.ny = pt.ny;
            this.farmer.currentNode = nextId;
            this.farmer.edgeFrom = nextId;
            this.farmer.edgeTo = null;
            this.farmer.pathQueue.shift();

            if (this.farmer.pathQueue.length === 0) {
              this.farmer.moving = false;
              this.farmer.dir = this.farmer.arriveFace || pt.face || "down";
              this.farmer.fastMode = false;

              // If she arrived at a wooden bench spur, smoothly hop onto the bench seat to sit!
              if (pt.bench && BENCH_BY_NODE[nextId]) {
                this.farmer.sitting = true;
                this.farmer.sitBench = BENCH_BY_NODE[nextId];
                this.farmer.dir = this.farmer.sitBench.face || "down";
                this.farmer.idleTimer = 5.5 + Math.random() * 2.5;
              } else {
                this.farmer.sitting = false;
                this.farmer.sitBench = null;
                this.farmer.idleTimer = 2.6 + Math.random() * 2.2;
              }

              if (typeof this.farmer.onArrive === "function") {
                clearTimeout(this._arriveFailsafe);
                this._arriveFailsafe = null;
                const cb = this.farmer.onArrive;
                this.farmer.onArrive = null;
                cb();
              }
            }
          } else {
            const step = Math.min(dist, speed * dt);
            const ratio = step / dist;
            this.farmer.nx += dx * ratio;
            this.farmer.ny += dy * ratio;

            if (Math.abs(vxDist) >= Math.abs(dy)) {
              this.farmer.dir = dx < 0 ? "left" : "right";
            } else {
              this.farmer.dir = dy < 0 ? "up" : "down";
            }
            this.farmer.moving = true;
            this.farmer.animTime += dt * (this.farmer.fastMode ? 9.5 : 5.4);
          }
        } else {
          this.farmer.moving = false;
          this.farmer.edgeTo = null;
          this.farmer.idleTimer -= dt;
          if (this.farmer.idleTimer <= 0) {
            const choices = IDLE_DESTS.filter((id) => id !== this.farmer.currentNode);
            const pick = choices[Math.floor(Math.random() * choices.length)] || "plazaS";
            this.farmer.pathQueue = this.planRouteTo(pick);
            this.farmer.arriveFace = WAYPOINTS[pick].face || "down";
            this.farmer.fastMode = false;
            this.farmer.idleTimer = 3.0 + Math.random() * 2.5;
          }
        }
      }

      this.trailTimer -= dt;
      if (this.farmer.moving && !this.farmer.paused && !this.farmer.sitting && this.trailTimer <= 0) {
        this.trailTimer = this.farmer.fastMode ? 0.06 : 0.13;
        this.trail.push({
          kind: Math.random() < 0.45 ? "sparkle" : "puff",
          nx: this.farmer.nx + (Math.random() - 0.5) * 0.012,
          ny: this.farmer.ny - 0.003,
          vy: -0.010 - Math.random() * 0.006,
          life: 1
        });
      }
      for (let i = this.trail.length - 1; i >= 0; i--) {
        const p = this.trail[i];
        p.life -= dt * 2.5;
        p.ny += p.vy * dt;
        if (p.life <= 0) this.trail.splice(i, 1);
      }

      for (const pt of this.petals) {
        pt.nx += (pt.vx + Math.sin(this.time * 1.1 + pt.phase) * 0.004) * dt;
        pt.ny += (pt.vy + Math.cos(this.time * 1.4 + pt.phase) * 0.002) * dt;
        if (pt.nx > 0.98) pt.nx = 0.02;
        if (pt.ny > 0.96) {
          pt.ny = 0.28 + Math.random() * 0.12;
          pt.nx = 0.04 + Math.random() * 0.82;
        }
      }
    }

    render() {
      const ctx = this.ctx;
      const theme = this.getSkyTheme();
      const m = this.mapRect;
      const terrainImg = global.DhikrAssets.getImage("terrainBase") || global.DhikrAssets.getImage("estateMap");

      ctx.save();
      ctx.scale(this.dpr, this.dpr);

      // 1. Seamless atmospheric backdrop:
      // - On lean phones (m.y > 0), extends the exact coastal sky blue (#64b3fb) cleanly above the horizon!
      // - On wide desktop/tablet screens (this.width > m.w), renders lush cinema wings!
      if (m.y > 0) {
        const skyExt = ctx.createLinearGradient(0, 0, 0, m.y + 32);
        skyExt.addColorStop(0, "#4b9ee8");
        skyExt.addColorStop(0.65, "#60aef7");
        skyExt.addColorStop(1, "#64b3fb");
        ctx.fillStyle = skyExt;
        ctx.fillRect(0, 0, this.width, m.y + 32);
      }
      if (this.width > m.w + 2) {
        const bgGrad = ctx.createLinearGradient(0, 0, 0, this.height);
        bgGrad.addColorStop(0, "#64b3fb");
        bgGrad.addColorStop(0.25, "#59bfe0");
        bgGrad.addColorStop(0.32, "#8fc466");
        bgGrad.addColorStop(1, "#6ea64d");
        ctx.fillStyle = bgGrad;
        ctx.fillRect(0, 0, this.width, this.height);

        if (terrainImg) {
          ctx.save();
          ctx.globalAlpha = 0.28;
          ctx.filter = "blur(18px)";
          const coverW = this.width;
          const coverH = coverW / MAP_ASPECT;
          ctx.drawImage(terrainImg, 0, (this.height - coverH) / 2, coverW, coverH);
          ctx.restore();
        }
      }

      // 2. Empty Coastal Garden Estate Terrain Base (1024x1792!)
      if (terrainImg) {
        ctx.imageSmoothingEnabled = true;
        ctx.drawImage(terrainImg, m.x, m.y, m.w, m.h);

        // Soft feathered sky bridge on lean phones so the top edge of terrain-base.jpg melts into the extended sky
        if (m.y > 2) {
          const seamG = ctx.createLinearGradient(0, m.y - 6, 0, m.y + 28);
          seamG.addColorStop(0, "rgba(100, 179, 251, 0.96)");
          seamG.addColorStop(0.55, "rgba(100, 179, 251, 0.45)");
          seamG.addColorStop(1, "rgba(100, 179, 251, 0)");
          ctx.fillStyle = seamG;
          ctx.fillRect(m.x, m.y - 6, m.w, 34);
        }
      }

      // 2.5 Slowly Drifting Storybook Clouds across the upper coastal sky!
      this.drawDriftingClouds(ctx, m, theme);

      // 3. Silky Smooth Flowing Water (coastal bay, surf waves, cliff waterfall, mini waterfall, upper & lower creeks!)
      this.drawAnimatedWater(ctx, m);

      // 3.5 Gentle Coastal-Breeze Sway for the other painted trees & cypresses around the estate!
      if (terrainImg) {
        this.drawSwayingMapTrees(ctx, m, terrainImg);
      }

      // 4. Register clickable landmark zones (Cozy Cottage has no label, opens About when tapped!)
      this.zones = [
        { id: "farmhouse", x: m.x + m.w * 0.07, y: m.y + m.h * 0.16, w: m.w * 0.33, h: m.h * 0.22 }, // Coastal Mosque -> Salah Times
        { id: "about",     x: m.x + m.w * 0.69, y: m.y + m.h * 0.27, w: m.w * 0.27, h: m.h * 0.15 }, // Cozy Cottage (unlabeled) -> About
        { id: "quran",     x: m.x + m.w * 0.68, y: m.y + m.h * 0.60, w: m.w * 0.29, h: m.h * 0.20 }, // Marble Pavilion -> Quran
        { id: "field",     x: m.x + m.w * 0.04, y: m.y + m.h * 0.62, w: m.w * 0.34, h: m.h * 0.18 }  // Jasmine Pergola -> Plant Dhikr
      ];

      // 5. Footstep dust puffs & sparkles on the stone paths (underneath sprites!)
      for (const p of this.trail) {
        const px = m.x + p.nx * m.w;
        const py = m.y + p.ny * m.h;
        if (p.kind === "sparkle") {
          ctx.fillStyle = `rgba(255, 246, 175, ${(p.life * 0.88).toFixed(2)})`;
          const s = 2.4 + p.life * 2.6;
          ctx.fillRect(px - s / 2, py - 1, s, 2);
          ctx.fillRect(px - 1, py - s / 2, 2, s);
        } else {
          ctx.fillStyle = `rgba(255, 248, 224, ${(p.life * 0.56).toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(px, py, 2.0 + (1 - p.life) * 2.0, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 6. TRUE 2.5D Y-SORTED RENDER QUEUE (Split Stone Ring, Swaying Grand Oak, Benches, Lamps, Landmarks + Character!)
      const renderQueue = [];
      for (const obj of SCENE_OBJECTS) {
        renderQueue.push({ kind: "object", sortY: obj.sortY, obj });
      }
      const farmerSortY = this.farmer.sitting && this.farmer.sitBench
        ? this.farmer.sitBench.sortY
        : this.farmer.ny;
      renderQueue.push({ kind: "farmer", sortY: farmerSortY });
      renderQueue.sort((a, b) => a.sortY - b.sortY);

      for (const entry of renderQueue) {
        if (entry.kind === "object") {
          this.drawSceneObject(ctx, m, entry.obj);
        } else {
          this.drawFarmer(ctx, m);
        }
      }

      // 7. World-Integrated Handcrafted Architectural Signposts anchored cleanly beside the 3 landmarks
      const totalPlanted = this.state?.stats?.totalPlanted || 0;
      const signScale = Math.max(0.84, Math.min(1.06, m.w / 450));
      this.drawWorldSignpost(ctx, {
        x: m.x + m.w * 0.232,
        y: m.y + m.h * 0.364,
        label: "Salah Times",
        variant: "mosque",
        scale: signScale,
        highlight: this.hoveredZone?.id === "farmhouse"
      });
      this.drawWorldSignpost(ctx, {
        x: m.x + m.w * 0.818,
        y: m.y + m.h * 0.778,
        label: "Quran",
        variant: "marble",
        scale: signScale,
        highlight: this.hoveredZone?.id === "quran"
      });
      this.drawWorldSignpost(ctx, {
        x: m.x + m.w * 0.192,
        y: m.y + m.h * 0.766,
        label: totalPlanted ? `Plant Dhikr · ${totalPlanted}` : "Plant Dhikr",
        variant: "garden",
        scale: signScale,
        highlight: this.hoveredZone?.id === "field"
      });

      // 8. Drifting breeze petals, leaves & sunlit butterflies
      this.drawAmbientBreeze(ctx, m, theme);

      // 9. Sunset / Night warm lantern glow overlay
      if (theme === "sunset") {
        ctx.fillStyle = "rgba(235, 128, 52, 0.15)";
        ctx.fillRect(0, 0, this.width, this.height);
        for (const obj of SCENE_OBJECTS) {
          if (obj.glow) {
            this.drawWarmGlow(ctx, m.x + obj.nx * m.w, m.y + (obj.ny - obj.hFrac * 0.82) * m.h, m.w * 0.09);
          }
        }
      } else if (theme === "night") {
        ctx.fillStyle = "rgba(16, 26, 58, 0.42)";
        ctx.fillRect(0, 0, this.width, this.height);
        this.drawWarmGlow(ctx, m.x + m.w * 0.232, m.y + m.h * 0.28, m.w * 0.22);
        this.drawWarmGlow(ctx, m.x + m.w * 0.818, m.y + m.h * 0.69, m.w * 0.20);
        this.drawWarmGlow(ctx, m.x + m.w * 0.824, m.y + m.h * 0.36, m.w * 0.16);
        for (const obj of SCENE_OBJECTS) {
          if (obj.glow) {
            this.drawWarmGlow(ctx, m.x + obj.nx * m.w, m.y + (obj.ny - obj.hFrac * 0.82) * m.h, m.w * 0.13);
          }
        }
      }

      ctx.restore();
    }

    drawSceneObject(ctx, m, obj) {
      const img = global.DhikrAssets.getImage(obj.key);
      if (!img) return;

      const dh = m.h * obj.hFrac;
      const dw = dh * (img.width / img.height);
      const cx = m.x + obj.nx * m.w;
      const cy = m.y + obj.ny * m.h;

      if (!obj.noShadow && obj.shadowRx && obj.shadowRy) {
        ctx.save();
        const shGrad = ctx.createRadialGradient(cx, cy - 2, 2, cx, cy - 2, m.w * obj.shadowRx);
        shGrad.addColorStop(0, "rgba(42, 54, 24, 0.26)");
        shGrad.addColorStop(0.65, "rgba(42, 54, 24, 0.10)");
        shGrad.addColorStop(1, "rgba(42, 54, 24, 0)");
        ctx.fillStyle = shGrad;
        ctx.beginPath();
        ctx.ellipse(cx, cy - 2, m.w * obj.shadowRx, m.h * obj.shadowRy, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Split Back / Front Stone Ring Planter so the Grand Central Oak truly grows INSIDE the stone circle!
      if (obj.clipHalf === "back") {
        ctx.save();
        // Rich shaded grass soil fill inside the stone planter under the oak roots
        const soilG = ctx.createRadialGradient(cx, cy - dh * 0.48, 2, cx, cy - dh * 0.48, dw * 0.46);
        soilG.addColorStop(0, "rgba(74, 114, 46, 0.62)");
        soilG.addColorStop(0.7, "rgba(104, 146, 62, 0.42)");
        soilG.addColorStop(1, "rgba(104, 146, 62, 0)");
        ctx.fillStyle = soilG;
        ctx.beginPath();
        ctx.ellipse(cx, cy - dh * 0.48, dw * 0.45, dh * 0.34, 0, 0, Math.PI * 2);
        ctx.fill();

        // Clip to the BACK half (top 54%) of the stone ring
        ctx.beginPath();
        ctx.rect(cx - dw * 0.6, cy - dh - 4, dw * 1.2, dh * 0.54 + 4);
        ctx.clip();
        ctx.drawImage(img, cx - dw / 2, cy - dh, dw, dh);
        ctx.restore();
        return;
      }

      if (obj.clipHalf === "front") {
        ctx.save();
        // Clip to the FRONT half (bottom 46%) of the stone ring, overlapping the bottom oak roots!
        ctx.beginPath();
        ctx.rect(cx - dw * 0.6, cy - dh * 0.46, dw * 1.2, dh * 0.50);
        ctx.clip();
        ctx.drawImage(img, cx - dw / 2, cy - dh, dw, dh);
        ctx.restore();
        return;
      }

      ctx.save();
      ctx.translate(cx, cy);

      if (obj.sway) {
        const phase = obj.nx * 7 + obj.ny * 5;
        const breeze =
          Math.sin(this.time * 1.45 + phase) * 0.72 +
          Math.sin(this.time * 2.75 + phase * 1.3) * 0.28;
        ctx.transform(1, 0, breeze * 0.034 * obj.sway, 1, 0, 0);
        ctx.rotate(breeze * 0.011 * obj.sway);
      }

      if (obj.flipX) {
        ctx.scale(-1, 1);
      }

      ctx.drawImage(img, -dw / 2, -dh, dw, dh);
      ctx.restore();
    }

    drawFarmer(ctx, m) {
      const gender = this.state?.character?.gender === "male" ? "male" : "female";
      const isSitting = this.farmer.sitting && this.farmer.sitBench;
      const drawNx = isSitting ? this.farmer.sitBench.nx : this.farmer.nx;
      const drawNy = isSitting ? this.farmer.sitBench.ny : this.farmer.ny;

      // Unified 4-dir x 4-frame + sitting pose lookup for BOTH Sister (sister.png) and Brother (brother.png)!
      let fImg = null;
      if (isSitting) {
        fImg =
          global.DhikrAssets.getImage(`farmer_${gender}_sit`) ||
          global.DhikrAssets.getImage(`farmer_${gender}_down_3`);
      } else {
        const frame = this.farmer.paused
          ? 3 // welcoming smile when tapped!
          : this.farmer.moving
            ? Math.floor(this.farmer.animTime) % 4
            : this.farmer.dir === "down" && Math.sin(this.time * 0.9) > 0.84
              ? 3 // occasional cute happy blink smile when idle!
              : 0;
        fImg =
          global.DhikrAssets.getImage(`farmer_${gender}_${this.farmer.dir}_${frame}`) ||
          global.DhikrAssets.getImage(`farmer_${gender}_down_0`);
      }
      if (!fImg) return;

      const pScale = depthScale(drawNy);
      const baseH = m.h * 0.043 * pScale;
      const dh = isSitting ? baseH * 0.92 : baseH;
      const dw = dh * (fImg.width / fImg.height);
      const cx = m.x + drawNx * m.w;
      const cy = m.y + drawNy * m.h;
      const bob = isSitting
        ? 0
        : this.farmer.moving
          ? Math.abs(Math.sin(this.farmer.animTime * 1.4)) * (1.8 * pScale)
          : 0;

      // Soft seated shadow on the wooden bench planks beneath seated hips & shoes
      if (isSitting) {
        ctx.save();
        ctx.fillStyle = "rgba(48, 24, 10, 0.30)";
        ctx.beginPath();
        ctx.ellipse(cx, cy - dh * 0.09, dw * 0.44, dw * 0.14, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      if (this.hoveringFarmer && !this.farmer.paused) {
        ctx.save();
        ctx.strokeStyle = "rgba(255, 245, 190, 0.88)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(cx, cy - 2, dw * 0.56, dw * 0.22, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      ctx.drawImage(fImg, cx - dw / 2, cy - dh - bob, dw, dh);

      // Gentle peaceful sparkle drifting above her while sitting and resting on a bench
      if (isSitting && !this.farmer.paused) {
        const sp = (this.time * 0.65) % 1;
        const sa = Math.sin(sp * Math.PI) * 0.85;
        ctx.save();
        ctx.fillStyle = `rgba(255, 244, 172, ${sa.toFixed(2)})`;
        const sx = cx + Math.sin(this.time * 2.2) * 5;
        const sy = cy - dh - 5 - sp * 11;
        ctx.fillRect(sx - 3, sy - 0.8, 6, 1.6);
        ctx.fillRect(sx - 0.8, sy - 3, 1.6, 6);
        ctx.restore();
      }

      const hitW = Math.max(54, dw * 1.5);
      const hitH = Math.max(64, dh * 1.4);
      this.farmerHitRect = {
        x: cx - hitW / 2,
        y: cy - hitH + 8,
        w: hitW,
        h: hitH
      };

      if (this.farmer.statusBubble && !this.farmer.paused) {
        this.drawSpeechBubble(ctx, cx, cy - dh - 8, this.farmer.statusBubble);
      }
    }

    /* ============ SLOWLY DRIFTING STORYBOOK COASTAL CLOUDS ============ */
    drawDriftingClouds(ctx, m, theme) {
      ctx.save();
      // Clip strictly to the coastal sky (including extended sky band on lean phones, above ocean horizon & right cliff!)
      const skyTop = Math.min(0, m.y);
      ctx.beginPath();
      ctx.moveTo(m.x, skyTop);
      ctx.lineTo(m.x + m.w, skyTop);
      ctx.lineTo(m.x + m.w, Math.max(skyTop, m.y));
      ctx.lineTo(m.x + m.w * 0.86, Math.max(skyTop, m.y));
      ctx.lineTo(m.x + m.w * 0.78, m.y + m.h * 0.048);
      ctx.lineTo(m.x + m.w * 0.72, m.y + m.h * 0.078);
      ctx.lineTo(m.x, m.y + m.h * 0.078);
      ctx.closePath();
      ctx.clip();

      const clouds = [
        { x0: 0.08, y: 0.026, scale: 1.05, speed: 0.0055, alpha: 0.62 },
        { x0: 0.42, y: 0.044, scale: 0.82, speed: 0.0040, alpha: 0.54 },
        { x0: 0.72, y: 0.022, scale: 0.94, speed: 0.0062, alpha: 0.58 },
        { x0: 0.24, y: 0.060, scale: 0.68, speed: 0.0032, alpha: 0.44 },
        { x0: 0.58, y: 0.058, scale: 0.74, speed: 0.0048, alpha: 0.46 }
      ];
      // Add extra lofty drifting clouds in the extended sky when on lean/tall phones
      if (m.y > 40) {
        clouds.push(
          { x0: 0.16, yPx: m.y * 0.48, scale: 1.08, speed: 0.0046, alpha: 0.56 },
          { x0: 0.66, yPx: m.y * 0.62, scale: 0.92, speed: 0.0058, alpha: 0.52 }
        );
      }

      const tintTop = theme === "sunset"
        ? "rgba(255, 232, 204,"
        : theme === "night"
          ? "rgba(182, 204, 238,"
          : "rgba(255, 254, 249,";
      const tintBot = theme === "sunset"
        ? "rgba(240, 178, 148,"
        : theme === "night"
          ? "rgba(122, 148, 194,"
          : "rgba(206, 232, 250,";

      for (const cl of clouds) {
        const span = 1.24;
        const nx = ((cl.x0 + this.time * cl.speed) % span) - 0.16;
        const cx = m.x + nx * m.w;
        const cy = cl.yPx !== undefined ? cl.yPx : m.y + cl.y * m.h;
        const r = m.w * 0.044 * cl.scale;

        // Soft underside tint
        const puffs = [
          { dx: -r * 0.95, dy: r * 0.16, rx: r * 0.72, ry: r * 0.36 },
          { dx: -r * 0.32, dy: -r * 0.08, rx: r * 0.84, ry: r * 0.48 },
          { dx:  r * 0.38, dy: -r * 0.02, rx: r * 0.78, ry: r * 0.44 },
          { dx:  r * 0.98, dy: r * 0.18, rx: r * 0.64, ry: r * 0.32 }
        ];

        // Soft feathered cloud body
        const grad = ctx.createLinearGradient(cx, cy - r * 0.55, cx, cy + r * 0.48);
        grad.addColorStop(0, `${tintTop} ${(cl.alpha).toFixed(2)})`);
        grad.addColorStop(0.68, `${tintTop} ${(cl.alpha * 0.82).toFixed(2)})`);
        grad.addColorStop(1, `${tintBot} ${(cl.alpha * 0.45).toFixed(2)})`);
        ctx.fillStyle = grad;

        ctx.beginPath();
        for (const p of puffs) {
          ctx.moveTo(cx + p.dx + p.rx, cy + p.dy);
          ctx.ellipse(cx + p.dx, cy + p.dy, p.rx, p.ry, 0, 0, Math.PI * 2);
        }
        ctx.fill();
      }
      ctx.restore();
    }

    /* ============ SEAMLESS SWAYING MAP TREES & CYPRESSES ============ */
    buildSwayingTreePatches(terrainImg) {
      if (this._swayPatchesSrc === terrainImg && this._swayPatches) return this._swayPatches;
      if (!terrainImg || !terrainImg.naturalWidth || !terrainImg.naturalHeight) return null;

      try {
        const iw = terrainImg.naturalWidth;
        const ih = terrainImg.naturalHeight;
        const patches = [];

        for (const tree of SWAYING_MAP_TREES) {
          const sx = Math.max(0, Math.floor((tree.nx - tree.rx) * iw));
          const sy = Math.max(0, Math.floor((tree.ny - tree.ry) * ih));
          const sw = Math.min(iw - sx, Math.ceil(tree.rx * 2 * iw));
          const sh = Math.min(ih - sy, Math.ceil(tree.ry * 2 * ih));
          if (sw < 4 || sh < 4) continue;

          const oc = document.createElement("canvas");
          oc.width = sw;
          oc.height = sh;
          const octx = oc.getContext("2d");
          if (!octx) continue;
          octx.drawImage(terrainImg, sx, sy, sw, sh, 0, 0, sw, sh);

          // Soft elliptical radial feather mask so the swaying canopy melts invisibly into the map
          octx.globalCompositeOperation = "destination-in";
          octx.save();
          octx.translate(sw / 2, sh / 2);
          octx.scale(1, sh / sw);
          const r = sw / 2;
          const mask = octx.createRadialGradient(0, 0, r * 0.25, 0, 0, r);
          mask.addColorStop(0.0, "rgba(0,0,0,1)");
          mask.addColorStop(0.58, "rgba(0,0,0,0.92)");
          mask.addColorStop(0.84, "rgba(0,0,0,0.42)");
          mask.addColorStop(1.0, "rgba(0,0,0,0)");
          octx.fillStyle = mask;
          octx.beginPath();
          octx.arc(0, 0, r, 0, Math.PI * 2);
          octx.fill();
          octx.restore();

          patches.push({
            tree,
            canvas: oc,
            nx0: sx / iw,
            ny0: sy / ih,
            nw: sw / iw,
            nh: sh / ih
          });
        }

        this._swayPatchesSrc = terrainImg;
        this._swayPatches = patches;
        return patches;
      } catch (err) {
        console.warn("Swaying tree patches skipped:", err);
        this._swayPatchesSrc = terrainImg;
        this._swayPatches = [];
        return [];
      }
    }

    drawSwayingMapTrees(ctx, m, terrainImg) {
      const patches = this.buildSwayingTreePatches(terrainImg);
      if (!patches || !patches.length) return;

      const t = this.time;
      ctx.save();
      for (const p of patches) {
        const { tree } = p;
        const dw = p.nw * m.w;
        const dh = p.nh * m.h;
        // Anchor sway at the bottom center (trunk/base) so the canopy top sways naturally!
        const pivotX = m.x + (p.nx0 + p.nw * 0.5) * m.w;
        const pivotY = m.y + (p.ny0 + p.nh * 0.92) * m.h;

        const breeze =
          Math.sin(t * tree.speed + tree.phase) * 0.72 +
          Math.sin(t * tree.speed * 1.85 + tree.phase * 1.35) * 0.28;

        ctx.save();
        ctx.translate(pivotX, pivotY);
        ctx.transform(1, 0, breeze * tree.amp, 1, 0, 0);
        ctx.rotate(breeze * tree.amp * 0.24);
        ctx.drawImage(p.canvas, -dw * 0.5, -dh * 0.92, dw, dh);
        ctx.restore();
      }
      ctx.restore();
    }

    /* ============ SILKY SMOOTH FLOWING WATER ============ */
    drawAnimatedWater(ctx, m) {
      ctx.save();
      const t = this.time;

      // A. Top Coastal Turquoise Bay — rolling swells, sunlight wave shimmers & dancing sparkles
      for (let i = 0; i < 14; i++) {
        const phase = t * (0.48 + (i % 3) * 0.14) + i * 0.83;
        const drift = (t * (0.014 + (i % 4) * 0.005) + i * 0.095) % 0.72;
        const bx = m.x + m.w * (0.04 + drift);
        const by = m.y + m.h * (0.088 + (i % 5) * 0.028 + Math.sin(phase) * 0.0032);
        // Stay clear of the right cliff headland above the cove
        if (bx > m.x + m.w * 0.58 && by < m.y + m.h * 0.135) continue;
        const rw = m.w * (0.068 + (i % 3) * 0.028);
        const alpha = 0.09 + 0.22 * Math.pow(Math.sin(phase * 0.9 + i), 2);

        const g = ctx.createLinearGradient(bx - rw / 2, by, bx + rw / 2, by);
        g.addColorStop(0, "rgba(255, 255, 255, 0)");
        g.addColorStop(0.5, `rgba(246, 254, 255, ${alpha.toFixed(3)})`);
        g.addColorStop(1, "rgba(255, 255, 255, 0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(bx, by, rw / 2, 2.5, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // Rolling curved shoreline surf waves lapping rhythmically along the turquoise cove water edge
      ctx.lineCap = "round";
      for (let w = 0; w < 3; w++) {
        const wp = (t * 0.36 + w / 3) % 1;
        const advance = wp * 0.022;
        const wa = Math.pow(Math.sin(wp * Math.PI), 1.35) * 0.34;
        ctx.strokeStyle = `rgba(245, 254, 255, ${wa.toFixed(3)})`;
        ctx.lineWidth = 2.5 - wp * 0.8;
        ctx.beginPath();
        ctx.moveTo(m.x + m.w * (0.54 + advance), m.y + m.h * (0.146 + advance * 0.18));
        ctx.quadraticCurveTo(
          m.x + m.w * (0.72 + advance * 0.75),
          m.y + m.h * (0.172 + advance * 0.28),
          m.x + m.w * (0.61 + advance * 0.65),
          m.y + m.h * (0.230 + advance * 0.24)
        );
        ctx.stroke();
      }

      // Gentle sunlit sea sparkles twinkling across the turquoise bay
      for (let s = 0; s < 16; s++) {
        const sp = t * (1.2 + (s % 4) * 0.35) + s * 1.9;
        const tw = Math.pow(Math.max(0, Math.sin(sp)), 6);
        if (tw < 0.08) continue;
        const sx = m.x + m.w * (0.06 + ((s * 0.137 + t * 0.008) % 0.68));
        const sy = m.y + m.h * (0.095 + ((s * 0.041) % 0.14));
        if (sx > m.x + m.w * 0.56 && sy < m.y + m.h * 0.135) continue;
        const r = 1.6 + tw * 2.2;
        ctx.fillStyle = `rgba(255, 255, 245, ${(tw * 0.72).toFixed(3)})`;
        ctx.fillRect(sx - r, sy - 0.65, r * 2, 1.3);
        ctx.fillRect(sx - 0.65, sy - r * 0.8, 1.3, r * 1.6);
      }

      // B. Distant Top-Right Cliff Waterfall
      this.drawSilkyWaterfall(ctx, {
        topL: { x: m.x + m.w * 0.854, y: m.y + m.h * 0.088 },
        topR: { x: m.x + m.w * 0.884, y: m.y + m.h * 0.084 },
        botR: { x: m.x + m.w * 0.858, y: m.y + m.h * 0.146 },
        botL: { x: m.x + m.w * 0.818, y: m.y + m.h * 0.144 },
        poolX: m.x + m.w * 0.836,
        poolY: m.y + m.h * 0.144,
        poolRx: m.w * 0.032,
        poolRy: m.h * 0.008,
        speed: 0.75,
        intensity: 0.75
      });

      // C. Left Mini Waterfall Cascade
      this.drawSilkyWaterfall(ctx, {
        topL: { x: m.x + m.w * 0.162, y: m.y + m.h * 0.408 },
        topR: { x: m.x + m.w * 0.224, y: m.y + m.h * 0.414 },
        botR: { x: m.x + m.w * 0.250, y: m.y + m.h * 0.470 },
        botL: { x: m.x + m.w * 0.188, y: m.y + m.h * 0.468 },
        poolX: m.x + m.w * 0.222,
        poolY: m.y + m.h * 0.470,
        poolRx: m.w * 0.048,
        poolRy: m.h * 0.011,
        speed: 0.92,
        intensity: 1.0
      });

      // D. Upper Creek, Central Turquoise Pond & Lower Garden Creek — lively flowing currents, ripples & glints!
      this.drawSmoothCreek(ctx, m, UPPER_CREEK_ABOVE, 8, 0.30, 0.30, 4.2);
      this.drawSmoothCreek(ctx, m, UPPER_CREEK_BELOW, 11, 0.28, 0.28, 5.2);
      this.drawSmoothCreek(ctx, m, LOWER_CREEK, 10, 0.30, 0.30, 4.8);

      // Gentle expanding surface ripples on the central pond & lower creek
      const pondRipples = [
        { nx: 0.482, ny: 0.434, rx: 0.036, ry: 0.009, speed: 0.48, off: 0.0 },
        { nx: 0.376, ny: 0.464, rx: 0.032, ry: 0.008, speed: 0.52, off: 0.45 },
        { nx: 0.562, ny: 0.362, rx: 0.022, ry: 0.006, speed: 0.58, off: 0.25 },
        { nx: 0.264, ny: 0.918, rx: 0.030, ry: 0.008, speed: 0.54, off: 0.7 }
      ];
      for (const rp of pondRipples) {
        for (let k = 0; k < 2; k++) {
          const p = (t * rp.speed + rp.off + k * 0.5) % 1;
          const a = Math.pow(Math.sin(p * Math.PI), 1.4) * 0.34;
          ctx.strokeStyle = `rgba(244, 254, 255, ${a.toFixed(3)})`;
          ctx.lineWidth = 1.3;
          ctx.beginPath();
          ctx.ellipse(
            m.x + rp.nx * m.w,
            m.y + rp.ny * m.h,
            m.w * rp.rx * (0.28 + p * 0.85),
            m.h * rp.ry * (0.28 + p * 0.85),
            0, 0, Math.PI * 2
          );
          ctx.stroke();
        }
      }

      // Drifting sunlit water glints riding along all 3 garden streams
      this.drawCreekSparkles(ctx, m, UPPER_CREEK_ABOVE, 5, 0.32);
      this.drawCreekSparkles(ctx, m, UPPER_CREEK_BELOW, 7, 0.28);
      this.drawCreekSparkles(ctx, m, LOWER_CREEK, 6, 0.30);

      ctx.restore();
    }

    drawCreekSparkles(ctx, m, polyline, count, speed) {
      const t = this.time;
      for (let i = 0; i < count; i++) {
        const p = (t * speed + i / count) % 1;
        const s = samplePolyline(polyline, p);
        const lane = Math.sin(i * 4.3 + t * 1.4) * 0.011;
        const l = Math.hypot(s.dx, s.dy) || 1;
        const x = m.x + (s.nx + (-s.dy / l) * lane) * m.w;
        const y = m.y + (s.ny + (s.dx / l) * lane * MAP_ASPECT) * m.h;
        const tw = Math.pow(Math.sin(p * Math.PI), 1.4) * (0.45 + 0.55 * Math.pow(Math.sin(t * 3.6 + i * 2.1), 2));
        if (tw < 0.08) continue;
        const r = 1.6 + tw * 1.8;
        ctx.fillStyle = `rgba(255, 255, 250, ${(tw * 0.78).toFixed(3)})`;
        ctx.beginPath();
        ctx.ellipse(x, y, r * 1.4, r * 0.55, Math.atan2(s.dy, s.dx * MAP_ASPECT), 0, Math.PI * 2);
        ctx.fill();
      }
    }

    drawSilkyWaterfall(ctx, cfg) {
      const t = this.time * cfg.speed;
      ctx.save();

      ctx.beginPath();
      ctx.moveTo(cfg.topL.x, cfg.topL.y);
      ctx.lineTo(cfg.topR.x, cfg.topR.y);
      ctx.lineTo(cfg.botR.x, cfg.botR.y);
      ctx.lineTo(cfg.botL.x, cfg.botL.y);
      ctx.closePath();
      ctx.clip();

      const minY = Math.min(cfg.topL.y, cfg.topR.y);
      const maxY = Math.max(cfg.botL.y, cfg.botR.y);
      const span = Math.max(10, maxY - minY);

      for (let layer = 0; layer < 2; layer++) {
        const phase = (t + layer * 0.5) % 1;
        const grad = ctx.createLinearGradient(0, minY - span + phase * span, 0, maxY + phase * span);
        const peakA = (layer === 0 ? 0.28 : 0.20) * cfg.intensity;
        grad.addColorStop(0.0, "rgba(245, 254, 255, 0)");
        grad.addColorStop(0.25, `rgba(240, 253, 255, ${peakA.toFixed(3)})`);
        grad.addColorStop(0.5, "rgba(245, 254, 255, 0)");
        grad.addColorStop(0.75, `rgba(232, 252, 255, ${(peakA * 0.85).toFixed(3)})`);
        grad.addColorStop(1.0, "rgba(245, 254, 255, 0)");
        ctx.fillStyle = grad;
        ctx.fillRect(
          Math.min(cfg.topL.x, cfg.botL.x) - 4,
          minY - 2,
          Math.max(cfg.topR.x, cfg.botR.x) - Math.min(cfg.topL.x, cfg.botL.x) + 8,
          span + 4
        );
      }

      for (let lane = 0; lane < 4; lane++) {
        const u = (lane + 0.5) / 4;
        const p = (t * 1.15 + lane * 0.27) % 1;
        const tx = cfg.topL.x + (cfg.topR.x - cfg.topL.x) * u;
        const ty = cfg.topL.y + (cfg.topR.y - cfg.topL.y) * u;
        const bx = cfg.botL.x + (cfg.botR.x - cfg.botL.x) * u;
        const by = cfg.botL.y + (cfg.botR.y - cfg.botL.y) * u;

        const y0 = ty + (by - ty) * Math.max(0, p - 0.22);
        const y1 = ty + (by - ty) * Math.min(1, p + 0.22);
        const x0 = tx + (bx - tx) * Math.max(0, p - 0.22);
        const x1 = tx + (bx - tx) * Math.min(1, p + 0.22);
        const a = Math.pow(Math.sin(p * Math.PI), 2) * 0.34 * cfg.intensity;

        const sg = ctx.createLinearGradient(x0, y0, x1, y1);
        sg.addColorStop(0, "rgba(255, 255, 255, 0)");
        sg.addColorStop(0.5, `rgba(250, 255, 255, ${a.toFixed(3)})`);
        sg.addColorStop(1, "rgba(255, 255, 255, 0)");
        ctx.strokeStyle = sg;
        ctx.lineWidth = 2.6;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
        ctx.stroke();
      }
      ctx.restore();

      ctx.save();
      const breathe = 0.88 + 0.14 * Math.sin(this.time * 2.6);
      const mistG = ctx.createRadialGradient(
        cfg.poolX, cfg.poolY, 1,
        cfg.poolX, cfg.poolY, cfg.poolRx * breathe
      );
      mistG.addColorStop(0, `rgba(248, 254, 255, ${(0.34 * cfg.intensity).toFixed(3)})`);
      mistG.addColorStop(0.55, `rgba(235, 252, 255, ${(0.14 * cfg.intensity).toFixed(3)})`);
      mistG.addColorStop(1, "rgba(235, 252, 255, 0)");
      ctx.fillStyle = mistG;
      ctx.beginPath();
      ctx.ellipse(cfg.poolX, cfg.poolY, cfg.poolRx * breathe, cfg.poolRy * breathe, 0, 0, Math.PI * 2);
      ctx.fill();

      for (let r = 0; r < 2; r++) {
        const rp = (this.time * 0.55 + r * 0.5) % 1;
        const ra = Math.pow(Math.sin(rp * Math.PI), 1.5) * 0.34 * cfg.intensity;
        ctx.strokeStyle = `rgba(246, 254, 255, ${ra.toFixed(3)})`;
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.ellipse(
          cfg.poolX,
          cfg.poolY + 1,
          cfg.poolRx * (0.45 + rp * 0.85),
          cfg.poolRy * (0.45 + rp * 0.85),
          0, 0, Math.PI * 2
        );
        ctx.stroke();
      }
      ctx.restore();
    }

    drawSmoothCreek(ctx, m, polyline, count, speed, ribbonSpan, maxW) {
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      for (let i = 0; i < count; i++) {
        const p = (this.time * speed + i / count) % 1;
        const pStart = Math.max(0, p - ribbonSpan * 0.5);
        const pMid = p;
        const pEnd = Math.min(0.999, p + ribbonSpan * 0.5);
        if (pEnd - pStart < 0.04) continue;

        const s0 = samplePolyline(polyline, pStart);
        const s1 = samplePolyline(polyline, pMid);
        const s2 = samplePolyline(polyline, pEnd);
        const lane = ((i % 3) - 1) * 0.0085;
        const norm = (s) => {
          const l = Math.hypot(s.dx, s.dy) || 1;
          return {
            x: m.x + (s.nx + (-s.dy / l) * lane) * m.w,
            y: m.y + (s.ny + (s.dx / l) * lane * MAP_ASPECT) * m.h
          };
        };
        const a = norm(s0);
        const b = norm(s1);
        const c = norm(s2);

        const fade = Math.pow(Math.sin(p * Math.PI), 2);
        const softGrad = ctx.createLinearGradient(a.x, a.y, c.x, c.y);
        softGrad.addColorStop(0, "rgba(225, 252, 255, 0)");
        softGrad.addColorStop(0.5, `rgba(235, 253, 255, ${(fade * 0.24).toFixed(3)})`);
        softGrad.addColorStop(1, "rgba(225, 252, 255, 0)");

        ctx.strokeStyle = softGrad;
        ctx.lineWidth = maxW;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.quadraticCurveTo(b.x, b.y, c.x, c.y);
        ctx.stroke();

        const fineGrad = ctx.createLinearGradient(a.x, a.y, c.x, c.y);
        fineGrad.addColorStop(0, "rgba(255, 255, 255, 0)");
        fineGrad.addColorStop(0.5, `rgba(250, 255, 255, ${(fade * 0.34).toFixed(3)})`);
        fineGrad.addColorStop(1, "rgba(255, 255, 255, 0)");
        ctx.strokeStyle = fineGrad;
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.quadraticCurveTo(b.x, b.y, c.x, c.y);
        ctx.stroke();
      }
    }

    /* ============ WORLD-INTEGRATED ARCHITECTURAL SIGNPOSTS ============ */
    drawWorldSignpost(ctx, { x, y, label, variant, scale, highlight }) {
      ctx.save();
      const s = scale || 1;
      const lift = highlight ? -2.5 : 0;
      const bob = Math.sin(this.time * 1.8 + x * 0.02) * 0.55;
      const baseY = y + lift + bob;

      ctx.font = `700 ${Math.round(11.8 * s)}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
      const tw = ctx.measureText(label).width;
      const padX = Math.round(11 * s);
      const bw = Math.max(Math.round(70 * s), tw + padX * 2);
      const bh = Math.round(24 * s);
      const postH = Math.round(10 * s);
      // Bulletproof viewport clamping so NO signpost ever gets cut off on lean phones!
      const margin = 10;
      const clampedX = Math.max(margin + bw / 2, Math.min(this.width - margin - bw / 2, x));
      x = clampedX;
      const bx = x - bw / 2;
      const by = baseY - bh - postH;

      ctx.fillStyle = "rgba(56, 38, 22, 0.26)";
      ctx.beginPath();
      ctx.ellipse(x, y + 1, bw * 0.34, 3.2 * s, 0, 0, Math.PI * 2);
      ctx.fill();

      if (variant === "mosque") {
        ctx.fillStyle = "#c9b38f";
        ctx.strokeStyle = "#6e5235";
        ctx.lineWidth = 1.2 * s;
        const footW = 4.8 * s;
        ctx.fillRect(x - bw * 0.25 - footW / 2, by + bh - 2, footW, postH + 2);
        ctx.strokeRect(x - bw * 0.25 - footW / 2, by + bh - 2, footW, postH + 2);
        ctx.fillRect(x + bw * 0.25 - footW / 2, by + bh - 2, footW, postH + 2);
        ctx.strokeRect(x + bw * 0.25 - footW / 2, by + bh - 2, footW, postH + 2);

        const grad = ctx.createLinearGradient(bx, by, bx, by + bh);
        grad.addColorStop(0, highlight ? "#fffaf0" : "#fcf4e3");
        grad.addColorStop(1, "#e7d2ae");
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.roundRect(bx, by, bw, bh, 7 * s);
        ctx.fill();
        ctx.strokeStyle = highlight ? "#e2a83c" : "#8b643b";
        ctx.lineWidth = 1.8 * s;
        ctx.stroke();

        ctx.strokeStyle = "rgba(182, 138, 76, 0.55)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(bx + 2.5, by + 2.5, bw - 5, bh - 5, 5 * s);
        ctx.stroke();

        ctx.fillStyle = "#2b8d8a";
        ctx.beginPath();
        ctx.arc(x, by + 1, 5.2 * s, Math.PI, 0);
        ctx.fill();
        ctx.strokeStyle = "#8b643b";
        ctx.lineWidth = 1.2 * s;
        ctx.stroke();
        ctx.fillStyle = "#f7cc54";
        ctx.beginPath();
        ctx.arc(x, by - 5.2 * s, 2.2 * s, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = "#472c18";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(label, x, by + bh / 2 + 0.5);
      } else if (variant === "marble") {
        ctx.fillStyle = "#dfd2bc";
        ctx.strokeStyle = "#8a704c";
        ctx.lineWidth = 1.2 * s;
        const pW = 4.6 * s;
        ctx.fillRect(x - bw * 0.24 - pW / 2, by + bh - 2, pW, postH + 2);
        ctx.strokeRect(x - bw * 0.24 - pW / 2, by + bh - 2, pW, postH + 2);
        ctx.fillRect(x + bw * 0.24 - pW / 2, by + bh - 2, pW, postH + 2);
        ctx.strokeRect(x + bw * 0.24 - pW / 2, by + bh - 2, pW, postH + 2);

        const grad = ctx.createLinearGradient(bx, by, bx, by + bh);
        grad.addColorStop(0, highlight ? "#ffffff" : "#fdf8ee");
        grad.addColorStop(1, "#ece0c9");
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.roundRect(bx, by, bw, bh, 6 * s);
        ctx.fill();
        ctx.strokeStyle = highlight ? "#d9a23b" : "#9c7b4d";
        ctx.lineWidth = 1.8 * s;
        ctx.stroke();

        ctx.strokeStyle = "rgba(196, 152, 82, 0.55)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(bx + 2.5, by + 2.5, bw - 5, bh - 5, 4 * s);
        ctx.stroke();

        ctx.fillStyle = "#dfb04c";
        ctx.strokeStyle = "#7a5828";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x, by - 5.5 * s);
        ctx.lineTo(x + 4.5 * s, by - 1 * s);
        ctx.lineTo(x, by + 3.2 * s);
        ctx.lineTo(x - 4.5 * s, by - 1 * s);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = "#48301c";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(label, x, by + bh / 2 + 0.8);
      } else {
        const postW = 6 * s;
        const postGrad = ctx.createLinearGradient(x - postW / 2, 0, x + postW / 2, 0);
        postGrad.addColorStop(0, "#7c4b24");
        postGrad.addColorStop(0.5, "#b37640");
        postGrad.addColorStop(1, "#6a3c1a");
        ctx.fillStyle = postGrad;
        ctx.fillRect(x - postW / 2, by + bh - 2, postW, postH + 3);
        ctx.strokeStyle = "#4d2a11";
        ctx.lineWidth = 1.2 * s;
        ctx.strokeRect(x - postW / 2, by + bh - 2, postW, postH + 3);

        const woodGrad = ctx.createLinearGradient(bx, by, bx, by + bh);
        woodGrad.addColorStop(0, highlight ? "#d99f62" : "#c6894c");
        woodGrad.addColorStop(1, "#9a5f2c");
        ctx.fillStyle = woodGrad;
        ctx.beginPath();
        ctx.roundRect(bx - 2, by - 2, bw + 4, bh + 4, 6 * s);
        ctx.fill();
        ctx.strokeStyle = highlight ? "#ffe896" : "#593216";
        ctx.lineWidth = 1.7 * s;
        ctx.stroke();

        const parchGrad = ctx.createLinearGradient(bx, by, bx, by + bh);
        parchGrad.addColorStop(0, "#fdf5e2");
        parchGrad.addColorStop(1, "#f0dfb9");
        ctx.fillStyle = parchGrad;
        ctx.beginPath();
        ctx.roundRect(bx + 1.5, by + 1.5, bw - 3, bh - 3, 4 * s);
        ctx.fill();

        ctx.fillStyle = "#69a841";
        ctx.strokeStyle = "#3e6b23";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.ellipse(bx + 4 * s, by - 2 * s, 4.5 * s, 2.5 * s, -0.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.ellipse(bx + 9.5 * s, by - 3 * s, 3.6 * s, 2.1 * s, 0.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = "#6da842";
        ctx.beginPath();
        ctx.arc(x - 4 * s, y, 2.5 * s, Math.PI, 0);
        ctx.arc(x + 4 * s, y, 2.2 * s, Math.PI, 0);
        ctx.fill();

        ctx.fillStyle = "#3f2310";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(label, x, by + bh / 2 + 0.5);
      }

      ctx.restore();
    }

    drawAmbientBreeze(ctx, m, theme) {
      for (const pt of this.petals) {
        const px = m.x + pt.nx * m.w;
        const py = m.y + pt.ny * m.h;
        const rot = this.time * 1.4 + pt.phase;
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(rot);
        if (pt.kind === "leaf") {
          ctx.fillStyle = "rgba(130, 188, 76, 0.72)";
          ctx.beginPath();
          ctx.ellipse(0, 0, pt.size * 1.2, pt.size * 0.6, 0, 0, Math.PI * 2);
          ctx.fill();
        } else if (pt.kind === "petal") {
          ctx.fillStyle = "rgba(255, 251, 236, 0.85)";
          ctx.beginPath();
          ctx.ellipse(0, 0, pt.size, pt.size * 0.65, 0, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillStyle = "rgba(255, 246, 184, 0.58)";
          ctx.beginPath();
          ctx.arc(0, 0, pt.size * 0.7, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      for (const b of this.butterflies) {
        const bx = m.x + (b.nx + Math.sin(this.time * b.speed + b.phase) * 0.03) * m.w;
        const by = m.y + (b.ny + Math.cos(this.time * b.speed * 1.3 + b.phase) * 0.018) * m.h;
        const alpha = 0.55 + 0.45 * Math.abs(Math.sin(this.time * 3 + b.phase));
        ctx.fillStyle = theme === "night" ? `rgba(255, 242, 130, ${alpha.toFixed(2)})` : b.color;
        ctx.beginPath();
        ctx.arc(bx, by, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    drawSpeechBubble(ctx, cx, cy, text) {
      ctx.save();
      ctx.font = '700 11.5px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      const tw = ctx.measureText(text).width;
      const bw = tw + 16;
      const bh = 22;
      ctx.fillStyle = "#fffaf0";
      ctx.beginPath();
      ctx.roundRect(cx - bw / 2, cy - bh, bw, bh, 10);
      ctx.fill();
      ctx.strokeStyle = "#6e4624";
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.fillStyle = "#3d1e0d";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(text, cx, cy - bh / 2 + 0.5);
      ctx.restore();
    }

    drawWarmGlow(ctx, x, y, r) {
      const grad = ctx.createRadialGradient(x, y, 4, x, y, r);
      grad.addColorStop(0, "rgba(255, 228, 130, 0.44)");
      grad.addColorStop(1, "rgba(255, 228, 130, 0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  global.StardewFarmHome = StardewFarmHome;
})(window);
