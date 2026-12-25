import type { CardName } from "@/components/watch/Dock";
import type { Scene } from "@/lib/api";

export const NOTE_MAX = 5000;

// The server keeps note and tutor times under 10 minutes; scenes are far shorter.
const TIME_MAX = 600;
export const stampOf = (video: HTMLVideoElement | null) => Math.min(video?.currentTime ?? 0, TIME_MAX);

// How long a button's tick stays, and how long a deleted note takes to fold away.
export const DONE_MS = 700;
export const FOLD_MS = 350;

export const wait = (ms: number) => new Promise((resolve) => window.setTimeout(resolve, ms));

// Folds an element away in FOLD_MS: it fades first, then closes, so its text is never squashed while it shows.
// In a flex column, its negative margin (the gap) takes the gap away too.
export const FOLD =
  "grid min-h-0 grid-rows-[1fr] [transition:opacity_150ms_ease-out,grid-template-rows_250ms_cubic-bezier(0.22,1,0.36,1)_100ms,margin_250ms_cubic-bezier(0.22,1,0.36,1)_100ms] motion-reduce:transition-none";
export const FOLDED = "grid-rows-[0fr] opacity-0";

export const DOCK_KEYS: Record<string, CardName> = { t: "tutor", n: "notes", q: "quiz" };

export const NOTES_FULL = "This lesson has 100 notes. Delete one to add more.";

// A small tip above a `group relative` button. It shows after a short wait, so passing over a control stays quiet.
export const HINT =
  "text-muted-foreground pointer-events-none absolute bottom-[calc(100%+8px)] left-1/2 -translate-x-1/2 rounded-[7px] bg-raised px-2 py-1 text-2xs font-normal whitespace-nowrap opacity-0 inset-ring inset-ring-white/10 transition-opacity duration-150 group-hover:opacity-100 group-hover:delay-500 max-sm:hidden";

export const BUTTON =
  "text-secondary-foreground hover:text-foreground tap relative h-8 rounded-tile px-3.5 text-2sm font-medium transition-[background-color,color,opacity] duration-250 hover:bg-white/6";
export const SOLID =
  "tap relative bg-foreground text-background h-8 rounded-tile px-3.5 text-2sm font-semibold transition-opacity duration-250 disabled:cursor-default disabled:opacity-40";

export const scoreOf = (scenes: Scene[], answers: Record<number, number>) =>
  scenes.filter((scene) => answers[scene.position] === scene.mcq_correct_index).length;
