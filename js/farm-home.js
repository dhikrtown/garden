/* Dhikr Farm — 2.5D Layered Coastal Mosque Garden Estate Engine
 * Uses coastal-garden-map-empty.png (1024x1792) + high-res atlas sprites:
 * - Grand Central Oak seated INSIDE a split back/front stone ring planter
 * - No pasted bridge or boat; Quran Pavilion on open lower-right sunlit lawn
 * - Wooden benches resting cleanly on paved plaza shoulders (never over gardens)
 * - True bench-sitting posture & strict edge-locked pathfinding (NEVER walks on water!)
 */
(function (global) {
  const MAP_ASPECT = 768 / 1376;

  // =========================================================================
  // 1. 2.5D Y-SORTED SCENE OBJECTS (EXACT new placement.svg COORDINATES & SCALES!)
  // =========================================================================
  const SCENE_OBJECTS = [
    // Upper-Left Coastal Mosque on cliff lawn (Salah Times landmark)
    { id: "mosque", key: "atlas_mosque", nx: 0.1921, ny: 0.2202, hFrac: 0.1897, sortY: 0.205, shadowRx: 0.140, shadowRy: 0.020 },

    // Upper-Right Cozy Cottage on grassy bank (About landmark)
    { id: "cottage", key: "atlas_cottage", nx: 0.8223, ny: 0.4208, hFrac: 0.1221, sortY: 0.404, shadowRx: 0.106, shadowRy: 0.017 },

    // Wooden Bench & Ornate Street Lamp on right grassy overlook
    { id: "benchR",    key: "atlas_bench", nx: 0.8776, ny: 0.5378, hFrac: 0.0560, sortY: 0.525, flipX: true, shadowRx: 0.052, shadowRy: 0.010 },
    { id: "lampBench", key: "atlas_lamp",  nx: 0.9408, ny: 0.5523, hFrac: 0.1047, sortY: 0.552, flipX: true, glow: true, shadowRx: 0.018, shadowRy: 0.005 },

    // Grand Central Oak growing right out of the circular cobblestone plaza (walk behind OR sit at its roots!)
    { id: "grandOak", key: "atlas_grand_oak", nx: 0.5241, ny: 0.6214, hFrac: 0.1672, sortY: 0.606, sway: 1.0, shadowRx: 0.095, shadowRy: 0.016 },

    // Lower-Left Jasmine Pergola (Plant Dhikr landmark)
    { id: "pergola", key: "obj_pergola", nx: 0.1634, ny: 0.6948, hFrac: 0.1512, sortY: 0.688, shadowRx: 0.125, shadowRy: 0.020 },

    // Lower-Right Domed Marble Pavilion (Quran landmark)
    { id: "pavilion", key: "atlas_pavilion", nx: 0.8223, ny: 0.8278, hFrac: 0.2064, sortY: 0.808, shadowRx: 0.125, shadowRy: 0.022 }
  ];

  // Exact sitting poses from new placement.svg (flipped on bench to match bench angle, natural at tree base!)
  const BENCH_BY_NODE = {
    stopBenchR:   { id: "benchR",   nx: 0.8899, ny: 0.5174, hFrac: 0.0443, sortY: 0.530, flipX: true,  face: "down" },
    stopTreeBase: { id: "grandOak", nx: 0.4889, ny: 0.6156, hFrac: 0.0443, sortY: 0.616, flipX: false, face: "down" }
  };

  // =========================================================================
  // 2. FULL WALKABLE PATHWAY + PLAIN GRASS + HILLTOP GRAPH (ONLY WATER & FLOWERS BLOCKED!)
  // =========================================================================
  const WAYPOINTS = {
    // Top-Right Winding Hilltop Trail (character climbs all the way to the hilltop overlook!)
    hillTop:        { nx: 0.936, ny: 0.104, face: "left",  neighbors: ["hill3"] },
    hill3:          { nx: 0.876, ny: 0.120, face: "right", neighbors: ["hillTop", "hill2"] },
    hill2:          { nx: 0.946, ny: 0.140, face: "left",  neighbors: ["hill3", "hill1"] },
    hill1:          { nx: 0.870, ny: 0.168, face: "down",  neighbors: ["hill2", "beachNE"] },
    beachNE:        { nx: 0.904, ny: 0.206, face: "left",  neighbors: ["hill1", "beachE"] },

    // Sandy Cove Beach, Grassy Sand-Point & Upper-Left Mosque Cliff Trail (full walkable sand & grass, zero water!)
    beachE:         { nx: 0.804, ny: 0.242, face: "left",  neighbors: ["beachNE", "beachShoreMid", "beachMid"] },
    beachShoreMid:  { nx: 0.684, ny: 0.256, face: "down",  neighbors: ["beachE", "beachMid", "beachShoreW", "beachW"] },
    beachMid:       { nx: 0.718, ny: 0.284, face: "left",  neighbors: ["beachE", "beachShoreMid", "beachSouthE", "beachW"] },
    beachShoreW:    { nx: 0.520, ny: 0.266, face: "right", neighbors: ["beachShoreMid", "beachW", "beachGrassTip"] },
    beachGrassTip:  { nx: 0.456, ny: 0.288, face: "right", neighbors: ["mosqueTrailS", "beachShoreW", "beachW", "upperFork"] },
    beachW:         { nx: 0.564, ny: 0.292, face: "left",  neighbors: ["beachShoreW", "beachShoreMid", "beachMid", "beachGrassTip", "beachSouth", "beachSouthE", "upperFork"] },
    beachSouth:     { nx: 0.524, ny: 0.324, face: "down",  neighbors: ["upperFork", "beachW", "beachSouthE", "bridgeN"] },
    beachSouthE:    { nx: 0.648, ny: 0.308, face: "left",  neighbors: ["beachW", "beachMid", "beachSouth"] },
    mosqueOverlook: { nx: 0.432, ny: 0.184, face: "right", neighbors: ["mosqueTrailN"] },
    mosqueTrailN:   { nx: 0.364, ny: 0.216, face: "down",  neighbors: ["mosqueOverlook", "mosqueSteps", "mosqueTrailB"] },
    mosqueSteps:    { nx: 0.284, ny: 0.232, face: "up",    neighbors: ["mosqueTrailN", "mosqueTrailB", "mosqueLawnS"] },
    mosqueLawnW:    { nx: 0.088, ny: 0.238, face: "right", neighbors: ["mosqueLawnS"] },
    mosqueLawnS:    { nx: 0.178, ny: 0.248, face: "right", neighbors: ["mosqueLawnW", "mosqueSteps", "mosqueTrailB"] },
    mosqueTrailB:   { nx: 0.264, ny: 0.262, face: "down",  neighbors: ["mosqueTrailN", "mosqueSteps", "mosqueLawnS", "mosqueTrailS"] },
    mosqueTrailS:   { nx: 0.354, ny: 0.286, face: "down",  neighbors: ["mosqueTrailB", "beachGrassTip", "upperFork"] },

    // Upper Dirt Junction & Stone Creek Bridge
    upperFork:      { nx: 0.422, ny: 0.320, face: "down",  neighbors: ["mosqueTrailS", "beachGrassTip", "beachW", "beachSouth", "bridgeN"] },
    bridgeN:        { nx: 0.366, ny: 0.368, face: "right", neighbors: ["upperFork", "beachSouth", "bridgeMid"] },
    bridgeMid:      { nx: 0.532, ny: 0.415, face: "right", neighbors: ["bridgeN", "bridgeS"] },
    bridgeS:        { nx: 0.712, ny: 0.452, face: "down",  neighbors: ["bridgeMid", "cottageLawnW", "cottageSteps", "eastRoadN"] },

    // Cozy Cottage Walkable Grass Lawn (in front, west & porch side — zero clipping through cottage walls!)
    cottageLawnW:   { nx: 0.672, ny: 0.414, face: "right", neighbors: ["bridgeS", "cottageSteps"] },
    cottageLawnE:   { nx: 0.876, ny: 0.432, face: "up",    neighbors: ["cottageSteps"] },
    cottageSteps:   { nx: 0.762, ny: 0.434, face: "up",    neighbors: ["bridgeS", "cottageLawnW", "cottageLawnE"] },

    // East Main Road, Bench Grass Terrace & Natural Front Bench Approach (never climbs over backrest!)
    eastRoadN:      { nx: 0.742, ny: 0.494, face: "down",  neighbors: ["bridgeS", "benchLawnN", "benchLawnW", "eastRoadMid"] },
    benchLawnN:     { nx: 0.844, ny: 0.486, face: "down",  neighbors: ["eastRoadN", "benchLawnW"] },
    benchLawnW:     { nx: 0.780, ny: 0.538, face: "right", neighbors: ["eastRoadN", "benchLawnN", "eastRoadMid", "benchApproach", "benchLawnS"] },
    benchApproach:  { nx: 0.812, ny: 0.544, face: "right", neighbors: ["benchLawnW", "benchLawnS", "stopBenchR"] },
    stopBenchR:     { nx: 0.858, ny: 0.534, face: "down",  bench: true, neighbors: ["benchApproach"] },
    benchLawnS:     { nx: 0.846, ny: 0.580, face: "left",  neighbors: ["benchLawnW", "benchApproach", "plazaE"] },
    eastRoadMid:    { nx: 0.694, ny: 0.556, face: "down",  neighbors: ["eastRoadN", "benchLawnW", "midGrassE", "plazaNE", "plazaE"] },

    // Plain Grass Mound North of Central Plaza (clear of flower tuft at 0.61, 0.448!)
    midGrassE:      { nx: 0.606, ny: 0.498, face: "left",  neighbors: ["eastRoadMid", "midGrassW", "plazaN"] },
    midGrassW:      { nx: 0.454, ny: 0.514, face: "down",  neighbors: ["midGrassE", "plazaNW", "plazaN"] },

    // Complete 360° Central Cobblestone Plaza (passable BEHIND Grand Oak + sittable AT TREE BASE!)
    plazaN:         { nx: 0.524, ny: 0.562, face: "right", neighbors: ["midGrassW", "midGrassE", "plazaNW", "plazaNE"] },
    plazaNE:        { nx: 0.648, ny: 0.576, face: "down",  neighbors: ["plazaN", "eastRoadMid", "plazaE"] },
    plazaE:         { nx: 0.692, ny: 0.616, face: "down",  neighbors: ["eastRoadMid", "benchLawnS", "plazaNE", "plazaSE", "pavilionLawnN"] },
    plazaSE:        { nx: 0.652, ny: 0.656, face: "left",  neighbors: ["plazaE", "plazaS", "pavilionLawnN"] },
    plazaS:         { nx: 0.536, ny: 0.672, face: "down",  neighbors: ["plazaSE", "plazaSW", "stopTreeBase", "southNeck"] },
    plazaSW:        { nx: 0.402, ny: 0.664, face: "up",    neighbors: ["plazaS", "plazaW", "stopTreeBase", "pergolaEast"] },
    plazaW:         { nx: 0.344, ny: 0.616, face: "up",    neighbors: ["plazaSW", "plazaNW", "stopTreeBase", "pergolaEast"] },
    plazaNW:        { nx: 0.354, ny: 0.564, face: "right", neighbors: ["plazaW", "plazaN", "midGrassW", "pergolaBack"] },
    stopTreeBase:   { nx: 0.488, ny: 0.620, face: "down",  bench: true, neighbors: ["plazaW", "plazaSW", "plazaS"] },

    // Jasmine Pergola Walkable Area (cleanly BEHIND canopy, outside right side & in front of steps — ZERO side pass-through!)
    pergolaBack:    { nx: 0.242, ny: 0.556, face: "down",  neighbors: ["plazaNW"] },
    pergolaEast:    { nx: 0.346, ny: 0.698, face: "left",  neighbors: ["plazaW", "plazaSW", "pergolaSteps"] },
    pergolaSteps:   { nx: 0.278, ny: 0.708, face: "up",    neighbors: ["pergolaEast", "pergolaLawnS"] },
    pergolaLawnS:   { nx: 0.278, ny: 0.730, face: "down",  neighbors: ["pergolaSteps", "pergolaLawnW", "southPlazaN"] },
    pergolaLawnW:   { nx: 0.168, ny: 0.714, face: "right", neighbors: ["pergolaLawnS"] },

    // Lower Road, Pavilion Plain Grass & South Loop (ZERO flowers!)
    southNeck:      { nx: 0.538, ny: 0.710, face: "down",  neighbors: ["plazaS", "southPlazaN", "pavilionLawnW"] },
    southPlazaN:    { nx: 0.464, ny: 0.774, face: "down",  neighbors: ["southNeck", "pergolaLawnS", "pavilionLawnW", "southPlazaS"] },
    southPlazaS:    { nx: 0.486, ny: 0.844, face: "down",  neighbors: ["southPlazaN", "pavilionLawnS", "southWrapW", "southEastRoad"] },
    southWrapW:     { nx: 0.368, ny: 0.904, face: "down",  neighbors: ["southPlazaS", "southWrapS"] },
    southWrapS:     { nx: 0.496, ny: 0.946, face: "right", neighbors: ["southWrapW", "southEastRoad"] },
    southEastRoad:  { nx: 0.632, ny: 0.896, face: "right", neighbors: ["southPlazaS", "southWrapS", "pavilionLawnS", "southEastEnd"] },
    southEastEnd:   { nx: 0.794, ny: 0.880, face: "right", neighbors: ["southEastRoad"] },

    // Marble Pavilion Plain Grass Lawn (cleanly outside flower rim & pillars!)
    pavilionLawnN:  { nx: 0.742, ny: 0.652, face: "down",  neighbors: ["plazaE", "plazaSE", "pavilionLawnW"] },
    pavilionLawnW:  { nx: 0.638, ny: 0.752, face: "right", neighbors: ["southNeck", "southPlazaN", "pavilionLawnN", "quranSteps"] },
    quranSteps:     { nx: 0.666, ny: 0.824, face: "right", neighbors: ["pavilionLawnW", "pavilionLawnS"] },
    pavilionLawnS:  { nx: 0.614, ny: 0.854, face: "down",  neighbors: ["quranSteps", "southPlazaS", "southEastRoad"] }
  };

  const IDLE_DESTS = [
    "plazaS", "plazaN", "stopBenchR", "stopTreeBase",
    "hillTop", "beachMid", "mosqueSteps", "mosqueOverlook",
    "cottageSteps", "quranSteps", "pergolaSteps", "southPlazaN"
  ];

  // Exact creek polylines traced from the uniform coastal maps (flowing cleanly inside water banks, zero overlap with bridge!)
  const UPPER_CREEK_ABOVE = [
    { nx: 0.992, ny: 0.304 },
    { nx: 0.912, ny: 0.318 },
    { nx: 0.858, ny: 0.344 },
    { nx: 0.745, ny: 0.358 },
    { nx: 0.642, ny: 0.376 },
    { nx: 0.580, ny: 0.398 }
  ];
  const UPPER_CREEK_BELOW = [
    { nx: 0.486, ny: 0.448 },
    { nx: 0.392, ny: 0.474 },
    { nx: 0.252, ny: 0.472 },
    { nx: 0.145, ny: 0.496 },
    { nx: 0.068, ny: 0.522 },
    { nx: 0.006, ny: 0.540 }
  ];

  // Painted bushes, hedges & flower beds on the uniform coastal maps — gently swaying in the coastal breeze!
  const SWAYING_MAP_TREES = [
    // Upper hillside & cliffside foliage
    { nx: 0.958, ny: 0.272, rx: 0.056, ry: 0.030, amp: 0.028, speed: 1.55, phase: 0.4 },
    { nx: 0.276, ny: 0.324, rx: 0.040, ry: 0.022, amp: 0.032, speed: 1.75, phase: 1.2 },
    { nx: 0.034, ny: 0.394, rx: 0.042, ry: 0.028, amp: 0.026, speed: 1.48, phase: 2.0 },
    { nx: 0.032, ny: 0.468, rx: 0.048, ry: 0.028, amp: 0.030, speed: 1.62, phase: 2.9 },
    // Bridge-south flower tuft & eastern bank shrubs
    { nx: 0.608, ny: 0.450, rx: 0.052, ry: 0.022, amp: 0.036, speed: 1.82, phase: 0.9 },
    { nx: 0.966, ny: 0.414, rx: 0.042, ry: 0.024, amp: 0.028, speed: 1.50, phase: 3.6 },
    { nx: 0.972, ny: 0.478, rx: 0.038, ry: 0.024, amp: 0.030, speed: 1.66, phase: 4.3 },
    // Mid-left flower bush & twin central path red tulips
    { nx: 0.068, ny: 0.580, rx: 0.074, ry: 0.036, amp: 0.030, speed: 1.42, phase: 1.7 },
    { nx: 0.472, ny: 0.684, rx: 0.028, ry: 0.024, amp: 0.052, speed: 2.15, phase: 0.6 },
    { nx: 0.612, ny: 0.680, rx: 0.028, ry: 0.024, amp: 0.052, speed: 2.05, phase: 2.3 },
    // Lush mid-right & lower flower hedges + foreground flower island
    { nx: 0.922, ny: 0.658, rx: 0.090, ry: 0.050, amp: 0.028, speed: 1.38, phase: 3.1 },
    { nx: 0.088, ny: 0.722, rx: 0.088, ry: 0.044, amp: 0.028, speed: 1.46, phase: 4.8 },
    { nx: 0.232, ny: 0.800, rx: 0.102, ry: 0.034, amp: 0.030, speed: 1.52, phase: 5.5 },
    { nx: 0.908, ny: 0.830, rx: 0.102, ry: 0.046, amp: 0.028, speed: 1.35, phase: 2.6 },
    { nx: 0.466, ny: 0.896, rx: 0.058, ry: 0.028, amp: 0.046, speed: 1.98, phase: 1.1 },
    { nx: 0.862, ny: 0.946, rx: 0.132, ry: 0.048, amp: 0.026, speed: 1.32, phase: 3.9 }
  ];

  // Water habitats where tiny fishes occasionally leap out and splash back in!
  const FISH_SPOTS = [
    { zone: "ocean",  nxMin: 0.26, nxMax: 0.52, nyMin: 0.114, nyMax: 0.138, scale: 0.62, span: 0.034, height: 0.017, color: "#d8f2ff", fin: "#7ec8e8" },
    { zone: "cove",   nxMin: 0.53, nxMax: 0.72, nyMin: 0.194, nyMax: 0.220, scale: 0.76, span: 0.038, height: 0.019, color: "#e4f8ff", fin: "#68c7d8" },
    { zone: "stream", nxMin: 0.66, nxMax: 0.80, nyMin: 0.354, nyMax: 0.368, scale: 0.70, span: 0.030, height: 0.016, color: "#ffd89c", fin: "#f28c4b" },
    { zone: "pool",   nxMin: 0.25, nxMax: 0.41, nyMin: 0.464, nyMax: 0.478, scale: 0.82, span: 0.034, height: 0.019, color: "#ffe1a8", fin: "#ef8b4e" },
    { zone: "pond",   nxMin: 0.08, nxMax: 0.27, nyMin: 0.920, nyMax: 0.958, scale: 0.96, span: 0.042, height: 0.022, color: "#ffd996", fin: "#e87842" }
  ];

  // Clean 4-direction compass facing for the dedicated 4-direction x 4-frame walk cycle
  function directionFromDelta(vx, dy) {
    if (Math.abs(vx) >= Math.abs(dy) * 0.85) {
      return vx >= 0 ? "right" : "left";
    }
    return dy >= 0 ? "down" : "up";
  }

  // Smooth perspective depth scaling from far northern hilltop (0.52x) through central plaza (0.94x) to foreground (1.18x)
  function depthScale(ny) {
    const t = Math.max(0, Math.min(1, (ny - 0.10) / 0.82));
    return 0.52 + t * 0.66;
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
        sitElapsed: 0,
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
      this.walkTarget = null; // { nx, ny, life } subtle golden ripple on clicked dry-stone spot
      this.pointerDragging = false;
      this.lastDragWalkAt = 0;
      this.activeScrollZone = null; // Shown ONLY when hovered, highlighted, or clicked!
      this.activeScrollTimer = 0;
      this.scrollFade = { id: null, alpha: 0 };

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

      // Occasional tiny jumping fishes + water splash rings in the stream, pond, cove & ocean
      this.jumpingFishes = [];
      this.fishSpawnTimer = 2.8 + Math.random() * 2.5;
      this.waterSplashes = [];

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
        this.farmer.sitElapsed = 0;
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
      const zoneAlias = {
        cottage: "farmhouse",
        mosque: "farmhouse",
        about: "about",
        quran: "quran",
        grove: "field"
      };
      if (zoneAlias[alias]) {
        this.activeScrollZone = zoneAlias[alias];
        this.activeScrollTimer = 2.6;
      }
      const target = mapAlias[alias] || "plazaS";
      const queue = this.planRouteTo(target);

      clearTimeout(this._arriveFailsafe);
      this._arriveFailsafe = null;

      this.farmer.pathQueue = queue;
      this.farmer.customStop = null;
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

    // Find closest valid dry-stone point on any WAYPOINTS edge so user clicks NEVER step on water or gardens!
    findClosestDryPoint(nx, ny) {
      let best = null;
      const seen = new Set();
      for (const [idA, a] of Object.entries(WAYPOINTS)) {
        for (const idB of a.neighbors) {
          const key = idA < idB ? `${idA}|${idB}` : `${idB}|${idA}`;
          if (seen.has(key)) continue;
          seen.add(key);
          const b = WAYPOINTS[idB];
          if (!b) continue;
          const ax = a.nx * MAP_ASPECT, ay = a.ny;
          const bx = b.nx * MAP_ASPECT, by = b.ny;
          const px = nx * MAP_ASPECT, py = ny;
          const dx = bx - ax, dy = by - ay;
          const len2 = dx * dx + dy * dy || 1e-9;
          const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2));
          const cx = ax + dx * t, cy = ay + dy * t;
          const dist = Math.hypot(px - cx, py - cy);
          if (!best || dist < best.dist) {
            best = {
              idA,
              idB,
              t,
              nx: a.nx + (b.nx - a.nx) * t,
              ny: a.ny + (b.ny - a.ny) * t,
              dist
            };
          }
        }
      }
      return best;
    }

    // Walk smoothly along the walkways & plain grass to where user clicked/pointed (including bench, tree base & hilltop!)
    walkToMapPoint(nx, ny) {
      if (nx < 0 || nx > 1 || ny < 0.08 || ny > 0.99) return;
      this.cancelPendingArrival();
      this.farmer.paused = false;

      // 1. Clicking right on the wooden bench -> walk over and sit properly on the bench!
      const benchDist = Math.hypot((nx - 0.878) * MAP_ASPECT, ny - 0.516);
      if (benchDist < 0.050) {
        const queue = this.planRouteTo("stopBenchR");
        this.farmer.pathQueue = queue;
        this.farmer.customStop = null;
        this.farmer.fastMode = false;
        this.farmer.arriveFace = "down";
        this.farmer.idleTimer = 6.5;
        this.walkTarget = { nx: 0.888, ny: 0.520, life: 1.0 };
        return;
      }

      // 2. Clicking the bottom/base of the Grand Oak tree -> walk over and sit peacefully under the tree!
      const treeBaseDist = Math.hypot((nx - 0.512) * MAP_ASPECT, ny - 0.604);
      if (treeBaseDist < 0.054) {
        const queue = this.planRouteTo("stopTreeBase");
        this.farmer.pathQueue = queue;
        this.farmer.customStop = null;
        this.farmer.fastMode = false;
        this.farmer.arriveFace = "down";
        this.farmer.idleTimer = 6.5;
        this.walkTarget = { nx: 0.489, ny: 0.616, life: 1.0 };
        return;
      }

      const closest = this.findClosestDryPoint(nx, ny);
      if (!closest) return;

      const targetNode = closest.t <= 0.5 ? closest.idA : closest.idB;
      const queue = this.planRouteTo(targetNode);
      this.farmer.pathQueue = queue;
      this.farmer.fastMode = false;
      this.farmer.arriveFace = "down";
      this.farmer.idleTimer = 5.0; // Rests peacefully for 5s, then returns to auto-walking!

      // If projected point lies cleanly mid-segment, walk to the exact point along that dry edge
      if (closest.t > 0.14 && closest.t < 0.86 && !WAYPOINTS[closest.idA].bench && !WAYPOINTS[closest.idB].bench) {
        this.farmer.customStop = {
          nx: closest.nx,
          ny: closest.ny,
          edgeFrom: targetNode,
          edgeTo: targetNode === closest.idA ? closest.idB : closest.idA
        };
      } else {
        this.farmer.customStop = null;
      }

      this.walkTarget = { nx: closest.nx, ny: closest.ny, life: 1.0 };
    }

    getSkyTheme() {
      const mode = this.state?.settings?.skyMode || "auto";
      if (mode !== "auto") return mode;
      const now = new Date();
      const mins = now.getHours() * 60 + now.getMinutes();
      if (mins >= 270 && mins < 450) return "dawn";       // 4:30 AM – 7:29 AM (Fajr / Sunrise)
      if (mins >= 450 && mins < 870) return "day";        // 7:30 AM – 2:29 PM (Noon / Dhuhr)
      if (mins >= 870 && mins < 1035) return "afternoon"; // 2:30 PM – 5:14 PM (Afternoon / Asr)
      if (mins >= 1035 && mins < 1125) return "sunset";   // 5:15 PM – 6:44 PM (Sunset / Maghrib)
      return "night";                                     // 6:45 PM – 4:29 AM (Night / Isha)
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

      this.canvas.addEventListener("pointerdown", (ev) => {
        const pos = this.pointerToLocal(ev);
        if (this.hitFarmer(pos.x, pos.y) || this.hitZone(pos.x, pos.y)) return;
        this.pointerDragging = true;
      });

      window.addEventListener("pointerup", () => {
        this.pointerDragging = false;
      });

      this.canvas.addEventListener("pointermove", (ev) => {
        const pos = this.pointerToLocal(ev);
        this.hoveringFarmer = this.hitFarmer(pos.x, pos.y);
        this.hoveredZone = this.hoveringFarmer ? null : this.hitZone(pos.x, pos.y);
        this.canvas.style.cursor = this.hoveringFarmer || this.hoveredZone ? "pointer" : "default";

        // Smoothly follow pointer while pressing & dragging on the stone paths
        if (this.pointerDragging && !this.hoveringFarmer && !this.hoveredZone) {
          const now = performance.now();
          if (now - this.lastDragWalkAt > 240) {
            this.lastDragWalkAt = now;
            const m = this.mapRect;
            this.walkToMapPoint((pos.x - m.x) / m.w, (pos.y - m.y) / m.h);
          }
        }
      });

      this.canvas.addEventListener("pointerleave", () => {
        this.hoveredZone = null;
        this.hoveringFarmer = false;
        this.pointerDragging = false;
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
        if (zone) {
          if (zone.id === "farmhouse" && this.callbacks.onFarmhouseClick) {
            this.callbacks.onFarmhouseClick();
          } else if (zone.id === "about" && this.callbacks.onAboutClick) {
            this.callbacks.onAboutClick();
          } else if (zone.id === "quran" && this.callbacks.onQuranClick) {
            this.callbacks.onQuranClick();
          } else if (zone.id === "field" && this.callbacks.onFieldClick) {
            this.callbacks.onFieldClick();
          } else if (zone.id === "qibla" && this.callbacks.onQiblaClick) {
            this.callbacks.onQiblaClick();
          }
          return;
        }

        // Open map click/tap: walk smoothly along the dry stone paths to where user pointed/clicked!
        const m = this.mapRect;
        const nx = (pos.x - m.x) / m.w;
        const ny = (pos.y - m.y) / m.h;
        this.walkToMapPoint(nx, ny);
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

      if (this.activeScrollTimer > 0) {
        this.activeScrollTimer -= dt;
        if (this.activeScrollTimer <= 0) this.activeScrollZone = null;
      }

      // Smooth fade for hover/click parchment scroll ribbon (hidden when idle!)
      const desiredScrollId = this.hoveredZone?.id || this.activeScrollZone;
      if (desiredScrollId) {
        if (this.scrollFade.id !== desiredScrollId) {
          this.scrollFade.id = desiredScrollId;
          this.scrollFade.alpha = Math.min(this.scrollFade.alpha, 0.25);
        }
        this.scrollFade.alpha = Math.min(1, this.scrollFade.alpha + dt * 7.5);
      } else {
        this.scrollFade.alpha = Math.max(0, this.scrollFade.alpha - dt * 5.5);
        if (this.scrollFade.alpha <= 0.01) this.scrollFade.id = null;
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
              // If user clicked a mid-segment dry-stone spot, finish stepping along that edge to customStop!
              if (this.farmer.customStop) {
                this.farmer.edgeFrom = this.farmer.customStop.edgeFrom;
                this.farmer.edgeTo = this.farmer.customStop.edgeTo;
                return;
              }
              this.farmer.moving = false;
              this.farmer.dir = this.farmer.arriveFace || pt.face || "down";
              this.farmer.fastMode = false;

              // If she arrived at a wooden bench or tree base, smoothly sit (sit_1 -> sit_dua -> sit_1)!
              if (pt.bench && BENCH_BY_NODE[nextId]) {
                this.farmer.sitting = true;
                this.farmer.sitBench = BENCH_BY_NODE[nextId];
                this.farmer.sitElapsed = 0;
                this.farmer.dir = this.farmer.sitBench.face || "down";
                this.farmer.idleTimer = 8.0 + Math.random() * 2.5;
              } else {
                this.farmer.sitting = false;
                this.farmer.sitBench = null;
                this.farmer.sitElapsed = 0;
                this.farmer.idleTimer = Math.max(this.farmer.idleTimer || 0, 2.6 + Math.random() * 2.2);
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

            this.farmer.dir = directionFromDelta(vxDist, dy);
            this.farmer.moving = true;
            this.farmer.animTime += dt * (this.farmer.fastMode ? 9.6 : 5.6);
          }
        } else if (this.farmer.customStop) {
          const cs = this.farmer.customStop;
          const dx = cs.nx - this.farmer.nx;
          const dy = cs.ny - this.farmer.ny;
          const vxDist = dx * MAP_ASPECT;
          const dist = Math.hypot(vxDist, dy);
          const pScale = depthScale(this.farmer.ny);
          const speed = 0.085 * (0.76 + pScale * 0.24);
          if (dist <= 0.006) {
            this.farmer.nx = cs.nx;
            this.farmer.ny = cs.ny;
            this.farmer.customStop = null;
            this.farmer.moving = false;
            this.farmer.dir = "down";
            this.farmer.idleTimer = 5.0; // Rests at clicked spot, then returns to auto-walking!
          } else {
            const step = Math.min(dist, speed * dt);
            const ratio = step / dist;
            this.farmer.nx += dx * ratio;
            this.farmer.ny += dy * ratio;
            this.farmer.dir = directionFromDelta(vxDist, dy);
            this.farmer.moving = true;
            this.farmer.animTime += dt * 6.0;
          }
        } else {
          this.farmer.moving = false;
          this.farmer.edgeTo = null;
          if (this.farmer.sitting) {
            this.farmer.sitElapsed += dt;
          }
          this.farmer.idleTimer -= dt;
          if (this.farmer.idleTimer <= 0) {
            const choices = IDLE_DESTS.filter((id) => id !== this.farmer.currentNode);
            const pick = choices[Math.floor(Math.random() * choices.length)] || "plazaS";
            this.farmer.pathQueue = this.planRouteTo(pick);
            this.farmer.customStop = null;
            this.farmer.arriveFace = WAYPOINTS[pick].face || "down";
            this.farmer.fastMode = false;
            this.farmer.idleTimer = 3.0 + Math.random() * 2.5;
          }
        }
      }

      if (this.walkTarget) {
        this.walkTarget.life -= dt * 0.9;
        if (this.walkTarget.life <= 0) this.walkTarget = null;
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

      // Occasional tiny jumping fishes in the ocean, cove, stream & lower pond
      this.fishSpawnTimer -= dt;
      if (this.fishSpawnTimer <= 0 && this.jumpingFishes.length < 2) {
        this.spawnJumpingFish();
        this.fishSpawnTimer = 4.6 + Math.random() * 6.4;
      }
      for (let i = this.jumpingFishes.length - 1; i >= 0; i--) {
        const f = this.jumpingFishes[i];
        f.elapsed += dt;
        if (f.elapsed >= f.duration) {
          // Entry splash ring + micro water droplets when fish dives back in
          this.waterSplashes.push({
            nx: f.endNx,
            ny: f.endNy,
            scale: f.scale,
            life: 1.0,
            kind: "entry"
          });
          this.jumpingFishes.splice(i, 1);
        }
      }
      for (let i = this.waterSplashes.length - 1; i >= 0; i--) {
        const sp = this.waterSplashes[i];
        sp.life -= dt * 1.35;
        if (sp.life <= 0) this.waterSplashes.splice(i, 1);
      }
    }

    spawnJumpingFish() {
      const spot = FISH_SPOTS[Math.floor(Math.random() * FISH_SPOTS.length)];
      if (!spot) return;
      const dir = Math.random() < 0.5 ? 1 : -1;
      const midNx = spot.nxMin + Math.random() * (spot.nxMax - spot.nxMin);
      const midNy = spot.nyMin + Math.random() * (spot.nyMax - spot.nyMin);
      const halfSpan = spot.span * (0.85 + Math.random() * 0.35) * 0.5;
      const startNx = midNx - dir * halfSpan;
      const endNx = midNx + dir * halfSpan;
      const nyTilt = (Math.random() - 0.5) * 0.005;
      const startNy = midNy - nyTilt;
      const endNy = midNy + nyTilt;

      this.jumpingFishes.push({
        startNx,
        startNy,
        endNx,
        endNy,
        dir,
        height: spot.height * (0.9 + Math.random() * 0.25),
        scale: spot.scale,
        color: spot.color,
        fin: spot.fin,
        elapsed: 0,
        duration: 0.78 + Math.random() * 0.24
      });

      this.waterSplashes.push({
        nx: startNx,
        ny: startNy,
        scale: spot.scale * 0.85,
        life: 1.0,
        kind: "exit"
      });
    }

    render() {
      const ctx = this.ctx;
      const theme = this.getSkyTheme();
      const m = this.mapRect;
      const terrainImg =
        global.DhikrAssets.getImage(`terrain_${theme}`) ||
        global.DhikrAssets.getImage("terrain_day") ||
        global.DhikrAssets.getImage("terrainBase");

      const skyPalettes = {
        dawn:      { top: "#4f629c", mid: "#5c70aa", bot: "#687db7", seam: "rgba(104, 125, 183,", sea: "#4d78a6", land1: "#6b8856", land2: "#4d6742" },
        day:       { top: "#2c95f2", mid: "#3da3f8", bot: "#4cb0fd", seam: "rgba(76, 176, 253,",  sea: "#2d9ad1", land1: "#95bd55", land2: "#6f9740" },
        afternoon: { top: "#3f8fd9", mid: "#4f9ce1", bot: "#5da8e9", seam: "rgba(93, 168, 233,",  sea: "#2e96cb", land1: "#9fbf4c", land2: "#79983a" },
        sunset:    { top: "#533b72", mid: "#674982", bot: "#7a5791", seam: "rgba(122, 87, 145,",  sea: "#676c82", land1: "#968c48", land2: "#6f6937" },
        night:     { top: "#091024", mid: "#0c152b", bot: "#0f1932", seam: "rgba(15, 25, 50,",    sea: "#2a4768", land1: "#455e57", land2: "#314641" }
      };
      const pal = skyPalettes[theme] || skyPalettes.day;

      // Keep html/body background & browser theme-color synced to the active sky so iOS/Android status bars & overscroll blend seamlessly
      if (this._lastSkyChrome !== pal.top) {
        this._lastSkyChrome = pal.top;
        document.documentElement.style.backgroundColor = pal.top;
        document.body.style.backgroundColor = pal.top;
        const metaTheme = document.getElementById("meta-theme-color");
        if (metaTheme) metaTheme.setAttribute("content", pal.top);
      }

      ctx.save();
      ctx.scale(this.dpr, this.dpr);

      // 1. Seamless atmospheric backdrop matched to the active Time-of-Day scene!
      if (m.y > 0) {
        const skyExt = ctx.createLinearGradient(0, 0, 0, m.y + 34);
        skyExt.addColorStop(0, pal.top);
        skyExt.addColorStop(0.65, pal.mid);
        skyExt.addColorStop(1, pal.bot);
        ctx.fillStyle = skyExt;
        ctx.fillRect(0, 0, this.width, m.y + 34);
      }
      if (this.width > m.w + 2) {
        const bgGrad = ctx.createLinearGradient(0, 0, 0, this.height);
        bgGrad.addColorStop(0, pal.top);
        bgGrad.addColorStop(0.25, pal.sea);
        bgGrad.addColorStop(0.32, pal.land1);
        bgGrad.addColorStop(1, pal.land2);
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

      // 2. Time-of-Day Coastal Garden Estate Terrain Base
      if (terrainImg) {
        ctx.imageSmoothingEnabled = true;
        ctx.drawImage(terrainImg, m.x, m.y, m.w, m.h);

        // Soft feathered sky bridge on lean phones so the top edge melts into the extended sky
        if (m.y > 2) {
          const seamG = ctx.createLinearGradient(0, m.y - 6, 0, m.y + 30);
          seamG.addColorStop(0, `${pal.seam} 0.96)`);
          seamG.addColorStop(0.55, `${pal.seam} 0.45)`);
          seamG.addColorStop(1, `${pal.seam} 0)`);
          ctx.fillStyle = seamG;
          ctx.fillRect(m.x, m.y - 6, m.w, 36);
        }
      }

      // 2.4 Celestial Sun / Crescent Moon (responsive to visible sky height across desktop & tall phones!)
      this.drawCelestialBody(ctx, m, theme);

      // 2.5 Slowly Drifting Storybook Clouds across the upper coastal sky!
      this.drawDriftingClouds(ctx, m, theme);

      // 2.6 Celestial Qibla Compass Emblem floating serenely in the open sky (tap to open Live Compass!)
      const qiblaHit = this.drawSkyQibla(ctx, m, theme);

      // 3. Silky Smooth Flowing Water (coastal bay, surf waves, cliff waterfall, creeks, pond & jumping fishes!)
      this.drawAnimatedWater(ctx, m, theme);

      // 3.5 Gentle Coastal-Breeze Sway for the other painted trees & cypresses around the estate!
      if (terrainImg) {
        this.drawSwayingMapTrees(ctx, m, terrainImg);
      }

      // 4. Register clickable landmark zones (matched to new placement.svg + Sky Qibla emblem!)
      this.zones = [
        { id: "farmhouse", x: m.x + m.w * 0.01, y: m.y + m.h * 0.03, w: m.w * 0.36, h: m.h * 0.19 }, // Coastal Mosque -> Salah Times
        { id: "about",     x: m.x + m.w * 0.70, y: m.y + m.h * 0.30, w: m.w * 0.25, h: m.h * 0.13 }, // Cozy Cottage -> About
        { id: "quran",     x: m.x + m.w * 0.67, y: m.y + m.h * 0.62, w: m.w * 0.30, h: m.h * 0.21 }, // Marble Pavilion -> Quran
        { id: "field",     x: m.x + m.w * 0.01, y: m.y + m.h * 0.54, w: m.w * 0.31, h: m.h * 0.16 }  // Jasmine Pergola -> Plant Dhikr
      ];
      if (qiblaHit) this.zones.push(qiblaHit);

      // 5. Footstep dust puffs, sparkles & click-to-walk target ring on the stone paths (underneath sprites!)
      if (this.walkTarget) {
        const tx = m.x + this.walkTarget.nx * m.w;
        const ty = m.y + this.walkTarget.ny * m.h;
        const lp = 1 - this.walkTarget.life;
        ctx.save();
        ctx.strokeStyle = `rgba(255, 236, 148, ${(this.walkTarget.life * 0.9).toFixed(2)})`;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.ellipse(tx, ty, 6 + lp * 14, 2.5 + lp * 6, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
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
          this.drawSceneObject(ctx, m, entry.obj, theme);
        } else {
          this.drawFarmer(ctx, m, theme);
        }
      }

      // 7. Fantasy Parchment Scroll Ribbons:
      // - Compact dainty ribbons centered cleanly on each building (never blocking walkways or top HUD!)
      // - On Mobile/Touch: automatically show Salah Times, Plant Dhikr & Quran (+ About when tapped!)
      // - On Desktop: smoothly unfurl on hover/click!
      const isMobile =
        window.innerWidth <= 768 ||
        (window.matchMedia && window.matchMedia("(hover: none), (pointer: coarse)").matches);

      const scrollConfigs = {
        farmhouse: { nx: 0.192, ny: 0.145, label: "Salah Times" },
        about:     { nx: 0.822, ny: 0.368, label: "About" },
        quran:     { nx: 0.822, ny: 0.742, label: "Quran" },
        field:     { nx: 0.163, ny: 0.630, label: "Plant Dhikr" }
      };
      const baseScale = Math.max(0.66, Math.min(0.86, m.w / 540));

      if (isMobile) {
        const autoIds = ["farmhouse", "field", "quran"];
        for (const id of autoIds) {
          const sc = scrollConfigs[id];
          const isActive = this.scrollFade.id === id;
          this.drawParchmentScrollBanner(ctx, {
            x: m.x + m.w * sc.nx,
            y: m.y + m.h * sc.ny,
            label: sc.label,
            scale: baseScale * (isActive ? 0.96 : 0.88),
            alpha: 1
          });
        }
        if (this.scrollFade.id === "about" && this.scrollFade.alpha > 0.01) {
          const sc = scrollConfigs.about;
          this.drawParchmentScrollBanner(ctx, {
            x: m.x + m.w * sc.nx,
            y: m.y + m.h * sc.ny,
            label: sc.label,
            scale: baseScale * 0.92,
            alpha: this.scrollFade.alpha
          });
        }
      } else if (this.scrollFade.id && this.scrollFade.alpha > 0.01) {
        const sc = scrollConfigs[this.scrollFade.id];
        if (sc) {
          this.drawParchmentScrollBanner(ctx, {
            x: m.x + m.w * sc.nx,
            y: m.y + m.h * sc.ny,
            label: sc.label,
            scale: baseScale,
            alpha: this.scrollFade.alpha
          });
        }
      }

      // 8. Drifting breeze petals, leaves & sunlit butterflies
      this.drawAmbientBreeze(ctx, m, theme);

      // 9. Warm lantern & ambient glow matched to each painted Time-of-Day scene
      if (theme === "dawn") {
        for (const obj of SCENE_OBJECTS) {
          if (obj.glow) {
            this.drawWarmGlow(ctx, m.x + obj.nx * m.w, m.y + (obj.ny - obj.hFrac * 0.80) * m.h, m.w * 0.075);
          }
        }
      } else if (theme === "sunset") {
        for (const obj of SCENE_OBJECTS) {
          if (obj.glow) {
            this.drawWarmGlow(ctx, m.x + obj.nx * m.w, m.y + (obj.ny - obj.hFrac * 0.80) * m.h, m.w * 0.095);
          }
        }
      } else if (theme === "night") {
        this.drawWarmGlow(ctx, m.x + m.w * 0.192, m.y + m.h * 0.16, m.w * 0.19);
        this.drawWarmGlow(ctx, m.x + m.w * 0.822, m.y + m.h * 0.74, m.w * 0.19);
        this.drawWarmGlow(ctx, m.x + m.w * 0.822, m.y + m.h * 0.37, m.w * 0.15);
        for (const obj of SCENE_OBJECTS) {
          if (obj.glow) {
            this.drawWarmGlow(ctx, m.x + obj.nx * m.w, m.y + (obj.ny - obj.hFrac * 0.80) * m.h, m.w * 0.13);
          }
        }
      }

      ctx.restore();
    }

    drawSceneObject(ctx, m, obj, theme = "day") {
      const img = global.DhikrAssets.getImage(obj.key);
      if (!img) return;

      const dh = m.h * obj.hFrac;
      const dw = dh * (img.width / img.height);
      const cx = m.x + obj.nx * m.w;
      const cy = m.y + obj.ny * m.h;

      const spriteFilter =
        theme === "night"
          ? "brightness(0.74) saturate(0.86) hue-rotate(-10deg)"
          : theme === "dawn"
            ? "brightness(0.92) saturate(1.02) sepia(0.10)"
            : theme === "afternoon"
              ? "brightness(0.98) saturate(1.06) sepia(0.10)"
              : theme === "sunset"
                ? "brightness(0.94) saturate(1.16) sepia(0.24)"
                : "none";

      if (!obj.noShadow && obj.shadowRx && obj.shadowRy) {
        ctx.save();
        const shGrad = ctx.createRadialGradient(cx, cy - 2, 2, cx, cy - 2, m.w * obj.shadowRx);
        shGrad.addColorStop(0, theme === "night" ? "rgba(8, 16, 36, 0.36)" : "rgba(42, 54, 24, 0.26)");
        shGrad.addColorStop(0.65, theme === "night" ? "rgba(8, 16, 36, 0.14)" : "rgba(42, 54, 24, 0.10)");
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
        if (spriteFilter !== "none") ctx.filter = spriteFilter;
        const soilG = ctx.createRadialGradient(cx, cy - dh * 0.48, 2, cx, cy - dh * 0.48, dw * 0.46);
        soilG.addColorStop(0, "rgba(74, 114, 46, 0.62)");
        soilG.addColorStop(0.7, "rgba(104, 146, 62, 0.42)");
        soilG.addColorStop(1, "rgba(104, 146, 62, 0)");
        ctx.fillStyle = soilG;
        ctx.beginPath();
        ctx.ellipse(cx, cy - dh * 0.48, dw * 0.45, dh * 0.34, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.beginPath();
        ctx.rect(cx - dw * 0.6, cy - dh - 4, dw * 1.2, dh * 0.54 + 4);
        ctx.clip();
        ctx.drawImage(img, cx - dw / 2, cy - dh, dw, dh);
        ctx.restore();
        return;
      }

      if (obj.clipHalf === "front") {
        ctx.save();
        if (spriteFilter !== "none") ctx.filter = spriteFilter;
        ctx.beginPath();
        ctx.rect(cx - dw * 0.6, cy - dh * 0.46, dw * 1.2, dh * 0.50);
        ctx.clip();
        ctx.drawImage(img, cx - dw / 2, cy - dh, dw, dh);
        ctx.restore();
        return;
      }

      ctx.save();
      if (spriteFilter !== "none") ctx.filter = spriteFilter;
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

      const isHoveredBuilding =
        (obj.id === "mosque" && (this.hoveredZone?.id === "farmhouse" || this.activeScrollZone === "farmhouse")) ||
        (obj.id === "pavilion" && (this.hoveredZone?.id === "quran" || this.activeScrollZone === "quran")) ||
        (obj.id === "pergola" && (this.hoveredZone?.id === "field" || this.activeScrollZone === "field")) ||
        (obj.id === "cottage" && (this.hoveredZone?.id === "about" || this.activeScrollZone === "about"));

      if (isHoveredBuilding) {
        ctx.filter =
          spriteFilter !== "none"
            ? `${spriteFilter} brightness(1.08) drop-shadow(0 0 6px rgba(255, 232, 146, 0.55))`
            : "brightness(1.07) drop-shadow(0 0 6px rgba(255, 232, 146, 0.55))";
      }

      ctx.drawImage(img, -dw / 2, -dh, dw, dh);
      ctx.restore();
    }

    drawFarmer(ctx, m, theme = "day") {
      const gender = this.state?.character?.gender === "male" ? "male" : "female";
      const isSitting = this.farmer.sitting && this.farmer.sitBench;
      const drawNx = isSitting ? this.farmer.sitBench.nx : this.farmer.nx;
      const drawNy = isSitting ? this.farmer.sitBench.ny : this.farmer.ny;

      // Clean 4-direction x 4-frame walk cycle (contact_a -> passing_a -> contact_b -> passing_b) + sit_1 / sit_dua!
      let fImg = null;
      let flipSpriteX = false;
      let isMakingDua = false;
      if (isSitting) {
        const sitT = this.farmer.sitElapsed || 0;
        const isTreeSpot = this.farmer.sitBench.id === "grandOak";
        // Sit peacefully in sit_1, gently raise hands in sit_dua, then lower back to sit_1
        isMakingDua = isTreeSpot
          ? sitT >= 1.5 && sitT < 6.0
          : sitT >= 2.2 && sitT < 6.0;
        fImg = isMakingDua
          ? global.DhikrAssets.getImage(`farmer_${gender}_sit_dua`) ||
            global.DhikrAssets.getImage(`farmer_${gender}_sit_1`)
          : global.DhikrAssets.getImage(`farmer_${gender}_sit_1`) ||
            global.DhikrAssets.getImage(`farmer_${gender}_down_0`);
        flipSpriteX = !!this.farmer.sitBench.flipX;
      } else if (this.farmer.paused) {
        fImg = global.DhikrAssets.getImage(`farmer_${gender}_down_0`);
      } else if (this.farmer.moving) {
        const rawDir = this.farmer.dir || "down";
        const dir = rawDir === "upLeft" ? "left" : rawDir === "upRight" ? "right" : rawDir;
        const frameIdx = Math.floor(this.farmer.animTime) % 4;
        fImg =
          global.DhikrAssets.getImage(`farmer_${gender}_${dir}_${frameIdx}`) ||
          global.DhikrAssets.getImage(`farmer_${gender}_down_0`);
      } else {
        const rawDir = this.farmer.dir || "down";
        const dir = rawDir === "upLeft" ? "left" : rawDir === "upRight" ? "right" : rawDir;
        fImg =
          global.DhikrAssets.getImage(`farmer_${gender}_${dir}_0`) ||
          global.DhikrAssets.getImage(`farmer_${gender}_down_0`);
      }
      if (!fImg) return;

      const pScale = depthScale(drawNy);
      const baseH = m.h * 0.049 * pScale;
      const sitBaseH = this.farmer.sitBench?.hFrac ? m.h * this.farmer.sitBench.hFrac : baseH * 0.94;
      const dh = isSitting ? (isMakingDua ? sitBaseH * 0.965 : sitBaseH) : baseH;
      const dw = dh * (fImg.width / fImg.height);
      const cx = m.x + drawNx * m.w;
      const cy = m.y + drawNy * m.h + (isSitting ? 0 : dh * 0.06);
      const bob = isSitting
        ? 0
        : this.farmer.moving
          ? Math.abs(Math.sin(this.farmer.animTime * Math.PI * 0.5)) * (1.0 * pScale)
          : 0;

      // Soft seated shadow on the wooden bench planks or tree roots beneath seated hips & shoes
      if (isSitting) {
        ctx.save();
        ctx.fillStyle = "rgba(48, 24, 10, 0.28)";
        ctx.beginPath();
        ctx.ellipse(cx, cy - dh * 0.08, dw * 0.44, dw * 0.14, 0, 0, Math.PI * 2);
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

      ctx.save();
      if (theme === "night") {
        ctx.filter = "brightness(0.84) saturate(0.92)";
      } else if (theme === "dawn") {
        ctx.filter = "brightness(0.95) sepia(0.08)";
      } else if (theme === "afternoon") {
        ctx.filter = "brightness(0.99) sepia(0.06)";
      } else if (theme === "sunset") {
        ctx.filter = "brightness(0.96) sepia(0.16)";
      }
      if (flipSpriteX) {
        ctx.translate(cx, cy - dh - bob);
        ctx.scale(-1, 1);
        ctx.drawImage(fImg, -dw / 2, 0, dw, dh);
      } else {
        ctx.drawImage(fImg, cx - dw / 2, cy - dh - bob, dw, dh);
      }
      ctx.restore();

      // Gentle peaceful sparkle drifting above while sitting (extra warm du'a shimmer when making du'a)
      if (isSitting && !this.farmer.paused) {
        const sp = (this.time * 0.65) % 1;
        const sa = Math.sin(sp * Math.PI) * (isMakingDua ? 0.95 : 0.78);
        ctx.save();
        ctx.fillStyle = `rgba(255, 244, 172, ${sa.toFixed(2)})`;
        const sx = cx + Math.sin(this.time * 2.2) * 5;
        const sy = cy - dh - 5 - sp * 12;
        ctx.fillRect(sx - 3, sy - 0.8, 6, 1.6);
        ctx.fillRect(sx - 0.8, sy - 3, 1.6, 6);
        if (isMakingDua) {
          const sp2 = (this.time * 0.65 + 0.5) % 1;
          const sa2 = Math.sin(sp2 * Math.PI) * 0.82;
          ctx.fillStyle = `rgba(255, 232, 150, ${sa2.toFixed(2)})`;
          const sx2 = cx - Math.sin(this.time * 1.9 + 1.1) * 7;
          const sy2 = cy - dh - 3 - sp2 * 14;
          ctx.fillRect(sx2 - 2.2, sy2 - 0.7, 4.4, 1.4);
          ctx.fillRect(sx2 - 0.7, sy2 - 2.2, 1.4, 4.4);
        }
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

    /* ============ RESPONSIVE CELESTIAL SUN & CRESCENT MOON (ADAPTS TO SKY HEIGHT!) ============ */
    drawCelestialBody(ctx, m, theme) {
      const horizonY = m.y + m.h * 0.080;
      const skyH = Math.max(28, horizonY);
      const t = this.time;

      ctx.save();
      // Clip celestial body strictly to the visible sky above the ocean horizon (allows sunrise/sunset to kiss the sea!)
      ctx.beginPath();
      ctx.rect(0, 0, this.width, horizonY);
      ctx.clip();

      if (theme === "night") {
        // Helper to paint crisp, illustrated 4-point storybook stars with a soft luminous core
        const drawStarShape = (sx, sy, outerR, alpha, warm = false) => {
          const innerR = outerR * 0.20;
          const glowR = outerR * 2.0;
          const glow = ctx.createRadialGradient(sx, sy, 0, sx, sy, glowR);
          glow.addColorStop(0, warm ? `rgba(255, 245, 210, ${(alpha * 0.48).toFixed(3)})` : `rgba(220, 238, 255, ${(alpha * 0.48).toFixed(3)})`);
          glow.addColorStop(1, "rgba(180, 215, 255, 0)");
          ctx.fillStyle = glow;
          ctx.beginPath();
          ctx.arc(sx, sy, glowR, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = warm
            ? `rgba(255, 249, 226, ${alpha.toFixed(3)})`
            : `rgba(242, 248, 255, ${alpha.toFixed(3)})`;
          ctx.beginPath();
          for (let k = 0; k < 8; k++) {
            const ang = (k * Math.PI) / 4;
            const r = k % 2 === 0 ? outerR : innerR;
            const px = sx + Math.cos(ang) * r;
            const py = sy + Math.sin(ang) * r;
            if (k === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
          ctx.fill();
        };

        // Usable sky band (clears iPhone Dynamic Island / top HUD pills on tall phones and stays well above sea horizon)
        const starTop = skyH > 120 ? Math.max(66, skyH * 0.30) : skyH > 95 ? Math.max(46, skyH * 0.24) : 6;
        const starSpan = Math.max(16, horizonY - 18 - starTop);

        // Delicate 5-star Cassiopeia constellation on the left night sky (frames the left cleanly, never hidden by centered Qibla!)
        const constellationPts = [
          { fx: 0.08, fy: 0.28, r: 4.0, warm: false },
          { fx: 0.14, fy: 0.62, r: 4.8, warm: true },
          { fx: 0.20, fy: 0.36, r: 3.6, warm: false },
          { fx: 0.26, fy: 0.64, r: 4.4, warm: false },
          { fx: 0.32, fy: 0.26, r: 3.8, warm: true }
        ].map((p) => ({
          x: m.x + p.fx * m.w,
          y: starTop + p.fy * starSpan,
          r: p.r * (skyH > 95 ? 1.0 : 0.78),
          warm: p.warm
        }));

        // Whisper-thin celestial lines connecting the constellation
        ctx.save();
        const lineAlpha = 0.17 + 0.05 * Math.sin(t * 0.8);
        ctx.strokeStyle = `rgba(204, 228, 255, ${lineAlpha.toFixed(3)})`;
        ctx.lineWidth = 0.85;
        ctx.setLineDash([3, 3]);
        ctx.beginPath();
        constellationPts.forEach((p, idx) => {
          if (idx === 0) ctx.moveTo(p.x, p.y);
          else ctx.lineTo(p.x, p.y);
        });
        ctx.stroke();
        ctx.restore();

        // Draw the 5 constellation stars with calm independent twinkle
        constellationPts.forEach((p, i) => {
          const tw = 0.58 + 0.42 * Math.pow(Math.sin(t * (0.95 + i * 0.17) + i * 1.4), 2);
          drawStarShape(p.x, p.y, p.r * (0.92 + tw * 0.16), tw * 0.94, p.warm);
        });

        // A few sparse companion storybook stars (framed around the centered Qibla — never cluttered!)
        const accentStars = [
          { fx: 0.69, fy: 0.22, r: 3.6, warm: false },
          { fx: 0.75, fy: 0.56, r: 4.2, warm: true },
          { fx: 0.91, fy: 0.46, r: 3.3, warm: false },
          { fx: 0.94, fy: 0.20, r: 2.8, warm: false },
          { fx: 0.04, fy: 0.54, r: 3.0, warm: false }
        ];
        accentStars.forEach((s, i) => {
          const sx = m.x + s.fx * m.w;
          const sy = starTop + s.fy * starSpan;
          const scale = skyH > 95 ? 1.0 : 0.78;
          const tw = 0.42 + 0.58 * Math.pow(Math.sin(t * (1.1 + i * 0.21) + i * 2.3 + 0.8), 2);
          drawStarShape(sx, sy, s.r * scale * (0.9 + tw * 0.18), tw * 0.86, s.warm);
        });

        const moonImg = global.DhikrAssets.getImage("crescent_moon");
        const moonSize = Math.max(26, Math.min(58, Math.min(skyH * 0.58, m.w * 0.13)));
        // Placed cleanly on the right night sky so the centered Qibla emblem NEVER covers the crescent moon!
        const mx = m.x + m.w * 0.82;
        const topbarEl = document.querySelector(".sv-topbar");
        const hudClearY = this.width <= m.w + 200 && topbarEl ? topbarEl.getBoundingClientRect().bottom + 6 : 8;
        const minMoonY = Math.min(horizonY - moonSize * 0.45, Math.max(moonSize * 0.54 + 4, hudClearY + moonSize * 0.42));
        const my = Math.max(minMoonY, horizonY - skyH * 0.44);

        // Soft luminous silver-blue lunar halo
        const pulse = 1 + Math.sin(t * 0.9) * 0.05;
        const halo = ctx.createRadialGradient(mx, my, moonSize * 0.12, mx, my, moonSize * 1.15 * pulse);
        halo.addColorStop(0, "rgba(225, 240, 255, 0.30)");
        halo.addColorStop(0.5, "rgba(148, 192, 248, 0.12)");
        halo.addColorStop(1, "rgba(120, 170, 240, 0)");
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(mx, my, moonSize * 1.15 * pulse, 0, Math.PI * 2);
        ctx.fill();

        if (moonImg) {
          const mw = moonSize * (moonImg.width / Math.max(1, moonImg.height));
          ctx.drawImage(moonImg, mx - mw / 2, my - moonSize / 2, mw, moonSize);
        }
        ctx.restore();

        // Subtle silver moonlight shimmer on the dark bay water right beneath the crescent moon
        this.drawCelestialWaterGlow(ctx, mx, horizonY, m.h * 0.055, "rgba(206, 228, 255,", 0.26);
        return;
      }

      // Sun styles tuned to the exact vibe & arc of each time of day — framed right-of-center so centered Qibla NEVER covers the sun!
      const topbarEl = document.querySelector(".sv-topbar");
      const hudClearY = this.width <= m.w + 200 && topbarEl ? topbarEl.getBoundingClientRect().bottom + 6 : 8;
      const sunConfigs = {
        dawn: {
          nx: 0.81,
          r: Math.max(11, Math.min(25, Math.min(skyH * 0.25, m.w * 0.055))),
          yFn: (r) => horizonY - Math.min(skyH * 0.20, r * 0.42), // Soft sunrise kissing the right ocean horizon
          core0: "#fffdf0", core1: "#ffd7a8",
          glow0: "rgba(255, 212, 168, 0.56)", glow1: "rgba(242, 152, 148, 0.22)", glow2: "rgba(235, 140, 150, 0)",
          refl: "rgba(255, 214, 172,", reflA: 0.36
        },
        day: {
          nx: 0.80,
          r: Math.max(10, Math.min(22, Math.min(skyH * 0.22, m.w * 0.048))),
          yFn: (r) => Math.min(horizonY - r - 6, Math.max(hudClearY + r + 4, horizonY - skyH * 0.48)), // Radiant noon sun clear of topbar & Qibla
          core0: "#ffffff", core1: "#fff6cc",
          glow0: "rgba(255, 252, 220, 0.58)", glow1: "rgba(255, 238, 175, 0.18)", glow2: "rgba(255, 238, 175, 0)",
          refl: "rgba(255, 252, 225,", reflA: 0.26
        },
        afternoon: {
          nx: 0.82,
          r: Math.max(11, Math.min(25, Math.min(skyH * 0.24, m.w * 0.054))),
          yFn: (r) => Math.min(horizonY - r - 4, Math.max(hudClearY + r + 4, horizonY - skyH * 0.36)), // Mellow golden afternoon sun descending right
          core0: "#fffbe2", core1: "#ffe08a",
          glow0: "rgba(255, 228, 146, 0.56)", glow1: "rgba(248, 186, 94, 0.22)", glow2: "rgba(248, 186, 94, 0)",
          refl: "rgba(255, 230, 148,", reflA: 0.32
        },
        sunset: {
          nx: 0.80,
          r: Math.max(13, Math.min(29, Math.min(skyH * 0.28, m.w * 0.064))),
          yFn: (r) => horizonY - Math.min(skyH * 0.14, r * 0.24), // Rich glowing sun setting into the right sea horizon
          core0: "#fff2c2", core1: "#ff9a52",
          glow0: "rgba(255, 168, 96, 0.62)", glow1: "rgba(232, 102, 112, 0.26)", glow2: "rgba(190, 80, 120, 0)",
          refl: "rgba(255, 172, 102,", reflA: 0.44
        }
      };

      const cfg = sunConfigs[theme] || sunConfigs.day;
      const sx = m.x + m.w * cfg.nx;
      const sy = cfg.yFn(cfg.r);
      const pulse = 1 + Math.sin(t * 1.1) * 0.04;

      // Outer atmospheric sun bloom
      const haloR = cfg.r * 3.8 * pulse;
      const halo = ctx.createRadialGradient(sx, sy, cfg.r * 0.35, sx, sy, haloR);
      halo.addColorStop(0, cfg.glow0);
      halo.addColorStop(0.45, cfg.glow1);
      halo.addColorStop(1, cfg.glow2);
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(sx, sy, haloR, 0, Math.PI * 2);
      ctx.fill();

      // Sun disc with warm luminous gradient
      const disc = ctx.createRadialGradient(sx, sy - cfg.r * 0.15, cfg.r * 0.1, sx, sy, cfg.r);
      disc.addColorStop(0, cfg.core0);
      disc.addColorStop(1, cfg.core1);
      ctx.fillStyle = disc;
      ctx.beginPath();
      ctx.arc(sx, sy, cfg.r, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();

      // Shimmering vertical water reflection right below the horizon line!
      this.drawCelestialWaterGlow(ctx, sx, horizonY, m.h * 0.062, cfg.refl, cfg.reflA);
    }

    drawCelestialWaterGlow(ctx, cx, horizonY, spanY, rgbaPrefix, maxAlpha) {
      ctx.save();
      const t = this.time;
      for (let i = 0; i < 6; i++) {
        const frac = (i + 0.5) / 6;
        const ry = horizonY + 3 + frac * spanY;
        const rw = (28 - frac * 16) * (0.85 + 0.15 * Math.sin(t * 1.8 + i * 1.3));
        const rx = cx + Math.sin(t * 1.4 + i * 1.7) * 3.5;
        const a = maxAlpha * (1 - frac * 0.72);
        const grad = ctx.createLinearGradient(rx - rw, ry, rx + rw, ry);
        grad.addColorStop(0, `${rgbaPrefix} 0)`);
        grad.addColorStop(0.5, `${rgbaPrefix} ${a.toFixed(3)})`);
        grad.addColorStop(1, `${rgbaPrefix} 0)`);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.ellipse(rx, ry, rw, 1.8 + frac * 0.8, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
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
        ? "rgba(255, 206, 168,"
        : theme === "afternoon"
          ? "rgba(255, 238, 214,"
          : theme === "dawn"
            ? "rgba(255, 222, 206,"
            : theme === "night"
              ? "rgba(136, 166, 214,"
              : "rgba(255, 254, 249,";
      const tintBot = theme === "sunset"
        ? "rgba(206, 128, 118,"
        : theme === "afternoon"
          ? "rgba(222, 196, 178,"
          : theme === "dawn"
            ? "rgba(202, 146, 164,"
            : theme === "night"
              ? "rgba(74, 102, 154,"
              : "rgba(206, 232, 250,";
      const cloudAlphaMult = theme === "night" ? 0.45 : theme === "dawn" ? 0.72 : theme === "afternoon" ? 0.86 : 1;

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
        const ca = cl.alpha * cloudAlphaMult;
        grad.addColorStop(0, `${tintTop} ${ca.toFixed(2)})`);
        grad.addColorStop(0.68, `${tintTop} ${(ca * 0.82).toFixed(2)})`);
        grad.addColorStop(1, `${tintBot} ${(ca * 0.45).toFixed(2)})`);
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

    /* ============ CELESTIAL SKY QIBLA COMPASS EMBLEM (CENTERED IN SKY/SEA + LIVE ACCURATE!) ============ */
    drawSkyQibla(ctx, m, theme) {
      const info = global.DhikrFarmSalah?.getQiblaInfo?.() || {
        bearing: 289,
        rounded: 289,
        cardinal: "WNW",
        liveHeading: null,
        hasLiveCompass: false,
        isAligned: false
      };
      const topbarEl = document.querySelector(".sv-topbar");
      const topbarBottom = topbarEl ? topbarEl.getBoundingClientRect().bottom : 52;
      const horizonY = m.y + m.h * 0.080;
      const seaBandBottom = m.y + m.h * 0.132;
      const skyH = Math.max(32, horizonY);
      const isHovered = this.hoveredZone?.id === "qibla";
      const isAligned = Boolean(info.isAligned);
      const t = this.time;

      // Center horizontally across the sky/sea and center vertically inside the open sky-to-sea band!
      const isWideDesktop = this.width > m.w + 220;
      const isTallSky = m.y > 46;
      const qx = m.x + m.w * 0.50;
      const bandTop = isWideDesktop ? 10 : topbarBottom + 8;
      const bandBot = Math.max(horizonY + 12, seaBandBottom);
      const qy = Math.max(bandTop + 16, (bandTop + bandBot) * 0.5);

      const floatY = Math.sin(t * 1.4) * 1.4;
      const cy = qy + floatY;
      const r = isTallSky || skyH > 95 ? 14.5 : 13;
      const label = `Qibla ${info.rounded}° ${info.cardinal}`;

      ctx.save();
      ctx.font = `700 ${isTallSky ? 11.2 : 10.5}px "Trebuchet MS", "Segoe UI", -apple-system, sans-serif`;
      const tw = ctx.measureText(label).width;
      const pillW = r * 2 + tw + 18;
      const pillH = Math.max(31, r * 2 + 6);
      const leftX = Math.max(10, Math.min(this.width - pillW - 10, qx - pillW / 2));
      const cx = leftX + r + 5;

      // Soft celestial backdrop pill (glows softly emerald when live compass faces Qibla!)
      const isDarkSky = theme === "night" || theme === "sunset" || theme === "dawn";
      ctx.fillStyle = isAligned
        ? (isDarkSky ? "rgba(24, 66, 36, 0.84)" : "rgba(225, 246, 200, 0.92)")
        : isDarkSky
          ? (isHovered ? "rgba(18, 30, 58, 0.74)" : "rgba(14, 24, 48, 0.58)")
          : (isHovered ? "rgba(255, 250, 234, 0.92)" : "rgba(255, 248, 228, 0.80)");
      ctx.strokeStyle = isAligned
        ? (isDarkSky ? "rgba(140, 238, 128, 0.95)" : "#2c681c")
        : isDarkSky
          ? (isHovered ? "rgba(255, 228, 138, 0.92)" : "rgba(232, 206, 138, 0.68)")
          : (isHovered ? "rgba(92, 52, 18, 0.85)" : "rgba(126, 74, 30, 0.58)");
      ctx.lineWidth = isAligned || isHovered ? 1.8 : 1.3;
      ctx.beginPath();
      if (typeof ctx.roundRect === "function") {
        ctx.roundRect(leftX, cy - pillH / 2, pillW, pillH, pillH / 2);
      } else {
        const rr = pillH / 2;
        const x0 = leftX, y0 = cy - rr, x1 = leftX + pillW, y1 = cy + rr;
        ctx.moveTo(x0 + rr, y0);
        ctx.lineTo(x1 - rr, y0);
        ctx.arcTo(x1, y0, x1, y1, rr);
        ctx.lineTo(x0 + rr, y1);
        ctx.arcTo(x0, y1, x0, y0, rr);
        ctx.closePath();
      }
      ctx.fill();
      ctx.stroke();

      // Luminous golden / emerald glow behind compass ring
      const halo = ctx.createRadialGradient(cx, cy, 1, cx, cy, r * 1.4);
      halo.addColorStop(
        0,
        isAligned
          ? "rgba(126, 232, 114, 0.45)"
          : isDarkSky
            ? "rgba(255, 224, 128, 0.34)"
            : "rgba(240, 190, 72, 0.28)"
      );
      halo.addColorStop(1, "rgba(255, 224, 128, 0)");
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(cx, cy, r * 1.4, 0, Math.PI * 2);
      ctx.fill();

      // Mini compass ring
      ctx.fillStyle = isDarkSky ? "rgba(25, 38, 70, 0.88)" : "#fff7e2";
      ctx.strokeStyle = isAligned ? (isDarkSky ? "#98f08c" : "#2c681c") : (isDarkSky ? "#f5d47a" : "#7c491d");
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(cx, cy, r - 1.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Rotate compass rose by -liveHeading when live compass is active (else North-up = 0°)
      const northOffsetDeg = info.hasLiveCompass && info.liveHeading !== null ? -info.liveHeading : 0;

      // Tiny North dot (rotates to true North when live compass is active!)
      const northRad = ((northOffsetDeg - 90) * Math.PI) / 180;
      ctx.fillStyle = isDarkSky ? "#ff9f92" : "#b02a20";
      ctx.beginPath();
      ctx.arc(cx + Math.cos(northRad) * (r - 4.2), cy + Math.sin(northRad) * (r - 4.2), 1.45, 0, Math.PI * 2);
      ctx.fill();

      // Exact Qibla bearing needle (rotates LIVE toward Makkah when live compass is active!)
      const needleDeg = info.bearing + northOffsetDeg;
      const rad = ((needleDeg - 90) * Math.PI) / 180;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(rad);
      ctx.fillStyle = isAligned ? (isDarkSky ? "#98f08c" : "#1f5a12") : (isDarkSky ? "#ffe07d" : "#2c681c");
      ctx.beginPath();
      ctx.moveTo(r - 4.0, 0);
      ctx.lineTo(-2.5, -3.3);
      ctx.lineTo(-1.0, 0);
      ctx.lineTo(-2.5, 3.3);
      ctx.closePath();
      ctx.fill();
      // Tail
      ctx.fillStyle = isDarkSky ? "rgba(220, 232, 255, 0.55)" : "rgba(124, 73, 29, 0.45)";
      ctx.beginPath();
      ctx.moveTo(-(r - 5.2), 0);
      ctx.lineTo(-1.5, -1.9);
      ctx.lineTo(-1.5, 1.9);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // Crisp Qibla degree text
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillStyle = isAligned
        ? (isDarkSky ? "#e8ffe2" : "#16330c")
        : isDarkSky
          ? "#fff5d6"
          : "#3a1e0a";
      ctx.fillText(label, cx + r + 4, cy + 0.5);
      ctx.restore();

      // Generous WCAG >= 44px touch target around the Sky Qibla badge
      const hitH = Math.max(44, pillH + 10);
      const hitW = Math.max(48, pillW + 8);
      return {
        id: "qibla",
        x: leftX - 4,
        y: cy - hitH / 2,
        w: hitW,
        h: hitH
      };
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

    /* ============ SILKY SMOOTH FLOWING WATER, BEACH WAVES & JUMPING FISHES ============ */
    drawAnimatedWater(ctx, m, theme = "day") {
      ctx.save();
      const t = this.time;
      const foamRGB = theme === "night"
        ? "186, 218, 250"
        : theme === "sunset"
          ? "255, 224, 198"
          : theme === "dawn"
            ? "248, 232, 238"
            : "248, 254, 255";
      const washRGB = theme === "night"
        ? "96, 152, 208"
        : theme === "sunset"
          ? "218, 172, 154"
          : "120, 228, 232";

      // A. Upper Open Ocean — gentle rolling swells & sunlit sparkles
      for (let i = 0; i < 14; i++) {
        const phase = t * (0.45 + (i % 3) * 0.14) + i * 0.83;
        const drift = (t * (0.012 + (i % 4) * 0.004) + i * 0.11) % 0.80;
        const bx = m.x + m.w * (0.03 + drift);
        const by = m.y + m.h * (0.088 + (i % 5) * 0.014 + Math.sin(phase) * 0.0022);
        if (bx > m.x + m.w * 0.68 && by > m.y + m.h * 0.112) continue;
        if (bx < m.x + m.w * 0.42 && by > m.y + m.h * 0.148) continue;
        const rw = m.w * (0.058 + (i % 3) * 0.024);
        const alpha = 0.09 + 0.20 * Math.pow(Math.sin(phase * 0.9 + i), 2);

        const g = ctx.createLinearGradient(bx - rw / 2, by, bx + rw / 2, by);
        g.addColorStop(0, `rgba(${foamRGB}, 0)`);
        g.addColorStop(0.5, `rgba(${foamRGB}, ${alpha.toFixed(3)})`);
        g.addColorStop(1, `rgba(${foamRGB}, 0)`);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(bx, by, rw / 2, 2.1, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // A2. Curved Cove Beach — 2 strictly-forward, non-overlapping serene shore waves with organic scalloped foam!
      ctx.save();
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      const shoreCurve = (u, progress) => {
        // Monotonic glide strictly from bay interior (progress=0) onto sandy shore (progress=1) — waves NEVER cross!
        const ease = 1 - Math.pow(1 - progress, 1.55);
        const p0x = 0.486 - ease * 0.036;
        const p0y = 0.214 + ease * 0.036;
        const c1x = 0.618 + ease * 0.008;
        const c1y = 0.220 + ease * 0.036;
        const c2x = 0.742 + ease * 0.038;
        const c2y = 0.200 + ease * 0.028;
        const p1x = 0.780 + ease * 0.044;
        const p1y = 0.176 + ease * 0.016;
        const omt = 1 - u;
        const bx = omt * omt * omt * p0x + 3 * omt * omt * u * c1x + 3 * omt * u * u * c2x + u * u * u * p1x;
        const by = omt * omt * omt * p0y + 3 * omt * omt * u * c1y + 3 * omt * u * u * c2y + u * u * u * p1y;
        // Gentle organic scallop along the foam edge so it looks like hand-painted surf, not a rigid wire
        const scallop = Math.sin(u * Math.PI * 5 + progress * 2.4) * 0.0022 * Math.sin(u * Math.PI);
        return { x: m.x + bx * m.w, y: m.y + (by + scallop) * m.h };
      };

      for (let w = 0; w < 2; w++) {
        const wp = (t * 0.20 + w * 0.5) % 1;
        // Fade in gently off shore, peak cleanly as it reaches the sand, dissolve softly before next wave arrives
        const fadeIn = Math.min(1, wp / 0.22);
        const fadeOut = Math.min(1, (1 - wp) / 0.28);
        const waveAlpha = fadeIn * fadeOut;
        if (waveAlpha < 0.02) continue;

        const pts = [];
        const steps = 16;
        for (let k = 0; k <= steps; k++) {
          pts.push(shoreCurve(k / steps, wp));
        }

        // Translucent turquoise water sheet trailing slightly behind the foam crest
        ctx.strokeStyle = `rgba(${washRGB}, ${(waveAlpha * 0.20).toFixed(3)})`;
        ctx.lineWidth = 4.6 * (1 - wp * 0.35);
        ctx.beginPath();
        pts.forEach((pt, idx) => (idx === 0 ? ctx.moveTo(pt.x, pt.y - 1.2) : ctx.lineTo(pt.x, pt.y - 1.2)));
        ctx.stroke();

        // Delicate lacy white shoreline foam line
        ctx.strokeStyle = `rgba(${foamRGB}, ${(waveAlpha * 0.48).toFixed(3)})`;
        ctx.lineWidth = 1.9 * (1 - wp * 0.30);
        ctx.beginPath();
        pts.forEach((pt, idx) => (idx === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
        ctx.stroke();
      }
      ctx.restore();

      // Sunlit sea sparkles across the bay & cove
      for (let s = 0; s < 16; s++) {
        const sp = t * (1.2 + (s % 4) * 0.35) + s * 1.9;
        const tw = Math.pow(Math.max(0, Math.sin(sp)), 6);
        if (tw < 0.08) continue;
        const sx = m.x + m.w * (0.06 + ((s * 0.143 + t * 0.007) % 0.72));
        const sy = m.y + m.h * (0.095 + ((s * 0.031) % 0.125));
        if (sx < m.x + m.w * 0.44 && sy > m.y + m.h * 0.152) continue;
        if (sx > m.x + m.w * 0.77 && sy > m.y + m.h * 0.135) continue;
        const r = 1.5 + tw * 2.1;
        ctx.fillStyle = `rgba(${foamRGB}, ${(tw * 0.72).toFixed(3)})`;
        ctx.fillRect(sx - r, sy - 0.6, r * 2, 1.2);
        ctx.fillRect(sx - 0.6, sy - r * 0.8, 1.2, r * 1.6);
      }

      // B. Left Two-Tier Cliff Waterfall Cascade + Inlet Stream + Bouncing Mist Spray!
      const inletPoly = [
        { nx: 0.004, ny: 0.292 },
        { nx: 0.064, ny: 0.298 },
        { nx: 0.118, ny: 0.308 }
      ];
      this.drawSmoothCreek(ctx, m, inletPoly, 5, 0.55, 0.36, 3.6, foamRGB);

      this.drawSilkyWaterfall(ctx, {
        topL: { x: m.x + m.w * 0.092, y: m.y + m.h * 0.304 },
        topR: { x: m.x + m.w * 0.158, y: m.y + m.h * 0.310 },
        botR: { x: m.x + m.w * 0.188, y: m.y + m.h * 0.376 },
        botL: { x: m.x + m.w * 0.118, y: m.y + m.h * 0.374 },
        poolX: m.x + m.w * 0.154,
        poolY: m.y + m.h * 0.376,
        poolRx: m.w * 0.044,
        poolRy: m.h * 0.010,
        speed: 1.02,
        intensity: 0.90,
        foamRGB
      });
      this.drawSilkyWaterfall(ctx, {
        topL: { x: m.x + m.w * 0.132, y: m.y + m.h * 0.376 },
        topR: { x: m.x + m.w * 0.208, y: m.y + m.h * 0.380 },
        botR: { x: m.x + m.w * 0.244, y: m.y + m.h * 0.450 },
        botL: { x: m.x + m.w * 0.160, y: m.y + m.h * 0.448 },
        poolX: m.x + m.w * 0.202,
        poolY: m.y + m.h * 0.450,
        poolRx: m.w * 0.062,
        poolRy: m.h * 0.014,
        speed: 1.12,
        intensity: 1.05,
        foamRGB
      });

      // C. Flowing Stream above & below the Stone Bridge (multi-lane currents + bright drifting foam flecks!)
      this.drawSmoothCreek(ctx, m, UPPER_CREEK_ABOVE, 12, 0.32, 0.26, 4.4, foamRGB);
      this.drawSmoothCreek(ctx, m, UPPER_CREEK_BELOW, 14, 0.34, 0.26, 5.4, foamRGB);

      // Broken organic surface water-glint ripples (no solid geometric ovals!)
      const pondRipples = [
        { nx: 0.260, ny: 0.468, rx: 0.044, ry: 0.011, speed: 0.46, off: 0.0, seed: 1.1 },
        { nx: 0.402, ny: 0.464, rx: 0.032, ry: 0.008, speed: 0.50, off: 0.42, seed: 2.3 },
        { nx: 0.202, ny: 0.896, rx: 0.048, ry: 0.012, speed: 0.36, off: 0.15, seed: 3.7 },
        { nx: 0.105, ny: 0.946, rx: 0.040, ry: 0.010, speed: 0.40, off: 0.62, seed: 4.5 },
        { nx: 0.285, ny: 0.968, rx: 0.036, ry: 0.009, speed: 0.38, off: 0.82, seed: 5.2 }
      ];
      for (const rp of pondRipples) {
        const p = (t * rp.speed + rp.off) % 1;
        const a = Math.pow(Math.sin(p * Math.PI), 1.35) * 0.36;
        this.drawOrganicRipple(
          ctx,
          m.x + rp.nx * m.w,
          m.y + rp.ny * m.h,
          m.w * rp.rx * (0.34 + p * 0.76),
          m.h * rp.ry * (0.34 + p * 0.76),
          a,
          foamRGB,
          rp.seed
        );
      }

      // Soft horizontal glints drifting across the lower-left lagoon pond
      for (let lg = 0; lg < 6; lg++) {
        const lp = t * (0.65 + (lg % 3) * 0.18) + lg * 1.5;
        const la = 0.08 + 0.18 * Math.pow(Math.sin(lp), 2);
        const lx = m.x + m.w * (0.05 + ((lg * 0.068 + Math.sin(t * 0.3 + lg) * 0.015) % 0.28));
        const ly = m.y + m.h * (0.875 + (lg % 4) * 0.026);
        const lw = m.w * (0.032 + (lg % 2) * 0.016);
        const lGrad = ctx.createLinearGradient(lx - lw, ly, lx + lw, ly);
        lGrad.addColorStop(0, `rgba(${foamRGB}, 0)`);
        lGrad.addColorStop(0.5, `rgba(${foamRGB}, ${la.toFixed(3)})`);
        lGrad.addColorStop(1, `rgba(${foamRGB}, 0)`);
        ctx.fillStyle = lGrad;
        ctx.beginPath();
        ctx.ellipse(lx, ly, lw, 1.8, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // Drifting sunlit water glints riding along the creek
      this.drawCreekSparkles(ctx, m, UPPER_CREEK_ABOVE, 8, 0.34, foamRGB);
      this.drawCreekSparkles(ctx, m, UPPER_CREEK_BELOW, 9, 0.32, foamRGB);

      // D. Tiny Jumping Fishes & Water Splash Rings (stream, waterfall pool, lagoon, cove & ocean!)
      this.drawJumpingFishes(ctx, m, theme, foamRGB);

      ctx.restore();
    }

    // Hand-painted broken water-surface ripple arcs (organic gaps instead of closed geometric ovals!)
    drawOrganicRipple(ctx, cx, cy, rx, ry, alpha, foamRGB, seed = 0) {
      if (alpha < 0.02 || rx < 2 || ry < 1) return;
      ctx.save();
      ctx.lineCap = "round";
      ctx.strokeStyle = `rgba(${foamRGB}, ${alpha.toFixed(3)})`;
      ctx.lineWidth = 1.3;
      const arcs = [
        [0.12 + seed * 0.1, 0.95 + seed * 0.1],
        [1.75 + seed * 0.1, 2.78 + seed * 0.1],
        [3.65 + seed * 0.1, 4.95 + seed * 0.1]
      ];
      for (const [a0, a1] of arcs) {
        ctx.beginPath();
        ctx.ellipse(cx, cy, rx, ry, 0, a0, a1);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Tapered teardrop water-splash droplet oriented along its flight trajectory (never a plain dot!)
    drawWaterDroplet(ctx, x, y, angle, len, wid, alpha, foamRGB) {
      if (alpha < 0.03) return;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);
      ctx.fillStyle = `rgba(${foamRGB}, ${alpha.toFixed(3)})`;
      ctx.beginPath();
      // Rounded leading bulb tapering back into a fine watery tail
      ctx.moveTo(len * 0.55, 0);
      ctx.quadraticCurveTo(len * 0.25, wid, -len * 0.65, 0);
      ctx.quadraticCurveTo(len * 0.25, -wid, len * 0.55, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    drawJumpingFishes(ctx, m, theme, foamRGB) {
      // 1. Organic water-crown splash flicks & broken surface ripples on takeoff and dive re-entry
      for (const sp of this.waterSplashes) {
        const sx = m.x + sp.nx * m.w;
        const sy = m.y + sp.ny * m.h;
        const p = 1 - sp.life;
        const rBase = m.w * 0.022 * sp.scale;
        const a = Math.pow(sp.life, 1.25) * 0.58;

        this.drawOrganicRipple(
          ctx, sx, sy,
          rBase * (0.35 + p * 1.15),
          rBase * 0.32 * (0.35 + p * 1.15),
          a, foamRGB, sp.nx * 10
        );

        // Tapered water-crown spray arcs fanning outward from the splash center
        const flickCount = sp.kind === "entry" ? 5 : 3;
        for (let d = 0; d < flickCount; d++) {
          const dp = Math.min(1, p * 1.55);
          if (dp >= 1) continue;
          const normIdx = flickCount === 1 ? 0 : (d / (flickCount - 1)) * 2 - 1; // -1 .. +1
          const vx = normIdx * 9.5 * sp.scale;
          const peakH = (10.5 - Math.abs(normIdx) * 3.5) * sp.scale;
          const dx = sx + vx * dp;
          const dy = sy - 4 * dp * (1 - dp) * peakH;
          const dvy = -(4 - 8 * dp) * peakH;
          const ang = Math.atan2(dvy, vx || 0.001);
          const fa = Math.sin(dp * Math.PI) * 0.85;
          this.drawWaterDroplet(ctx, dx, dy, ang, 4.4 * sp.scale, 1.35 * sp.scale, fa, foamRGB);
        }
      }

      // 2. Graceful tiny arching fish silhouettes (rotated tangent to jump trajectory!)
      for (const f of this.jumpingFishes) {
        const u = Math.max(0, Math.min(1, f.elapsed / f.duration));
        const x = m.x + (f.startNx + (f.endNx - f.startNx) * u) * m.w;
        const baseY = m.y + (f.startNy + (f.endNy - f.startNy) * u) * m.h;
        const arc = 4 * u * (1 - u); // smooth parabola 0 -> 1 -> 0
        const y = baseY - arc * f.height * m.h;

        // Tangent derivative so fish points nose-up rising and nose-down diving!
        const vx = (f.endNx - f.startNx) * m.w;
        const vy = (f.endNy - f.startNy) * m.h - (4 - 8 * u) * f.height * m.h;
        const angle = Math.atan2(vy, vx);

        // Fade cleanly right as it breaks surface and dives back under
        const alpha = Math.min(1, Math.sin(u * Math.PI) * 3.2);
        const len = Math.max(5.5, m.w * 0.017 * f.scale);
        const wid = len * 0.38;
        const wag = Math.sin(f.elapsed * 26) * 0.28;

        ctx.save();
        ctx.globalAlpha = alpha * (theme === "night" ? 0.78 : 0.94);

        // Soft reflection shadow on the water right beneath the leaping fish
        ctx.fillStyle = "rgba(18, 56, 78, 0.24)";
        ctx.beginPath();
        ctx.ellipse(x, baseY + 1, len * (0.55 - arc * 0.22), wid * 0.45, 0, 0, Math.PI * 2);
        ctx.fill();

        // Fish body + fluttering V-tail + shiny dorsal glint
        ctx.translate(x, y);
        ctx.rotate(angle);

        // Tail fin
        ctx.fillStyle = f.fin;
        ctx.beginPath();
        ctx.moveTo(-len * 0.42, 0);
        ctx.lineTo(-len * 0.95, -wid * (0.95 + wag));
        ctx.lineTo(-len * 0.80, 0);
        ctx.lineTo(-len * 0.95, wid * (0.95 - wag));
        ctx.closePath();
        ctx.fill();

        // Streamlined body
        ctx.fillStyle = f.color;
        ctx.beginPath();
        ctx.ellipse(0, 0, len * 0.56, wid * 0.78, 0, 0, Math.PI * 2);
        ctx.fill();

        // Subtle colored dorsal stripe / back fin
        ctx.fillStyle = f.fin;
        ctx.beginPath();
        ctx.ellipse(-len * 0.04, -wid * 0.36, len * 0.30, wid * 0.28, 0, 0, Math.PI * 2);
        ctx.fill();

        // Tiny bright wet-scale highlight
        ctx.fillStyle = "rgba(255, 255, 255, 0.85)";
        ctx.beginPath();
        ctx.ellipse(len * 0.12, -wid * 0.16, len * 0.22, wid * 0.18, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.restore();
      }
    }

    drawCreekSparkles(ctx, m, polyline, count, speed, foamRGB = "255, 255, 250") {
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
        ctx.fillStyle = `rgba(${foamRGB}, ${(tw * 0.82).toFixed(3)})`;
        ctx.beginPath();
        ctx.ellipse(x, y, r * 1.4, r * 0.55, Math.atan2(s.dy, s.dx * MAP_ASPECT), 0, Math.PI * 2);
        ctx.fill();
      }
    }

    drawSilkyWaterfall(ctx, cfg) {
      const t = this.time * cfg.speed;
      const foamRGB = cfg.foamRGB || "248, 254, 255";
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
        const peakA = (layer === 0 ? 0.30 : 0.22) * cfg.intensity;
        grad.addColorStop(0.0, `rgba(${foamRGB}, 0)`);
        grad.addColorStop(0.25, `rgba(${foamRGB}, ${peakA.toFixed(3)})`);
        grad.addColorStop(0.5, `rgba(${foamRGB}, 0)`);
        grad.addColorStop(0.75, `rgba(${foamRGB}, ${(peakA * 0.85).toFixed(3)})`);
        grad.addColorStop(1.0, `rgba(${foamRGB}, 0)`);
        ctx.fillStyle = grad;
        ctx.fillRect(
          Math.min(cfg.topL.x, cfg.botL.x) - 4,
          minY - 2,
          Math.max(cfg.topR.x, cfg.botR.x) - Math.min(cfg.topL.x, cfg.botL.x) + 8,
          span + 4
        );
      }

      for (let lane = 0; lane < 5; lane++) {
        const u = (lane + 0.5) / 5;
        const p = (t * 1.18 + lane * 0.23) % 1;
        const tx = cfg.topL.x + (cfg.topR.x - cfg.topL.x) * u;
        const ty = cfg.topL.y + (cfg.topR.y - cfg.topL.y) * u;
        const bx = cfg.botL.x + (cfg.botR.x - cfg.botL.x) * u;
        const by = cfg.botL.y + (cfg.botR.y - cfg.botL.y) * u;

        const y0 = ty + (by - ty) * Math.max(0, p - 0.22);
        const y1 = ty + (by - ty) * Math.min(1, p + 0.22);
        const x0 = tx + (bx - tx) * Math.max(0, p - 0.22);
        const x1 = tx + (bx - tx) * Math.min(1, p + 0.22);
        const a = Math.pow(Math.sin(p * Math.PI), 1.8) * 0.42 * cfg.intensity;

        const sg = ctx.createLinearGradient(x0, y0, x1, y1);
        sg.addColorStop(0, `rgba(${foamRGB}, 0)`);
        sg.addColorStop(0.5, `rgba(${foamRGB}, ${a.toFixed(3)})`);
        sg.addColorStop(1, `rgba(${foamRGB}, 0)`);
        ctx.strokeStyle = sg;
        ctx.lineWidth = 2.6;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
        ctx.stroke();
      }
      ctx.restore();

      // Soft organic billowy plunge-pool foam plume (clustered billowing foam puffs + curved water-spray flicks!)
      ctx.save();
      const puffs = [
        { ox: -0.52, oy:  0.10, r: 0.42, ph: 0.0 },
        { ox: -0.22, oy: -0.06, r: 0.54, ph: 1.3 },
        { ox:  0.08, oy:  0.04, r: 0.58, ph: 2.5 },
        { ox:  0.38, oy: -0.04, r: 0.46, ph: 3.8 },
        { ox:  0.60, oy:  0.12, r: 0.36, ph: 4.9 }
      ];
      for (const pf of puffs) {
        const swell = 0.88 + 0.16 * Math.sin(this.time * 3.1 + pf.ph);
        const px = cfg.poolX + pf.ox * cfg.poolRx;
        const py = cfg.poolY + pf.oy * cfg.poolRy - Math.sin(this.time * 2.4 + pf.ph) * 1.2;
        const prx = cfg.poolRx * pf.r * swell;
        const pry = cfg.poolRy * (pf.r * 1.35) * swell;
        const g = ctx.createRadialGradient(px, py, 0.5, px, py, prx);
        g.addColorStop(0, `rgba(${foamRGB}, ${(0.42 * cfg.intensity).toFixed(3)})`);
        g.addColorStop(0.6, `rgba(${foamRGB}, ${(0.18 * cfg.intensity).toFixed(3)})`);
        g.addColorStop(1, `rgba(${foamRGB}, 0)`);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(px, py, prx, pry, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // Curved water-shaped spray flicks arcing outward from the plunge impact (teardrop shapes along velocity!)
      for (let d = 0; d < 6; d++) {
        const dp = (this.time * (1.15 + (d % 3) * 0.22) + d * 0.17) % 1;
        const side = d % 2 === 0 ? 1 : -1;
        const vx = side * (0.45 + (d % 3) * 0.32) * cfg.poolRx;
        const peakH = cfg.poolRy * 2.1 + 5.5 + (d % 2) * 3.0;
        const dx = cfg.poolX + side * cfg.poolRx * 0.18 + vx * dp;
        const dy = cfg.poolY - 4 * dp * (1 - dp) * peakH;
        const dvy = -(4 - 8 * dp) * peakH;
        const ang = Math.atan2(dvy, vx);
        const da = Math.sin(dp * Math.PI) * 0.68 * cfg.intensity;
        this.drawWaterDroplet(ctx, dx, dy, ang, 4.8 + (d % 2) * 1.4, 1.35, da, foamRGB);
      }

      // Broken organic foam ripple arcs gliding away from the plunge pool
      const rp = (this.time * 0.52) % 1;
      const ra = Math.pow(Math.sin(rp * Math.PI), 1.45) * 0.34 * cfg.intensity;
      this.drawOrganicRipple(
        ctx,
        cfg.poolX,
        cfg.poolY + 1.5,
        cfg.poolRx * (0.55 + rp * 0.78),
        cfg.poolRy * (0.55 + rp * 0.78),
        ra,
        foamRGB,
        0.7
      );
      ctx.restore();
    }

    drawSmoothCreek(ctx, m, polyline, count, speed, ribbonSpan, maxW, foamRGB = "248, 254, 255") {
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
        const lane = ((i % 3) - 1) * 0.008;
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

        const fade = Math.pow(Math.sin(p * Math.PI), 1.85);
        const softGrad = ctx.createLinearGradient(a.x, a.y, c.x, c.y);
        softGrad.addColorStop(0, `rgba(${foamRGB}, 0)`);
        softGrad.addColorStop(0.5, `rgba(${foamRGB}, ${(fade * 0.26).toFixed(3)})`);
        softGrad.addColorStop(1, `rgba(${foamRGB}, 0)`);

        ctx.strokeStyle = softGrad;
        ctx.lineWidth = maxW;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.quadraticCurveTo(b.x, b.y, c.x, c.y);
        ctx.stroke();

        const fineGrad = ctx.createLinearGradient(a.x, a.y, c.x, c.y);
        fineGrad.addColorStop(0, `rgba(${foamRGB}, 0)`);
        fineGrad.addColorStop(0.5, `rgba(${foamRGB}, ${(fade * 0.42).toFixed(3)})`);
        fineGrad.addColorStop(1, `rgba(${foamRGB}, 0)`);
        ctx.strokeStyle = fineGrad;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.quadraticCurveTo(b.x, b.y, c.x, c.y);
        ctx.stroke();
      }
    }

    /* ============ HOVER / CLICK FANTASY PARCHMENT SCROLL BANNER ============ */
    drawParchmentScrollBanner(ctx, { x, y, label, scale = 1, alpha = 1 }) {
      ctx.save();
      const s = scale;
      const lift = (1 - alpha) * 6;
      ctx.globalAlpha = alpha;

      ctx.font = `700 ${Math.round(11.6 * s)}px "Trebuchet MS", "Segoe UI", -apple-system, BlinkMacSystemFont, sans-serif`;
      const tw = ctx.measureText(label).width;
      const padX = Math.round(11 * s);
      const bw = Math.max(Math.round(64 * s), tw + padX * 2);
      const bh = Math.round(23 * s);
      const curlW = Math.round(7 * s);
      const curlDip = Math.round(3.6 * s);

      // Viewport clamping so curled scroll banner never clips on narrow phones or hides under top HUD bar
      const topbarEl = document.querySelector(".sv-topbar");
      const topbarBottom = topbarEl ? topbarEl.getBoundingClientRect().bottom : 52;
      const margin = 12 + curlW;
      x = Math.max(margin + bw / 2, Math.min(this.width - margin - bw / 2, x));
      y = Math.max(topbarBottom + bh / 2 + 8, y + lift);

      ctx.translate(x, y);

      const hw = bw / 2;
      const hh = bh / 2;

      // Soft drop shadow beneath floating scroll ribbon
      ctx.save();
      ctx.fillStyle = "rgba(32, 18, 8, 0.26)";
      ctx.beginPath();
      ctx.ellipse(0, hh + 5 * s, hw + curlW * 0.5, 4.5 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Left & right curled underside scroll folds (matches classic fantasy map ribbon scrolls!)
      const drawCurlBack = (side) => {
        ctx.save();
        ctx.scale(side, 1);
        const foldGrad = ctx.createLinearGradient(hw - 2 * s, -hh, hw + curlW, hh);
        foldGrad.addColorStop(0, "#a97738");
        foldGrad.addColorStop(0.6, "#c5934b");
        foldGrad.addColorStop(1, "#8d5d24");
        ctx.fillStyle = foldGrad;
        ctx.strokeStyle = "#46280e";
        ctx.lineWidth = 1.45 * s;
        ctx.beginPath();
        // Top-outer rolled curl ear
        ctx.moveTo(hw - 3 * s, -hh + 1.5 * s);
        ctx.quadraticCurveTo(hw + curlW * 0.85, -hh - curlDip * 0.65, hw + curlW * 0.65, -hh + curlDip * 1.1);
        ctx.quadraticCurveTo(hw + curlW * 0.95, -hh + curlDip * 2.1, hw + curlW * 0.25, hh + curlDip * 0.55);
        ctx.quadraticCurveTo(hw - 1.5 * s, hh + curlDip * 0.85, hw - 4 * s, hh - 2 * s);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Dark inner scroll roll shadow crease
        ctx.fillStyle = "rgba(72, 40, 14, 0.42)";
        ctx.beginPath();
        ctx.ellipse(hw + curlW * 0.22, -hh + curlDip * 0.55, 2.2 * s, 3.0 * s, 0.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      };
      drawCurlBack(-1);
      drawCurlBack(1);

      // Main gently arched golden parchment ribbon body
      const arch = 2.8 * s;
      const bodyGrad = ctx.createLinearGradient(0, -hh - arch, 0, hh + arch);
      bodyGrad.addColorStop(0, "#fdf0c4");
      bodyGrad.addColorStop(0.45, "#f4d996");
      bodyGrad.addColorStop(1, "#dfba6b");

      ctx.fillStyle = bodyGrad;
      ctx.strokeStyle = "#46280e";
      ctx.lineWidth = 1.65 * s;
      ctx.beginPath();
      ctx.moveTo(-hw, -hh + arch * 0.35);
      ctx.quadraticCurveTo(0, -hh - arch, hw, -hh + arch * 0.35);
      ctx.quadraticCurveTo(hw + 2.6 * s, 0, hw - 1.2 * s, hh + arch * 0.15);
      ctx.quadraticCurveTo(0, hh - arch * 0.9, -hw + 1.2 * s, hh + arch * 0.15);
      ctx.quadraticCurveTo(-hw - 2.6 * s, 0, -hw, -hh + arch * 0.35);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Delicate warm-ochre inner ornamental ribbon rule
      ctx.strokeStyle = "rgba(138, 86, 30, 0.42)";
      ctx.lineWidth = 0.9 * s;
      ctx.beginPath();
      ctx.moveTo(-hw + 4 * s, -hh + 3.2 * s);
      ctx.quadraticCurveTo(0, -hh - arch + 3.2 * s, hw - 4 * s, -hh + 3.2 * s);
      ctx.moveTo(-hw + 4 * s, hh - 3.0 * s);
      ctx.quadraticCurveTo(0, hh - arch * 0.9 - 3.0 * s, hw - 4 * s, hh - 3.0 * s);
      ctx.stroke();

      // Crisp, clear readable lettering
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "rgba(255, 250, 232, 0.72)";
      ctx.fillText(label, 0, 0.8 * s);
      ctx.fillStyle = "#361b08";
      ctx.fillText(label, 0, -0.3 * s);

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
