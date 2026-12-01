import { grade, normalize, type Grade } from "./grade.ts";
import type { Card, Direction } from "./types";

export type Dir = "definition" | "term";

/** dir = what the student answers with. */
export function sides(card: Card, dir: Dir) {
  return dir === "definition" ? { prompt: card.term, answer: card.definition } : { prompt: card.definition, answer: card.term };
}

export const pickDir = (d: Direction): Dir => (d === "both" ? (Math.random() < 0.5 ? "definition" : "term") : d);

export function shuffle<T>(a: T[]): T[] {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
}

const rank = (x: Grade) => (x.result === "correct" ? 2 : x.result === "close" ? 1 : 0);

/** For speech, the recognizer returns several guesses; use the one that matches best. */
export function gradeBest(given: string, alternatives: string[] | undefined, expected: string, strict: boolean) {
  let best = { given, g: grade(given, expected, strict) };
  for (const alt of alternatives ?? []) {
    const g = grade(alt, expected, strict);
    if (rank(g) > rank(best.g)) best = { given: alt, g };
  }
  return best;
}

/**
 * Wrong options for multiple choice: other cards' answers, preferring the same topic
 * and similar length so the question isn't too easy.
 */
export function distractors(card: Card, cards: Card[], dir: Dir, n = 3): string[] {
  const answer = sides(card, dir).answer;
  const seen = new Set([normalize(answer)]);
  const scored = shuffle(cards.filter((c) => c.id !== card.id))
    .map((c) => {
      const a = sides(c, dir).answer;
      const sameTopic = card.category && c.category === card.category ? 0 : 1;
      const lenDiff = Math.abs(a.length - answer.length) / Math.max(a.length, answer.length, 1);
      return { a, score: sameTopic + lenDiff };
    })
    .sort((x, y) => x.score - y.score);
  const out: string[] = [];
  for (const { a } of scored) {
    const k = normalize(a);
    if (!k || seen.has(k)) continue;
    seen.add(k);
    out.push(a);
    if (out.length >= n) break;
  }
  return out;
}

const SPOKEN_INDEX: Record<string, number> = {
  "1": 0, a: 0, first: 0, "option 1": 0, "number 1": 0, "option a": 0,
  "2": 1, b: 1, be: 1, bee: 1, second: 1, "option 2": 1, "number 2": 1, "option b": 1,
  "3": 2, c: 2, see: 2, sea: 2, third: 2, "option 3": 2, "number 3": 2, "option c": 2,
  "4": 3, d: 3, dee: 3, fourth: 3, for: 3, "option 4": 3, "number 4": 3, "option d": 3,
};

/** Matches a spoken answer to one of the multiple-choice options (by content, number or letter). */
export function matchSpokenOption(alts: string[], options: string[]): { index: number; heard: string } {
  for (const alt of alts) {
    const n = normalize(alt);
    if (n in SPOKEN_INDEX && SPOKEN_INDEX[n] < options.length) return { index: SPOKEN_INDEX[n], heard: alt };
  }
  let best = { index: -1, heard: alts[0] ?? "", score: 0 };
  for (const alt of alts) {
    options.forEach((o, i) => {
      const g = grade(alt, o);
      const score = rank(g) * 10 + g.similarity;
      if (score > best.score) best = { index: i, heard: alt, score };
    });
  }
  return best.score >= 10 || best.score >= 0.6 ? { index: best.index, heard: best.heard } : { index: -1, heard: alts[0] ?? "" };
}
