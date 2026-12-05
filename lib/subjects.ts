/** Math, Science and Literature: their name, icon and colours, in one place.
 * Every page that shows a subject (Home, Learning, Challenge, the lesson
 * pages, calibration) uses this, so a subject always looks the same.
 *
 * Colours are written out in full ("bg-amber-300") because Tailwind only
 * includes classes it can find spelled out in the code.
 */
import { BookOpen, Calculator, FlaskConical, type LucideIcon } from "lucide-react";
import type { Problem } from "@/lib/tutor";

export type Subject = Problem["subject"];

type SubjectLook = {
  title: string; // "Math"
  blurb: string; // one short line under the title
  Icon: LucideIcon;
  /** The bright chunky tile: background, bottom edge and text colour. */
  tile: string;
  /** A small badge or icon circle in the subject colour. */
  chip: string;
  /** Very light page background for this subject's pages. */
  tint: string;
  /** Hover on white rows in this subject. */
  hover: string;
  /** Progress bar fill. */
  bar: string;
};

export const SUBJECT_LOOK: Record<Subject, SubjectLook> = {
  math: {
    title: "Math",
    blurb: "Numbers, fractions and more",
    Icon: Calculator,
    tile: "bg-amber-300 border-amber-500 text-amber-950",
    chip: "bg-amber-300 text-amber-950",
    tint: "bg-amber-50",
    hover: "hover:border-amber-400 hover:bg-amber-50",
    bar: "bg-amber-500",
  },
  science: {
    title: "Science",
    blurb: "Plants, animals and space",
    Icon: FlaskConical,
    tile: "bg-sky-300 border-sky-500 text-sky-950",
    chip: "bg-sky-300 text-sky-950",
    tint: "bg-sky-50",
    hover: "hover:border-sky-400 hover:bg-sky-50",
    bar: "bg-sky-500",
  },
  literature: {
    title: "Literature",
    blurb: "Reading, grammar and stories",
    Icon: BookOpen,
    tile: "bg-pink-300 border-pink-500 text-pink-950",
    chip: "bg-pink-300 text-pink-950",
    tint: "bg-pink-50",
    hover: "hover:border-pink-400 hover:bg-pink-50",
    bar: "bg-pink-500",
  },
};

export const SUBJECT_ORDER: Subject[] = ["math", "science", "literature"];
