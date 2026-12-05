"use client";

/** 🎤 Tap to talk, tap again to stop (it also stops by itself after 20 seconds).
 *
 * The words are worked out ON THIS DEVICE (lib/voice/listen.ts) and handed to
 * onText, which puts them in the text box so the child can check them before
 * pressing Send. Nothing is sent to Bud until then, and no audio is saved.
 */
import { useEffect, useState } from "react";
import {
  canListen,
  prepareListening,
  startListening,
  stopListening,
  transcribe,
} from "@/lib/voice/listen";

type Props = {
  onText: (text: string) => void;
  disabled?: boolean;
};

type MicState = "idle" | "listening" | "working";

export default function MicButton({ onText, disabled = false }: Props) {
  const [state, setState] = useState<MicState>("idle");
  const [status, setStatus] = useState("");
  const [download, setDownload] = useState<number | null>(null);

  // Turn the mic off if the child leaves the page while it's on.
  useEffect(() => stopListening, []);

  async function handleClick() {
    if (state === "listening") {
      stopListening(); // startListening() below then carries on
      return;
    }
    if (state !== "idle") return;

    if (!canListen()) {
      setStatus("This browser can't use the microphone. You can type instead!");
      return;
    }

    setStatus("");
    // First time only: start getting Whisper ready while the child talks.
    const showDownload = (percent: number) => setDownload(percent);
    prepareListening(showDownload)
      .catch(() => {}) // transcribe() below reports any problem
      .finally(() => setDownload(null));

    let audio: Blob;
    try {
      setState("listening");
      audio = await startListening();
    } catch (error) {
      setState("idle");
      const denied = error instanceof DOMException && error.name === "NotAllowedError";
      setStatus(
        denied
          ? "Bud needs a grown-up to allow the microphone first."
          : "The microphone isn't working right now. You can type instead!"
      );
      return;
    }

    setState("working");
    try {
      const text = await transcribe(audio, showDownload);
      if (text === "") {
        setStatus("I didn't catch that. Try again!");
      } else {
        onText(text);
      }
    } catch (error) {
      console.error("Could not turn speech into text:", error);
      setStatus("Oops, I couldn't hear that. You can type instead!");
    } finally {
      setState("idle");
      setDownload(null);
    }
  }

  const label =
    state === "listening" ? "Stop listening" : state === "working" ? "Working out your words" : "Talk to Bud";

  let hint = status;
  if (download !== null && state !== "idle") {
    hint = `Getting Bud's ears ready... ${download}%`;
  } else if (state === "listening") {
    hint = "Listening... tap ⏹ when you're done";
  } else if (state === "working") {
    hint = "Working out your words...";
  }

  return (
    <div className="relative flex">
      <button
        type="button"
        onClick={handleClick}
        disabled={disabled || state === "working"}
        aria-label={label}
        title={label}
        className={`flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-full border text-xl transition disabled:opacity-50 ${
          state === "listening"
            ? "animate-pulse border-red-400 bg-red-50"
            : "border-border bg-background hover:border-primary hover:bg-primary-soft"
        }`}
      >
        {state === "listening" ? "⏹" : state === "working" ? "⏳" : "🎤"}
      </button>

      {hint && (
        <p
          aria-live="polite"
          className="absolute bottom-full left-0 mb-2 whitespace-nowrap rounded-full bg-surface-muted px-3 py-1 text-sm text-foreground shadow-raised"
        >
          {hint}
        </p>
      )}
    </div>
  );
}
