/** Read-aloud for Bud's replies (browser side).
 *
 * 1. Asks /api/bud/speak for Bud's AI voice (OpenAI) and plays it.
 * 2. Keeps each clip in memory, so tapping 🔊 again doesn't pay again.
 * 3. If that fails (no key, offline, unsaved reply...), uses the browser's
 *    own voice (speechSynthesis) instead, which is free and runs on the device.
 *
 * Only one thing plays at a time: starting a new reply stops the old one.
 */
import { authHeaders } from "@/lib/authHeaders";
import { BUDS, type BudId } from "@/lib/buds";

// "bud|conversationId|text" -> object URL of the mp3 in memory
const clips = new Map<string, string>();
let playing: HTMLAudioElement | null = null;
// Goes up every time Bud starts or stops talking, so a slow clip that
// arrives after the child tapped something else doesn't start playing.
let turn = 0;

/** Stops whatever Bud is saying right now. */
export function stopReading() {
  turn += 1;
  if (playing) {
    playing.pause();
    playing = null;
  }
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }
}

/** Reads the text with the browser's built-in voice. Resolves when done. */
function speakWithBrowser(text: string, bud: BudId): Promise<void> {
  return new Promise((resolve) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      resolve();
      return;
    }
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = "en-US";
    utterance.rate = 0.9; // a little slower for young listeners
    utterance.pitch = BUDS[bud].browserPitch;
    utterance.onend = () => resolve();
    utterance.onerror = () => resolve();
    window.speechSynthesis.speak(utterance);
  });
}

/** Gets the AI voice clip for a saved reply, or null if it isn't available. */
/* The server picks the voice from the child's profile; bud is only part of
 * the memory key, so switching Bud doesn't replay the old Bud's clip. */
async function fetchClip(conversationId: string, text: string, bud: BudId): Promise<string | null> {
  const key = `${bud}|${conversationId}|${text}`;
  const cached = clips.get(key);
  if (cached) return cached;

  try {
    const response = await fetch("/api/bud/speak", {
      method: "POST",
      headers: await authHeaders(),
      body: JSON.stringify({ conversationId, text }),
    });
    if (!response.ok) return null;
    const url = URL.createObjectURL(await response.blob());
    clips.set(key, url);
    return url;
  } catch {
    return null;
  }
}

/** Plays the audio and resolves when it finishes (or is stopped / fails). */
function playClip(url: string): Promise<boolean> {
  return new Promise((resolve) => {
    const audio = new Audio(url);
    playing = audio;
    const finish = (ok: boolean) => {
      if (playing === audio) playing = null;
      resolve(ok);
    };
    audio.onended = () => finish(true);
    audio.onpause = () => finish(true); // stopReading() pauses it
    audio.onerror = () => finish(false);
    audio.play().catch(() => finish(false));
  });
}

/** Reads one of Bud's replies out loud. Resolves when Bud stops talking.
 * conversationId is null for replies that were never saved (e.g. an error
 * message): those always use the browser voice.
 * onStart runs once, right when Bud starts talking (the chat page shows the
 * reply's text at that moment, so the words and the voice appear together).
 */
export async function readAloud(
  conversationId: string | null,
  text: string,
  bud: BudId,
  onStart?: () => void
): Promise<void> {
  stopReading();
  const myTurn = turn;
  let started = false;
  const start = () => {
    if (started) return;
    started = true;
    onStart?.();
  };

  const url = conversationId ? await fetchClip(conversationId, text, bud) : null;
  if (myTurn !== turn) return; // the child tapped stop or another reply meanwhile
  if (url) {
    start();
    if (await playClip(url)) return;
  }
  if (myTurn !== turn) return;
  start();
  await speakWithBrowser(text, bud);
}
