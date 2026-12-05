"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import ChildNavbar from "@/components/ChildNavbar";
import BudAvatar from "@/components/BudAvatar";
import MicButton from "@/components/MicButton";
import { useActiveChildId } from "../ActiveChildProvider";
import { authHeaders } from "@/lib/authHeaders";
import { getConversations, getMessages, type Conversation } from "@/lib/conversations";
import { getChild, setMyBudSettings } from "@/lib/children";
import { readAloud, stopReading } from "@/lib/voice/readAloud";
import { BUDS, DEFAULT_BUD, type BudId } from "@/lib/buds";
import { TUTOR_NAME } from "@/lib/tutor";
import { ui } from "@/lib/ui";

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
// Longest wait for Bud's voice before the reply's text shows without it.
const VOICE_WAIT_MS = 5000;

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
  // Voice: the 🎤 shows only if the parent switched the microphone on.
  const [micAllowed, setMicAllowed] = useState(false);
  // The child's own choices from Settings: which Bud, and is Bud's voice on?
  const [bud, setBud] = useState<BudId>(DEFAULT_BUD);
  const [voiceOn, setVoiceOn] = useState(true);
  const [voiceSaveFailed, setVoiceSaveFailed] = useState(false);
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

  // The microphone (parent's switch, Parent dashboard → Child Profiles)
  // and the child's own Bud settings (Settings page).
  useEffect(() => {
    let closed = false;
    getChild(childId).then(({ data, error }) => {
      if (closed) return;
      if (error || !data) {
        console.error("Could not load the child's settings:", error);
        return;
      }
      setMicAllowed(data.voice_enabled === true);
      setBud(data.bud_character);
      setVoiceOn(data.bud_voice_on);
    });
    return () => {
      closed = true;
    };
  }, [childId]);

  /** Voice On/Off in the header. Saved on the child's profile, like in Settings. */
  async function switchVoice() {
    const next = !voiceOn;
    if (!next) stopBud();
    setVoiceOn(next);
    setVoiceSaveFailed(false);
    const { error } = await setMyBudSettings(bud, next);
    if (error) {
      console.error("Could not save the voice setting:", error);
      setVoiceOn(!next); // put the switch back: it wasn't saved
      setVoiceSaveFailed(true);
    }
  }

  // Stop Bud talking when the child leaves the page.
  useEffect(() => stopReading, []);

  function stopBud() {
    stopReading();
  }


  /** Words from the 🎤 go into the text box, so the child can check them first. */
  function addSpokenText(text: string) {
    setDraft((previous) => (previous.trim() === "" ? text : `${previous.trim()} ${text}`).slice(0, MAX_MESSAGE_LENGTH));
    inputRef.current?.focus();
  }

  async function openChat(conversationId: string) {
    if (thinking || conversationId === activeId) return;
    stopBud();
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
    stopBud();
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
    let savedIn: string | null = null; // the chat the reply was saved in

    try {
      const response = await fetch("/api/bud/chat", {
        method: "POST",
        headers: await authHeaders(),
        body: JSON.stringify({ conversationId: activeId, message: text }),
      });
      if (response.ok) {
        const data: { conversationId: string; reply: string } = await response.json();
        reply = data.reply;
        savedIn = data.conversationId;
        if (activeId === null) {
          setActiveId(data.conversationId);
          lastOpened.current = data.conversationId;
          refreshPastChats();
        }
      }
    } catch {
      // Offline or the server failed: show OOPS_REPLY.
    }

    const showReply = () => {
      setMessages((previous) => previous.concat({ role: "assistant", text: reply }));
      setThinking(false);
      inputRef.current?.focus();
    };

    if (!voiceOn) {
      showReply();
      return;
    }

    // Voice on: Bud says the reply out loud once. The "thinking" bubble stays
    // until Bud starts talking, then the text appears at the same moment.
    // If the voice is slow or fails, the text shows anyway after VOICE_WAIT_MS.
    // There's no replay button; switching Voice off stops Bud mid-sentence.
    // (conversationId null = an error reply that wasn't saved: browser voice.)
    let shown = false;
    const showOnce = () => {
      if (shown) return;
      shown = true;
      clearTimeout(timer);
      showReply();
    };
    const timer = setTimeout(showOnce, VOICE_WAIT_MS);
    readAloud(savedIn, reply, bud, showOnce).finally(showOnce);
  }

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [messages, thinking]);

  //The Screen
  return (
    <>
      <ChildNavbar/>

      <main className="ml-sidebar h-screen bg-background p-6 flex justify-center">
        <div className={`${ui.card} flex h-full w-full max-w-5xl overflow-hidden`}>

          <aside className="flex w-60 shrink-0 flex-col border-r-2 border-border">
            <div className="border-b-2 border-border p-4">
              <button
                type="button"
                onClick={startNewChat}
                disabled={thinking}
                className={`${ui.button.small} w-full`}
                >
                  + New Chat
                </button>
            </div>

            <h2 className="px-5 pt-4 text-lg font-bold text-foreground">Your chats</h2>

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
                className={`rounded-2xl border-2 px-3 py-2 text-left transition disabled:opacity-50 ${
                  chat.id === activeId ? "border-primary bg-primary-soft" : "border-transparent hover:bg-surface-muted"
                }`}
                >
                  <span className="block truncate font-bold text-foreground">
                    {chat.summary ?? "New Chat"}
                  </span>
                  <span className="block text-xs text-muted">{chatDate(chat.started_at)}</span>
                </button>
              ))}
            </div>
          </aside>

          <div className="flex min-w-0 flex-1 flex-col">
            <header className="flex items-center gap-4 border-b-2 border-border px-6 py-4">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-primary-soft">
                <BudAvatar bud={bud} size={38} />
                </div>
                <div>
                  <h1 className="font-display text-2xl font-bold text-foreground">{BUDS[bud].name}</h1>
                  <Link href="/child/settings" className="text-sm text-muted underline-offset-2 hover:text-primary hover:underline">
                    Change your Bud
                  </Link>
                </div>
                <div className="ml-auto flex flex-col items-end gap-1">
                  {/* Bud's voice on/off (also in Settings) */}
                  <button
                    type="button"
                    role="switch"
                    aria-checked={voiceOn}
                    onClick={switchVoice}
                    className="flex items-center gap-2 rounded-2xl border-2 border-b-4 border-border border-b-edge bg-surface py-1 pl-3 pr-1 text-sm font-bold text-foreground transition hover:bg-surface-muted active:translate-y-0.5"
                  >
                    Voice
                    <span
                      className={`rounded-xl px-3 py-1 transition ${
                        voiceOn ? "bg-primary text-on-primary" : "bg-surface text-muted"
                      }`}
                    >
                      {voiceOn ? "On" : "Off"}
                    </span>
                  </button>
                  {voiceSaveFailed ? (
                    <p className="text-xs text-danger">Couldn&apos;t save that. Try again.</p>
                  ) : (
                    voiceOn && <p className="text-xs text-muted">🔊 {TUTOR_NAME}&apos;s voice is made by AI</p>
                  )}
                </div>
            </header>

            <div className="flex flex-1 flex-col gap-4 overflow-y-auto px-6 py-6">
              {messages.length === 0 && !loadingChat && (
                <div className =" m-auto flex max-w-md flex-col items-center text-center">
                  <div className="mb-4 flex h-28 w-28 items-center justify-center rounded-full bg-primary-soft">
                    <BudAvatar bud={bud} size={76} />
                  </div>
                  <h2 className="font-display text-3xl font-bold text-foreground">Hi! I&apos;m {TUTOR_NAME}</h2>
                  <p className="mt-2 text-lg text-muted">
                    Ask me anything. I&apos;ll help you think it through!
                  </p>
                  <div className="mt-6 flex flex-wrap justify-center gap-2">
                    {SUGGESTIONS.map((text) => (
                      <button
                      key={text}
                      type="button"
                      onClick={() => pickSuggestion(text)}
                      className="rounded-2xl border-2 border-b-4 border-border border-b-edge bg-surface px-4 py-2 font-bold text-foreground transition hover:border-primary hover:bg-primary-soft active:translate-y-0.5"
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
                    className="self-end max-w-[75%] rounded-2xl rounded-br-md bg-primary px-4 py-3 text-lg text-on-primary whitespace-pre-line"
                    >
                      {message.text}
                    </div>
                ) : (
                  <div key={index} className="flex max-w-[80%] items-end gap-2 self-start">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary-soft">
                      <BudAvatar bud={bud} size={22} />
                    </div>
                    <div className="rounded-2xl rounded-bl-md bg-surface-muted px-4 py-4 text-lg text-foreground whitespace-pre-line">
                      {message.text}
                    </div>
                  </div>
                  )
                )}

                {thinking && (
                  <div className="flex items-end gap-2 self-start">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary-soft">
                      <BudAvatar bud={bud} size={22} />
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

            <form onSubmit={handleSend} className="flex gap-3 border-t-2 border-border bg-surface px-6 py-4">
              {micAllowed && <MicButton onText={addSpokenText} disabled={thinking || loadingChat} />}
              <input
                ref={inputRef}
                type="text"
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                placeholder={`Ask ${TUTOR_NAME} anything...`}
                maxLength={MAX_MESSAGE_LENGTH}
                className={`${ui.input} flex-1`}
              />
              <button
                type="submit"
                disabled={thinking || loadingChat || draft.trim() === ""}
                className={ui.button.primary}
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