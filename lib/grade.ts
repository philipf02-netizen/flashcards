import type { GradeKind, GradeResult } from "./types";

const NUM_WORDS: Record<string, string> = {
  zero: "0", one: "1", two: "2", three: "3", four: "4", five: "5", six: "6", seven: "7",
  eight: "8", nine: "9", ten: "10", eleven: "11", twelve: "12", thirteen: "13",
  fourteen: "14", fifteen: "15", sixteen: "16", seventeen: "17", eighteen: "18",
  nineteen: "19", twenty: "20", thirty: "30", forty: "40", fifty: "50", sixty: "60",
  seventy: "70", eighty: "80", ninety: "90", hundred: "100",
};

const STOP = new Set([
  "a", "an", "the", "of", "to", "and", "or", "in", "on", "at", "for", "is", "are", "was",
  "be", "by", "with", "as", "it", "that", "this", "from",
]);

const BLANK = /^(|idk|i dont know|i don t know|dont know|don t know|no idea|pass|skip|not sure|\?+)$/;

export function normalize(s: string): string {
  let t = s.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase();
  t = t.replace(/&/g, " and ");
  t = t.replace(/(\d),(\d{3})/g, "$1$2"); // 1,000 -> 1000
  t = t.replace(/(\d)\.(\d)/g, "$1ǂ$2"); // keep decimals
  t = t.replace(/[^\p{L}\p{N}\s]/gu, " ");
  const words = t
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => NUM_WORDS[w] ?? w);
  if (words.length > 1 && (words[0] === "a" || words[0] === "an" || words[0] === "the")) words.shift();
  return words.join(" ");
}

/** "Paris / Paris, France" -> two acceptable answers; parenthetical text is optional. */
export function acceptableAnswers(expected: string): string[] {
  const parts = expected.split(/\s+\/\s+|\s*\|\s*/).filter((p) => p.trim());
  const out = new Set<string>();
  for (const p of parts.length ? parts : [expected]) {
    out.add(p);
    const noParen = p.replace(/\([^)]*\)/g, " ").trim();
    if (noParen) out.add(noParen);
  }
  return [...out];
}

export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[b.length];
}

const digits = (s: string) => (s.match(/\d+(ǂ\d+)?/g) ?? []).join(" ");

export type Grade = { result: GradeResult; kind: GradeKind; similarity: number };

export function isBlank(given: string) {
  return BLANK.test(normalize(given));
}

export function grade(given: string, expected: string, strict = false): Grade {
  const g = normalize(given);
  if (BLANK.test(g)) return { result: "wrong", kind: "blank", similarity: 0 };

  let best: Grade = { result: "wrong", kind: "other", similarity: 0 };
  const consider = (c: Grade) => {
    const rank = (x: Grade) => (x.result === "correct" ? 2 : x.result === "close" ? 1 : 0);
    if (rank(c) > rank(best) || (rank(c) === rank(best) && c.similarity > best.similarity)) best = c;
  };

  for (const answer of acceptableAnswers(expected)) {
    const n = normalize(answer);
    if (!n) continue;
    if (g === n || g.replace(/\s/g, "") === n.replace(/\s/g, "")) {
      return { result: "correct", kind: "exact", similarity: 1 };
    }
    const dist = levenshtein(g, n);
    const similarity = 1 - dist / Math.max(g.length, n.length);
    const numbersMatch = digits(g) === digits(n);

    if (!strict && numbersMatch) {
      // Small typos are accepted but flagged as spelling.
      const allowed = n.length <= 3 ? 0 : n.length <= 6 ? 1 : n.length <= 12 ? 2 : Math.ceil(n.length * 0.15);
      if (dist <= allowed) {
        consider({ result: "close", kind: "spelling", similarity });
        continue;
      }
      // Long answers: accept if almost all key words are present.
      const keys = n.split(" ").filter((w) => w.length > 2 && !STOP.has(w));
      if (keys.length >= 4) {
        const gw = g.split(" ");
        const hit = keys.filter((k) => gw.some((w) => levenshtein(w, k) <= (k.length > 5 ? 1 : 0))).length;
        if (hit / keys.length >= 0.8) {
          consider({ result: "close", kind: "keywords", similarity: Math.max(similarity, hit / keys.length) });
          continue;
        }
      }
    }

    // Wrong — classify why.
    const nw = n.split(" ");
    const gw = g.split(" ");
    const partial = gw.length < nw.length && gw.every((w) => nw.includes(w));
    consider({
      result: "wrong",
      kind: partial ? "partial" : similarity >= 0.7 && numbersMatch ? "spelling" : "other",
      similarity,
    });
  }
  return best;
}
