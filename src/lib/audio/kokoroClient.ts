import type { KokoroVoiceId } from './voiceCast';

export type KokoroEngineStatus = 'idle' | 'loading' | 'ready' | 'error';

export interface KokoroEngineState {
  status: KokoroEngineStatus;
  progress: number;
  enabled: boolean;
  error?: string;
}

const KOKORO_PREF_KEY = 'toeic_kokoro_ai_enabled_v1';
const MAX_CACHED_BLOBS = 80;

type StateListener = (state: KokoroEngineState) => void;

let worker: Worker | null = null;
let requestCounter = 0;

const listeners = new Set<StateListener>();
const pendingRequests = new Map<
  string,
  {
    resolve: (url: string | null) => void;
    timerId: number;
  }
>();
const inflightByKey = new Map<string, Promise<string | null>>();
const blobUrlCache = new Map<string, string>();

export function shouldAutoLoadKokoro(): boolean {
  if (typeof window === 'undefined' || typeof Worker === 'undefined') {
    return false;
  }
  if (import.meta.env.MODE === 'test') {
    return false;
  }
  try {
    const saved = localStorage.getItem(KOKORO_PREF_KEY);
    if (saved === '0') {
      return false;
    }
    if (saved === '1') {
      return true;
    }
  } catch {
    // Ignore storage read errors
  }

  const nav = navigator as Navigator & {
    deviceMemory?: number;
    connection?: { saveData?: boolean; effectiveType?: string };
  };
  if (nav.connection?.saveData) {
    return false;
  }
  if (typeof nav.deviceMemory === 'number' && nav.deviceMemory < 4) {
    return false;
  }
  const isMobileUa = /Android|iPhone|iPad|iPod/i.test(nav.userAgent ?? '');
  if (isMobileUa && typeof nav.deviceMemory !== 'number') {
    return false;
  }
  return true;
}

let state: KokoroEngineState = {
  status: 'idle',
  progress: 0,
  enabled: shouldAutoLoadKokoro(),
};

function notifyListeners(): void {
  const snapshot = { ...state };
  for (const listener of listeners) {
    try {
      listener(snapshot);
    } catch {
      // Ignore subscriber errors
    }
  }
}

function updateState(patch: Partial<KokoroEngineState>): void {
  state = { ...state, ...patch };
  notifyListeners();
}

function makeCacheKey(
  text: string,
  voice: KokoroVoiceId,
  speed: number,
): string {
  return `${voice}|${speed.toFixed(2)}|${text.trim().toLowerCase()}`;
}

function putCachedUrl(key: string, url: string): void {
  if (blobUrlCache.has(key)) {
    const old = blobUrlCache.get(key)!;
    blobUrlCache.delete(key);
    if (old !== url) {
      URL.revokeObjectURL(old);
    }
  }
  blobUrlCache.set(key, url);
  while (blobUrlCache.size > MAX_CACHED_BLOBS) {
    const oldestKey = blobUrlCache.keys().next().value;
    if (!oldestKey) {
      break;
    }
    const oldestUrl = blobUrlCache.get(oldestKey);
    blobUrlCache.delete(oldestKey);
    if (oldestUrl) {
      URL.revokeObjectURL(oldestUrl);
    }
  }
}

