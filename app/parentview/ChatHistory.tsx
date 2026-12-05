/** Chat History screen (TF-15): parents read their children's conversations
 * with Bud. Opened from the Parent Dashboard, so only after the PIN.
 *
 * 1. The parent picks a child → their conversations are listed, newest first.
 * 2. The parent picks a conversation → the full transcript is shown.
 * Data comes from lib/conversations.ts. Read-only: nothing can be changed here.
 */
"use client";

import { useState } from "react";
import type { Child } from "@/lib/children";
import {
  getConversations,
  getMessages,
  type Conversation,
  type ConversationMessage,
} from "@/lib/conversations";
import { TUTOR_NAME } from "@/lib/tutor";
import { ui } from "@/lib/ui";

type Props = {
  profiles: Child[];
  onBack: () => void;
};

/** Shows a saved date and time in the parent's own format,
 * e.g. "2026-11-22T18:30:00Z" → "Nov 22, 2026, 1:30 PM".
 */
function formatDate(isoDate: string): string {
  return new Date(isoDate).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

export default function ChatHistory({ profiles, onBack }: Props) {
  // The child whose conversations are shown, or null before one is picked.
  const [childId, setChildId] = useState<string | null>(null);
  const [conversations, setConversations] = useState<Conversation[]>([]);

  // The conversation being read, and its messages (null = showing the list).
  const [openConversation, setOpenConversation] = useState<Conversation | null>(null);
  const [messages, setMessages] = useState<ConversationMessage[]>([]);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(""); // red banner

  /** Runs when the parent picks a child: loads that child's conversations. */
  async function pickChild(id: string) {
    setChildId(id);
    setOpenConversation(null);
    setError("");
    setLoading(true);

    const { data, error } = await getConversations(id);

    setLoading(false);
    if (error) {
      setError(error.message);
      setConversations([]);
      return;
    }
    setConversations(data ?? []);
  }

  /** Runs when the parent picks a conversation: loads its transcript. */
  async function openTranscript(conversation: Conversation) {
    setError("");
    setLoading(true);

    const { data, error } = await getMessages(conversation.id);

    setLoading(false);
    if (error) {
      setError(error.message);
      return;
    }
    setMessages(data ?? []);
    setOpenConversation(conversation);
  }

  // The picked child's name, for the headings.
  const childName = profiles.find((child) => child.id === childId)?.name ?? "";

  return (
    <section className={`${ui.card} p-8`}>
      <h2 className="font-display text-2xl font-bold">Chat History</h2>
      <p className="mt-1 mb-6 text-sm text-muted">
        Read your children&apos;s conversations with {TUTOR_NAME}.
      </p>

      {/* 1. Pick a child */}
      {profiles.length === 0 ? (
        <p className="text-sm text-muted">No child profiles yet.</p>
      ) : (
        <div className="mb-6 flex flex-wrap gap-2">
          {profiles.map((child) => (
            <button
              key={child.id}
              type="button"
              onClick={() => void pickChild(child.id)}
              // The picked child's button is filled in.
              className={
                child.id === childId
                  ? "rounded-xl border-b-4 border-primary-edge bg-primary px-4 py-2 text-sm font-bold text-on-primary"
                  : "rounded-xl border-2 border-b-4 border-border border-b-edge bg-surface px-4 py-2 text-sm font-bold hover:bg-surface-muted"
              }
            >
              {child.name}
            </button>
          ))}
        </div>
      )}

      {error && (
        <p role="alert" className="mb-4 rounded-2xl bg-danger-soft p-3 font-semibold text-danger">
          {error}
        </p>
      )}

      {loading && <p className="text-sm text-muted">Loading…</p>}

      {/* 2. The picked child's conversations */}
      {!loading && childId !== null && openConversation === null && (
        conversations.length === 0 ? (
          <p className="text-sm text-muted">
            {childName} hasn&apos;t chatted with {TUTOR_NAME} yet.
          </p>
        ) : (
          <ul className="space-y-2">
            {conversations.map((conversation) => (
              <li key={conversation.id}>
                <button
                  type="button"
                  onClick={() => void openTranscript(conversation)}
                  className={`${ui.tile} w-full px-4 py-3 text-left font-bold transition hover:bg-surface-muted active:translate-y-0.5`}
                >
                  <p className="font-medium">{formatDate(conversation.started_at)}</p>
                  <p className="text-sm text-muted">
                    {/* summary is saved when the child finishes all the problems */}
                    {conversation.summary ?? "Stopped before the end."}
                  </p>
                </button>
              </li>
            ))}
          </ul>
        )
      )}

      {/* 3. One conversation's transcript */}
      {!loading && openConversation !== null && (
        <div>
          <button
            type="button"
            onClick={() => setOpenConversation(null)}
            className="mb-4 text-sm font-bold text-primary hover:underline"
          >
            ← All of {childName}&apos;s conversations
          </button>

          <p className="mb-4 text-sm text-muted">
            {formatDate(openConversation.started_at)}
            {openConversation.summary && ` · ${openConversation.summary}`}
          </p>

          <div className="flex flex-col gap-3">
            {messages.map((message) => (
              <div
                key={message.id}
                // Same layout as the child's chat: child on the right, Bud on the left.
                className={
                  message.role === "child"
                    ? "self-end max-w-[80%] rounded-2xl bg-indigo-600 px-4 py-3 text-white whitespace-pre-line"
                    : "self-start max-w-[80%] rounded-2xl bg-surface-muted px-4 py-3 text-foreground whitespace-pre-line"
                }
              >
                <p className="mb-1 text-xs opacity-75">
                  {message.role === "child" ? childName : TUTOR_NAME}
                </p>
                {message.content}
              </div>
            ))}
          </div>
        </div>
      )}

      <button
        type="button"
        onClick={onBack}
        className={`${ui.button.smallSecondary} mt-6`}
      >
        Back to Dashboard
      </button>
    </section>
  );
}
