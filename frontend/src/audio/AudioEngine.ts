// Arcane Poker — Web Audio Engine (Pixel Arcano Clean v0.6)
// Preloaded offline OGG sound bank, priority voice stealing, dual-bus compressor + limiter,
// crossfaded multi-domain ambiences & optional music bed, non-blocking playback, zero memory leaks.

export type AudioCueId =
  | 'card_deal_1'
  | 'card_deal_2'
  | 'card_deal_3'
  | 'card_deal_4'
  | 'card_flip'
  | 'card_flip_2'
  | 'card_move'
  | 'card_reveal_major'
  | 'card_shuffle'
  | 'sealed_unseal'
  | 'pass_check'
  | 'pass_check_2'
  | 'turn_yours'
  | 'turn_opponent'
  | 'phase_revelacao'
  | 'phase_convergencia'
  | 'phase_ascensao'
  | 'phase_turn'
  | 'phase_river'
  | 'concentrate_cast'
  | 'arcana_gain'
  | 'arcana_spend'
  | 'focus_gain'
  | 'pact_recovery'
  | 'power_transmutacao'
  | 'power_escolha_arcana'
  | 'power_reescrever_destino'
  | 'power_eco_do_passado'
  | 'power_investida_arcana'
  | 'power_pacto_arcano'
  | 'power_transposicao_arcana'
  | 'power_olho_arcano'
  | 'power_pressagio'
  | 'power_oraculo'
  | 'power_catalisador'
  | 'power_marca_do_destino'
  | 'power_escudo_arcano'
  | 'power_ancora'
  | 'power_desorientar'
  | 'power_silencio'
  | 'power_silencio_expire'
  | 'power_espelho'
  | 'power_dissipacao'
  | 'reaction_alert'
  | 'reaction_block_shield'
  | 'reaction_block_anchor'
  | 'showdown_reveal'
  | 'showdown_win'
  | 'showdown_lose'
  | 'showdown_tie'
  | 'guardian_intro'
  | 'guardian_bastiao'
  | 'guardian_lente'
  | 'guardian_sacrificio'
  | 'guardian_ampulheta'
  | 'guardian_fenda'
  | 'guardian_tear'
  | 'ui_click'
  | 'ui_click_2'
  | 'ui_hover'
  | 'ui_select'
  | 'ui_cancel'
  | 'grimoire_open'
  | 'grimoire_swap'
  | 'private_choice_open'
  | 'private_choice_confirm'
  | 'map_node_select'
  | 'map_node_select_2'
  | 'map_travel'
  | 'event_enter'
  | 'event_choose'
  | 'merchant_enter'
  | 'merchant_buy'
  | 'merchant_sell'
  | 'sanctuary_heal'
  | 'reward_claim'
  | 'fragments_gain'
  | 'artifact_equip'
  | 'upgrade_forge'
  | 'wager_seal'
  | 'act_transition'
  | 'journey_victory'
  | 'journey_voluntary_end'
  | 'journey_defeat'
  | 'ambient_menu'
  | 'ambient_emerald'
  | 'ambient_arcane_table'
  | 'ambient_amber'
  | 'ambient_amethyst'
  | 'music_exploration'
  | 'music_duel';

export type AudioSceneId = 'menu' | 'emerald' | 'amber' | 'amethyst' | 'silent';
export type AudioContextMode = 'exploration' | 'duel' | 'none';

export interface AudioConfig {
  masterVolume: number; // 0..1
  sfxVolume: number; // 0..1
  ambientVolume: number; // 0..1
  musicVolume: number; // 0..1
  muted: boolean;
}

export interface PlayOptions {
  volume?: number; // multiplier 0..1.35
  pitch?: number; // base playbackRate (default 1.0)
  pitchJitter?: number; // +/- random playbackRate (e.g. 0.04)
  pan?: number; // -1 left .. +1 right
  delayMs?: number; // schedule offset in ms
  throttleMs?: number; // minimum interval between identical cues
}

interface ManifestEntry {
  id?: AudioCueId;
  cue?: AudioCueId;
  file: string;
  duration_sec?: number;
  duration_s?: number;
  category?: string;
  loop?: boolean;
  bus?: 'sfx' | 'ambient' | 'music';
}

