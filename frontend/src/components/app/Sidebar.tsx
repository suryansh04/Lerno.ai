import { Plus, SidebarSimple } from "@phosphor-icons/react";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router";

import AccountMenu from "@/components/app/AccountMenu";
import Placeholder from "@/components/app/Placeholder";
import { LogoIcon } from "@/components/brand/Logo";
import type { AppData } from "@/hooks/useAppData";
import { isMaking, type Lesson } from "@/lib/api";
import { prefetchLesson } from "@/lib/lessonStore";
import { PRESS, RAISED_KEY, SETTLE_MS } from "@/lib/styles";
import { cn } from "@/lib/utils";

const EmptyLessons = lazy(() => import("@/components/app/EmptyLessons"));

const SKELETON_ROWS = 8;
// A first visit on this browser has no count, so a few rows show it is loading.
const UNKNOWN_ROWS = 3;
// Uneven bars read as titles; equal ones read as a loading bar.
const ROW_WIDTHS = [72, 54, 64, 46, 68, 58, 50, 62];
// The next page starts loading about 10 rows before the end, so a normal scroll never reaches the loading rows.
const LOAD_AHEAD = "0px 0px 320px 0px";
const MORE_ROWS = 3;

export const ICON_BUTTON =
  "grid size-8 flex-none place-items-center rounded-tile text-muted-foreground transition-colors duration-300 hover:bg-white/5 hover:text-foreground";

// In the rail, words fade out while the sidebar narrows, so nothing wraps mid-animation. The sidebar's `data-rail`
// drives it, so no part needs to be told.
export const FADE =
  "transition-opacity duration-200 lg:group-data-rail/sidebar:pointer-events-none lg:group-data-rail/sidebar:opacity-0";

interface SidebarProps {
  data: AppData;
  rail: boolean;
  onToggleRail: () => void;
  open: boolean;
  onClose: () => void;
}

export default function Sidebar({ data, rail, onToggleRail, open, onClose }: SidebarProps) {
  return (
    <aside
      aria-label="Lessons"
      data-rail={rail || undefined}
      className={cn(
        "group/sidebar bg-surface rounded-panel fixed inset-y-2 left-2 z-20 flex w-[min(300px,calc(100vw-48px))] flex-col overflow-hidden shadow-[inset_0_0_0_1px_rgba(255,255,255,0.08),0_30px_80px_rgba(0,0,0,0.7)]",
        "ease-snappy transition-[translate,width] duration-[450ms]",
        open ? "translate-x-0" : "-translate-x-[calc(100%+16px)]",
        "lg:relative lg:inset-auto lg:my-2.5 lg:ml-2.5 lg:translate-x-0 lg:shadow-[inset_0_0_0_1px_rgba(255,255,255,0.06)]",
        rail ? "lg:w-[60px]" : "lg:w-[272px]",
      )}
    >
      <div
        className={cn(
          "group/head relative flex h-[60px] flex-none items-center gap-2.5 pr-3 pl-4",
          rail && "lg:pl-[17px]",
        )}
      >
        <button
          type="button"
          onClick={rail ? onToggleRail : undefined}
          tabIndex={rail ? 0 : -1}
          className={cn(
            "flex items-center gap-[9px] text-base font-semibold tracking-tight whitespace-nowrap",
            !rail && "cursor-default",
          )}
        >
          {/* In the rail the toggle takes the logo's place on hover: they swap, they never stack. */}
          <LogoIcon
            className={cn(
              "size-[26px] flex-none transition-opacity duration-150",
              rail && "lg:group-hover/head:opacity-0 lg:group-has-[[data-rail-toggle]:focus-visible]/head:opacity-0",
            )}
          />
          <span className={FADE}>Lerno</span>
        </button>
        <button
          type="button"
          onClick={onToggleRail}
          data-rail-toggle
          aria-label={rail ? "Expand sidebar" : "Collapse sidebar"}
          className={cn(
            ICON_BUTTON,
            "ml-auto hidden lg:grid",
            rail &&
              "absolute top-[14px] left-[14px] m-0 opacity-0 transition-[opacity,color,background-color] duration-150 group-hover/head:opacity-100 focus-visible:opacity-100",
          )}
        >
          <SidebarSimple size={18} />
        </button>
      </div>

      <Link
        to="/new"
        onClick={onClose}
        className={cn(
          "rounded-tile mx-3 mt-1 flex h-10 flex-none items-center gap-2.5 px-3 text-sm font-medium whitespace-nowrap",
          RAISED_KEY,
          PRESS,
          rail && "lg:mx-2.5 lg:w-10",
        )}
      >
        <Plus size={16} weight="bold" className="text-accent-soft flex-none" />
        <span className={FADE}>New lesson</span>
      </Link>

      <p className={cn("text-muted-foreground mx-4 mt-[22px] mb-1.5 text-xs whitespace-nowrap", FADE)}>Your lessons</p>
      <LessonList data={data} onClose={onClose} />

      <div className="grid flex-none gap-2.5 border-t border-white/5 p-3">
        {data.usage && <UsageMeter {...data.usage} />}
        <AccountMenu />
      </div>
    </aside>
  );
}

