/** Literature lessons (/child/learning/literature).
 * Everything happens in components/LessonView.tsx; this page only picks the subject.
 */
"use client";

import LessonView from "@/components/LessonView";

export default function LiteraturePage() {
  return <LessonView subject="literature" />;
}