interface ActiveSfxVoice {
  cue: AudioCueId;
  source: AudioBufferSourceNode;
  gainNode: GainNode;
  priority: number;
  startedAt: number;
}

interface LoopDeck {
  cue: AudioCueId;
  source: AudioBufferSourceNode;
  gainNode: GainNode;
  bus: 'ambient' | 'music';
}

const LOCAL_STORAGE_KEY = 'arcane_poker_audio_v050';
const MAX_CONCURRENT_SFX = 16;

const DEFAULT_CONFIG: AudioConfig = {
  masterVolume: 0.85,
  sfxVolume: 0.9,
  ambientVolume: 0.35,
  musicVolume: 0.28,
  muted: false,
};

const CORE_PRELOAD_CUES: AudioCueId[] = [
  'card_deal_1',
  'card_deal_2',
  'card_deal_3',
  'card_deal_4',
  'card_flip',
  'card_flip_2',
  'card_move',
  'card_reveal_major',
  'card_shuffle',
  'sealed_unseal',
  'pass_check',
  'pass_check_2',
  'ui_click',
  'ui_click_2',
  'ui_select',
  'ui_cancel',
  'turn_yours',
  'turn_opponent',
  'phase_revelacao',
  'phase_convergencia',
  'phase_ascensao',
  'phase_turn',
  'phase_river',
  'concentrate_cast',
  'arcana_gain',
  'arcana_spend',
  'focus_gain',
  'pact_recovery',
  'reaction_alert',
  'reaction_block_shield',
  'reaction_block_anchor',
  'showdown_reveal',
  'showdown_win',
  'showdown_lose',
  'showdown_tie',
];

const VARIANT_POOLS: Partial<Record<AudioCueId, AudioCueId[]>> = {
  card_flip: ['card_flip', 'card_flip_2'],
  pass_check: ['pass_check', 'pass_check_2'],
  ui_click: ['ui_click', 'ui_click_2'],
  map_node_select: ['map_node_select', 'map_node_select_2'],
};

const POWER_CUE_MAP: Record<string, AudioCueId> = {
  transmutacao: 'power_transmutacao',
  escolha_arcana: 'power_escolha_arcana',
  reescrever_destino: 'power_reescrever_destino',
  eco_do_passado: 'power_eco_do_passado',
  investida_arcana: 'power_investida_arcana',
  pacto_arcano: 'power_pacto_arcano',
  transposicao_arcana: 'power_transposicao_arcana',
  olho_arcano: 'power_olho_arcano',
  pressagio: 'power_pressagio',
  oraculo: 'power_oraculo',
  catalisador: 'power_catalisador',
  marca_do_destino: 'power_marca_do_destino',
  escudo_arcano: 'power_escudo_arcano',
  ancora: 'power_ancora',
  desorientar: 'power_desorientar',
  silencio: 'power_silencio',
  espelho: 'power_espelho',
  dissipacao: 'power_dissipacao',
};

const GUARDIAN_CUE_MAP: Record<string, AudioCueId> = {
  bastiao: 'guardian_bastiao',
  lente: 'guardian_lente',
  sacrificio: 'guardian_sacrificio',
  ampulheta: 'guardian_ampulheta',
  fenda: 'guardian_fenda',
  tear: 'guardian_tear',
};

const SCENE_AMBIENT_MAP: Record<AudioSceneId, AudioCueId | null> = {
  menu: 'ambient_menu',
  emerald: 'ambient_emerald',
  amber: 'ambient_amber',
  amethyst: 'ambient_amethyst',
  silent: null,
};

