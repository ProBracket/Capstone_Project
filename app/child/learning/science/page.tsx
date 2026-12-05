/** Science lessons (/child/learning/science).
 * Everything happens in components/LessonView.tsx; this page only picks the subject.
 */
"use client";

import LessonView from "@/components/LessonView";

export default function SciencePage() {
  return <LessonView subject="science" />;
}
