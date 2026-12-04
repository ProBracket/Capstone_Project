/** Level-up test (/child/learning/level-up?subject=math).
 *
 * A one-subject test at the next grade, unlocked by doing well on half the
 * topics of the child's level (lib/topicProgress.ts). It uses the same
 * questions and pass rules as the first calibration test (lib/calibration.ts):
 *   70% or more              → passed
 *   60% to 69%               → a few second-chance questions decide
 *   below 60%                → not passed
 * Passed     → that subject's level goes up by 1 (ai_profiles).
 * Not passed → the test locks until 2 more practice sets go well.
 * Either way the try is saved in level_up_attempts.
 */
"use client";

import { use, useEffect, useState } from "react";
import Link from "next/link";
import ChildNavbar from "@/components/ChildNavbar";
import { useActiveChildId } from "@/app/child/ActiveChildProvider";
import { setSubjectLevel } from "@/lib/ai-profiles";
import {
  calculateScore,
  determineFinalLevel,
  determineResult,
  shuffleQuestions,
  type Question,
} from "@/lib/calibration";
import { getQuestionList } from "@/lib/calibrationQuestions";
import { getTopicsForSubject } from "@/lib/lessons";
import { getLevelUpStatus, saveLevelUpAttempt } from "@/lib/topicProgress";
import { SUBJECTS, type Problem } from "@/lib/tutor";

type Subject = Problem["subject"];

// What the page is showing right now.
type Stage =
  | "loading" // checking the test is unlocked
  | "locked" // not unlocked (e.g. the address was typed in)
  | "questions" // the child is answering
  | "saving" // saving the result
  | "result" // passed or not passed
  | "error"; // something went wrong

const SUBJECT_TITLES: Record<Subject, string> = {
  math: "Math",
  science: "Science",
  literature: "Literature",
};

