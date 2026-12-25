import { PanelLeft, Plus } from "@keyline-icons/react";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { Link } from "react-router";

import AccountMenu from "@/components/app/AccountMenu";
import LessonRow from "@/components/app/LessonRow";
import Placeholder from "@/components/app/Placeholder";
import RowMarks from "@/components/app/RowMarks";
import { LogoIcon } from "@/components/brand/Logo";
import type { AppData } from "@/hooks/useAppData";
import { lessonName, type Usage } from "@/lib/api";
import { PRESS, RAISED_KEY, SETTLE_MS } from "@/lib/styles";
import { cn, formatNext } from "@/lib/utils";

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
  "tap relative grid size-8 flex-none place-items-center rounded-tile text-muted-foreground transition-colors duration-300 hover:bg-white/5 hover:text-foreground";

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
  const toggleLabel = rail ? "Show lessons" : "Hide lessons";

  return (
    <div data-rail={rail || undefined} className="group/sidebar lg:flex lg:h-svh lg:flex-col">
      {/* `w-0 min-w-full` keeps the faded name from holding the narrow column open. */}
      <header className="hidden h-[58px] w-0 min-w-full flex-none items-center overflow-hidden pl-[27px] lg:flex">
        <Link to="/new" className="flex items-center gap-[9px] font-semibold tracking-tight whitespace-nowrap">
          <LogoIcon className="size-[26px] flex-none" />
          <span className={FADE}>Lerno</span>
        </Link>
      </header>

      <aside
        aria-label="Lessons"
        className={cn(
          "bg-surface rounded-panel fixed inset-y-2 left-2 z-20 flex w-[min(300px,calc(100vw-48px))] flex-col overflow-hidden shadow-[inset_0_0_0_1px_rgba(255,255,255,0.08),0_30px_80px_rgba(0,0,0,0.7)]",
          "ease-snappy transition-[translate,width] duration-[450ms]",
          open ? "translate-x-0" : "-translate-x-[calc(100%+16px)]",
          "lg:relative lg:inset-auto lg:mb-2.5 lg:ml-2.5 lg:min-h-0 lg:flex-1 lg:translate-x-0 lg:shadow-[inset_0_0_0_1px_rgba(255,255,255,0.06)]",
          rail ? "lg:w-[60px]" : "lg:w-[272px]",
        )}
      >
        <div className="relative flex h-[60px] flex-none items-center pl-4">
          <b className={cn("text-[15px] font-semibold whitespace-nowrap", FADE)}>Your lessons</b>
          <button
            type="button"
            onClick={onToggleRail}
            aria-label={toggleLabel}
            title={toggleLabel}
            className={cn(ICON_BUTTON, "absolute top-[14px] right-[14px] hidden lg:grid")}
          >
            <PanelLeft size={16} />
          </button>
        </div>

        <Link
          to="/new"
          onClick={onClose}
          className={cn(
            "rounded-tile mx-3 mt-1 flex h-10 flex-none items-center gap-2.5 px-3 text-sm font-medium whitespace-nowrap pointer-coarse:h-11",
            RAISED_KEY,
            PRESS,
            rail && "lg:mx-2.5 lg:w-10",
          )}
        >
          <Plus size={16} className="text-accent-soft flex-none" />
          <span className={FADE}>New lesson</span>
        </Link>

        <LessonList data={data} onClose={onClose} />

        <div className="grid flex-none gap-2.5 border-t border-white/5 p-3">
          {data.usage && <UsageMeter {...data.usage} />}
          <AccountMenu />
        </div>
      </aside>
    </div>
  );
}

function LessonList({ data, onClose }: { data: AppData; onClose: () => void }) {
  // Placeholders only on a cold load, for as many rows as the last visit had.
  const [expected] = useState(() =>
    data.lessons ? 0 : Math.min(data.lastCounts?.lessons ?? UNKNOWN_ROWS, SKELETON_ROWS),
  );
  const failed = data.failed && !data.lessons;
  const names = data.lessons?.map(lessonName) ?? [];
  const repeated = new Set(names.filter((name, index) => names.indexOf(name) !== index));

  return (
    // Hidden, not only faded, in the rail: the Tab key must not reach lessons nobody can see.
    <div
      className={cn(
        "relative mt-3 min-h-0 flex-1 transition-[opacity,visibility] duration-200",
        "lg:group-data-rail/sidebar:invisible lg:group-data-rail/sidebar:opacity-0",
      )}
    >
      <div data-lenis-prevent className="h-full [scrollbar-width:none] overflow-y-auto px-2">
        <ul className="relative isolate">
          <RowMarks />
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
          {data.lessons?.map((lesson, index) => (
            <li
              key={lesson.id}
              data-path={`/lesson/${lesson.id}`}
              className={cn(expected > 0 && "motion-safe:animate-enter")}
              style={{ animationDelay: `${SETTLE_MS + Math.min(index, SKELETON_ROWS) * 35}ms` }}
            >
              <LessonRow
                lesson={lesson}
                repeated={repeated.has(lessonName(lesson))}
                onOpen={onClose}
                onRename={(title) => data.rename(lesson.id, title)}
                onDelete={() => data.remove(lesson.id)}
              />
            </li>
          ))}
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
      </div>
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
    <span className="flex h-8 items-center gap-2.5 px-2 pointer-coarse:h-11">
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
      root: row.closest("[data-lenis-prevent]"),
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

function UsageMeter({ used, limit, next_at }: Usage) {
  const left = Math.max(limit - used, 0);
  return (
    <div className={cn("motion-safe:animate-enter grid gap-[7px] px-1 pt-1 pb-0.5 whitespace-nowrap", FADE)}>
      <p className="text-secondary-foreground text-xs">
        {left} of {limit} lessons left
        {left === 0 && next_at && (
          <span className="text-muted-foreground mt-0.5 block">Next one {formatNext(next_at)}</span>
        )}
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
