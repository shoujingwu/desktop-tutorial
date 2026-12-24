/* =========================================================
   潮汐画室 · WebGL2 wave field
   A 2D wave equation solved on a ping-pong half-float
   framebuffer, then drawn as a bioluminescent water surface.
   ========================================================= */

(function () {
  "use strict";

  const MAX_DROPS = 12;
  const SIM_HZ = 60;
  const SIM_STEP = 1 / SIM_HZ;

  const UPDATE_VERT = `#version 300 es
precision highp float;
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

  const UPDATE_FRAG = `#version 300 es
precision highp float;

uniform sampler2D uState;
uniform vec2 uSimRes;
uniform float uC2;
uniform float uDamping;
uniform vec4 uDrops[${MAX_DROPS}];
uniform int uDropCount;

out vec4 outColor;

void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  ivec2 hi = ivec2(uSimRes) - 1;

  vec4 c = texelFetch(uState, p, 0);
  float h = c.r;
  float hp = c.g;
  float foam = c.b;

  float hL = texelFetch(uState, clamp(p + ivec2(-1, 0), ivec2(0), hi), 0).r;
  float hR = texelFetch(uState, clamp(p + ivec2(1, 0), ivec2(0), hi), 0).r;
  float hD = texelFetch(uState, clamp(p + ivec2(0, -1), ivec2(0), hi), 0).r;
  float hU = texelFetch(uState, clamp(p + ivec2(0, 1), ivec2(0), hi), 0).r;

  float lap = hL + hR + hD + hU - 4.0 * h;
  float nh = (2.0 * h - hp) + uC2 * lap - uDamping * (h - hp);

  // A drop is a pure displacement kick: the same offset is added to both
  // time slices, otherwise the wave equation's zero-frequency mode would
  // gain a net "velocity" and the whole pool would slowly drift upward.
  float inject = 0.0;
  vec2 fc = gl_FragCoord.xy;
  for (int i = 0; i < ${MAX_DROPS}; i++) {
    if (i >= uDropCount) break;
    vec4 d = uDrops[i];
    vec2 diff = fc - d.xy;
    float rr = max(d.z, 0.7);
    inject += d.w * exp(-dot(diff, diff) / (2.0 * rr * rr));
  }
  nh += inject;
  float hPrevOut = h + inject;

  nh = clamp(nh, -10.0, 10.0);

  float speed = abs(nh - h);
  float nf = max(foam * 0.975, smoothstep(0.022, 0.105, speed));

  // A gentle absorbing band around the edges keeps the pool calm
  // without hiding the reflections that make a bounded surface feel real.
  vec2 edgeDist = min(fc, uSimRes - fc);
  float edge = smoothstep(0.0, 22.0, min(edgeDist.x, edgeDist.y));
  nh *= mix(1.0, 0.865, 1.0 - edge);
  hPrevOut *= mix(1.0, 0.865, 1.0 - edge);
  nf *= mix(1.0, 0.6, 1.0 - edge);

  outColor = vec4(nh, hPrevOut, nf, 1.0);
}`;

  const DISPLAY_VERT = `#version 300 es
precision highp float;
out vec2 vUv;
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  vUv = p;
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

  const DISPLAY_FRAG = `#version 300 es
precision highp float;

in vec2 vUv;

uniform sampler2D uState;
uniform vec2 uResolution;
uniform vec2 uSimRes;
uniform float uTime;
uniform float uAspect;
uniform vec3 uDeep;
uniform vec3 uMid;
uniform vec3 uWater;
uniform vec3 uCaustic;
uniform vec3 uCrest;
uniform vec3 uGlow;
uniform vec3 uAccent;
uniform float uRefraction;
uniform float uExposure;
uniform vec2 uPointer;
uniform float uPointerGlow;
uniform float uWind;
uniform vec4 uBurst;

out vec4 outColor;

const float TAU = 6.28318530718;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

// Interfering refracted light filaments. Based on the classic
// iterative "water turbulence" construction, trimmed to four passes.
float caustic(vec2 uv, float time) {
  vec2 p = mod(uv * TAU, TAU) - 250.0;
  vec2 i = p;
  float c = 1.0;
  const float inten = 0.005;
  for (int n = 0; n < 4; n++) {
    float t = time * (1.0 - (3.5 / float(n + 1)));
    i = p + vec2(cos(t - i.x) + sin(t + i.y), sin(t - i.y) + cos(t + i.x));
    c += 1.0 / length(vec2(p.x / (sin(i.x + t) / inten), p.y / (cos(i.y + t) / inten)));
  }
  c /= 4.0;
  c = 1.17 - pow(c, 1.4);
  return pow(abs(c), 8.0);
}

// Tiny drifting bioluminescent motes. One point per occupied cell,
// kept deliberately sparse so the water still has room to breathe.
float motes(vec2 uv, float t) {
  vec2 g = vec2(uv.x * uAspect, uv.y) * 15.0;
  g += vec2(t * 0.016, t * 0.011);
  vec2 id = floor(g);
  vec2 f = fract(g);
  float acc = 0.0;
  for (int y = -1; y <= 1; y++) {
    for (int x = -1; x <= 1; x++) {
      vec2 o = vec2(float(x), float(y));
      vec2 cell = id + o;
      float r1 = hash21(cell + 1.3);
      float r2 = hash21(cell + 7.7);
      float r3 = hash21(cell + 13.1);
      float r4 = hash21(cell + 23.9);
      vec2 pos = o + 0.15 + 0.7 * vec2(r1, r2);
      pos += 0.13 * vec2(sin(t * (0.2 + 0.3 * r4) + r1 * TAU), cos(t * (0.18 + 0.24 * r3) + r2 * TAU));
      float d = length(f - pos);
      float twinkle = 0.45 + 0.55 * sin(t * (0.55 + 1.05 * r3) + r4 * TAU);
      float visible = step(0.4, r4);
      acc += smoothstep(0.06, 0.0, d) * twinkle * visible;
    }
  }
  return acc;
}

void main() {
  vec2 uv = vUv;
  float aspect = uAspect;
  vec2 p = vec2((uv.x - 0.5) * aspect, uv.y - 0.5);

  // --- Read the wave field and derive a softly saturated surface slope.
  vec2 e = vec2(1.35) / uSimRes;
  vec4 state = texture(uState, uv);
  float h = state.r;
  float hL = texture(uState, uv - vec2(e.x, 0.0)).r;
  float hR = texture(uState, uv + vec2(e.x, 0.0)).r;
  float hD = texture(uState, uv - vec2(0.0, e.y)).r;
  float hU = texture(uState, uv + vec2(0.0, e.y)).r;

  // Height gradient in "screen-height" units: d(height) per full-height step.
  vec2 rawSlope = vec2(hR - hL, hU - hD) / (2.0 * e.y);
  vec2 S = rawSlope * 0.26;
  S = S / (1.0 + 0.35 * length(S));

  vec2 refr = S * uRefraction * 0.032;
  vec2 uvR = uv + vec2(refr.x / aspect, refr.y);

  // --- Deep-water base: a dark pool with one broad pool of light.
  vec3 col = mix(uDeep, uMid, 0.42 + 0.42 * uv.y);
  vec2 lightPos = vec2(aspect * 0.28, 0.20);
  float dL = length(p - lightPos);
  col += uGlow * 0.88 * exp(-dL * 1.95);
  col += uMid * 0.66 * exp(-dL * 4.6);
  col += uCaustic * 0.05 * exp(-dL * dL * 8.0);
  col += uAccent * 0.085 * exp(-dL * dL * 20.0);

  // A hazy, lantern-like light resting just below the surface. The
  // ripple slope nudges it, so its edge bends along with the rings.
  vec2 orbShift = refr * 2.2;
  float od = length(p - lightPos + orbShift);
  float orb = 1.0 - smoothstep(0.065, 0.102, od);
  float orbHalo = exp(-od * od / 0.045);
  col += mix(uCrest, uCaustic, 0.3) * orb * 0.2;
  col += uAccent * orb * 0.06;
  col += uAccent * orbHalo * 0.06;

  // --- Slow-flowing light net, bent by the waves.
  float t = uTime;
  vec2 flow = vec2(t * 0.010 * (1.0 + uWind * 1.5), t * 0.004);
  vec2 warp = vec2(
    noise(vec2(uvR.x * aspect * 2.2 + t * 0.035, uvR.y * 2.4 - t * 0.03)),
    noise(vec2(uvR.x * aspect * 2.0 - 8.3 + t * 0.028, uvR.y * 2.2 + 5.7))
  ) - 0.5;
  vec2 cbase = vec2(uvR.x * aspect, uvR.y) + warp * 0.20 + flow;

  float c1 = caustic(cbase * 2.15 + vec2(0.0, t * 0.018), t * 0.32);
  float c2 = caustic(cbase * 3.45 + vec2(4.7, 2.1 + t * 0.012), t * 0.24 + 2.4);
  float cMask = smoothstep(0.02, 0.22, uv.y) * (0.62 + 0.38 * exp(-dL * 0.75));
  cMask *= 0.55 + 0.45 * smoothstep(0.0, 0.28, 1.0 - uv.y);
  float ca = clamp(c1 * 0.95 + c2 * 0.32, 0.0, 1.65) * cMask;
  col += uWater * ca * 0.52;
  col += uCaustic * ca * 0.34;
  col += uCrest * pow(clamp(ca, 0.0, 1.0), 2.0) * 0.22;
  col += uAccent * pow(clamp(ca, 0.0, 1.0), 3.0) * 0.07;

  // --- Ripple body: light pools on crests, shade gathers in troughs.
  float crest = smoothstep(0.015, 0.25, h);
  float trough = smoothstep(0.015, 0.25, -h);
  col *= 1.0 - 0.24 * trough;
  col += uCaustic * crest * 0.09;
  col += uWater * crest * 0.12;

  // --- Wet specular highlights and grazing-angle glow.
  vec3 N = normalize(vec3(-S, 1.0));
  vec3 L = normalize(vec3(0.44, 0.64, 0.63));
  vec3 V = vec3(0.0, 0.0, 1.0);
  vec3 H = normalize(L + V);
  float ndh = max(dot(N, H), 0.0);
  float spec = pow(ndh, 45.0) * 1.15 + pow(ndh, 12.0) * 0.10;
  float fres = pow(1.0 - clamp(N.z, 0.0, 1.0), 1.85);
  col += mix(uCrest, uAccent, 0.34) * spec * (0.72 + 0.28 * crest);
  col += mix(uCaustic, uAccent, 0.26) * fres * 0.62;

  // --- Crest foam: only the steepest wavefronts catch a soft, organic
  // glint. Deriving it from live slope keeps it travelling with the ring.
  float foam = smoothstep(0.82, 1.72, length(S));
  float sparkle = noise(vec2(uv.x * aspect * 58.0, uv.y * 58.0) + vec2(t * 0.24, -t * 0.17));
  sparkle = smoothstep(0.34, 0.86, sparkle);
  float foamAmt = foam * (0.3 + 0.7 * sparkle);
  col = mix(col, uCrest, foamAmt * 0.36);
  col += uCrest * foamAmt * 0.2 + uAccent * foam * 0.025;

  // --- Drifting motes.
  float mt = motes(uvR, t);
  col += mix(uCaustic, uAccent, 0.28) * mt * 0.45;

  // --- The hand's own soft light.
  vec2 ptr = vec2((uPointer.x - 0.5) * aspect, uPointer.y - 0.5);
  float dp = length(p - ptr);
  col += uAccent * uPointerGlow * 0.055 * exp(-dp * dp * 28.0);
  col += uCaustic * uPointerGlow * 0.05 * exp(-dp * dp * 7.0);

  // --- A short-lived bloom where a star touches the water.
  vec2 bpos = vec2((uBurst.x - 0.5) * aspect, uBurst.y - 0.5);
  float db = length(p - bpos);
  float burstRadius = max(uBurst.w, 0.01);
  col += uAccent * uBurst.z * 0.38 * exp(-db * db / (burstRadius * burstRadius));
  col += uCrest * uBurst.z * 0.16 * exp(-db * db / 0.0020);

  // --- Lens-like falloff and gentle highlight roll-off.
  vec2 q = (uv - 0.5) * vec2(aspect, 1.0);
  float vig = 1.0 - smoothstep(0.38, 1.0, length(q * vec2(0.72, 1.0)));
  col *= mix(0.52, 1.0, vig);

  col = 1.0 - exp(-col * uExposure);

  // A whisper of animated grain keeps the gradients alive.
  float grain = hash21(gl_FragCoord.xy * 0.73 + vec2(fract(t * 1.71) * 113.1, fract(t * 0.61) * 57.7)) - 0.5;
  col += grain * 0.018;

  outColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}`;

  function clamp(v, lo, hi) {
    return Math.min(hi, Math.max(lo, v));
  }

  function copyColors(source) {
    const target = {};
    for (const key in source) {
      if (Array.isArray(source[key]) && source[key].length === 3) {
        target[key] = source[key].slice();
      }
    }
    return target;
  }

  class WaterEngine {
    constructor(canvas, options = {}) {
      this.canvas = canvas;
      this.options = options;
      this.onFrame = options.onFrame || null;
      this.onFirstFrame = options.onFirstFrame || null;
      this.onError = options.onError || null;

      this.gl = null;
      this.updateProgram = null;
      this.displayProgram = null;
      this.vao = null;
      this.uUpdate = {};
      this.uDisplay = {};
      this.read = null;
      this.write = null;
      this.simW = 0;
      this.simH = 0;
      this.cssW = 1;
      this.cssH = 1;
      this.dpr = 1;
      this.dispW = 1;
      this.dispH = 1;

      this.params = { tension: 62, afterglow: 68, refraction: 58 };
      this.colors = null;
      this.queue = [];
      this.dropScratch = new Float32Array(MAX_DROPS * 4);
      this.pointerUv = { x: 0.5, y: 0.5 };
      this.pointerActive = false;
      this.pointerStrength = 0;
      this.burst = { x: 0.5, y: 0.5, strength: 0, radius: 0.15 };
      this.windActive = false;
      this.windMix = 0;
      this.time = 0;
      this.lastTs = 0;
      this.acc = 0;
      this.frameHandle = 0;
      this.running = false;
      this.firstFrameSent = false;
      this.contextLost = false;

      this._raf = this._raf.bind(this);
      this._onContextLost = this._onContextLost.bind(this);
      this._onContextRestored = this._onContextRestored.bind(this);
      this.canvas.addEventListener("webglcontextlost", this._onContextLost, false);
      this.canvas.addEventListener("webglcontextrestored", this._onContextRestored, false);
      document.addEventListener("visibilitychange", () => {
        if (!document.hidden) {
          this.lastTs = 0;
          this.acc = 0;
        }
      });

      this._initContext();
      this._setupResources();
    }

    _initContext() {
      const attrs = {
        alpha: false,
        antialias: false,
        depth: false,
        stencil: false,
        powerPreference: "high-performance",
        preserveDrawingBuffer: false,
      };
      const gl = this.canvas.getContext("webgl2", attrs);
      if (!gl) {
        const err = new Error("WEBGL2_UNAVAILABLE");
        err.code = "WEBGL2_UNAVAILABLE";
        throw err;
      }
      this.gl = gl;
      gl.getExtension("EXT_color_buffer_float");
      gl.getExtension("EXT_color_buffer_half_float");
      gl.getExtension("OES_texture_float_linear");
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.CULL_FACE);
      gl.disable(gl.BLEND);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      gl.clearColor(0, 0, 0, 0);
    }

    _compile(type, source) {
      const gl = this.gl;
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        const log = gl.getShaderInfoLog(shader);
        gl.deleteShader(shader);
        const err = new Error("SHADER_COMPILE_FAILED: " + log);
        err.code = "SHADER_COMPILE_FAILED";
        throw err;
      }
      return shader;
    }

    _link(vertSource, fragSource, label) {
      const gl = this.gl;
      const vs = this._compile(gl.VERTEX_SHADER, vertSource);
      const fs = this._compile(gl.FRAGMENT_SHADER, fragSource);
      const program = gl.createProgram();
      gl.attachShader(program, vs);
      gl.attachShader(program, fs);
      gl.linkProgram(program);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        const log = gl.getProgramInfoLog(program);
        gl.deleteProgram(program);
        const err = new Error("PROGRAM_LINK_FAILED (" + label + "): " + log);
        err.code = "PROGRAM_LINK_FAILED";
        throw err;
      }
      return program;
    }

    _setupResources() {
      const gl = this.gl;
      this.updateProgram = this._link(UPDATE_VERT, UPDATE_FRAG, "update");
      this.displayProgram = this._link(DISPLAY_VERT, DISPLAY_FRAG, "display");
      this.vao = gl.createVertexArray();

      const u = (program, name) => {
        const loc = gl.getUniformLocation(program, name);
        return loc;
      };

      const up = this.updateProgram;
      this.uUpdate = {
        state: u(up, "uState"),
        simRes: u(up, "uSimRes"),
        c2: u(up, "uC2"),
        damping: u(up, "uDamping"),
        drops: u(up, `uDrops[0]`) || u(up, "uDrops"),
        dropCount: u(up, "uDropCount"),
      };

      const dp = this.displayProgram;
      this.uDisplay = {
        state: u(dp, "uState"),
        resolution: u(dp, "uResolution"),
        simRes: u(dp, "uSimRes"),
        time: u(dp, "uTime"),
        aspect: u(dp, "uAspect"),
        deep: u(dp, "uDeep"),
        mid: u(dp, "uMid"),
        water: u(dp, "uWater"),
        caustic: u(dp, "uCaustic"),
        crest: u(dp, "uCrest"),
        glow: u(dp, "uGlow"),
        accent: u(dp, "uAccent"),
        refraction: u(dp, "uRefraction"),
        exposure: u(dp, "uExposure"),
        pointer: u(dp, "uPointer"),
        pointerGlow: u(dp, "uPointerGlow"),
        wind: u(dp, "uWind"),
        burst: u(dp, "uBurst"),
      };
    }

    _onContextLost(event) {
      event.preventDefault();
      this.contextLost = true;
    }

    _onContextRestored() {
      this.contextLost = false;
      try {
        const gl = this.gl;
        gl.getExtension("EXT_color_buffer_float");
        gl.getExtension("EXT_color_buffer_half_float");
        gl.getExtension("OES_texture_float_linear");
        gl.disable(gl.DEPTH_TEST);
        gl.disable(gl.CULL_FACE);
        gl.disable(gl.BLEND);
        gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
        gl.clearColor(0, 0, 0, 0);
        this.read = null;
        this.write = null;
        this.simW = 0;
        this.simH = 0;
        this._setupResources();
        this.resize(this.cssW, this.cssH, this.dpr, true);
      } catch (error) {
        if (this.onError) this.onError(error);
      }
    }

    _destroyTargets() {
      const gl = this.gl;
      if (!gl) return;
      for (const target of [this.read, this.write]) {
        if (!target) continue;
        if (target.fbo) gl.deleteFramebuffer(target.fbo);
        if (target.tex) gl.deleteTexture(target.tex);
      }
      this.read = null;
      this.write = null;
    }

    _createTarget(w, h) {
      const gl = this.gl;
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);

      const fbo = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
      if (status !== gl.FRAMEBUFFER_COMPLETE) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.deleteFramebuffer(fbo);
        gl.deleteTexture(tex);
        const err = new Error("FRAMEBUFFER_INCOMPLETE: 0x" + status.toString(16));
        err.code = "FRAMEBUFFER_INCOMPLETE";
        throw err;
      }
      return { tex, fbo };
    }

    _initTargets(w, h) {
      const gl = this.gl;
      this._destroyTargets();
      this.simW = w;
      this.simH = h;
      this.read = this._createTarget(w, h);
      this.write = this._createTarget(w, h);
      this.queue.length = 0;
      for (const target of [this.read, this.write]) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, target.fbo);
        gl.viewport(0, 0, w, h);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }

    resize(cssW, cssH, dpr, force = false) {
      const gl = this.gl;
      if (!gl) return;
      const width = Math.max(1, Math.round(cssW));
      const height = Math.max(1, Math.round(cssH));
      const pixelRatio = Math.min(Math.max(dpr || 1, 1), 1.5);
      const dispW = Math.max(1, Math.round(width * pixelRatio));
      const dispH = Math.max(1, Math.round(height * pixelRatio));

      const maxDim = width <= 960 ? 700 : 1040;
      const simScale = Math.min(0.86, maxDim / Math.max(width, height));
      let simW = Math.max(96, Math.round(width * simScale));
      let simH = Math.max(96, Math.round(height * simScale));
      // Keep both edges even so every grid cell has an unambiguous partner.
      simW -= simW % 2;
      simH -= simH % 2;

      const canvasChanged = this.canvas.width !== dispW || this.canvas.height !== dispH;
      if (canvasChanged) {
        this.canvas.width = dispW;
        this.canvas.height = dispH;
      }
      this.cssW = width;
      this.cssH = height;
      this.dpr = pixelRatio;
      this.dispW = dispW;
      this.dispH = dispH;

      const simChanged = force || simW !== this.simW || simH !== this.simH || !this.read;
      if (simChanged) {
        this._initTargets(simW, simH);
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, dispW, dispH);
    }

    setParams(params = {}) {
      for (const key of ["tension", "afterglow", "refraction"]) {
        if (Number.isFinite(params[key])) {
          this.params[key] = clamp(params[key], 0, 100);
        }
      }
    }

    setColors(colors) {
      this.colors = copyColors(colors);
    }

    addDrop(x, y, options = {}) {
      if (!Number.isFinite(x) || !Number.isFinite(y)) return;
      const radius = clamp(Number.isFinite(options.radius) ? options.radius : 8, 1.5, 160);
      const strength = clamp(Number.isFinite(options.strength) ? options.strength : 0.35, -4, 4);
      if (Math.abs(strength) < 0.0005) return;
      if (this.queue.length >= 260) this.queue.shift();
      this.queue.push({ x, y, radius, strength });
    }

    setPointer(x, y, active) {
      if (Number.isFinite(x) && Number.isFinite(y)) {
        this.pointerUv.x = clamp(x / this.cssW, 0, 1);
        this.pointerUv.y = clamp(1 - y / this.cssH, 0, 1);
      }
      this.pointerActive = Boolean(active);
    }

    setBurst(x, y, strength = 1, radius = 0.16) {
      this.burst.x = clamp(x / this.cssW, 0, 1);
      this.burst.y = clamp(1 - y / this.cssH, 0, 1);
      this.burst.strength = Math.max(this.burst.strength, strength);
      this.burst.radius = radius;
    }

    setWind(active) {
      this.windActive = Boolean(active);
    }

    _c2() {
      return 0.18 + 0.27 * clamp(this.params.tension / 100, 0, 1);
    }

    _afterglowDamping() {
      const a = clamp(this.params.afterglow / 100, 0, 1);
      return 0.045 * Math.pow(0.0025 / 0.045, a);
    }

    _refractionStrength() {
      return 0.12 + 1.55 * clamp(this.params.refraction / 100, 0, 1);
    }

    _stepSimulation() {
      const gl = this.gl;
      if (!gl || this.contextLost || !this.read || !this.write) return;

      let count = 0;
      while (count < MAX_DROPS && this.queue.length > 0) {
        const d = this.queue.shift();
        const sx = clamp(d.x / this.cssW, -0.04, 1.04) * this.simW;
        const sy = clamp(1 - d.y / this.cssH, -0.04, 1.04) * this.simH;
        const sr = Math.max(1.0, d.radius * (this.simH / this.cssH));
        const base = count * 4;
        this.dropScratch[base] = sx;
        this.dropScratch[base + 1] = sy;
        this.dropScratch[base + 2] = sr;
        this.dropScratch[base + 3] = d.strength;
        count++;
      }
      for (let i = count * 4; i < this.dropScratch.length; i++) {
        this.dropScratch[i] = 0;
      }

      gl.bindFramebuffer(gl.FRAMEBUFFER, this.write.fbo);
      gl.viewport(0, 0, this.simW, this.simH);
      gl.useProgram(this.updateProgram);
      gl.bindVertexArray(this.vao);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.read.tex);
      gl.uniform1i(this.uUpdate.state, 0);
      gl.uniform2f(this.uUpdate.simRes, this.simW, this.simH);
      gl.uniform1f(this.uUpdate.c2, this._c2());
      gl.uniform1f(this.uUpdate.damping, this._afterglowDamping());
      gl.uniform4fv(this.uUpdate.drops, this.dropScratch);
      gl.uniform1i(this.uUpdate.dropCount, count);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      const swap = this.read;
      this.read = this.write;
      this.write = swap;
    }

    _render(dt) {
      const gl = this.gl;
      if (!gl || this.contextLost || !this.read || !this.colors) return;
      const colors = this.colors;

      const smooth = Math.min(1, dt * 8.5);
      this.pointerStrength += ((this.pointerActive ? 1 : 0) - this.pointerStrength) * smooth;
      this.windMix += ((this.windActive ? 1 : 0) - this.windMix) * Math.min(1, dt * 1.7);
      this.burst.strength *= Math.exp(-dt * 5.4);
      if (this.burst.strength < 0.002) this.burst.strength = 0;

      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, this.dispW, this.dispH);
      gl.useProgram(this.displayProgram);
      gl.bindVertexArray(this.vao);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.read.tex);

      const u = this.uDisplay;
      gl.uniform1i(u.state, 0);
      gl.uniform2f(u.resolution, this.dispW, this.dispH);
      gl.uniform2f(u.simRes, this.simW, this.simH);
      gl.uniform1f(u.time, this.time);
      gl.uniform1f(u.aspect, this.cssW / this.cssH);
      gl.uniform3fv(u.deep, colors.deep);
      gl.uniform3fv(u.mid, colors.mid);
      gl.uniform3fv(u.water, colors.water);
      gl.uniform3fv(u.caustic, colors.caustic);
      gl.uniform3fv(u.crest, colors.crest);
      gl.uniform3fv(u.glow, colors.glow);
      gl.uniform3fv(u.accent, colors.accent);
      gl.uniform1f(u.refraction, this._refractionStrength());
      gl.uniform1f(u.exposure, 1.0);
      gl.uniform2f(u.pointer, this.pointerUv.x, this.pointerUv.y);
      gl.uniform1f(u.pointerGlow, this.pointerStrength);
      gl.uniform1f(u.wind, this.windMix);
      gl.uniform4f(u.burst, this.burst.x, this.burst.y, this.burst.strength, this.burst.radius);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    _raf(timestamp) {
      if (!this.running) return;
      if (!this.lastTs) this.lastTs = timestamp;
      let dt = (timestamp - this.lastTs) / 1000;
      this.lastTs = timestamp;
      if (!Number.isFinite(dt) || dt <= 0) dt = SIM_STEP;
      if (dt > 0.05) dt = 0.05;

      this.time += dt;
      if (this.onFrame) {
        try {
          this.onFrame(dt, this.time);
        } catch (error) {
          console.error(error);
        }
      }

      this.acc += dt;
      let steps = 0;
      while (this.acc >= SIM_STEP && steps < 3) {
        this._stepSimulation();
        this.acc -= SIM_STEP;
        steps++;
      }
      if (this.acc > SIM_STEP * 3) this.acc = 0;

      this._render(dt);

      if (!this.firstFrameSent) {
        this.firstFrameSent = true;
        if (this.onFirstFrame) {
          try {
            this.onFirstFrame();
          } catch (error) {
            console.error(error);
          }
        }
      }

      this.frameHandle = requestAnimationFrame(this._raf);
    }

    start() {
      if (this.running) return;
      this.running = true;
      this.lastTs = 0;
      this.acc = 0;
      this.frameHandle = requestAnimationFrame(this._raf);
    }

    stop() {
      this.running = false;
      if (this.frameHandle) cancelAnimationFrame(this.frameHandle);
      this.frameHandle = 0;
    }

    clear() {
      this.queue.length = 0;
      if (this.gl && this.read && this.write) {
        this._initTargets(this.simW, this.simH);
      }
    }
  }

  window.TidalWater = WaterEngine;
})();
