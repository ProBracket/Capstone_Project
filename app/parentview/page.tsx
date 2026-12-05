/** Parent view (/parentview) — where parents land after logging in.
 * 1. Profile picker: "Who's learning today?" with the parent's children.
 *    Picking a child goes to the child experience at /child. A child
 *    with a picture lock enters their pictures first. Supabase remembers
 *    which child is playing on this device (active_child), not the URL.
 * 2. Gear button → PIN screen.
 * 3. Parent Dashboard → Parent Profile, Child Profiles and Conversation Transcripts.
 *
 * The PIN switch is turned OFF every time the picker shows or Settings opens,
 * so a child picking their profile can't get back into the dashboard
 * without the PIN. Supabase enforces this, not just the screens below.
 */
// "use client" makes this run in the browser, which it needs for useState,
// useEffect, and the logged-in session
"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { FileText, Lock, LogOut, MessagesSquare, Settings, ShieldCheck, Sprout, UserRound, Users, type LucideIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import type { User } from "@supabase/supabase-js";
import { getCurrentUser, onSignInOrOut, signOut } from "@/lib/auth";
import { getChildren, gradeLabel, type Child } from "@/lib/children";
import { lockParentArea } from "@/lib/pin";
import { clearActiveChild, getChildrenWithPin, selectChild } from "@/lib/childPin";
import PinScreen from "./PinScreen";
import ChildPinScreen from "./ChildPinScreen";
import ChildProfiles from "./ChildProfiles";
import ChatHistory from "./ChatHistory";
import ParentProfile from "./ParentProfile";
import { ui } from "@/lib/ui";

const TERMS_VERSION = "draft-sprint3-v1";
const CONSENT_VERSION = "draft-sprint3-v1";

type Screen =
  | "home" // profile picker
  | "pin"
  | "dashboard"
  | "parent-profile"
  | "child-profiles"
  | "transcripts" | "terms" | "consent"
  | "child-pin"; // a child's picture PIN

// The Parent Dashboard's tiles: same chunky style as the child pages.
const DASHBOARD_TILES: { screen: Screen; title: string; text: string; Icon: LucideIcon; colour: string }[] = [
  {
    screen: "parent-profile",
    title: "Parent Profile",
    text: "Your name, email and PIN.",
    Icon: UserRound,
    colour: "bg-amber-200 border-amber-400 text-amber-950",
  },
  {
    screen: "child-profiles",
    title: "Child Profiles",
    text: "Add children, grades, mic and locks.",
    Icon: Users,
    colour: "bg-sky-200 border-sky-400 text-sky-950",
  },
  {
    screen: "transcripts",
    title: "Conversation Transcripts",
    text: "Read your children's chats with Bud.",
    Icon: MessagesSquare,
    colour: "bg-pink-200 border-pink-400 text-pink-950",
  },
  {
    screen: "consent",
    title: "Consent & Privacy",
    text: "What ThinkFirst stores.",
    Icon: ShieldCheck,
    colour: "bg-teal-200 border-teal-400 text-teal-950",
  },
  {
    screen: "terms",
    title: "Terms & Conditions",
    text: "The rules for using ThinkFirst.",
    Icon: FileText,
    colour: "bg-violet-200 border-violet-400 text-violet-950",
  },
];

// Colours for the profile picker's letter avatars.
const AVATAR_COLOURS = [
  "bg-amber-200 text-amber-900",
  "bg-sky-200 text-sky-900",
  "bg-pink-200 text-pink-900",
  "bg-teal-200 text-teal-900",
  "bg-violet-200 text-violet-900",
];

