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
 * Each subject page passes only its subject, title, emoji and colours.
 */
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import ChildNavbar from "@/components/ChildNavbar";
import LessonPractice from "@/components/LessonPractice";
import { authHeaders } from "@/lib/authHeaders";
import { getActiveChildId } from "@/lib/activeChild";
import type { Lesson } from "@/lib/lessonGenerator";
import { getTopicsForSubject } from "@/lib/lessons";
import type { Topic } from "@/lib/problemGenerator";
import type { Problem, ProblemResult } from "@/lib/tutor";
import {
  getLevelUpStatus,
  saveTopicProgress,
  type LevelUpStatus,
} from "@/lib/topicProgress";

// The subject's colours. Written out in full in each page (e.g.
// "text-amber-700") because Tailwind only includes classes it can find
// spelled out in the code.
export type LessonColours = {
  background: string; // page background, e.g. "bg-amber-50"
  heading: string; // heading text, e.g. "text-amber-700"
  hover: string; // topic button hover, e.g. "hover:bg-amber-100"
};

type LessonViewProps = {
  subject: Problem["subject"];
  title: string; // e.g. "Math"
  emoji: string; // e.g. "➗"
  colours: LessonColours;
};

export default function LessonView({ subject, title, emoji, colours }: LessonViewProps) {
  const [childId, setChildId] = useState<string | null>(null);
  const [topics, setTopics] = useState<Topic[]>([]);
  // The curriculum grade (4 to 9) the topics belong to.
  const [grade, setGrade] = useState<number | null>(null);
  // The child's level in this subject (3 = below Grade 4, up to 9).
  const [level, setLevel] = useState<number | null>(null);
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

  return (
    <>
      <ChildNavbar />

      {/* ml-sidebar = leave room for the side menu (same on every child page). */}
      <main className={`ml-sidebar min-h-screen p-8 ${colours.background}`}>
        <div className="mx-auto max-w-3xl">
          <h1 className={`mb-6 text-4xl font-bold ${colours.heading}`}>
            {emoji} {title}
          </h1>

          {loadingTopics && <p className="text-gray-700">Loading topics...</p>}

          {!loadingTopics && !childId && (
            <p className="text-gray-700">No learner selected. Pick a learner first.</p>
          )}

          {/* 1. The list of topics (hidden while a lesson is open). */}
          {!loadingTopics && childId && selectedTopic === null && (
            <>
              <h2 className="mb-4 text-2xl font-semibold text-gray-800">Choose a topic</h2>
              {status !== null && (
                <div className="mb-4 rounded-xl bg-white p-4 text-gray-800 shadow">
                  <p>
                    ✓ {status.doneCount} of {topics.length} topics done well.{" "}
                    {status.testGrade === null
                      ? "You're at the top level! 🌟"
                      : status.unlocked
                        ? `You've unlocked the Grade ${status.testGrade} test!`
                        : status.setsNeededAfterFail > 0
                          ? `Practise ${status.setsNeededAfterFail} more ${
                              status.setsNeededAfterFail === 1 ? "set" : "sets"
                            } well to try the Grade ${status.testGrade} test again.`
                          : `${status.needed - status.doneCount} more to unlock the Grade ${status.testGrade} test.`}
                  </p>
                  {status.unlocked && (
                    <Link
                      href={`/child/learning/level-up?subject=${subject}`}
                      className="mt-3 inline-block rounded-full bg-gray-800 px-5 py-2 font-semibold text-white hover:bg-gray-700"
                    >
                      🌟 Take the Grade {status.testGrade} test
                    </Link>
                  )}
                </div>
              )}
              {topicsFailed && (
                <p className="text-gray-700">
                  We couldn&apos;t find this learner&apos;s level. If they haven&apos;t taken the
                  calibration test yet, do that first. Otherwise, please refresh the page.
                </p>
              )}
              <div className="grid gap-4">
                {topics.map((topic) => (
                  <div key={topic.topic} className="flex items-stretch gap-3">
                    <button
                      type="button"
                      onClick={() => openTopic(topic, "lesson")}
                      className={`flex-1 rounded-xl bg-white p-4 text-left text-lg text-gray-800 shadow ${colours.hover}`}
                    >
                      {topic.topic}
                      {doneTopics.includes(topic.topic) && (
                        <span className="ml-2 text-green-600" aria-label="done well">
                          ✓
                        </span>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => openTopic(topic, "practice")}
                      className={`rounded-xl bg-white px-4 text-sm font-semibold text-gray-700 shadow ${colours.hover}`}
                    >
                      ✏️ Just practice
                    </button>
                  </div>
                ))}
              </div>
            </>
          )}

          {/* 2. A topic is open. */}
          {selectedTopic !== null && (
            <>
              <button
                type="button"
                onClick={closeTopic}
                className="mb-6 rounded-full border border-gray-300 bg-white px-5 py-2 font-semibold text-gray-700 hover:bg-gray-50"
              >
                ← All topics
              </button>

              {writingLesson && (
                <div className="rounded-xl bg-white p-6 text-gray-700 shadow">
                  🌱 Bud is {mode === "practice" ? "picking questions" : "writing your lesson"} on{" "}
                  <strong>{selectedTopic.topic}</strong>...
                </div>
              )}

              {error !== "" && (
                <div className="rounded-xl bg-white p-6 shadow">
                  <p className="text-gray-800">{error}</p>
                  <button
                    type="button"
                    onClick={() => openTopic(selectedTopic, mode)}
                    className="mt-4 rounded-full bg-gray-800 px-5 py-2 font-semibold text-white"
                  >
                    Try again
                  </button>
                </div>
              )}

              {/* 3b. Practice only ("Just practice"). */}
              {practice !== null && (
                <article>
                  <h2 className={`mb-2 text-3xl font-bold ${colours.heading}`}>
                    ✏️ Practice: {selectedTopic.topic}
                  </h2>
                  <LessonPractice key={round} problems={practice} onFinished={handlePracticeFinished} />
                  <button
                    type="button"
                    onClick={() => openTopic(selectedTopic, "practice")}
                    disabled={writingLesson}
                    className="mt-4 rounded-full bg-gray-800 px-5 py-2 font-semibold text-white disabled:opacity-50"
                  >
                    More questions
                  </button>
                </article>
              )}

              {/* 3. The lesson: sections, summary, then practice. */}
              {lesson !== null && (
                <article>
                  <h2 className={`mb-6 text-3xl font-bold ${colours.heading}`}>{lesson.title}</h2>

                  {lesson.sections.map((section, index) => (
                    <section key={index} className="mb-5 rounded-xl bg-white p-6 shadow">
                      <h3 className="mb-2 text-xl font-bold text-gray-800">
                        {index + 1}. {section.heading}
                      </h3>
                      <p className="text-lg leading-8 text-gray-800">{section.text}</p>
                    </section>
                  ))}

                  <section className="rounded-xl border-2 border-dashed border-gray-300 bg-white p-6">
                    <h3 className="mb-2 text-xl font-bold text-gray-800">⭐ Remember</h3>
                    <p className="text-lg leading-8 text-gray-800">{lesson.summary}</p>
                  </section>

                  {lesson.problems.length > 0 ? (
                    // key = a new practice box (fresh memory) for each lesson.
                    <LessonPractice
                      key={lesson.title}
                      problems={lesson.problems}
                      onFinished={handlePracticeFinished}
                    />
                  ) : (
                    <p className="mt-6 text-gray-700">
                      No practice questions this time. Try another topic, or chat with Bud!
                    </p>
                  )}
                </article>
              )}
            </>
          )}
        </div>
      </main>
    </>
  );
}
