import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { arcaneAudio } from '../audio/AudioEngine';
import { DynamicAmbientLayer } from '../audio/DynamicAmbientLayer';
import { CloseIcon, LabChartIcon, PlayIcon } from './ArcaneIcons';

interface CandidateItem {
  direction: string;
  label: string;
  subtitle: string;
  file_url: string;
  is_recommended: boolean;
  is_optional_alternative?: boolean;
  creation_type: string;
  recipe_id: string;
  seed: number;
  musical_mode: string;
  description: string;
  duration_sec: number;
  true_peak_dbtp: number;
  rms_dbfs: number;
  active_rms_dbfs: number;
  integrated_lufs: number;
  spectral_centroid_hz: number;
  max_30ms_cliff_db: number;
  match_gain_db: number;
  sha256?: string;
}

interface ReviewAssetItem {
  id: string;
  friendly_name?: string;
  category: string;
  description: string;
  playback_context?: string;
  screenshot_url?: string | null;
  recipe_version?: string;
  checkpoint?: string;
  intervention_class?: string;
  intervention_note?: string;
  mentions_cutoff?: boolean;
  human_approval_status?:
    | 'approved_definitive'
    | 'approved_with_caveat'
    | 'pending_human_review'
    | 'unrated_context_pending'
    | 'unrated_missing';
  historical_v061_rating?: string;
  historical_v061_note?: string;
  historical_v061_preferred_variant?: string | null;
  is_legacy_alias?: boolean;
  is_standby_unused?: boolean;
  default_variant?: string;
  current_url: string;
  previous_url: string | null;
  previous_match_gain_db: number;
  status: string;
  creation_type: string;
  musical_mode?: string | null;
  license: string;
  duration_sec: number;
  true_peak_dbtp: number;
  rms_dbfs: number;
  active_rms_dbfs: number;
  integrated_lufs: number;
  sha256: string;
  previous_metrics?: {
    duration_sec: number;
    true_peak_dbtp: number;
    active_rms_dbfs: number;
    max_30ms_cliff_db: number;
  } | null;
  current_tail_cliff_db?: number | null;
  candidates: CandidateItem[];
}

interface ReviewCatalog {
  version: string;
  provisional_default_direction: string;
  directions: Record<string, { label: string; subtitle: string; character: string }>;
  total_assets: number;
  remediated_count: number;
  remediated_v062_count?: number;
  approved_v061_count?: number;
  optional_alt_count?: number;
  preserved_count: number;
  items: ReviewAssetItem[];
}

type RatingStatus = 'unrated' | 'approved' | 'adjust' | 'rejected';

interface FeedbackEntry {
  rating: RatingStatus;
  preferredVariant: string;
  note: string;
  updatedAt: string;
  evaluatedSha256?: string;
  evaluatedVersion?: string;
}

const FEEDBACK_STORAGE_KEY_V062 = 'arcane_audio_lab_feedback_v062';
const LEGACY_FEEDBACK_STORAGE_KEY = 'arcane_audio_lab_feedback_v061';

type QuickFilterKey =
  | 'pending_v062'
  | 'hist_rejected'
  | 'hist_adjust'
  | 'with_candidates'
  | 'cutoff_issues'
  | 'approved_all'
  | 'unrated_context'
  | 'remediated'
  | 'all';

const QUICK_FILTERS: Array<{ key: QuickFilterKey; label: string }> = [
  { key: 'pending_v062', label: 'Pendentes v062' },
  { key: 'hist_rejected', label: 'Rejeitados (Hist.)' },
  { key: 'hist_adjust', label: 'Ajustar (Hist.)' },
  { key: 'with_candidates', label: 'Novos Candidatos' },
  { key: 'cutoff_issues', label: 'Encerramento Cortado' },
  { key: 'approved_all', label: 'Aprovados' },
  { key: 'unrated_context', label: 'Nao Avaliados / Contexto' },
  { key: 'remediated', label: 'Remediados (06.1+06.2)' },
  { key: 'all', label: 'Todos (91)' },
];

const CATEGORY_OPTIONS: Array<{ key: string; label: string }> = [
  { key: 'all', label: 'Todas as Categorias' },
  { key: 'phase', label: 'Fases (5)' },
  { key: 'priority', label: 'Prioridade (2)' },
  { key: 'power', label: 'Poderes (19)' },
  { key: 'resource', label: 'Recursos & Pacto (5)' },
  { key: 'reaction', label: 'Reacoes (3)' },
  { key: 'cards', label: 'Cartas & Selada (10)' },
  { key: 'gameplay', label: 'Passar / Mesa (2)' },
  { key: 'ui', label: 'UI & Grimorio (9)' },
  { key: 'guardian', label: 'Guardioes (7)' },
  { key: 'outcome', label: 'Showdown & Desfechos (8)' },
  { key: 'exploration', label: 'Mapa & Eventos (5)' },
  { key: 'commerce', label: 'Comercio & Fragmentos (4)' },
  { key: 'roguelike', label: 'Santuario, Reliquias & Forja (5)' },
  { key: 'ambient', label: 'Ambientes (5)' },
  { key: 'music', label: 'Musica (2)' },
];

const CREATION_LABELS: Record<string, string> = {
  original_synthesis: 'Sintese Original (Csound)',
  hybrid_composition: 'Composicao Hibrida',
  external_recording: 'Foley / Gravacao Fisica',
};

const AMBIENT_OPTIONS = [
  { id: 'none', label: 'Sem Ambiente', url: null },
  { id: 'ambient_menu', label: 'Menu Original (Lareira)', url: '/audio/ambient_menu.ogg' },
  { id: 'ambient_emerald', label: 'Ato I: Claustro de Esmeralda', url: '/audio/ambient_emerald.ogg' },
  { id: 'ambient_amber', label: 'Ato II: Observatorio de Ambar', url: '/audio/ambient_amber.ogg' },
  { id: 'ambient_amethyst', label: 'Ato III: Abismo de Ametista', url: '/audio/ambient_amethyst.ogg' },
];

const MUSIC_OPTIONS = [
  { id: 'none', label: 'Sem Musica', url: null },
  { id: 'music_duel', label: 'Musica de Duelo (Re Dorico · Aprovada)', url: '/audio/music_duel.ogg' },
  { id: 'music_exploration', label: 'Musica de Exploracao (Do Menor)', url: '/audio/music_exploration.ogg' },
];

type SimMode = 'current' | 'previous';

interface Props {
  onBack: () => void;
}

function dbToGain(db: number): number {
  const clamped = Math.max(-14, Math.min(12, db));
  return Math.pow(10, clamped / 20);
}

function getValidVariantOptions(item: ReviewAssetItem): Array<{ value: string; label: string }> {
  const opts: Array<{ value: string; label: string }> = [
    { value: 'current', label: `Canonico Atual (${item.recipe_version || '0.6.2'})` },
  ];
  for (const c of item.candidates) {
    opts.push({ value: c.direction, label: `Candidato: ${c.label}` });
  }
  if (item.previous_url) {
    opts.push({ value: 'previous', label: 'Original Goal 06 (0895abb)' });
  }
  return opts;
}

function resolveSafeVariant(item: ReviewAssetItem, requested?: string | null): string {
  const valid = new Set(getValidVariantOptions(item).map((o) => o.value));
  if (requested && valid.has(requested)) return requested;
  if (item.default_variant && valid.has(item.default_variant)) return item.default_variant;
  return 'current';
}

