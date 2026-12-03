/** Chat page (/child/chat): where the child talks with Bud.
 *
 * This file only handles the SCREEN: showing messages, the typing box,
 * and (later) the microphone and Bud's voice.
 * When the chat opens, the AI writes this conversation's problems at the
 * child's level (app/api/bud/problems/route.ts), with backup problems if it
 * can't. What Bud says is decided in lib/tutor.ts. The page then asks the AI
 * (app/api/bud/route.ts) to word that reply more naturally, and falls back to
 * the rule-based message if the AI is unavailable.
 */

// "use client" makes this page run in the browser. It needs to, because it
// reacts to typing and clicks (and later uses the microphone and speakers).
"use client";

import { useEffect, useRef, useState } from "react";
import ChildNavbar from "@/components/ChildNavbar";
import { useActiveChildId } from "@/app/child/ActiveChildProvider";
import { getActiveChildId } from "@/lib/activeChild";
import { authHeaders } from "@/lib/authHeaders";
import { getChildLevel } from "@/lib/calibrationResults";
import {
  endConversation,
  getConversations,
  getMessages,
  getTutorState,
  saveMessage,
  saveTutorState,
  startConversation,
  type MessageRole,
  type Conversation,
} from "@/lib/conversations";
import {
  getBudReply,
  getOpeningReply,
  getSummary,
  isValidProblem,
  PRACTICE_PROBLEMS,
  QUESTIONS_PER_SUBJECT,
  SUBJECTS,
  TUTOR_NAME,
  type BudReply,
  type BudStep,
  type Problem,
  type TutorState,
} from "@/lib/tutor";

// ─────────────────────────────────────────────────────────────
// PIECE C1: Show Bud's opening message
// ─────────────────────────────────────────────────────────────

// One message in the chat.
// role uses the same words as the database: "child" or "assistant" (Bud).
type ChatMessage = {
  role: "child" | "assistant";
  text: string;
};

