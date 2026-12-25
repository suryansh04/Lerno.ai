import type { KeyboardEvent } from "react";

export const SKIP_SECONDS = 5;

/** The time a key moves a focused video bar to, or undefined for any other key. */
export function seekKey(event: KeyboardEvent, now: number, duration: number) {
  const times: Record<string, number> = {
    ArrowRight: now + SKIP_SECONDS,
    ArrowUp: now + SKIP_SECONDS,
    ArrowLeft: now - SKIP_SECONDS,
    ArrowDown: now - SKIP_SECONDS,
    Home: 0,
    End: duration,
  };
  const time = times[event.key];
  if (time === undefined) return;
  // The page must not scroll, and the lesson page's own arrow keys must not move the video a second time.
  event.preventDefault();
  event.stopPropagation();
  return Math.min(duration, Math.max(0, time));
}