function getCuePriority(cue: AudioCueId): number {
  if (
    cue.startsWith('showdown_') ||
    cue.startsWith('journey_') ||
    cue === 'act_transition'
  ) {
    return 4;
  }
  if (
    cue.startsWith('power_') ||
    cue.startsWith('guardian_') ||
    cue.startsWith('reaction_') ||
    cue.startsWith('phase_') ||
    cue === 'sealed_unseal' ||
    cue === 'card_reveal_major'
  ) {
    return 3;
  }
  if (
    cue.startsWith('turn_') ||
    cue.startsWith('arcana_') ||
    cue === 'focus_gain' ||
    cue === 'concentrate_cast' ||
    cue === 'pact_recovery' ||
    cue === 'pass_check' ||
    cue === 'pass_check_2' ||
    cue === 'sanctuary_heal' ||
    cue === 'reward_claim' ||
    cue === 'upgrade_forge'
  ) {
    return 2;
  }
  return 1;
}

class ArcaneAudioEngine {
  private ctx: AudioContext | null = null;
  private compressorNode: DynamicsCompressorNode | null = null;
  private limiterNode: DynamicsCompressorNode | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private ambientGain: GainNode | null = null;
  private ambientDuckGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private musicDuckGain: GainNode | null = null;
  private captureDest: MediaStreamAudioDestinationNode | null = null;

  private manifest: Record<string, ManifestEntry> = {};
  private manifestLoaded = false;
  private manifestPromise: Promise<void> | null = null;
  private buffers: Map<string, AudioBuffer> = new Map();
  private loadingBuffers: Map<string, Promise<AudioBuffer | null>> = new Map();

  private config: AudioConfig = { ...DEFAULT_CONFIG };
  private currentScene: AudioSceneId = 'silent';
  private currentContextMode: AudioContextMode = 'none';
  private activeAmbientDeck: LoopDeck | null = null;
  private activeMusicDeck: LoopDeck | null = null;
  private desiredAmbientCue: AudioCueId | null = null;
  private desiredMusicCue: AudioCueId | null = null;
  private loopTransitionSeq: { ambient: number; music: number } = { ambient: 0, music: 0 };

  private activeSfxVoices: Set<ActiveSfxVoice> = new Set();
  private pendingTimers: Set<number> = new Set();
  private lastPlayedAt: Map<string, number> = new Map();
  private lastVariantIdx: Map<string, number> = new Map();
  private duckTimeoutId: number | null = null;
  private receivedAudioGesture = false;
  private resuming = false;

  // Deterministic telemetry for QA/E2E assertions without blocking UI
  public playedLog: Array<{ cue: string; ts: number }> = [];
  public unlocked = false;

  constructor() {
    this.loadLocalConfig();
    if (typeof window !== 'undefined') {
      const unlockHandler = (event: Event) => {
        if (!event.isTrusted || navigator.userActivation?.isActive === false) return;
        this.receivedAudioGesture = true;
        void this.unlock();
      };
      const gestureOptions = { capture: true, passive: true };
      window.addEventListener('pointerdown', unlockHandler, gestureOptions);
      window.addEventListener('pointerup', unlockHandler, gestureOptions);
      window.addEventListener('keydown', unlockHandler, gestureOptions);

      (window as unknown as Record<string, unknown>).__arcaneAudio = {
        getState: () => ({
          masterVolume: this.config.masterVolume,
          sfxVolume: this.config.sfxVolume,
          ambientVolume: this.config.ambientVolume,
          musicVolume: this.config.musicVolume,
          muted: this.config.muted,
          unlocked: this.unlocked,
          ambientActive: Boolean(this.activeAmbientDeck),
          musicActive: Boolean(this.activeMusicDeck),
          currentScene: this.currentScene,
          currentContextMode: this.currentContextMode,
          currentAmbientCue: this.activeAmbientDeck?.cue ?? null,
          currentMusicCue: this.activeMusicDeck?.cue ?? null,
          loadedCueCount: this.buffers.size,
          manifestCount: Object.keys(this.manifest).length,
          playedCount: this.playedLog.length,
          lastCue: this.playedLog.length ? this.playedLog[this.playedLog.length - 1].cue : null,
          playedLog: this.playedLog.slice(-60),
          recentCues: this.playedLog.slice(-60),
          activeVoiceCount: this.activeSfxVoices.size,
        }),
        clearLog: () => {
          this.playedLog = [];
        },
        setScene: (scene: AudioSceneId, mode?: AudioContextMode) => this.setScene(scene, mode),
        getCaptureStream: () => this.getCaptureStream(),
        play: (cue: AudioCueId, opts?: PlayOptions) => this.play(cue, opts),
      };
    }
  }

