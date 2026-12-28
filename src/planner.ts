export type Goal = "learn" | "review" | "basic";
export type Kind = "warm" | "new" | "review" | "basic" | "focus";
type Move = {
  id: number;
  level: number;
  basicOrder?: number;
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
export type Block<S> = { s: S; time: number; kind: Kind; label: string };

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
  const warm =
    goal === "basic"
      ? basics[0]
      : (learned.find((s) => s.level === 0 && s !== pinned) ??
        learned.find((s) => s.level === 0) ??
        (goal === "review" ? learned[0] : (ready[0] ?? learned[0])));
  if (!warm) return [];
  const blocks: Block<S>[] = [];
  let left = duration * 60;
  const add = (s: S, time: number, kind: Kind, label: string) => {
    blocks.push({ s, time, kind, label });
    left -= time;
  };
  add(
    warm,
    Math.min(90, Math.floor(left / 5)),
    "warm",
    due.has(warm.id) ? "Aufwärmen · Wiederholung" : "Locker aufwärmen",
  );
  const pool = (goal === "basic" ? basics : learned).filter((s) => s !== warm);
  if (done.has(warm.id) || goal === "basic") pool.push(warm);
  // A small number of new moves leaves space to revisit them after a break.
  const targets = pinned
    ? [pinned]
    : ready.slice(0, duration < 8 ? 1 : duration < 25 ? 2 : 3);
  let targetIndex = 0,
    reviewIndex = 0;
  for (let i = 0; left > 0; i++) {
    const time =
      left > 120
        ? Math.min(goal === "learn" && i === 0 ? 100 : 90, left - 45)
        : left;
    const last = left === time;
    if (goal === "basic") {
      const move =
        pinned && i % 3 === 0 ? pinned : pool[reviewIndex++ % pool.length];
      add(
        move,
        time,
        "basic",
        move.level === 2
          ? "Seilführung"
          : move.id === 0 || move.id === 1
            ? "Rhythmus"
            : "Fußarbeit",
      );
      continue;
    }
    if (goal === "review" && pinned && i % 3 === 0) {
      add(pinned, time, "focus", "Fokus · Festigen");
      continue;
    }
    const mix = pool.length && i % 3 === 1 && (!last || i === 1);
    if (goal === "learn" && targets.length && !mix) {
      const move = targets[targetIndex++ % targets.length];
      const repeat = blocks.some((b) => b.s === move);
      add(
        move,
        time,
        pinned ? "focus" : "new",
        last && repeat
          ? "Ohne Hilfe abrufen"
          : repeat
            ? "Technik vertiefen"
            : done.has(move.id)
              ? "Fokus · Festigen"
              : "Neu lernen",
      );
    } else {
      if (
        pool.length > 1 &&
        pool[reviewIndex % pool.length] === blocks.at(-1)?.s
      )
        reviewIndex++;
      const move = pool[reviewIndex++ % pool.length];
      add(
        move,
        time,
        "review",
        due.has(move.id) ? "Fällige Wiederholung" : "Festigen",
      );
    }
  }
  return blocks;
}
