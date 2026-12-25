import { useEffect } from "react";

import type { CardName } from "@/components/watch/Dock";
import { DOCK_KEYS } from "@/components/watch/shared";
import { SKIP_SECONDS } from "@/lib/seek";

interface LessonKeys {
  skip: (seconds: number) => void;
  toggle: () => void;
  toggleMute: () => void;
  pickCard: (name: CardName) => void;
  closeNotepad: () => void;
  closeAll: () => void;
}

// Space plays, the arrows skip 5 seconds, M mutes, T, N and Q open the tools, Esc closes what is open. Nothing fires
// while the user types.
export default function useLessonKeys({ skip, toggle, toggleMute, pickCard, closeNotepad, closeAll }: LessonKeys) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      if (target.closest("input, textarea")) {
        if (event.key === "Escape") {
          closeNotepad();
          target.blur();
        }
        return;
      }
      if (event.key === " " && !target.closest("button, a")) {
        event.preventDefault();
        toggle();
      } else if (event.key === "ArrowRight") skip(SKIP_SECONDS);
      else if (event.key === "ArrowLeft") skip(-SKIP_SECONDS);
      else if (event.key === "Escape") closeAll();
      else if (event.key.toLowerCase() === "m" && !event.ctrlKey && !event.metaKey && !event.altKey) toggleMute();
      else if (DOCK_KEYS[event.key.toLowerCase()] && !event.ctrlKey && !event.metaKey && !event.altKey) {
        // The card focuses its input at once; without this the key's letter would land in it.
        event.preventDefault();
        pickCard(DOCK_KEYS[event.key.toLowerCase()]);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [skip, toggle, toggleMute, pickCard, closeNotepad, closeAll]);
}
