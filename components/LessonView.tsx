/** The lesson screen shared by the Math, Science and Literature pages.
 *
 * 1. Shows the curriculum topics for the child's level in this subject
 *    (getTopicsForSubject in lib/lessons.ts).
 * 2. When a topic is clicked, asks /api/lesson to write a lesson.
 * 3. Shows the lesson as tidy sections and a summary, then a practice box
 *    where the child answers with Bud's Think First rules (LessonPractice).
 * Each finished practice set is saved (lib/topicProgress.ts): topics that
 * went well get a ✓, and the line above the topics counts toward the
 * level-up test.
 * "Just practice" next to a topic skips the reading part and shows only
 * practice questions, with "More questions" for a new set.
 *
 * Each subject page passes only its subject; its name, icon and colours come
 * from lib/subjects.ts and the chunky look from lib/ui.ts.
 */
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Check, Lightbulb, PencilLine, Sprout, Star, Trophy } from "lucide-react";
import ChildPage from "@/components/ChildPage";
import LessonPractice from "@/components/LessonPractice";
import { authHeaders } from "@/lib/authHeaders";
import { getActiveChildId } from "@/lib/activeChild";
import type { Lesson } from "@/lib/lessonGenerator";
import { getTopicsForSubject } from "@/lib/lessons";
import type { Topic } from "@/lib/problemGenerator";
import type { Problem, ProblemResult } from "@/lib/tutor";
import { SUBJECT_LOOK } from "@/lib/subjects";
import { ui } from "@/lib/ui";
import {
  getLevelUpStatus,
  saveTopicProgress,
  type LevelUpStatus,
} from "@/lib/topicProgress";

type LessonViewProps = {
  subject: Problem["subject"];
};

