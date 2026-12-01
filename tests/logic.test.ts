import { test } from "node:test";
import assert from "node:assert/strict";
import { grade, normalize } from "../lib/grade.ts";
import { parseCards } from "../lib/parse.ts";
import { analyze } from "../lib/analyze.ts";
import type { Attempt } from "../lib/types.ts";

test("normalize", () => {
  assert.equal(normalize("  The Nile! "), "nile");
  assert.equal(normalize("Brasília"), "brasilia");
  assert.equal(normalize("fifty six"), "50 6");
  assert.equal(normalize("1,000"), "1000");
});

test("grade: exact, typos, numbers, alternatives", () => {
  assert.equal(grade("paris", "Paris").result, "correct");
  assert.equal(grade("Brasilia", "Brasília").result, "correct");
  assert.equal(grade("Canbera", "Canberra").result, "close");
  assert.equal(grade("Canbera", "Canberra", true).result, "wrong");
  assert.equal(grade("Canbera", "Canberra", true).kind, "spelling");
  assert.equal(grade("1946", "1945").result, "wrong");
  assert.equal(grade("56", "56").result, "correct");
  assert.equal(grade("perro", "dog / perro").result, "correct");
  assert.equal(grade("mitochondria", "mitochondria (organelle)").result, "correct");
  assert.equal(grade("", "Paris").kind, "blank");
  assert.equal(grade("I don't know", "Paris").kind, "blank");
  assert.equal(grade("Sydney", "Canberra").result, "wrong");
  assert.equal(grade("George Washington", "George").result, "wrong");
  assert.equal(grade("George", "George Washington").kind, "partial");
  assert.equal(
    grade("plants turn sunlight water carbon dioxide into sugar", "Process where plants turn sunlight, water and carbon dioxide into sugar").result,
    "close"
  );
});

test("parse: tab, dash, csv with quotes, header, category", () => {
  assert.deepEqual(parseCards("dog\tperro\tAnimals\ncat\tgato"), [
    { term: "dog", definition: "perro", category: "Animals" },
    { term: "cat", definition: "gato", category: undefined },
  ]);
  assert.equal(parseCards("dog - perro\ncat - gato")[1].definition, "gato");
  const csv = parseCards('term,definition,topic\n"hello, world","a greeting",Words\ncat,gato,Animals');
  assert.equal(csv.length, 2);
  assert.equal(csv[0].term, "hello, world");
  assert.equal(csv[0].category, "Words");
});

const mk = (over: Partial<Attempt>): Attempt => ({
  cardId: "x", prompt: "p", expected: "e", given: "", method: "typed", result: "correct",
  kind: "exact", similarity: 1, retest: false, ms: 3000, at: 0, ...over,
});

test("analyze: weak category, mix-ups, spelling", () => {
  const cards = [
    { id: "1", term: "Capital of France", definition: "Paris" },
    { id: "2", term: "Capital of Japan", definition: "Tokyo" },
    { id: "3", term: "7 x 8", definition: "56" },
    { id: "4", term: "6 x 7", definition: "42" },
    { id: "5", term: "9 x 6", definition: "54" },
  ];
  const attempts: Attempt[] = [
    mk({ cardId: "1", prompt: "Capital of France", expected: "Paris", given: "Tokyo", result: "wrong", kind: "other", category: "Capitals" }),
    mk({ cardId: "2", prompt: "Capital of Japan", expected: "Tokyo", given: "Toky", result: "wrong", kind: "spelling", category: "Capitals" }),
    mk({ cardId: "3", prompt: "7 x 8", expected: "56", given: "56", category: "Math" }),
    mk({ cardId: "4", prompt: "6 x 7", expected: "42", given: "42", category: "Math" }),
    mk({ cardId: "5", prompt: "9 x 6", expected: "54", given: "54", category: "Math" }),
    mk({ cardId: "2", prompt: "Capital of Japan", expected: "Tokyo", given: "Tokio", result: "close", kind: "spelling", category: "Capitals", retest: true }),
  ];
  const a = analyze(attempts, cards);
  const ids = a.insights.map((i) => i.id);
  assert.ok(ids.includes("cat-Capitals"), ids.join(","));
  assert.ok(ids.includes("mixups"), ids.join(","));
  assert.ok(ids.includes("spelling"), ids.join(","));
  assert.equal(a.firstTryAccuracy, 60);
  assert.equal(a.missedCards, 2);
});