export default function ParentView() {
  // tool to go to another page in code
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null); // null = not signed in
  const [profiles, setProfiles] = useState<Child[]>([]);
  const [loading, setLoading] = useState(true); // true until the first user check finishes
  const [error, setError] = useState(""); // red banner
  const [screen, setScreen] = useState<Screen>("home");
  // Who's loaded right now, so a repeat sign-in event for the same parent is ignored
  const userIdRef = useRef<string | null>(null);
  const [lockedIds, setLockedIds] = useState<string[]>([]); // children with a picture lock
  const [pinChild, setPinChild] = useState<Child | null>(null); // who is typing their pictures

  // Which profiles show 🔒. Reloaded whenever the picker shows, since the
  // parent may have just changed a lock in Child Profiles.
  // Declared above the useEffect below, because that effect calls it.
  async function refreshLocks() {
    const { data } = await getChildrenWithPin();
    setLockedIds(data);
  }

  // Runs once when the page opens: load the user and their children,
  // then reload whenever they sign in or out
  useEffect(() => {
    // Set to false on cleanup so a slow request can't update the page after it's closed
    let active = true;

    async function loadParent() {
      const { data, error } = await getCurrentUser();

      if (!active) return;

      const nextUser = error ? null : data.user;

      // Same parent as before (Supabase can repeat SIGNED_IN, e.g. when the
      // tab regains focus): keep them on whatever screen they're on
      if (nextUser && nextUser.id === userIdRef.current) {
        setUser(nextUser);
        return;
      }

      userIdRef.current = nextUser?.id ?? null;
      setUser(nextUser);
      setScreen("home");

      if (!nextUser) {
        setProfiles([]);
        setLoading(false);
        return;
      }

      // The picker is showing, so make sure the parent area is locked
      // and no child is marked as playing on this device
      void lockParentArea();
      void clearActiveChild();
      void refreshLocks();

      const { data: children, error: childrenError } = await getChildren();

      if (!active) return;

      if (childrenError) {
        setError(childrenError.message);
      } else {
        setProfiles(children ?? []);
        setError("");
      }

      setLoading(false);
    }

    void loadParent();

    const unsubscribe = onSignInOrOut(() => void loadParent());

    // Cleanup: runs when the page closes
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  // Back to the picker: lock the parent area so a child can't get back in
  function goHome() {
    void lockParentArea();
    void clearActiveChild();
    void refreshLocks();
    setScreen("home");
  }

  // Tapping a profile on the picker: locked profiles ask for their pictures,
  // the others are marked as playing in Supabase and go straight in
  async function pickChild(child: Child) {
    setError("");

    if (lockedIds.includes(child.id)) {
      setPinChild(child);
      setScreen("child-pin");
      return;
    }

    const { error } = await selectChild(child.id);
    if (error) {
      setError(error.message);
      return;
    }
    router.push("/child");
  }

  // Gear button: lock first, then ask for the PIN.
  // Waits for the lock so it can't land after the PIN unlocks.
  async function openSettings() {
    await lockParentArea();
    setScreen("pin");
  }

  async function handleSignOut() {
    await lockParentArea();

    const { error } = await signOut();

    if (error) {
      setError(error.message);
      return;
    }

    // Signed out → back to the website homepage.
    // replace (not push) so the Back button doesn't return to /parentview
    router.replace("/");
  }

  return (
    <main className="min-h-screen bg-background px-4 py-8 text-foreground">
      <div className="mx-auto max-w-3xl">
        {/* Header */}
        <header className="mb-6 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl border-b-4 border-primary-edge bg-primary text-on-primary">
              <Sprout aria-hidden="true" size={24} strokeWidth={2.25} />
            </span>
            <h1 className="font-display text-3xl font-bold text-foreground">ThinkFirst</h1>
          </div>

          {user &&
            (screen === "home" ? (
              <button
                type="button"
                onClick={() => void openSettings()}
                aria-label="Open parent settings"
                title="Parent settings"
                className="rounded-xl border-2 border-b-4 border-border border-b-edge bg-surface p-2 text-foreground transition hover:bg-surface-muted active:translate-y-0.5"
              >
                <Settings aria-hidden="true" size={22} strokeWidth={2.25} />
              </button>
            ) : (
              <button
                type="button"
                onClick={goHome}
                className={ui.button.smallSecondary}
              >
                Back to Home
              </button>
            ))}
        </header>

        {error && (
          <p role="alert" className="mb-6 rounded-2xl bg-danger-soft p-3 font-semibold text-danger">
            {error}
          </p>
        )}

        {/* Three states: loading → not signed in → parent screens */}
        {loading ? (
          <p className="text-muted">Loading...</p>
        ) : !user ? (
          <section className={`${ui.card} p-8 text-center`}>
            <p className="text-foreground">
              Please log in to see your children&apos;s profiles.
            </p>
            <Link
              href="/login"
              className={`${ui.button.small} mt-4`}
            >
              Log in
            </Link>
          </section>
        ) : (
          <>
            {/* Profile picker */}
            {screen === "home" && (
              <section className={`${ui.card} p-8`}>
                <h2 className="text-center font-display text-2xl font-bold">
                  Who&apos;s learning today?
                </h2>

                <p className="mt-1 mb-8 text-center text-lg text-muted">
                  {profiles.length === 0
                    ? "No child profiles yet. Add your first child to get started."
                    : "Choose a child profile to continue learning."}
                </p>

                <div className="flex flex-wrap justify-center gap-4">
                  {profiles.map((child, index) => (
                    <button
                      key={child.id}
                      type="button"
                      onClick={() => pickChild(child)}
                      className={`${ui.cardLink} flex w-36 flex-col items-center p-5`}
                    >
                      {/* First letter of the name as a simple avatar */}
                      <span
                        className={`flex h-16 w-16 items-center justify-center rounded-full font-display text-3xl font-bold ${AVATAR_COLOURS[index % AVATAR_COLOURS.length]}`}
                        aria-hidden="true"
                      >
                        {child.name.charAt(0).toUpperCase()}
                      </span>

                      <h3 className="mt-3 text-lg font-bold">{child.name}</h3>

                      <p className="text-sm text-muted">
                        {gradeLabel(child.grade)}
                      </p>

                      {lockedIds.includes(child.id) && (
                        <span className="mt-2 inline-flex items-center gap-1 rounded-full bg-surface-muted px-2 py-0.5 text-xs font-bold text-muted">
                          <Lock aria-hidden="true" size={12} strokeWidth={2.5} />
                          Locked
                        </span>
                      )}
                    </button>
                  ))}
                </div>
              </section>
            )}

            {screen === "pin" && (
              <PinScreen onUnlocked={() => setScreen("dashboard")} />
            )}

            {screen === "child-pin" && pinChild && (
              <ChildPinScreen
                child={pinChild}
                onUnlocked={() => router.push("/child")}
                onAskGrownUp={openSettings}
                onBack={goHome}
              />
            )}

            {/* Parent Dashboard */}
            {screen === "dashboard" && (
              <section className={`${ui.card} p-8`}>
                <h2 className="font-display text-3xl font-bold">Parent Dashboard</h2>

                <p className="mt-1 mb-6 text-lg text-muted">
                  Manage your ThinkFirst family settings.
                </p>

                <div className="grid gap-4 sm:grid-cols-2">
                  {DASHBOARD_TILES.map(({ screen: target, title, text, Icon, colour }) => (
                    <button
                      key={target}
                      type="button"
                      onClick={() => setScreen(target)}
                      className={`flex items-center gap-4 rounded-3xl border-b-8 p-5 text-left transition hover:-translate-y-1 hover:shadow-raised active:translate-y-0.5 ${colour}`}
                    >
                      <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-white/60">
                        <Icon aria-hidden="true" size={28} strokeWidth={2.25} />
                      </span>
                      <span>
                        <span className="block font-display text-xl font-bold">{title}</span>
                        <span className="mt-0.5 block text-sm font-semibold opacity-80">{text}</span>
                      </span>
                    </button>
                  ))}

                  <button
                    type="button"
                    onClick={() => void handleSignOut()}
                    className={`${ui.cardLink} flex items-center gap-4 p-5 text-left`}
                  >
                    <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-danger-soft text-danger">
                      <LogOut aria-hidden="true" size={28} strokeWidth={2.25} />
                    </span>
                    <span>
                      <span className="block font-display text-xl font-bold text-danger">Log out</span>
                      <span className="mt-0.5 block text-sm text-muted">Sign out of your parent account.</span>
                    </span>
                  </button>
                </div>
              </section>
            )}

            {screen === "parent-profile" && (
              <ParentProfile
                user={user}
                onUserUpdated={setUser}
                onBack={() => setScreen("dashboard")}
              />
            )}

            {/* TERMS & CONDITIONS */}
        {screen === "terms" && (
          <section className={`${ui.card} p-8`}>
            <h2 className="mb-2 font-display text-3xl font-bold">
              ThinkFirst Terms &amp; Conditions
            </h2>

            <p className="mb-6 text-sm text-amber-700">
              Draft version {TERMS_VERSION} — team review required
              before public use.
            </p>

            <div className="space-y-4 leading-relaxed text-foreground">
              <p>
                <strong>1. Educational Purpose.</strong>{" "}
                ThinkFirst supports literacy, mathematics, science,
                and critical thinking for children ages 8–14.
              </p>

              <p>
                <strong>2. Parent Responsibility.</strong>{" "}
                Parents or authorized guardians manage their accounts
                and supervise children using the application.
              </p>

              <p>
                <strong>3. AI Content.</strong>{" "}
                AI-assisted educational responses may contain errors
                and should be reviewed.
              </p>

              <p>
                <strong>4. Appropriate Use.</strong>{" "}
                Users should not submit unnecessary personal or
                sensitive information or misuse the service.
              </p>

              <p>
                <strong>5. Privacy.</strong>{" "}
                Read the Parental Consent information for details
                about child data, learning activities, and microphone
                features.
              </p>

              <p>
                <strong>6. Changes.</strong>{" "}
                Terms must be reviewed, versioned, and communicated
                before they take effect.
              </p>
            </div>

            <button
              type="button"
              className={`${ui.button.smallSecondary} mt-7`}
              onClick={() => setScreen("dashboard")}
            >
              Back
            </button>
          </section>
        )}

        {/* PARENTAL CONSENT */}
        {screen === "consent" && (
          <section className={`${ui.card} p-8`}>
            <h2 className="mb-2 font-display text-3xl font-bold">
              Parental Consent &amp; Privacy
            </h2>

            <p className="mb-6 text-sm text-amber-700">
              Draft version {CONSENT_VERSION} — verify actual data
              handling before release.
            </p>

            <div className="space-y-4 leading-relaxed text-foreground">
              <p>
                <strong>1. Parent Account Data.</strong>{" "}
ThinkFirst uses Supabase Authentication to manage
parent names, email addresses and account credentials.
</p>

<p>
<strong>2. Child Profile Data.</strong>{" "}
The main database stores child names, dates of birth,
school grades and profile settings.
</p>

<p>
<strong>3. Learning Data.</strong>{" "}
The separate AI database stores calibrated learning
levels for mathematics, science and literature
to personalize learning activities.
</p>

<p>
<strong>4. AI Conversation Data.</strong>{" "}
Bud is designed to store conversation records,
messages and timestamps in the separate AI
Supabase database.
</p>

<p>
<strong>5. External AI Processing.</strong>{" "}
ThinkFirst uses OpenAI to generate educational
responses and lessons. Chat messages and conversation
history may be sent to OpenAI for processing.
Children should not enter sensitive personal information.
</p>

<p>
<strong>6. Privacy and Access.</strong>{" "}
ThinkFirst is designed to restrict family information
to authorized guardians. Database permissions and
transcript access controls require verification.
</p>

<p>
<strong>7. Prototype Limitations.</strong>{" "}
Data retention, deletion procedures and consent
withdrawal processes have not been fully established.
This application is an educational prototype.
</p></div>

            <button
              type="button"
              className={`${ui.button.smallSecondary} mt-7`}
              onClick={() => setScreen("dashboard")}
            >
              Back
            </button>
          </section>
        )}

        
{/* Conversation Transcripts: the parent picks a child, then a
                conversation, and reads it (ChatHistory.tsx). */}
            {screen === "transcripts" && (
              <ChatHistory
                profiles={profiles}
                onBack={() => setScreen("dashboard")}
              />
            )}

            {screen === "child-profiles" && (
              <ChildProfiles
                profiles={profiles}
                onAdded={(child) => setProfiles((prev) => [...prev, child])}
                // A child was changed (e.g. microphone switched): go through the list
                // and swap in the new version where the id matches; keep everyone else as-is.
                onUpdated={(updated) =>
                  setProfiles((prev) =>
                    prev.map((child) => (child.id === updated.id ? updated : child))
                  )
                }
                onBack={() => setScreen("dashboard")}
              />
            )}
          </>
        )}

        <footer className="mt-8 text-center text-sm text-muted">
          ThinkFirst — Don&apos;t answer first. Think first.
        </footer>
      </div>
    </main>
  );
}



