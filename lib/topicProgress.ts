/** A child's progress on Learning topics (the topic_progress table).
 *
 * One row is saved each time a child finishes a set of practice questions,
 * from a lesson or from "Just practice". A topic gets a ✓ when at least one
 * set on it went well (see isDoneWell). Once half the topics of their grade
 * have a ✓, the level-up test for that subject unlocks.
 *
 * Security: the database only lets this device save and read rows for the
 * child who is using it, and only the parent (PIN unlocked) can delete them.
 */
import { supabase } from "@/lib/supabase";
import type { Problem, ProblemResult } from "@/lib/tutor";

// How one finished set went: how many problems ended each way.
export type SetCounts = {
  first_try: number;
  with_hints: number;
  explained: number;
};

/** Turns the tutor's results list into counts.
 * Example: ["first-try", "with-hints", "first-try"] →
 *          { first_try: 2, with_hints: 1, explained: 0 }
 */
export function countResults(results: ProblemResult[]): SetCounts {
  return {
    first_try: results.filter((result) => result === "first-try").length,
    with_hints: results.filter((result) => result === "with-hints").length,
    explained: results.filter((result) => result === "explained").length,
  };
}

/** Saves one finished set. Returns { error }. */
export function saveTopicProgress(
  childId: string,
  subject: Problem["subject"],
  grade: number, // the topic's curriculum grade (4 to 9)
  topic: string,
  results: ProblemResult[]
) {
  return supabase.from("topic_progress").insert({
    child_id: childId,
    subject,
    grade,
    topic,
    ...countResults(results), // adds first_try, with_hints and explained
  });
}

/** Every saved set for one subject and grade, oldest first. Returns { data, error }. */
export function getTopicProgress(childId: string, subject: Problem["subject"], grade: number) {
  return supabase
    .from("topic_progress")
    .select("topic, first_try, with_hints, explained, created_at")
    .eq("child_id", childId)
    .eq("subject", subject)
    .eq("grade", grade)
    .order("created_at", { ascending: true });
}

/** Did this set go well? Nothing explained, and at least as many first-try
 * answers as with-hints answers (and at least one first try).
 * 2 first try + 1 with hints → yes. 1 first try + 2 with hints → not yet.
 */
export function isDoneWell(counts: SetCounts): boolean {
  return counts.explained === 0 && counts.first_try > 0 && counts.first_try >= counts.with_hints;
}

/** The names of the topics with at least one set that went well (each name once). */
export function doneWellTopics(rows: (SetCounts & { topic: string })[]): string[] {
  const names = rows.filter(isDoneWell).map((row) => row.topic);
  return [...new Set(names)]; // a Set keeps each name only once
}

/** How many ✓ topics unlock the test: half the topics, rounded up.
 * 13 topics → 7, 5 topics → 3.
 */
export function topicsNeeded(topicCount: number): number {
  return Math.ceil(topicCount / 2);
}

/** The grade of the next level-up test, or null at the top level (9).
 * Level 3 ("below Grade 4") → 4, level 5 → 6, level 9 → null.
 * (A level-3 child sees the Grade 4 topics, so their next test is Grade 4.)
 */
export function nextTestGrade(level: number): number | null {
  return level >= 9 ? null : level + 1;
}

// ─────────────────────────────────────────────────────────────
// Level-up tests (the level_up_attempts table)
// ─────────────────────────────────────────────────────────────

// After a failed test, this many more sets must go well before the
// test unlocks again (so the child can't just keep retrying).
const SETS_AFTER_FAIL = 2;

// Everything the subject page and the test page need to know.
export type LevelUpStatus = {
  doneTopics: string[]; // topics with a ✓
  doneCount: number; // how many of this grade's topics have a ✓
  needed: number; // how many ✓ topics unlock the test
  testGrade: number | null; // the next test's grade, null at the top level
  setsNeededAfterFail: number; // > 0 = a failed test is waiting on more practice
  unlocked: boolean; // true = the child may take the test now
};

/** When a row was saved, as a number that can be compared. */
function savedAt(row: { created_at: string }): number {
  return new Date(row.created_at).getTime();
}

/** Works out the ✓ topics and whether the level-up test is unlocked.
 * level          = the child's level in this subject (ai_profiles)
 * frameworkGrade = the grade of the topics they see (level kept within 4 to 9)
 * topicNames     = the names of those topics
 *
 * Only practice saved AFTER the last passed test counts. Otherwise a level-3
 * child who passed the Grade 4 test would still have their old ✓ on the
 * Grade 4 topics, and the Grade 5 test would unlock straight away.
 * Throws if the database can't be read.
 */
export async function getLevelUpStatus(
  childId: string,
  subject: Problem["subject"],
  level: number,
  frameworkGrade: number,
  topicNames: string[]
): Promise<LevelUpStatus> {
  const [progress, attempts] = await Promise.all([
    getTopicProgress(childId, subject, frameworkGrade),
    supabase
      .from("level_up_attempts")
      .select("grade, passed, created_at")
      .eq("child_id", childId)
      .eq("subject", subject)
      .order("created_at", { ascending: false }), // newest first
  ]);
  if (progress.error) throw progress.error;
  if (attempts.error) throw attempts.error;

  const testGrade = nextTestGrade(level);

  // The newest passed test, and only the practice saved after it.
  const lastPass = attempts.data.find((attempt) => attempt.passed);
  const rows = lastPass
    ? progress.data.filter((row) => savedAt(row) > savedAt(lastPass))
    : progress.data;

  const doneTopics = doneWellTopics(rows).filter((name) => topicNames.includes(name));
  const needed = topicsNeeded(topicNames.length);

  // The newest failed try at THIS test (since the last pass), if any.
  const lastFail = attempts.data.find(
    (attempt) =>
      !attempt.passed &&
      attempt.grade === testGrade &&
      (!lastPass || savedAt(attempt) > savedAt(lastPass))
  );
  let setsNeededAfterFail = 0;
  if (lastFail) {
    const goodSetsSince = rows.filter(
      (row) => isDoneWell(row) && savedAt(row) > savedAt(lastFail)
    ).length;
    setsNeededAfterFail = Math.max(SETS_AFTER_FAIL - goodSetsSince, 0);
  }

  return {
    doneTopics,
    doneCount: doneTopics.length,
    needed,
    testGrade,
    setsNeededAfterFail,
    unlocked: testGrade !== null && doneTopics.length >= needed && setsNeededAfterFail === 0,
  };
}

/** Saves one level-up test result. Returns { error }. */
export function saveLevelUpAttempt(
  childId: string,
  subject: Problem["subject"],
  grade: number, // the grade that was tested
  passed: boolean
) {
  return supabase.from("level_up_attempts").insert({ child_id: childId, subject, grade, passed });
}
