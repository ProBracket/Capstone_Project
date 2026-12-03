"use client";

import { useEffect, useRef, useState } from "react";
import ChildNavbar from "@/components/ChildNavbar";
import { useActiveChildId } from "../ActiveChildProvider";
import { authHeaders } from "@/lib/authHeaders";
import { getConversations, getMessages, type Conversation } from "@/lib/conversations";
import { TUTOR_NAME } from "@/lib/tutor";

type ChatMessage = {
  role: "child" | "assistant";
  text: string;
};

const SUGGESTIONS = [
  "Help me with fractions",
  "Why is the sky blue?",
  "Tell me a fun science fact",
  "Help me write a story",
];

const MAX_MESSAGE_LENGTH = 300;
const OOPS_REPLY = "Oops, I couldn't answer that Can you try again?";

function chatDate(isoDate: string): string {
  return new Date(isoDate).toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

export default function ChatPage() {
  const childId = useActiveChildId();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [pastChats, setPastChats] = useState<Conversation[]>([]);
  const [draft, setDraft] = useState("");
  const [thinking, setThinking] = useState(false);
  const [loadingChat, setLoadingChat] = useState(false);
  const lastOpened = useRef<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  async function refreshPastChats() {
    const { data, error } = await getConversations(childId);
    if (error || !data) {
      console.error("Could not load the chat history:", error);
      return;
    }
    setPastChats(data);
  }
  useEffect(() => {
    let closed = false;
    getConversations(childId).then(({ data, error}) => {
      if (closed) return;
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

  async function openChat(conversationId: string) {
    if (thinking || conversationId === activeId) return;
    lastOpened.current = conversationId;

    setActiveId(conversationId);
    setMessages([]);
    setLoadingChat(true);

    const { data, error } = await getMessages(conversationId);
    if (lastOpened.current !== conversationId) return;
    setLoadingChat(false);

    if (error || !data) {
      console.error("Could not load the chat:", error);
      setMessages([{role: "assistant", text: "Oops, I couldn't open this chat. Try again later!" }]);
      return;
    }
    setMessages(data.map((m) => ({ role: m.role, text: m.content })));
  }

  function startNewChat() {
    if (thinking) return;
    lastOpened.current = null;
    setActiveId(null);
    setMessages([]);
    setDraft("");
    setLoadingChat(false);
    inputRef.current?.focus();
  }

  function pickSuggestion(text: string) {
    setDraft(text);
    inputRef.current?.focus();
  }

  async function handleSend(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();

    const text = draft.trim();
    if (text === "" || thinking || loadingChat) return;

    setMessages((previous) => previous.concat({ role: "child", text }));
    setDraft("");
    setThinking(true);

    let reply = OOPS_REPLY;

    try {
      const response = await fetch("/api/bud/chat", {
        method: "POST",
        headers: await authHeaders(),
        body: JSON.stringify({ conversationId: activeId, message: text }),
      });
      if (response.ok) {
        const data: { conversationId: string; reply: string } = await response.json();
        reply = data.reply;
        if (activeId === null) {
          setActiveId(data.conversationId);
          lastOpened.current = data.conversationId;
          refreshPastChats();
        }
      }
    } catch {
      // Offline or the server failed: show OOPS_REPLY.
    }

    setMessages((previous) => previous.concat({ role: "assistant", text: reply }));
    setThinking(false);
    inputRef.current?.focus();
  }

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [messages, thinking]);

  //The Screen
  return (
    <>
      <ChildNavbar/>

      <main className="ml-sidebar h-screen bg-background p-6 flex justify-center">
        <div className="flex h-full w-full max-w-5xl overflow-hidden rounded-card border border-border bg-surface shadow-raised">

          <aside className="flex w-60 shrink-0 flex-col border-r border-border">
            <div className="border-b border-border p-4">
              <button
                type="button"
                onClick={startNewChat}
                disabled={thinking}
                className="w-full rounded-full bg-primary px-4 py-2 font-semibold text-on-priamry transition hover:bg-primary-hover disabled: opacity-50"
                >
                  + New Chat
                </button>
            </div>

            <h2 className="px-5 pt-4 text-xs font-semibold uppercase tracking-wide text-muted">
              Your chats
            </h2>

            <div className="flex flex-1 flex-col gap-1 overflow-y-auto p-3">
              {pastChats.length === 0 && (
                <p className="px-2 py-2 text-sm text-muted"> No Chats yet. Say hi to {TUTOR_NAME}</p>
              )}

              {pastChats.map((chat) => (
                <button
                key={chat.id}
                type="button"
                onClick={() => openChat(chat.id)}
                disabled={thinking}
                aria-current={chat.id === activeId ? "true" : undefined }
                className={`rounded-xl px-3 py-2 text-left transition disabled:opacity-50 ${
                  chat.id === activeId ? "bg-primary-soft" : "hover:bg-surface-muted"
                }`}
                >
                  <span className="block truncate font-medium text-foreground">
                    {chat.summary ?? "New Chat"}
                  </span>
                  <span className="block text-sx text-muted">{chatDate(chat.started_at)}</span>
                </button>
              ))}
            </div>
          </aside>

          <div className="flex min-w-0 flex-1 flex-col">
            <header className="flex items-center gap-4 border-b border-border px-6 py-4">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary-soft text-2xl">
                🌱
                </div>
                <div>
                  <h1 className="texet-xl font-bold text-foreground">{TUTOR_NAME}</h1>
                  <p className="text-sm text-muted">Your Think First learning buddy</p>
                </div>
            </header>

            <div className="flex flex-1 flex-col gap-4 overflow-y-auto px-6 py-6">
              {messages.length === 0 && !loadingChat && (
                <div className =" m-auto flex max-w-md flex-col items-center text-center">
                  <div className="mb-4 flex h-20 w-20 items-center justify-center rounded-full bg-primary-soft text-5xl">
                    🌱
                  </div>
                  <h2 className="text-2xl font-bold text-foreground">Hi! I&apos;m {TUTOR_NAME}</h2>
                  <p className="mt-2 text-lg text-muted">
                    Ask me anything. I&apos;ll help you think it through!
                  </p>
                  <div className="mt-6 flex flex-wrap justify-center gap-2">
                    {SUGGESTIONS.map((text) => (
                      <button
                      key={text}
                      type="button"
                      onClick={() => pickSuggestion(text)}
                      className="rounded-full border border-border bg-surface px-4 py-2 text-sm text-foreground transition hover:border-primary hover:bg-primary-soft"
                      >
                        {text}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {loadingChat && <p className="self-center text-muted">Opening your chat...</p>}

              {messages.map((message, index) => 
                message.role === "child" ? (
                  //child: right side.
                  <div
                    key={index}
                    className="self-end max-w[75%] rounded-2xl rounded-br-md bg-primary px-4 py-3 text-lg text-on-primary whitespace-pre-line"
                    >
                      {message.text}
                    </div>
                ) : (
                  <div key={index} className="flex max-w-[80%] items0end gap-2 self-start">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary-soft text-base">
                      🌱
                    </div>
                    <div className="rounded-2xl rounded-bl-md bg-surfafce-muted px-4 py-4 text-lg text-foreground whitespace-pre-line">
                      {message.text}
                    </div>
                  </div>
                  )
                )}

                {thinking && (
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

                <div ref={bottomRef} />
            </div>

            <form onSubmit={handleSend} className="flex gap-3 border-t border-border bg-surface px-6 py-4">
              <input
                ref={inputRef}
                type="text"
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                placeholder={`Ask ${TUTOR_NAME} anything...`}
                maxLength={MAX_MESSAGE_LENGTH}
                className="flex-1 rounded-full border border-border bg-background px-5 py-3 text-lg text-foreground placeholder:text-muted outline-none transition focus:border-primary"
              />
              <button
                type="submit"
                disabled={thinking || loadingChat || draft.trim() === ""}
                className="rounded-full bg-primary px-6 py-3 font-semibold text-on-priamry transition hover:bg-primary-hover disabled:opacity-50"
                >
                  Send
                </button>
            </form>
          </div>
        </div>
      </main>
    </>
  );
}