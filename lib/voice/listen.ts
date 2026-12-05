/** The microphone side of voice chat (browser only).
 *
 * - The mic is ON only between startListening() and stopListening(), and it
 *   switches itself off after MAX_SECONDS. There is no background listening.
 * - The recording stays in memory: it is turned into text on this device by
 *   Whisper (whisper.worker.ts) and then thrown away. Nothing is uploaded or saved.
 */

const MAX_SECONDS = 20;
const SAMPLE_RATE = 16_000; // Whisper expects 16,000 sound measurements per second

type WorkerReply = { id: number } & (
  | { type: "progress"; percent: number }
  | { type: "ready" }
  | { type: "result"; text: string }
  | { type: "error"; message: string }
);

let worker: Worker | null = null;
let nextId = 1; // each request gets its own id, so answers can't get mixed up

function getWorker(): Worker {
  if (!worker) {
    worker = new Worker(new URL("./whisper.worker.ts", import.meta.url), { type: "module" });
  }
  return worker;
}

/** Sends one message to the worker and waits for its answer.
 * onProgress gets 0-100 while the model downloads the first time.
 */
function askWorker(
  message: { type: "load" } | { type: "transcribe"; audio: Float32Array },
  onProgress?: (percent: number) => void
): Promise<string> {
  return new Promise((resolve, reject) => {
    const w = getWorker();
    const id = nextId++;
    const handle = (event: MessageEvent<WorkerReply>) => {
      const reply = event.data;
      if (reply.id !== id) return; // an answer to a different request
      if (reply.type === "progress") {
        onProgress?.(reply.percent);
        return;
      }
      w.removeEventListener("message", handle);
      if (reply.type === "error") reject(new Error(reply.message));
      else resolve(reply.type === "result" ? reply.text : "");
    };
    w.addEventListener("message", handle);
    w.postMessage({ ...message, id });
  });
}

/** Downloads Whisper ahead of time (first use only; then it's cached). */
export function prepareListening(onProgress?: (percent: number) => void): Promise<void> {
  return askWorker({ type: "load" }, onProgress).then(() => undefined);
}

/** True if this browser can record from a microphone at all. */
export function canListen(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof MediaRecorder !== "undefined" &&
    !!navigator.mediaDevices?.getUserMedia
  );
}

// The recording that's happening right now, if any.
let recorder: MediaRecorder | null = null;
let chunks: Blob[] = [];
let timer: ReturnType<typeof setTimeout> | null = null;
let finished: ((audio: Blob) => void) | null = null;

/** Turns the mic on. Resolves with the recording once it stops (tap again or
 * after MAX_SECONDS). Rejects if the child/parent didn't allow the mic.
 */
export async function startListening(): Promise<Blob> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  chunks = [];
  recorder = new MediaRecorder(stream);

  return new Promise((resolve) => {
    finished = resolve;
    recorder!.ondataavailable = (event) => {
      if (event.data.size > 0) chunks.push(event.data);
    };
    recorder!.onstop = () => {
      // Switch the mic off for real (the browser's mic icon disappears).
      stream.getTracks().forEach((track) => track.stop());
      if (timer) clearTimeout(timer);
      timer = null;
      const audio = new Blob(chunks, { type: recorder?.mimeType || "audio/webm" });
      chunks = [];
      recorder = null;
      finished?.(audio);
      finished = null;
    };
    recorder!.start();
    timer = setTimeout(stopListening, MAX_SECONDS * 1000);
  });
}

/** Turns the mic off. The promise from startListening() then resolves. */
export function stopListening() {
  if (recorder && recorder.state !== "inactive") {
    recorder.stop();
  }
}

/** Removes things Whisper writes for non-speech, like "[BLANK_AUDIO]" or "(laughs)". */
function cleanText(text: string): string {
  return text
    .replace(/\[[^\]]*\]|\([^)]*\)/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Turns a recording into text, on this device. Returns "" if nothing was said. */
export async function transcribe(audio: Blob, onProgress?: (percent: number) => void): Promise<string> {
  // Decode the recording into raw sound numbers at 16 kHz, one channel.
  const context = new AudioContext({ sampleRate: SAMPLE_RATE });
  try {
    const decoded = await context.decodeAudioData(await audio.arrayBuffer());
    const samples = decoded.getChannelData(0);
    const text = await askWorker({ type: "transcribe", audio: samples }, onProgress);
    return cleanText(text);
  } finally {
    context.close();
  }
}
