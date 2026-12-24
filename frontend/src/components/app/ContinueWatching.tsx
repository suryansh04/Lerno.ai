import { useEffect, useState } from "react";
import { Link } from "react-router";

import Placeholder from "@/components/app/Placeholder";
import Thumbnail from "@/components/app/Thumbnail";
import PlayIcon from "@/components/ui/play-icon";
import { lessonName, LEVELS, type Lesson, type Scene } from "@/lib/api";
import { fetchLesson, storedLesson } from "@/lib/lessonStore";
import { type LessonCounts, savedProgress } from "@/lib/saved";
import { SETTLE_MS } from "@/lib/styles";
import { cn, formatTime } from "@/lib/utils";

const CARDS = 3;
const ROW = "grid gap-2.5 [grid-area:1/1] lg:grid-cols-3 lg:gap-4";
const FRAME =
  "grid grid-cols-[112px_1fr] items-center gap-x-3 rounded-surface bg-white/2 p-2 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.06)] lg:block lg:pb-3.5";

export default function ContinueWatching({
  lessons,
  failed,
  lastCounts,
}: {
  lessons: Lesson[] | null;
  failed: boolean;
  lastCounts: LessonCounts | null;
}) {
  // Placeholders only on a cold load, for as many cards as the last visit showed. None on a first visit: cards that
  // vanish for a person with no lessons would move the page.
  const [expected] = useState(() => (lessons ? 0 : Math.min(lastCounts?.ready ?? 0, CARDS)));
  const recent = lessons?.filter((lesson) => lesson.status === "ready").slice(0, CARDS) ?? [];
  if (lessons ? !recent.length : failed || !expected) return null;

  return (
    <section className="relative z-[1] mt-12 w-full max-w-[880px] lg:mt-[72px]">
      <h2 className="text-secondary-foreground text-sm font-medium">Continue watching</h2>
      {/* The cards and their placeholders share one cell, so they cross-fade in place. */}
      <div className="mt-3.5 grid">
        <div className={ROW}>
          {recent.map((lesson, index) => (
            <LessonCard key={lesson.id} lesson={lesson} enter={expected > 0} index={index} />
          ))}
        </div>
        {expected > 0 && (
          <Placeholder loading={!lessons} className={ROW}>
            {Array.from({ length: expected }, (_, index) => (
              <div key={index} className={FRAME}>
                <div className="rounded-tile row-span-2 aspect-video bg-white/4 motion-safe:animate-pulse" />
                <div className="flex h-5 items-center self-end lg:mx-1.5 lg:mt-3">
                  <i className="h-2.5 w-3/5 rounded-full bg-white/6 motion-safe:animate-pulse" />
                </div>
                <div className="flex h-4 items-center self-start lg:mx-1.5 lg:mt-0.5">
                  <i className="h-2 w-2/5 rounded-full bg-white/4 motion-safe:animate-pulse" />
                </div>
              </div>
            ))}
          </Placeholder>
        )}
      </div>
    </section>
  );
}

function LessonCard({ lesson, enter, index }: { lesson: Lesson; enter: boolean; index: number }) {
  // The full lesson is kept, so a click opens the player with no wait.
  const [scenes, setScenes] = useState<Scene[]>(() => storedLesson(lesson.id)?.scenes ?? []);

  useEffect(() => {
    if (storedLesson(lesson.id)) return;
    fetchLesson(lesson.id)
      .then((full) => setScenes(full.scenes))
      .catch(() => setScenes([]));
  }, [lesson.id]);

  const progress = savedProgress(lesson.id);
  const current = progress?.scene ?? 1;
  const scene = scenes.find(({ position }) => position === current);
  // A scene that couldn't animate has no picture, so another scene stands in.
  const picture = scene?.thumbnail_url ?? scenes.find(({ thumbnail_url }) => thumbnail_url)?.thumbnail_url;
  const duration = scene?.duration_seconds ?? 0;
  const watched =
    progress && scenes.length ? (current - 1 + (duration && Math.min(progress.time / duration, 1))) / scenes.length : 0;

  return (
    <Link
      to={`/lesson/${lesson.id}`}
      className={cn(
        FRAME,
        // The card stays still on hover; only its light and its picture respond.
        "group transition-[background-color,box-shadow] duration-300",
        "hover:bg-white/[0.035] hover:shadow-[inset_0_0_0_1px_rgba(255,255,255,0.12)]",
        enter && "motion-safe:animate-enter",
      )}
      style={{ animationDelay: `${SETTLE_MS + index * 70}ms` }}
    >
      <div className="rounded-tile relative row-span-2 aspect-video overflow-hidden bg-[#0a0b10]">
        {picture && (
          <Thumbnail
            src={picture}
            className="opacity-85 transition-[opacity,scale] duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.03] group-hover:opacity-100"
          />
        )}
        <span className="text-foreground rounded-tight absolute bottom-2.5 left-2 flex items-center gap-1.5 bg-black/80 px-2 py-1 text-[11px] font-medium tabular-nums opacity-0 transition-opacity duration-200 group-hover:opacity-100 group-focus-visible:opacity-100">
          <PlayIcon size={10} />
          {progress ? `Resume · ${formatTime(progress.time)}` : "Play"}
        </span>
        {progress && (
          <span className="absolute inset-x-0 bottom-0 h-[3px] bg-white/15">
            <i className="bg-accent-soft block h-full" style={{ width: `${watched * 100}%` }} />
          </span>
        )}
      </div>
      <b className="self-end truncate text-sm font-medium lg:mx-1.5 lg:mt-3 lg:block">{lessonName(lesson)}</b>
      <small className="text-muted-foreground self-start text-xs lg:mx-1.5 lg:mt-0.5 lg:block">
        {LEVELS[lesson.audience]}
        {scenes.length > 0 && ` · Scene ${current} of ${scenes.length}`}
      </small>
    </Link>
  );
}
