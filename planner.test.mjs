// node --experimental-strip-types --test planner.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { makePlan } from "./src/planner.ts";

const skills = JSON.parse(
  readFileSync(new URL("./src/skills.json", import.meta.url), "utf8"),
);
const all = skills.map((s) => s.id);
const goals = ["learn", "review", "basic"];

function plan(options = {}) {
  const input = {
    duration: 15,
    goal: "learn",
    done: [0, 1],
    due: [1],
    focus: null,
    records: {},
    ...options,
  };
  const blocks = makePlan(skills, input);
  assert.equal(
    blocks.reduce((sum, b) => sum + b.time, 0),
    input.duration * 60,
  );
  for (const { s, time, label, kind } of blocks) {
    assert.ok(all.includes(s.id));
    assert.ok(Number.isInteger(time) && time > 0);
    assert.ok(label.trim());
    assert.ok(["warm", "new", "review", "basic", "focus"].includes(kind));
  }
  return blocks;
}

for (const goal of goals) {
  test(goal + " fills short, intermediate and maximum durations", () => {
    for (const duration of [3, 4, 17, 90]) plan({ duration, goal });
  });
  test(goal + " handles empty progress and a fully learned catalog", () => {
    plan({ goal, done: [], due: [] });
    plan({ goal, done: all, due: [], records: { 11: 20 } });
  });
}

test("learning follows catalog order and includes learned practice", () => {
  const blocks = plan();
  const unseen = blocks.filter(({ s }) => ![0, 1].includes(s.id));
  assert.equal(unseen[0]?.s.id, 27);
  assert.ok(blocks.some(({ s }) => s.id === 1));
});

test("a chosen ready skill survives even the shortest learning session", () => {
  assert.ok(plan({ duration: 3, focus: 4 }).some(({ s }) => s.id === 4));
});

test("review sticks to learned skills and includes the overdue skill", () => {
  for (const due of [[1], []]) {
    const blocks = plan({ goal: "review", due });
    assert.ok(blocks.every(({ s }) => [0, 1].includes(s.id)));
    if (due.length) assert.ok(blocks.some(({ s }) => s.id === 1));
  }
});

test("basic excludes advanced moves even if due", () => {
  const blocks = plan({
    goal: "basic",
    done: all,
    due: [11, 22],
    records: { 11: 20 },
  });
  assert.ok(blocks.every(({ s }) => s.level <= 2));
});

test("Triple Under requires a record of 20 Double Unders even as explicit focus", () => {
  const options = { done: all.filter((id) => id !== 22), due: [], focus: 22 };
  for (const records of [{}, { 11: 19 }]) {
    assert.ok(plan({ ...options, records }).every(({ s }) => s.id !== 22));
  }
  assert.ok(
    plan({ ...options, records: { 11: 20 } }).some(({ s }) => s.id === 22),
  );
});
