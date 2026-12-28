// Run with Node 22.23+ using node --experimental-strip-types --test review.test.mjs
import assert from "node:assert/strict";
import test from "node:test";
import { calendarDay, grade, intervals, reviewQueue } from "./src/review.ts";

test("the day changes at local midnight, including short and long days", () => {
  const original = process.env.TZ;
  try {
    process.env.TZ = "Europe/Berlin";
    for (const [month, day] of [
      [2, 29],
      [9, 25],
      [11, 31],
    ]) {
      const start = new Date(2026, month, day);
      const end = new Date(2026, month, day, 23, 59, 59, 999);
      const tomorrow = new Date(2026, month, day + 1);
      assert.equal(calendarDay(start), Date.UTC(2026, month, day) / 86400000);
      assert.equal(calendarDay(end), calendarDay(start));
      assert.equal(calendarDay(tomorrow), calendarDay(start) + 1);
    }
  } finally {
    if (original === undefined) delete process.env.TZ;
    else process.env.TZ = original;
  }
});

test("a newly learned skill is due tomorrow, regardless of its initial rating", () => {
  for (const rating of ["", "Schwierig", "Okay", "Sehr gut"]) {
    assert.deepEqual(grade(undefined, rating, 100), {
      box: 0,
      last: 100,
      due: 101,
    });
  }
});

test("successful reviews graduate through all boxes and keep recurring at 30 days", () => {
  assert.deepEqual(intervals, [1, 3, 7, 14, 30]);
  let review = grade(undefined, "", 100);
  for (const [day, box, due] of [
    [101, 1, 104],
    [104, 2, 111],
    [111, 3, 125],
    [125, 4, 155],
    [155, 4, 185],
  ]) {
    review = grade(review, "Sehr gut", day);
    assert.deepEqual(review, { box, last: day, due });
  }
});

test("overdue reviews schedule from practice day and promote at most once", () => {
  const old = Object.freeze({ box: 2, last: 100, due: 107 });
  assert.deepEqual(grade(old, "Sehr gut", 200), {
    box: 3,
    last: 200,
    due: 214,
  });
  assert.deepEqual(grade(old, "Okay", 200), { box: 2, last: 200, due: 207 });
  assert.deepEqual(grade(old, "Schwierig", 200), {
    box: 0,
    last: 200,
    due: 201,
  });
});

test("extra blocks cannot accelerate progression, but a lapse brings a skill back tomorrow", () => {
  const review = Object.freeze({ box: 4, last: 100, due: 130 });
  for (const day of [100, 105]) {
    for (const rating of ["Sehr gut", "Okay"]) {
      assert.deepEqual(grade(review, rating, day), review);
    }
  }
  const reset = grade(review, "Schwierig", 105);
  assert.deepEqual(reset, { box: 0, last: 105, due: 106 });
  assert.deepEqual(grade(reset, "Sehr gut", 105), reset);
});

test("legacy profiles without review data enter the queue without losing learned skills", () => {
  const learned = Object.freeze([{ id: 27 }, { id: 1 }]);
  assert.deepEqual(reviewQueue(learned, undefined, 100), learned);
  const saved = JSON.parse(
    JSON.stringify({ 27: grade(undefined, "Okay", 100) }),
  );
  assert.deepEqual(reviewQueue(learned, saved, 100), [{ id: 1 }]);
  assert.deepEqual(reviewQueue(learned, saved, 101), [{ id: 1 }, { id: 27 }]);
});

test("oldest due first, then weakest box, excluding future and unlearned skills", () => {
  const learned = Object.freeze([1, 2, 3, 4, 5].map((id) => ({ id })));
  const reviews = {
    1: { box: 2, last: 93, due: 100 },
    2: { box: 0, last: 100, due: 101 },
    3: { box: 1, last: 97, due: 100 },
    4: { box: 4, last: 60, due: 90 },
    5: { box: 0, last: 98, due: 99 },
    6: { box: 0, last: 0, due: 1 },
  };
  assert.deepEqual(
    reviewQueue(learned, reviews, 100).map((s) => s.id),
    [4, 5, 3, 1],
  );
});
