// Arcane Poker — Experimental Dynamic Menu Ambience Layer (Goal 06.2)
// Adds subtle, sporadic, non-repetitive physical & chamber one-shots on top of the
// preserved `ambient_menu.ogg` bed. Strictly non-promoted (experimental A/B in Audio Lab
// until human approval). Zero gameplay RNG impact, max concurrency = 1, zero timer/node leaks.

export interface DynamicAmbientDetail {
  id: string;
  label: string;
  description: string;
  file_url: string;
  weight: number;
  gain: number;
  duration_sec: number;
}

export interface DynamicAmbientManifest {
  version: string;
  promoted_to_production: boolean;
  base_bed_preserved: string;
  notes: string;
  default_min_interval_ms: number;
  default_max_interval_ms: number;
  audition_min_interval_ms: number;
  audition_max_interval_ms: number;
  max_concurrent_details: number;
  details: DynamicAmbientDetail[];
}

export interface DynamicAmbientOptions {
  minIntervalMs?: number;
  maxIntervalMs?: number;
  volume?: number;
  muted?: boolean;
  onDetailTriggered?: (detail: DynamicAmbientDetail) => void;
}

export class DynamicAmbientLayer {
  private ctx: AudioContext | null = null;
  private manifest: DynamicAmbientManifest | null = null;
  private bufferCache = new Map<string, AudioBuffer>();
  private running = false;
  private timerId: number | null = null;
  private activeSource: AudioBufferSourceNode | null = null;
  private activeGain: GainNode | null = null;
  private activePanner: StereoPannerNode | null = null;
  private lastPlayedIndex = -1;
  private volume = 0.34;
  private muted = false;
  private minIntervalMs = 3500;
  private maxIntervalMs = 7500;
  private onDetailTriggered?: (detail: DynamicAmbientDetail) => void;

  public isRunning(): boolean {
    return this.running;
  }

  public getActiveCount(): number {
    return this.activeSource ? 1 : 0;
  }

  public getManifest(): DynamicAmbientManifest | null {
    return this.manifest;
  }

