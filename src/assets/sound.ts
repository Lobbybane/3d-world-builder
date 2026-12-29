/**
 * All the sound of the game, made on the spot from oscillators and filtered noise.
 *
 * Adapted from `src/audio/engine.ts` of City Builder by Adrian Eyre and contributors, used under
 * the MIT licence (public/models/LICENSE-city-builder-code.txt).
 *
 * Browsers allow sound only after the player has done something, so everything here is silent
 * until `unlock()`.
 */
export type Effect = 'click' | 'build' | 'zone' | 'bulldoze' | 'notify' | 'error' | 'shutter' | 'water' | 'plant';

/** Background sounds, each from 0 to 1. */
export interface Ambience {
  birds: number;
  crickets: number;
  hum: number;
  traffic: number;
  rain: number;
  wind: number;
  fire: number;
}

export interface Volumes {
  effects: number;
  background: number;
}

/** Loudness of each background sound at 1, so that even a big city stays a quiet backdrop. */
const PEAK: Record<keyof Ambience, number> = { birds: 0.3, crickets: 0.05, hum: 0.2, traffic: 0.17, rain: 0.2, wind: 0.13, fire: 0 };
const STORE = 'city-sound';
const SILENCE = 0.0001;
/** The same effect is not repeated within this many seconds. */
const GAP = 0.06;

function saved(): Volumes {
  try {
    const v = JSON.parse(localStorage.getItem(STORE) ?? '') as Partial<Volumes>;
    const level = (n: unknown, otherwise: number): number => (typeof n === 'number' && n >= 0 && n <= 1 ? n : otherwise);
    return { effects: level(v.effects, 0.7), background: level(v.background, 0.6) };
  } catch {
    return { effects: 0.7, background: 0.6 };
  }
}

export class Sound {
  volumes: Volumes = saved();
  private context: AudioContext | null = null;
  private effects!: GainNode;
  private background!: GainNode;
  private noise!: AudioBuffer;
  private readonly beds = new Map<keyof Ambience, GainNode>();
  private mix: Ambience = { birds: 0, crickets: 0, hum: 0, traffic: 0, rain: 0, wind: 0, fire: 0 };
  private readonly last = new Map<Effect, number>();
  private nextBird = 0;
  private nextCrackle = 0;

