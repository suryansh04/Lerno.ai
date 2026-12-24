import { useEffect, useLayoutEffect, useRef } from "react";
import { useLocation } from "react-router";

import { cn } from "@/lib/utils";

// The edge in front arrives first and the one behind catches up, so the mark stretches between two rows.
const LEAD_MS = 160;
const LAG_MS = 300;
const EASE = "cubic-bezier(0.22, 1, 0.36, 1)";
const MARK =
  "pointer-events-none absolute inset-0 -z-10 opacity-0 data-on:opacity-100 pointer-coarse:hidden motion-reduce:transition-none! [clip-path:inset(var(--mark-top)_0_calc(100%-var(--mark-bottom))_round_var(--radius-tile))]";

// Moves a mark to a row, or fades it out without one. A hidden mark appears in place instead of sliding in.
function moveMark(mark: HTMLElement, row: HTMLElement | null, jump = false) {
  if (!row) {
    delete mark.dataset.on;
    return;
  }
  const top = `${row.offsetTop}px`;
  const bottom = `${row.offsetTop + row.offsetHeight}px`;
  const { style, dataset } = mark;
  const shown = dataset.on !== undefined;
  const last = style.getPropertyValue("--mark-top");
  if (shown && last === top && style.getPropertyValue("--mark-bottom") === bottom) return;
  const down = row.offsetTop > parseFloat(last);
  const slides = `, --mark-top ${down ? LAG_MS : LEAD_MS}ms ${EASE}, --mark-bottom ${down ? LEAD_MS : LAG_MS}ms ${EASE}`;
  style.transition = `opacity 150ms${shown && !jump ? slides : ""}`;
  style.setProperty("--mark-top", top);
  style.setProperty("--mark-bottom", bottom);
  dataset.on = "";
}

// The two marks behind the lesson rows: the open lesson's, and one that follows the mouse. They are moved without a
// render, as the mouse crosses rows far more often than the list changes. On touch screens the open row colours itself,
// so its background follows a swipe.
export default function RowMarks() {
  const { pathname } = useLocation();
  const open = useRef<HTMLLIElement>(null);
  const hover = useRef<HTMLLIElement>(null);

  useLayoutEffect(() => {
    const list = open.current!.parentElement!;
    const openRow = () => list.querySelector<HTMLElement>(`[data-path="${CSS.escape(pathname)}"]`);
    moveMark(open.current!, openRow());
    // Rows that load, leave or grow move the others at once, so the marks jump with them.
    const observer = new ResizeObserver(() => {
      moveMark(open.current!, openRow(), true);
      if (hover.current!.dataset.on !== undefined)
        moveMark(hover.current!, list.querySelector<HTMLElement>("[data-path]:hover"), true);
    });
    observer.observe(list);
    return () => observer.disconnect();
  }, [pathname]);

  useEffect(() => {
    const mark = hover.current!;
    const list = mark.parentElement!;
    const follow = (event: PointerEvent) =>
      event.pointerType === "mouse" && moveMark(mark, (event.target as Element).closest<HTMLElement>("[data-path]"));
    const leave = () => moveMark(mark, null);
    list.addEventListener("pointerover", follow);
    list.addEventListener("pointerleave", leave);
    return () => {
      list.removeEventListener("pointerover", follow);
      list.removeEventListener("pointerleave", leave);
    };
  }, []);

  return (
    <>
      <li ref={open} aria-hidden className={cn(MARK, "bg-accent/12")} />
      <li ref={hover} aria-hidden className={cn(MARK, "bg-white/6")} />
    </>
  );
}