function ensureWorker(): Worker | null {
  if (typeof Worker === 'undefined' || import.meta.env.MODE === 'test') {
    return null;
  }
  if (worker) {
    return worker;
  }
  try {
    const w = new Worker(
      new URL('../../workers/kokoroTts.worker.ts', import.meta.url),
      { type: 'module' },
    );
    w.onmessage = (event: MessageEvent) => {
      const data = event.data as {
        type: string;
        progress?: number;
        error?: string;
        requestId?: string;
        buffer?: ArrayBuffer;
        mimeType?: string;
      };
      if (!data) {
        return;
      }
      if (data.type === 'loading') {
        updateState({ status: 'loading', error: undefined });
      } else if (data.type === 'progress') {
        updateState({
          status: 'loading',
          progress: Math.max(state.progress, data.progress ?? 0),
        });
      } else if (data.type === 'ready') {
        updateState({ status: 'ready', progress: 100, error: undefined });
      } else if (data.type === 'error') {
        updateState({
          status: 'error',
          error: data.error ?? 'Không thể tải giọng AI',
        });
      } else if (data.type === 'generated' && data.requestId && data.buffer) {
        const pending = pendingRequests.get(data.requestId);
        if (pending) {
          window.clearTimeout(pending.timerId);
          pendingRequests.delete(data.requestId);
          const blob = new Blob([data.buffer], {
            type: data.mimeType || 'audio/wav',
          });
          const url = URL.createObjectURL(blob);
          pending.resolve(url);
        }
      } else if (data.type === 'generate_error' && data.requestId) {
        const pending = pendingRequests.get(data.requestId);
        if (pending) {
          window.clearTimeout(pending.timerId);
          pendingRequests.delete(data.requestId);
          pending.resolve(null);
        }
      }
    };
    w.onerror = () => {
      updateState({ status: 'error', error: 'Web Worker AI bị gián đoạn' });
    };
    worker = w;
    return w;
  } catch {
    updateState({ status: 'error', error: 'Trình duyệt không hỗ trợ Worker' });
    return null;
  }
}

export function getKokoroState(): KokoroEngineState {
  return { ...state };
}

export function subscribeKokoroState(listener: StateListener): () => void {
  listeners.add(listener);
  listener({ ...state });
  return () => {
    listeners.delete(listener);
  };
}

export function initKokoroEngine(forceEnable = false): void {
  if (forceEnable) {
    try {
      localStorage.setItem(KOKORO_PREF_KEY, '1');
    } catch {
      // Ignore storage errors
    }
    updateState({ enabled: true });
  }
  if (!state.enabled && !forceEnable) {
    return;
  }
  if (state.status === 'loading' || state.status === 'ready') {
    return;
  }
  const w = ensureWorker();
  if (!w) {
    return;
  }
  updateState({ status: 'loading', progress: 0, error: undefined });
  w.postMessage({ type: 'load' });
}

export function setKokoroEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(KOKORO_PREF_KEY, enabled ? '1' : '0');
  } catch {
    // Ignore storage errors
  }
  updateState({ enabled });
  if (enabled && state.status !== 'ready' && state.status !== 'loading') {
    initKokoroEngine(true);
  }
}

export function getCachedKokoroAudioUrl(
  text: string,
  voice: KokoroVoiceId,
  speed: number = 1,
): string | null {
  const key = makeCacheKey(text, voice, speed);
  return blobUrlCache.get(key) ?? null;
}

export function synthesizeKokoroAudio(
  text: string,
  voice: KokoroVoiceId,
  speed: number = 1,
  timeoutMs = 8000,
): Promise<string | null> {
  const trimmed = text.trim();
  if (!trimmed || !state.enabled || state.status !== 'ready') {
    return Promise.resolve(null);
  }

  const key = makeCacheKey(trimmed, voice, speed);
  const cached = blobUrlCache.get(key);
  if (cached) {
    return Promise.resolve(cached);
  }
  const existing = inflightByKey.get(key);
  if (existing) {
    return existing;
  }

  const w = ensureWorker();
  if (!w) {
    return Promise.resolve(null);
  }

  const reqId = `kokoro-${++requestCounter}`;
  const promise = new Promise<string | null>((resolve) => {
    const timerId = window.setTimeout(() => {
      pendingRequests.delete(reqId);
      resolve(null);
    }, timeoutMs);

    pendingRequests.set(reqId, {
      timerId,
      resolve: (url) => {
        if (url) {
          putCachedUrl(key, url);
        }
        resolve(url);
      },
    });

    w.postMessage({
      type: 'generate',
      requestId: reqId,
      text: trimmed,
      voice,
      speed,
    });
  }).finally(() => {
    inflightByKey.delete(key);
  });

  inflightByKey.set(key, promise);
  return promise;
}

export function prefetchKokoroSpeech(
  text: string,
  voice: KokoroVoiceId,
  speed: number = 1,
): void {
  if (!state.enabled || state.status !== 'ready') {
    return;
  }
  const trimmed = text.trim();
  if (!trimmed || getCachedKokoroAudioUrl(trimmed, voice, speed)) {
    return;
  }
  void synthesizeKokoroAudio(trimmed, voice, speed, 10000);
}
