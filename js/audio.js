/* =========================================================
   潮汐画室 · Generative tide audio
   No samples, no dependencies. Just a soft D-major drift,
   bell-like droplets and a low, round impact when a star lands.
   ========================================================= */

(function () {
  "use strict";

  const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26];
  const BASE = 293.66; // D4

  function clamp(v, lo, hi) {
    return Math.min(hi, Math.max(lo, v));
  }

  class TidalAudio {
    constructor() {
      this.ctx = null;
      this.master = null;
      this.dryBus = null;
      this.reverbIn = null;
      this.reverb = null;
      this.reverbOut = null;
      this.enabled = false;
      this.ready = false;
      this.lastPluck = 0;
      this.activeVoices = 0;
      this.maxVoices = 24;
      this.volume = 0.86;
      this._nodes = [];
    }

    get supported() {
      return Boolean(window.AudioContext || window.webkitAudioContext);
    }

    _makeImpulse(seconds, decay) {
      const ctx = this.ctx;
      const rate = ctx.sampleRate;
      const length = Math.max(1, Math.floor(rate * seconds));
      const buffer = ctx.createBuffer(2, length, rate);
      for (let channel = 0; channel < 2; channel++) {
        const data = buffer.getChannelData(channel);
        for (let i = 0; i < length; i++) {
          const t = i / length;
          const fadeIn = Math.min(1, i / (rate * 0.012));
          // Slightly different random seeds per ear keep the tail wide.
          data[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, decay) * fadeIn;
        }
      }
      return buffer;
    }

    _makeNoise(seconds) {
      const ctx = this.ctx;
      const length = Math.floor(ctx.sampleRate * seconds);
      const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
      for (let channel = 0; channel < 2; channel++) {
        const data = buffer.getChannelData(channel);
        let last = 0;
        for (let i = 0; i < length; i++) {
          const white = Math.random() * 2 - 1;
          // Lightly low-passed noise: more "air over sea" than hiss.
          last = last * 0.34 + white * 0.66;
          data[i] = last;
        }
      }
      return buffer;
    }

    _init() {
      if (this.ctx) return true;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;

      try {
        this.ctx = new AC({ latencyHint: "interactive" });
      } catch (error) {
        try {
          this.ctx = new AC();
        } catch (secondError) {
          return false;
        }
      }

      const ctx = this.ctx;
      this.master = ctx.createGain();
      this.master.gain.value = 0;

      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -20;
      compressor.knee.value = 24;
      compressor.ratio.value = 5;
      compressor.attack.value = 0.008;
      compressor.release.value = 0.35;
      this.compressor = compressor;

      this.master.connect(compressor);
      compressor.connect(ctx.destination);

      this.dryBus = ctx.createGain();
      this.dryBus.gain.value = 0.78;
      this.dryBus.connect(this.master);

      this.reverb = ctx.createConvolver();
      this.reverb.buffer = this._makeImpulse(3.2, 2.7);
      this.reverbIn = ctx.createGain();
      this.reverbIn.gain.value = 0.5;
      this.reverbOut = ctx.createGain();
      this.reverbOut.gain.value = 0.9;
      this.reverbIn.connect(this.reverb);
      this.reverb.connect(this.reverbOut);
      this.reverbOut.connect(this.master);

      this._buildAmbient();
      this.ready = true;
      return true;
    }

    _buildAmbient() {
      const ctx = this.ctx;
      const now = ctx.currentTime + 0.05;

      const ambOut = ctx.createGain();
      ambOut.gain.value = 0.48;
      ambOut.connect(this.dryBus);
      ambOut.connect(this.reverbIn);

      const lowpass = ctx.createBiquadFilter();
      lowpass.type = "lowpass";
      lowpass.frequency.value = 220;
      lowpass.Q.value = 0.6;
      lowpass.connect(ambOut);

      // The breathing filter is what keeps the drone from feeling static.
      const sweep = ctx.createOscillator();
      sweep.type = "sine";
      sweep.frequency.value = 0.043;
      const sweepDepth = ctx.createGain();
      sweepDepth.gain.value = 85;
      sweep.connect(sweepDepth);
      sweepDepth.connect(lowpass.frequency);
      sweep.start(now);
      this._nodes.push(sweep);

      const voices = [
        { hz: 73.42, gain: 0.034, type: "sine" },
        { hz: 110.0, gain: 0.022, type: "sine" },
        { hz: 110.4, gain: 0.014, type: "sine" },
        { hz: 146.83, gain: 0.013, type: "sine" },
        { hz: 220.0, gain: 0.005, type: "triangle" },
      ];

      for (const cfg of voices) {
        const osc = ctx.createOscillator();
        osc.type = cfg.type;
        osc.frequency.value = cfg.hz;
        const g = ctx.createGain();
        g.gain.value = cfg.gain;
        osc.connect(g);
        g.connect(lowpass);
        osc.start(now);
        this._nodes.push(osc);
      }

      // A slow tide of filtered noise in the upper register.
      const noiseSource = ctx.createBufferSource();
      noiseSource.buffer = this._makeNoise(6.0);
      noiseSource.loop = true;
      const washFilter = ctx.createBiquadFilter();
      washFilter.type = "bandpass";
      washFilter.frequency.value = 680;
      washFilter.Q.value = 0.55;
      const washGain = ctx.createGain();
      washGain.gain.value = 0.014;
      noiseSource.connect(washFilter);
      washFilter.connect(washGain);
      washGain.connect(ambOut);
      noiseSource.start(now);
      this._nodes.push(noiseSource);

      const washLfo = ctx.createOscillator();
      washLfo.type = "sine";
      washLfo.frequency.value = 0.071;
      const washLfoDepth = ctx.createGain();
      washLfoDepth.gain.value = 0.007;
      washLfo.connect(washLfoDepth);
      washLfoDepth.connect(washGain.gain);
      washLfo.start(now);
      this._nodes.push(washLfo);

      const tideLfo = ctx.createOscillator();
      tideLfo.type = "sine";
      tideLfo.frequency.value = 0.034;
      const tideLfoDepth = ctx.createGain();
      tideLfoDepth.gain.value = 0.055;
      tideLfo.connect(tideLfoDepth);
      tideLfoDepth.connect(ambOut.gain);
      tideLfo.start(now);
      this._nodes.push(tideLfo);
    }

    _fadeMaster(target, timeConstant = 0.2) {
      if (!this.ctx || !this.master) return;
      const now = this.ctx.currentTime;
      const gain = this.master.gain;
      if (typeof gain.cancelAndHoldAtTime === "function") {
        gain.cancelAndHoldAtTime(now);
      } else {
        gain.cancelScheduledValues(now);
        gain.setValueAtTime(Math.max(0.0001, gain.value), now);
      }
      gain.setTargetAtTime(target, now, timeConstant);
    }

    async enable() {
      if (!this._init()) return false;
      try {
        if (this.ctx.state !== "running") await this.ctx.resume();
      } catch (error) {
        return false;
      }
      this.enabled = true;
      this.lastPluck = 0;
      this._fadeMaster(this.volume, 0.22);
      return true;
    }

    disable() {
      this.enabled = false;
      this._fadeMaster(0, 0.12);
    }

    async ensureRunning() {
      if (!this.enabled || !this.ctx) return;
      if (this.ctx.state === "suspended") {
        try {
          await this.ctx.resume();
        } catch (error) {
          /* the next explicit gesture will try again */
        }
      }
    }

    _route(node, pan = 0) {
      const ctx = this.ctx;
      let tail = node;
      if (typeof ctx.createStereoPanner === "function") {
        const panner = ctx.createStereoPanner();
        panner.pan.value = clamp(pan, -0.85, 0.85);
        node.connect(panner);
        tail = panner;
      }
      tail.connect(this.dryBus);
      tail.connect(this.reverbIn);
      return tail;
    }

    _bell(freq, peak, duration, bright, pan, delay = 0) {
      if (!this.ctx || !this.enabled && this.master.gain.value < 0.001) return;
      const ctx = this.ctx;
      const t0 = ctx.currentTime + Math.max(0, delay) + 0.006;

      const envelope = ctx.createGain();
      envelope.gain.setValueAtTime(0.0001, t0);
      envelope.gain.exponentialRampToValueAtTime(Math.max(0.0003, peak), t0 + 0.006);
      envelope.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);

      const partials = [
        { ratio: 1.0, amp: 1.0, detune: 0 },
        { ratio: 2.004, amp: 0.26 * bright, detune: 3 },
        { ratio: 3.01, amp: 0.085 * bright, detune: -4 },
        { ratio: 4.17, amp: 0.028 * bright, detune: 5 },
      ];

      for (const p of partials) {
        const osc = ctx.createOscillator();
        osc.type = "sine";
        osc.frequency.value = freq * p.ratio;
        osc.detune.value = p.detune;
        const g = ctx.createGain();
        g.gain.value = p.amp;
        osc.connect(g);
        g.connect(envelope);
        osc.start(t0);
        osc.stop(t0 + duration + 0.15);
      }

      const tail = this._route(envelope, pan);
      window.setTimeout(() => {
        try {
          envelope.disconnect();
          if (tail !== envelope) tail.disconnect();
        } catch (error) {
          /* already disconnected */
        }
      }, (duration + Math.max(0, delay) + 0.4) * 1000);
    }

    _drop(freq, peak, duration, bright, pan) {
      if (this.activeVoices >= this.maxVoices) return;
      this.activeVoices++;
      this._bell(freq, peak, duration, bright, pan);
      window.setTimeout(() => {
        this.activeVoices = Math.max(0, this.activeVoices - 1);
      }, duration * 1000 + 200);
    }

    /**
     * A single bell-like droplet. xNorm is the horizontal position (0..1);
     * it chooses a note from D major pentatonic, so scattered drops still rhyme.
     */
    pluck(xNorm, velocity = 1, options = {}) {
      if (!this.enabled || !this.ctx || this.ctx.state !== "running") return;
      const now = performance.now();
      const minGap = Number.isFinite(options.minGap) ? options.minGap : 60;
      if (now - this.lastPluck < minGap) return;
      this.lastPluck = now;

      const x = clamp(xNorm, 0, 1);
      const idx = clamp(Math.floor(x * SCALE.length), 0, SCALE.length - 1);
      const semitone = SCALE[idx] + (options.octave || 0);
      const freq = BASE * Math.pow(2, semitone / 12);
      const basePeak = Number.isFinite(options.gain) ? options.gain : 0.09;
      const peak = clamp(basePeak * clamp(velocity, 0.08, 1.5), 0.001, 0.24);
      const duration = Number.isFinite(options.duration) ? options.duration : 2.8;
      const bright = Number.isFinite(options.bright) ? options.bright : 1;
      const pan = (x * 2 - 1) * 0.68;
      this._drop(freq, peak, duration, bright, pan);
    }

    /**
     * A quick three-note shimmer for palette changes and other small rewards.
     */
    shimmer(xNorm, bright = 1) {
      if (!this.enabled || !this.ctx || this.ctx.state !== "running") return;
      const x = clamp(xNorm, 0.05, 0.95);
      const baseIdx = Math.floor(x * 7);
      const notes = [baseIdx, baseIdx + 2, baseIdx + 4];
      notes.forEach((idx, i) => {
        const semitone = SCALE[clamp(idx, 0, SCALE.length - 1)];
        const freq = BASE * Math.pow(2, semitone / 12);
        this._bell(freq, 0.038 * bright, 2.4, 0.85, (x * 2 - 1) * 0.45, i * 0.075);
      });
    }

    _noiseSplash(xNorm, strength, duration = 0.45, brightness = 1) {
      const ctx = this.ctx;
      const source = ctx.createBufferSource();
      source.buffer = this._makeNoise(0.65);
      const filter = ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.Q.value = 0.7;
      const now = ctx.currentTime + 0.006;
      const startHz = 1500 * brightness;
      filter.frequency.setValueAtTime(startHz, now);
      filter.frequency.exponentialRampToValueAtTime(Math.max(220, startHz * 0.28), now + duration);

      const envelope = ctx.createGain();
      envelope.gain.setValueAtTime(0.0001, now);
      envelope.gain.exponentialRampToValueAtTime(Math.max(0.0004, strength), now + 0.018);
      envelope.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      source.connect(filter);
      filter.connect(envelope);
      const tail = this._route(envelope, (clamp(xNorm, 0, 1) * 2 - 1) * 0.4);
      source.start(now);
      source.stop(now + duration + 0.05);
      window.setTimeout(() => {
        try {
          envelope.disconnect();
          if (tail !== envelope) tail.disconnect();
        } catch (error) {
          /* already disconnected */
        }
      }, (duration + 0.25) * 1000);
    }

    /**
     * The deeper answer of the water when a meteor lands.
     */
    impact(xNorm, velocity = 1) {
      if (!this.enabled || !this.ctx || this.ctx.state !== "running") return;
      this.lastPluck = performance.now();
      const ctx = this.ctx;
      const x = clamp(xNorm, 0, 1);
      const pan = (x * 2 - 1) * 0.5;
      const vel = clamp(velocity, 0.4, 1.3);
      const startIdx = clamp(Math.floor(x * 5), 0, 5);
      const low = -12;

      // Three open notes spread like rings across the stereo field.
      const chord = [
        { semi: SCALE[startIdx] + low, gain: 0.085, delay: 0, duration: 4.2 },
        { semi: SCALE[startIdx] + low + 7, gain: 0.05, delay: 0.032, duration: 3.8 },
        { semi: SCALE[startIdx + 2] + low + 12, gain: 0.034, delay: 0.068, duration: 3.3 },
      ];
      for (const note of chord) {
        const freq = BASE * Math.pow(2, note.semi / 12);
        this._bell(freq, note.gain * vel, note.duration, 1.18, pan + note.delay * 1.2, note.delay);
      }

      // A soft sub thump. Keep it round instead of loud.
      const now = ctx.currentTime + 0.006;
      const sub = ctx.createOscillator();
      sub.type = "sine";
      sub.frequency.setValueAtTime(86, now);
      sub.frequency.exponentialRampToValueAtTime(41, now + 0.42);
      const subGain = ctx.createGain();
      subGain.gain.setValueAtTime(0.0001, now);
      subGain.gain.exponentialRampToValueAtTime(0.12 * vel, now + 0.02);
      subGain.gain.exponentialRampToValueAtTime(0.0001, now + 1.1);
      sub.connect(subGain);
      const subTail = this._route(subGain, 0);
      sub.start(now);
      sub.stop(now + 1.2);
      window.setTimeout(() => {
        try {
          subGain.disconnect();
          if (subTail !== subGain) subTail.disconnect();
        } catch (error) {
          /* already disconnected */
        }
      }, 1600);

      this._noiseSplash(x, 0.05 * vel, 0.62, 0.7);
      this._noiseSplash(x, 0.022 * vel, 0.22, 2.1);
    }
  }

  window.TidalAudio = TidalAudio;
})();