  private loadLocalConfig() {
    if (typeof window === 'undefined' || !window.localStorage) return;
    try {
      const raw = window.localStorage.getItem(LOCAL_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as Partial<AudioConfig>;
      this.config = {
        masterVolume: this.clamp01(parsed.masterVolume, DEFAULT_CONFIG.masterVolume),
        sfxVolume: this.clamp01(parsed.sfxVolume, DEFAULT_CONFIG.sfxVolume),
        ambientVolume: this.clamp01(parsed.ambientVolume, DEFAULT_CONFIG.ambientVolume),
        musicVolume: this.clamp01(parsed.musicVolume, DEFAULT_CONFIG.musicVolume),
        muted: Boolean(parsed.muted),
      };
    } catch {
      this.config = { ...DEFAULT_CONFIG };
    }
  }

  private saveLocalConfig() {
    if (typeof window === 'undefined' || !window.localStorage) return;
    try {
      window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(this.config));
    } catch {
      // ignore storage errors in restricted contexts
    }
  }

  private clamp01(val: unknown, fallback: number): number {
    if (typeof val !== 'number' || Number.isNaN(val)) return fallback;
    return Math.max(0, Math.min(1, val));
  }

  public getConfig(): AudioConfig {
    return { ...this.config };
  }

  public applyConfig(partial: Partial<AudioConfig>) {
    this.config = {
      masterVolume:
        partial.masterVolume !== undefined
          ? this.clamp01(partial.masterVolume, this.config.masterVolume)
          : this.config.masterVolume,
      sfxVolume:
        partial.sfxVolume !== undefined
          ? this.clamp01(partial.sfxVolume, this.config.sfxVolume)
          : this.config.sfxVolume,
      ambientVolume:
        partial.ambientVolume !== undefined
          ? this.clamp01(partial.ambientVolume, this.config.ambientVolume)
          : this.config.ambientVolume,
      musicVolume:
        partial.musicVolume !== undefined
          ? this.clamp01(partial.musicVolume, this.config.musicVolume)
          : this.config.musicVolume,
      muted: partial.muted !== undefined ? Boolean(partial.muted) : this.config.muted,
    };
    this.saveLocalConfig();
    this.syncGainNodes();
    if (this.currentScene !== 'silent') {
      void this.syncSceneLoops();
    }
  }

  private createContext(): AudioContext | null {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    try {
      const ctx = new AudioCtx();
      this.ctx = ctx;

      // Dual-bus mix glue -> safety compressor -> brickwall limiter -> master gain
      this.compressorNode = ctx.createDynamicsCompressor();
      this.compressorNode.threshold.value = -14;
      this.compressorNode.knee.value = 8;
      this.compressorNode.ratio.value = 3.5;
      this.compressorNode.attack.value = 0.004;
      this.compressorNode.release.value = 0.16;

      this.limiterNode = ctx.createDynamicsCompressor();
      this.limiterNode.threshold.value = -1.2;
      this.limiterNode.knee.value = 0.5;
      this.limiterNode.ratio.value = 20;
      this.limiterNode.attack.value = 0.001;
      this.limiterNode.release.value = 0.08;

      this.masterGain = ctx.createGain();

      this.sfxGain = ctx.createGain();
      this.ambientDuckGain = ctx.createGain();
      this.ambientDuckGain.gain.value = 1.0;
      this.ambientGain = ctx.createGain();

      this.musicDuckGain = ctx.createGain();
      this.musicDuckGain.gain.value = 1.0;
      this.musicGain = ctx.createGain();

      this.sfxGain.connect(this.compressorNode);
      this.ambientGain.connect(this.ambientDuckGain);
      this.ambientDuckGain.connect(this.compressorNode);
      this.musicGain.connect(this.musicDuckGain);
      this.musicDuckGain.connect(this.compressorNode);

      this.compressorNode.connect(this.limiterNode);
      this.limiterNode.connect(this.masterGain);
      this.masterGain.connect(ctx.destination);
      this.syncGainNodes();
      return ctx;
    } catch {
      return null;
    }
  }