function chatDate(isoDate: string): string {
  return new Date(isoDate).toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

/** Gets new problems for a conversation from /api/bud/problems, QUESTIONS_PER_SUBJECT
 * per subject (lib/tutor.ts), at the child's level for each subject.
 * Never throws: if anything fails (offline, server error, a broken reply),
 * it returns the backup PRACTICE_PROBLEMS so the chat still works.
 */
async function fetchProblems(
  levels: Record<Problem["subject"], number | null>
): Promise<Problem[]> {
  try {
    const response = await fetch("/api/bud/problems", {
      method: "POST",
      headers: await authHeaders(), // includes the login token (lib/authHeaders.ts)
      body: JSON.stringify({ levels }),
    });
    if (!response.ok) {
      return PRACTICE_PROBLEMS;
    }
    const data = await response.json();
    // Only use the reply if it is a list of valid problems, a full round.
    if (
      Array.isArray(data.problems) &&
      data.problems.length === SUBJECTS.length * QUESTIONS_PER_SUBJECT &&
      data.problems.every(isValidProblem)
    ) {
      return data.problems;
    }
    return PRACTICE_PROBLEMS;
  } catch {
    return PRACTICE_PROBLEMS;
  }
}

// ─────────────────────────────────────────────────────────────
// PIECE C2b: Asking the AI to word Bud's reply
// ─────────────────────────────────────────────────────────────

// What /api/bud sends back (see app/api/bud/route.ts).
//   reply null   = use the rule-based message
//   blocked true = the child's message wasn't allowed; show reply instead
type BudAIResult = {
  reply: string | null;
  blocked: boolean;
};

/** Sends the child's message, the current step, the problem being worked on
 * and the child's grade level to /api/bud.
 * level null = unknown (the AI then uses its default wording).
 * Never throws: if anything fails (offline, server error), it returns
 * reply: null so the page simply shows the rule-based message.
 */
async function askBudAI(
  childMessage: string,
  step: BudStep,
  problem: Problem,
  level: number | null
): Promise<BudAIResult> {
  try {
    const response = await fetch("/api/bud", {
      method: "POST",
      headers: await authHeaders(), // includes the login token (lib/authHeaders.ts)
      body: JSON.stringify({ childMessage, step, problem, level }),
    });
    if (!response.ok) {
      return { reply: null, blocked: false };
    }
    return await response.json();
  } catch {
    return { reply: null, blocked: false };
  }
}

export default function ChatPage() {
  // The list of messages on screen. Empty until the problems are ready,
  // then it starts with Bud's opening message.
  // useState gives back two things:
  //   messages    = the current list (read it to draw the screen)
  //   setMessages = the only way to change it (React then redraws the page)
  const [messages, setMessages] = useState<ChatMessage[]>([]);

  // true while the problems for this conversation are being written.
  // The child can't send anything until they're ready.
  const [loadingProblems, setLoadingProblems] = useState(true);

  // Bud's opening message for this conversation. Saved as the first message
  // of the conversation in the parent's chat history.
  const openingMessage = useRef("");

  // ─────────────────────────────────────────────────────────────
  // PIECE C2: The typing box and sending a message
  // ─────────────────────────────────────────────────────────────

  // Bud's memory (which problem, how many wrong tries, finished, results).
  // Passed to getBudReply with every message, then replaced with the new one.
  // Starts with the backup problems; replaced as soon as the new problems
  // arrive (see loadProblems below).
  const [tutorState, setTutorState] = useState<TutorState>(
    () => getOpeningReply().state
  );

  // What the child has typed in the box so far (empty to start).
  const [draft, setDraft] = useState("");

  // true while waiting for the AI. Shows "Bud is thinking…" and stops the
  // child sending a second message before the first one is answered.
  const [thinking, setThinking] = useState(false);

  // The child's grade level for each subject, once looked up.
  // useRef (not useState) because changing it doesn't need to redraw anything.
  const levels = useRef<Partial<Record<Problem["subject"], number | null>>>({});

  /** The grade level Bud should talk at for this subject (TF-11).
   * Looked up once per subject (lib/calibrationResults.ts), then remembered.
   * null if no child is known (e.g. the chat was opened directly).
   */
  async function getLevel(subject: Problem["subject"]): Promise<number | null> {
    if (subject in levels.current) {
      return levels.current[subject] ?? null;
    }

    const childId = getActiveChildId();
    let level: number | null = null;
    if (childId !== null) {
      try {
        level = await getChildLevel(childId, subject);
      } catch {
        level = null; // e.g. offline: Bud still works, just without a level
      }
    }

    levels.current[subject] = level;
    return level;
  }

   // PIECE C8: Chat history (lists past chats)
  const childId = useActiveChildId();
  // Child's saved chats, newest first
  const [pastChats, setPastChats] = useState<Conversation[]>([]);
  // null = the live chats, an id = an old chat shown read-only.
  const [viewingId, setViewingId] = useState<string | null>(null);
  const [viewingMessages, setViewingMessages] = useState<ChatMessage[]>([]);
  const [loadingOldChat, setLoadingOldChat] = useState(false);
  //The live chat's id once it's save (after the first message).
  const [liveId, setLiveId] = useState<string | null>(null);
  const lastOpened = useRef<string | null>(null);

  async function refreshPastChats() {
    const { data, error } = await getConversations(childId);
    if (error || !data) {
      console.error("could not load the chat history:", error);
      return;
    }
    setPastChats(data);
  }

  useEffect(() => {
    let closed = false;
    getConversations(childId).then(({ data, error }) => {
      if(closed) return;
      if (error || !data) {
        console.error("Could not load the chat history:", error);
        return;
      }
      setPastChats(data);
    });
    return () => {
      closed = true;
    };
  }, [childId]);

  async function openChat(conversationId: string | null) {
    // Not while Bud is answering: his reply would land in (and be saved
    // into) the other chat.
    if (thinking) return;
    lastOpened.current = conversationId;

    if (conversationId === null || conversationId === liveId) {
      setViewingId(null);
      return;
    }

    setViewingId(conversationId);
    setViewingMessages([]);
    setLoadingOldChat(true);

    // The messages and Bud's saved memory, loaded at the same time.
    const [{ data, error }, { data: saved }] = await Promise.all([
      getMessages(conversationId),
      getTutorState(conversationId),
    ]);

    if (lastOpened.current !== conversationId) return;
    setLoadingOldChat(false);

    if (error || !data) {
      console.error("Could not load the chat:", error);
      setViewingMessages([
        { role: "assistant", text: "Oops, I couldn't open this chat. Try again later!"},
      ]);
      return;
    }
    const oldMessages = data.map((m) => ({ role: m.role, text: m.content }));

    // Unfinished, with Bud's memory saved, and the problems still look right:
    // make it the live chat again so the child can keep answering.
    if (
      saved &&
      !saved.finished &&
      Array.isArray(saved.problems) &&
      saved.problems.every(isValidProblem)
    ) {
      setMessages(oldMessages);
      setTutorState(saved);
      conversation.current = Promise.resolve(conversationId); // new messages save into THIS chat
      setLiveId(conversationId);
      setLoadingProblems(false);
      setDraft("");
      setViewingId(null);
      return;
    }

    // Finished (or saved before chats could be continued): read-only.
    setViewingMessages(oldMessages);
  }

  // ─────────────────────────────────────────────────────────────
  // PIECE C6: Saving the conversation for parents (TF-15)
  // ─────────────────────────────────────────────────────────────

  // The id of this conversation in the database, once it has been started.
  // Kept as a Promise so that two messages sent close together share the
  // same conversation instead of starting two. null = not started yet.
  const conversation = useRef<Promise<string | null> | null>(null);

  // Saves happen one after another in this queue, so messages are stored
  // in the same order the child saw them, even on a slow connection.
  const saveQueue = useRef<Promise<void>>(Promise.resolve());

  /** Gets this conversation's id, starting the conversation (and saving
   * Bud's opening message) the first time it is needed.
   * Returns null if there's no known child or the database refused.
   */
  function getConversationId(): Promise<string | null> {
    if (conversation.current === null) {
      conversation.current = (async () => {
        const childId = getActiveChildId();
        if (childId === null) {
          return null; // chat opened without picking a child: nothing to save
        }
        const { data, error } = await startConversation(childId);
        if (error || !data) {
          console.error("Could not start the conversation:", error);
          return null;
        }
        await saveMessage(data.id, "assistant", openingMessage.current);
        setLiveId(data.id);
        refreshPastChats();
        return data.id;
      })();
    }
    return conversation.current;
  }

  /** Adds a save to the queue. Never throws: if saving fails, the chat
   * keeps working and the problem is only logged for developers.
   */
  function queueSave(save: (conversationId: string) => PromiseLike<{ error: unknown }>) {
    saveQueue.current = saveQueue.current.then(async () => {
      try {
        const conversationId = await getConversationId();
        if (conversationId === null) {
          return;
        }
        const { error } = await save(conversationId);
        if (error) {
          console.error("Could not save the conversation:", error);
        }
      } catch (error) {
        console.error("Could not save the conversation:", error);
      }
    });
  }

  /** Saves one message on screen to the conversation. */
  function recordMessage(role: MessageRole, text: string) {
    queueSave((conversationId) => saveMessage(conversationId, role, text));
  }

  /** Runs when the child presses Send (or the Enter key).
   * SubmitEvent = the event a form fires when it's submitted. (The other pages
   * use React.FormEvent, which the latest React types mark as outdated.)
   * async = this function waits for the AI's reply partway through.
   */
  async function handleSend(event: React.SubmitEvent<HTMLFormElement>) {
    // Stop the browser's default form behaviour, which would reload the page.
    event.preventDefault();

    // Remove spaces at the start and end. Ignore empty messages,
    // and ignore new messages while Bud is still answering the last one.
    const text = draft.trim();
    if (text === "" || thinking || loadingProblems) {
      return;
    }

    // 1. The rules decide what happens (correct, hint 2, explain...).
    //    All the rules live in lib/tutor.ts.
    const reply = getBudReply(tutorState, text);

    // 2. Show the child's message straight away and empty the typing box.
    //    (previous) => ... means "start from the latest list", which matters
    //    because the list may have changed while we wait for the AI.
    //    .concat() makes a NEW list, which is what React needs to redraw.
    setMessages((previous) => previous.concat({ role: "child", text: text }));
    setDraft("");
    // Saved for the parent's chat history, including messages that are
    // blocked, so parents can see what their child tried to ask.
    recordMessage("child", text);

    // 3. Ask the AI to word the reply. Start with the rule-based message;
    //    it is used whenever the AI doesn't give a usable reply.
    let budText = reply.message;
    let countThisMessage = true; // false if the message was blocked

    // "done" (conversation over) never needs the AI.
    if (reply.step.kind !== "done") {
      setThinking(true);
      // The child's level for this problem's subject, so the AI can use
      // words that fit their grade (TF-11).
      const problem = tutorState.problems[reply.step.problemIndex];
      const level = await getLevel(problem.subject);
      const ai = await askBudAI(text, reply.step, problem, level);
      setThinking(false);

      if (ai.blocked && ai.reply !== null) {
        // Not allowed: show the "talk with a parent" message and keep the old
        // state, so a blocked message never counts as a try.
        budText = ai.reply;
        countThisMessage = false;
      } else if (ai.reply !== null) {
        // The AI's words, then the part that always comes from the rules
        // (the next problem, or the problem repeated), if there is one.
        budText = ai.reply;
        if (reply.nextLine !== "") {
          budText = budText + "\n\n" + reply.nextLine;
        }
      }
    }

    // 4. Show Bud's reply, and save it for the parent's chat history.
    setMessages((previous) => previous.concat({ role: "assistant", text: budText }));
    recordMessage("assistant", budText);

    // 5. Keep Bud's updated memory for the next message (unless blocked).
    if (countThisMessage) {
      setTutorState(reply.state);
      // Save Bud's memory too, so this chat can be continued later.
      const newState = reply.state;
      queueSave((conversationId) => saveTutorState(conversationId, newState));

      // This message finished the last problem: mark the conversation as
      // ended and save the summary parents see (getSummary in lib/tutor.ts).
      if (!tutorState.finished && reply.state.finished) {
        const summary = getSummary(reply.state);
        queueSave(async (conversationId) => {
          const result = await endConversation(conversationId, summary);
          refreshPastChats(); // so the list shows the summary
          return result;
        });
      }
    }
  }

  // ─────────────────────────────────────────────────────────────
  // PIECE C3: Auto-scroll and "More questions"
  // ─────────────────────────────────────────────────────────────

  // useRef: a reference to a real element on the screen. It's attached
  // (with ref={bottomRef} below) to an invisible marker after the last message.
  // null to start, because the marker doesn't exist until the page is drawn.
  const bottomRef = useRef<HTMLDivElement>(null);

  // useEffect: "after the screen redraws, run this code".
  // The [messages, thinking] at the end means: only run it when one of those
  // changes, i.e. whenever a new bubble or the "thinking" bubble appears.
  useEffect(() => {
    // Scroll the chat so the bottom marker (the newest message) is in view.
    // ?. means "only if it exists": skip it if the marker isn't on screen yet.
    // behavior "smooth" = glide instead of jumping;
    // block "nearest"   = scroll only as much as needed (so the whole page doesn't jump).
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [messages, thinking, viewingId, viewingMessages]);

  // ─────────────────────────────────────────────────────────────
  // PIECE C7: New problems for every conversation
  // ─────────────────────────────────────────────────────────────

  /** Gets new problems at the child's level and builds Bud's opening reply
   * for them. Changes nothing on screen (showOpening does that).
   */
  async function prepareOpening(): Promise<BudReply> {
    // The child's level for each subject, looked up at the same time.
    const [math, science, literature] = await Promise.all(SUBJECTS.map(getLevel));
    const problems = await fetchProblems({ math, science, literature });
    return getOpeningReply(problems);
  }

  /** Starts the conversation on screen with Bud's opening message. */
  function showOpening(opening: BudReply) {
    openingMessage.current = opening.message;
    setTutorState(opening.state);
    setMessages([{ role: "assistant", text: opening.message }]);
    setLoadingProblems(false);
  }

  /** Gets new problems, then shows the opening. Used on "More questions". */
  function loadProblems() {
    prepareOpening().then(showOpening);
  }

  // Load the first problems once, when the page opens.
  // The empty list [] at the end means "only run this once".
  // The screen only changes inside .then(), after the problems arrive.
  useEffect(() => {
    prepareOpening().then(showOpening);
    // These functions only use refs and state setters, which never change,
    // so it is safe to leave them out of the list.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Runs when the child clicks "More questions" after finishing a round.
   * Clears the chat and gets brand-new problems.
   */
  function handleStartOver() {
    setMessages([]);
    setDraft("");
    setLoadingProblems(true);
    // The next message starts a new conversation in the parent's history.
    conversation.current = null;
    setLiveId(null);
    setViewingId(null);
    loadProblems();
  }

  // Design from the chat redesign (#21, #22): Bud's header, bubbles with his
  // avatar, typing dots, and the team's colour tokens from globals.css.
  const viewingOldChat = viewingId !== null;
  const shownMessages = viewingOldChat ? viewingMessages : messages;
  const viewedChat = pastChats.find((chat) => chat.id === viewingId);
  const oldChats = pastChats.filter((chat) => chat.id !== liveId);

  return (
    <>
      <ChildNavbar />

      {/* ml-sidebar = a left margin the width of the side menu, so the chat
          sits beside the menu instead of underneath it. */}
      <main className="ml-sidebar h-screen bg-background p-6 flex justify-center">
        <div className="flex h-full w-full max-w-5xl overflow-hidden rounded-card border border-border bg-surface shadow-raised">
          <aside className="flex w-60 shrink-0 flex-col border-r border-border">
            <h2 className="border-b border-border px-5 py-5 text-lg font-bold text-foreground">
              Your chats
            </h2>
            <div className="flex flex-1 flex-col gap-1 overflow-y-auto p-3">
              <button
                type="button"
                onClick={() => openChat(null)}
                disabled={thinking}
                aria-current={!viewingOldChat ? "true" : undefined}
                className={`rounded-xl px-3 py-3 text-left transition disabled:opacity-50 ${
                  !viewingOldChat ? "bg-primary-soft" : "hover:bg-surface-muted"
                }`}
                >
                  <span className="block font-semibold text-foreground">Current Chat</span>
                  <span className="block text-sm text-muted">
                    {tutorState.finished ? "Finished" : "In progress"}
                  </span>
                </button>

                {oldChats.map((chat) => (
                  <button
                    key={chat.id}
                    type="button"
                    onClick={() => openChat(chat.id)}
                    disabled={thinking}
                    aria-current={viewingId === chat.id ? "true" : undefined}
                    className={`rounded-xl px-3 py-3 text-left transition disabled:opacity-50 ${
                      viewingId === chat.id ? "bg-primary-soft" : "hover:bg-surface-muted"
                    }`}
                    >
                      <span className="block font-semibold text-foreground">
                        {chatDate(chat.started_at)}
                      </span>
                      <span className="line-clamp-2 text-sm text-muted">
                        {chat.summary ?? "Not finished"}
                      </span>
                    </button>
                ))}

                {oldChats.length === 0 && (
                  <p className="px-3 py-2 text-sm text-muted"> Your old chats will show up here</p>
                )}
            </div>
          </aside>

          {/* ----- THE CHAT (right column) ----- */}
          <div className="flex min-w-0 flex-1 flex-col">

          {/* Header: Bud's avatar and name */}
          <header className="flex items-center gap-4 border-b border-border px-6 py-4">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary-soft text-2xl">
              🌱
            </div>
            <div>
              <h1 className="text-xl font-bold text-foreground">{TUTOR_NAME}</h1>
              <p className="text-sm text-muted">Your Think First learning buddy</p>
            </div>
          </header>

          {/* Only when an old chat is open: which one it is, and the way back. */}
          {viewingOldChat && (
            <div className="flex items-center justify-between gap-3 border-b border-border bg-surface-muted px-6 py-3">
              <p className="font-semibold text-muted">
                Old chat{viewedChat ? ` from ${chatDate(viewedChat.started_at)}` : ""}
              </p>
              <button
                type="button"
                onClick={() => openChat(null)}
                className="rounded-full border border-primary px-4 py-1.5 text-sm font-semibold text-primary transition hover:bg-primary-soft"
              >
                Back to my chat
              </button>
            </div>
          )}

          {/* Messages. overflow-y-auto = scroll inside this box when the
              messages don't fit, so the typing box always stays visible. */}
          <div className="flex flex-1 flex-col gap-4 overflow-y-auto px-6 py-6">
            {shownMessages.map((message, index) =>
              message.role === "child" ? (
                // Child's message: right side.
                // whitespace-pre-line makes the "\n" line breaks from tutor.ts show up.
                <div
                  key={index}
                  className="self-end max-w-[75%] rounded-2xl rounded-br-md bg-primary px-4 py-3 text-lg text-on-primary whitespace-pre-line"
                >
                  {message.text}
                </div>
              ) : (
                // Bud's message: left side, with a small avatar.
                <div key={index} className="flex max-w-[80%] items-end gap-2 self-start">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary-soft text-base">
                    🌱
                  </div>
                  <div className="rounded-2xl rounded-bl-md bg-surface-muted px-4 py-3 text-lg text-foreground whitespace-pre-line">
                    {message.text}
                  </div>
                </div>
              )
            )}

            {/* While an old chat is loading. */}
            {viewingOldChat && loadingOldChat && (
              <p className="self-center text-muted">Opening your chat...</p>
            )}

            {/* While the problems are being written. */}
            {!viewingOldChat && loadingProblems && (
              <p className="self-center text-muted">
                {TUTOR_NAME} is getting your questions ready...
              </p>
            )}

            {/* Typing dots while Bud is thinking (waiting for the AI). */}
            {!viewingOldChat && (thinking || loadingProblems) && (
              <div className="flex items-end gap-2 self-start">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary-soft text-base">
                  🌱
                </div>
                <div className="flex gap-1 rounded-2xl rounded-bl-md bg-surface-muted px-4 py-4">
                  <span className="h-2 w-2 animate-bounce rounded-full bg-muted" />
                  <span className="h-2 w-2 animate-bounce rounded-full bg-muted [animation-delay:150ms]" />
                  <span className="h-2 w-2 animate-bounce rounded-full bg-muted [animation-delay:300ms]" />
                </div>
              </div>
            )}

            {/* Only shown once every problem is finished. */}
            {!viewingOldChat && tutorState.finished && (
              <button
                type="button"
                onClick={handleStartOver}
                className="self-center rounded-full border border-primary px-6 py-2 font-semibold text-primary transition hover:bg-primary-soft"
              >
                More questions 🔄
              </button>
            )}

            {/* Invisible marker after the last message. The auto-scroll
                (useEffect above) scrolls to here. */}
            <div ref={bottomRef} />
          </div>

          {/* Typing box, only for the live chat (old chats are read-only).
              A <form> sends when the button is clicked OR when Enter is
              pressed, so no extra code is needed for the Enter key. */}
          {!viewingOldChat && (
          <form
            onSubmit={handleSend}
            className="flex gap-3 border-t border-border bg-surface px-6 py-4"
          >
            <input
              type="text"
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              placeholder={
                tutorState.finished ? "Round finished! Click More questions for more 🌟" : "Type your answer..."
              }
              // No more typing once all the problems are finished.
              disabled={tutorState.finished}
              maxLength={200}
              className="flex-1 rounded-full border border-border bg-background px-5 py-3 text-lg text-foreground placeholder:text-muted outline-none transition focus:border-primary disabled:bg-surface-muted"
            />
            <button
              type="submit"
              // Greyed out while Bud is thinking or when the box is empty.
              disabled={
                tutorState.finished || thinking || loadingProblems || draft.trim() === ""
              }
              className="rounded-full bg-primary px-6 py-3 font-semibold text-on-primary transition hover:bg-primary-hover disabled:opacity-50"
            >
              Send
            </button>
          </form>
          )}
          </div>
        </div>
      </main>
    </>
  );
}
