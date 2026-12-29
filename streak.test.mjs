import assert from "node:assert/strict";
import test from "node:test";
import { Streak } from "./src/streak.ts";

function jump(s, ms) {
  s.camera(ms);
  s.sound(ms + 65);
}

test("each jump needs its own nearby sound, in either order", () => {
  const s = new Streak();
  s.sound(0);
  s.camera(181);
  assert.equal(s.total, 0);
  s.sound(361);
  s.sound(750);
  s.camera(900);
  s.camera(1200);
  s.camera(1500);
  s.sound(1800);
  assert.deepEqual([s.count, s.best, s.total], [2, 2, 2]);
});

test("rejects repeated motion peaks and echoes while allowing fast singles", () => {
  const s = new Streak();
  for (let ms = 0; ms < 3000; ms += 250) {
    jump(s, ms);
    s.camera(ms + 80);
    s.sound(ms + 110);
    s.tick(ms + 200);
  }
  assert.equal(s.count, 12);
});

test("a break in rhythm splits attempts even between timer polls", () => {
  const s = new Streak();
  for (const ms of [0, 400, 800, 1200, 2000, 2400]) jump(s, ms);
  assert.deepEqual([s.count, s.best, s.total], [2, 4, 6]);
  s.tick(3500);
  assert.deepEqual([s.count, s.best, s.total], [0, 4, 6]);
  jump(s, 3600);
  assert.equal(s.count, 1);
});

test("allows slow jumps and waits for delayed confirmation", () => {
  const s = new Streak();
  jump(s, 0);
  jump(s, 900);
  s.camera(2350);
  s.tick(2500);
  s.sound(2520);
  assert.equal(s.count, 3);
  s.tick(4100);
  assert.equal(s.count, 0);
});

test("a pause discards unmatched signals and retains the best attempt", () => {
  const s = new Streak();
  jump(s, 0);
  jump(s, 500);
  s.camera(1000);
  s.interrupt();
  s.sound(1050);
  assert.equal(s.count, 0);
  jump(s, 1500);
  assert.deepEqual([s.count, s.best, s.total], [1, 2, 3]);
});
