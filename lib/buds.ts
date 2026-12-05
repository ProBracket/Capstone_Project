/** The Buds a child can pick in Settings: each one has its own look and voice.
 *
 * Shared by the browser (names, avatars, browser-voice fallback) and
 * /api/bud/speak (the OpenAI voice and how it should speak). The choice is
 * saved on the child's profile (children.bud_character). The speak route reads
 * it from there, so the page can't ask for any other voice or instructions.
 *
 * Adding a Bud: add it here, add its drawing to components/BudAvatar.tsx, and
 * add its id to the database check on children.bud_character.
 *
 * To try other voices: openai.fm plays each one with a "vibe".
 * Swap `openaiVoice` and change `style` to taste.
 */

export type BudId = "sprout" | "leaf";

export const DEFAULT_BUD: BudId = "sprout";

// Said in every Bud's style: who is listening and how to read school things.
const FOR_KIDS =
  "You are Bud, a friendly learning buddy talking with a school kid (about 9 to 14 years old). " +
  "Never use baby talk; talk to them like a smart kid. " +
  "Pause briefly after every question so they have time to think. " +
  "Read maths out clearly: say 3/4 as 'three fourths', + as 'plus', = as 'equals'. ";

type Bud = {
  name: string; // "Bud the Sprout"
  about: string; // one line for the Settings card
  voiceLabel: string; // e.g. "Girl voice"
  openaiVoice: string; // one of OpenAI's voice names
  style: string; // how to speak (OpenAI "instructions")
  browserPitch: number; // for the free browser voice if OpenAI isn't available
};

export const BUDS: Record<BudId, Bud> = {
  sprout: {
    name: "Bud the Sprout",
    about: "A round little seed with two leaves on top. Cheerful and warm.",
    voiceLabel: "Girl voice",
    openaiVoice: "sage",
    style:
      FOR_KIDS +
      "Voice: bright, warm and friendly, like a fun older sister or a favourite camp counsellor. " +
      "Tone: upbeat and encouraging, never bossy. " +
      "Pacing: clear and a little slower than normal. " +
      "Emotion: real excitement for right answers and good tries; calm and gentle when something is hard.",
    browserPitch: 1.25,
  },
  leaf: {
    name: "Bud the Leaf",
    about: "One big leaf with a happy face. Energetic and playful.",
    voiceLabel: "Boy voice",
    openaiVoice: "verse",
    style:
      FOR_KIDS +
      "Voice: friendly and energetic, like a cool older brother or a fun sports coach. " +
      "Tone: playful and confident, cheering the kid on. " +
      "Pacing: clear and steady, a little slower than normal, with a bit of bounce. " +
      "Emotion: a big 'yes!' for right answers; relaxed and reassuring when something is tricky.",
    browserPitch: 0.95,
  },
};

export const BUD_IDS = Object.keys(BUDS) as BudId[];

export function isBudId(value: unknown): value is BudId {
  return typeof value === "string" && value in BUDS;
}
