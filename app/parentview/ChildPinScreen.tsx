"use client";

import { useState } from "react";
import type { Child } from "@/lib/children";
import { verifyChildPin } from "@/lib/childPin";
import { PIN_LENGTH, PIN_PICTURES } from "@/lib/pinPictures";
import { ui } from "@/lib/ui";

type Props = {
    child: Child;
    onUnlocked: () => void;
    onAskGrownUp: () => void;
    onBack: () => void;
};

export default function ChildPinScreen({ child, onUnlocked, onAskGrownUp, onBack }: Props) {
    const [picks, setPicks] = useState<string[]>([]);
    const [checking, setChecking] = useState(false);
    const [message, setMessage] = useState("");
    const [shake, setShake] =useState(false);

    async function handleTap(id: string) {
        if (checking || picks.length >= PIN_LENGTH) return;

        const next = [...picks, id];
        setPicks(next);
        setMessage("");
        if(next.length < PIN_LENGTH) return;

        setChecking(true);
        const { data, error } = await verifyChildPin(child.id, next);
        setChecking(false);

        if (data === true) {
            onUnlocked();
            return;
        }

        setPicks([]);
        if(error) {
            setMessage(error.message);
            return;
        }
        setMessage("Hmm, not quite. Try again!");
        setShake(true);
    }

    return(
        <section className={`${ui.card} mx-auto max-w-sm p-8 text-center`}>
            <span
                className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-primary-soft font-display text-2xl font-bold text-primary"
                aria-hidden="true"
                >
                    {child.name.charAt(0).toUpperCase()}
                </span>
                <h2 className="mt-3 text-xl font-semibold">Hi {child.name}!</h2>
                <p className="mt-1 text-sm text-muted">Tap your {PIN_LENGTH} secret pictures.</p>

                <div
                    className={`mt-4 flex justify-center gap-2 ${shake ? "animate-shake" : ""}`}
                    onAnimationEnd={() => setShake(false)}
                    aria-label={`${picks.length} of ${PIN_LENGTH} picked`}
                    >
                        {Array.from({ length: PIN_LENGTH }, (_, i) => (
                            <span
                                key={i}
                                className={`h-4 w-4 rounded-full ${i < picks.length ? "bg-primary" : "bg-border"}`}
                                />
                        ))}
                    </div>

                    {message && <p role="alert" className="mt-3 text-sm text-foreground">{message}</p>}

                    <div className="mx-auto mt-4 grid max-w-xs grid-cols-3 gap-2">
                        {PIN_PICTURES.map((picture) => (
                            <button
                                key={picture.id}
                                type="button"
                                onClick={() => handleTap(picture.id)}
                                disabled={checking}
                                aria-label={picture.label}
                                className="rounded-2xl border-2 border-b-4 border-border border-b-edge bg-surface py-3 text-4xl transition hover:bg-surface-muted active:translate-y-0.5 disabled:opacity-50"
                                >
                                    {picture.emoji}
                                </button>
                        ))}
                    </div>

                    <div className="mt-6 flex flex-col gap-2">
                        <button
                            type="button"
                            onClick={onAskGrownUp}
                            className="text-sm font-bold text-muted underline hover:text-foreground"
                            >
                                Forgot? Ask a grown-up
                            </button>
                            <button
                                type="button"
                                onClick={onBack}
                                className={`${ui.button.smallSecondary} mx-auto`}
                                >
                                    Back
                                </button>
                    </div>
        </section>
    );
}