import useVideoTime from "@/hooks/useVideoTime";
import { sentencesOf } from "@/lib/sentences";
import { cn } from "@/lib/utils";

// The last word that has started at this time; -1 before the voice begins.
function wordAt(starts: number[], ms: number) {
  let k = -1;
  while (k + 1 < starts.length && starts[k + 1] <= ms) k++;
  return k;
}

// The narration under the film, like subtitles. A voiced scene lights each word as it is spoken; an older, silent
// scene lights the sentence its share of the video has reached.
export default function Narration({
  video,
  text,
  wordStarts,
  className,
}: {
  video: HTMLVideoElement | null;
  text: string;
  wordStarts: number[] | null;
  className?: string;
}) {
  const sentences = sentencesOf(text);
  const firsts = sentences.map((_, s) => sentences.slice(0, s).reduce((sum, words) => sum + words.length, 0));
  const timed = wordStarts?.length === sentences.flat().length ? wordStarts : null;
  const lit = useVideoTime(
    video,
    (v) =>
      timed
        ? wordAt(timed, v.currentTime * 1000)
        : v.duration
          ? Math.min(sentences.length - 1, Math.floor((v.currentTime / v.duration) * sentences.length))
          : 0,
    0,
    !!timed,
  );
  return (
    <p
      className={cn(
        "text-foreground/55 mx-auto mt-3.5 max-w-[720px] text-center text-base leading-relaxed tracking-[-0.01em] sm:mt-5 sm:min-h-[60px] sm:text-lg",
        className,
      )}
    >
      {sentences.map((words, s) =>
        timed ? (
          <span key={s}>
            {words.map((word, w) => {
              const k = firsts[s] + w;
              // Only the sentence being spoken is lit, up to the word being spoken.
              const spoken = k <= lit && lit < firsts[s] + words.length;
              return (
                <span key={w} className={cn("transition-colors duration-150", spoken && "text-foreground")}>
                  {word}{" "}
                </span>
              );
            })}
          </span>
        ) : (
          <span key={s} className={cn("transition-colors duration-[400ms]", s === lit && "text-foreground")}>
            {words.join(" ")}{" "}
          </span>
        ),
      )}
    </p>
  );
}