function LessonList({ data, onClose }: { data: AppData; onClose: () => void }) {
  const { pathname } = useLocation();
  // Placeholders only on a cold load, for as many rows as the last visit had.
  const [expected] = useState(() =>
    data.lessons ? 0 : Math.min(data.lastCounts?.lessons ?? UNKNOWN_ROWS, SKELETON_ROWS),
  );
  const failed = data.failed && !data.lessons;
  const names = data.lessons?.map(nameOf) ?? [];
  const repeated = new Set(names.filter((name, index) => names.indexOf(name) !== index));

  return (
    <div className={cn("relative min-h-0 flex-1", FADE)}>
      <ul data-lenis-prevent className="h-full [scrollbar-width:none] overflow-y-auto px-2">
        {failed && (
          <li className="text-muted-foreground px-2 py-1 text-xs whitespace-nowrap">Couldn't load your lessons.</li>
        )}
        {data.lessons?.length === 0 && (
          <li>
            <Suspense>
              <EmptyLessons />
            </Suspense>
          </li>
        )}
        {data.lessons?.map((lesson, index) => {
          const prefetch = lesson.status === "ready" ? () => prefetchLesson(lesson.id) : undefined;
          return (
            <li
              key={lesson.id}
              className={cn(expected > 0 && "motion-safe:animate-enter")}
              style={{ animationDelay: `${SETTLE_MS + Math.min(index, SKELETON_ROWS) * 35}ms` }}
            >
              <Link
                to={`/lesson/${lesson.id}`}
                onClick={onClose}
                onPointerEnter={prefetch}
                onFocus={prefetch}
                title={lesson.status === "failed" ? "Couldn't make this lesson" : lesson.topic}
                className={cn(
                  "rounded-row flex h-8 items-center gap-2.5 px-2 text-sm whitespace-nowrap transition-colors duration-200",
                  pathname === `/lesson/${lesson.id}`
                    ? "text-foreground bg-accent/8 shadow-[inset_0_0_0_1px_rgba(155,124,255,0.18)]"
                    : "text-secondary-foreground hover:text-foreground hover:bg-white/4",
                )}
              >
                <span className="flex-1 truncate">{nameOf(lesson)}</span>
                <RowNote lesson={lesson} repeated={repeated.has(nameOf(lesson))} />
              </Link>
            </li>
          );
        })}
        {data.lessons && data.hasMore && data.more !== "failed" && <MoreRows onNear={data.loadMore} />}
        {data.more === "failed" && (
          <li>
            <button
              type="button"
              onClick={data.loadMore}
              className="text-muted-foreground hover:text-foreground px-2 py-1.5 text-xs whitespace-nowrap transition-colors"
            >
              Couldn't load more. Try again
            </button>
          </li>
        )}
      </ul>
      {expected > 0 && (
        <Placeholder loading={!data.lessons && !data.failed} className="absolute inset-x-2 top-0">
          {Array.from({ length: expected }, (_, index) => (
            <SkeletonRow key={index} index={index} />
          ))}
        </Placeholder>
      )}
    </div>
  );
}

function SkeletonRow({ index }: { index: number }) {
  return (
    <span className="flex h-8 items-center gap-2.5 px-2">
      <i
        className="h-2.5 rounded-full bg-white/6 motion-safe:animate-pulse"
        style={{ width: `${ROW_WIDTHS[index % ROW_WIDTHS.length]}%`, animationDelay: `${index * 120}ms` }}
      />
    </span>
  );
}

// Loading rows at the end of the list; coming near them asks for the next page.
function MoreRows({ onNear }: { onNear: () => void }) {
  const ref = useRef<HTMLLIElement>(null);
  // A new observer after each page reports at once, so a list still too short to scroll keeps loading.
  useEffect(() => {
    const row = ref.current!;
    const observer = new IntersectionObserver((entries) => entries[0].isIntersecting && onNear(), {
      root: row.closest("ul"),
      rootMargin: LOAD_AHEAD,
    });
    observer.observe(row);
    return () => observer.disconnect();
  }, [onNear]);

  return (
    <li ref={ref} aria-hidden>
      {Array.from({ length: MORE_ROWS }, (_, index) => (
        <SkeletonRow key={index} index={index} />
      ))}
    </li>
  );
}

const nameOf = (lesson: Lesson) => lesson.title ?? lesson.topic;

// The time for a lesson made today, the date for an older one.
function madeAt(lesson: Lesson) {
  const made = new Date(lesson.created_at);
  return made.toDateString() === new Date().toDateString()
    ? made.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })
    : made.toLocaleDateString([], { day: "numeric", month: "short" });
}

// A lesson that isn't ready says so; lessons with the same name show when each was made, to tell them apart.
function RowNote({ lesson, repeated }: { lesson: Lesson; repeated: boolean }) {
  const failed = lesson.status === "failed";
  const note = isMaking(lesson) ? "Making" : failed ? "Failed" : repeated && madeAt(lesson);
  return note && <span className={cn("text-[11px]", failed ? "text-danger" : "text-muted-foreground")}>{note}</span>;
}

function UsageMeter({ used, limit }: { used: number; limit: number }) {
  const left = Math.max(limit - used, 0);
  return (
    <div className={cn("motion-safe:animate-enter grid gap-[7px] px-1 pt-1 pb-0.5 whitespace-nowrap", FADE)}>
      <p className="text-secondary-foreground text-xs">
        {left} of {limit} lessons left today
      </p>
      <div className="grid grid-flow-col gap-1">
        {Array.from({ length: limit }, (_, index) => (
          <span
            key={index}
            className={cn(
              "h-1 rounded-[2px]",
              index < left ? "bg-linear-to-r from-[#a996ff] to-[#e2b6ff]" : "bg-white/10",
            )}
          />
        ))}
      </div>
    </div>
  );
}
