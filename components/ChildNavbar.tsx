"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BookOpen, House, MessageCircle, Settings, Sprout, Trophy, Users } from "lucide-react";
import { clearActiveChild } from "@/lib/childPin";

// The child area's pages. "exact" means the link is only highlighted on that
// exact page (so "My Home" isn't highlighted on every /child/... page).
// "sub" = shown indented under the link above it (Challenge is part of Learning).
const LINKS = [
  { href: "/child", label: "My Home", Icon: House, exact: true },
  { href: "/child/chat", label: "Chat with Bud", Icon: MessageCircle },
  { href: "/child/learning", label: "Learning", Icon: BookOpen },
  { href: "/child/learning/challenge", label: "Challenge", Icon: Trophy, sub: true },
  { href: "/child/settings", label: "Settings", Icon: Settings },
];

export default function ChildNavbar() {
  // The page we're on right now, e.g. "/child/chat"
  const pathname = usePathname();

  function matches(href: string, exact?: boolean) {
    return exact ? pathname === href : pathname.startsWith(href);
  }

  // Only the closest match is highlighted: on /child/learning/challenge
  // that's "Challenge", not "Learning" too.
  function isActive(href: string, exact?: boolean) {
    return (
      matches(href, exact) &&
      !LINKS.some((link) => link.href.length > href.length && matches(link.href, link.exact))
    );
  }

  // Tell Supabase nobody is playing on this device, so the next child
  // has to pick their profile (and enter their pictures) again.
  // The picker also clears it when it loads, as a second safety check.
  // Also forgets the saved id that lib/activeChild.ts reads.
  function switchLearner() {
    void clearActiveChild();
    localStorage.removeItem("selectedChildId");
  }

  return (
    <aside className="fixed left-0 top-0 flex h-screen w-sidebar flex-col border-r-2 border-border bg-surface">
      {/* Logo */}
      <div className="flex items-center gap-3 px-6 py-6">
        <div className="flex h-11 w-11 items-center justify-center rounded-2xl border-b-4 border-primary-edge bg-primary text-on-primary">
          <Sprout size={24} strokeWidth={2.25} />
        </div>
        <span className="font-display text-2xl font-bold text-foreground">ThinkFirst</span>
      </div>

      {/* Page links */}
      <nav className="flex flex-col gap-1.5 px-3">
        {LINKS.map(({ href, label, Icon, exact, sub }) => {
          const active = isActive(href, exact);
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              // The page you're on = a chunky teal button; the others are plain.
              className={`flex items-center gap-3 rounded-2xl px-3 font-bold transition ${
                sub ? "ml-6 py-2 text-[15px]" : "py-3 text-base"
              } ${
                active
                  ? "border-b-4 border-primary-edge bg-primary text-on-primary"
                  : "border-b-4 border-transparent text-muted hover:bg-surface-muted hover:text-foreground"
              }`}
            >
              <Icon size={sub ? 19 : 22} strokeWidth={2.25} />
              {label}
            </Link>
          );
        })}
      </nav>

      {/* Switch learner: pinned to the bottom (mt-auto).
          Goes to the "Who's learning today?" picker, which locks the
          parent dashboard behind the PIN again. */}
      <div className="mt-auto border-t-2 border-border p-3">
        <Link
          href="/parentview"
          onClick={switchLearner}
          className="flex items-center gap-3 rounded-2xl px-3 py-3 font-bold text-muted transition hover:bg-surface-muted hover:text-foreground"
        >
          <Users size={22} strokeWidth={2.25} />
          Switch learner
        </Link>
      </div>
    </aside>
  );
}