  constructor() {
    const unlock = (): void => this.unlock();
    window.addEventListener('pointerdown', unlock, { capture: true });
    window.addEventListener('keydown', unlock, { capture: true });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) void this.context?.suspend().catch(() => undefined);
      else this.unlock(false);
    });
  }

  get playing(): boolean {
    return this.context?.state === 'running';
  }

  private unlock(create = true): void {
    if (!this.context && create) {
      try {
        this.context = new AudioContext();
      } catch {
        return;
      }
      const master = this.context.createDynamicsCompressor();
      master.connect(this.context.destination);
      this.effects = this.gain(this.volumes.effects, master);
      this.background = this.gain(this.volumes.background, master);
      this.noise = this.context.createBuffer(1, this.context.sampleRate * 2, this.context.sampleRate);
      const data = this.noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      this.startBeds(this.context);
    }
    if (this.context && this.context.state !== 'running' && !document.hidden) void this.context.resume().catch(() => undefined);
  }

  setVolumes(change: Partial<Volumes>): void {
    this.volumes = { ...this.volumes, ...change };
    try {
      localStorage.setItem(STORE, JSON.stringify(this.volumes));
    } catch {
      // Storage is off: the choice lasts until the page closes.
    }
    if (!this.context) return;
    this.glide(this.effects.gain, this.volumes.effects, 0.03);
    this.glide(this.background.gain, this.volumes.background, 0.03);
  }

  play(effect: Effect): void {
    const context = this.context;
    if (!context || context.state !== 'running' || this.volumes.effects === 0) return;
    const t = context.currentTime;
    if (t - (this.last.get(effect) ?? -1) < GAP) return;
    this.last.set(effect, t);
    const bus = this.effects;
    switch (effect) {
      case 'click':
        return this.tone(bus, t, 0.05, 0.08, 'sine', 1400, 1100);
      case 'build':
        this.tone(bus, t, 0.16, 0.18, 'triangle', 240, 120);
        this.burst(bus, t, 0.09, 0.12, 'lowpass', 1200, 400);
        return this.tone(bus, t + 0.07, 0.12, 0.08, 'sine', 660, 640);
      case 'zone':
        this.tone(bus, t, 0.18, 0.09, 'sine', 520, 780);
        return this.tone(bus, t + 0.02, 0.16, 0.04, 'triangle', 1040, 1560);
      case 'bulldoze':
        this.burst(bus, t, 0.4, 0.22, 'lowpass', 900, 150);
        return this.tone(bus, t, 0.35, 0.1, 'sawtooth', 90, 45, 400);
      case 'notify':
        this.tone(bus, t, 0.45, 0.1, 'sine', 880, 880);
        return this.tone(bus, t + 0.13, 0.55, 0.09, 'sine', 1320, 1320);
      case 'error':
        this.tone(bus, t, 0.1, 0.07, 'square', 196, 185, 900);
        return this.tone(bus, t + 0.12, 0.14, 0.07, 'square', 147, 139, 900);
      case 'shutter':
        this.burst(bus, t, 0.05, 0.2, 'highpass', 2600, 1800);
        return this.burst(bus, t + 0.09, 0.07, 0.16, 'bandpass', 2000, 1200);
      case 'water':
        this.burst(bus, t, 0.22, 0.1, 'bandpass', 700, 1500);
        return this.tone(bus, t + 0.03, 0.12, 0.07, 'sine', 420, 760);
      case 'plant':
        this.burst(bus, t, 0.1, 0.09, 'bandpass', 2600, 1500);
        return this.tone(bus, t, 0.09, 0.07, 'sine', 330, 440);
    }
  }

  /** Fades the background towards a new mix, and lets birds and fires add their next note. */
  setAmbience(mix: Ambience): void {
    this.mix = mix;
    const context = this.context;
    if (!context || context.state !== 'running') return;
    for (const [key, bed] of this.beds) this.glide(bed.gain, Math.min(1, Math.max(0, mix[key])) * PEAK[key], 1.1);
    const t = context.currentTime;
    if (mix.birds > 0.02 && t > this.nextBird) {
      this.nextBird = t + 0.6 + Math.random() * (3.6 - 2.2 * Math.min(1, mix.birds));
      this.chirp(t);
    }
    for (let k = 0; mix.fire > 0.02 && this.nextCrackle < t + 0.25 && k < 8; k++) {
      this.nextCrackle = Math.max(t, this.nextCrackle) + 0.03 + Math.random() * (0.26 - 0.18 * Math.min(1, mix.fire));
      this.crackle(this.nextCrackle, Math.min(1, mix.fire));
    }
  }

  get ambience(): Ambience {
    return this.mix;
  }

  private startBeds(context: AudioContext): void {
    const bed = (key: keyof Ambience): GainNode => {
      const g = this.gain(0, this.background);
      this.beds.set(key, g);
      return g;
    };
    const hiss = (into: AudioNode, type: BiquadFilterType, frequency: number, q: number): BiquadFilterNode => {
      const source = context.createBufferSource();
      source.buffer = this.noise;
      source.loop = true;
      const f = this.filter(type, frequency, q);
      source.connect(f).connect(into);
      source.start(0, Math.random() * 2);
      return f;
    };
    const sway = (rate: number, depth: number, param: AudioParam): void => {
      const osc = context.createOscillator();
      osc.frequency.value = rate;
      const amount = context.createGain();
      amount.gain.value = depth;
      osc.connect(amount).connect(param);
      osc.start();
    };
    // A deep hum with a faint drone in it.
    const hum = bed('hum');
    hiss(hum, 'lowpass', 160, 0.8);
    const drone = context.createOscillator();
    drone.frequency.value = 55;
    drone.connect(this.gain(0.08, hum));
    drone.start();
    // Noise whose middle drifts, like cars going past.
    sway(0.09, 180, hiss(bed('traffic'), 'bandpass', 420, 0.6).frequency);
    // A soft patter over a lower rush.
    const rain = bed('rain');
    hiss(this.gain(0.5, rain), 'highpass', 3200, 0.4);
    hiss(rain, 'bandpass', 900, 0.4);
    sway(0.05, 170, hiss(bed('wind'), 'bandpass', 380, 1.6).frequency);
    // Crickets: a high note chopped into trills.
    const crickets = bed('crickets');
    const trill = this.gain(0, crickets);
    sway(17, 0.5, trill.gain);
    const phrase = this.gain(0.4, trill);
    sway(0.7, 0.5, phrase.gain);
    const note = context.createOscillator();
    note.frequency.value = 4300;
    note.connect(phrase);
    note.start();
    bed('birds');
  }

  /** Two to five quick rising whistles. */
  private chirp(now: number): void {
    const pan = this.context!.createStereoPanner();
    pan.pan.value = Math.random() * 1.6 - 0.8;
    pan.connect(this.beds.get('birds')!);
    const base = 2200 + Math.random() * 1600;
    let t = now + 0.02;
    for (let n = 2 + Math.floor(Math.random() * 4); n > 0; n--) {
      const from = base * (0.9 + Math.random() * 0.2);
      const length = 0.05 + Math.random() * 0.07;
      this.tone(pan, t, length, 0.5, 'sine', from, from * (1.2 + Math.random() * 0.4));
      t += length + 0.02 + Math.random() * 0.08;
    }
    setTimeout(() => pan.disconnect(), 3000);
  }

  private crackle(t: number, level: number): void {
    const bus = this.background;
    if (Math.random() < 0.18) {
      this.burst(bus, t, 0.05, 0.22 * level, 'highpass', 2600, 1400);
      this.tone(bus, t, 0.07, 0.08 * level, 'triangle', 200, 90, 900);
    } else this.burst(bus, t, 0.02 + Math.random() * 0.03, 0.1 * level, 'bandpass', 3500 + Math.random() * 2500, 1800);
    if (Math.random() < 0.12) this.burst(bus, t, 0.9, 0.12 * level, 'lowpass', 320, 180);
  }

  private gain(value: number, into: AudioNode): GainNode {
    const node = this.context!.createGain();
    node.gain.value = value;
    node.connect(into);
    return node;
  }

  private filter(type: BiquadFilterType, frequency: number, q: number): BiquadFilterNode {
    const node = this.context!.createBiquadFilter();
    node.type = type;
    node.frequency.value = frequency;
    node.Q.value = q;
    return node;
  }

  private glide(param: AudioParam, value: number, fade: number): void {
    const t = this.context!.currentTime;
    param.cancelScheduledValues(t);
    param.setValueAtTime(param.value, t);
    param.setTargetAtTime(value, t, fade);
  }

  private envelope(into: AudioNode, t: number, length: number, peak: number): GainNode {
    const env = this.gain(0, into);
    env.gain.setValueAtTime(SILENCE, t);
    env.gain.linearRampToValueAtTime(peak, t + Math.min(0.01, length / 4));
    env.gain.exponentialRampToValueAtTime(SILENCE, t + length);
    return env;
  }

  private tone(into: AudioNode, t: number, length: number, peak: number, type: OscillatorType, from: number, to: number, soften?: number): void {
    const env = this.envelope(into, t, length, peak);
    const osc = this.context!.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(from, t);
    if (to !== from) osc.frequency.exponentialRampToValueAtTime(to, t + length);
    if (soften) osc.connect(this.filter('lowpass', soften, 0.7)).connect(env);
    else osc.connect(env);
    osc.onended = () => env.disconnect();
    osc.start(t);
    osc.stop(t + length + 0.05);
  }

  private burst(into: AudioNode, t: number, length: number, peak: number, type: BiquadFilterType, from: number, to: number): void {
    const env = this.envelope(into, t, length, peak);
    const f = this.filter(type, from, 0.8);
    f.frequency.setValueAtTime(from, t);
    f.frequency.exponentialRampToValueAtTime(to, t + length);
    const source = this.context!.createBufferSource();
    source.buffer = this.noise;
    source.connect(f).connect(env);
    source.onended = () => env.disconnect();
    source.start(t, Math.random());
    source.stop(t + length + 0.05);
  }
}
