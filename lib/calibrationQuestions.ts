/** Loads the calibration questions from the JSON files.
 * Used by the first calibration test (app/calibration/page.tsx) and the
 * one-subject level-up test (app/child/learning/level-up/page.tsx).
 */
import type { GradeQuestions, Question } from "@/lib/calibration";

import mathQuestions from "@/lib/calibration/math.json";
import scienceQuestions from "@/lib/calibration/science.json";
import literatureQuestions from "@/lib/calibration/literature.json";

/** Gets one list of questions from the JSON files, in their original order.
 * phase "primary" = the main questions, "secondChance" = the short retry.
 * Returns an empty list if that grade has no questions of that kind.
 */
export function getQuestionList(
  subjectName: string,
  grade: number,
  phase: "primary" | "secondChance"
): Question[] {
  const questionData =
    subjectName === "math"
      ? mathQuestions
      : subjectName === "science"
      ? scienceQuestions
      : literatureQuestions;

  const gradeQuestions = questionData[
    `grade${grade}` as keyof typeof questionData
  ] as GradeQuestions | undefined;

  return (gradeQuestions?.[phase] ?? []) as Question[];
}
