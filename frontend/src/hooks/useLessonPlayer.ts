import { useCallback, useEffect, useLayoutEffect, useRef, useState, type SyntheticEvent } from "react";

import useVoice from "@/hooks/useVoice";
import type { Language, LessonWithScenes } from "@/lib/api";
import { saveProgress, savedProgress } from "@/lib/saved";
import { sentenceStart } from "@/lib/sentences";

// Just short of the end, so a new voice for a finished scene shows its last frame without ending it again.
const END_GAP = 0.05;

type VideoEvent = SyntheticEvent<HTMLVideoElement>;

// The lesson's video: which scene and voice plays, how far the student is, and what covers the film.
export default function useLessonPlayer(
  lesson: LessonWithScenes,
  refresh: () => Promise<void>,
  onSceneEnd: () => void,
) {
  const scenes = lesson.scenes;
  const [start] = useState(() => savedProgress(lesson.id));
  const [scene, setScene] = useState(() =>
    start && scenes.some((s) => s.position === start.scene) ? start.scene : scenes[0].position,
  );
  const [watched, setWatched] = useState<number[]>(start?.watched ?? []);
  const [answers, setAnswers] = useState<Record<number, number>>(start?.answers ?? {});
  const [progress, setProgress] = useState<Record<number, number>>(() =>
    Object.fromEntries((start?.watched ?? []).map((position) => [position, 1])),
  );
  const [duration, setDuration] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [overlay, setOverlay] = useState<"quiz" | "complete" | null>(null);
  const [videoFailed, setVideoFailed] = useState(false);
  const [muted, setMuted] = useState(false);

  const video = useRef<HTMLVideoElement>(null);
  // The element itself, for the parts that follow its time; the ref is for the handlers here.
  const [videoEl, setVideoEl] = useState<HTMLVideoElement | null>(null);
  const attachVideo = useCallback((element: HTMLVideoElement | null) => {
    video.current = element;
    setVideoEl(element);
  }, []);
  // What to do once the next video's details load: where to start, and whether to play.
  const pending = useRef({ at: start?.time ?? 0, play: false });
  const retried = useRef(false);
  const timeNow = useRef(start?.time ?? 0);

  const current = scenes.find((s) => s.position === scene)!;
  const index = scenes.indexOf(current);

  const voice = useVoice(lesson);
  // The scene in the picked language when its voice is ready; otherwise the English one.
  const dubbed = voice.ready(current);
  const videoUrl = dubbed?.video_url ?? current.video_url;
  // A new voice for the same scene starts again from the start of the sentence, playing or paused as it was, so no
  // sentence is heard half. A scene that has ended stays at its end, under its quiz.
  const shown = useRef({ scene, url: videoUrl });
  useLayoutEffect(() => {
    const last = shown.current;
    shown.current = { scene, url: videoUrl };
    if (last.scene !== scene || last.url === videoUrl) return;
    const at = overlay ? Math.max(0, duration - END_GAP) : sentenceStart(current, timeNow.current);
    pending.current = { at, play: playing };
  }, [scene, videoUrl, playing, overlay, duration, current]);

  // Progress is saved whenever the scene, the ticks or the answers change, and on pause and on leaving.
  const save = useCallback(
    () => saveProgress(lesson.id, { scene, time: timeNow.current, watched, answers }),
    [lesson.id, scene, watched, answers],
  );
  useEffect(() => {
    save();
    return save;
  }, [save]);

  // The furthest point reached in this scene, for its bar in the scenes list. Kept on pause and when leaving.
  const keepProgress = useCallback(() => {
    const v = video.current;
    if (!v?.duration) return;
    const fraction = v.currentTime / v.duration;
    setProgress((p) => (fraction > (p[scene] ?? 0) ? { ...p, [scene]: fraction } : p));
  }, [scene]);

  // Browsers, iPhones most of all, can refuse sound when play does not start inside a tap. The scene then plays
  // muted, and the mute button shows it, instead of not starting at all.
  const playVideo = useCallback((v: HTMLVideoElement) => {
    v.play().catch((error: DOMException) => {
      if (error.name !== "NotAllowedError" || v.muted) return;
      v.muted = true;
      setMuted(true);
      v.play().catch(() => {});
    });
  }, []);

  const toggleMute = useCallback(() => {
    const v = video.current;
    if (!v) return;
    v.muted = !v.muted;
    setMuted(v.muted);
  }, []);

  const go = useCallback(
    (position: number, at = 0) => {
      keepProgress();
      pending.current = { at, play: true };
      retried.current = false;
      timeNow.current = at;
      setVideoFailed(false);
      setOverlay(null);
      const v = video.current;
      if (position === scene && v && v.readyState > 0) {
        v.currentTime = at;
        playVideo(v);
      } else {
        setScene(position);
      }
    },
    [scene, keepProgress, playVideo],
  );

  const toggle = useCallback(() => {
    const v = video.current;
    if (!v || overlay) return;
    if (v.paused) playVideo(v);
    else v.pause();
  }, [overlay, playVideo]);

  const pause = useCallback(() => video.current?.pause(), []);

  const skip = useCallback((seconds: number) => {
    const v = video.current;
    if (v?.duration) v.currentTime = Math.min(v.duration, Math.max(0, v.currentTime + seconds));
  }, []);

  const finishScene = () => {
    video.current?.pause();
    setWatched((list) => (list.includes(scene) ? list : [...list, scene]));
    setProgress((p) => ({ ...p, [scene]: 1 }));
    setOverlay("quiz");
    onSceneEnd();
  };

  const next = () => (scenes[index + 1] ? go(scenes[index + 1].position) : setOverlay("complete"));

  const fail = () => {
    setVideoFailed(true);
    setPlaying(false);
  };
  // A link that expired (they last an hour) is fetched once more, keeping the scene and the time.
  const reload = async () => {
    pending.current = { at: timeNow.current, play: !!video.current && !video.current.paused };
    try {
      await refresh();
    } catch {
      fail();
    }
  };
  const onVideoError = () => {
    if (retried.current) return fail();
    retried.current = true;
    void reload();
  };

  const retry = () => {
    retried.current = true;
    setVideoFailed(false);
    void reload();
  };

  const seek = (fraction: number) => {
    const v = video.current;
    if (!v || !v.duration) return;
    // Dragging the bar to the end counts as finishing the scene.
    if (fraction >= 0.99) return finishScene();
    v.currentTime = fraction * v.duration;
  };

  // A voice that is not made yet pauses the video, so the student waits for it; Play still works, in English.
  const pickVoice = (next: Language | "en") => {
    if (!voice.isReady(next)) video.current?.pause();
    void voice.pick(next);
  };

  const answer = (position: number, choice: number) => setAnswers((all) => ({ ...all, [position]: choice }));

  const videoEvents = {
    onLoadedMetadata: (event: VideoEvent) => {
      const v = event.currentTarget;
      const { at, play } = pending.current;
      setDuration(v.duration);
      // A new scene's video keeps the sound as the user set it.
      v.muted = muted;
      if (at > 0 && at < v.duration) v.currentTime = at;
      // A new source drops the old video's queued pause event, so the paused state is set here.
      if (play) playVideo(v);
      else setPlaying(false);
    },
    onTimeUpdate: (event: VideoEvent) => {
      timeNow.current = event.currentTarget.currentTime;
    },
    onPlay: () => setPlaying(true),
    onPause: (event: VideoEvent) => {
      // The last time update can be a quarter second old; notes and saved progress use the exact moment.
      timeNow.current = event.currentTarget.currentTime;
      keepProgress();
      setPlaying(false);
      save();
    },
    onEnded: finishScene,
    onError: onVideoError,
  };

  return {
    scene,
    current,
    dubbed,
    videoUrl,
    voice,
    watched,
    progress,
    answers,
    answer,
    duration,
    playing,
    muted,
    overlay,
    setOverlay,
    videoFailed,
    retry,
    video: videoEl,
    attachVideo,
    videoEvents,
    go,
    next,
    seek,
    skip,
    pause,
    toggle,
    toggleMute,
    pickVoice,
  };
}