export default function LessonView({ subject }: LessonViewProps) {
  const look = SUBJECT_LOOK[subject];
  const [childId, setChildId] = useState<string | null>(null);
  const [topics, setTopics] = useState<Topic[]>([]);
  // The curriculum grade (4 to 9) the topics belong to.
  const [grade, setGrade] = useState<number | null>(null);
  // The child's level in this subject (3 = below Grade 4, up to 9).
  const [level, setLevel] = useState<number | null>(null);
  // false = no calibration yet (using the school grade): no level-up test until it's done.
  const [calibrated, setCalibrated] = useState(true);
  // The ✓ topics and whether the level-up test is unlocked (null until loaded,
  // or if it couldn't be loaded: the page still works, just without ticks).
  const [status, setStatus] = useState<LevelUpStatus | null>(null);
  const doneTopics = status?.doneTopics ?? [];
  const [loadingTopics, setLoadingTopics] = useState(true);
  // true if the child's level couldn't be read (no AI profile yet, which
  // means calibration isn't finished, or the database couldn't be reached).
  const [topicsFailed, setTopicsFailed] = useState(false);

  // The topic that was clicked, and its lesson once written.
  const [selectedTopic, setSelectedTopic] = useState<Topic | null>(null);
  const [lesson, setLesson] = useState<Lesson | null>(null);
  const [writingLesson, setWritingLesson] = useState(false);
  const [error, setError] = useState("");

  // "lesson" = reading + practice, "practice" = questions only.
  const [mode, setMode] = useState<"lesson" | "practice">("lesson");
  const [practice, setPractice] = useState<Problem[] | null>(null);
  // Goes up on every new set of questions, so LessonPractice starts fresh.
  const [round, setRound] = useState(0);

  // Load the topics once, when the page opens.
  useEffect(() => {
    async function loadTopics() {
      const activeChild = getActiveChildId();
      setChildId(activeChild);
      if (!activeChild) {
        setLoadingTopics(false);
        return;
      }
      try {
        const result = await getTopicsForSubject(activeChild, subject);
        setTopics(result.topics);
        setGrade(result.frameworkGrade);
        setLevel(result.level);
        setCalibrated(result.calibrated);

        // Which topics already have a ✓, and is the test unlocked?
        try {
          setStatus(
            await getLevelUpStatus(
              activeChild,
              subject,
              result.level,
              result.frameworkGrade,
              result.topics.map((topic) => topic.topic)
            )
          );
        } catch (statusError) {
          console.error("Could not load topic progress:", statusError);
        }
      } catch (loadError) {
        console.error("Could not load lesson topics:", loadError);
        setTopicsFailed(true);
      }
      setLoadingTopics(false);
    }
    loadTopics();
  }, [subject]);

  /** Runs when a topic (or "Just practice") is clicked: asks the server to
   * write the lesson, or only the practice questions. */
  async function openTopic(topic: Topic, newMode: "lesson" | "practice") {
    if (grade === null) {
      return;
    }
    setSelectedTopic(topic);
    setMode(newMode);
    setLesson(null);
    setPractice(null);
    setError("");
    setWritingLesson(true);

    try {
      const response = await fetch("/api/lesson", {
        method: "POST",
        headers: await authHeaders(), // includes the login token (lib/authHeaders.ts)
        // Only the topic's NAME is sent; the server looks the topic up itself.
        body: JSON.stringify({ subject, grade, topicName: topic.topic, mode: newMode }),
      });
      const result = await response.json();
      if (!response.ok) {
        setError(result.error ?? "Something went wrong. Please try again.");
      } else if (newMode === "practice") {
        setPractice(result.problems as Problem[]);
        setRound((r) => r + 1); // new key → LessonPractice starts fresh
      } else {
        setLesson(result as Lesson);
      }
    } catch (fetchError) {
      console.error(fetchError);
      setError("Something went wrong. Please try again.");
    } finally {
      setWritingLesson(false);
    }
  }

  /** Back to the list of topics. */
  function closeTopic() {
    setSelectedTopic(null);
    setLesson(null);
    setPractice(null);
    setError("");
  }

  /** Runs when the child finishes a set of practice questions: saves how it
   * went, and adds a ✓ to the topic if it went well. */
  async function handlePracticeFinished(results: ProblemResult[]) {
    if (
      !childId ||
      grade === null ||
      level === null ||
      selectedTopic === null ||
      results.length === 0
    ) {
      return;
    }

    const { error } = await saveTopicProgress(
      childId,
      subject,
      grade,
      selectedTopic.topic,
      results
    );
    if (error) {
      console.error("Could not save topic progress:", error);
      return;
    }

    // Work the ✓ topics and the unlock out again, with the new set included.
    try {
      setStatus(
        await getLevelUpStatus(
          childId,
          subject,
          level,
          grade,
          topics.map((topic) => topic.topic)
        )
      );
    } catch (statusError) {
      console.error("Could not load topic progress:", statusError);
    }
  }

  /** The line in the progress card above the topics. */
  function progressMessage(status: LevelUpStatus): string {
    if (!calibrated) return "Take your first Challenge (in Learning) to find your level!";
    if (status.testGrade === null) return "You're at the top level!";
    if (status.unlocked) return `You've unlocked the Grade ${status.testGrade} test!`;
    if (status.setsNeededAfterFail > 0) {
      const sets = status.setsNeededAfterFail === 1 ? "set" : "sets";
      return `Practise ${status.setsNeededAfterFail} more ${sets} well to try the Grade ${status.testGrade} test again.`;
    }
    return `${status.needed - status.doneCount} more to unlock the Grade ${status.testGrade} test.`;
  }

  const percent =
    status === null || status.needed === 0 ? 0 : Math.min((status.doneCount / status.needed) * 100, 100);

  return (
    <ChildPage
      title={look.title}
      subtitle={selectedTopic === null ? "Choose a topic to learn about." : selectedTopic.topic}
      background={look.tint}
      back={selectedTopic === null ? { href: "/child/learning", label: "All subjects" } : undefined}
      picture={
        <span className={`flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border-b-4 border-black/15 ${look.chip}`}>
          <look.Icon aria-hidden="true" size={34} strokeWidth={2.25} />
        </span>
      }
    >
      <div className="max-w-3xl">
        {loadingTopics && <p className="text-lg text-muted">Loading topics...</p>}

        {!loadingTopics && !childId && (
          <p className="text-lg text-muted">No learner selected. Pick a learner first.</p>
        )}

        {/* 1. The list of topics (hidden while a lesson is open). */}
        {!loadingTopics && childId && selectedTopic === null && (
          <>
            {status !== null && (
              <section className={`${ui.card} mb-6 p-6`}>
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-success-soft text-success">
                    <Check aria-hidden="true" size={22} strokeWidth={3} />
                  </span>
                  <p className="text-lg font-bold">
                    {status.doneCount} of {topics.length} topics done well
                  </p>
                </div>
                {calibrated && status.testGrade !== null && (
                  <div
                    role="progressbar"
                    aria-label="Topics done toward the next test"
                    aria-valuenow={status.doneCount}
                    aria-valuemin={0}
                    aria-valuemax={status.needed}
                    className="mt-4 h-3 rounded-full bg-surface-muted"
                  >
                    <div className={`h-3 rounded-full ${look.bar}`} style={{ width: `${percent}%` }} />
                  </div>
                )}
                <p className="mt-3 text-muted">{progressMessage(status)}</p>
                {status.unlocked && calibrated && (
                  <Link href={`/child/learning/level-up?subject=${subject}`} className={`${ui.button.small} mt-4`}>
                    <Trophy aria-hidden="true" size={18} />
                    Take the Grade {status.testGrade} test
                  </Link>
                )}
              </section>
            )}

            {topicsFailed && (
              <p className={`${ui.card} p-6 text-lg`}>
                We couldn&apos;t find your level. Please refresh the page, or take your first Challenge in
                Learning.
              </p>
            )}

            <ul className="grid gap-3">
              {topics.map((topic) => {
                const done = doneTopics.includes(topic.topic);
                return (
                  <li key={topic.topic} className="flex items-stretch gap-3">
                    <button
                      type="button"
                      onClick={() => openTopic(topic, "lesson")}
                      className={`${ui.tile} flex flex-1 items-center gap-3 px-5 py-4 text-left text-lg font-bold transition active:translate-y-0.5 ${look.hover}`}
                    >
                      {topic.topic}
                      {done && (
                        <span
                          className="ml-auto flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-success text-white"
                          aria-label="done well"
                        >
                          <Check aria-hidden="true" size={16} strokeWidth={3.5} />
                        </span>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => openTopic(topic, "practice")}
                      className={`${ui.tile} flex shrink-0 items-center gap-2 px-4 font-bold text-muted transition hover:text-foreground active:translate-y-0.5 ${look.hover}`}
                    >
                      <PencilLine aria-hidden="true" size={18} />
                      Just practice
                    </button>
                  </li>
                );
              })}
            </ul>
          </>
        )}

        {/* 2. A topic is open. */}
        {selectedTopic !== null && (
          <>
            <button type="button" onClick={closeTopic} className={`${ui.button.smallSecondary} mb-6`}>
              ← All topics
            </button>

            {writingLesson && (
              <div className={`${ui.card} flex items-center gap-4 p-6 text-lg`}>
                <span className="flex h-12 w-12 shrink-0 animate-pulse items-center justify-center rounded-2xl bg-primary-soft text-primary">
                  <Sprout aria-hidden="true" size={26} strokeWidth={2.25} />
                </span>
                <p>
                  Bud is {mode === "practice" ? "picking questions" : "writing your lesson"} on{" "}
                  <strong>{selectedTopic.topic}</strong>...
                </p>
              </div>
            )}

            {error !== "" && (
              <div className={`${ui.card} p-6`}>
                <p className="text-lg">{error}</p>
                <button type="button" onClick={() => openTopic(selectedTopic, mode)} className={`${ui.button.small} mt-4`}>
                  Try again
                </button>
              </div>
            )}

            {/* 3b. Practice only ("Just practice"). */}
            {practice !== null && (
              <article>
                <h2 className={`${ui.heading} flex items-center gap-2`}>
                  <PencilLine aria-hidden="true" size={26} />
                  Practice
                </h2>
                <LessonPractice key={round} problems={practice} onFinished={handlePracticeFinished} />
                <button
                  type="button"
                  onClick={() => openTopic(selectedTopic, "practice")}
                  disabled={writingLesson}
                  className={`${ui.button.primary} mt-6`}
                >
                  More questions
                </button>
              </article>
            )}

            {/* 3. The lesson: sections, summary, then practice. */}
            {lesson !== null && (
              <article>
                <h2 className="mb-6 font-display text-3xl font-bold">{lesson.title}</h2>

                {lesson.sections.map((section, index) => (
                  <section key={index} className={`${ui.card} mb-5 p-6`}>
                    <h3 className="mb-2 flex items-center gap-3 text-xl font-bold">
                      <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl font-display text-lg ${look.chip}`}>
                        {index + 1}
                      </span>
                      {section.heading}
                    </h3>
                    <p className="text-lg leading-8">{section.text}</p>
                  </section>
                ))}

                <section className="rounded-3xl border-2 border-b-8 border-amber-300 bg-amber-50 p-6">
                  <h3 className="mb-2 flex items-center gap-2 text-xl font-bold text-amber-900">
                    <Star aria-hidden="true" size={22} fill="currentColor" />
                    Remember
                  </h3>
                  <p className="text-lg leading-8">{lesson.summary}</p>
                </section>

                {lesson.problems.length > 0 ? (
                  // key = a new practice box (fresh memory) for each lesson.
                  <LessonPractice key={lesson.title} problems={lesson.problems} onFinished={handlePracticeFinished} />
                ) : (
                  <p className={`${ui.card} mt-6 flex items-center gap-3 p-6 text-lg`}>
                    <Lightbulb aria-hidden="true" className="shrink-0 text-primary" />
                    No practice questions this time. Try another topic, or chat with Bud!
                  </p>
                )}
              </article>
            )}
          </>
        )}
      </div>
    </ChildPage>
  );
}
