/** Read-aloud: turns one of Bud's saved chat replies into speech.
 *
 * Safety rules built into this file:
 * - Login required, like every AI route (lib/serverAuth.ts).
 * - It only speaks text that is ALREADY SAVED as a Bud reply in a chat that
 *   belongs to the child picked on this device. Bud's replies passed the
 *   safety checks in /api/bud/chat before they were saved, so nothing
 *   unchecked is ever spoken. It also means this route can't be used as a
 *   free "say anything" voice machine on our OpenAI credit.
 * - No child data goes to OpenAI here: only Bud's own words.
 * - The audio is not saved anywhere. The page keeps it in memory to replay.
 *
 * Uses its own key (OPENAI_VOICE_API_KEY), so voice is billed separately
 * from the chat (OPENAI_API_KEY). If the key is missing or OpenAI fails, the
 * route answers 503 and the page reads the reply with the browser's voice.
 */

import OpenAI from "openai";
import { BUDS, DEFAULT_BUD, isBudId } from "@/lib/buds";
import { getSignedInUser, notSignedInResponse, supabaseAsUser } from "@/lib/serverAuth";

// gpt-4o-mini-tts shuts down on 2027-01-06 (see OpenAI's deprecations page).
// Change the model name here when moving to its replacement.
const MODEL = "gpt-4o-mini-tts";
// Each Bud's voice is in lib/buds.ts. Which Bud = the child's profile (children.bud_character).
// Bud's replies are capped at 250 tokens in /api/bud/chat, which is well under this.
const MAX_TEXT_LENGTH = 1500;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type SpeakRequest = {
  conversationId: string;
  text: string;
};

/** Checks the request body, or returns null if anything is wrong. */
function readRequest(body: unknown): SpeakRequest | null {
  if (typeof body !== "object" || body === null) {
    return null;
  }
  const { conversationId, text } = body as { conversationId?: unknown; text?: unknown };

  if (typeof conversationId !== "string" || !UUID_PATTERN.test(conversationId)) {
    return null;
  }
  if (typeof text !== "string") {
    return null;
  }
  // Not trimmed: it must match the saved reply exactly.
  if (text.trim() === "" || text.length > MAX_TEXT_LENGTH) {
    return null;
  }
  return { conversationId, text };
}

export async function POST(request: Request) {
  if (!(await getSignedInUser(request))) {
    return notSignedInResponse();
  }

  let body: unknown = null;
  try {
    body = await request.json();
  } catch {
    body = null;
  }
  const parsed = readRequest(body);
  if (parsed === null) {
    return Response.json({ error: "Invalid request" }, { status: 400 });
  }

  const apiKey = process.env.OPENAI_VOICE_API_KEY;
  if (!apiKey) {
    // Not set up (e.g. a teammate's computer): the page uses the browser voice.
    return Response.json({ error: "Read-aloud isn't set up." }, { status: 503 });
  }

  const db = supabaseAsUser(request);

  try {
    // 1. Which child is using this device?
    const { data: childId, error: childError } = await db.rpc("get_active_child");
    if (childError || !childId) {
      return Response.json({ error: "No child is picked on this device." }, { status: 403 });
    }

    // 2-4 run at the same time (they don't depend on each other), so the
    // voice starts sooner. Nothing is spoken unless checks 2 and 3 pass.
    const [{ data: chat }, { data: saved }, { data: child }] = await Promise.all([
      // 2. The chat must belong to that child.
      db.from("conversations")
        .select("child_id")
        .eq("id", parsed.conversationId)
        .maybeSingle(),
      // 3. The text must be one of Bud's saved replies in that chat.
      db.from("conversation_messages")
        .select("id")
        .eq("conversation_id", parsed.conversationId)
        .eq("role", "assistant")
        .eq("content", parsed.text)
        .limit(1),
      // 4. Which Bud did the child pick? (Settings page)
      db.from("children")
        .select("bud_character")
        .eq("id", childId)
        .maybeSingle(),
    ]);
    if (!chat || chat.child_id !== childId) {
      return Response.json({ error: "Chat not found." }, { status: 404 });
    }
    if (!saved || saved.length === 0) {
      return Response.json({ error: "Only Bud's saved replies can be read aloud." }, { status: 404 });
    }
    const bud = BUDS[isBudId(child?.bud_character) ? child.bud_character : DEFAULT_BUD];

    // 5. Make the speech.
    const openai = new OpenAI({ apiKey, timeout: 20_000, maxRetries: 1 });
    const speech = await openai.audio.speech.create({
      model: MODEL,
      voice: bud.openaiVoice,
      input: parsed.text,
      instructions: bud.style,
      response_format: "mp3",
    });

    // Passed straight through as OpenAI makes it, instead of waiting for the
    // whole mp3 first.
    return new Response(speech.body, {
      headers: {
        "Content-Type": "audio/mpeg",
        // Only this browser may keep it; never shared caches.
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    console.error("Bud speak error:", error);
    return Response.json({ error: "Bud's voice isn't working right now." }, { status: 503 });
  }
}
