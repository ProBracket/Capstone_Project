/** Speech-to-text that runs on the child's own device.
 *
 * This is a Web Worker: it runs in the background so the page doesn't freeze
 * while Whisper works. Whisper is OpenAI's open-source speech model (MIT
 * license). The model files are downloaded once from Hugging Face and then
 * cached by the browser. The child's audio never leaves the device: it
 * arrives here as numbers, becomes text, and is thrown away.
 *
 * Messages in:  { id, type: "load" } or { id, type: "transcribe", audio: Float32Array (16 kHz) }
 * Messages out: { id, type: "progress", percent } / { id, type: "ready" } /
 *               { id, type: "result", text } / { id, type: "error", message }
 * The id is copied from the request so the page knows which answer is whose.
 */
import { pipeline, type AutomaticSpeechRecognitionPipeline } from "@huggingface/transformers";

// tiny.en: ~40 MB, fastest. Swap for "Xenova/whisper-base.en" (~80 MB) if it
// mishears kids too often.
const MODEL = "Xenova/whisper-tiny.en";

let loading: Promise<AutomaticSpeechRecognitionPipeline> | null = null;

function post(message: unknown) {
  self.postMessage(message);
}

/** Loads the model once; later calls reuse it. */
function getModel(id: number): Promise<AutomaticSpeechRecognitionPipeline> {
  if (!loading) {
    loading = pipeline("automatic-speech-recognition", MODEL, {
      dtype: "q8", // the smaller "quantized" files
      device: "wasm",
      progress_callback: (info) => {
        if (info.status === "progress_total") {
          post({ id, type: "progress", percent: Math.round(info.progress) });
        }
      },
    }) as Promise<AutomaticSpeechRecognitionPipeline>;
    // If it failed (e.g. offline), let the next tap try again.
    loading.catch(() => {
      loading = null;
    });
  }
  return loading;
}

self.addEventListener("message", async (event: MessageEvent) => {
  const data = event.data as { id: number } & (
    | { type: "load" }
    | { type: "transcribe"; audio: Float32Array }
  );
  const id = data.id;
  try {
    const model = await getModel(id);
    if (data.type === "load") {
      post({ id, type: "ready" });
      return;
    }
    const output = await model(data.audio);
    const text = Array.isArray(output) ? output.map((part) => part.text).join(" ") : output.text;
    post({ id, type: "result", text });
  } catch (error) {
    post({ id, type: "error", message: error instanceof Error ? error.message : String(error) });
  }
});
