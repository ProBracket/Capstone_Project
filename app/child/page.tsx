import Link from "next/link";
import Image from "next/image";
import { Sprout } from "lucide-react";
import ChildPage from "@/components/ChildPage";
import { SUBJECT_LOOK, SUBJECT_ORDER } from "@/lib/subjects";
import { ui } from "@/lib/ui";

// Child home page (/child): the playful look every child page shares
// (chunky cards and buttons from lib/ui.ts, subject colours from lib/subjects.ts).

export default function ChildHome() {
  return (
    <ChildPage title="Hi there!" subtitle="Ready to learn something new?">
      {/* ----- BIG START CARD (the main thing to do) ----- */}
      <section className={`${ui.hero} flex flex-wrap items-center gap-8 p-8`}>
        <Image src="/stickers/books.png" alt="" width={120} height={120} />

        <div className="min-w-60 flex-1">
          <h2 className="font-display text-3xl font-bold">Let&apos;s start learning!</h2>
          <p className="mt-2 text-lg font-semibold text-teal-100">
            Choose a subject and try a lesson. Bud is here if you get stuck.
          </p>
        </div>

        {/* chunky white button */}
        <Link
          href="/child/learning"
          className="rounded-2xl border-b-4 border-teal-200 bg-white px-8 py-4 text-lg font-extrabold text-teal-700 transition hover:-translate-y-1 hover:shadow-raised active:translate-y-1 active:border-b-0"
        >
          Start learning
        </Link>
      </section>

      {/* ----- SUBJECTS: one bright chunky tile each ----- */}
      <h2 className={`${ui.heading} mt-10`}>Pick a subject</h2>

      <ul className="mt-4 grid gap-5 md:grid-cols-3">
        {SUBJECT_ORDER.map((subject) => {
          const { title, blurb, Icon, tile } = SUBJECT_LOOK[subject];
          return (
            <li key={subject}>
              <Link
                href={`/child/learning/${subject}`}
                className={`block h-full rounded-3xl border-b-8 p-6 transition hover:-translate-y-1 hover:shadow-raised active:translate-y-0.5 ${tile}`}
              >
                <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white/50">
                  <Icon aria-hidden="true" size={30} strokeWidth={2.25} />
                </span>
                <h3 className="mt-4 text-2xl font-bold">{title}</h3>
                <p className="font-semibold opacity-80">{blurb}</p>
              </Link>
            </li>
          );
        })}
      </ul>

      {/* ----- ASK BUD ----- */}
      <Link href="/child/chat" className={`${ui.cardLink} mt-10 flex items-center gap-5 p-6`}>
        <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border-b-4 border-primary-edge bg-primary text-on-primary">
          <Sprout aria-hidden="true" size={34} strokeWidth={2.25} />
        </span>
        <span>
          <span className="block font-display text-2xl font-bold text-foreground">Ask Bud</span>
          <span className="block text-lg text-muted">Stuck? Bud helps you think it through.</span>
        </span>
      </Link>
    </ChildPage>
  );
}
