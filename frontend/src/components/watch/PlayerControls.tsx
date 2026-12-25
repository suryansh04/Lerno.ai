import { Maximize, Minimize, SquarePen, Volume, VolumeOff } from "@keyline-icons/react";
import { Pause } from "@keyline-icons/react/fill";

import { ICON_BUTTON } from "@/components/app/Sidebar";
import PlayIcon from "@/components/ui/play-icon";
import Scrub from "@/components/watch/Scrub";
import { HINT, NOTES_FULL } from "@/components/watch/shared";
import { TimeLabel } from "@/components/watch/VideoTime";
import type { Note } from "@/hooks/useNotes";
import { cn } from "@/lib/utils";

const CONTROL = cn(ICON_BUTTON, "text-foreground size-[30px] rounded-tile hover:bg-white/10 sm:size-[34px]");

interface PlayerControlsProps {
  video: HTMLVideoElement | null;
  playing: boolean;
  muted: boolean;
  duration: number;
  notes: Note[];
  notesFull: boolean;
  full: boolean;
  // The controls fade out while the video plays and the pointer rests, so they never cover the bottom of the picture.
  hidden: boolean;
  // A quiz or the notepad is over the film, so the big Play button steps aside.
  covered: boolean;
  onToggle: () => void;
  onToggleMute: () => void;
  onToggleFull: () => void;
  onSeek: (fraction: number) => void;
  onOpenNotes: (ids: string[]) => void;
  onAddNote: () => void;
}

export default function PlayerControls({
  video,
  playing,
  muted,
  duration,
  notes,
  notesFull,
  full,
  hidden,
  covered,
  onToggle,
  onToggleMute,
  onToggleFull,
  onSeek,
  onOpenNotes,
  onAddNote,
}: PlayerControlsProps) {
  return (
    <>
      <div
        className={cn(
          "pointer-events-none absolute inset-x-0 bottom-0 h-[30%] bg-linear-to-b from-transparent to-black/75 transition-opacity duration-300",
          hidden && "opacity-0",
        )}
      />
      <button
        type="button"
        onClick={onToggle}
        aria-label="Play"
        className={cn(
          "ease-snappy bg-foreground/94 shadow-glow-lg absolute inset-0 m-auto grid size-[72px] place-items-center rounded-full transition-[opacity,scale] duration-[400ms] hover:scale-105",
          (playing || covered) && "pointer-events-none scale-90 opacity-0",
        )}
      >
        <PlayIcon size={28} className="text-background" />
      </button>
      <div
        className={cn(
          "text-secondary-foreground absolute inset-x-2 bottom-1.5 flex items-center gap-1.5 text-xs tabular-nums transition-opacity duration-300 select-none sm:inset-x-4 sm:bottom-3.5 sm:gap-3.5",
          hidden && "pointer-events-none opacity-0",
        )}
      >
        <button type="button" onClick={onToggle} aria-label={playing ? "Pause" : "Play"} className={CONTROL}>
          {playing ? <Pause size={18} /> : <PlayIcon size={16} />}
        </button>
        <button
          type="button"
          onClick={onToggleMute}
          aria-label={muted ? "Unmute" : "Mute"}
          aria-pressed={muted}
          className={cn(CONTROL, muted && "text-accent-soft")}
        >
          {muted ? <VolumeOff size={18} /> : <Volume size={18} />}
        </button>
        <TimeLabel video={video} duration={duration} />
        <Scrub
          video={video}
          playing={playing}
          duration={duration}
          notes={notes}
          onSeek={onSeek}
          onOpenNotes={onOpenNotes}
        />
        <button
          type="button"
          onClick={onAddNote}
          disabled={notesFull}
          aria-label="Add a note"
          title={notesFull ? NOTES_FULL : undefined}
          className={cn(CONTROL, "group relative disabled:cursor-default disabled:opacity-40")}
        >
          <SquarePen size={18} />
          {!notesFull && <span className={HINT}>Add a note</span>}
        </button>
        <button
          type="button"
          onClick={onToggleFull}
          aria-label={full ? "Exit full screen" : "Full screen"}
          className={CONTROL}
        >
          {full ? <Minimize size={18} /> : <Maximize size={18} />}
        </button>
      </div>
    </>
  );
}
