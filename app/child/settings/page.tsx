/** Settings page (/child/settings): the child's own choices.
 *
 * - Which Bud they talk to (look + voice, lib/buds.ts)
 * - Bud's voice on/off (on = Bud reads every reply out loud)
 * - The microphone is shown but NOT changeable here: only a parent can turn
 *   it on (Parent dashboard → Child Profiles).
 *
 * Everything saves straight away, through setMyBudSettings (lib/children.ts).
 */
"use client";

import { useEffect, useState } from "react";
import { Check, Mic, MicOff } from "lucide-react";
import ChildNavbar from "@/components/ChildNavbar";
import BudAvatar from "@/components/BudAvatar";
import { useActiveChildId } from "@/app/child/ActiveChildProvider";
import { getChild, setMyBudSettings } from "@/lib/children";
import { BUD_IDS, BUDS, type BudId } from "@/lib/buds";
import { stopReading } from "@/lib/voice/readAloud";

type Settings = {
  bud: BudId;
  voiceOn: boolean;
  micAllowed: boolean; // the parent's switch, read-only here
};

export default function SettingsPage() {
  const childId = useActiveChildId();

  const [settings, setSettings] = useState<Settings | null>(null); // null = loading
  const [loadFailed, setLoadFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    let stillHere = true;
    getChild(childId).then(({ data, error }) => {
      if (!stillHere) return;
      if (error || !data) {
        console.error("Could not load the settings:", error);
        setLoadFailed(true);
        return;
      }
      setSettings({ bud: data.bud_character, voiceOn: data.bud_voice_on, micAllowed: data.voice_enabled });
    });
    return () => {
      stillHere = false;
    };
  }, [childId]);

  /** Shows the change at once, saves it, and puts it back if saving failed. */
  async function save(bud: BudId, voiceOn: boolean) {
    if (settings === null || saving) return;
    const before = settings;
    stopReading();
    setSettings({ ...settings, bud, voiceOn });
    setSaving(true);
    setMessage(null);

    const { error } = await setMyBudSettings(bud, voiceOn);
    setSaving(false);
    if (error) {
      console.error("Could not save the settings:", error);
      setSettings(before);
      setMessage({ ok: false, text: "We couldn't save that. Please try again." });
      return;
    }
    setMessage({ ok: true, text: "Saved!" });
  }

  return (
    <>
      <ChildNavbar />

      <main className="ml-sidebar min-h-screen bg-background px-8 pt-12 pb-16 text-foreground">
        <div className="mx-auto max-w-3xl">
          <h1 className="text-4xl font-extrabold">Settings</h1>
          <p className="mt-1 text-lg text-muted">Pick your Bud and how Bud talks to you.</p>

          {settings === null && !loadFailed && <p className="mt-8 text-lg text-muted">Loading your settings...</p>}

          {loadFailed && (
            <p className="mt-8 rounded-card bg-danger-soft p-4 text-danger">
              We couldn&apos;t load your settings. Please refresh the page.
            </p>
          )}

          {settings !== null && (
            <>
              {/* ----- WHICH BUD ----- */}
              <section className="mt-10" aria-labelledby="bud-heading">
                <h2 id="bud-heading" className="text-2xl font-bold">
                  Your Bud
                </h2>
                <div role="radiogroup" aria-labelledby="bud-heading" className="mt-4 grid gap-4 sm:grid-cols-2">
                  {BUD_IDS.map((id) => {
                    const picked = settings.bud === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        role="radio"
                        aria-checked={picked}
                        disabled={saving}
                        onClick={() => save(id, settings.voiceOn)}
                        className={`relative flex flex-col items-center rounded-card border-2 bg-surface p-6 text-center transition hover:-translate-y-0.5 hover:shadow-raised disabled:opacity-60 ${
                          picked ? "border-primary" : "border-border"
                        }`}
                      >
                        {picked && (
                          <span className="absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-full bg-primary text-on-primary">
                            <Check aria-hidden="true" size={18} strokeWidth={3} />
                          </span>
                        )}
                        <span className="flex h-32 w-32 items-center justify-center rounded-full bg-primary-soft">
                          <BudAvatar bud={id} size={92} />
                        </span>
                        <span className="mt-4 text-xl font-bold">{BUDS[id].name}</span>
                        <span className="mt-1 text-sm font-semibold text-primary">{BUDS[id].voiceLabel}</span>
                        <span className="mt-2 text-muted">{BUDS[id].about}</span>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* ----- VOICE ON/OFF ----- */}
              <section className="mt-10 flex items-center gap-6 rounded-card border border-border bg-surface p-6">
                <div className="flex-1">
                  <h2 className="text-2xl font-bold">Bud&apos;s voice</h2>
                  <p className="mt-1 text-muted">
                    {settings.voiceOn
                      ? "Bud says every answer out loud, once, as soon as it arrives."
                      : "Bud stays quiet, and you read the answers yourself."}
                  </p>
                  <p className="mt-1 text-sm text-muted">Bud&apos;s voice is made by AI.</p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={settings.voiceOn}
                  aria-label="Bud's voice"
                  disabled={saving}
                  onClick={() => save(settings.bud, !settings.voiceOn)}
                  className={`relative h-10 w-20 shrink-0 rounded-full transition disabled:opacity-60 ${
                    settings.voiceOn ? "bg-primary" : "bg-border"
                  }`}
                >
                  <span
                    className={`absolute top-1 h-8 w-8 rounded-full bg-white shadow-card transition-all ${
                      settings.voiceOn ? "left-11" : "left-1"
                    }`}
                  />
                </button>
              </section>

              {/* ----- MICROPHONE (parent's choice, shown only) ----- */}
              <section className="mt-4 flex items-center gap-4 rounded-card border border-border bg-surface-muted p-6">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-surface text-muted">
                  {settings.micAllowed ? <Mic aria-hidden="true" /> : <MicOff aria-hidden="true" />}
                </span>
                <div>
                  <h2 className="text-xl font-bold">Microphone: {settings.micAllowed ? "On" : "Off"}</h2>
                  <p className="mt-1 text-muted">
                    {settings.micAllowed
                      ? "You can talk to Bud with the 🎤 button. What you say stays on this device."
                      : "Want to talk to Bud out loud? Ask a grown-up to turn the microphone on."}
                  </p>
                </div>
              </section>

              <p aria-live="polite" className={`mt-4 h-6 font-semibold ${message?.ok ? "text-success" : "text-danger"}`}>
                {message?.text}
              </p>
            </>
          )}
        </div>
      </main>
    </>
  );
}
