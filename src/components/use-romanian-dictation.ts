import { useCallback, useEffect, useRef, useState } from "react";

export type DictationPhase =
  | "idle"
  | "loading"
  | "listening"
  | "hearing"
  | "denied"
  | "unsupported"
  | "error";

const MODEL = "Xenova/whisper-base";
const LIB = "https://cdn.jsdelivr.net/npm/@xenova/transformers@2.17.2";
const WASM = "https://cdn.jsdelivr.net/npm/@xenova/transformers@2.17.2/dist/";
const TARGET_RATE = 16000;
const SILENCE_MS = 1100;
const MIN_SPEECH_MS = 400;
const MAX_SPEECH_MS = 18000;
const SPEECH_RMS = 0.018;

type Transcriber = (
  audio: Float32Array,
  options: { language: string; task: string },
) => Promise<{ text?: string }>;

type ProgressEvent = { status?: string; progress?: number };

let transcriberPromise: Promise<Transcriber> | null = null;

function downsample(input: Float32Array, inRate: number, outRate: number): Float32Array {
  if (inRate === outRate) return input;
  const ratio = inRate / outRate;
  const length = Math.max(1, Math.floor(input.length / ratio));
  const out = new Float32Array(length);
  for (let i = 0; i < length; i += 1) {
    const start = Math.floor(i * ratio);
    const end = Math.min(input.length, Math.floor((i + 1) * ratio));
    let sum = 0;
    let count = 0;
    for (let j = start; j < end; j += 1) {
      sum += input[j] ?? 0;
      count += 1;
    }
    out[i] = count ? sum / count : 0;
  }
  return out;
}

function rms(frame: Float32Array): number {
  let sum = 0;
  for (let i = 0; i < frame.length; i += 1) sum += (frame[i] ?? 0) ** 2;
  return Math.sqrt(sum / (frame.length || 1));
}

function concat(chunks: Float32Array[]): Float32Array {
  const total = chunks.reduce((sum, chunk) => sum + chunk.length, 0);
  const out = new Float32Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.length;
  }
  return out;
}

async function loadTranscriber(onProgress: (value: number) => void): Promise<Transcriber> {
  if (!transcriberPromise) {
    transcriberPromise = (async () => {
      const mod = (await import(/* @vite-ignore */ LIB)) as {
        pipeline: (task: string, model: string, options: Record<string, unknown>) => Promise<Transcriber>;
        env: {
          allowLocalModels: boolean;
          useBrowserCache: boolean;
          backends: { onnx: { wasm: { numThreads: number; wasmPaths: string } } };
        };
      };
      mod.env.allowLocalModels = false;
      mod.env.useBrowserCache = true;
      mod.env.backends.onnx.wasm.numThreads = 1;
      mod.env.backends.onnx.wasm.wasmPaths = WASM;
      return mod.pipeline("automatic-speech-recognition", MODEL, {
        quantized: true,
        progress_callback: (event: ProgressEvent) => {
          if (event.status === "progress" && typeof event.progress === "number") {
            onProgress(Math.max(0, Math.min(100, Math.round(event.progress))));
          }
          if (event.status === "done") onProgress(100);
        },
      });
    })().catch((error: unknown) => {
      transcriberPromise = null;
      throw error;
    });
  }
  return transcriberPromise;
}

type Capture = {
  stream: MediaStream;
  context: AudioContext;
  processor: ScriptProcessorNode;
  chunks: Float32Array[];
  speechSamples: number;
  silenceSamples: number;
  queue: Promise<void>;
};

