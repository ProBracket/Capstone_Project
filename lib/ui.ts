/** The app's "playful" building blocks, as Tailwind class lists.
 *
 * One place for the chunky game-like look, so every page matches:
 * a thick, darker bottom edge (border-b-4 / border-b-8) makes cards and
 * buttons look like real things you can press. Hover floats up, a click
 * sinks down.
 *
 * Use them like: className={ui.card} or className={`${ui.button.primary} w-full`}
 * (Tailwind finds these classes because they're written out in full here.)
 */

// ----- CARDS -----
const card = "rounded-3xl border-2 border-b-8 border-border border-b-edge bg-surface";

export const ui = {
  /** A white chunky card (panels, lists, forms). */
  card,
  /** Same card, for things you click (links, picks): floats on hover. */
  cardLink: `${card} block transition hover:-translate-y-1 hover:shadow-raised active:translate-y-0.5`,
  /** Smaller chunky box (list rows, answer tiles). */
  tile: "rounded-2xl border-2 border-b-4 border-border border-b-edge bg-surface",
  /** The big teal card (the main thing to do on a page). */
  hero: "rounded-3xl border-b-8 border-primary-edge bg-primary text-on-primary",

  // ----- BUTTONS -----
  button: {
    /** Main action: chunky teal. */
    primary:
      "inline-flex items-center justify-center gap-2 rounded-2xl border-b-4 border-primary-edge bg-primary px-6 py-3 text-lg font-extrabold text-on-primary transition hover:bg-primary-hover active:translate-y-1 active:border-b-0 disabled:cursor-not-allowed disabled:opacity-50 disabled:active:translate-y-0 disabled:active:border-b-4",
    /** Second choice: chunky white. */
    secondary:
      "inline-flex items-center justify-center gap-2 rounded-2xl border-2 border-b-4 border-border border-b-edge bg-surface px-6 py-3 text-lg font-extrabold text-foreground transition hover:bg-surface-muted active:translate-y-1 active:border-b-2 disabled:cursor-not-allowed disabled:opacity-50",
    /** Small chunky teal (inside cards and rows). */
    small:
      "inline-flex items-center justify-center gap-2 rounded-xl border-b-4 border-primary-edge bg-primary px-4 py-2 font-extrabold text-on-primary transition hover:bg-primary-hover active:translate-y-0.5 active:border-b-2 disabled:cursor-not-allowed disabled:opacity-50",
    /** Small chunky white. */
    smallSecondary:
      "inline-flex items-center justify-center gap-2 rounded-xl border-2 border-b-4 border-border border-b-edge bg-surface px-4 py-2 font-extrabold text-foreground transition hover:bg-surface-muted active:translate-y-0.5 active:border-b-2 disabled:cursor-not-allowed disabled:opacity-50",
  },

  // ----- TEXT -----
  /** Page title. */
  title: "font-display text-4xl font-bold text-foreground",
  /** Section heading inside a page. */
  heading: "font-display text-2xl font-bold text-foreground",
  /** "← Back to ..." links. */
  backLink: "inline-flex items-center gap-1 font-bold text-muted transition hover:text-foreground",

  // ----- FORM FIELDS -----
  input:
    "w-full rounded-2xl border-2 border-border bg-surface px-4 py-3 text-lg text-foreground placeholder:text-muted outline-none transition focus:border-primary",
};
