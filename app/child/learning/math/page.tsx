/** Math lessons (/child/learning/math).
 * Everything happens in components/LessonView.tsx; this page only picks the subject.
 */
"use client";

import LessonView from "@/components/LessonView";

export default function MathPage() {
  return <LessonView subject="math" />;
}
