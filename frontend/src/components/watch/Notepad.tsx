import { useEffect, useRef, useState, type FormEvent } from "react";

import ActionButton, { type ActionState } from "@/components/watch/ActionButton";
import { BUTTON, DONE_MS, NOTE_MAX, SOLID } from "@/components/watch/shared";
import Stamp from "@/components/watch/Stamp";
import { cn, formatTime } from "@/lib/utils";

const COUNTER_FROM = 4800;

interface NotepadProps {
  time: number;
  onSave: (content: string) => Promise<void>;
  onCancel: () => void;
}

// A small card over the video, stamped with the moment the note belongs to. It stays open after a save, empty and
// ready for the next note.
export default function Notepad({ time, onSave, onCancel }: NotepadProps) {
  const [text, setText] = useState("");
  const [state, setState] = useState<ActionState>("idle");
  const [error, setError] = useState("");
  const field = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    field.current?.focus();
  }, []);

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (!text.trim() || state !== "idle") return;
    setState("busy");
    setError("");
    try {
      await onSave(text.trim());
    } catch {
      // The text stays, so nothing typed is lost.
      setError("Couldn't save your note. Try again.");
      setState("idle");
      return;
    }
    setText("");
    setState("done");
    field.current?.focus();
    window.setTimeout(() => setState("idle"), DONE_MS);
  };

  return (
    <form
      onSubmit={save}
      className="rounded-tile bg-glass/90 shadow-menu absolute bottom-[46px] left-4 z-10 grid w-[min(340px,calc(100%-32px))] gap-2.5 p-3 inset-ring inset-ring-white/10 backdrop-blur-[16px] sm:bottom-[60px]"
    >
      <header className="text-secondary-foreground flex items-center gap-2.5 text-xs">
        <span className="text-foreground text-2sm font-medium">New note</span>
        <Stamp note>{formatTime(time)}</Stamp>
        {text.length >= COUNTER_FROM && (
          <span className={cn("ml-auto tabular-nums", text.length >= NOTE_MAX && "text-danger")}>
            {text.length} / {NOTE_MAX}
          </span>
        )}
      </header>
      <textarea
        ref={field}
        value={text}
        onChange={(event) => setText(event.target.value)}
        readOnly={state === "busy"}
        maxLength={NOTE_MAX}
        placeholder="What do you want to remember?"
        className="text-foreground caret-accent-soft rounded-tight bg-background inset-shadow-well focus:ring-accent/80 h-[76px] w-full resize-none px-3 py-2.5 text-sm ring-1 ring-white/10 outline-none focus:ring-2"
      />
      {error && <p className="text-danger text-xs">{error}</p>}
      <div className="flex justify-end gap-2">
        <button type="button" onClick={onCancel} className={BUTTON}>
          Cancel
        </button>
        <ActionButton
          type="submit"
          state={state}
          labels={["Save", "Saving…", "Saved"]}
          disabled={!text.trim()}
          className={SOLID}
        />
      </div>
    </form>
  );
}
