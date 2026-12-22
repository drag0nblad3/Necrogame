import { HOUSE_VOICE_PROFILES } from '../data/voiceBarks';
import { HouseId } from '../types/game';

class UnderhiveAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private ambientGain: GainNode | null = null;
  private airFilter: BiquadFilterNode | null = null;
  private ambientRunning = false;
  private ambientStingerTimer: number | null = null;
  private _enabled = true;
  private _ambientEnabled = true;
  private _voxEnabled = true;
  private _spokenVoxEnabled = false;
  private _inBattle = false;
  private _pitchBlack = false;
  private _ashStorm = false;

  public get enabled(): boolean {
    return this._enabled;
  }

  public set enabled(val: boolean) {
    this.setEnabled(val);
  }

  public get ambientEnabled(): boolean {
    return this._ambientEnabled;
  }

  public get voxEnabled(): boolean {
    return this._voxEnabled;
  }

  public get spokenVoxEnabled(): boolean {
    return this._spokenVoxEnabled;
  }

  private getTargetAmbientGain(): number {
    if (!this._enabled || !this._ambientEnabled) return 0.0001;
    if (this._ashStorm) return 0.044;
    if (this._pitchBlack) return 0.034;
    return this._inBattle ? 0.03 : 0.018;
  }

  private refreshAmbientMix() {
    if (!this.ctx || !this.ambientGain) return;
    const now = this.ctx.currentTime;
    this.ambientGain.gain.cancelScheduledValues(now);
    this.ambientGain.gain.setTargetAtTime(this.getTargetAmbientGain(), now, 0.25);
    if (this.airFilter) {
      const targetFreq = this._ashStorm ? 420 : this._pitchBlack ? 155 : 220;
      this.airFilter.frequency.setTargetAtTime(targetFreq, now, 0.4);
    }
  }

  public setEnabled(val: boolean) {
    this._enabled = val;
    if (!val && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore speech cancellation errors
      }
    }
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (this.masterGain) {
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(val ? 0.92 : 0.0001, now, 0.03);
    }
    this.refreshAmbientMix();
  }

  public setAmbientEnabled(val: boolean) {
    this._ambientEnabled = val;
    if (val && this._enabled && this.ctx && !this.ambientRunning) {
      this.startAmbientBed();
    }
    this.refreshAmbientMix();
  }

  public setVoxEnabled(val: boolean) {
    this._voxEnabled = val;
    if (!val && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore
      }
    }
  }

  public setSpokenVoxEnabled(val: boolean) {
    this._spokenVoxEnabled = val;
    if (!val && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore
      }
    }
  }

  public setBattleAtmosphere(inBattle: boolean, pitchBlack = false, ashStorm = false) {
    this._inBattle = inBattle;
    this._pitchBlack = pitchBlack;
    this._ashStorm = ashStorm;
    this.refreshAmbientMix();
  }

  private vibrate(pattern: number | number[]) {
    if (!this._enabled) return;
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(pattern);
      }
    } catch {
      // Ignore unsupported environments
    }
  }

  private ensureContext(): AudioContext | null {
    if (!this._enabled) return null;
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        const ctx = new AudioCtx();
        const compressor = ctx.createDynamicsCompressor();
        compressor.threshold.value = -14;
        compressor.knee.value = 18;
        compressor.ratio.value = 6;
        compressor.attack.value = 0.003;
        compressor.release.value = 0.16;

        const master = ctx.createGain();
        master.gain.value = 0.92;
        master.connect(compressor).connect(ctx.destination);

        this.ctx = ctx;
        this.compressor = compressor;
        this.masterGain = master;
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (this.ctx && !this.ambientRunning) {
      this.startAmbientBed();
    }
    return this.ctx;
  }

  private getOutputNode(ctx: AudioContext): AudioNode {
    return this.masterGain || ctx.destination;
  }

  private getNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer && this.noiseBuffer.sampleRate === ctx.sampleRate) {
      return this.noiseBuffer;
    }
    const len = Math.floor(ctx.sampleRate * 1.4);
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;
    return buffer;
  }

  /** Layered Underhive reactor hum, turbine air-duct drone & distant forge stingers */
  private startAmbientBed() {
    const ctx = this.ctx;
    if (!ctx || this.ambientRunning) return;
    this.ambientRunning = true;

    try {
      const ambGain = ctx.createGain();
      ambGain.gain.setValueAtTime(0.0001, ctx.currentTime);
      ambGain.gain.setTargetAtTime(this.getTargetAmbientGain(), ctx.currentTime, 0.85);
      ambGain.connect(this.getOutputNode(ctx));
      this.ambientGain = ambGain;

      // Deep industrial reactor hum (dual detuned low oscillators + slow LFO swell)
      const oscA = ctx.createOscillator();
      const oscB = ctx.createOscillator();
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      oscA.type = 'sine';
      oscB.type = 'triangle';
      oscA.frequency.value = 54;
      oscB.frequency.value = 54.45;
      lfo.type = 'sine';
      lfo.frequency.value = 0.09;
      lfoGain.gain.value = 0.14;

      const humFilter = ctx.createBiquadFilter();
      humFilter.type = 'lowpass';
      humFilter.frequency.value = 128;

      const humGain = ctx.createGain();
      humGain.gain.value = 0.56;
      lfo.connect(lfoGain).connect(humGain.gain);
      oscA.connect(humFilter);
      oscB.connect(humFilter);
      humFilter.connect(humGain).connect(ambGain);
      oscA.start();
      oscB.start();
      lfo.start();

      // Distant filtered ventilation / sump-turbine air bed
      const airNoise = ctx.createBufferSource();
      airNoise.buffer = this.getNoiseBuffer(ctx);
      airNoise.loop = true;

      const airFilter = ctx.createBiquadFilter();
      airFilter.type = 'bandpass';
      airFilter.frequency.value = this._ashStorm ? 420 : this._pitchBlack ? 155 : 220;
      airFilter.Q.value = 1.5;
      this.airFilter = airFilter;

      const airGain = ctx.createGain();
      airGain.gain.value = 0.42;
      airNoise.connect(airFilter).connect(airGain).connect(ambGain);
      airNoise.start();

      this.scheduleAmbientStinger();
    } catch {
      this.ambientRunning = false;
    }
  }

  /** Plays occasional faint distant Underhive pipe clanks, steam vents & forge thumps */
  private scheduleAmbientStinger() {
    if (typeof window === 'undefined') return;
    if (this.ambientStingerTimer !== null) {
      window.clearTimeout(this.ambientStingerTimer);
    }
    const nextMs = 9500 + Math.floor(Math.random() * 9000);
    this.ambientStingerTimer = window.setTimeout(() => {
      if (
        this._enabled &&
        this._ambientEnabled &&
        this._inBattle &&
        this.ctx &&
        this.ctx.state === 'running' &&
        document.visibilityState === 'visible'
      ) {
        this.playDistantHiveStinger();
      }
      this.scheduleAmbientStinger();
    }, nextMs);
  }

  private playDistantHiveStinger() {
    const ctx = this.ctx;
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx);
    const kind = Math.floor(Math.random() * 3);

    if (kind === 0) {
      // Distant steam pressure vent hiss
      const hiss = ctx.createBufferSource();
      hiss.buffer = this.getNoiseBuffer(ctx);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1400, now);
      bp.frequency.exponentialRampToValueAtTime(480, now + 0.75);
      bp.Q.value = 2.6;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0005, now);
      g.gain.linearRampToValueAtTime(0.022, now + 0.14);
      g.gain.exponentialRampToValueAtTime(0.0005, now + 0.8);
      hiss.connect(bp).connect(g).connect(out);
      hiss.start(now, 0, 0.84);
    } else if (kind === 1) {
      // Far-off echoing industrial bulkhead clang
      const osc = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const lp = ctx.createBiquadFilter();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc2.type = 'sine';
      osc.frequency.setValueAtTime(192, now);
      osc.frequency.exponentialRampToValueAtTime(126, now + 0.65);
      osc2.frequency.setValueAtTime(308, now);
      osc2.frequency.exponentialRampToValueAtTime(210, now + 0.45);
      lp.type = 'lowpass';
      lp.frequency.value = 520;
      g.gain.setValueAtTime(0.024, now);
      g.gain.exponentialRampToValueAtTime(0.0005, now + 0.72);
      osc.connect(lp);
      osc2.connect(lp);
      lp.connect(g).connect(out);
      osc.start(now);
      osc2.start(now);
      osc.stop(now + 0.75);
      osc2.stop(now + 0.75);
    } else {
      // Deep distant forge-hammer thud
      const sub = ctx.createOscillator();
      const g = ctx.createGain();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(76, now);
      sub.frequency.exponentialRampToValueAtTime(32, now + 0.55);
      g.gain.setValueAtTime(0.032, now);
      g.gain.exponentialRampToValueAtTime(0.0005, now + 0.6);
      sub.connect(g).connect(out);
      sub.start(now);
      sub.stop(now + 0.62);
    }
  }

  /** Gritty Underhive Vox-Caster radio squelch + optional browser speech bark */
  public playVoxBark(
    houseId: HouseId,
    text: string,
    mood: 'normal' | 'alert' | 'triumph' | 'danger' = 'normal'
  ) {
    if (!this._enabled || !this._voxEnabled) return;
    const ctx = this.ensureContext();
    if (ctx) {
      const now = ctx.currentTime;
      const out = this.getOutputNode(ctx);

      // 1. Short vox static squelch burst (bandpass radio noise)
      const squelch = ctx.createBufferSource();
      squelch.buffer = this.getNoiseBuffer(ctx);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = mood === 'danger' ? 1650 : 2250;
      bp.Q.value = 3.2;
      const sGain = ctx.createGain();
      sGain.gain.setValueAtTime(0.001, now);
      sGain.gain.linearRampToValueAtTime(0.065, now + 0.015);
      sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.095);
      squelch.connect(bp).connect(sGain).connect(out);
      squelch.start(now, Math.random() * 0.4, 0.11);

      // 2. Tactical vox-caster chirp (two-tone comm blip pitched by mood)
      const tones =
        mood === 'triumph'
          ? [980, 1340]
          : mood === 'danger'
          ? [680, 480]
          : mood === 'alert'
          ? [1160, 880]
          : [1040, 1220];
      tones.forEach((freq, idx) => {
        const t = now + 0.035 + idx * 0.052;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'square';
        osc.frequency.setValueAtTime(freq, t);
        const filt = ctx.createBiquadFilter();
        filt.type = 'bandpass';
        filt.frequency.value = freq;
        filt.Q.value = 2.5;
        g.gain.setValueAtTime(0.032, t);
        g.gain.exponentialRampToValueAtTime(0.0008, t + 0.048);
        osc.connect(filt).connect(g).connect(out);
        osc.start(t);
        osc.stop(t + 0.055);
      });
    }

    // 3. Optional spoken Web Speech synthesis (opt-in toggle so OS voices never surprise users)
    if (
      this._spokenVoxEnabled &&
      typeof window !== 'undefined' &&
      'speechSynthesis' in window
    ) {
      try {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(text);
        const profile = HOUSE_VOICE_PROFILES[houseId] || { pitch: 0.95, rate: 1.02 };
        utter.pitch = profile.pitch;
        utter.rate = profile.rate;
        utter.volume = 0.72;
        window.speechSynthesis.speak(utter);
      } catch {
        // Gracefully ignore restricted TTS environments
      }
    }
  }

  /** Industrial Underhive warning klaxon on gang Bottle Out */
  public playBottleAlarm() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx);

    for (let i = 0; i < 2; i++) {
      const t = now + i * 0.28;
      const osc = ctx.createOscillator();
      const lp = ctx.createBiquadFilter();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(340, t);
      osc.frequency.linearRampToValueAtTime(245, t + 0.22);
      lp.type = 'lowpass';
      lp.frequency.value = 920;
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.11, t + 0.03);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
      osc.connect(lp).connect(g).connect(out);
      osc.start(t);
      osc.stop(t + 0.25);
    }
    this.vibrate([24, 50, 24]);
  }

  public playClick() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx);

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(560, now);
    osc.frequency.exponentialRampToValueAtTime(240, now + 0.045);
    gain.gain.setValueAtTime(0.075, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    osc.connect(gain).connect(out);
    osc.start(now);
    osc.stop(now + 0.055);
  }

  public playMove() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx);
    const noiseBuf = this.getNoiseBuffer(ctx);

    for (let i = 0; i < 3; i++) {
      const t = now + i * 0.095;
      // Heavy steel boot clunk
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(118 + i * 9, t);
      osc.frequency.exponentialRampToValueAtTime(48, t + 0.065);
      gain.gain.setValueAtTime(0.11, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
      osc.connect(gain).connect(out);
      osc.start(t);
      osc.stop(t + 0.075);

      // Subtle metallic grating grit
      const grit = ctx.createBufferSource();
      grit.buffer = noiseBuf;
      const filt = ctx.createBiquadFilter();
      filt.type = 'bandpass';
      filt.frequency.value = 1450 + i * 180;
      filt.Q.value = 2.4;
      const gGain = ctx.createGain();
      gGain.gain.setValueAtTime(0.032, t);
      gGain.gain.exponentialRampToValueAtTime(0.001, t + 0.038);
      grit.connect(filt).connect(gGain).connect(out);
      grit.start(t, (i * 0.17) % 0.7, 0.04);
    }
  }

  public playStandUp() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx);

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(175, now);
    osc.frequency.exponentialRampToValueAtTime(340, now + 0.11);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(gain).connect(out);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  public playReload() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx);

    // Mag release -> mag snap -> bolt rack
    const stages = [
      { delay: 0, startF: 680, endF: 360, dur: 0.04, vol: 0.085 },
      { delay: 0.11, startF: 440, endF: 820, dur: 0.055, vol: 0.11 },
      { delay: 0.21, startF: 1120, endF: 520, dur: 0.07, vol: 0.12 },
    ];
    for (const s of stages) {
      const t = now + s.delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(s.startF, t);
      osc.frequency.exponentialRampToValueAtTime(s.endF, t + s.dur);
      const filt = ctx.createBiquadFilter();
      filt.type = 'bandpass';
      filt.frequency.value = 1400;
      filt.Q.value = 2.0;
      gain.gain.setValueAtTime(s.vol, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + s.dur + 0.01);
      osc.connect(filt).connect(gain).connect(out);
      osc.start(t);
      osc.stop(t + s.dur + 0.015);
    }
    this.vibrate([10, 40, 12]);
  }

  public playOverwatch() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx);

    // Tactical twin lock-on chirp
    [740, 1110].forEach((freq, idx) => {
      const t = now + idx * 0.085;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.09, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
      osc.connect(gain).connect(out);
      osc.start(t);
      osc.stop(t + 0.13);
    });
    this.vibrate(12);
  }

  public playDoorHydraulic() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx);

    // Pneumatic steam hiss
    const hiss = ctx.createBufferSource();
    hiss.buffer = this.getNoiseBuffer(ctx);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1650, now);
    bp.frequency.exponentialRampToValueAtTime(520, now + 0.28);
    bp.Q.value = 2.2;
    const hGain = ctx.createGain();
    hGain.gain.setValueAtTime(0.11, now);
    hGain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    hiss.connect(bp).connect(hGain).connect(out);
    hiss.start(now, 0, 0.31);

    // Heavy bulkhead steel lock clank
    const clank = ctx.createOscillator();
    const cGain = ctx.createGain();
    clank.type = 'sawtooth';
    clank.frequency.setValueAtTime(130, now + 0.14);
    clank.frequency.exponentialRampToValueAtTime(46, now + 0.28);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 340;
    cGain.gain.setValueAtTime(0.14, now + 0.14);
    cGain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    clank.connect(lp).connect(cGain).connect(out);
    clank.start(now + 0.14);
    clank.stop(now + 0.31);
    this.vibrate(15);
  }

  public playTurnHorn(isPlayer: boolean) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx);

    const freqs = isPlayer ? [220, 329.63] : [185, 138.59];
    freqs.forEach((freq, idx) => {
      const t = now + idx * 0.08;
      const osc = ctx.createOscillator();
      const lp = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      lp.type = 'lowpass';
      lp.frequency.value = isPlayer ? 920 : 620;
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.085, t + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.34);
      osc.connect(lp).connect(gain).connect(out);
      osc.start(t);
      osc.stop(t + 0.36);
    });
  }

  public playRicochet() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx);

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(2200, now);
    osc.frequency.exponentialRampToValueAtTime(720, now + 0.14);
    gain.gain.setValueAtTime(0.085, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    osc.connect(gain).connect(out);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  public playDiceClatter() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx);
    const taps = [0, 0.042, 0.09, 0.138, 0.185];
    taps.forEach((delay, idx) => {
      const t = now + delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(900 + (idx % 3) * 260, t);
      osc.frequency.exponentialRampToValueAtTime(320, t + 0.026);
      gain.gain.setValueAtTime(0.055 * (1 - idx * 0.12), t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.03);
      osc.connect(gain).connect(out);
      osc.start(t);
      osc.stop(t + 0.034);
    });
  }

  /** `burst` is how many shots to sound and the seconds between them, to match what is seen. */
  public playWeapon(type: string, burst?: { rounds: number; interval: number } | null) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx);
    const noiseBuf = this.getNoiseBuffer(ctx);

    if (type === 'las' && burst && burst.rounds > 1) {
      // One snap for every beam
      for (let r = 0; r < burst.rounds; r++) window.setTimeout(() => this.playWeapon('las'), r * burst.interval * 1000);
      return;
    }

    if (type === 'plasma') {
      // Superheated plasma charge-up + heavy ionized blast
      const charge = ctx.createOscillator();
      const cGain = ctx.createGain();
      charge.type = 'sawtooth';
      charge.frequency.setValueAtTime(380, now);
      charge.frequency.exponentialRampToValueAtTime(1180, now + 0.065);
      charge.frequency.exponentialRampToValueAtTime(95, now + 0.3);
      cGain.gain.setValueAtTime(0.11, now);
      cGain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
      charge.connect(cGain).connect(out);
      charge.start(now);
      charge.stop(now + 0.33);

      const sub = ctx.createOscillator();
      const sGain = ctx.createGain();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(140, now + 0.05);
      sub.frequency.exponentialRampToValueAtTime(36, now + 0.28);
      sGain.gain.setValueAtTime(0.18, now + 0.05);
      sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.29);
      sub.connect(sGain).connect(out);
      sub.start(now + 0.05);
      sub.stop(now + 0.3);

      this.vibrate(18);
      return;
    }

    if (type === 'las' || type === 'sniper') {
      // Crisp high-voltage las-snap or supersonic sniper crack
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type === 'sniper' ? 'sawtooth' : 'square';
      osc.frequency.setValueAtTime(type === 'sniper' ? 2100 : 1520, now);
      osc.frequency.exponentialRampToValueAtTime(type === 'sniper' ? 180 : 260, now + 0.14);
      gain.gain.setValueAtTime(0.125, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
      osc.connect(gain).connect(out);
      osc.start(now);
      osc.stop(now + 0.16);

      const crack = ctx.createBufferSource();
      crack.buffer = noiseBuf;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = type === 'sniper' ? 1600 : 2400;
      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(type === 'sniper' ? 0.16 : 0.09, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + (type === 'sniper' ? 0.14 : 0.08));
      crack.connect(hp).connect(nGain).connect(out);
      crack.start(now, 0, 0.15);

      this.vibrate(type === 'sniper' ? 14 : 8);
      return;
    }

    if (type === 'blade' || type === 'heavyaxe') {
      // Chainsword rev + heavy metallic slash clang
      const osc = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc2.type = 'square';
      osc.frequency.setValueAtTime(type === 'heavyaxe' ? 150 : 300, now);
      osc.frequency.linearRampToValueAtTime(type === 'heavyaxe' ? 275 : 640, now + 0.085);
      osc.frequency.exponentialRampToValueAtTime(75, now + 0.25);
      osc2.frequency.setValueAtTime(type === 'heavyaxe' ? 92 : 185, now);
      osc2.frequency.exponentialRampToValueAtTime(55, now + 0.25);
      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
      osc.connect(gain);
      osc2.connect(gain);
      gain.connect(out);
      osc.start(now);
      osc2.start(now);
      osc.stop(now + 0.27);
      osc2.stop(now + 0.27);

      // Metallic bite ring
      const bite = ctx.createOscillator();
      const bGain = ctx.createGain();
      bite.type = 'triangle';
      bite.frequency.setValueAtTime(type === 'heavyaxe' ? 980 : 1560, now + 0.07);
      bite.frequency.exponentialRampToValueAtTime(420, now + 0.2);
      bGain.gain.setValueAtTime(0.08, now + 0.07);
      bGain.gain.exponentialRampToValueAtTime(0.001, now + 0.21);
      bite.connect(bGain).connect(out);
      bite.start(now + 0.07);
      bite.stop(now + 0.22);

      this.vibrate(14);
      return;
    }

    if (type === 'flamer' || type === 'web') {
      // Surging bandpass noise whoosh (flamer roar or pressurized web hiss)
      const dur = type === 'flamer' ? 0.38 : 0.25;
      const noise = ctx.createBufferSource();
      noise.buffer = noiseBuf;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.Q.value = type === 'flamer' ? 1.3 : 3.4;
      filter.frequency.setValueAtTime(type === 'flamer' ? 380 : 2300, now);
      filter.frequency.exponentialRampToValueAtTime(type === 'flamer' ? 1220 : 760, now + dur);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.01, now);
      gain.gain.linearRampToValueAtTime(0.22, now + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
      noise.connect(filter).connect(gain).connect(out);
      noise.start(now, 0, dur + 0.02);

      this.vibrate(type === 'flamer' ? [12, 16, 12] : 10);
      return;
    }

    // Layered Ballistic Volley (bolter / shotgun / stub / autogun)
    const isHeavy = type === 'shotgun' || type === 'bolter';
    const rounds = burst?.rounds ?? (type === 'shotgun' ? 1 : 2);
    const spacing = burst?.interval ?? (type === 'bolter' ? 0.085 : 0.068);
    // Long bursts overlap, so each shot is a little quieter
    const level = Math.min(1, Math.sqrt(3 / rounds));
    for (let r = 0; r < rounds; r++) {
      const t = now + r * spacing;
      const noise = ctx.createBufferSource();
      noise.buffer = noiseBuf;

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(isHeavy ? 1050 : 1850, t);
      filter.frequency.exponentialRampToValueAtTime(320, t + 0.15);

      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime((isHeavy ? 0.21 : 0.15) * level, t);
      nGain.gain.exponentialRampToValueAtTime(0.001, t + (isHeavy ? 0.17 : 0.11));
      noise.connect(filter).connect(nGain).connect(out);
      noise.start(t, (r * 0.23) % 0.6, 0.18);

      // Punchy low-end breech thump
      const thump = ctx.createOscillator();
      const tGain = ctx.createGain();
      thump.type = 'sine';
      thump.frequency.setValueAtTime(isHeavy ? 165 : 210, t);
      thump.frequency.exponentialRampToValueAtTime(42, t + 0.11);
      tGain.gain.setValueAtTime((isHeavy ? 0.18 : 0.1) * level, t);
      tGain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
      thump.connect(tGain).connect(out);
      thump.start(t);
      thump.stop(t + 0.13);
    }
    this.vibrate(isHeavy ? 14 : 9);
  }

  public playHit(ooa = false) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx);

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(ooa ? 165 : 255, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + (ooa ? 0.38 : 0.15));
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = ooa ? 540 : 820;
    gain.gain.setValueAtTime(ooa ? 0.2 : 0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (ooa ? 0.4 : 0.16));
    osc.connect(lp).connect(gain).connect(out);
    osc.start(now);
    osc.stop(now + (ooa ? 0.42 : 0.17));

    if (ooa) {
      // Dramatic low sub-drop impact on Out-Of-Action takedown
      const sub = ctx.createOscillator();
      const sGain = ctx.createGain();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(95, now);
      sub.frequency.exponentialRampToValueAtTime(28, now + 0.42);
      sGain.gain.setValueAtTime(0.24, now);
      sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.44);
      sub.connect(sGain).connect(out);
      sub.start(now);
      sub.stop(now + 0.45);
      this.vibrate([18, 28, 42]);
    } else {
      this.vibrate(14);
    }
  }

  /** Deep bullet-time sub-bass impact drop + low heartbeat pulse on Out-Of-Action kills */
  public playSlowMoKill() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx);

    // 1. Deep cinematic bass drop (120Hz -> 24Hz)
    const drop = ctx.createOscillator();
    const dGain = ctx.createGain();
    drop.type = 'sine';
    drop.frequency.setValueAtTime(120, now);
    drop.frequency.exponentialRampToValueAtTime(24, now + 0.68);
    dGain.gain.setValueAtTime(0.3, now);
    dGain.gain.exponentialRampToValueAtTime(0.001, now + 0.74);
    drop.connect(dGain).connect(out);
    drop.start(now);
    drop.stop(now + 0.76);

    // 2. Metallic anvil impact overtone
    const clang = ctx.createOscillator();
    const cFilter = ctx.createBiquadFilter();
    const cGain = ctx.createGain();
    clang.type = 'triangle';
    clang.frequency.setValueAtTime(520, now);
    clang.frequency.exponentialRampToValueAtTime(140, now + 0.24);
    cFilter.type = 'bandpass';
    cFilter.frequency.value = 680;
    cFilter.Q.value = 3.2;
    cGain.gain.setValueAtTime(0.14, now);
    cGain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    clang.connect(cFilter).connect(cGain).connect(out);
    clang.start(now);
    clang.stop(now + 0.3);

    // 3. Muffled slow-mo second thump at +0.34s
    const beat = ctx.createOscillator();
    const bGain = ctx.createGain();
    beat.type = 'sine';
    beat.frequency.setValueAtTime(64, now + 0.34);
    beat.frequency.exponentialRampToValueAtTime(30, now + 0.62);
    bGain.gain.setValueAtTime(0.001, now);
    bGain.gain.setValueAtTime(0.16, now + 0.34);
    bGain.gain.exponentialRampToValueAtTime(0.001, now + 0.66);
    beat.connect(bGain).connect(out);
    beat.start(now + 0.33);
    beat.stop(now + 0.68);
    this.vibrate([24, 34, 52]);
  }

  /** Crisp high-impact metallic sting for Critical hits and heavy blasts */
  public playCritSting() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx);

    [440, 659.25].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = idx === 0 ? 'sawtooth' : 'triangle';
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 1600;
      osc.frequency.setValueAtTime(freq, now + idx * 0.035);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.72, now + 0.22);
      gain.gain.setValueAtTime(0.085, now + idx * 0.035);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      osc.connect(lp).connect(gain).connect(out);
      osc.start(now + idx * 0.035);
      osc.stop(now + 0.26);
    });
    this.vibrate([12, 16, 22]);
  }

  /** Industrial hive warhorn fanfare for Round Start & Priority roll winners */
  public playPriorityFanfare(playerWon: boolean) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx);
    const freqs = playerWon ? [130.81, 196.0, 261.63] : [116.54, 155.56, 174.61];
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const lp = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(520, now);
      lp.frequency.linearRampToValueAtTime(980, now + 0.16);
      lp.frequency.exponentialRampToValueAtTime(340, now + 0.56);
      osc.frequency.setValueAtTime(f, now + idx * 0.04);
      gain.gain.setValueAtTime(0.001, now + idx * 0.04);
      gain.gain.linearRampToValueAtTime(0.065, now + idx * 0.04 + 0.08);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.58);
      osc.connect(lp).connect(gain).connect(out);
      osc.start(now + idx * 0.04);
      osc.stop(now + 0.6);
    });
  }

  public playVictory() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx);
    const notes = [261.63, 329.63, 392.0, 523.25];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const t = now + i * 0.1;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.11, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
      osc.connect(gain).connect(out);
      osc.start(t);
      osc.stop(t + 0.44);
    });
    this.vibrate([14, 30, 18, 30, 35]);
  }

  public playDefeat() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx);
    const notes = [246.94, 220.0, 196.0, 146.83];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const lp = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      const t = now + i * 0.14;
      osc.frequency.setValueAtTime(freq, t);
      lp.type = 'lowpass';
      lp.frequency.value = 540;
      gain.gain.setValueAtTime(0.085, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.46);
      osc.connect(lp).connect(gain).connect(out);
      osc.start(t);
      osc.stop(t + 0.48);
    });
    this.vibrate([25, 45, 40]);
  }
}

export const soundFX = new UnderhiveAudio();
