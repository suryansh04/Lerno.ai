import type { Scene } from "@/lib/api";

// Words grouped in sentences, split the way the server splits, so word k here is word k of the voice.
export function sentencesOf(text: string) {
  const sentences: string[][] = [[]];
  for (const word of text.trim().split(/\s+/)) {
    sentences[sentences.length - 1].push(word);
    if (/[.!?।]$/.test(word)) sentences.push([]);
  }
  return sentences.filter((words) => words.length);
}

// The start of the sentence playing at this time, from the English timing: every voice starts its sentences at the
// same moments. Before the first sentence, and in a silent scene, the time itself.
export function sentenceStart(scene: Scene, seconds: number) {
  const sentences = sentencesOf(scene.narration);
  const starts = scene.word_starts_ms;
  if (starts?.length !== sentences.flat().length) return seconds;
  let word = 0;
  const firsts = sentences.map((words) => {
    const at = starts[word] / 1000;
    word += words.length;
    return at;
  });
  return firsts.findLast((at) => at <= seconds) ?? seconds;
}
