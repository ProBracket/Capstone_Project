
"use client";

import { useState } from "react";
import { Lightbulb } from "lucide-react";
import { ui } from "@/lib/ui";

type RetryAnswerProps = {
  question: string;
  correctAnswer: string;
  hint: string;
};

export default function RetryAnswer({
  question,
  correctAnswer,
  hint,
}: RetryAnswerProps) {
  const [answer, setAnswer] = useState("");
  const [attempts, setAttempts] = useState<string[]>([]);
  const [showHint, setShowHint] = useState(false);
  const [isCorrect, setIsCorrect] = useState(false);
  const [feedback, setFeedback] = useState("");

  function handleSubmit() {
    const submittedAnswer = answer.trim();

    if (!submittedAnswer || isCorrect) return;

    const correct =
      submittedAnswer.toLowerCase() ===
      correctAnswer.trim().toLowerCase();

    setAttempts((previous) => [...previous, submittedAnswer]);

    if (correct) {
      setIsCorrect(true);
      setFeedback("Great job! You got it right!");
    } else {
      setShowHint(true);
      setFeedback(
        "Not quite! Read the hint, change your answer, and try again."
      );
    }
  }

  function handleReset() {
    setAnswer("");
    setAttempts([]);
    setShowHint(false);
    setIsCorrect(false);
    setFeedback("");
  }

  return (
    <section className={`${ui.card} mx-auto max-w-2xl p-8`}>
      <h2 className="font-display text-3xl font-bold text-foreground">
        Try, learn, and try again
      </h2>

      <p className="mt-4 text-xl font-bold text-foreground">
        {question}
      </p>

      <label
        htmlFor="student-answer"
        className="mt-6 block font-bold"
      >
        Your answer
      </label>

      <input
        id="student-answer"
        value={answer}
        onChange={(event) => setAnswer(event.target.value)}
        disabled={isCorrect}
        placeholder="Type your answer here"
        className={`${ui.input} mt-2`}
      />

      <button
        type="button"
        onClick={handleSubmit}
        disabled={!answer.trim() || isCorrect}
        className={`${ui.button.primary} mt-4`}
      >
        {attempts.length === 0 ? "Submit Answer" : "Try Again"}
      </button>

      {feedback && (
        <div
          role="status"
          className={`mt-5 rounded-2xl p-4 text-lg font-bold ${
            isCorrect
              ? "bg-success-soft text-success"
              : "bg-primary-soft text-primary"
          }`}
        >
          {feedback}
        </div>
      )}

      {showHint && !isCorrect && (
        <div className="mt-4 rounded-2xl border-2 border-amber-300 bg-amber-50 p-4">
          <h3 className="flex items-center gap-2 font-bold text-amber-900">
            <Lightbulb aria-hidden="true" size={20} />
            Hint
          </h3>
          <p className="mt-2">{hint}</p>
        </div>
      )}

      {attempts.length > 0 && (
        <div className="mt-6">
          <h3 className="font-bold">
            Your previous attempts
          </h3>

          <ol className="mt-2 list-inside list-decimal space-y-1 text-sm text-muted">
            {attempts.map((attempt, index) => (
              <li key={index}>{attempt}</li>
            ))}
          </ol>
        </div>
      )}

      <button
        type="button"
        onClick={handleReset}
        className={`${ui.button.smallSecondary} mt-6`}
      >
        Restart question
      </button>
    </section>
  );
}
