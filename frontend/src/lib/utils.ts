export { cn } from "cn";

export const prefersReducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export const formatTime = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;

// "tomorrow at 2:00 PM", for a time in the next 24 hours. Rounded up to the minute, so it is never too early.
export function formatNext(iso: string) {
  const next = new Date(Math.ceil(Date.parse(iso) / 60000) * 60000);
  const day = next.toDateString() === new Date().toDateString() ? "today" : "tomorrow";
  return `${day} at ${next.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}`;
}

export function afterPageLoad(callback: () => void) {
  if (document.readyState === "complete") {
    callback();
    return () => {};
  }
  window.addEventListener("load", callback, { once: true });
  return () => window.removeEventListener("load", callback);
}
