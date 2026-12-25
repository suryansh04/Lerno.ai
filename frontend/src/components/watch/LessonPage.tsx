import { useCallback, useEffect, useRef, useState } from "react";

import Dock, { type CardName } from "@/components/watch/Dock";
import FilmMessage from "@/components/watch/FilmMessage";
import Narration from "@/components/watch/Narration";
import Notepad from "@/components/watch/Notepad";
import NotesCard from "@/components/watch/NotesCard";
import { CompleteOverlay, QuizOverlay } from "@/components/watch/Overlays";
import PlayerControls from "@/components/watch/PlayerControls";
import QuizCard from "@/components/watch/QuizCard";
import ScenesPanel from "@/components/watch/ScenesPanel";
import { scoreOf, stampOf } from "@/components/watch/shared";
import TutorCard from "@/components/watch/TutorCard";
import { Clock, Moment } from "@/components/watch/VideoTime";
import VoicePicker from "@/components/watch/VoicePicker";
import useFullscreen from "@/hooks/useFullscreen";
import useIdle from "@/hooks/useIdle";
import useLessonKeys from "@/hooks/useLessonKeys";
import useLessonPlayer from "@/hooks/useLessonPlayer";
import useNotes, { type Note } from "@/hooks/useNotes";
import useOnline from "@/hooks/useOnline";
import useTutor from "@/hooks/useTutor";
import { LANGUAGE_NAMES, LEVEL_CLASSES, LEVELS, type Language, type LessonWithScenes } from "@/lib/api";
import { saveScenesRail, savedScenesRail } from "@/lib/saved";
import { cn } from "@/lib/utils";

const NOTES_LIMIT = 100;

interface LessonPageProps {
  lesson: LessonWithScenes;
  name: string;
  refresh: () => Promise<void>;
  className?: string;
}