  public setVolume(volume: number, muted = false): void {
    this.volume = Math.max(0, Math.min(1, volume));
    this.muted = muted;
    if (this.activeGain && this.ctx) {
      const target = this.muted ? 0 : this.volume * 0.72;
      this.activeGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.05);
    }
  }

  public async loadManifest(url = '/audio-review/dynamic_menu/dynamic_menu_manifest.json'): Promise<DynamicAmbientManifest> {
    if (this.manifest) return this.manifest;
    const res = await fetch(url);
    if (!res.ok) {
      throw new Error(`Falha ao carregar manifesto dinamico (${res.status})`);
    }
    this.manifest = (await res.json()) as DynamicAmbientManifest;
    return this.manifest;
  }

  public async start(ctx: AudioContext, opts: DynamicAmbientOptions = {}): Promise<void> {
    this.stop();
    this.ctx = ctx;
    const manifest = await this.loadManifest();
    this.volume = opts.volume ?? this.volume;
    this.muted = opts.muted ?? this.muted;
    this.minIntervalMs = opts.minIntervalMs ?? manifest.audition_min_interval_ms ?? 3500;
    this.maxIntervalMs = opts.maxIntervalMs ?? manifest.audition_max_interval_ms ?? 7500;
    this.onDetailTriggered = opts.onDetailTriggered;
    this.running = true;
    // Schedule first organic detail shortly after enabling so A/B difference is audible quickly
    this.scheduleNext(1400, 2600);
  }

  public stop(): void {
    this.running = false;
    if (this.timerId !== null) {
      window.clearTimeout(this.timerId);
      this.timerId = null;
    }
    this.stopActiveVoice();
  }

  public async triggerNow(ctx: AudioContext, detailId?: string): Promise<DynamicAmbientDetail | null> {
    this.ctx = ctx;
    const manifest = await this.loadManifest();
    if (!manifest.details.length) return null;
    const chosen = detailId
      ? manifest.details.find((d) => d.id === detailId) || manifest.details[0]
      : this.pickNextDetail(manifest.details);
    await this.playDetail(chosen);
    return chosen;
  }

  private stopActiveVoice(): void {
    if (this.activeSource) {
      try {
        this.activeSource.onended = null;
        this.activeSource.stop();
        this.activeSource.disconnect();
      } catch {
        // already stopped
      }
      this.activeSource = null;
    }
    if (this.activePanner) {
      try {
        this.activePanner.disconnect();
      } catch {
        // ignore
      }
      this.activePanner = null;
    }
    if (this.activeGain) {
      try {
        this.activeGain.disconnect();
      } catch {
        // ignore
      }
      this.activeGain = null;
    }
  }

  private scheduleNext(overrideMin?: number, overrideMax?: number): void {
    if (!this.running) return;
    if (this.timerId !== null) {
      window.clearTimeout(this.timerId);
    }
    const lo = overrideMin ?? this.minIntervalMs;
    const hi = Math.max(lo + 250, overrideMax ?? this.maxIntervalMs);
    const waitMs = Math.round(lo + Math.random() * (hi - lo));
    this.timerId = window.setTimeout(() => {
      this.timerId = null;
      if (!this.running || !this.manifest || !this.ctx) return;
      if (this.activeSource) {
        // Enforce max concurrency = 1 strictly
        this.scheduleNext(1200, 2200);
        return;
      }
      const next = this.pickNextDetail(this.manifest.details);
      void this.playDetail(next).finally(() => {
        if (this.running) this.scheduleNext();
      });
    }, waitMs);
  }

  private pickNextDetail(details: DynamicAmbientDetail[]): DynamicAmbientDetail {
    if (details.length === 1) {
      this.lastPlayedIndex = 0;
      return details[0];
    }
    const candidates = details.map((d, i) => ({
      detail: d,
      index: i,
      weight: i === this.lastPlayedIndex ? 0 : Math.max(0.1, d.weight),
    }));
    const total = candidates.reduce((acc, c) => acc + c.weight, 0);
    let r = Math.random() * total;
    for (const c of candidates) {
      r -= c.weight;
      if (r <= 0) {
        this.lastPlayedIndex = c.index;
        return c.detail;
      }
    }
    this.lastPlayedIndex = 0;
    return details[0];
  }

  private async loadBuffer(url: string): Promise<AudioBuffer> {
    const cached = this.bufferCache.get(url);
    if (cached) return cached;
    if (!this.ctx) throw new Error('AudioContext ausente');
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status} ao carregar ${url}`);
    const arr = await res.arrayBuffer();
    const decoded = await this.ctx.decodeAudioData(arr);
    this.bufferCache.set(url, decoded);
    return decoded;
  }

  private async playDetail(detail: DynamicAmbientDetail): Promise<void> {
    if (!this.ctx) return;
    if (this.ctx.state === 'suspended') {
      await this.ctx.resume().catch(() => {});
    }
    const buf = await this.loadBuffer(detail.file_url);
    if (!this.ctx) return;

    // Enforce max concurrency = 1
    this.stopActiveVoice();

    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = 0.95 + Math.random() * 0.10;

    const gain = this.ctx.createGain();
    const effective = this.muted ? 0 : this.volume * detail.gain * 0.85;
    gain.gain.value = effective;

    if (typeof this.ctx.createStereoPanner === 'function') {
      const panner = this.ctx.createStereoPanner();
      panner.pan.value = (Math.random() - 0.5) * 0.7;
      src.connect(panner);
      panner.connect(gain);
      this.activePanner = panner;
    } else {
      src.connect(gain);
    }
    gain.connect(this.ctx.destination);

    this.activeSource = src;
    this.activeGain = gain;
    src.onended = () => {
      if (this.activeSource === src) {
        this.stopActiveVoice();
      }
    };
    this.onDetailTriggered?.(detail);
    src.start();
  }
}
