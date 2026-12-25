import { cn } from "@/lib/utils";

const KEY_FACE = "bg-linear-to-b from-[#1d2030] to-[#141723] inset-shadow-highlight ring-1 ring-white/7";
export const KEY = `${KEY_FACE} shadow-key`;
export const RAISED_KEY = `${KEY_FACE} inset-shadow-accent-soft/22 shadow-key-lit`;

export const SNAPPY = "duration-300 ease-snappy";

// The long background transition keeps autofilled fields dark.
export const FIELD = cn(
  "placeholder:text-muted-foreground caret-accent-soft h-12 w-full rounded-control bg-background px-4 text-sm outline-none",
  "inset-shadow-well ring-1 ring-white/10",
  "hover:ring-2 hover:ring-accent/55 hover:shadow-halo-soft",
  "focus:ring-2 focus:ring-accent/80 focus:bg-well focus:shadow-halo",
  "aria-invalid:ring-danger/70 aria-invalid:focus:shadow-danger/18",
  "ease-spring transition-[box-shadow,background-color] duration-[400ms]",
  "autofill:[-webkit-text-fill-color:var(--color-foreground)] autofill:[transition:background-color_99999s,box-shadow_400ms_cubic-bezier(0.34,1.56,0.64,1)]",
);

export const UNDERLINE = cn(
  "bg-[linear-gradient(currentColor,currentColor)] bg-[length:0%_1px] bg-[position:0_100%] bg-no-repeat pb-px",
  "transition-[background-size] hover:bg-[length:100%_1px]",
  SNAPPY,
);

export const PRESS = cn("active:scale-[0.985]", SNAPPY);

// Loaded content and its placeholder start their fades this late, so React's work on the new content ends first.
export const SETTLE_MS = 60;