function formatApprovalBadge(item: ReviewAssetItem): { text: string; color: string; bg: string } {
  switch (item.human_approval_status) {
    case 'approved_definitive':
      return { text: 'APROVADO DEFINITIVO', color: '#4be3a0', bg: '#152c22' };
    case 'approved_with_caveat':
      return { text: 'APROVADO + ALT OPCIONAL', color: '#8ad8ff', bg: '#162634' };
    case 'unrated_context_pending':
      return { text: 'CONTEXTO PENDENTE', color: '#f0cf7b', bg: '#2b2416' };
    case 'unrated_missing':
      return { text: 'SEM REGISTRO ANTERIOR', color: '#d8b4fe', bg: '#271b36' };
    default:
      return { text: 'AVALIACAO HUMANA PENDENTE', color: '#ffb870', bg: '#302016' };
  }
}

export const AudioLabScreen: React.FC<Props> = ({ onBack }) => {
  const [catalog, setCatalog] = useState<ReviewCatalog | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [quickFilter, setQuickFilter] = useState<QuickFilterKey>('remediated');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedId, setSelectedId] = useState<string>('phase_convergencia');

  // Playback & A/B controls
  const [loudnessMatch, setLoudnessMatch] = useState<boolean>(true);
  const [loopEnabled, setLoopEnabled] = useState<boolean>(false);
  const [sfxVol, setSfxVol] = useState<number>(0.88);
  const [ambientId, setAmbientId] = useState<string>('none');
  const [ambientVol, setAmbientVol] = useState<number>(0.34);
  const [musicId, setMusicId] = useState<string>('none');
  const [musicVol, setMusicVol] = useState<number>(0.28);

  // Experimental Dynamic Menu Ambience (strictly non-promoted)
  const [dynamicMenuEnabled, setDynamicMenuEnabled] = useState<boolean>(false);
  const [lastDynamicDetail, setLastDynamicDetail] = useState<string>('Desativado (usando apenas base estatica)');

  // Simulator controls
  const [simMode, setSimMode] = useState<SimMode>('current');
  const [includeSealedInPhaseSim, setIncludeSealedInPhaseSim] = useState<boolean>(true);
  const [nowPlayingLabel, setNowPlayingLabel] = useState<string>('Pronto para audicao');
  const [simRunning, setSimRunning] = useState<boolean>(false);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);

  // Owner v062 feedback persisted locally (strictly separated from historical v061)
  const [feedbackMap, setFeedbackMap] = useState<Record<string, FeedbackEntry>>(() => {
    try {
      const raw =
        window.localStorage.getItem(FEEDBACK_STORAGE_KEY_V062) ||
        window.localStorage.getItem(LEGACY_FEEDBACK_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as Record<string, FeedbackEntry>) : {};
    } catch {
      return {};
    }
  });

  // Isolated Web Audio preview graph + experimental dynamic ambient layer
  const ctxRef = useRef<AudioContext | null>(null);
  const bufferCacheRef = useRef<Map<string, AudioBuffer>>(new Map());
  const activeSfxRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const ambientNodeRef = useRef<{ src: AudioBufferSourceNode; gain: GainNode } | null>(null);
  const musicNodeRef = useRef<{ src: AudioBufferSourceNode; gain: GainNode } | null>(null);
  const dynamicLayerRef = useRef<DynamicAmbientLayer>(new DynamicAmbientLayer());
  const simTimersRef = useRef<number[]>([]);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const ensureCtx = useCallback(async (): Promise<AudioContext> => {
    if (!ctxRef.current) {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      ctxRef.current = new Ctx();
    }
    if (ctxRef.current.state === 'suspended') {
      await ctxRef.current.resume();
    }
    return ctxRef.current;
  }, []);

  const loadBuffer = useCallback(
    async (url: string): Promise<AudioBuffer> => {
      const cached = bufferCacheRef.current.get(url);
      if (cached) return cached;
      const ctx = await ensureCtx();
      const res = await fetch(url);
      if (!res.ok) throw new Error(`Falha HTTP ${res.status} ao carregar ${url}`);
      const arr = await res.arrayBuffer();
      const decoded = await ctx.decodeAudioData(arr);
      bufferCacheRef.current.set(url, decoded);
      return decoded;
    },
    [ensureCtx],
  );

  const stopSimTimers = useCallback(() => {
    for (const tid of simTimersRef.current) {
      window.clearTimeout(tid);
    }
    simTimersRef.current = [];
    setSimRunning(false);
  }, []);

  const stopAllSfx = useCallback(() => {
    stopSimTimers();
    for (const src of activeSfxRef.current) {
      try {
        src.stop();
        src.disconnect();
      } catch {
        // already ended
      }
    }
    activeSfxRef.current.clear();
    setNowPlayingLabel('Reproducao interrompida');
  }, [stopSimTimers]);

  const stopBeds = useCallback(() => {
    dynamicLayerRef.current.stop();
    setDynamicMenuEnabled(false);
    for (const ref of [ambientNodeRef, musicNodeRef]) {
      if (ref.current) {
        try {
          ref.current.src.stop();
          ref.current.src.disconnect();
          ref.current.gain.disconnect();
        } catch {
          // ignore
        }
        ref.current = null;
      }
    }
  }, []);

  // Silence game AudioEngine while inside Audio Lab + leak-free cleanup on unmount
  useEffect(() => {
    void arcaneAudio.setScene('silent', 'none');
    arcaneAudio.cancelPendingSfx();
    return () => {
      stopAllSfx();
      stopBeds();
      if (ctxRef.current) {
        void ctxRef.current.close().catch(() => {});
        ctxRef.current = null;
      }
    };
  }, [stopAllSfx, stopBeds]);

  // Load enriched review catalog v062
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const res = await fetch('/audio-review/review_catalog.json');
        if (!res.ok) throw new Error(`Catalogo sonoro indisponivel (${res.status})`);
        const data = (await res.json()) as ReviewCatalog;
        if (alive) setCatalog(data);
      } catch (e: unknown) {
        if (alive) setLoadError(String((e as Error)?.message || e));
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  // Persist feedback in v062 key (and mirror to v061 key for backward E2E/tool continuity)
  useEffect(() => {
    try {
      const serialized = JSON.stringify(feedbackMap);
      window.localStorage.setItem(FEEDBACK_STORAGE_KEY_V062, serialized);
      window.localStorage.setItem(LEGACY_FEEDBACK_STORAGE_KEY, serialized);
    } catch {
      // ignore storage quota errors
    }
  }, [feedbackMap]);

  // Manage background ambient bed
  useEffect(() => {
    let cancelled = false;
    const opt = AMBIENT_OPTIONS.find((o) => o.id === ambientId);
    if (ambientNodeRef.current) {
      try {
        ambientNodeRef.current.src.stop();
        ambientNodeRef.current.src.disconnect();
        ambientNodeRef.current.gain.disconnect();
      } catch {
        // ignore
      }
      ambientNodeRef.current = null;
    }
    if (ambientId !== 'ambient_menu' && dynamicLayerRef.current.isRunning()) {
      dynamicLayerRef.current.stop();
      setDynamicMenuEnabled(false);
      setLastDynamicDetail('Desativado (disponivel sobre Menu Original)');
    }
    if (!opt?.url) return;
    (async () => {
      try {
        const ctx = await ensureCtx();
        const buf = await loadBuffer(opt.url!);
        if (cancelled) return;
        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.loop = true;
        const gain = ctx.createGain();
        gain.gain.value = ambientVol;
        src.connect(gain);
        gain.connect(ctx.destination);
        src.start();
        ambientNodeRef.current = { src, gain };
      } catch {
        // ignore autoplay wait
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [ambientId, ensureCtx, loadBuffer]);

  useEffect(() => {
    if (ambientNodeRef.current && ctxRef.current) {
      ambientNodeRef.current.gain.gain.setTargetAtTime(ambientVol, ctxRef.current.currentTime, 0.04);
    }
    dynamicLayerRef.current.setVolume(ambientVol, false);
  }, [ambientVol]);

  // Manage experimental Dynamic Menu Ambience layer
  const toggleDynamicMenuLayer = async (enable: boolean) => {
    if (!enable) {
      dynamicLayerRef.current.stop();
      setDynamicMenuEnabled(false);
      setLastDynamicDetail('Desativado (Menu Original estatico preservado)');
      return;
    }
    if (ambientId !== 'ambient_menu') {
      setAmbientId('ambient_menu');
    }
    try {
      const ctx = await ensureCtx();
      await dynamicLayerRef.current.start(ctx, {
        volume: ambientVol,
        onDetailTriggered: (d) => {
          setLastDynamicDetail(`Ultimo micro-detalhe: ${d.label}`);
        },
      });
      setDynamicMenuEnabled(true);
      setLastDynamicDetail('Ativo (aguardando proximo micro-detalhe organico...)');
    } catch (e: unknown) {
      setDynamicMenuEnabled(false);
      setLastDynamicDetail(`Erro ao ativar camada dinamica: ${String((e as Error)?.message || e)}`);
    }
  };

  const triggerDynamicDetailNow = async () => {
    try {
      const ctx = await ensureCtx();
      const d = await dynamicLayerRef.current.triggerNow(ctx);
      if (d) {
        setLastDynamicDetail(`Disparado manualmente: ${d.label}`);
      }
    } catch (e: unknown) {
      setLastDynamicDetail(`Erro: ${String((e as Error)?.message || e)}`);
    }
  };

  // Manage background music bed
  useEffect(() => {
    let cancelled = false;
    const opt = MUSIC_OPTIONS.find((o) => o.id === musicId);
    if (musicNodeRef.current) {
      try {
        musicNodeRef.current.src.stop();
        musicNodeRef.current.src.disconnect();
        musicNodeRef.current.gain.disconnect();
      } catch {
        // ignore
      }
      musicNodeRef.current = null;
    }
    if (!opt?.url) return;
    (async () => {
      try {
        const ctx = await ensureCtx();
        const buf = await loadBuffer(opt.url!);
        if (cancelled) return;
        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.loop = true;
        const gain = ctx.createGain();
        gain.gain.value = musicVol;
        src.connect(gain);
        gain.connect(ctx.destination);
        src.start();
        musicNodeRef.current = { src, gain };
      } catch {
        // ignore
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [musicId, ensureCtx, loadBuffer]);

  useEffect(() => {
    if (musicNodeRef.current && ctxRef.current) {
      musicNodeRef.current.gain.gain.setTargetAtTime(musicVol, ctxRef.current.currentTime, 0.04);
    }
  }, [musicVol]);

  const playUrl = useCallback(
    async (
      url: string,
      label: string,
      opts?: { matchGainDb?: number; stopPrevious?: boolean; loop?: boolean; extraGain?: number },
    ) => {
      try {
        if (opts?.stopPrevious !== false) {
          stopAllSfx();
        }
        const ctx = await ensureCtx();
        const buf = await loadBuffer(url);
        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.loop = Boolean(opts?.loop ?? loopEnabled);
        const gain = ctx.createGain();
        const eqGain = loudnessMatch && opts?.matchGainDb ? dbToGain(opts.matchGainDb) : 1.0;
        const finalGain = Math.min(1.8, Math.max(0.0, sfxVol * eqGain * (opts?.extraGain ?? 1.0)));
        gain.gain.value = finalGain;
        src.connect(gain);
        gain.connect(ctx.destination);
        activeSfxRef.current.add(src);
        src.onended = () => {
          activeSfxRef.current.delete(src);
          try {
            src.disconnect();
            gain.disconnect();
          } catch {
            // ignore
          }
        };
        setNowPlayingLabel(label);
        src.start();
      } catch (e: unknown) {
        setNowPlayingLabel(`Erro: ${String((e as Error)?.message || e)}`);
      }
    },
    [ensureCtx, loadBuffer, loopEnabled, loudnessMatch, sfxVol, stopAllSfx],
  );

  const itemsById = useMemo(() => {
    const m: Record<string, ReviewAssetItem> = {};
    for (const it of catalog?.items ?? []) m[it.id] = it;
    return m;
  }, [catalog]);

  const resolveSimCue = useCallback(
    (cueId: string): { url: string; gainDb: number; tag: string } => {
      const it = itemsById[cueId];
      if (!it) return { url: `/audio/${cueId}.ogg`, gainDb: 0, tag: 'Atual' };
      if (simMode === 'previous' && it.previous_url) {
        return { url: it.previous_url, gainDb: it.previous_match_gain_db, tag: 'Goal 06' };
      }
      return { url: it.current_url, gainDb: 0, tag: it.recipe_version || 'Atual' };
    },
    [itemsById, simMode],
  );

  const runSequence = useCallback(
    (steps: Array<{ delayMs: number; cueId: string; title: string }>) => {
      stopAllSfx();
      setSimRunning(true);
      let maxDelay = 0;
      for (const st of steps) {
        maxDelay = Math.max(maxDelay, st.delayMs);
        const resolved = resolveSimCue(st.cueId);
        const tid = window.setTimeout(() => {
          void playUrl(resolved.url, `${st.title} [${resolved.tag}]`, {
            matchGainDb: resolved.gainDb,
            stopPrevious: false,
            loop: false,
          });
        }, st.delayMs);
        simTimersRef.current.push(tid);
      }
      const endTid = window.setTimeout(() => {
        setSimRunning(false);
      }, maxDelay + 1800);
      simTimersRef.current.push(endTid);
    },
    [playUrl, resolveSimCue, stopAllSfx],
  );

  // 8 Contextual Sequence Simulators (+ Dynamic Menu panel = 9)
  const simulateFivePhases = () => {
    const steps: Array<{ delayMs: number; cueId: string; title: string }> = [
      { delayMs: 0, cueId: 'card_shuffle', title: '1/5 Despertar (Embaralhar)' },
      { delayMs: 620, cueId: 'card_deal_1', title: '1/5 Despertar (Carta 1)' },
      { delayMs: 1450, cueId: 'phase_revelacao', title: '2/5 Revelacao' },
      { delayMs: 3000, cueId: 'phase_convergencia', title: '3/5 Convergencia' },
    ];
    let offset = 4800;
    if (includeSealedInPhaseSim) {
      steps.push({ delayMs: 4450, cueId: 'sealed_unseal', title: '3/5+ Carta Selada Deslacrada' });
      offset = 6100;
    }
    steps.push(
      { delayMs: offset, cueId: 'phase_ascensao', title: '4/5 Ascensao' },
      { delayMs: offset + 1900, cueId: 'phase_river', title: '5/5 Destino' },
    );
    runSequence(steps);
  };

  const simulateCardSequence = () =>
    runSequence([
      { delayMs: 0, cueId: 'card_shuffle', title: 'Embaralhar' },
      { delayMs: 1100, cueId: 'card_deal_1', title: 'Distribuir 1' },
      { delayMs: 1450, cueId: 'card_deal_3', title: 'Distribuir 3 (Remediado)' },
      { delayMs: 1850, cueId: 'card_deal_4', title: 'Distribuir 4 (Remediado)' },
      { delayMs: 2350, cueId: 'card_move', title: 'Deslizar Carta' },
      { delayMs: 3100, cueId: 'card_flip', title: 'Virar Carta' },
      { delayMs: 3750, cueId: 'sealed_unseal', title: 'Deslacrar Carta Selada' },
    ]);

  const simulateUiActions = () =>
    runSequence([
      { delayMs: 0, cueId: 'ui_click', title: 'Clique UI 1' },
      { delayMs: 420, cueId: 'ui_click_2', title: 'Clique UI 2' },
      { delayMs: 880, cueId: 'ui_select', title: 'Selecionar UI' },
      { delayMs: 1450, cueId: 'grimoire_open', title: 'Abrir Grimorio' },
      { delayMs: 2350, cueId: 'grimoire_swap', title: 'Trocar Poder' },
      { delayMs: 3250, cueId: 'ui_cancel', title: 'Cancelar / Fechar' },
    ]);

  const simulatePowersAndResources = () =>
    runSequence([
      { delayMs: 0, cueId: 'concentrate_cast', title: 'Concentrar' },
      { delayMs: 950, cueId: 'arcana_gain', title: 'Ganho de Arcana' },
      { delayMs: 1800, cueId: 'focus_gain', title: '+1 Foco Arcano' },
      { delayMs: 2750, cueId: 'arcana_spend', title: 'Gasto de Arcana' },
      { delayMs: 3350, cueId: 'power_transmutacao', title: 'Transmutacao' },
      { delayMs: 4700, cueId: 'power_silencio', title: 'Silencio' },
      { delayMs: 6050, cueId: 'power_silencio_expire', title: 'Silencio Expira' },
      { delayMs: 7150, cueId: 'power_dissipacao', title: 'Dissipacao' },
    ]);

  const simulateProtectionAndReaction = () =>
    runSequence([
      { delayMs: 0, cueId: 'power_escudo_arcano', title: 'Escudo Arcano' },
      { delayMs: 1200, cueId: 'reaction_alert', title: 'Alerta de Reacao' },
      { delayMs: 2200, cueId: 'reaction_block_shield', title: 'Bloqueio por Escudo' },
      { delayMs: 3600, cueId: 'power_ancora', title: 'Ancora' },
      { delayMs: 4950, cueId: 'reaction_block_anchor', title: 'Bloqueio por Ancora' },
    ]);

  const simulateGuardians = () =>
    runSequence([
      { delayMs: 0, cueId: 'guardian_intro', title: 'Entrada de Guardiao' },
      { delayMs: 2100, cueId: 'guardian_bastiao', title: 'Ato I: Bastiao de Jade' },
      { delayMs: 3650, cueId: 'guardian_lente', title: 'Ato I: Lente do Oraculo' },
      { delayMs: 5150, cueId: 'guardian_sacrificio', title: 'Ato II: Tributo (v061)' },
      { delayMs: 6700, cueId: 'guardian_ampulheta', title: 'Ato II: Ampulheta Dourada' },
      { delayMs: 8300, cueId: 'guardian_fenda', title: 'Ato III: Fenda do Veu' },
      { delayMs: 9950, cueId: 'guardian_tear', title: 'Ato III: Tear Arcano' },
    ]);

  const simulateShowdown = () =>
    runSequence([
      { delayMs: 0, cueId: 'showdown_reveal', title: 'Abertura Showdown' },
      { delayMs: 1550, cueId: 'showdown_win', title: 'Vitoria (Canonico)' },
      { delayMs: 3600, cueId: 'showdown_tie', title: 'Empate' },
      { delayMs: 5200, cueId: 'showdown_lose', title: 'Derrota (Canonico)' },
    ]);

  const simulateJourneyProgression = () =>
    runSequence([
      { delayMs: 0, cueId: 'map_travel', title: 'Viagem no Mapa' },
      { delayMs: 1300, cueId: 'event_enter', title: 'Evento Narrativo' },
      { delayMs: 2800, cueId: 'merchant_buy', title: 'Compra no Mercador' },
      { delayMs: 4300, cueId: 'sanctuary_heal', title: 'Cura no Santuario' },
      { delayMs: 6150, cueId: 'upgrade_forge', title: 'Forja Arcana' },
      { delayMs: 7850, cueId: 'act_transition', title: 'Transicao de Dominio' },
      { delayMs: 10550, cueId: 'journey_victory', title: 'Vitoria da Jornada' },
    ]);

  // Filtering logic supporting all requested Goal 06.2 views
  const filteredItems = useMemo(() => {
    if (!catalog) return [];
    const q = searchQuery.trim().toLowerCase();
    return catalog.items.filter((it) => {
      if (quickFilter === 'pending_v062' && it.human_approval_status !== 'pending_human_review') return false;
      if (quickFilter === 'hist_rejected' && it.historical_v061_rating !== 'rejected') return false;
      if (quickFilter === 'hist_adjust' && it.historical_v061_rating !== 'adjust') return false;
      if (quickFilter === 'with_candidates' && it.candidates.length === 0) return false;
      if (quickFilter === 'cutoff_issues' && !it.mentions_cutoff) return false;
      if (
        quickFilter === 'approved_all' &&
        it.human_approval_status !== 'approved_definitive' &&
        it.human_approval_status !== 'approved_with_caveat'
      ) {
        return false;
      }
      if (
        quickFilter === 'unrated_context' &&
        it.human_approval_status !== 'unrated_context_pending' &&
        it.human_approval_status !== 'unrated_missing'
      ) {
        return false;
      }
      if (
        quickFilter === 'remediated' &&
        it.status !== 'remediated' &&
        it.status !== 'approved_v061' &&
        it.status !== 'remediated_v062'
      ) {
        return false;
      }
      if (categoryFilter !== 'all' && it.category !== categoryFilter) return false;
      if (
        q &&
        !it.id.toLowerCase().includes(q) &&
        !(it.friendly_name || '').toLowerCase().includes(q) &&
        !it.description.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [catalog, quickFilter, categoryFilter, searchQuery]);

  const selectedItem = itemsById[selectedId] || filteredItems[0] || catalog?.items[0] || null;

  const updateFeedback = (item: ReviewAssetItem, patch: Partial<FeedbackEntry>) => {
    setFeedbackMap((prev) => {
      const existing = prev[item.id];
      const safeVar = resolveSafeVariant(item, patch.preferredVariant ?? existing?.preferredVariant);
      const chosenCand = item.candidates.find((c) => c.direction === safeVar);
      const evaluatedSha = chosenCand?.sha256 || item.sha256;
      const evaluatedVer =
        safeVar === 'previous'
          ? '0.6.0-original'
          : safeVar === 'current'
          ? item.recipe_version || '0.6.2'
          : `${item.recipe_version || '0.6.2'} (${safeVar})`;

      return {
        ...prev,
        [item.id]: {
          rating: patch.rating ?? existing?.rating ?? 'unrated',
          preferredVariant: safeVar,
          note: patch.note ?? existing?.note ?? '',
          updatedAt: new Date().toISOString(),
          evaluatedSha256: evaluatedSha,
          evaluatedVersion: evaluatedVer,
        },
      };
    });
  };

  // Import Feedback JSON with schema & ID validation (fixes legacy invalid 'ritualistic' variants cleanly)
  const handleImportFeedbackFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !catalog) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as { evaluations?: Record<string, Partial<FeedbackEntry>> };
      if (!parsed || typeof parsed !== 'object' || !parsed.evaluations || typeof parsed.evaluations !== 'object') {
        setStatusBanner('JSON invalido: campo "evaluations" ausente.');
        return;
      }
      let imported = 0;
      let ignoredUnknown = 0;
      const nextMap: Record<string, FeedbackEntry> = { ...feedbackMap };
      for (const [aid, rawEntry] of Object.entries(parsed.evaluations)) {
        const item = itemsById[aid];
        if (!item) {
          ignoredUnknown += 1;
          continue;
        }
        const rawRating = rawEntry.rating;
        const validRating: RatingStatus =
          rawRating === 'approved' || rawRating === 'adjust' || rawRating === 'rejected' ? rawRating : 'unrated';
        nextMap[aid] = {
          rating: validRating,
          preferredVariant: resolveSafeVariant(item, rawEntry.preferredVariant),
          note: typeof rawEntry.note === 'string' ? rawEntry.note : '',
          updatedAt: typeof rawEntry.updatedAt === 'string' ? rawEntry.updatedAt : new Date().toISOString(),
          evaluatedSha256: rawEntry.evaluatedSha256 || item.sha256,
          evaluatedVersion: rawEntry.evaluatedVersion || item.recipe_version || '0.6.2',
        };
        imported += 1;
      }
      setFeedbackMap(nextMap);
      setStatusBanner(
        `[OK] Importados ${imported} registros validos${ignoredUnknown > 0 ? ` (${ignoredUnknown} IDs desconhecidos ignorados)` : ''}.`,
      );
      window.setTimeout(() => setStatusBanner(null), 5000);
    } catch (err: unknown) {
      setStatusBanner(`Erro ao importar JSON: ${String((err as Error)?.message || err)}`);
    }
  };

  const buildFeedbackExport = () => {
    const sanitized: Record<string, FeedbackEntry> = {};
    for (const [aid, entry] of Object.entries(feedbackMap)) {
      const item = itemsById[aid];
      if (!item) continue;
      const safeVar = resolveSafeVariant(item, entry.preferredVariant);
      const cand = item.candidates.find((c) => c.direction === safeVar);
      sanitized[aid] = {
        ...entry,
        preferredVariant: safeVar,
        evaluatedSha256: cand?.sha256 || item.sha256,
        evaluatedVersion: entry.evaluatedVersion || item.recipe_version || '0.6.2',
      };
    }
    return JSON.stringify(
      {
        tool: 'Arcane Audio Lab (Goal 06.2)',
        exported_at: new Date().toISOString(),
        catalog_version: catalog?.version || '0.6.2',
        evaluations: sanitized,
      },
      null,
      2,
    );
  };

  const handleDownloadFeedback = () => {
    const blob = new Blob([buildFeedbackExport()], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'arcane_poker_audio_feedback_v062.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCopyFeedback = async () => {
    try {
      await navigator.clipboard.writeText(buildFeedbackExport());
      setStatusBanner('[OK] JSON v062 copiado para a area de transferencia.');
      window.setTimeout(() => setStatusBanner(null), 3000);
    } catch {
      setStatusBanner('Use Exportar JSON para baixar o arquivo.');
    }
  };

  const ratedCount = Object.values(feedbackMap).filter((f) => f.rating !== 'unrated').length;
  const curFb = selectedItem
    ? {
        rating: (feedbackMap[selectedItem.id]?.rating ?? 'unrated') as RatingStatus,
        preferredVariant: resolveSafeVariant(selectedItem, feedbackMap[selectedItem.id]?.preferredVariant),
        note: feedbackMap[selectedItem.id]?.note ?? '',
        updatedAt: feedbackMap[selectedItem.id]?.updatedAt ?? '',
      }
    : null;
  const curValidVariants = selectedItem ? getValidVariantOptions(selectedItem) : [];

  return (
    <div
      data-testid="audio-lab-screen"
      style={{
        minHeight: '100vh',
        background: 'radial-gradient(circle at top, #1b1726 0%, #0e0c14 70%)',
        color: '#f2ead7',
        padding: '16px 20px 28px',
        fontFamily: 'var(--font-ui, Inter, sans-serif)',
      }}
    >
      {/* Hidden JSON Import Input */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".json,application/json"
        style={{ display: 'none' }}
        onChange={handleImportFeedbackFile}
        data-testid="input-audiolab-import-file"
      />

      {/* Header */}
      <header
        className="pixel-panel"
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '12px',
          padding: '12px 16px',
          marginBottom: '14px',
        }}
      >
        <div>
          <div style={{ fontSize: '0.72rem', letterSpacing: '0.12em', color: '#e5be67', textTransform: 'uppercase' }}>
            Ferramenta Interna de Avaliacao Sonora · Goal 06.2 (Identidade Cristalina + Ritualistica)
          </div>
          <h1 style={{ margin: '2px 0 0', fontSize: '1.25rem', fontFamily: 'var(--font-display, Cinzel, serif)' }}>
            Arcane Audio Lab v0.6.2
          </h1>
          <div style={{ fontSize: '0.78rem', color: '#c4bba5' }}>
            {catalog
              ? `${catalog.total_assets} assets (${catalog.approved_v061_count ?? 10} consolidados 06.1, ${catalog.remediated_v062_count ?? 0} remediados 06.2, ${catalog.optional_alt_count ?? 0} com alternativas opcionais)`
              : 'Carregando catalogo...'}
          </div>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={stopAllSfx}
            data-testid="btn-audiolab-stop"
          >
            Parar SFX
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => {
              stopAllSfx();
              setAmbientId('none');
              setMusicId('none');
              void toggleDynamicMenuLayer(false);
            }}
          >
            Silenciar Tudo
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => fileInputRef.current?.click()}
            data-testid="btn-audiolab-import"
          >
            Importar JSON
          </button>
          <button
            type="button"
            className="btn btn-arcane btn-sm"
            onClick={handleDownloadFeedback}
            data-testid="btn-audiolab-export"
          >
            Exportar Feedback ({ratedCount})
          </button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={handleCopyFeedback}>
            Copiar JSON
          </button>
          <button type="button" className="btn btn-secondary btn-sm" onClick={onBack} data-testid="btn-audiolab-back">
            <CloseIcon size={13} />
            <span>Voltar ao Menu</span>
          </button>
        </div>
      </header>

      {loadError && (
        <div className="pixel-panel" style={{ padding: '12px', marginBottom: '12px', color: '#ff9b9b' }}>
          Erro ao carregar catalogo: {loadError}
        </div>
      )}

      {statusBanner && (
        <div
          className="pixel-panel-inset"
          data-testid="audiolab-status-banner"
          style={{ padding: '8px 12px', marginBottom: '12px', color: '#4be3a0', fontSize: '0.82rem' }}
        >
          {statusBanner}
        </div>
      )}

      {/* Context Beds + Dynamic Menu Experiment + Contextual Simulators */}
      <section
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(330px, 1fr))',
          gap: '12px',
          marginBottom: '14px',
        }}
      >
        {/* Mixer, One-Click Music Duel Test & Experimental Dynamic Menu */}
        <div className="pixel-panel-inset" style={{ padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
            <strong style={{ color: '#f0cf7b', fontSize: '0.88rem' }}>Contexto Acustico & Teste sobre Musica</strong>
            <span style={{ fontSize: '0.74rem', color: '#9ee8c4' }} data-testid="audiolab-now-playing">
              {nowPlayingLabel}
            </span>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
            <label style={{ fontSize: '0.76rem', display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <span>Ambiente de Fundo</span>
              <select
                value={ambientId}
                onChange={(e) => setAmbientId(e.target.value)}
                data-testid="select-audiolab-ambient"
                style={{ background: '#14111d', color: '#f2ead7', border: '1px solid #594b34', padding: '5px' }}
              >
                {AMBIENT_OPTIONS.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.label}
                  </option>
                ))}
              </select>
            </label>
            <label style={{ fontSize: '0.76rem', display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <span>Musica Atmosferica</span>
              <select
                value={musicId}
                onChange={(e) => setMusicId(e.target.value)}
                data-testid="select-audiolab-music"
                style={{ background: '#14111d', color: '#f2ead7', border: '1px solid #594b34', padding: '5px' }}
              >
                {MUSIC_OPTIONS.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '10px', fontSize: '0.74rem' }}>
            <label>
              SFX: {Math.round(sfxVol * 100)}%
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(sfxVol * 100)}
                onChange={(e) => setSfxVol(Number(e.target.value) / 100)}
                style={{ width: '100%' }}
              />
            </label>
            <label>
              Ambiente: {Math.round(ambientVol * 100)}%
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(ambientVol * 100)}
                onChange={(e) => setAmbientVol(Number(e.target.value) / 100)}
                style={{ width: '100%' }}
              />
            </label>
            <label>
              Musica: {Math.round(musicVol * 100)}%
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(musicVol * 100)}
                onChange={(e) => setMusicVol(Number(e.target.value) / 100)}
                style={{ width: '100%' }}
              />
            </label>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', fontSize: '0.76rem', alignItems: 'center' }}>
            <button
              type="button"
              className={musicId === 'music_duel' ? 'btn btn-arcane btn-sm' : 'btn btn-secondary btn-sm'}
              onClick={() => setMusicId((cur) => (cur === 'music_duel' ? 'none' : 'music_duel'))}
              data-testid="btn-toggle-music-duel"
            >
              {musicId === 'music_duel' ? 'Musica de Duelo: LIGADA' : 'Testar sobre Musica de Duelo'}
            </button>
            <label style={{ display: 'flex', gap: '5px', alignItems: 'center', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={loudnessMatch}
                onChange={(e) => setLoudnessMatch(e.target.checked)}
                data-testid="toggle-audiolab-loudness-match"
              />
              <span>Igualar Loudness A/B</span>
            </label>
            <label style={{ display: 'flex', gap: '5px', alignItems: 'center', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={loopEnabled}
                onChange={(e) => setLoopEnabled(e.target.checked)}
                data-testid="toggle-audiolab-loop"
              />
              <span>Loop SFX</span>
            </label>
          </div>

          {/* Experimental Dynamic Menu Ambience Comparison Bar */}
          <div
            data-testid="dynamic-menu-experiment-panel"
            style={{
              marginTop: '4px',
              padding: '8px 10px',
              borderRadius: '4px',
              background: '#171422',
              border: dynamicMenuEnabled ? '1px solid #4be3a0' : '1px solid #3c3448',
              display: 'flex',
              flexDirection: 'column',
              gap: '6px',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '6px' }}>
              <span style={{ fontSize: '0.74rem', color: '#f0cf7b', fontWeight: 700 }}>
                Experimento: Menu Original vs Dinamico (Nao Promovido)
              </span>
              <div style={{ display: 'flex', gap: '6px' }}>
                <button
                  type="button"
                  className={dynamicMenuEnabled ? 'btn btn-arcane btn-sm' : 'btn btn-secondary btn-sm'}
                  onClick={() => void toggleDynamicMenuLayer(!dynamicMenuEnabled)}
                  data-testid="btn-toggle-dynamic-menu"
                >
                  {dynamicMenuEnabled ? 'Dinamico: LIGADO' : 'Ativar Camada Dinamica'}
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => void triggerDynamicDetailNow()}
                  data-testid="btn-trigger-dynamic-detail"
                >
                  Disparar Detalhe
                </button>
              </div>
            </div>
            <div style={{ fontSize: '0.71rem', color: '#bfb6a2' }} data-testid="dynamic-menu-status">
              {lastDynamicDetail}
            </div>
          </div>
        </div>

        {/* 8 Contextual Sequence Simulators */}
        <div className="pixel-panel-inset" style={{ padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
            <strong style={{ color: '#f0cf7b', fontSize: '0.88rem' }}>Simuladores Contextuais de Gameplay</strong>
            <select
              value={simMode}
              onChange={(e) => setSimMode(e.target.value as SimMode)}
              data-testid="select-audiolab-sim-direction"
              style={{ background: '#14111d', color: '#f2ead7', border: '1px solid #594b34', padding: '4px 6px', fontSize: '0.76rem' }}
            >
              <option value="current">Canonico Atual (Goal 06.2)</option>
              <option value="previous">Referencia Anterior (Goal 06)</option>
            </select>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
            <button type="button" className="btn btn-arcane btn-sm" onClick={simulateFivePhases} data-testid="btn-sim-phases">
              <PlayIcon size={11} />
              <span>5 Fases</span>
            </button>
            <button type="button" className="btn btn-secondary btn-sm" onClick={simulateCardSequence} data-testid="btn-sim-cards">
              <PlayIcon size={11} />
              <span>Cartas & Selada</span>
            </button>
            <button type="button" className="btn btn-secondary btn-sm" onClick={simulateUiActions} data-testid="btn-sim-ui">
              <PlayIcon size={11} />
              <span>Acoes de UI</span>
            </button>
            <button type="button" className="btn btn-secondary btn-sm" onClick={simulatePowersAndResources} data-testid="btn-sim-powers">
              <PlayIcon size={11} />
              <span>Poderes & Recursos</span>
            </button>
            <button type="button" className="btn btn-secondary btn-sm" onClick={simulateProtectionAndReaction} data-testid="btn-sim-reactions">
              <PlayIcon size={11} />
              <span>Protecao & Reacao</span>
            </button>
            <button type="button" className="btn btn-secondary btn-sm" onClick={simulateGuardians} data-testid="btn-sim-guardians">
              <PlayIcon size={11} />
              <span>6 Guardioes</span>
            </button>
            <button type="button" className="btn btn-secondary btn-sm" onClick={simulateShowdown} data-testid="btn-sim-showdown">
              <PlayIcon size={11} />
              <span>Showdown</span>
            </button>
            <button type="button" className="btn btn-secondary btn-sm" onClick={simulateJourneyProgression} data-testid="btn-sim-journey">
              <PlayIcon size={11} />
              <span>Progressao Jornada</span>
            </button>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.74rem', color: '#bfb6a2' }}>
            <label style={{ display: 'flex', gap: '6px', alignItems: 'center', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={includeSealedInPhaseSim}
                onChange={(e) => setIncludeSealedInPhaseSim(e.target.checked)}
              />
              <span>Incluir Carta Selada nas 5 Fases</span>
            </label>
            {simRunning && <span style={{ color: '#f0cf7b' }}>[Simulacao em curso]</span>}
          </div>
        </div>
      </section>

      {/* Main Split: Catalog Browser + Detailed A/B Inspector */}
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(300px, 390px) 1fr', gap: '14px', alignItems: 'start' }}>
        {/* Left: Filters + Asset List */}
        <aside className="pixel-panel-inset" style={{ padding: '10px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar por ID, nome ou descricao (ex: silencio, pacto, guarda)..."
            data-testid="input-audiolab-search"
            style={{
              width: '100%',
              boxSizing: 'border-box',
              background: '#120f1a',
              color: '#f2ead7',
              border: '1px solid #594b34',
              padding: '7px 9px',
              fontSize: '0.8rem',
            }}
          />

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
            {QUICK_FILTERS.map((f) => (
              <button
                key={f.key}
                type="button"
                onClick={() => setQuickFilter(f.key)}
                data-testid={`filter-cat-${f.key}`}
                style={{
                  fontSize: '0.69rem',
                  padding: '3px 7px',
                  borderRadius: '3px',
                  border: quickFilter === f.key ? '1px solid #f0cf7b' : '1px solid #3c3448',
                  background: quickFilter === f.key ? '#2e2438' : '#171320',
                  color: quickFilter === f.key ? '#fff2c2' : '#c8c0ae',
                  cursor: 'pointer',
                }}
              >
                {f.label}
              </button>
            ))}
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            data-testid="select-audiolab-category"
            style={{ background: '#14111d', color: '#f2ead7', border: '1px solid #4a3f34', padding: '5px', fontSize: '0.76rem' }}
          >
            {CATEGORY_OPTIONS.map((c) => (
              <option key={c.key} value={c.key}>
                {c.label}
              </option>
            ))}
          </select>

          <div style={{ fontSize: '0.72rem', color: '#a89f8d' }}>
            Mostrando {filteredItems.length} de {catalog?.total_assets ?? 91} assets
          </div>

          <div
            style={{
              maxHeight: '560px',
              overflowY: 'auto',
              display: 'flex',
              flexDirection: 'column',
              gap: '4px',
              paddingRight: '4px',
            }}
            data-testid="audiolab-asset-list"
          >
            {filteredItems.map((it) => {
              const fb = feedbackMap[it.id];
              const active = selectedItem?.id === it.id;
              return (
                <div
                  key={it.id}
                  onClick={() => setSelectedId(it.id)}
                  data-testid={`audiolab-row-${it.id}`}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '6px',
                    padding: '6px 8px',
                    borderRadius: '4px',
                    cursor: 'pointer',
                    background: active ? '#282036' : '#15121d',
                    border: active ? '1px solid #c99f49' : '1px solid #2b2535',
                  }}
                >
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ fontSize: '0.78rem', color: '#fff3c4', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {it.friendly_name || it.id}
                    </div>
                    <div style={{ fontSize: '0.67rem', fontFamily: 'var(--font-mono, monospace)', color: '#a89f8d', display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                      <span>{it.id}</span>
                      <span>{it.duration_sec.toFixed(2)}s</span>
                      {it.checkpoint && <span>[{it.checkpoint}]</span>}
                      {it.mentions_cutoff && <span style={{ color: '#ffb870' }}>[CAUDA]</span>}
                      {fb && fb.rating !== 'unrated' && (
                        <span style={{ color: fb.rating === 'approved' ? '#4be3a0' : fb.rating === 'rejected' ? '#ff8b8b' : '#f0cf7b' }}>
                          [v062:{fb.rating.toUpperCase()}]
                        </span>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedId(it.id);
                      void playUrl(it.current_url, `Atual: ${it.friendly_name || it.id}`);
                    }}
                    title="Reproduzir versao atual"
                    data-testid={`btn-quick-play-${it.id}`}
                  >
                    <PlayIcon size={11} />
                  </button>
                </div>
              );
            })}
            {filteredItems.length === 0 && (
              <div style={{ fontSize: '0.78rem', color: '#9e9686', padding: '12px' }}>
                Nenhum asset corresponde ao filtro atual.
              </div>
            )}
          </div>
        </aside>

        {/* Right: Selected Asset Context, Historical vs Current A/B, Candidates & Evaluation */}
        <main className="pixel-panel" style={{ padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {selectedItem ? (
            <>
              {/* Title, Status & Acoustic Summary */}
              <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px', borderBottom: '1px solid #352d40', paddingBottom: '10px' }}>
                <div style={{ flex: '1 1 320px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <h2 style={{ margin: 0, fontSize: '1.12rem', color: '#fff2c2' }}>
                      {selectedItem.friendly_name || selectedItem.id}
                    </h2>
                    <span style={{ fontSize: '0.71rem', fontFamily: 'var(--font-mono, monospace)', color: '#c4bba5' }}>
                      ({selectedItem.id})
                    </span>
                    {(() => {
                      const b = formatApprovalBadge(selectedItem);
                      return (
                        <span
                          data-testid="audiolab-approval-badge"
                          style={{
                            fontSize: '0.68rem',
                            padding: '2px 7px',
                            borderRadius: '3px',
                            background: b.bg,
                            border: `1px solid ${b.color}`,
                            color: b.color,
                          }}
                        >
                          {b.text}
                        </span>
                      );
                    })()}
                    <span style={{ fontSize: '0.68rem', padding: '2px 7px', borderRadius: '3px', background: '#182b24', border: '1px solid #3a7c5e', color: '#b7f5d8' }}>
                      {CREATION_LABELS[selectedItem.creation_type] || selectedItem.creation_type}
                    </span>
                  </div>
                  <p style={{ margin: '6px 0 0', fontSize: '0.84rem', color: '#d9d0bd' }}>{selectedItem.description}</p>
                  {selectedItem.musical_mode && (
                    <div style={{ fontSize: '0.74rem', color: '#9ecbff', marginTop: '3px' }}>
                      Paleta / Tonalidade: {selectedItem.musical_mode} · Versao: {selectedItem.recipe_version || '0.6.0'}
                    </div>
                  )}
                </div>

                <div style={{ fontSize: '0.72rem', color: '#b8ae99', textAlign: 'right', fontFamily: 'var(--font-mono, monospace)' }}>
                  <div>Duracao: {selectedItem.duration_sec.toFixed(3)}s</div>
                  <div>True Peak: {selectedItem.true_peak_dbtp.toFixed(1)} dBTP</div>
                  <div>Active RMS: {selectedItem.active_rms_dbfs.toFixed(1)} dBFS</div>
                  <div>SHA-256: {selectedItem.sha256.slice(0, 12)}</div>
                </div>
              </div>

              {/* Real Playback Context + Real Screen Preview */}
              <div
                className="pixel-panel-inset"
                data-testid="audiolab-context-card"
                style={{
                  padding: '10px 12px',
                  display: 'grid',
                  gridTemplateColumns: selectedItem.screenshot_url ? '1fr 180px' : '1fr',
                  gap: '12px',
                  alignItems: 'center',
                }}
              >
                <div style={{ display: 'flex', flexDirection: 'column', gap: '5px', fontSize: '0.78rem' }}>
                  <div>
                    <strong style={{ color: '#f0cf7b' }}>Onde toca no jogo: </strong>
                    <span style={{ color: '#e6decb' }}>{selectedItem.playback_context}</span>
                  </div>
                  {selectedItem.intervention_note && (
                    <div>
                      <strong style={{ color: '#9ee8c4' }}>Intervencao Goal 06.2: </strong>
                      <span style={{ color: '#d4ccba' }}>{selectedItem.intervention_note}</span>
                    </div>
                  )}
                  <div style={{ fontSize: '0.74rem', color: '#b8ae99' }}>
                    <strong>Historico Goal 06.1: </strong>
                    <span>
                      {(selectedItem.historical_v061_rating || 'missing').toUpperCase()}
                      {selectedItem.historical_v061_preferred_variant
                        ? ` (variante consolidada: ${selectedItem.historical_v061_preferred_variant})`
                        : ''}
                      {selectedItem.historical_v061_note ? ` — "${selectedItem.historical_v061_note}"` : ' — sem observacao textual'}
                    </span>
                  </div>
                </div>
                {selectedItem.screenshot_url && (
                  <img
                    src={selectedItem.screenshot_url}
                    alt={`Contexto real de ${selectedItem.friendly_name || selectedItem.id}`}
                    data-testid="audiolab-context-screenshot"
                    style={{
                      width: '100%',
                      height: '102px',
                      objectFit: 'cover',
                      borderRadius: '4px',
                      border: '1px solid #594b34',
                    }}
                  />
                )}
              </div>

              {/* Direct A/B Players: Canonical Current vs Archived Goal 06 */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: '10px' }}>
                <div className="pixel-panel-inset" style={{ padding: '10px 12px', borderColor: '#4be3a0' }}>
                  <div style={{ fontSize: '0.72rem', color: '#4be3a0', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
                    Canonico Atual em Producao
                  </div>
                  <div style={{ fontSize: '0.76rem', color: '#d9d0bd', margin: '4px 0 8px' }}>
                    Versao {selectedItem.recipe_version || '0.6.0'} · degrau 30ms: {selectedItem.current_tail_cliff_db ?? '-'} dB
                  </div>
                  <button
                    type="button"
                    className="btn btn-arcane btn-sm"
                    onClick={() => void playUrl(selectedItem.current_url, `Canonico: ${selectedItem.id}`)}
                    data-testid="btn-play-current"
                  >
                    <PlayIcon size={12} />
                    <span>Tocar Canonico</span>
                  </button>
                </div>

                {selectedItem.previous_url && (
                  <div className="pixel-panel-inset" style={{ padding: '10px 12px', borderColor: '#a86b58' }}>
                    <div style={{ fontSize: '0.72rem', color: '#f0a68b', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
                      Original Goal 06 Arquivado (0895abb)
                    </div>
                    <div style={{ fontSize: '0.76rem', color: '#d9d0bd', margin: '4px 0 8px' }}>
                      {selectedItem.previous_metrics
                        ? `${selectedItem.previous_metrics.duration_sec.toFixed(2)}s · degrau 30ms: ${selectedItem.previous_metrics.max_30ms_cliff_db} dB · comp A/B: ${selectedItem.previous_match_gain_db >= 0 ? '+' : ''}${selectedItem.previous_match_gain_db} dB`
                        : 'Arquivo original do commit 0895abb'}
                    </div>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() =>
                        void playUrl(selectedItem.previous_url!, `Original Goal 06: ${selectedItem.id}`, {
                          matchGainDb: selectedItem.previous_match_gain_db,
                        })
                      }
                      data-testid="btn-play-previous"
                    >
                      <PlayIcon size={12} />
                      <span>Tocar Original (Goal 06)</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Candidate Variants Grid */}
              {selectedItem.candidates.length > 0 && (
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '8px', color: '#f0cf7b', fontSize: '0.86rem', fontWeight: 700 }}>
                    <LabChartIcon size={14} />
                    <span>Candidatos & Alternativas A/B ({selectedItem.candidates.length})</span>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '10px' }}>
                    {selectedItem.candidates.map((c) => (
                      <div
                        key={c.direction}
                        className="pixel-panel-inset"
                        data-testid={`candidate-card-${c.direction}`}
                        style={{
                          padding: '10px 12px',
                          display: 'flex',
                          flexDirection: 'column',
                          justifyContent: 'space-between',
                          gap: '8px',
                          borderColor: c.is_recommended ? '#e5be67' : '#3a3248',
                        }}
                      >
                        <div>
                          <div style={{ display: 'flex', justifyContent: 'space-between', gap: '6px', alignItems: 'center' }}>
                            <strong style={{ fontSize: '0.82rem', color: '#fff3c4' }}>{c.label}</strong>
                            {c.is_recommended && (
                              <span style={{ fontSize: '0.65rem', color: '#4be3a0', border: '1px solid #3c8c68', padding: '1px 5px', borderRadius: '3px' }}>
                                INSTALADO
                              </span>
                            )}
                            {c.is_optional_alternative && (
                              <span style={{ fontSize: '0.65rem', color: '#8ad8ff', border: '1px solid #4880a8', padding: '1px 5px', borderRadius: '3px' }}>
                                OPCIONAL
                              </span>
                            )}
                          </div>
                          <div style={{ fontSize: '0.73rem', color: '#c4bba5', marginTop: '4px' }}>{c.description}</div>
                          <div style={{ fontSize: '0.69rem', color: '#9c9382', fontFamily: 'var(--font-mono, monospace)', marginTop: '6px' }}>
                            {c.duration_sec.toFixed(2)}s · pk {c.true_peak_dbtp.toFixed(1)} dBTP · cliff {c.max_30ms_cliff_db} dB · comp{' '}
                            {c.match_gain_db >= 0 ? '+' : ''}
                            {c.match_gain_db} dB
                          </div>
                        </div>

                        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                          <button
                            type="button"
                            className="btn btn-arcane btn-sm"
                            onClick={() =>
                              void playUrl(c.file_url, `Candidato ${c.label}: ${selectedItem.id}`, {
                                matchGainDb: c.match_gain_db,
                              })
                            }
                            data-testid={`btn-play-candidate-${c.direction}`}
                          >
                            <PlayIcon size={12} />
                            <span>Ouvir</span>
                          </button>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={() =>
                              updateFeedback(selectedItem, {
                                preferredVariant: c.direction,
                                rating: curFb?.rating === 'unrated' ? 'approved' : curFb?.rating || 'approved',
                              })
                            }
                          >
                            Preferir
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Owner Perceptual Evaluation Form (v062 — Fixed Variant Selector!) */}
              {curFb && (
                <div className="pixel-panel-inset" style={{ padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
                    <strong style={{ fontSize: '0.86rem', color: '#f0cf7b' }}>
                      Avaliacao Humana Atual (v062) — {selectedItem.id}
                    </strong>
                    {selectedItem.human_approval_status === 'approved_definitive' && (
                      <span style={{ fontSize: '0.72rem', color: '#4be3a0' }}>
                        Ja consolidado e travado — nao exige reavaliacao.
                      </span>
                    )}
                  </div>

                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
                    {([
                      ['approved', 'Aprovado'],
                      ['adjust', 'Ajustar'],
                      ['rejected', 'Rejeitado'],
                      ['unrated', 'Sem Avaliacao'],
                    ] as Array<[RatingStatus, string]>).map(([val, lbl]) => (
                      <button
                        key={val}
                        type="button"
                        onClick={() => updateFeedback(selectedItem, { rating: val })}
                        data-testid={`btn-rate-${val}`}
                        style={{
                          padding: '5px 10px',
                          fontSize: '0.76rem',
                          borderRadius: '4px',
                          cursor: 'pointer',
                          border: curFb.rating === val ? '1px solid #f0cf7b' : '1px solid #3c3448',
                          background: curFb.rating === val ? '#332844' : '#171320',
                          color: curFb.rating === val ? '#fff3c4' : '#c8c0ae',
                        }}
                      >
                        {lbl}
                      </button>
                    ))}

                    <label style={{ fontSize: '0.76rem', display: 'flex', gap: '6px', alignItems: 'center', marginLeft: 'auto' }}>
                      <span>Versao preferida:</span>
                      <select
                        value={curFb.preferredVariant}
                        onChange={(e) => updateFeedback(selectedItem, { preferredVariant: e.target.value })}
                        data-testid="select-audiolab-preferred-variant"
                        style={{ background: '#14111d', color: '#f2ead7', border: '1px solid #594b34', padding: '4px 6px' }}
                      >
                        {curValidVariants.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>

                  <textarea
                    rows={2}
                    value={curFb.note}
                    onChange={(e) => updateFeedback(selectedItem, { note: e.target.value })}
                    placeholder="Observacoes de escuta (timbre, encerramento natural, aderencia a identidade Cristalina + Ritualistica, equilibrio sobre a musica)..."
                    data-testid="input-audiolab-note"
                    style={{
                      width: '100%',
                      boxSizing: 'border-box',
                      background: '#120f1a',
                      color: '#f2ead7',
                      border: '1px solid #4a3f34',
                      padding: '8px',
                      fontSize: '0.8rem',
                      fontFamily: 'inherit',
                    }}
                  />
                </div>
              )}
            </>
          ) : (
            <div style={{ padding: '24px', color: '#a89f8d' }}>Selecione um asset na lista para inspecionar.</div>
          )}
        </main>
      </div>
    </div>
  );
};
