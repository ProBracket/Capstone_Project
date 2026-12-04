/** "Change PIN" box inside Parent Profile.
 * The parent types their current PIN, then the new one twice.
 * The check and the save both happen in Supabase (change_parent_pin),
 * so a wrong current PIN counts toward the 5-try lockout, just like the PIN screen.
 */
"use client";

import { useState } from "react";
import { changeParentPin } from "@/lib/pin";

// Only digits, at most 4 (the inputs ignore anything else)
function digitsOnly(value: string): string {
  return value.replace(/\D/g, "").slice(0, 4);
}

export default function ChangePin() {
  const [open, setOpen] = useState(false); // form hidden until "Change PIN" is clicked
  const [currentPin, setCurrentPin] = useState("");
  const [newPin, setNewPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(""); // red banner
  const [message, setMessage] = useState(""); // green banner

  function closeForm() {
    setOpen(false);
    setCurrentPin("");
    setNewPin("");
    setConfirmPin("");
    setError("");
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMessage("");

    if (currentPin.length !== 4 || newPin.length !== 4) {
      setError("PINs must be exactly 4 digits.");
      return;
    }
    if (newPin !== confirmPin) {
      setError("The two new PINs don't match.");
      return;
    }
    if (newPin === currentPin) {
      setError("Your new PIN is the same as your current one.");
      return;
    }

    setSaving(true);
    const { data, error } = await changeParentPin(currentPin, newPin);
    setSaving(false);

    if (error) {
      // PGRST202 = the database function doesn't exist yet
      setError(
        error.code === "PGRST202"
          ? "Changing the PIN isn't set up in the database yet."
          : error.message // e.g. "Too many wrong attempts. Try again in a few minutes."
      );
      return;
    }

    if (!data) {
      setError("That's not your current PIN.");
      setCurrentPin("");
      return;
    }

    closeForm();
    setMessage("Your PIN was changed. Use the new one next time.");
  }

  // Same look for all three PIN boxes
  const inputClass =
    "w-full rounded-md border border-slate-300 px-3 py-2 tracking-[0.5em] focus:border-slate-500 focus:outline-none";

  return (
    <div className="mt-6 border-t border-slate-200 pt-6">
      <h3 className="font-semibold">Parent PIN</h3>
      <p className="mt-1 text-sm text-slate-500">
        The 4-digit PIN that opens this dashboard.
      </p>

      {message && (
        <p role="status" className="mt-4 rounded-md bg-green-50 p-3 text-sm text-green-700">
          {message}
        </p>
      )}

      {!open ? (
        <button
          type="button"
          onClick={() => {
            setOpen(true);
            setMessage("");
          }}
          className="mt-4 rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium hover:bg-slate-50"
        >
          Change PIN
        </button>
      ) : (
        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {error && (
            <p role="alert" className="rounded-md bg-red-50 p-3 text-sm text-red-700">
              {error}
            </p>
          )}

          <div>
            <label htmlFor="current-pin" className="mb-1 block text-sm font-medium">
              Current PIN
            </label>
            <input
              id="current-pin"
              type="password"
              inputMode="numeric"
              autoComplete="current-password"
              value={currentPin}
              onChange={(e) => setCurrentPin(digitsOnly(e.target.value))}
              className={inputClass}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="new-pin" className="mb-1 block text-sm font-medium">
                New PIN
              </label>
              <input
                id="new-pin"
                type="password"
                inputMode="numeric"
                autoComplete="new-password"
                value={newPin}
                onChange={(e) => setNewPin(digitsOnly(e.target.value))}
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="confirm-pin" className="mb-1 block text-sm font-medium">
                New PIN again
              </label>
              <input
                id="confirm-pin"
                type="password"
                inputMode="numeric"
                autoComplete="new-password"
                value={confirmPin}
                onChange={(e) => setConfirmPin(digitsOnly(e.target.value))}
                className={inputClass}
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="submit"
              disabled={saving}
              className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-700 disabled:opacity-50"
            >
              {saving ? "Saving..." : "Save new PIN"}
            </button>
            <button
              type="button"
              onClick={closeForm}
              disabled={saving}
              className="rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium hover:bg-slate-50"
            >
              Cancel
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
