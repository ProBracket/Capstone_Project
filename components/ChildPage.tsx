/** The frame every child page shares: the sidebar, the same width and
 * spacing, and the same page header (optional back link, picture, title,
 * line under it). Pages only pass their content.
 *
 *   <ChildPage title="Settings" subtitle="Pick your Bud">...</ChildPage>
 */
import Link from "next/link";
import type { ReactNode } from "react";
import ChildNavbar from "@/components/ChildNavbar";
import { ui } from "@/lib/ui";

type Props = {
  title: ReactNode;
  subtitle?: ReactNode;
  /** A sticker, icon or avatar shown left of the title. */
  picture?: ReactNode;
  back?: { href: string; label: string };
  /** Page background, e.g. a subject's tint. Default: the app background. */
  background?: string;
  children: ReactNode;
};

export default function ChildPage({ title, subtitle, picture, back, background = "bg-background", children }: Props) {
  return (
    <>
      <ChildNavbar />

      {/* ml-sidebar = leave room for the side menu */}
      <main className={`ml-sidebar min-h-screen px-8 pb-16 pt-10 text-foreground ${background}`}>
        <div className="mx-auto max-w-5xl">
          {back && (
            <Link href={back.href} className={`${ui.backLink} mb-4`}>
              ← {back.label}
            </Link>
          )}

          <header className="flex items-center gap-5">
            {picture}
            <div className="min-w-0">
              <h1 className={ui.title}>{title}</h1>
              {subtitle && <p className="mt-1 text-lg text-muted">{subtitle}</p>}
            </div>
          </header>

          <div className="mt-8">{children}</div>
        </div>
      </main>
    </>
  );
}
