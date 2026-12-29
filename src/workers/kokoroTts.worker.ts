import { KokoroTTS } from 'kokoro-js';
import type { KokoroVoiceId } from '../lib/audio/voiceCast';

const MODEL_ID = 'onnx-community/Kokoro-82M-v1.0-ONNX';

interface LoadRequest {
  type: 'load';
}

interface GenerateRequest {
  type: 'generate';
  requestId: string;
  text: string;
  voice: KokoroVoiceId;
  speed: number;
}

type WorkerRequest = LoadRequest | GenerateRequest;

const workerScope = self as unknown as {
  postMessage: (message: unknown, transfer?: Transferable[]) => void;
  onmessage: ((event: MessageEvent<WorkerRequest>) => void) | null;
};

let ttsInstance: KokoroTTS | null = null;
let loadingPromise: Promise<KokoroTTS> | null = null;

async function ensureLoaded(): Promise<KokoroTTS> {
  if (ttsInstance) {
    return ttsInstance;
  }
  if (!loadingPromise) {
    loadingPromise = KokoroTTS.from_pretrained(MODEL_ID, {
      dtype: 'q8',
      device: 'wasm',
      progress_callback: (info) => {
        if (
          info &&
          typeof info === 'object' &&
          'progress' in info &&
          typeof info.progress === 'number'
        ) {
          workerScope.postMessage({
            type: 'progress',
            progress: Math.round(Math.max(0, Math.min(100, info.progress))),
          });
        }
      },
    })
      .then((instance) => {
        ttsInstance = instance;
        workerScope.postMessage({ type: 'ready' });
        return instance;
      })
      .catch((err: unknown) => {
        loadingPromise = null;
        const message =
          err instanceof Error ? err.message : 'Failed to load Kokoro TTS';
        workerScope.postMessage({ type: 'error', error: message });
        throw err;
      });
  }
  return loadingPromise;
}

workerScope.onmessage = async (event: MessageEvent<WorkerRequest>) => {
  const msg = event.data;
  if (!msg) {
    return;
  }

  if (msg.type === 'load') {
    try {
      workerScope.postMessage({ type: 'loading' });
      await ensureLoaded();
    } catch {
      // Error already posted in ensureLoaded
    }
    return;
  }

  if (msg.type === 'generate') {
    try {
      const tts = await ensureLoaded();
      const rawAudio = await tts.generate(msg.text, {
        voice: msg.voice,
        speed: Math.min(1.5, Math.max(0.65, msg.speed || 1)),
      });
      const blob = rawAudio.toBlob();
      const buffer = await blob.arrayBuffer();
      workerScope.postMessage(
        {
          type: 'generated',
          requestId: msg.requestId,
          buffer,
          mimeType: blob.type || 'audio/wav',
        },
        [buffer],
      );
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'Kokoro synthesis error';
      workerScope.postMessage({
        type: 'generate_error',
        requestId: msg.requestId,
        error: message,
      });
    }
  }
};