export default function LevelUpPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const childId = useActiveChildId();

  // Which subject, from ?subject=... (null if it's missing or not a subject).
  const subjectParam = use(searchParams).subject;
  const subject = SUBJECTS.includes(subjectParam as Subject) ? (subjectParam as Subject) : null;

  const [stage, setStage] = useState<Stage>("loading");
  const [message, setMessage] = useState(""); // for "locked" and "error"
  const [testGrade, setTestGrade] = useState<number | null>(null);

  // "primary" = the main questions, "secondChance" = the short retry.
  const [phase, setPhase] = useState<"primary" | "secondChance">("primary");
  const [primaryPercentage, setPrimaryPercentage] = useState(0);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [currentQuestion, setCurrentQuestion] = useState(0);
  const [studentAnswer, setStudentAnswer] = useState("");
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [passed, setPassed] = useState(false);
  const [percentage, setPercentage] = useState(0);

  const question = questions[currentQuestion];

  // When the page opens: check the test really is unlocked, then start.
  useEffect(() => {
    // If the child leaves before this finishes, ignore the result.
    let stillHere = true;

    async function checkAndStart() {
      if (subject === null) {
        setMessage("This test doesn't exist.");
        setStage("locked");
        return;
      }
      try {
        const topicsResult = await getTopicsForSubject(childId, subject);
        const status = await getLevelUpStatus(
          childId,
          subject,
          topicsResult.level,
          topicsResult.frameworkGrade,
          topicsResult.topics.map((topic) => topic.topic)
        );
        if (!stillHere) {
          return;
        }
        if (!status.unlocked || status.testGrade === null) {
          setMessage(
            status.testGrade === null
              ? "You're already at the top level in this subject! 🌟"
              : "This test isn't unlocked yet. Keep practising your topics!"
          );
          setStage("locked");
          return;
        }

        const firstQuestions = shuffleQuestions(
          getQuestionList(subject, status.testGrade, "primary")
        );
        if (firstQuestions.length === 0) {
          setMessage("There's no test for this grade yet.");
          setStage("error");
          return;
        }
        setTestGrade(status.testGrade);
        setQuestions(firstQuestions);
        setStage("questions");
      } catch (loadError) {
        console.error("Could not load the level-up test:", loadError);
        if (stillHere) {
          setMessage("Something went wrong. Please go back and try again.");
          setStage("error");
        }
      }
    }
    checkAndStart();

    return () => {
      stillHere = false;
    };
  }, [childId, subject]);

  /** Starts the second-chance questions for the same grade. */
  function startSecondChance(retryQuestions: Question[], mainPercentage: number) {
    setPrimaryPercentage(mainPercentage);
    setPhase("secondChance");
    setQuestions(shuffleQuestions(retryQuestions));
    setCurrentQuestion(0);
    setAnswers({});
    setStudentAnswer("");
  }

  /** Saves the result: the new level first (if passed), then the try. */
  async function finishTest(didPass: boolean, finalPercentage: number) {
    if (subject === null || testGrade === null) {
      return;
    }
    setStage("saving");

    if (didPass) {
      // Empty data = nothing was changed (a security rule may have blocked it).
      const { data, error } = await setSubjectLevel(childId, subject, testGrade);
      if (error || !data || data.length === 0) {
        console.error("Could not save the new level:", error);
        setMessage("You passed, but we couldn't save your new level. Please tell a grown-up.");
        setStage("error");
        return;
      }
    }

    const { error } = await saveLevelUpAttempt(childId, subject, testGrade, didPass);
    if (error) {
      // The level (if passed) is already saved, so only log this one.
      console.error("Could not save the test result:", error);
    }

    setPassed(didPass);
    setPercentage(finalPercentage);
    setStage("result");
  }

  /** Runs when the child presses Next: saves the answer, then moves on or scores. */
  function nextQuestion() {
    if (subject === null || testGrade === null || !question) {
      return;
    }

    const updatedAnswers = { ...answers, [question.number]: studentAnswer };
    setAnswers(updatedAnswers);
    setStudentAnswer("");

    if (currentQuestion < questions.length - 1) {
      setCurrentQuestion(currentQuestion + 1);
      return;
    }

    // Last question answered: score the list.
    const score = calculateScore(questions, updatedAnswers);

    if (phase === "secondChance") {
      const didPass = determineFinalLevel(primaryPercentage, score.percentage) === "advance";
      void finishTest(didPass, score.percentage);
      return;
    }

    const outcome = determineResult(score.percentage);
    if (outcome === "secondChance") {
      const retryQuestions = getQuestionList(subject, testGrade, "secondChance");
      // Some grades have no second-chance questions: then 60–69% isn't a pass.
      if (retryQuestions.length > 0) {
        startSecondChance(retryQuestions, score.percentage);
        return;
      }
    }
    void finishTest(outcome === "advance", score.percentage);
  }

  const subjectTitle = subject === null ? "" : SUBJECT_TITLES[subject];
  const backLink = subject === null ? "/child/learning" : `/child/learning/${subject}`;

  return (
    <>
      <ChildNavbar />

      {/* ml-sidebar = leave room for the side menu (same on every child page). */}
      <main className="ml-sidebar min-h-screen bg-background p-8 text-foreground">
        <div className="mx-auto max-w-3xl">
          <h1 className="mb-6 text-4xl font-extrabold">
            🌟 {subjectTitle} level-up test{testGrade !== null && `: Grade ${testGrade}`}
          </h1>

          {stage === "loading" && <p className="text-muted">Getting your test ready...</p>}

          {stage === "saving" && <p className="text-muted">Saving your result...</p>}

          {(stage === "locked" || stage === "error") && (
            <section className="rounded-3xl border-2 border-b-8 border-border bg-surface p-8">
              <p className="text-lg">{message}</p>
              <Link
                href={backLink}
                className="mt-6 inline-block rounded-full bg-primary px-6 py-2 font-semibold text-on-primary hover:bg-primary-hover"
              >
                ← Back to {subjectTitle || "Learning"}
              </Link>
            </section>
          )}

          {stage === "questions" && question && (
            <section className="rounded-3xl border-2 border-b-8 border-border bg-surface p-8">
              <p className="font-bold text-muted">
                Question {currentQuestion + 1} of {questions.length}
              </p>

              {/* progress through this set of questions */}
              <div
                role="progressbar"
                aria-label="Questions answered"
                aria-valuenow={currentQuestion + 1}
                aria-valuemin={1}
                aria-valuemax={questions.length}
                className="mt-3 h-3 rounded-full bg-surface-muted"
              >
                <div
                  className="h-3 rounded-full bg-amber-400"
                  style={{ width: `${((currentQuestion + 1) / questions.length) * 100}%` }}
                />
              </div>

              {phase === "secondChance" && (
                <p className="mt-4 rounded-2xl bg-amber-100 p-3 text-amber-900">
                  <strong>Almost there!</strong> A few more questions to decide.
                </p>
              )}

              <h2 className="mt-6 text-2xl font-extrabold">{question.question}</h2>

              {question.type === "multiple_choice" ? (
                <div className="mt-5 grid gap-3 sm:grid-cols-2">
                  {Object.entries(question.choices ?? {}).map(([key, value]) => (
                    <label
                      key={key}
                      className={`flex cursor-pointer items-center gap-3 rounded-2xl border-2 border-b-[5px] p-4 text-lg font-bold transition focus-within:ring-4 focus-within:ring-primary/30 ${
                        studentAnswer === key
                          ? "border-primary bg-primary-soft"
                          : "border-border bg-surface hover:bg-surface-muted"
                      }`}
                    >
                      <input
                        type="radio"
                        name={`question-${question.number}`}
                        value={key}
                        checked={studentAnswer === key}
                        onChange={() => setStudentAnswer(key)}
                        className="sr-only"
                      />
                      <span
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border-2 text-sm font-extrabold ${
                          studentAnswer === key
                            ? "border-primary bg-primary text-on-primary"
                            : "border-border"
                        }`}
                      >
                        {key.toUpperCase()}
                      </span>
                      {value}
                    </label>
                  ))}
                </div>
              ) : (
                <input
                  type="text"
                  value={studentAnswer}
                  onChange={(e) => setStudentAnswer(e.target.value)}
                  placeholder="Enter your answer"
                  aria-label="Your answer"
                  maxLength={200}
                  className="mt-5 w-full rounded-2xl border-2 border-border bg-surface p-4 text-lg focus:border-primary focus:outline-none"
                />
              )}

              <div className="mt-6 flex justify-end">
                <button
                  type="button"
                  onClick={nextQuestion}
                  disabled={!studentAnswer.trim()}
                  className="rounded-2xl border-b-4 border-teal-900 bg-primary px-7 py-3 text-lg font-extrabold text-on-primary transition hover:bg-primary-hover active:translate-y-1 active:border-b-0 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {currentQuestion < questions.length - 1 ? "Next question →" : "Finish"}
                </button>
              </div>
            </section>
          )}

          {stage === "result" && (
            <section className="rounded-3xl border-2 border-b-8 border-border bg-surface p-8 text-center">
              <p className="text-6xl">{passed ? "🎉" : "🌱"}</p>
              <h2 className="mt-4 text-3xl font-extrabold">
                {passed ? `You're now Grade ${testGrade} in ${subjectTitle}!` : "Not quite yet!"}
              </h2>
              <p className="mt-2 text-lg text-muted">
                {passed
                  ? "Amazing thinking! You've got new topics to explore."
                  : "That's okay, every try helps your brain grow. Practise a couple more topics and you can try again."}
              </p>
              <p className="mt-4 font-bold text-muted">Score: {percentage.toFixed(0)}%</p>
              <Link
                href={backLink}
                className="mt-6 inline-block rounded-full bg-primary px-6 py-2 font-semibold text-on-primary hover:bg-primary-hover"
              >
                Back to {subjectTitle}
              </Link>
            </section>
          )}
        </div>
      </main>
    </>
  );
}
