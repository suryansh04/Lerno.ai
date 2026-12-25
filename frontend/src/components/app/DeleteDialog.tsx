import { useEffect, useId, useRef, useState, type FormEvent } from "react";

import ActionButton from "@/components/watch/ActionButton";
import { BUTTON } from "@/components/watch/shared";
import { ApiError } from "@/lib/api";

interface DeleteDialogProps {
  title: string;
  text: string;
  failure: string;
  // A word to type first, for a delete that must never happen by a wrong click.
  word?: string;
  onClose: () => void;
  onDelete: () => Promise<void>;
}

// A native modal: the browser keeps the focus inside, and gives it back on close.
export default function DeleteDialog({ title, text, failure, word, onClose, onDelete }: DeleteDialogProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const id = useId();
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const ready = !word || typed.trim() === word;

  useEffect(() => dialog.current!.showModal(), []);

  const remove = async (event: FormEvent) => {
    event.preventDefault();
    if (!ready || busy) return;
    setError("");
    setBusy(true);
    // On success the page that opened this dialog removes it.
    try {
      await onDelete();
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : failure);
      setBusy(false);
    }
  };

  return (
    <dialog
      ref={dialog}
      aria-labelledby={id}
      onClose={onClose}
      onPointerDown={(event) => event.target === event.currentTarget && dialog.current!.close()}
      // Esc closes only this, not a card on the lesson page below it.
      onKeyDown={(event) => event.stopPropagation()}
      className="motion-safe:animate-pop-in rounded-surface text-foreground bg-raised shadow-dialog m-auto w-[calc(100vw-32px)] max-w-[380px] inset-ring inset-ring-white/8 backdrop:bg-black/55"
    >
      <form onSubmit={remove} className="grid gap-2 p-5">
        <h2 id={id} className="text-base font-semibold break-words">
          {title}
        </h2>
        <p className="text-secondary-foreground text-2sm">{text}</p>
        {word && (
          <label className="text-secondary-foreground text-2sm mt-2 grid gap-2">
            <span>
              Type <b className="text-foreground font-semibold">{word}</b> to confirm
            </span>
            <input
              value={typed}
              onChange={(event) => setTyped(event.target.value)}
              autoFocus
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              // iPhones zoom the page into a box with text under 16px.
              className="text-foreground caret-accent-soft rounded-tile bg-background focus:inset-ring-accent/55 h-9 w-full px-3 text-sm inset-ring inset-ring-white/10 outline-none pointer-coarse:text-base"
            />
          </label>
        )}
        {error && (
          <p role="alert" className="text-danger text-xs">
            {error}
          </p>
        )}
        <div className="mt-3 flex justify-end gap-2">
          <button type="button" autoFocus={!word} onClick={() => dialog.current!.close()} className={BUTTON}>
            Cancel
          </button>
          <ActionButton
            type="submit"
            state={busy ? "busy" : "idle"}
            disabled={!ready}
            labels={["Delete", "Deleting…", "Deleted"]}
            className="bg-danger text-background rounded-tile text-2sm h-8 px-3.5 font-semibold transition-opacity duration-250 disabled:opacity-40"
          />
        </div>
      </form>
    </dialog>
  );
}
