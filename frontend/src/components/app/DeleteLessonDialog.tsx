import { useEffect, useRef, useState } from "react";

import ActionButton from "@/components/watch/ActionButton";
import { BUTTON } from "@/components/watch/shared";
import { ApiError } from "@/lib/api";

interface DeleteLessonDialogProps {
  name: string;
  onClose: () => void;
  onDelete: () => Promise<void>;
}

// A native modal: the browser keeps the focus inside, and gives it back on close.
export default function DeleteLessonDialog({ name, onClose, onDelete }: DeleteLessonDialogProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => dialog.current!.showModal(), []);

  const remove = async () => {
    setError("");
    setBusy(true);
    // On success the lesson's row goes, and this dialog with it.
    try {
      await onDelete();
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : "Couldn't delete this lesson. Try again.");
      setBusy(false);
    }
  };

  return (
    <dialog
      ref={dialog}
      aria-labelledby="delete-lesson"
      onClose={onClose}
      onPointerDown={(event) => event.target === event.currentTarget && dialog.current!.close()}
      // Esc closes only this, not a card on the lesson page below it.
      onKeyDown={(event) => event.stopPropagation()}
      className="motion-safe:animate-pop-in rounded-surface text-foreground m-auto w-[calc(100vw-32px)] max-w-[380px] bg-[#12131b] shadow-[inset_0_0_0_1px_rgba(255,255,255,0.08),0_30px_80px_rgba(0,0,0,0.6)] backdrop:bg-black/55"
    >
      <div className="grid gap-2 p-5">
        <h2 id="delete-lesson" className="text-[15px] font-semibold break-words">
          Delete “{name}”?
        </h2>
        <p className="text-secondary-foreground text-[13px]">
          Its videos and your notes will be deleted too. You can't undo this.
        </p>
        {error && (
          <p role="alert" className="text-danger text-xs">
            {error}
          </p>
        )}
        <div className="mt-3 flex justify-end gap-2">
          <button type="button" autoFocus onClick={() => dialog.current!.close()} className={BUTTON}>
            Cancel
          </button>
          <ActionButton
            type="button"
            state={busy ? "busy" : "idle"}
            labels={["Delete", "Deleting…", "Deleted"]}
            onClick={remove}
            className="bg-danger text-background rounded-tile h-8 px-3.5 text-[13px] font-semibold"
          />
        </div>
      </div>
    </dialog>
  );
}
