import { test } from "node:test";
import assert from "node:assert/strict";
import { distractors, matchSpokenOption, sides } from "../lib/engine.ts";

const cards = [
  { id: "1", term: "Capital of France", definition: "Paris", category: "Capitals" },
  { id: "2", term: "Capital of Japan", definition: "Tokyo", category: "Capitals" },
  { id: "3", term: "Capital of Peru", definition: "Lima", category: "Capitals" },
  { id: "4", term: "7 x 8", definition: "56", category: "Math" },
  { id: "5", term: "Longest river", definition: "Nile", category: "Rivers" },
];

test("sides by direction", () => {
  assert.deepEqual(sides(cards[0], "definition"), { prompt: "Capital of France", answer: "Paris" });
  assert.deepEqual(sides(cards[0], "term"), { prompt: "Paris", answer: "Capital of France" });
});

test("distractors: unique, exclude answer, prefer same topic", () => {
  const d = distractors(cards[0], cards, "definition", 3);
  assert.equal(d.length, 3);
  assert.ok(!d.includes("Paris"));
  assert.equal(new Set(d).size, 3);
  assert.ok(d.slice(0, 2).every((x) => ["Tokyo", "Lima"].includes(x)), d.join());
  const t = distractors(cards[0], cards, "term", 2);
  assert.ok(t.every((x) => x !== "Capital of France"));
});

test("spoken multiple choice", () => {
  const opts = ["Tokyo", "Paris", "Lima", "Nile"];
  assert.equal(matchSpokenOption(["paris"], opts).index, 1);
  assert.equal(matchSpokenOption(["number three"], opts).index, 2);
  assert.equal(matchSpokenOption(["2"], opts).index, 1);
  assert.equal(matchSpokenOption(["option c"], opts).index, 2);
  assert.equal(matchSpokenOption(["banana"], opts).index, -1);
});