export default function LessonPage({ lesson, name, refresh, className }: LessonPageProps) {
  const scenes = lesson.scenes;
  const [card, setCard] = useState<CardName | null>(null);
  const [notesFocus, setNotesFocus] = useState<{ ids: string[]; at: number } | null>(null);
  const [notepadAt, setNotepadAt] = useState<number | null>(null);
  const [railRight, setRailRight] = useState(savedScenesRail);
  const online = useOnline();
  const notes = useNotes(lesson.id);
  const tutor = useTutor(lesson.id);
  const {
    scene,
    current,
    dubbed,
    voice,
    answers,
    answer,
    playing,
    overlay,
    setOverlay,
    videoFailed,
    video,
    attachVideo,
    videoEvents,
    pause,
    toggle,
    toggleMute,
    ...player
  } = useLessonPlayer(lesson, refresh, () => {
    // An open card would cover the quiz. A student typing in one keeps it, or the next letters would act as shortcuts.
    if (!document.activeElement?.matches("[data-card] :is(input, textarea)")) setCard(null);
  });
  const film = useRef<HTMLDivElement>(null);
  const { idle, wake } = useIdle(playing, film);
  const fullscreen = useFullscreen(film);

  const go = (position: number, at?: number) => {
    setNotepadAt(null);
    player.go(position, at);
  };

  const openCard = useCallback(
    (name: CardName) => {
      pause();
      setNotepadAt(null);
      setCard(name);
    },
    [pause],
  );
  // A tool's button opens its card, or closes it when it is the open one.
  const pickCard = useCallback((name: CardName) => (card === name ? setCard(null) : openCard(name)), [card, openCard]);
  const closeCard = () => setCard(null);
  const closeNotepad = useCallback(() => setNotepadAt(null), []);
  const closeAll = useCallback(() => {
    setCard(null);
    setNotepadAt(null);
  }, []);
  const openNotes = (ids: string[]) => {
    setNotesFocus({ ids, at: Date.now() });
    openCard("notes");
  };

  const openNotepad = () => {
    pause();
    setCard(null);
    setNotepadAt(stampOf(video));
  };

  useLessonKeys({ skip: player.skip, toggle, toggleMute, pickCard, closeNotepad, closeAll });

  // A click outside the open card closes it.
  useEffect(() => {
    if (!card) return;
    const outside = (event: PointerEvent) => {
      if (!(event.target as Element).closest("[data-card], [data-dock]")) setCard(null);
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [card]);

  const toggleRail = () => {
    saveScenesRail(!railRight);
    setRailRight(!railRight);
  };
  const hasVideo = !!current.video_url && !videoFailed;
  const hideControls = idle && playing && !overlay && notepadAt === null;
  // A voice still being made for this scene: its narration waits for it. A silent scene has none to wait for.
  const waiting =
    voice.language !== "en" && !dubbed && !!current.word_starts_ms && voice.statusOf(current) !== "failed";
  const notesFull = notes.notes.length >= NOTES_LIMIT;

  return (
    // The page fills the shell's main area edge to edge on desktop, with its own scroll and the scenes on the right.
    <div
      className={cn(
        // On phones the bottom padding keeps the last scene clear of the floating dock.
        "w-full pb-8 lg:-mx-6 lg:-mb-12 lg:grid lg:h-svh lg:w-[calc(100%+3rem)] lg:grid-cols-[minmax(0,1fr)_auto] lg:pb-0",
        // Where the scenes panel ends on desktop; the dock and the cards sit beside it.
        railRight ? "[--rail-edge:94px]" : "[--rail-edge:334px]",
        className,
      )}
    >
      <div
        data-lenis-prevent
        className="relative min-w-0 pb-2 lg:[scrollbar-width:thin] lg:overflow-y-auto lg:px-8 lg:pt-[22px] lg:pb-10"
      >
        <div className="pointer-events-none absolute -inset-x-4 inset-y-0 bg-[radial-gradient(550px_350px_at_50%_40%,var(--color-haze),transparent)] lg:inset-x-0" />
        {!online && <p className="text-muted-foreground relative mb-2 text-center text-xs">You're offline.</p>}
        <div className="relative mx-auto max-w-[min(1040px,max(440px,calc((100vh-330px)*16/9)))]">
          <small className="text-muted-foreground text-2sm">
            Explained for {LEVELS[lesson.audience]} ({LEVEL_CLASSES[lesson.audience]})
          </small>
          <h1 className="mt-0.5 text-xl font-semibold tracking-[-0.02em] lg:text-2xl">{name}</h1>

          {/* On phones the film runs edge to edge, like a video app; the main area's 16px gutter is undone here. A quiz
              is too tall for a 16:9 phone film, so there the film grows to hold it. */}
          <div
            ref={film}
            data-overlay={overlay ? "" : undefined}
            onPointerMove={wake}
            onPointerDown={wake}
            onFocus={wake}
            className={cn(
              "shadow-film relative -mx-4 mt-2.5 aspect-video overflow-hidden bg-black ring-1 ring-white/7 max-sm:data-overlay:aspect-auto sm:mx-0 sm:rounded-xl lg:mt-4 lg:rounded-2xl",
              hideControls && "cursor-none",
            )}
          >
            {hasVideo && (
              <video
                key={scene}
                ref={attachVideo}
                src={player.videoUrl ?? undefined}
                // A scene's first frame is dark while its title fades in, so its thumbnail stands in until it plays.
                poster={current.thumbnail_url ?? undefined}
                playsInline
                preload="metadata"
                onClick={toggle}
                {...videoEvents}
                className="absolute inset-0 block size-full object-cover"
              />
            )}

            {!current.video_url && (
              // A scene that could not be animated: its narration stands in for the video, and the quiz still works.
              <FilmMessage action="Continue" onAction={() => setOverlay("quiz")} className="sm:p-10">
                <small className="text-danger text-2sm">Couldn't animate this scene</small>
                <p className="text-secondary-foreground mt-2.5 max-w-[560px] text-sm leading-relaxed sm:text-lg">
                  {current.narration}
                </p>
              </FilmMessage>
            )}

            {videoFailed && (
              <FilmMessage action="Try again" onAction={player.retry}>
                <p className="text-secondary-foreground text-sm">This video didn't load.</p>
              </FilmMessage>
            )}

            {hasVideo && (
              <PlayerControls
                video={video}
                playing={playing}
                muted={player.muted}
                duration={player.duration}
                notes={notes.notes.filter((note) => note.scene_position === scene)}
                notesFull={notesFull}
                full={fullscreen.full}
                hidden={hideControls}
                covered={!!overlay || notepadAt !== null}
                onToggle={toggle}
                onToggleMute={toggleMute}
                onToggleFull={fullscreen.toggle}
                onSeek={player.seek}
                onOpenNotes={openNotes}
                onAddNote={openNotepad}
              />
            )}

            {notepadAt !== null && (
              <Notepad
                time={notepadAt}
                onCancel={() => setNotepadAt(null)}
                onSave={async (content) => {
                  await notes.add(scene, notepadAt, content);
                  setNotepadAt(stampOf(video));
                }}
              />
            )}

            {overlay === "quiz" && (
              <QuizOverlay
                scene={current}
                total={scenes.length}
                picked={answers[scene]}
                onPick={(choice) => answer(scene, choice)}
                onNext={player.next}
              />
            )}
            {overlay === "complete" && (
              <CompleteOverlay
                score={scoreOf(scenes, answers)}
                // Skipped checks are left out, so skipping is not counted as a wrong answer.
                total={scenes.filter((s) => answers[s.position] !== undefined).length}
                onAgain={() => go(scenes[0].position)}
                onAskTutor={() => {
                  setOverlay(null);
                  openCard("tutor");
                }}
              />
            )}
          </div>

          {/* On phones the quiz fills the film, so the finished scene's narration steps aside for it. */}
          {voice.voiced && (
            <VoicePicker voice={voice} onPick={player.pickVoice} className={cn(overlay && "max-sm:hidden")} />
          )}
          {waiting ? (
            <p
              role="status"
              className={cn(
                "text-muted-foreground mt-4 flex items-center justify-center gap-2.5 text-sm sm:mt-5",
                overlay && "max-sm:hidden",
              )}
            >
              <span
                aria-hidden
                className="border-accent-soft/25 border-t-accent-soft size-4 flex-none rounded-full border-[1.5px] motion-safe:animate-spin"
              />
              Making the {LANGUAGE_NAMES[voice.language as Language]} voice. This takes about 30 seconds.
            </p>
          ) : (
            <Narration
              video={video}
              text={dubbed?.narration ?? current.narration}
              wordStarts={dubbed ? dubbed.word_starts_ms : current.word_starts_ms}
              className={cn(overlay && "max-sm:hidden")}
            />
          )}
        </div>
      </div>

      <ScenesPanel
        scenes={scenes}
        current={scene}
        watched={player.watched}
        progress={player.progress}
        video={video}
        onSelect={go}
        rail={railRight}
        onToggleRail={toggleRail}
      />

      <Dock card={card} onPick={pickCard} />
      <TutorCard
        open={card === "tutor"}
        onClose={closeCard}
        tutor={tutor}
        moment={<Moment video={video} scene={scene} />}
        onAsk={() => tutor.ask(scene, stampOf(video))}
      />
      <NotesCard
        open={card === "notes"}
        onClose={closeCard}
        notes={notes.notes}
        scenes={scenes}
        onOpenNote={(note: Note) => {
          setCard(null);
          go(note.scene_position, note.time_seconds);
        }}
        onEdit={notes.edit}
        onDelete={notes.remove}
        onDropped={notes.drop}
        focus={notesFocus}
        onAdd={openNotepad}
        canAdd={hasVideo && !overlay}
        full={notesFull}
        moment={<Clock video={video} />}
      />
      <QuizCard open={card === "quiz"} onClose={closeCard} scenes={scenes} answers={answers} onPick={answer} />
    </div>
  );
}
