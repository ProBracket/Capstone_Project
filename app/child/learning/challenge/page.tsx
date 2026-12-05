/** Challenge page (/child/learning/challenge).
 *
 * The one place for a child's tests:
 * - No calibration yet (they pressed "Do it later") → a "Find your level"
 *   card that opens the calibration test.
 * - Calibrated → one card per subject showing their level and how close the
 *   next level-up test is. Same rule as the topic lists: the test unlocks
 *   once half the topics of their level have a ✓ (lib/topicProgress.ts).
 */
"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { Compass, Lock, Star } from "lucide-react";
import ChildPage from "@/components/ChildPage";
import { useActiveChildId } from "@/app/child/ActiveChildProvider";
import { hasCompletedCalibration } from "@/lib/calibrationResults";
import { gradeLevelLabel } from "@/lib/calibration";
import { getTopicsForSubject } from "@/lib/lessons";
import { getLevelUpStatus, type LevelUpStatus } from "@/lib/topicProgress";
import { SUBJECTS, type Problem } from "@/lib/tutor";
import { SUBJECT_LOOK } from "@/lib/subjects";
import { ui } from "@/lib/ui";

type Subject = Problem["subject"];

// One subject's card: their level and the level-up status (null if it failed to load).
type SubjectChallenge = {
  subject: Subject;
  level: number;
  status: LevelUpStatus | null;
};


/** The line under the progress bar, e.g. "2 more topics to unlock the Grade 6 challenge". */
function statusMessage(status: LevelUpStatus): string {
  if (status.testGrade === null) {
    return "You're at the top level!";
  }
  if (status.unlocked) {
    return `You've unlocked the Grade ${status.testGrade} challenge!`;
  }
  if (status.setsNeededAfterFail > 0) {
    const sets = status.setsNeededAfterFail === 1 ? "set" : "sets";
    return `Practise ${status.setsNeededAfterFail} more ${sets} well to try again.`;
  }
  const left = status.needed - status.doneCount;
  return `${left} more ${left === 1 ? "topic" : "topics"} to unlock the Grade ${status.testGrade} challenge.`;
}

export default function ChallengePage() {
  const childId = useActiveChildId();

  // null = still loading.
  const [calibrated, setCalibrated] = useState<boolean | null>(null);
  const [challenges, setChallenges] = useState<SubjectChallenge[]>([]);
  const [loadFailed, setLoadFailed] = useState(false);

  useEffect(() => {
    // If the child leaves before this finishes, ignore the result.
    let stillHere = true;

    async function load() {
      try {
        const done = await hasCompletedCalibration(childId);
        if (!done) {
          if (stillHere) setCalibrated(false);
          return;
        }

        // All three subjects at once.
        const loaded = await Promise.all(
          SUBJECTS.map(async (subject): Promise<SubjectChallenge> => {
            const topicsResult = await getTopicsForSubject(childId, subject);
            let status: LevelUpStatus | null = null;
            try {
              status = await getLevelUpStatus(
                childId,
                subject,
                topicsResult.level,
                topicsResult.frameworkGrade,
                topicsResult.topics.map((topic) => topic.topic)
              );
            } catch (statusError) {
              console.error(`Could not load ${subject} progress:`, statusError);
            }
            return { subject, level: topicsResult.level, status };
          })
        );
        if (stillHere) {
          setChallenges(loaded);
          setCalibrated(true);
        }
      } catch (error) {
        console.error("Could not load the challenges:", error);
        if (stillHere) setLoadFailed(true);
      }
    }
    load();

    return () => {
      stillHere = false;
    };
  }, [childId]);

  return (
    <ChildPage
      title="Challenge"
      subtitle="Practise your topics, then take a challenge to level up!"
      back={{ href: "/child/learning", label: "Back to Learning" }}
      // trophy sticker (public/stickers/trophy.svg)
      picture={<Image src="/stickers/trophy.svg" alt="" width={80} height={80} unoptimized />}
    >

          {calibrated === null && !loadFailed && (
            <p className="text-lg text-muted">Loading your challenges...</p>
          )}

          {loadFailed && (
            <p className="rounded-2xl bg-danger-soft p-4 text-danger">
              We couldn&apos;t load your challenges. Please refresh the page.
            </p>
          )}

          {/* ----- NOT CALIBRATED YET: the first challenge ----- */}
          {calibrated === false && (
            <section className={`${ui.card} p-10 text-center`}>
              <span className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-primary-soft text-primary">
                <Compass aria-hidden="true" size={40} strokeWidth={2} />
              </span>
              <h2 className="mt-4 text-3xl font-bold">Your first challenge: find your level</h2>
              <p className="mx-auto mt-2 max-w-xl text-lg text-muted">
                Answer a few questions in Math, Science and Literature. It helps
                Bud pick lessons that are just right for you. No pressure, just do your best!
              </p>
              <Link
                href={`/calibration?childId=${childId}`}
                className={`${ui.button.primary} mt-6`}
              >
                Start the challenge
              </Link>
            </section>
          )}

          {/* ----- CALIBRATED: one card per subject ----- */}
          {calibrated === true && (
            <ul className="grid gap-6 md:grid-cols-3">
              {challenges.map(({ subject, level, status }) => {
                const look = SUBJECT_LOOK[subject];
                const percent =
                  status === null || status.needed === 0
                    ? 0
                    : Math.min((status.doneCount / status.needed) * 100, 100);

                return (
                  <li key={subject} className={`flex flex-col rounded-3xl border-b-8 p-6 ${look.tile}`}>
                    <div className="flex items-center gap-3">
                      <span className="flex h-12 w-12 items-center justify-center rounded-full bg-white/50">
                        <look.Icon aria-hidden="true" size={26} strokeWidth={2.25} />
                      </span>
                      <div>
                        <h2 className="text-2xl font-bold">{look.title}</h2>
                        <p className="font-semibold opacity-80">You&apos;re {gradeLevelLabel(level)}</p>
                      </div>
                    </div>

                    {status === null ? (
                      <p className="mt-4 font-semibold">We couldn&apos;t load this one. Try again later.</p>
                    ) : (
                      <>
                        {status.testGrade !== null && (
                          <div
                            role="progressbar"
                            aria-label={`${look.title} topics done`}
                            aria-valuenow={status.doneCount}
                            aria-valuemin={0}
                            aria-valuemax={status.needed}
                            className="mt-5 h-3 rounded-full bg-white/60"
                          >
                            <div className={`h-3 rounded-full ${look.bar}`} style={{ width: `${percent}%` }} />
                          </div>
                        )}
                        <p className="mt-3 font-semibold">{statusMessage(status)}</p>
                      </>
                    )}

                    {/* Pushes the button to the bottom so all three cards line up. */}
                    <div className="mt-auto pt-5">
                      {status?.unlocked ? (
                        <Link
                          href={`/child/learning/level-up?subject=${subject}`}
                          className="flex items-center justify-center gap-2 rounded-2xl bg-white px-5 py-3 text-center text-lg font-extrabold transition hover:-translate-y-0.5"
                        >
                          <Star aria-hidden="true" size={20} fill="currentColor" />
                          Take the challenge
                        </Link>
                      ) : (
                        <Link
                          href={`/child/learning/${subject}`}
                          className="flex items-center justify-center gap-2 rounded-2xl bg-white/50 px-5 py-3 text-center font-bold transition hover:bg-white/70"
                        >
                          {status?.testGrade !== null && <Lock aria-hidden="true" size={18} />}
                          Practise {look.title} topics
                        </Link>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
    </ChildPage>
  );
}
