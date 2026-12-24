/* =========================================================
   潮汐画室 · Tidal Atelier
   Interface, gestures, weather, particles and sound.
   ========================================================= */

(function () {
  "use strict";

  const TAU = Math.PI * 2;

  const $ = (id) => document.getElementById(id);
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

  const dom = {
    app: $("app"),
    water: $("water"),
    fx: $("fx"),
    soundBtn: $("soundBtn"),
    soundState: $("soundState"),
    tuneBtn: $("tuneBtn"),
    fullBtn: $("fullBtn"),
    helpBtn: $("helpBtn"),
    panel: $("controlPanel"),
    panelCloseBtn: $("panelCloseBtn"),
    tension: $("tension"),
    tensionOut: $("tensionOut"),
    afterglow: $("afterglow"),
    afterglowOut: $("afterglowOut"),
    refraction: $("refraction"),
    refractionOut: $("refractionOut"),
    pulseBars: $("pulseBars"),
    energyLabel: $("energyLabel"),
    toolDock: $("toolDock"),
    paletteCard: $("paletteCard"),
    paletteName: $("paletteName"),
    toast: $("toast"),
    cursorRing: $("cursorRing"),
    helpDialog: $("helpDialog"),
    loader: $("loader"),
    loaderTitle: $("loaderTitle"),
    loaderSub: $("loaderSub"),
  };

  if (!dom.app || !dom.water || !dom.fx) return;

  // ---------------------------------------------------------
  // Palettes
  // ---------------------------------------------------------

  const PALETTES = {
    moon: {
      name: "月汐",
      colors: {
        deep: [0.004, 0.015, 0.030],
        mid: [0.010, 0.060, 0.085],
        water: [0.025, 0.130, 0.155],
        caustic: [0.190, 0.720, 0.760],
        crest: [0.820, 0.980, 0.960],
        glow: [0.040, 0.270, 0.360],
        accent: [1.000, 0.800, 0.480],
      },
    },
    amber: {
      name: "琥珀",
      colors: {
        deep: [0.030, 0.008, 0.015],
        mid: [0.105, 0.036, 0.038],
        water: [0.235, 0.085, 0.050],
        caustic: [0.980, 0.520, 0.240],
        crest: [1.000, 0.900, 0.740],
        glow: [0.380, 0.120, 0.050],
        accent: [1.000, 0.720, 0.420],
      },
    },
    aurora: {
      name: "极光",
      colors: {
        deep: [0.005, 0.012, 0.035],
        mid: [0.015, 0.070, 0.085],
        water: [0.035, 0.150, 0.130],
        caustic: [0.270, 0.900, 0.620],
        crest: [0.830, 1.000, 0.950],
        glow: [0.090, 0.170, 0.400],
        accent: [1.000, 0.560, 0.800],
      },
    },
  };
  const PALETTE_KEYS = ["moon", "amber", "aurora"];
  const PREF_KEY = "tidal-atelier-prefs-v1";

  function cloneColors(colors) {
    const copy = {};
    for (const key in colors) copy[key] = colors[key].slice();
    return copy;
  }

  function mixColors(from, to, t) {
    const mixed = {};
    for (const key in to) {
      const a = from[key] || to[key];
      const b = to[key];
      mixed[key] = [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
    }
    return mixed;
  }

  function rgba(rgb, alpha) {
    const a = clamp(alpha, 0, 1);
    return (
      "rgba(" +
      Math.round(clamp(rgb[0], 0, 1) * 255) +
      "," +
      Math.round(clamp(rgb[1], 0, 1) * 255) +
      "," +
      Math.round(clamp(rgb[2], 0, 1) * 255) +
      "," +
      a.toFixed(3) +
      ")"
    );
  }

  function loadPrefs() {
    try {
      const raw = window.localStorage.getItem(PREF_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw);
      if (!saved || typeof saved !== "object") return;
      if (PALETTE_KEYS.includes(saved.palette)) {
        state.palette = saved.palette;
        state.paletteTargetId = saved.palette;
        state.colors = cloneColors(PALETTES[saved.palette].colors);
        state.paletteFrom = cloneColors(state.colors);
        state.paletteTarget = cloneColors(state.colors);
        state.paletteMix = 1;
      }
      for (const key of ["tension", "afterglow", "refraction"]) {
        if (Number.isFinite(saved[key])) state[key] = clamp(saved[key], 0, 100);
      }
    } catch (error) {
      /* Storage can be unavailable (private mode or some file:// origins). */
    }
  }

  function savePrefs() {
    try {
      window.localStorage.setItem(
        PREF_KEY,
        JSON.stringify({
          palette: state.palette,
          tension: state.tension,
          afterglow: state.afterglow,
          refraction: state.refraction,
        })
      );
    } catch (error) {
      /* Preferences are a convenience, never a requirement. */
    }
  }

  // ---------------------------------------------------------
  // State
  // ---------------------------------------------------------

  const reducedMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");

  const state = {
    w: 1,
    h: 1,
    ready: false,
    clock: 0,
    tool: "touch",
    rain: false,
    wind: false,
    sound: false,
    palette: "moon",
    paletteTargetId: "moon",
    paletteMix: 1,
    paletteFrom: cloneColors(PALETTES.moon.colors),
    paletteTarget: cloneColors(PALETTES.moon.colors),
    colors: cloneColors(PALETTES.moon.colors),
    tension: 62,
    afterglow: 68,
    refraction: 58,
    energy: 0,
    reducedMotion: reducedMotionQuery.matches,
    lastActivity: 0,
    ambientDue: 0,
    lastMeterTime: -10,
    lastEnergyText: "",
    lastHoverNote: 0,
    panelOpen: false,
    helpOpen: false,
    pointer: {
      x: 0,
      y: 0,
      lastX: 0,
      lastY: 0,
      lastT: 0,
      trailAcc: 0,
      down: false,
      inside: false,
      id: null,
      type: "mouse",
    },
  };

  let engine = null;
  let audio = null;
  let fxCtx = null;
  let toastTimer = 0;
  let soundBusy = false;
  let resizeRaf = 0;
  let appResizeObserver = null;

  const particles = [];
  const shocks = [];
  const meteors = [];
  const rainDrops = [];
  const delayed = [];
  let pulseEls = [];

  let rainAcc = 0;
  let windAcc = 0;
  let introIndex = 0;
  let particleSerial = 0;

  const INTRO = [
    { at: 1.05, x: 0.7, y: 0.42, radius: 8.5, strength: 0.5, scale: 1.05 },
    { at: 1.52, x: 0.78, y: 0.56, radius: 6.5, strength: 0.33, scale: 0.8 },
    { at: 2.05, x: 0.61, y: 0.34, radius: 5.6, strength: 0.26, scale: 0.6 },
  ];

  let rainBtn = null;
  let windBtn = null;

  // ---------------------------------------------------------
  // Small utilities
  // ---------------------------------------------------------

  function markActivity() {
    state.lastActivity = state.clock || 0;
  }

  function addEnergy(amount) {
    state.energy = clamp(state.energy + amount, 0, 1.8);
  }

  function toast(message, duration = 2400) {
    if (!dom.toast) return;
    dom.toast.textContent = message;
    dom.toast.classList.add("is-show");
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      dom.toast.classList.remove("is-show");
    }, duration);
  }

  function schedule(delay, fn) {
    delayed.push({ at: (state.clock || 0) + delay, fn });
  }

  function pointFromEvent(event) {
    const rect = dom.app.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  }

  function colorFor(kind) {
    if (kind === "accent") return state.colors.accent;
    if (kind === "caustic") return state.colors.caustic;
    return state.colors.crest;
  }

  // ---------------------------------------------------------
  // Resize
  // ---------------------------------------------------------

  function resizeAll() {
    if (!engine) return;
    const w = Math.max(1, Math.round(dom.app.clientWidth || window.innerWidth));
    const h = Math.max(1, Math.round(dom.app.clientHeight || window.innerHeight));
    const dpr = window.devicePixelRatio || 1;
    state.w = w;
    state.h = h;
    engine.resize(w, h, dpr);

    const fxDpr = Math.min(dpr, 1.5);
    const fxw = Math.max(1, Math.round(w * fxDpr));
    const fxh = Math.max(1, Math.round(h * fxDpr));
    if (dom.fx.width !== fxw || dom.fx.height !== fxh) {
      dom.fx.width = fxw;
      dom.fx.height = fxh;
    }
    if (fxCtx) {
      fxCtx.setTransform(fxw / w, 0, 0, fxh / h, 0, 0);
      fxCtx.lineCap = "round";
      fxCtx.lineJoin = "round";
    }

    if (state.panelOpen && w > 960) closePanel(false);
    if (!state.pointer.inside) {
      dom.cursorRing.classList.remove("is-visible");
    }
  }

  function queueResize() {
    if (resizeRaf) return;
    resizeRaf = requestAnimationFrame(() => {
      resizeRaf = 0;
      resizeAll();
    });
  }

  // ---------------------------------------------------------
  // Particles, rings and trails
  // ---------------------------------------------------------

  function pushParticle(p) {
    if (particles.length >= 420) particles.shift();
    p.id = ++particleSerial;
    particles.push(p);
  }

  function addShock(x, y, cfg = {}) {
    if (shocks.length >= 28) shocks.shift();
    shocks.push({
      x,
      y,
      r0: cfg.r0 !== undefined ? cfg.r0 : 4,
      r1: cfg.r1 !== undefined ? cfg.r1 : 42,
      dur: cfg.dur !== undefined ? cfg.dur : 0.6,
      age: -(cfg.delay || 0),
      alpha: cfg.alpha !== undefined ? cfg.alpha : 0.3,
      width: cfg.width !== undefined ? cfg.width : 1.1,
      glow: cfg.glow !== undefined ? cfg.glow : 9,
      color: cfg.color || "crest",
    });
  }

  function spawnDroplets(x, y, count = 6, power = 1) {
    for (let i = 0; i < count; i++) {
      const angle = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.45;
      const speed = (95 + Math.random() * 185) * power;
      pushParticle({
        x: x + (Math.random() - 0.5) * 9,
        y: y - 2 + (Math.random() - 0.5) * 5,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - (25 + Math.random() * 80) * power,
        age: 0,
        life: 0.42 + Math.random() * 0.52,
        size: 1.0 + Math.random() * 1.8,
        kind: Math.random() < 0.38 ? "crest" : "accent",
        gravity: 660,
        drag: 0.986,
        streak: Math.random() < 0.55,
        shape: "dot",
        phase: Math.random() * TAU,
      });
    }
  }

  function spawnMeteorBurst(x, y) {
    for (let i = 0; i < 35; i++) {
      const angle = Math.random() * TAU;
      const speed = 55 + Math.pow(Math.random(), 0.62) * 440;
      pushParticle({
        x: x + (Math.random() - 0.5) * 12,
        y: y + (Math.random() - 0.5) * 10,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed * 0.62 - 95 - Math.random() * 220,
        age: 0,
        life: 0.58 + Math.random() * 0.95,
        size: 1.0 + Math.random() * 2.1,
        kind: i % 3 === 0 ? "crest" : i % 3 === 1 ? "accent" : "caustic",
        gravity: 700,
        drag: 0.981,
        streak: i % 2 === 0,
        shape: "dot",
        phase: Math.random() * TAU,
      });
    }
    for (let i = 0; i < 9; i++) {
      pushParticle({
        x: x + (Math.random() - 0.5) * 26,
        y: y + (Math.random() - 0.5) * 22,
        vx: (Math.random() - 0.5) * 150,
        vy: -35 - Math.random() * 155,
        age: 0,
        life: 0.95 + Math.random() * 0.9,
        size: 2.4 + Math.random() * 3.6,
        kind: i % 2 === 0 ? "accent" : "crest",
        gravity: 55,
        drag: 0.975,
        streak: false,
        shape: "star",
        phase: Math.random() * TAU,
      });
    }
  }

  function spawnMeteorTrail(px, py, nx, ny) {
    const back = 55 + Math.random() * 130;
    const side = (Math.random() - 0.5) * 150;
    pushParticle({
      x: px + (Math.random() - 0.5) * 8,
      y: py + (Math.random() - 0.5) * 8,
      vx: -nx * back - ny * side,
      vy: -ny * back + nx * side,
      age: 0,
      life: 0.34 + Math.random() * 0.46,
      size: 0.8 + Math.random() * 1.55,
      kind: Math.random() < 0.3 ? "crest" : "accent",
      gravity: 55,
      drag: 0.971,
      streak: true,
      shape: "dot",
      phase: Math.random() * TAU,
    });
  }

  function updateParticles(dt) {
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.age += dt;
      if (p.age >= p.life || p.y > state.h + 70 || p.x < -90 || p.x > state.w + 90) {
        particles.splice(i, 1);
        continue;
      }
      const drag = Math.pow(p.drag, dt * 60);
      p.vx *= drag;
      p.vy = p.vy * drag + p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
  }

  function updateShocks(dt) {
    for (let i = shocks.length - 1; i >= 0; i--) {
      const s = shocks[i];
      s.age += dt;
      if (s.age >= s.dur) shocks.splice(i, 1);
    }
  }

  // ---------------------------------------------------------
  // Touch / tap drops
  // ---------------------------------------------------------

  // A single Gaussian leaves one clean ring; pairing it with a shallow
  // negative moat and a faint outer shoulder gives the several concentric
  // rings a real splash leaves behind.
  function shapedDrop(x, y, strength, radius = 8.5) {
    if (!engine) return;
    engine.addDrop(x, y, { radius, strength });
    engine.addDrop(x, y, { radius: radius * 1.8, strength: -strength * 0.5 });
    engine.addDrop(x, y, { radius: radius * 2.9, strength: strength * 0.2 });
  }

  function tapDrop(x, y) {
    shapedDrop(x, y, 0.62, 8.5);
    spawnDroplets(x, y, 6, 1);
    addShock(x, y, { r0: 5, r1: 48, dur: 0.62, alpha: 0.25, width: 1.05, glow: 10, color: "crest" });
    addEnergy(0.22);
    if (audio) audio.pluck(x / state.w, 0.92, { gain: 0.092, minGap: 40, duration: 2.8, bright: 1 });
    markActivity();
  }

  // ---------------------------------------------------------
  // Meteors
  // ---------------------------------------------------------

  function bezierAt(m, t, out) {
    const u = 1 - t;
    out.x = u * u * m.sx + 2 * u * t * m.cx + t * t * m.tx;
    out.y = u * u * m.sy + 2 * u * t * m.cy + t * t * m.ty;
    return out;
  }

  function launchMeteor(x, y) {
    if (meteors.length >= 3) return;
    const w = state.w;
    const h = state.h;
    const reach = Math.min(980, Math.max(420, Math.hypot(w, h) * 0.66));
    const sx = x + reach * 0.6 + (Math.random() - 0.5) * 90;
    const sy = y - reach * 0.78 - Math.random() * 50;
    const cx = (sx + x) / 2 + (Math.random() - 0.5) * 110;
    const cy = (sy + y) / 2 - 40 - Math.random() * 60;
    meteors.push({
      sx,
      sy,
      cx,
      cy,
      tx: x,
      ty: y,
      dur: Math.max(0.4, reach / 1180),
      elapsed: 0,
      emitAcc: 0,
    });
    addEnergy(0.1);
    markActivity();
  }

  function meteorImpact(x, y) {
    engine.addDrop(x, y, { radius: 19, strength: 2.65 });
    engine.addDrop(x, y, { radius: 34, strength: -0.62 });
    const ringCount = 6;
    for (let i = 0; i < ringCount; i++) {
      const angle = (i / ringCount) * TAU + 0.4;
      const rad = 11 + Math.random() * 7;
      const strength = i % 2 === 0 ? 0.5 + Math.random() * 0.2 : -0.22 - Math.random() * 0.15;
      engine.addDrop(x + Math.cos(angle) * rad, y + Math.sin(angle) * rad, {
        radius: 5 + Math.random() * 3.5,
        strength,
      });
    }
    engine.setBurst(x, y, 1.0, 0.17);
    const minEdge = Math.min(state.w, state.h);
    addShock(x, y, {
      r0: 12,
      r1: Math.min(state.w, state.h) * 0.34 + 130,
      dur: 1.12,
      alpha: 0.62,
      width: 2.5,
      glow: 19,
      color: "accent",
    });
    addShock(x, y, {
      r0: 2,
      r1: Math.min(state.w, state.h) * 0.18 + 55,
      dur: 0.72,
      alpha: 0.42,
      width: 1.5,
      glow: 10,
      color: "crest",
      delay: 0.06,
    });
    addShock(x, y, {
      r0: 3,
      r1: Math.min(180, minEdge * 0.22),
      dur: 0.52,
      alpha: 0.3,
      width: 1.1,
      glow: 8,
      color: "caustic",
      delay: 0.14,
    });
    spawnMeteorBurst(x, y);
    addEnergy(0.95);
    if (audio) audio.impact(x / state.w, 1);
    markActivity();
  }

  function updateMeteors(dt, time) {
    const tmpA = { x: 0, y: 0 };
    const tmpB = { x: 0, y: 0 };
    for (let i = meteors.length - 1; i >= 0; i--) {
      const m = meteors[i];
      m.elapsed += dt;
      const u = clamp(m.elapsed / m.dur, 0, 1);
      const e = Math.pow(u, 1.16);
      m.emitAcc += dt;
      while (m.emitAcc >= 0.012 && e > 0.04 && u < 0.985) {
        m.emitAcc -= 0.012;
        bezierAt(m, e, tmpA);
        bezierAt(m, Math.max(0, e - 0.035), tmpB);
        const dx = tmpA.x - tmpB.x;
        const dy = tmpA.y - tmpB.y;
        const len = Math.hypot(dx, dy) || 1;
        spawnMeteorTrail(tmpA.x, tmpA.y, dx / len, dy / len);
      }
      if (m.elapsed >= m.dur) {
        meteorImpact(m.tx, m.ty);
        meteors.splice(i, 1);
      }
    }
  }

  function drawMeteors(ctx, time) {
    const tmp = { x: 0, y: 0 };
    const tmp2 = { x: 0, y: 0 };
    for (const m of meteors) {
      const u = clamp(m.elapsed / m.dur, 0, 1);
      const e = Math.pow(u, 1.16);

      // A small reticle waiting at the landing spot.
      const pulse = 0.5 + 0.5 * Math.sin(time * 8.0 + m.tx * 0.01);
      ctx.strokeStyle = rgba(state.colors.accent, 0.14 + 0.13 * pulse);
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 6]);
      ctx.beginPath();
      ctx.arc(m.tx, m.ty, 12 + 3.5 * pulse, 0, TAU);
      ctx.stroke();
      ctx.setLineDash([]);

      // A tapering, curving comet tail.
      const step = 0.015 * (0.72 + u * 0.6);
      const steps = 20;
      for (let k = 0; k < steps; k++) {
        const t1 = clamp(e - k * step, 0, 1);
        const t2 = clamp(e - (k + 1) * step, 0, 1);
        if (t1 <= 0.001) break;
        bezierAt(m, t1, tmp);
        bezierAt(m, t2, tmp2);
        const a = Math.pow(1 - k / steps, 1.55) * 0.76;
        ctx.strokeStyle = rgba(k % 3 === 0 ? state.colors.crest : state.colors.accent, a);
        ctx.lineWidth = 0.5 + (1 - k / steps) * 5.4;
        ctx.beginPath();
        ctx.moveTo(tmp.x, tmp.y);
        ctx.lineTo(tmp2.x, tmp2.y);
        ctx.stroke();
      }

      bezierAt(m, e, tmp);
      const glowRadius = 23 + Math.sin(time * 22.0) * 2.5;
      const grad = ctx.createRadialGradient(tmp.x, tmp.y, 0, tmp.x, tmp.y, glowRadius * 1.8);
      grad.addColorStop(0, rgba(state.colors.crest, 0.9));
      grad.addColorStop(0.22, rgba(state.colors.accent, 0.5));
      grad.addColorStop(1, rgba(state.colors.accent, 0));
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(tmp.x, tmp.y, glowRadius * 1.8, 0, TAU);
      ctx.fill();

      ctx.fillStyle = rgba(state.colors.crest, 0.96);
      ctx.beginPath();
      ctx.arc(tmp.x, tmp.y, 2.7, 0, TAU);
      ctx.fill();
    }
  }

  // ---------------------------------------------------------
  // Rain
  // ---------------------------------------------------------

  function spawnRainDrop(prewarm = false) {
    const w = state.w;
    const h = state.h;
    const x = -w * 0.05 + Math.random() * w * 1.1;
    const endY = h * (0.22 + Math.random() * 0.7);
    const startY = -24 - Math.random() * h * 0.24;
    rainDrops.push({
      x,
      y: prewarm ? lerp(startY, endY, 0.12 + Math.random() * 0.8) : startY,
      endY,
      speed: 1000 + Math.random() * 380,
      len: 16 + Math.random() * 30,
      slant: 0.07 + Math.random() * 0.065,
      alpha: 0.11 + Math.random() * 0.17,
      width: 0.65 + Math.random() * 0.65,
    });
  }

  function updateRain(dt, time) {
    if (state.rain) {
      rainAcc += dt * 10.5;
      let guard = 0;
      while (rainAcc >= 1 && guard < 4) {
        rainAcc -= 1;
        spawnRainDrop(false);
        guard++;
      }
    }
    for (let i = rainDrops.length - 1; i >= 0; i--) {
      const d = rainDrops[i];
      d.y += d.speed * dt;
      d.x += d.speed * d.slant * 0.26 * dt;
      if (d.y >= d.endY) {
        const bigDrop = Math.random() < 0.1;
        const radius = bigDrop ? 4.5 + Math.random() * 1.15 : 2.15 + Math.random() * 1.65;
        const strength = bigDrop ? 0.205 + Math.random() * 0.06 : 0.076 + Math.random() * 0.074;
        engine.addDrop(d.x, d.endY, { radius, strength });
        if (Math.random() < 0.24) {
          spawnDroplets(d.x, d.endY, 1, 0.36);
        }
        addEnergy(0.015);
        if (audio && audio.enabled && Math.random() < 0.28) {
          audio.pluck(d.x / state.w, 0.26, {
            gain: 0.023,
            minGap: 160,
            duration: 1.25,
            bright: 0.5,
            octave: Math.random() < 0.36 ? 12 : 0,
          });
        }
        rainDrops.splice(i, 1);
      }
    }
  }

  function drawRain(ctx) {
    if (rainDrops.length === 0) return;
    const col = state.colors.caustic;
    for (const d of rainDrops) {
      const tx = d.x - d.len * d.slant;
      const ty = d.y - d.len;
      ctx.strokeStyle = rgba(col, d.alpha);
      ctx.lineWidth = d.width;
      ctx.beginPath();
      ctx.moveTo(d.x, d.y);
      ctx.lineTo(tx, ty);
      ctx.stroke();
      ctx.fillStyle = rgba(state.colors.crest, d.alpha * 0.82);
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.width * 0.82, 0, TAU);
      ctx.fill();
    }
  }

  // ---------------------------------------------------------
  // Wind
  // ---------------------------------------------------------

  function updateWind(dt, time) {
    if (!state.wind) return;
    windAcc += dt;
    let guard = 0;
    while (windAcc >= 0.23 && guard < 4) {
      windAcc -= 0.23;
      guard++;
      const x = -24 + Math.random() * state.w * 0.11;
      const y = state.h * (0.06 + Math.random() * 0.88);
      const radius = 34 + Math.random() * 30;
      const strength = 0.015 + Math.random() * 0.016;
      engine.addDrop(x, y, { radius, strength });
      if (Math.random() < 0.28) {
        engine.addDrop(x - 24, y + (Math.random() - 0.5) * 130, {
          radius: radius * 0.85,
          strength: strength * 0.65,
        });
      }
    }
    addEnergy(dt * 0.085);
  }

  // ---------------------------------------------------------
  // FX rendering
  // ---------------------------------------------------------

  function drawFx(time) {
    if (!fxCtx) return;
    const ctx = fxCtx;
    ctx.setTransform(dom.fx.width / state.w, 0, 0, dom.fx.height / state.h, 0, 0);
    ctx.clearRect(0, 0, state.w, state.h);
    ctx.save();
    ctx.globalCompositeOperation = "lighter";

    // Expanding shock rings.
    for (const s of shocks) {
      if (s.age < 0) continue;
      const t = clamp(s.age / s.dur, 0, 1);
      const e = 1 - Math.pow(1 - t, 3);
      const r = s.r0 + (s.r1 - s.r0) * e;
      const a = s.alpha * Math.pow(1 - t, 1.7);
      if (a <= 0.003) continue;
      const col = s.color === "accent" ? state.colors.accent : s.color === "caustic" ? state.colors.caustic : state.colors.crest;
      ctx.strokeStyle = rgba(col, a);
      ctx.lineWidth = Math.max(0.4, s.width * (1 - t * 0.65));
      ctx.shadowColor = rgba(col, Math.min(1, a + 0.1));
      ctx.shadowBlur = s.glow * (1 - t * 0.55);
      ctx.beginPath();
      ctx.arc(s.x, s.y, Math.max(0.1, r), 0, TAU);
      ctx.stroke();
    }
    ctx.shadowBlur = 0;
    ctx.shadowColor = "transparent";

    drawRain(ctx);
    drawMeteors(ctx, time);

    // Glowing droplets, sparks and four-point stars.
    for (const p of particles) {
      const col = colorFor(p.kind);
      const lifeT = clamp(p.age / p.life, 0, 1);
      const fade = Math.min(1, p.age / 0.035) * Math.pow(1 - lifeT, 1.25);
      if (fade <= 0.002) continue;
      const size = p.size * (0.68 + 0.32 * (1 - lifeT));

      if (p.shape === "star") {
        const tw = 0.55 + 0.45 * Math.sin(p.age * 13.0 + p.phase);
        const len = size * (2.1 + 0.55 * Math.sin(p.age * 8.5 + p.phase));
        const a = fade * (0.48 + 0.52 * tw);
        ctx.strokeStyle = rgba(col, a);
        ctx.lineWidth = Math.max(0.65, size * 0.28);
        ctx.beginPath();
        ctx.moveTo(p.x - len, p.y);
        ctx.lineTo(p.x + len, p.y);
        ctx.moveTo(p.x, p.y - len * 0.86);
        ctx.lineTo(p.x, p.y + len * 0.86);
        ctx.stroke();
        ctx.fillStyle = rgba(state.colors.crest, a * 0.95);
        ctx.beginPath();
        ctx.arc(p.x, p.y, size * 0.56, 0, TAU);
        ctx.fill();
        continue;
      }

      if (p.streak) {
        const sp = Math.hypot(p.vx, p.vy);
        if (sp > 1) {
          const nx = p.vx / sp;
          const ny = p.vy / sp;
          const len = Math.min(17, 3 + sp * 0.028);
          ctx.strokeStyle = rgba(col, fade * 0.4);
          ctx.lineWidth = Math.max(0.6, size * 0.7);
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x - nx * len, p.y - ny * len);
          ctx.stroke();
        }
      }

      ctx.fillStyle = rgba(col, fade * 0.16);
      ctx.beginPath();
      ctx.arc(p.x, p.y, size * 3.1, 0, TAU);
      ctx.fill();
      ctx.fillStyle = rgba(col, fade * 0.8);
      ctx.beginPath();
      ctx.arc(p.x, p.y, size, 0, TAU);
      ctx.fill();
    }

    ctx.restore();
  }

  // ---------------------------------------------------------
  // Weather and palette updates
  // ---------------------------------------------------------

  function updatePalette(dt) {
    if (state.paletteMix >= 1) return;
    state.paletteMix = Math.min(1, state.paletteMix + dt / 0.95);
    const e = easeInOut(state.paletteMix);
    state.colors = mixColors(state.paletteFrom, state.paletteTarget, e);
    if (engine) engine.setColors(state.colors);
    if (state.paletteMix >= 1) {
      state.colors = cloneColors(state.paletteTarget);
      if (engine) engine.setColors(state.colors);
    }
  }

  function setPalette(id, options = {}) {
    const palette = PALETTES[id];
    if (!palette) return;
    if (!options.force && state.palette === id && state.paletteTargetId === id) return;

    state.palette = id;
    state.paletteTargetId = id;
    dom.app.dataset.palette = id;
    dom.paletteName.textContent = palette.name;
    dom.paletteCard.querySelectorAll(".swatch").forEach((btn) => {
      const on = btn.dataset.palette === id;
      btn.classList.toggle("is-active", on);
      btn.setAttribute("aria-pressed", String(on));
    });

    state.paletteFrom = cloneColors(state.colors);
    state.paletteTarget = cloneColors(palette.colors);
    state.paletteMix = 0;
    if (options.persist !== false) savePrefs();

    if (options.announce !== false) toast("水色 · " + palette.name);

    if (options.celebrate !== false && state.ready && engine) {
      if (audio && audio.enabled) audio.shimmer(0.68, 0.86);
      const spots = [
        { delay: 0.05, x: 0.69, y: 0.47, radius: 8, strength: 0.36, droplets: 5 },
        { delay: 0.24, x: 0.76, y: 0.54, radius: 6.5, strength: 0.24, droplets: 3 },
        { delay: 0.42, x: 0.64, y: 0.39, radius: 5.8, strength: 0.18, droplets: 0 },
      ];
      for (const s of spots) {
        schedule(s.delay, () => {
          if (!engine) return;
          const x = state.w * s.x;
          const y = state.h * s.y;
          if (s.delay < 0.1) shapedDrop(x, y, s.strength, s.radius);
          else engine.addDrop(x, y, { radius: s.radius, strength: s.strength });
          if (s.droplets > 0) spawnDroplets(x, y, s.droplets, 0.6);
          if (s.delay < 0.1) {
            addShock(x, y, { r0: 4, r1: 42, dur: 0.7, alpha: 0.2, width: 1, glow: 9, color: "accent" });
          }
          addEnergy(0.07);
        });
      }
    }
    markActivity();
  }

  function cyclePalette() {
    const index = PALETTE_KEYS.indexOf(state.palette);
    setPalette(PALETTE_KEYS[(index + 1) % PALETTE_KEYS.length]);
  }

  function updateIntro(time) {
    if (state.reducedMotion || !engine) return;
    while (introIndex < INTRO.length && time >= INTRO[introIndex].at) {
      const item = INTRO[introIndex++];
      const x = state.w * item.x;
      const y = state.h * item.y;
      shapedDrop(x, y, item.strength, item.radius);
      spawnDroplets(x, y, Math.max(3, Math.round(5 * item.scale)), 0.66 * item.scale);
      if (item.scale > 0.9) {
        addShock(x, y, { r0: 5, r1: 58, dur: 0.85, alpha: 0.2, width: 1, glow: 10, color: "crest" });
      }
      addEnergy(item.strength * 0.16);
    }
  }

  function updateAmbient(time) {
    if (state.reducedMotion || !engine) return;
    if (state.rain || state.wind) return;
    if (time < state.ambientDue) return;
    if (time - state.lastActivity < 6.0) return;
    const x = state.w * (0.46 + Math.random() * 0.44);
    const y = state.h * (0.18 + Math.random() * 0.64);
    engine.addDrop(x, y, { radius: 5.4 + Math.random() * 3.6, strength: 0.16 + Math.random() * 0.14 });
    if (Math.random() < 0.55) {
      addShock(x, y, { r0: 4, r1: 30, dur: 0.85, alpha: 0.12, width: 0.85, glow: 7, color: "crest" });
    }
    addEnergy(0.035);
    if (audio && audio.enabled) {
      audio.pluck(x / state.w, 0.3, { gain: 0.028, minGap: 350, duration: 2.2, bright: 0.55 });
    }
    state.ambientDue = time + 2.8 + Math.random() * 2.6;
  }

  function runDelayed(time) {
    for (let i = delayed.length - 1; i >= 0; i--) {
      if (time >= delayed[i].at) {
        const task = delayed.splice(i, 1)[0];
        try {
          task.fn();
        } catch (error) {
          console.error(error);
        }
      }
    }
  }

  // ---------------------------------------------------------
  // Energy meter
  // ---------------------------------------------------------

  function updateMeter(time) {
    if (time - state.lastMeterTime < 0.075) return;
    state.lastMeterTime = time;
    const level = clamp(state.energy, 0, 1.8);
    const base = Math.min(1, level);
    const shapes = [0.35, 0.58, 0.92, 0.68, 0.42];
    for (let i = 0; i < pulseEls.length; i++) {
      const wave = 0.5 + 0.5 * Math.sin(time * 3.1 + i * 1.45 + level * 4.0);
      const h = 2.5 + 10.5 * base * (0.55 + 0.45 * shapes[i]) * (0.72 + 0.28 * wave);
      pulseEls[i].style.height = clamp(h, 2, 14).toFixed(1) + "px";
      pulseEls[i].style.opacity = (0.32 + 0.6 * Math.min(1, base * 1.7)).toFixed(2);
    }
    const label = base < 0.12 ? "静谧" : base < 0.45 ? "微澜" : base < 0.8 ? "流动" : "澎湃";
    const text = label + " " + Math.min(1.99, level).toFixed(2);
    if (text !== state.lastEnergyText) {
      state.lastEnergyText = text;
      dom.energyLabel.textContent = text;
    }
  }

  // ---------------------------------------------------------
  // Main per-frame callback
  // ---------------------------------------------------------

  function onFrame(dt, time) {
    state.clock = time;
    updatePalette(dt);

    state.energy *= Math.exp(-dt * 0.46);
    if (state.energy < 0.002) state.energy = 0;

    if (!state.ready) return;

    updateIntro(time);
    updateAmbient(time);
    updateWind(dt, time);
    updateRain(dt, time);
    updateMeteors(dt, time);
    updateParticles(dt);
    updateShocks(dt);
    drawFx(time);
    updateMeter(time);
    runDelayed(time);
  }

  function onFirstFrame() {
    if (state.ready) return;
    state.ready = true;
    state.lastActivity = state.clock;
    state.ambientDue = state.clock + 7.4;
    dom.loader.classList.add("is-hidden");
    window.setTimeout(() => {
      if (dom.loader.classList.contains("is-hidden")) dom.loader.setAttribute("aria-hidden", "true");
    }, 1000);
    if (state.reducedMotion) {
      // Reduced motion gets a calm, still surface until the visitor touches it.
      state.ambientDue = Number.POSITIVE_INFINITY;
    }
  }

  // ---------------------------------------------------------
  // Controls
  // ---------------------------------------------------------

  function setTool(tool, options = {}) {
    if (tool !== "touch" && tool !== "meteor") return;
    const changed = state.tool !== tool;
    state.tool = tool;
    dom.app.dataset.tool = tool;
    dom.toolDock.querySelectorAll(".tool-btn[data-tool]").forEach((btn) => {
      const on = btn.dataset.tool === tool;
      btn.classList.toggle("is-active", on);
      btn.setAttribute("aria-pressed", String(on));
    });
    dom.cursorRing.classList.toggle("is-meteor", tool === "meteor");
    if (changed && options.silent !== true) {
      if (tool === "meteor") {
        toast("星陨已就绪 · 点击水面，掷下一颗流星");
      } else {
        toast("指尖已就绪 · 轻划水面，或点击落下一滴");
      }
    }
    markActivity();
  }

  function setRain(on, options = {}) {
    on = Boolean(on);
    if (state.rain === on) return;
    state.rain = on;
    if (rainBtn) {
      rainBtn.classList.toggle("is-on", on);
      rainBtn.setAttribute("aria-pressed", String(on));
    }
    if (on) {
      rainAcc = 0.45;
      for (let i = 0; i < 4; i++) spawnRainDrop(true);
      if (options.silent !== true) toast("细雨落下 · 水面泛起细密的回声");
    } else {
      rainAcc = 0;
      if (options.silent !== true) toast("雨停了 · 水面慢慢收回平静");
    }
    markActivity();
  }

  function setWind(on, options = {}) {
    on = Boolean(on);
    if (state.wind === on) return;
    state.wind = on;
    if (engine) engine.setWind(on);
    if (windBtn) {
      windBtn.classList.toggle("is-on", on);
      windBtn.setAttribute("aria-pressed", String(on));
    }
    if (on) {
      windAcc = 0.08;
      if (state.ready && engine) {
        const prewarm = [0.04, 0.095, 0.155];
        for (let i = 0; i < prewarm.length; i++) {
          engine.addDrop(state.w * prewarm[i], state.h * (0.16 + Math.random() * 0.68), {
            radius: 62 - i * 6,
            strength: 0.038 - i * 0.008,
          });
        }
        addEnergy(0.1);
      }
      if (options.silent !== true) toast("晚风起了 · 涟漪会一路向东");
    } else if (options.silent !== true) {
      toast("风停了 · 水面的呼吸慢了下来");
    }
    markActivity();
  }

  function randomDrop() {
    if (!state.ready || !engine) return;
    const x = state.w * (0.26 + Math.random() * 0.56);
    const y = state.h * (0.2 + Math.random() * 0.58);
    shapedDrop(x, y, 0.54 + Math.random() * 0.18, 8.5 + Math.random() * 3.5);
    spawnDroplets(x, y, 7, 1.02);
    addShock(x, y, { r0: 5, r1: 54, dur: 0.7, alpha: 0.25, width: 1.05, glow: 10, color: "crest" });
    addEnergy(0.25);
    if (audio) {
      audio.ensureRunning();
      audio.pluck(x / state.w, 0.92, { gain: 0.09, minGap: 35, duration: 2.8, bright: 1 });
    }
    markActivity();
  }

  function syncSoundUI() {
    dom.soundBtn.classList.toggle("is-on", state.sound);
    dom.soundBtn.setAttribute("aria-pressed", String(state.sound));
    dom.soundBtn.setAttribute("aria-label", state.sound ? "关闭环境声音" : "打开环境声音");
    dom.soundBtn.title = state.sound ? "关闭声音 (A)" : "打开声音 (A)";
    if (dom.soundState) dom.soundState.textContent = state.sound ? "开" : "关";
  }

  async function toggleSound(force) {
    if (soundBusy) return;
    if (!audio || !audio.supported) {
      toast("这个浏览器似乎无法播放声音");
      return;
    }
    const target = typeof force === "boolean" ? force : !state.sound;
    if (target === state.sound) return;

    soundBusy = true;
    dom.soundBtn.disabled = true;
    try {
      let ok = true;
      if (target) {
        ok = await audio.enable();
        if (ok) audio.shimmer(0.63, 0.86);
      } else {
        audio.disable();
      }
      if (ok) {
        state.sound = target;
        syncSoundUI();
        toast(target ? "声音已醒 · 轻轻拨动水面听听" : "已静音 · 水面安静下来");
        if (target && state.ready && engine) {
          const x = state.w * 0.72;
          const y = state.h * 0.42;
          shapedDrop(x, y, 0.36, 8);
          spawnDroplets(x, y, 5, 0.6);
          addShock(x, y, { r0: 4, r1: 44, dur: 0.75, alpha: 0.2, width: 1, glow: 9, color: "accent" });
          addEnergy(0.08);
        }
        markActivity();
      } else {
        toast("未能启动声音 · 再点一次试试");
      }
    } catch (error) {
      console.error(error);
      toast("未能启动声音 · 再点一次试试");
    }
    soundBusy = false;
    dom.soundBtn.disabled = false;
  }

  // ---------------------------------------------------------
  // Mobile tuning sheet
  // ---------------------------------------------------------

  function openPanel() {
    if (state.panelOpen) return;
    state.panelOpen = true;
    dom.panel.classList.add("is-open");
    dom.app.classList.add("is-panel-open");
    dom.tuneBtn.setAttribute("aria-expanded", "true");
    dom.tuneBtn.setAttribute("aria-label", "收起水纹调律面板");
    markActivity();
  }

  function closePanel(returnFocus = false) {
    if (!state.panelOpen) return;
    state.panelOpen = false;
    dom.panel.classList.remove("is-open");
    dom.app.classList.remove("is-panel-open");
    dom.tuneBtn.setAttribute("aria-expanded", "false");
    dom.tuneBtn.setAttribute("aria-label", "打开水纹调律面板");
    if (returnFocus) dom.tuneBtn.focus({ preventScroll: true });
    else if (dom.panel.contains(document.activeElement)) document.activeElement.blur();
    markActivity();
  }

  // ---------------------------------------------------------
  // Help & fullscreen
  // ---------------------------------------------------------

  function openHelp() {
    if (!dom.helpDialog || dom.helpDialog.open) return;
    if (state.panelOpen) closePanel(false);
    if (typeof dom.helpDialog.showModal === "function") {
      dom.helpDialog.showModal();
    } else {
      dom.helpDialog.setAttribute("open", "");
    }
    state.helpOpen = true;
    markActivity();
  }

  function closeHelp() {
    if (!dom.helpDialog) return;
    if (typeof dom.helpDialog.close === "function") dom.helpDialog.close();
    else dom.helpDialog.removeAttribute("open");
    state.helpOpen = false;
    markActivity();
  }

  async function toggleFullscreen() {
    try {
      if (!document.fullscreenElement) {
        if (dom.app.requestFullscreen) {
          await dom.app.requestFullscreen();
        } else if (dom.app.webkitRequestFullscreen) {
          dom.app.webkitRequestFullscreen();
        } else {
          toast("当前浏览器或嵌入环境不允许全屏");
        }
      } else if (document.exitFullscreen) {
        await document.exitFullscreen();
      } else if (document.webkitExitFullscreen) {
        document.webkitExitFullscreen();
      }
    } catch (error) {
      toast("当前浏览器或嵌入环境不允许全屏");
    }
    syncFullscreenUI();
    markActivity();
  }

  function syncFullscreenUI() {
    const on = Boolean(document.fullscreenElement || document.webkitFullscreenElement);
    dom.fullBtn.classList.toggle("is-full", on);
    dom.fullBtn.setAttribute("aria-label", on ? "退出全屏" : "进入全屏");
    dom.fullBtn.title = on ? "退出全屏 (F)" : "全屏 (F)";
  }

  // ---------------------------------------------------------
  // Pointer & cursor
  // ---------------------------------------------------------

  function moveCursor(x, y) {
    dom.cursorRing.style.transform = "translate3d(" + x.toFixed(1) + "px," + y.toFixed(1) + "px,0)";
  }

  function showCursor(x, y, pointerType) {
    if (pointerType === "touch") {
      dom.cursorRing.classList.remove("is-visible");
      return;
    }
    moveCursor(x, y);
    dom.cursorRing.classList.toggle("is-touch", false);
    dom.cursorRing.classList.add("is-visible");
  }

  function hideCursor() {
    dom.cursorRing.classList.remove("is-visible");
    dom.cursorRing.classList.remove("is-down");
  }

  function resetPointerState() {
    const p = state.pointer;
    p.down = false;
    p.id = null;
    p.trailAcc = 0;
    dom.cursorRing.classList.remove("is-down");
    if (engine) engine.setPointer(p.x, p.y, false);
  }

  function onPointerEnter(event) {
    if (event.pointerType === "touch") return;
    const pos = pointFromEvent(event);
    const p = state.pointer;
    p.inside = true;
    p.type = event.pointerType || "mouse";
    p.x = pos.x;
    p.y = pos.y;
    p.lastX = pos.x;
    p.lastY = pos.y;
    p.lastT = performance.now();
    p.trailAcc = 0;
    showCursor(pos.x, pos.y, p.type);
    if (engine) engine.setPointer(pos.x, pos.y, true);
  }

  function onPointerMove(event) {
    const p = state.pointer;
    if (event.pointerType === "touch" && !p.down) return;
    const pos = pointFromEvent(event);
    const now = performance.now();
    p.type = event.pointerType || "mouse";
    if (p.type !== "touch") {
      p.inside = true;
      showCursor(pos.x, pos.y, p.type);
    }
    if (engine) engine.setPointer(pos.x, pos.y, true);

    const dx = pos.x - p.lastX;
    const dy = pos.y - p.lastY;
    const dist = Math.hypot(dx, dy);
    const elapsed = Math.max(1, now - p.lastT);
    const speed = dist / elapsed;

    const canStir = state.tool === "touch" && (p.down || p.type === "mouse" || p.type === "pen") && state.ready;
    if (canStir && dist > 0.4) {
      p.trailAcc += dist;
      const threshold = p.down ? 11 : 22;
      if (p.trailAcc >= threshold) {
        const steps = Math.min(4, Math.floor(p.trailAcc / threshold));
        p.trailAcc = 0;
        for (let i = 1; i <= steps; i++) {
          const t = i / steps;
          const px = p.lastX + dx * t;
          const py = p.lastY + dy * t;
          const radius = p.down ? 6.4 : 4.2;
          const strength = p.down
            ? 0.048 + Math.min(0.058, speed * 0.028)
            : 0.022 + Math.min(0.034, speed * 0.018);
          engine.addDrop(px, py, { radius, strength });
        }
        addEnergy(0.008 * steps);
        if (now - state.lastHoverNote > 190) {
          state.lastHoverNote = now;
          if (audio && audio.enabled) {
            audio.pluck(pos.x / state.w, 0.22, { gain: 0.032, minGap: 155, duration: 1.45, bright: 0.6 });
          }
        }
      }
    }

    if (dist > 0.5) markActivity();
    p.x = pos.x;
    p.y = pos.y;
    p.lastX = pos.x;
    p.lastY = pos.y;
    p.lastT = now;
  }

  function onPointerDown(event) {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    const p = state.pointer;
    if (p.down) return;
    if (event.pointerType !== "mouse") event.preventDefault();
    const pos = pointFromEvent(event);
    const now = performance.now();

    p.down = true;
    p.id = event.pointerId;
    p.type = event.pointerType || "mouse";
    p.inside = true;
    p.x = pos.x;
    p.y = pos.y;
    p.lastX = pos.x;
    p.lastY = pos.y;
    p.lastT = now;
    p.trailAcc = 0;

    if (p.type === "touch") {
      dom.cursorRing.classList.remove("is-visible");
    } else {
      showCursor(pos.x, pos.y, p.type);
      dom.cursorRing.classList.add("is-down");
    }
    if (state.panelOpen) closePanel(false);
    if (engine) engine.setPointer(pos.x, pos.y, true);
    try {
      dom.water.setPointerCapture(event.pointerId);
    } catch (error) {
      /* pointer capture is a convenience, not a requirement */
    }
    if (audio) audio.ensureRunning();
    markActivity();

    if (!state.ready || !engine) return;
    if (state.tool === "meteor") {
      launchMeteor(pos.x, pos.y);
    } else {
      tapDrop(pos.x, pos.y);
    }
  }

  function endPointer(event, cancelled = false) {
    const p = state.pointer;
    if (!p.down) return;
    if (event && event.pointerId !== undefined && p.id !== null && event.pointerId !== p.id) return;

    let endPos = null;
    if (event && Number.isFinite(event.clientX) && Number.isFinite(event.clientY)) {
      endPos = pointFromEvent(event);
      p.x = endPos.x;
      p.y = endPos.y;
    }
    p.down = false;
    p.id = null;
    p.trailAcc = 0;
    dom.cursorRing.classList.remove("is-down");

    if (p.type === "touch") {
      hideCursor();
      if (engine) engine.setPointer(p.x, p.y, false);
    } else {
      const rect = dom.app.getBoundingClientRect();
      const inside =
        event && Number.isFinite(event.clientX)
          ? event.clientX >= rect.left && event.clientX <= rect.right && event.clientY >= rect.top && event.clientY <= rect.bottom
          : p.inside;
      p.inside = inside;
      if (engine) engine.setPointer(p.x, p.y, inside);
      if (!inside || cancelled) hideCursor();
    }
    markActivity();
  }

  function onPointerLeave(event) {
    if (event.pointerType === "touch") return;
    const p = state.pointer;
    p.inside = false;
    if (!p.down) {
      hideCursor();
      if (engine) engine.setPointer(p.x, p.y, false);
    }
  }

  // ---------------------------------------------------------
  // Sliders
  // ---------------------------------------------------------

  const sliderDefs = [
    { key: "tension", input: dom.tension, output: dom.tensionOut },
    { key: "afterglow", input: dom.afterglow, output: dom.afterglowOut },
    { key: "refraction", input: dom.refraction, output: dom.refractionOut },
  ];

  function syncSliderFill(input) {
    const min = Number(input.min);
    const max = Number(input.max);
    const value = Number(input.value);
    const pct = ((value - min) / (max - min)) * 100;
    input.style.setProperty("--fill", clamp(pct, 0, 100).toFixed(1) + "%");
  }

  function initSliders() {
    for (const def of sliderDefs) {
      if (!def.input) continue;
      def.input.value = String(state[def.key]);
      if (def.output) def.output.textContent = String(state[def.key]);
      syncSliderFill(def.input);
    }
    if (engine) engine.setParams({ tension: state.tension, afterglow: state.afterglow, refraction: state.refraction });
  }

  // ---------------------------------------------------------
  // Keyboard
  // ---------------------------------------------------------

  function isTypingTarget(target) {
    if (!target) return false;
    const tag = target.tagName;
    if (tag === "TEXTAREA" || tag === "SELECT") return true;
    if (tag === "INPUT") {
      const type = (target.getAttribute("type") || "text").toLowerCase();
      return type !== "range";
    }
    return Boolean(target.isContentEditable);
  }

  function onKeyDown(event) {
    if (dom.helpDialog && dom.helpDialog.open) return;
    if (event.repeat || event.metaKey || event.ctrlKey || event.altKey) return;
    if (isTypingTarget(event.target)) return;
    const key = (event.key || "").toLowerCase();

    if (key === "escape") {
      if (state.panelOpen) {
        closePanel(true);
        event.preventDefault();
      }
      return;
    }

    let handled = true;
    switch (key) {
      case "1":
        setTool("touch");
        break;
      case "2":
        setTool("meteor");
        break;
      case "3":
        setRain(!state.rain);
        break;
      case "4":
        setWind(!state.wind);
        break;
      case "r":
        randomDrop();
        break;
      case "p":
        cyclePalette();
        break;
      case "a":
        toggleSound();
        break;
      case "f":
        toggleFullscreen();
        break;
      case "h":
      case "?":
        openHelp();
        break;
      default:
        handled = false;
    }
    if (handled) event.preventDefault();
  }

  // ---------------------------------------------------------
  // Boot & wire-up
  // ---------------------------------------------------------

  function showFatal(error) {
    console.error(error);
    const code = error && error.code;
    let detail = "这个浏览器或设备暂时没有可用的 WebGL 2。请开启浏览器硬件加速，或换用新版 Chrome、Edge、Firefox、Safari 再来搅动这片水。";
    if (code === "FRAMEBUFFER_INCOMPLETE") {
      detail = "当前设备的图形加速不支持这片水面所需的半透明浮点渲染。请尝试开启硬件加速，或换一台设备再来。";
    } else if (code === "SHADER_COMPILE_FAILED" || code === "PROGRAM_LINK_FAILED") {
      detail = "水面光影在编译时遇到了一点问题。请更新浏览器或显卡驱动后重试。";
    }
    dom.loaderTitle.textContent = "水面未能醒来";
    dom.loaderSub.textContent = detail;
    dom.loader.classList.remove("is-hidden");
    dom.loader.classList.add("is-error");
    dom.loader.removeAttribute("aria-hidden");
  }

  function bindEvents() {
    rainBtn = dom.toolDock.querySelector('[data-toggle="rain"]');
    windBtn = dom.toolDock.querySelector('[data-toggle="wind"]');

    // Give each tool an accessible name that includes its hint.
    dom.toolDock.querySelectorAll(".tool-btn").forEach((btn) => {
      const tip = btn.getAttribute("data-tip");
      if (tip) {
        const label = tip.replace(/\s*\(\d+\)\s*$/, "").replace(" · ", "：");
        btn.setAttribute("aria-label", label);
      }
    });

    dom.soundBtn.addEventListener("click", () => toggleSound());
    dom.tuneBtn.addEventListener("click", () => {
      if (state.panelOpen) closePanel(true);
      else openPanel();
    });
    dom.panelCloseBtn.addEventListener("click", () => closePanel(true));
    dom.fullBtn.addEventListener("click", toggleFullscreen);
    dom.helpBtn.addEventListener("click", openHelp);

    dom.toolDock.querySelectorAll(".tool-btn[data-tool]").forEach((btn) => {
      btn.addEventListener("click", () => setTool(btn.dataset.tool));
    });
    if (rainBtn) rainBtn.addEventListener("click", () => setRain(!state.rain));
    if (windBtn) windBtn.addEventListener("click", () => setWind(!state.wind));
    dom.toolDock.addEventListener("pointerdown", () => {
      if (state.panelOpen) closePanel(false);
    });

    dom.paletteCard.querySelectorAll(".swatch").forEach((btn) => {
      btn.addEventListener("click", () => setPalette(btn.dataset.palette));
    });

    for (const def of sliderDefs) {
      if (!def.input) continue;
      def.input.addEventListener("input", () => {
        const value = Number(def.input.value);
        state[def.key] = value;
        if (def.output) def.output.textContent = String(value);
        syncSliderFill(def.input);
        if (engine) engine.setParams({ tension: state.tension, afterglow: state.afterglow, refraction: state.refraction });
        savePrefs();
        markActivity();
      });
    }

    if (dom.helpDialog) {
      dom.helpDialog.addEventListener("close", () => {
        state.helpOpen = false;
        markActivity();
      });
      dom.helpDialog.addEventListener("cancel", () => {
        state.helpOpen = false;
      });
      dom.helpDialog.addEventListener("click", (event) => {
        if (event.target !== dom.helpDialog) return;
        const rect = dom.helpDialog.getBoundingClientRect();
        const outside =
          event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom;
        if (outside) closeHelp();
      });
    }

    document.addEventListener("fullscreenchange", syncFullscreenUI);
    document.addEventListener("webkitfullscreenchange", syncFullscreenUI);
    window.addEventListener("keydown", onKeyDown);

    dom.water.addEventListener("pointerenter", onPointerEnter);
    dom.water.addEventListener("pointermove", onPointerMove);
    dom.water.addEventListener("pointerdown", onPointerDown);
    dom.water.addEventListener("pointerup", (event) => endPointer(event, false));
    dom.water.addEventListener("pointercancel", (event) => endPointer(event, true));
    dom.water.addEventListener("pointerleave", onPointerLeave);
    dom.water.addEventListener("lostpointercapture", (event) => {
      if (state.pointer.down) endPointer(event, true);
    });
    window.addEventListener("pointerup", (event) => {
      if (state.pointer.down) endPointer(event, false);
    });
    window.addEventListener("blur", resetPointerState);
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) resetPointerState();
    });
    document.addEventListener(
      "pointerdown",
      () => {
        if (state.sound && audio) audio.ensureRunning();
      },
      true
    );

    dom.water.addEventListener("webglcontextlost", () => {
      toast("水面正在重新凝聚…", 3200);
    });
    dom.water.addEventListener("webglcontextrestored", () => {
      if (engine) engine.setColors(state.colors);
      toast("水面回来了");
    });

    window.addEventListener("resize", queueResize);
    if (typeof ResizeObserver === "function") {
      appResizeObserver = new ResizeObserver(queueResize);
      appResizeObserver.observe(dom.app);
    }
    if (window.visualViewport) window.visualViewport.addEventListener("resize", queueResize);

    const onMotionChange = (event) => {
      state.reducedMotion = event.matches;
      if (event.matches) state.ambientDue = Number.POSITIVE_INFINITY;
      else state.ambientDue = (state.clock || 0) + 7.4;
    };
    if (typeof reducedMotionQuery.addEventListener === "function") {
      reducedMotionQuery.addEventListener("change", onMotionChange);
    } else if (typeof reducedMotionQuery.addListener === "function") {
      reducedMotionQuery.addListener(onMotionChange);
    }
  }

  function init() {
    fxCtx = dom.fx.getContext("2d");
    pulseEls = dom.pulseBars ? Array.from(dom.pulseBars.querySelectorAll("i")) : [];
    loadPrefs();

    try {
      engine = new window.TidalWater(dom.water, {
        onFrame,
        onFirstFrame,
        onError: showFatal,
      });
    } catch (error) {
      showFatal(error);
      return;
    }

    engine.setParams({ tension: state.tension, afterglow: state.afterglow, refraction: state.refraction });
    engine.setColors(state.colors);
    audio = new window.TidalAudio();

    initSliders();
    setPalette(state.palette, { force: true, announce: false, celebrate: false, persist: false });
    bindEvents();
    syncSoundUI();
    syncFullscreenUI();
    dom.cursorRing.classList.toggle("is-meteor", state.tool === "meteor");
    resizeAll();
    engine.start();

    // Debug-friendly read-only handle. Handy for tinkering from DevTools.
    window.tidal = {
      get state() {
        return state;
      },
      get engine() {
        return engine;
      },
      get audio() {
        return audio;
      },
      drop: (x, y, options) => engine && engine.addDrop(x, y, options),
      meteor: (x, y) => {
        if (!state.ready) return;
        launchMeteor(x === undefined ? state.w * 0.7 : x, y === undefined ? state.h * 0.5 : y);
      },
      setPalette,
      setTool,
    };
  }

  init();
})();
