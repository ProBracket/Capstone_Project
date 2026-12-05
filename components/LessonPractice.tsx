/** Practice box at the end of a lesson: the child answers the lesson's
 * practice problems with Bud, using the same Think First rules as the chat
 * (lib/tutor.ts): a wrong answer gets hint 1, 2, then 3, the 4th wrong try
 * gets the explanation, and "just tell me" gets encouragement, not the answer.
 *
 * Bud's replies here are the rule-based messages from lib/tutor.ts, so they
 * appear instantly. Nothing is sent to the AI and nothing is saved.
 */
"use client";

import { useEffect, useRef, useState } from "react";
import { Sprout } from "lucide-react";
import { ui } from "@/lib/ui";
import {
  getBudReply,
  getOpeningReply,
  TUTOR_NAME,
  type Problem,
  type ProblemResult,
  type TutorState,
} from "@/lib/tutor";

// One message in the practice box: from the child or from Bud.
type PracticeMessage = {
  role: "child" | "assistant";
  text: string;
};

type LessonPracticeProps = {
  problems: Problem[]; // the lesson's practice problems (at least 1)
  // Called once, when the last problem is done, with how each one went.
  onFinished?: (results: ProblemResult[]) => void;
};

export default function LessonPractice({ problems, onFinished }: LessonPracticeProps) {
  // Bud's opening message and memory for these problems. useState(() => ...)
  // runs getOpeningReply only once, when the box first appears.
  const [tutorState, setTutorState] = useState<TutorState>(
    () => getOpeningReply(problems).state
  );
  const [messages, setMessages] = useState<PracticeMessage[]>(() => [
    { role: "assistant", text: getOpeningReply(problems).message },
  ]);
  const [draft, setDraft] = useState("");
  const choices = tutorState.problems[tutorState.problemIndex]?.choices;

  // Keep the newest message in view, inside the box only.
  const listRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const list = listRef.current;
    if (list) {
      list.scrollTop = list.scrollHeight;
    }
  }, [messages]);

  /** Runs when the child presses Check (or Enter). */
  function handleSend(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault(); // stop the page from reloading
    const text = draft.trim();
    if (text === "" || tutorState.finished) {
      return;
    }

    // The rules decide Bud's reply and his new memory (lib/tutor.ts).
    const reply = getBudReply(tutorState, text);

    setMessages((previous) =>
      previous.concat(
        { role: "child", text: text },
        { role: "assistant", text: reply.message }
      )
    );
    setTutorState(reply.state);

    // This answer finished the set → tell the page, so it can be saved.
    // handleSend stops early once the set is finished, so this runs only once.
    if (reply.state.finished) {
      onFinished?.(reply.state.results);
    }
    setDraft("");
  }

  return (
    <section className={`${ui.card} mt-8 overflow-hidden`}>
      <header className="flex items-center gap-3 border-b-2 border-border px-6 py-4">
        <div className="flex h-11 w-11 items-center justify-center rounded-2xl border-b-4 border-primary-edge bg-primary text-on-primary">
          <Sprout aria-hidden="true" size={24} strokeWidth={2.25} />
        </div>
        <div>
          <h3 className="text-xl font-bold text-foreground">Practice with {TUTOR_NAME}</h3>
          <p className="text-sm text-muted">Try first! Bud gives hints if you need them.</p>
        </div>
      </header>

      {/* Messages. max-h + overflow-y-auto = the box scrolls, not the page. */}
      <div ref={listRef} className="flex max-h-96 flex-col gap-3 overflow-y-auto px-6 py-5">
        {messages.map((message, index) =>
          message.role === "child" ? (
            <div
              key={index}
              className="self-end max-w-[75%] rounded-2xl rounded-br-md bg-primary px-4 py-2 text-lg text-on-primary whitespace-pre-line"
            >
              {message.text}
            </div>
          ) : (
            <div
              key={index}
              className="self-start max-w-[85%] rounded-2xl rounded-bl-md bg-surface-muted px-4 py-2 text-lg text-foreground whitespace-pre-line"
            >
              {message.text}
            </div>
          )
        )}
      </div>

      {/* Answer box. A <form> sends on the button OR the Enter key. */}
      {!tutorState.finished && choices && (
        <fieldset className="grid gap-3 px-6 py-4">
          <legend className="mb-1 font-bold text-foreground">
            Choose your answer
          </legend>
          {choices.map((choice, index) => (
            <label
              key={index}
              className={`flex cursor-pointer items-center gap-3 rounded-2xl border-2 border-b-4 p-4 text-lg font-bold transition focus-within:ring-4 focus-within:ring-primary/30 ${
                draft === choice
                  ? "border-primary bg-primary-soft"
                  : "border-border border-b-edge bg-surface hover:bg-surface-muted"
              }`}
            >
              <input
                type="radio"
                name="lesson-choice"
                checked={draft === choice}
                onChange={() => setDraft(choice)}
                className="sr-only"
              />
              {/* the letter box: turns teal when picked */}
              <span
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border-2 text-sm font-extrabold ${
                  draft === choice ? "border-primary bg-primary text-on-primary" : "border-border"
                }`}
              >
                {String.fromCharCode(65 + index)}
              </span>
              <span className="text-foreground">{choice}</span>
            </label>
          ))}
        </fieldset>
      )}

      <form onSubmit={handleSend} className="flex gap-3 border-t-2 border-border px-6 py-4">
        <input
          type="text" hidden={Boolean(choices) && !tutorState.finished}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          placeholder={tutorState.finished ? "Practice finished!" : "Type your answer..."}
          disabled={tutorState.finished}
          maxLength={200}
          className={`${ui.input} flex-1 disabled:bg-surface-muted`}
        />
        <button
          type="submit"
          disabled={tutorState.finished || draft.trim() === ""}
          className={`${ui.button.primary} ml-auto`}
        >
          Check
        </button>
      </form>
    </section>
  );
}