export function useRomanianDictation(onFinal: (phrase: string) => void) {
  const onFinalRef = useRef(onFinal);
  onFinalRef.current = onFinal;

  const [phase, setPhase] = useState<DictationPhase>("idle");
  const [interim, setInterim] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [lastVoiceAt, setLastVoiceAt] = useState<number | null>(null);

  const listeningRef = useRef(false);
  const runRef = useRef(0);
  const captureRef = useRef<Capture | null>(null);
  const voiceStamp = useRef(0);

  const teardown = useCallback(() => {
    const capture = captureRef.current;
    captureRef.current = null;
    if (!capture) return;
    capture.processor.onaudioprocess = null;
    try {
      capture.processor.disconnect();
    } catch {
      /* already disconnected */
    }
    void capture.context.close().catch(() => undefined);
    capture.stream.getTracks().forEach((track) => track.stop());
  }, []);

  const stop = useCallback(() => {
    runRef.current += 1;
    listeningRef.current = false;
    teardown();
    setInterim("");
    setProgress(null);
    setPhase((current) =>
      current === "denied" || current === "error" || current === "unsupported" ? current : "idle",
    );
  }, [teardown]);

  const start = useCallback(() => {
    if (typeof WebAssembly === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setPhase("unsupported");
      setNotice("Browserul acesta nu poate rula Whisper. Încearcă Chrome. Caietul rămâne editabil.");
      return;
    }
    const run = runRef.current + 1;
    runRef.current = run;
    listeningRef.current = true;
    const now = Date.now();
    const context = new AudioContext();
    void context.resume();
    setStartedAt(now);
    setLastVoiceAt(now);
    setNotice(null);
    setInterim("");
    setProgress(0);
    setPhase("loading");

    void (async () => {
      try {
        const transcriber = await loadTranscriber(setProgress);
        if (runRef.current !== run) {
          void context.close();
          return;
        }
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 },
        });
        if (runRef.current !== run) {
          stream.getTracks().forEach((track) => track.stop());
          void context.close();
          return;
        }
        await context.resume();
        const source = context.createMediaStreamSource(stream);
        const processor = context.createScriptProcessor(4096, 1, 1);
        const mute = context.createGain();
        mute.gain.value = 0;
        const capture: Capture = {
          stream,
          context,
          processor,
          chunks: [],
          speechSamples: 0,
          silenceSamples: 0,
          queue: Promise.resolve(),
        };
        captureRef.current = capture;

        const flush = () => {
          const current = captureRef.current;
          if (!current || current.speechSamples < (MIN_SPEECH_MS / 1000) * TARGET_RATE) {
            if (current) {
              current.chunks = [];
              current.speechSamples = 0;
              current.silenceSamples = 0;
            }
            return;
          }
          const audio = concat(current.chunks);
          current.chunks = [];
          current.speechSamples = 0;
          current.silenceSamples = 0;
          setInterim("Transcriu…");
          setPhase("hearing");
          current.queue = current.queue
            .then(async () => {
              const result = await transcriber(audio, { language: "romanian", task: "transcribe" });
              if (runRef.current !== run) return;
              const text = (result.text ?? "").replace(/\s+/g, " ").trim();
              if (text) onFinalRef.current(text);
              setInterim("");
              if (listeningRef.current) setPhase("listening");
            })
            .catch(() => {
              if (runRef.current !== run) return;
              setNotice("Nu am putut transcrie bucata asta. Microfonul rămâne deschis.");
              setInterim("");
              if (listeningRef.current) setPhase("listening");
            });
        };

        processor.onaudioprocess = (event) => {
          if (!listeningRef.current || captureRef.current !== capture) return;
          const frame = downsample(event.inputBuffer.getChannelData(0), context.sampleRate, TARGET_RATE);
          const energy = rms(frame);
          const voiced = energy >= SPEECH_RMS;
          if (voiced) {
            capture.chunks.push(frame);
            capture.speechSamples += frame.length;
            capture.silenceSamples = 0;
            const mark = Date.now();
            if (mark - voiceStamp.current > 250) {
              voiceStamp.current = mark;
              setLastVoiceAt(mark);
            }
            if (capture.speechSamples >= (MAX_SPEECH_MS / 1000) * TARGET_RATE) flush();
            return;
          }
          if (capture.speechSamples === 0) return;
          capture.chunks.push(frame);
          capture.silenceSamples += frame.length;
          if (capture.silenceSamples >= (SILENCE_MS / 1000) * TARGET_RATE) flush();
        };

        source.connect(processor);
        processor.connect(mute);
        mute.connect(context.destination);
        setProgress(null);
        setPhase("listening");
      } catch (error) {
        if (runRef.current !== run) return;
        listeningRef.current = false;
        teardown();
        const name = error instanceof DOMException ? error.name : "";
        if (name === "NotAllowedError" || name === "SecurityError") {
          setPhase("denied");
          setNotice("Microfonul este blocat. Permite accesul în browser, apoi apasă din nou.");
          return;
        }
        if (name === "NotFoundError") {
          setPhase("error");
          setNotice("Nu găsesc un microfon conectat.");
          return;
        }
        setPhase("error");
        setNotice("Nu am putut pregăti Whisper. La prima folosire e nevoie de internet; apoi modelul rămâne pe telefon.");
      }
    })();
  }, [teardown]);

  useEffect(() => {
    if (typeof window !== "undefined" && (typeof WebAssembly === "undefined" || !navigator.mediaDevices?.getUserMedia)) {
      setPhase("unsupported");
    }
    return () => {
      runRef.current += 1;
      listeningRef.current = false;
      teardown();
    };
  }, [teardown]);

  return {
    phase,
    interim,
    notice,
    progress,
    startedAt,
    lastVoiceAt,
    restarts: 0,
    listening: phase === "listening" || phase === "hearing" || phase === "loading",
    start,
    stop,
  };
}
