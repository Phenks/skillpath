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
  const rounds = Math.max(1, Math.round(input.duration / 5));
  assert.equal(blocks.length, rounds);
  assert.equal(
    blocks.reduce((sum, b) => sum + b.time, 0),
    input.duration * 60,
  );
  for (const { s, time, label, kind, combo, prSkill, prSeconds } of blocks) {
    assert.ok(all.includes(s.id));
    assert.ok(Number.isInteger(time) && time > 0);
    assert.ok(label.trim());
    assert.ok(Math.abs(time - (input.duration * 60) / rounds) < 1);
    assert.ok(
      ["new", "review", "basic", "focus", "combo", "challenge"].includes(kind),
    );
    if (kind === "combo") {
      assert.ok(combo?.length >= 2);
      assert.ok(combo.some((move) => move.id === s.id));
      assert.ok(new Set(combo.map((move) => move.id)).size >= 2);
    }
    if (prSkill) {
      assert.equal(input.goal, "learn");
      assert.ok(kind === "new" || kind === "focus");
      assert.ok(input.done.includes(prSkill.id));
      assert.notEqual(prSkill.id, s.id);
      assert.ok(Number.isInteger(prSeconds) && prSeconds > 0);
      assert.ok(prSeconds <= 120 && prSeconds <= time * 0.4);
    } else assert.equal(prSeconds, undefined);
    for (const move of combo ?? (prSkill ? [s, prSkill] : [s])) {
      assert.ok(all.includes(move.id));
      if (move.requires) {
        assert.ok(input.records[move.requires.id] >= move.requires.record);
      }
      if (
        kind === "challenge" ||
        (input.goal === "review" && input.done.length)
      ) {
        assert.ok(input.done.includes(move.id));
      }
      if (input.goal === "basic") assert.ok(move.level <= 2);
    }
  }
  return blocks;
}

for (const goal of goals) {
  test(goal + " fills short, intermediate and maximum durations", () => {
    for (const duration of [3, 4, 7, 8, 15, 17, 38, 89, 90])
      plan({ duration, goal });
  });
  test(goal + " handles empty progress and a fully learned catalog", () => {
    plan({ goal, done: [], due: [] });
    plan({ goal, done: all, due: [], records: { 11: 20 } });
  });
}

test("learning follows catalog order and includes learned practice", () => {
  const blocks = plan();
  const unseen = blocks.filter(({ s }) => ![0, 1].includes(s.id));
  assert.deepEqual(
    unseen.map(({ s }) => s.id),
    [27, 3],
  );
  assert.ok(
    blocks.some(({ s, combo }) => s.id === 1 || combo?.some((m) => m.id === 1)),
  );
  assert.deepEqual(
    blocks.map((b) => b.time),
    [300, 300, 300],
  );
});

test("three minutes go directly to the requested goal", () => {
  const [short] = plan({ duration: 3 });
  assert.equal(short.s.id, 27);
  assert.equal(short.prSkill, undefined);
  assert.equal(plan({ duration: 3, goal: "review" })[0].s.id, 1);
  assert.ok(plan({ duration: 3, goal: "basic" })[0].s.basicOrder !== undefined);
});

test("one five-minute focus block ends with an overdue learned record attempt", () => {
  const [b] = plan({ duration: 5, focus: 27 });
  assert.equal(b.s.id, 27);
  assert.equal(b.kind, "focus");
  assert.equal(b.time - b.prSeconds, 180);
  assert.equal(b.prSkill.id, 1);
  assert.equal(b.prSeconds, 120);
});

test("mixed blocks keep full learning blocks and combinations in the rotation", () => {
  const blocks = plan({ duration: 30 });
  assert.deepEqual(
    blocks.map((b) => !!b.prSkill),
    [false, false, true, false, false, true],
  );
  assert.equal(blocks[1].kind, "combo");
  assert.notEqual(blocks[2].prSkill.id, blocks[5].prSkill.id);
});

test("record finales skip missing or unbeatable targets", () => {
  assert.equal(plan({ duration: 5, done: [], due: [] })[0].prSkill, undefined);
  assert.equal(plan({ duration: 5, records: { 1: 120 } })[0].prSkill.id, 0);
  assert.equal(
    plan({ duration: 5, focus: 0, done: [0] })[0].prSkill,
    undefined,
  );
});

test("long reviews combine learned moves and challenge learned skills", () => {
  const done = skills.filter((s) => s.level <= 2).map((s) => s.id);
  const blocks = plan({ goal: "review", duration: 90, done, due: done });
  assert.ok(blocks.some((b) => b.kind === "combo"));
  assert.ok(blocks.some((b) => b.kind === "challenge"));
});

test("one learned move cannot create a review combination", () => {
  const blocks = plan({ goal: "review", done: [0], due: [0], duration: 30 });
  assert.ok(blocks.every((b) => !b.combo?.length));
});

test("short review sets vary transitions and finish with a record attempt", () => {
  const blocks = plan({ goal: "review", done: [27, 1, 7], due: [27, 1, 7] });
  assert.deepEqual(
    blocks[0].combo.map((s) => s.id),
    [27, 1, 7],
  );
  assert.notDeepEqual(blocks[0].combo, blocks[1].combo);
  assert.equal(blocks[2].kind, "challenge");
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