  public getCaptureStream(): MediaStream | null {
    const ctx = this.ctx;
    if (!ctx || !this.masterGain) return null;
    if (typeof ctx.createMediaStreamDestination !== 'function') return null;
    if (!this.captureDest) {
      this.captureDest = ctx.createMediaStreamDestination();
      this.masterGain.connect(this.captureDest);
    }
    return this.captureDest.stream;
  }

  private syncGainNodes() {
    if (!this.ctx || !this.masterGain || !this.sfxGain || !this.ambientGain || !this.musicGain) {
      return;
    }
    const now = this.ctx.currentTime;
    const master = this.config.muted ? 0 : this.config.masterVolume;
    this.masterGain.gain.setTargetAtTime(master, now, 0.02);
    this.sfxGain.gain.setTargetAtTime(this.config.sfxVolume, now, 0.02);
    this.ambientGain.gain.setTargetAtTime(this.config.ambientVolume, now, 0.03);
    this.musicGain.gain.setTargetAtTime(this.config.musicVolume, now, 0.04);
  }

  public async unlock(): Promise<void> {
    if (!this.receivedAudioGesture || this.resuming || (this.unlocked && this.ctx?.state === 'running')) return;
    const ctx = this.ctx ?? this.createContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      this.resuming = true;
      try {
        await ctx.resume();
      } catch {
        return;
      } finally {
        this.resuming = false;
      }
    }
    if (ctx.state !== 'running') return;
    if (!this.unlocked) {
      this.unlocked = true;
      void this.preloadCore();
    }
    if (this.currentScene !== 'silent') {
      void this.syncSceneLoops();
    }
  }

  public async loadManifest(): Promise<void> {
    if (this.manifestLoaded) return;
    if (this.manifestPromise) return this.manifestPromise;
    this.manifestPromise = (async () => {
      try {
        const res = await fetch('/audio/manifest.json');
        if (!res.ok) return;
        const json = (await res.json()) as { assets?: ManifestEntry[] };
        for (const item of json.assets || []) {
          const key = item.id || item.cue;
          if (key) {
            this.manifest[key] = item;
          }
        }
        this.manifestLoaded = true;
      } catch {
        // Offline / test env may serve lazily or fail silently
      }
    })();
    return this.manifestPromise;
  }

  public async preloadCore(): Promise<void> {
    await this.loadManifest();
    await Promise.all(CORE_PRELOAD_CUES.map((c) => this.loadCueBuffer(c)));
  }

  private async loadCueBuffer(cue: string): Promise<AudioBuffer | null> {
    const ctx = this.ctx;
    if (!ctx) return null;
    if (this.buffers.has(cue)) return this.buffers.get(cue) || null;
    if (this.loadingBuffers.has(cue)) return this.loadingBuffers.get(cue) || null;

    const p = (async () => {
      await this.loadManifest();
      const entry = this.manifest[cue];
      const rawFile = entry?.file;
      const fileUrl = rawFile
        ? rawFile.startsWith('/')
          ? rawFile
          : rawFile.startsWith('audio/')
          ? `/${rawFile}`
          : `/audio/${rawFile}`
        : `/audio/${cue}.ogg`;
      try {
        const res = await fetch(fileUrl);
        if (!res.ok) return null;
        const arr = await res.arrayBuffer();
        const decoded = await ctx.decodeAudioData(arr);
        this.buffers.set(cue, decoded);
        return decoded;
      } catch {
        return null;
      } finally {
        this.loadingBuffers.delete(cue);
      }
    })();

    this.loadingBuffers.set(cue, p);
    return p;
  }

  private pickVariantCue(canonicalCue: AudioCueId): AudioCueId {
    const pool = VARIANT_POOLS[canonicalCue];
    if (!pool || pool.length <= 1) return canonicalCue;
    const prevIdx = this.lastVariantIdx.get(canonicalCue) ?? -1;
    const nextIdx = (prevIdx + 1) % pool.length;
    this.lastVariantIdx.set(canonicalCue, nextIdx);
    return pool[nextIdx];
  }

  private stealLowestPriorityVoiceIfFull(incomingPriority: number) {
    if (this.activeSfxVoices.size < MAX_CONCURRENT_SFX) return;
    let candidate: ActiveSfxVoice | null = null;
    for (const v of this.activeSfxVoices) {
      if (v.priority <= incomingPriority) {
        if (!candidate || v.priority < candidate.priority || v.startedAt < candidate.startedAt) {
          candidate = v;
        }
      }
    }
    if (!candidate) {
      // Fallback: steal oldest voice regardless of priority so polyphony stays bounded
      for (const v of this.activeSfxVoices) {
        if (!candidate || v.startedAt < candidate.startedAt) {
          candidate = v;
        }
      }
    }
    if (candidate && this.ctx) {
      try {
        const now = this.ctx.currentTime;
        candidate.gainNode.gain.setValueAtTime(candidate.gainNode.gain.value, now);
        candidate.gainNode.gain.linearRampToValueAtTime(0.0001, now + 0.015);
        candidate.source.stop(now + 0.02);
      } catch {
        // already stopped
      }
      this.activeSfxVoices.delete(candidate);
    }
  }

  public cancelPendingSfx() {
    for (const tid of this.pendingTimers) {
      window.clearTimeout(tid);
    }
    this.pendingTimers.clear();
  }

  public play(cue: AudioCueId, opts: PlayOptions = {}): void {
    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const throttle = opts.throttleMs ?? 0;
    if (throttle > 0) {
      const prev = this.lastPlayedAt.get(cue) ?? 0;
      if (nowMs - prev < throttle) {
        return;
      }
    }
    this.lastPlayedAt.set(cue, nowMs);

    // Record canonical cue ID regardless of muted/buffer state so telemetry & E2E stay accurate
    this.playedLog.push({ cue, ts: nowMs });
    if (this.playedLog.length > 240) {
      this.playedLog.shift();
    }

    if (this.config.muted || this.config.masterVolume <= 0.001 || this.config.sfxVolume <= 0.001) {
      return;
    }

    if (!this.ctx || !this.sfxGain) return;

    const playbackCue = this.pickVariantCue(cue);
    const delayMs = opts.delayMs ?? 0;
    if (delayMs > 0) {
      const tid = window.setTimeout(() => {
        this.pendingTimers.delete(tid);
        void this.triggerBuffer(cue, playbackCue, opts);
      }, delayMs);
      this.pendingTimers.add(tid);
    } else {
      void this.triggerBuffer(cue, playbackCue, opts);
    }
  }

  private async triggerBuffer(
    canonicalCue: AudioCueId,
    playbackCue: AudioCueId,
    opts: PlayOptions,
  ): Promise<void> {
    if (this.config.muted) return;
    const ctx = this.ctx;
    if (!ctx || !this.sfxGain) return;
    const buffer =
      (await this.loadCueBuffer(playbackCue)) ??
      (playbackCue !== canonicalCue ? await this.loadCueBuffer(canonicalCue) : null);
    if (!buffer || !this.ctx || !this.sfxGain) return;

    const priority = getCuePriority(canonicalCue);
    this.stealLowestPriorityVoiceIfFull(priority);

    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const basePitch = opts.pitch ?? 1.0;
    const jitter = opts.pitchJitter ? (Math.random() * 2 - 1) * opts.pitchJitter : 0;
    src.playbackRate.value = Math.max(0.6, Math.min(1.65, basePitch + jitter));

    const gainNode = this.ctx.createGain();
    gainNode.gain.value = Math.max(0, Math.min(1.4, opts.volume ?? 1.0));

    let destinationNode: AudioNode = gainNode;
    if (typeof this.ctx.createStereoPanner === 'function' && opts.pan !== undefined && Math.abs(opts.pan) > 0.01) {
      const panner = this.ctx.createStereoPanner();
      panner.pan.value = Math.max(-1, Math.min(1, opts.pan));
      gainNode.connect(panner);
      panner.connect(this.sfxGain);
    } else {
      destinationNode.connect(this.sfxGain);
    }
    src.connect(gainNode);

    const voice: ActiveSfxVoice = {
      cue: canonicalCue,
      source: src,
      gainNode,
      priority,
      startedAt: typeof performance !== 'undefined' ? performance.now() : Date.now(),
    };
    this.activeSfxVoices.add(voice);
    src.onended = () => {
      this.activeSfxVoices.delete(voice);
      try {
        src.disconnect();
        gainNode.disconnect();
      } catch {
        // ignore cleanup
      }
    };

    try {
      src.start();
    } catch {
      this.activeSfxVoices.delete(voice);
    }
  }

  public playCardDeal(index: number, isOpponent = false, delayMs = 0) {
    const dealCues: AudioCueId[] = ['card_deal_1', 'card_deal_2', 'card_deal_3', 'card_deal_4'];
    const cue = dealCues[Math.abs(index) % dealCues.length];
    this.play(cue, {
      volume: isOpponent ? 0.56 : 0.72,
      pan: ((index % 3) - 1) * 0.22,
      pitchJitter: 0.03,
      delayMs,
    });
  }

  public playPower(powerId: string, isOpponent = false, opts: PlayOptions = {}) {
    const cue = POWER_CUE_MAP[powerId] || 'power_transmutacao';
    this.play(cue, {
      volume: isOpponent ? 0.78 : 0.92,
      pan: isOpponent ? 0.14 : -0.14,
      pitchJitter: 0.02,
      ...opts,
    });
  }

  public playGuardianAbility(abilityId?: string | null, isOpponent = true, opts: PlayOptions = {}) {
    const cue = (abilityId && GUARDIAN_CUE_MAP[abilityId]) || 'guardian_intro';
    this.play(cue, {
      volume: opts.volume ?? (isOpponent ? 0.9 : 0.85),
      pan: isOpponent ? 0.12 : -0.12,
      ...opts,
    });
  }

  public playReactionBlock(ward: 'shield' | 'anchor' | string | null | undefined) {
    this.duckAmbient(1200);
    if (ward === 'anchor') {
      this.play('reaction_block_anchor', { volume: 0.94 });
    } else {
      this.play('reaction_block_shield', { volume: 0.94 });
    }
  }

  public duckAmbient(durationMs = 1400) {
    if (!this.ctx || !this.ambientDuckGain) return;
    const now = this.ctx.currentTime;
    this.ambientDuckGain.gain.cancelScheduledValues(now);
    this.ambientDuckGain.gain.setTargetAtTime(0.54, now, 0.06);
    if (this.musicDuckGain) {
      this.musicDuckGain.gain.cancelScheduledValues(now);
      this.musicDuckGain.gain.setTargetAtTime(0.46, now, 0.06);
    }
    if (this.duckTimeoutId !== null) {
      window.clearTimeout(this.duckTimeoutId);
    }
    this.duckTimeoutId = window.setTimeout(() => {
      if (!this.ctx || !this.ambientDuckGain) return;
      const t = this.ctx.currentTime;
      this.ambientDuckGain.gain.setTargetAtTime(1.0, t, 0.28);
      if (this.musicDuckGain) {
        this.musicDuckGain.gain.setTargetAtTime(1.0, t, 0.34);
      }
      this.duckTimeoutId = null;
    }, durationMs);
  }

  public async setScene(scene: AudioSceneId, contextMode: AudioContextMode = 'none'): Promise<void> {
    this.currentScene = scene;
    this.currentContextMode = contextMode;
    if (scene === 'silent') {
      this.desiredAmbientCue = null;
      this.desiredMusicCue = null;
      this.fadeOutLoopDeck('ambient', 0.45);
      this.fadeOutLoopDeck('music', 0.45);
      return;
    }
    this.desiredAmbientCue = SCENE_AMBIENT_MAP[scene];
    if (contextMode === 'duel') {
      this.desiredMusicCue = 'music_duel';
    } else if (contextMode === 'exploration') {
      this.desiredMusicCue = 'music_exploration';
    } else {
      this.desiredMusicCue = null;
    }
    await this.syncSceneLoops();
  }

  private async syncSceneLoops(): Promise<void> {
    if (this.ctx?.state !== 'running') return;

    const wantAmbient =
      !this.config.muted && this.config.ambientVolume > 0.005 ? this.desiredAmbientCue : null;
    const wantMusic =
      !this.config.muted && this.config.musicVolume > 0.005 ? this.desiredMusicCue : null;

    await this.transitionLoopDeck('ambient', wantAmbient);
    await this.transitionLoopDeck('music', wantMusic);
  }

  private async transitionLoopDeck(bus: 'ambient' | 'music', targetCue: AudioCueId | null): Promise<void> {
    const seq = ++this.loopTransitionSeq[bus];
    const current = bus === 'ambient' ? this.activeAmbientDeck : this.activeMusicDeck;
    if (!targetCue) {
      if (current) {
        this.fadeOutLoopDeck(bus, 0.7);
      }
      return;
    }
    if (current && current.cue === targetCue) {
      return;
    }

    const buf = await this.loadCueBuffer(targetCue);
    const stillDesired = bus === 'ambient' ? this.desiredAmbientCue : this.desiredMusicCue;
    if (seq !== this.loopTransitionSeq[bus] || !buf || !this.ctx || stillDesired !== targetCue) return;
    const targetBusNode = bus === 'ambient' ? this.ambientGain : this.musicGain;
    if (!targetBusNode) return;

    // Crossfade out old deck on same bus
    this.fadeOutLoopDeck(bus, 1.0);

    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;

    const gainNode = this.ctx.createGain();
    const now = this.ctx.currentTime;
    gainNode.gain.setValueAtTime(0.0001, now);
    gainNode.gain.linearRampToValueAtTime(1.0, now + 1.1);

    src.connect(gainNode);
    gainNode.connect(targetBusNode);
    try {
      src.start();
    } catch {
      return;
    }

    const deck: LoopDeck = { cue: targetCue, source: src, gainNode, bus };
    if (bus === 'ambient') {
      this.activeAmbientDeck = deck;
    } else {
      this.activeMusicDeck = deck;
    }
  }

  private fadeOutLoopDeck(bus: 'ambient' | 'music', fadeSeconds = 0.8) {
    const current = bus === 'ambient' ? this.activeAmbientDeck : this.activeMusicDeck;
    if (!current) return;
    if (bus === 'ambient') {
      this.activeAmbientDeck = null;
    } else {
      this.activeMusicDeck = null;
    }
    if (!this.ctx) {
      try {
        current.source.stop();
        current.source.disconnect();
        current.gainNode.disconnect();
      } catch {
        // ignore
      }
      return;
    }
    const now = this.ctx.currentTime;
    try {
      current.gainNode.gain.cancelScheduledValues(now);
      current.gainNode.gain.setValueAtTime(current.gainNode.gain.value, now);
      current.gainNode.gain.linearRampToValueAtTime(0.0001, now + fadeSeconds);
      current.source.stop(now + fadeSeconds + 0.05);
      current.source.onended = () => {
        try {
          current.source.disconnect();
          current.gainNode.disconnect();
        } catch {
          // ignore
        }
      };
    } catch {
      // ignore
    }
  }

  public async startAmbient(cue: AudioCueId = 'ambient_arcane_table'): Promise<void> {
    if (cue === 'ambient_menu') {
      await this.setScene('menu', 'none');
    } else if (cue === 'ambient_amber') {
      await this.setScene('amber', this.currentContextMode === 'none' ? 'exploration' : this.currentContextMode);
    } else if (cue === 'ambient_amethyst') {
      await this.setScene('amethyst', this.currentContextMode === 'none' ? 'exploration' : this.currentContextMode);
    } else {
      await this.setScene('emerald', this.currentContextMode === 'none' ? 'duel' : this.currentContextMode);
    }
  }

  public stopAmbient() {
    this.currentScene = 'silent';
    this.currentContextMode = 'none';
    this.desiredAmbientCue = null;
    this.desiredMusicCue = null;
    this.fadeOutLoopDeck('ambient', 0.4);
    this.fadeOutLoopDeck('music', 0.4);
  }
}

export const arcaneAudio = new ArcaneAudioEngine();
