/** Parent PIN screen, shown before Settings/Dashboard.
 * First visit: the parent creates a 4-digit PIN (typed twice).
 * After that: the parent enters it. The check happens in Supabase (lib/pin),
 * so the PIN is never stored in this code.
 */
"use client";

import { useEffect, useState } from "react";
import { hasParentPin, setParentPin, verifyParentPin } from "@/lib/pin";
import { ui } from "@/lib/ui";

type Mode = "checking" | "create" | "enter";

type Props = {
  onUnlocked: () => void; // called once the PIN is created or entered correctly
};

export default function PinScreen({ onUnlocked }: Props) {
  const [mode, setMode] = useState<Mode>("checking"); // which form to show
  const [pin, setPin] = useState("");
  const [confirmPin, setConfirmPin] = useState(""); // only used when creating
  const [error, setError] = useState(""); // red banner
  const [submitting, setSubmitting] = useState(false);

  // Runs once: ask Supabase whether this parent already has a PIN
  useEffect(() => {
    let active = true;

    hasParentPin().then(({ data, error }) => {
      if (!active) return;

      if (error) {
        setError(error.message);
      } else {
        setMode(data ? "enter" : "create");
      }
    });

    return () => {
      active = false;
    };
  }, []);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    if (pin.length !== 4) {
      setError("PIN must be exactly 4 digits.");
      return;
    }

    if (mode === "create" && pin !== confirmPin) {
      setError("The two PINs don't match.");
      return;
    }

    setSubmitting(true);

    if (mode === "create") {
      const { error } = await setParentPin(pin);
      setSubmitting(false);

      if (error) {
        setError(error.message);
        return;
      }

      onUnlocked();
      return;
    }

    const { data, error } = await verifyParentPin(pin);
    setSubmitting(false);

    // error = locked out after 5 wrong tries; data false = wrong PIN
    if (error || !data) {
      setError(error ? error.message : "Incorrect PIN. Please try again.");
      setPin("");
      return;
    }

    onUnlocked();
  }

  return (
    <section className={`${ui.card} mx-auto max-w-sm p-8`}>
      <h2 className="text-center font-display text-2xl font-bold">
        {mode === "create" ? "Create a Parent PIN" : "Parent Access"}
      </h2>

      <p className="mt-1 text-center text-sm text-muted">
        {mode === "checking" && "Checking your account..."}
        {mode === "create" &&
          "Choose a 4-digit PIN. You'll need it to open Settings and the Dashboard."}
        {mode === "enter" && "Enter your four-digit parent PIN."}
      </p>

      {error && (
        <p
          role="alert"
          className="mt-4 rounded-2xl bg-danger-soft p-3 font-semibold text-danger"
        >
          {error}
        </p>
      )}

      {mode !== "checking" && (
        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <PinInput
            id="parent-pin"
            label="Parent PIN"
            value={pin}
            onChange={(value) => {
              setPin(value);
              setError("");
            }}
          />

          {mode === "create" && (
            <PinInput
              id="confirm-pin"
              label="Type it again"
              value={confirmPin}
              onChange={(value) => {
                setConfirmPin(value);
                setError("");
              }}
            />
          )}

          {/* Disabled while waiting so it can't be clicked twice */}
          <button
            type="submit"
            disabled={submitting}
            className={`${ui.button.small} w-full`}
          >
            {submitting
              ? "Checking..."
              : mode === "create"
                ? "Save PIN"
                : "Unlock Parent Dashboard"}
          </button>
        </form>
      )}
    </section>
  );
}

type PinInputProps = {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
};

/** Hidden 4-digit input that only accepts numbers. */
function PinInput({ id, label, value, onChange }: PinInputProps) {
  return (
    <div>
      <label htmlFor={id} className="mb-1 block font-bold">
        {label}
      </label>

      <input
        id={id}
        type="password"
        inputMode="numeric"
        pattern="[0-9]{4}"
        maxLength={4}
        autoComplete="off"
        required
        value={value}
        // Strip anything that isn't a digit and cap at 4
        onChange={(event) =>
          onChange(event.target.value.replace(/\D/g, "").slice(0, 4))
        }
        placeholder="Enter 4 digits"
        className={`${ui.input} text-center tracking-widest`}
      />
    </div>
  );
}
