export type Goal = "learn" | "review" | "basic";
export type Kind =
  "warm" | "new" | "review" | "basic" | "focus" | "combo" | "challenge";
type Move = {
  id: number;
  level: number;
  basicOrder?: number;
  unit?: string;
  parents: number[];
  requires?: { id: number; record: number };
};
type Options = {
  duration: number;
  goal: Goal;
  done: number[];
  due: number[];
  focus: number | null;
  records: Record<number, number>;
  reviews?: Record<number, { box: number; due: number }>;
};
export type Block<S> = {
  s: S;
  /** Total active seconds, including the optional record attempt at the end. */
  time: number;
  kind: Kind;
  combo?: S[];
  prSkill?: S;
  prSeconds?: number;
  label: string;
};

export function makePlan<S extends Move>(
  skills: S[],
  opts: Options,
): Block<S>[] {
  const { duration, goal, focus, reviews = {} } = opts;
  if (!Number.isInteger(duration) || duration < 3 || duration > 90) return [];
  const done = new Set(opts.done);
  const due = new Map(opts.due.map((id, i) => [id, i]));
  const allowed = skills.filter(
    (s) => !s.requires || opts.records[s.requires.id] >= s.requires.record,
  );
  const ready = allowed.filter(
    (s) => !done.has(s.id) && s.parents.every((id) => done.has(id)),
  );
  const learned = allowed
    .filter((s) => done.has(s.id))
    .sort(
      (a, b) =>
        (due.get(a.id) ?? Infinity) - (due.get(b.id) ?? Infinity) ||
        (reviews[a.id]?.box ?? 0) - (reviews[b.id]?.box ?? 0) ||
        (reviews[a.id]?.due ?? 0) - (reviews[b.id]?.due ?? 0),
    );
  // Basic sessions deliberately cycle between rhythm, footwork and rope control.
  if (goal === "review" && !learned.length)
    return makePlan(skills, { ...opts, goal: "basic", focus: null });
  const basics = allowed
    .filter(
      (s) =>
        s.basicOrder !== undefined && (done.has(s.id) || ready.includes(s)),
    )
    .sort((a, b) => a.basicOrder! - b.basicOrder!);
  const requested = allowed.find((s) => s.id === focus);
  const pinned =
    goal === "review"
      ? learned.find((s) => s === requested)
      : goal === "basic"
        ? basics.find((s) => s === requested)
        : requested;
  // Combine continuous forward moves only. Stops, back turns and power
  // tricks get their own blocks rather than arbitrary transitions.
  const linkable = (s: S) =>
    s.level <= 1 ? s.id !== 31 : [5, 6, 7, 8, 11, 47, 48].includes(s.id);
  const blocks: Block<S>[] = [];
  const count = Math.max(1, Math.round(duration / 5));
  const targets = pinned
    ? [pinned]
    : ready.slice(0, count < 3 ? 1 : count < 5 ? 2 : 3);
  const queue = goal === "basic" ? basics : learned;
  const uses = new Map<number, number>();
  const leastUsed = (a: S, b: S) =>
    (uses.get(a.id) ?? 0) - (uses.get(b.id) ?? 0);
  let newIndex = 0,
    reviewsDone = 0;
  for (let i = 0; i < count; i++) {
    const time =
      Math.floor(((i + 1) * duration * 60) / count) -
      Math.floor((i * duration * 60) / count);
    if (
      goal === "learn" &&
      targets.length &&
      (!learned.length || i % 3 !== 1)
    ) {
      const s = targets[newIndex++ % targets.length];
      const block: Block<S> = {
        s,
        time,
        kind: pinned ? "focus" : "new",
        label: blocks.some((b) => b.s === s)
          ? "Ohne Hilfe abrufen"
          : "Neu lernen",
      };
      // The final learning slot in each group of three can end with a
      // short attempt. Keep very short sessions dedicated to the new move.
      if (time >= 240 && (i % 3 === 2 || (i % 3 === 0 && i + 2 >= count))) {
        const prSeconds = Math.min(120, Math.floor(time * 0.4));
        const prSkill = learned
          .filter(
            (m) =>
              m !== s &&
              (m.unit !== "Sekunden" || (opts.records[m.id] ?? 0) < prSeconds),
          )
          .sort(leastUsed)[0];
        if (prSkill) {
          block.prSkill = prSkill;
          block.prSeconds = prSeconds;
          uses.set(prSkill.id, (uses.get(prSkill.id) ?? 0) + 1);
        }
      }
      blocks.push(block);
      continue;
    }
    const ordered = queue.slice().sort(leastUsed);
    // When the same moves come around again, vary the transitions.
    const previous = blocks.at(-1)?.combo;
    if (
      previous &&
      ordered.length > 1 &&
      ordered[0] === previous[0] &&
      previous.includes(ordered[1]) &&
      uses.get(ordered[1].id) === uses.get(ordered[0].id)
    ) {
      [ordered[0], ordered[1]] = [ordered[1], ordered[0]];
    }
    const s = pinned && goal === "review" && i % 3 === 0 ? pinned : ordered[0];
    if (!s) return [];
    const challenge = goal !== "basic" && ++reviewsDone % 3 === 0;
    const partners = ordered
      .filter((m) => m !== s && done.has(m.id) && linkable(m))
      .slice(0, 2);
    const combo =
      !challenge && done.has(s.id) && linkable(s) && partners.length
        ? [s, ...partners]
        : undefined;
    for (const move of combo ?? [s])
      uses.set(move.id, (uses.get(move.id) ?? 0) + 1);
    if (combo)
      blocks.push({
        s,
        time,
        combo,
        kind: "combo",
        label: "Kombi · Runden sammeln",
      });
    else if (challenge)
      blocks.push({ s, time, kind: "challenge", label: "Rekordversuch" });
    else if (goal === "basic")
      blocks.push({
        s,
        time,
        kind: "basic",
        label:
          s.level === 2
            ? "Seilführung"
            : s.id === 0 || s.id === 1
              ? "Rhythmus"
              : "Fußarbeit",
      });
    else
      blocks.push({
        s,
        time,
        kind: s === pinned ? "focus" : "review",
        label: due.has(s.id) ? "Fällige Wiederholung" : "Festigen",
      });
  }
  return blocks;
}
