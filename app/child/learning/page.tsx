import Link from "next/link";
import Image from "next/image";
import { ArrowRight } from "lucide-react";
import ChildPage from "@/components/ChildPage";
import { SUBJECT_LOOK, SUBJECT_ORDER } from "@/lib/subjects";
import { ui } from "@/lib/ui";

// Choose a Subject page (/child/learning).
// Same chunky subject tiles as the home page, then the Challenge card.

export default function LearningPage() {
  return (
    <ChildPage
      title="Choose a subject"
      subtitle="Pick one to see your topics."
      picture={<Image src="/stickers/books.png" alt="" width={72} height={72} />}
    >
      {/* ----- SUBJECT TILES ----- */}
      <ul className="grid gap-6 md:grid-cols-3">
        {SUBJECT_ORDER.map((subject) => {
          const { title, blurb, Icon, tile } = SUBJECT_LOOK[subject];
          return (
            <li key={subject}>
              <Link
                href={`/child/learning/${subject}`}
                className={`flex h-full flex-col items-center rounded-3xl border-b-8 p-8 text-center transition hover:-translate-y-1 hover:shadow-raised active:translate-y-0.5 ${tile}`}
              >
                <span className="flex h-20 w-20 items-center justify-center rounded-full bg-white/50">
                  <Icon aria-hidden="true" size={40} strokeWidth={2.25} />
                </span>
                <h2 className="mt-5 text-3xl font-bold">{title}</h2>
                <p className="mt-2 font-semibold opacity-80">{blurb}</p>
              </Link>
            </li>
          );
        })}
      </ul>

      {/* ----- CHALLENGE ----- */}
      {/* Where the level tests live: the first "find your level" test,
          then a level-up challenge per subject (/child/learning/challenge). */}
      <Link
        href="/child/learning/challenge"
        className={`${ui.hero} mt-8 flex items-center gap-6 p-8 transition hover:-translate-y-1 hover:shadow-raised active:translate-y-0.5`}
      >
        {/* trophy sticker (public/stickers/trophy.svg). An SVG needs no resizing, so unoptimized. */}
        <span className="flex h-24 w-24 shrink-0 items-center justify-center rounded-full bg-white">
          <Image src="/stickers/trophy.svg" alt="" width={76} height={76} unoptimized />
        </span>
        <span className="min-w-0">
          <span className="block font-display text-3xl font-bold">Challenge</span>
          <span className="mt-1 block text-lg font-semibold text-teal-100">
            Finish your topics, then take a challenge to level up!
          </span>
        </span>
        <ArrowRight aria-hidden="true" size={36} strokeWidth={2.5} className="ml-auto shrink-0" />
      </Link>
    </ChildPage>
  );
}
