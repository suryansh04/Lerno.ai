import useVideoTime from "@/hooks/useVideoTime";
import { stampOf } from "@/components/watch/shared";
import { formatTime } from "@/lib/utils";

// These follow the video's time on their own, so the page does not re-render as it plays.

export function TimeLabel({ video, duration }: { video: HTMLVideoElement | null; duration: number }) {
  const seconds = useVideoTime(video, (v) => Math.floor(v.currentTime), 0);
  return (
    <span className="hidden sm:inline">
      {formatTime(seconds)} / {formatTime(duration)}
    </span>
  );
}

export function Clock({ video }: { video: HTMLVideoElement | null }) {
  return formatTime(useVideoTime(video, (v) => Math.floor(stampOf(v)), 0));
}

export function Moment({ video, scene }: { video: HTMLVideoElement | null; scene: number }) {
  return (
    <>
      Scene {scene} · <Clock video={video} />
    </>
  );
}
