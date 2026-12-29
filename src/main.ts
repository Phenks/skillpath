import { makePlan, type Block, type Goal } from "./planner";
import { Diary } from "./diary";
import { Counter } from "./counter";
import { ViewChild } from "@angular/core";
import { Backup, parseBackup } from "./backup";
import { SelectModule } from "primeng/select";
import { SkillMap, parents, children } from "./skill-map";
import { FluidModule } from "primeng/fluid";
import { InputTextModule } from "primeng/inputtext";
import { TextareaModule } from "primeng/textarea";
import { ProgressBarModule } from "primeng/progressbar";
import { NgTemplateOutlet } from "@angular/common";
import {
  Component,
  HostListener,
  provideZonelessChangeDetection,
  inject,
  ChangeDetectorRef,
} from "@angular/core";
import { bootstrapApplication, DomSanitizer } from "@angular/platform-browser";
import { FormsModule } from "@angular/forms";
import { provideAnimationsAsync } from "@angular/platform-browser/animations/async";
import { providePrimeNG } from "primeng/config";
import Aura from "@primeuix/themes/aura";
import { ButtonModule } from "primeng/button";
import { calendarDay, grade, reviewQueue, Review } from "./review";
import skills from "./skills.json";
import catalog from "./catalog.json";
import { loadGoogle, authorize, connect } from "./drive";
type Skill = (typeof skills)[number];
type Checkpoint = {
  blocks: {
    id: number;
    label: string;
    time: number;
    kind?: Block<Skill>["kind"];
    prId?: number;
    prSeconds?: number;
    comboIds?: number[];
  }[];
  session: number;
  index: number;
  duration: number;
  goal?: Goal;
  focus: number | null;
  practiced: number;
  remaining: number;
  phase: "practice" | "feedback";
  note: string;
  feeling: string;
  learnedNow: boolean;
  record: number | null;
  skipped: number;
  restSeconds?: number;
  restLeft?: number;
  rounds?: number | null;
  editing?: boolean;
};
type Entry = {
  comboIds?: number[];
  rounds?: number;
  name: string;
  date: string;
  text: string;
  seconds: number;
  session: number;
};
type Data = {
  reviews?: Record<number, Review>;
  done: number[];
  records: Record<number, number>;
  log: Entry[];
  dances: string[];
};
const key = "skillpath-v1";
@Component({
  selector: "app-root",
  imports: [
    Diary,
    Counter,
    Backup,
    SelectModule,
    SkillMap,
    FluidModule,
    InputTextModule,
    TextareaModule,
    ProgressBarModule,
    NgTemplateOutlet,
    FormsModule,
    ButtonModule,
  ],
  templateUrl: "./app.html",
})
class App {
  restoreData(data: Data) {
    if (this.drive || this.busy) return;
    try {
      localStorage.setItem(this.storageKey, JSON.stringify(data));
    } catch {
      this.status = "Speicher voll. Sicherung wurde nicht übernommen.";
      return;
    }
    this.data = data;
    this.clearSession();
    this.resetView();
    this.status = "Sicherung auf diesem Gerät wiederhergestellt";
  }
  options: { name: string; id: number; disabled: boolean }[] = [];
  get missing() {
    if (this.focus === null) return [];
    return parents(skills.find((s) => s.id === this.focus)!).filter(
      (p) => !this.done(p),
    );
  }

  cd = inject(ChangeDetectorRef);
  sanitizer = inject(DomSanitizer);
  profile?: { sub: string; name: string; email: string };
  get storageKey() {
    return this.profile ? key + ":" + this.profile.sub : key;
  }
  readData(): Data {
    return (
      JSON.parse(localStorage.getItem(this.storageKey) || "null") ?? {
        done: [0],
        records: {},
        log: [],
        dances: [...catalog.dances],
      }
    );
  }
  data = this.readData();
  googleReady = false;
  busy = false;
  async account() {
    this.page = 3;
    this.dance = false;
    if (this.googleReady) return;
    try {
      await loadGoogle();
      this.googleReady = true;
    } catch {
      this.status =
        "Google konnte nicht geladen werden. Bitte erneut versuchen.";
    }
    this.cd.markForCheck();
  }
  resetView() {
    this.restSeconds = this.preferredRest();
    this.recovery = this.readSession();
    this.mapMode = false;
    this.drafts.clear();
    this.style = this.data.dances[0];
    this.newStyle = this.danceNote = "";
    this.open = [this.next.level];
    this.filter = "Alle Skills";
    this.query = "";
    this.dance = false;
    this.page = 3;
    this.prepare(this.next);
  }
  async signIn() {
    this.busy = true;
    try {
      const { profile } = await authorize();
      if (this.page !== 3) return;
      this.profile = profile;
      if (
        localStorage.getItem(this.storageKey) ||
        !localStorage.getItem(key) ||
        !confirm("Gastfortschritt in dieses Google-Profil kopieren?")
      )
        this.data = this.readData();
      this.resetView();
      this.status = "Lokal für dieses Konto gespeichert";
      this.save();
    } catch {
      this.status = "Anmeldung fehlgeschlagen oder abgebrochen.";
    } finally {
      this.busy = false;
      this.cd.markForCheck();
    }
  }
  signOut() {
    this.disconnect();
    this.profile = undefined;
    this.data = this.readData();
    this.resetView();
  }
  nav = ["Roadmap", "Training", "Tagebuch"];
  icons = ["map", "stopwatch", "book"];
  page = 0;
  dance = false;
  style = this.data.dances[0];
  newStyle = "";
  danceNote = "";
  groups = catalog.levels.map((title, i) => ({
    title,
    items: skills.filter((s) => s.level === i),
  }));
  allLevels = this.groups.map((_, i) => i);
  backToList() {
    document.querySelector("#skills")?.scrollIntoView();
  }
  get recentEntries() {
    return this.data.log
      .filter(
        (e) =>
          e.name === this.selected.name ||
          e.comboIds?.includes(this.selected.id),
      )
      .slice(0, 3);
  }
  get plannedReviews() {
    return this.due.filter((s) =>
      this.blocks.some((b) => b.s === s || b.prSkill === s || b.combo?.includes(s)),
    ).length;
  }
  open = [this.next.level];
  filter = "Alle Skills";
  query = "";
  ready(s: Skill) {
    return (
      !this.done(s) && this.allowed(s) && parents(s).every((p) => this.done(p))
    );
  }
  get foundations() {
    return parents(this.selected);
  }
  get suggestions() {
    const candidates = skills.filter(
      (s) => s !== this.selected && this.ready(s),
    );
    const direct = children(this.selected);
    return [
      ...candidates.filter((s) => direct.includes(s)),
      ...candidates.filter((s) => !direct.includes(s)),
    ].slice(0, 3);
  }
  showDue() {
    this.query = "";
    this.filter = "Fällig";
    this.search();
    if (this.due.length) this.prepare(this.due[0]);
    this.backToList();
  }
  openSkill(id: number) {
    const target = skills.find((s) => s.id === id);
    if (!target) return;
    this.page = 0;
    this.dance = false;
    this.mapMode = false;
    this.selectNode(target);
    requestAnimationFrame(() =>
      document
        .querySelector(".skillpanel")
        ?.scrollIntoView({ block: "nearest" }),
    );
  }
  matches = (s: Skill) =>
    (this.filter === "Alle Skills" ||
      (this.filter === "Startklar"
        ? this.ready(s)
        : this.filter === "Fällig"
          ? this.isDue(s)
          : this.done(s) === (this.filter === "Gelernt"))) &&
    s.name.toLowerCase().includes(this.query.trim().toLowerCase());
  search() {
    this.open =
      this.query.trim() || this.filter !== "Alle Skills"
        ? this.groups.map((_, i) => i)
        : [this.next.level];
  }

  constructor() {
    this.prepare(this.next);
  }
  isDue(s: Skill) {
    return (
      this.done(s) &&
      this.allowed(s) &&
      (this.data.reviews?.[s.id]?.due ?? 0) <= calendarDay()
    );
  }
  get due() {
    return reviewQueue(
      this.learned.filter((s) => this.allowed(s)),
      this.data.reviews,
    );
  }
  get nextReviewDays() {
    const today = calendarDay();
    return (
      grade(this.data.reviews?.[this.selected.id], this.feeling, today).due -
      today
    );
  }
  reviewLabel(s: Skill) {
    const due = this.data.reviews?.[s.id]?.due;
    if (!due) return "Erste Wiederholung fällig";
    const days = due - calendarDay();
    return days < 0
      ? "Seit " + -days + " Tagen fällig"
      : days === 0
        ? "Heute fällig"
        : days === 1
          ? "Morgen wiederholen"
          : "In " + days + " Tagen wiederholen";
  }
  saved = false;
  celebrate = false;
  complete() {
    const s = this.selected;
    this.hold();
    this.learnedNow = !this.learnedNow;
    this.celebrate = this.learnedNow;
    if (!this.mixedResult) this.record = null;
    if (this.phase) {
      this.hold();
      this.checkpoint();
      return;
    }
    const reviews = (this.data.reviews ??= {});
    if (this.learnedNow) {
      this.data.done = [...this.data.done, s.id];
      reviews[s.id] = grade(undefined, "");
    } else {
      this.data.done = this.data.done.filter((id) => id !== s.id);
      delete reviews[s.id];
    }
    this.log(s.name, this.learnedNow ? "Ziel erreicht" : "Wieder in Übung");
    this.save();
  }
  navigate(i: number) {
    this.dance = false;
    if (i === 1) {
      this.plan();
      return;
    }
    if (i === 0 && this.page !== 0) {
      this.prepare(this.next);
      this.open = [this.next.level];
      this.query = "";
      this.filter = "Alle Skills";
    }
    this.page = i;
    window.scrollTo(0, 0);
  }

  get learned() {
    return skills.filter((s) => this.done(s));
  }
  done(s: Skill) {
    return this.data.done.includes(s.id);
  }
  count(items: Skill[]) {
    return items.filter((s) => this.done(s)).length;
  }
  get next() {
    return skills.find((s) => this.ready(s)) ?? this.due[0] ?? skills[0];
  }
  allowed(s: Skill) {
    return !s.requires || this.data.records[s.requires.id] >= s.requires.record;
  }
  get prerequisite() {
    return skills.find((s) => s.id === this.selected.requires?.id);
  }
  skills = skills;
  selected = skills[0];
  learnedNow = false;
  note = "";
  feeling = "";
  record: number | null = null;
  get unit() {
    return this.selected.unit;
  }
  drafts = new Map<number, string>();
  editNote(value: string) {
    this.saved = false;
    if (this.phase) {
      this.hold();
      this.checkpoint();
      return;
    }
    if (value) this.drafts.set(this.selected.id, value);
    else this.drafts.delete(this.selected.id);
  }
  safeVideo: any;
  prepare(s: Skill) {
    this.saved = this.celebrate = false;
    this.selected = s;
    this.learnedNow = this.done(s);
    this.note = this.drafts.get(s.id) ?? "";
    this.feeling = "";
    this.record = null;
    this.safeVideo = null;
    if (s.url?.includes("youtube.com/")) {
      const u = new URL(s.url);
      const start = parseInt(u.searchParams.get("t") || "0", 10);
      this.safeVideo = this.sanitizer.bypassSecurityTrustResourceUrl(
        "https://www.youtube-nocookie.com/embed/" +
          (u.searchParams.get("v") ||
            (u.pathname.includes("shorts")
              ? u.pathname.split("/").pop()
              : "videoseries?list=" + u.searchParams.get("list"))) +
          (start > 0 ? "?start=" + start : ""),
      );
    }
  }
  mapMode = false;
  selectNode(s: Skill) {
    if (this.selected !== s) this.prepare(s);
    this.query = "";
    this.filter = "Alle Skills";
    this.open = [s.level];
    requestAnimationFrame(() => {
      const list = document.querySelector(".catalogList"),
        item = list?.querySelector(".current");
      if (list && item)
        list.scrollTop +=
          item.getBoundingClientRect().top -
          list.getBoundingClientRect().top -
          list.clientHeight / 2 +
          24;
    });
  }
  detail(s: Skill) {
    this.prepare(s);
    if (matchMedia("(max-width: 639px)").matches)
      requestAnimationFrame(() =>
        document
          .querySelector(".skillpanel")
          ?.scrollIntoView({ block: "start" }),
      );
  }
  save() {
    localStorage.setItem(this.storageKey, JSON.stringify(this.data));
    this.sync();
  }
  log(name: string, text: string, seconds = 0, session = 0) {
    this.data.log.unshift({
      date: new Date().toLocaleString("de-DE"),
      name,
      text,
      seconds,
      session,
    });
  }
  restSeconds = this.preferredRest();
  preferredRest() {
    const n = Number(localStorage.getItem(this.storageKey + ":rest"));
    return [5, 15, 30, 45, 60, 90, 120].includes(n) ? n : 30;
  }
  rememberRest(n: number) {
    localStorage.setItem(this.storageKey + ":rest", String(n));
  }

  restLeft = 0;
  rounds: number | null = null;
  editing = false;
  get current() {
    return this.blocks[this.index];
  }
  get combo() {
    return this.phase ? this.current?.combo : undefined;
  }
  get prTime() {
    const b = this.current;
    return b?.prSkill && this.done(b.prSkill) ? b.prSeconds ?? 0 : 0;
  }
  get mixedResult() {
    return this.phase === "feedback" && this.remaining < this.prTime
      ? this.current.prSkill : undefined;
  }
  get beforePR() {
    return this.phase === "practice" && this.prTime > 0 && this.remaining > this.prTime;
  }
  get segmentLeft() {
    return this.remaining - (this.beforePR ? this.prTime : 0);
  }
  get segmentTime() {
    return this.beforePR ? this.current.time - this.prTime : this.prTime || this.current.time;
  }
  get challenge() {
    return !!this.phase && (this.current?.kind === "challenge" || (this.phase === "practice" && this.prTime > 0 && !this.beforePR));
  }
  get lastBlock() {
    return this.index + 1 === this.blocks.length;
  }
  get invalidResult() {
    const n = this.combo ? this.rounds : this.record;
    return (
      n !== null &&
      (!Number.isSafeInteger(n) ||
        n <
          (this.combo
            ? 0
            : this.challenge || this.mixedResult
              ? 1
              : (this.data.records[this.selected.id] ?? 0) + 1))
    );
  }
  get bestRounds() {
    const ids = this.combo?.map((s) => s.id).join(",");
    if (!ids) return 0;
    return this.data.log.reduce(
      (n, e) =>
        e.comboIds?.join(",") === ids && e.seconds === this.current.time
          ? Math.max(n, e.rounds ?? 0)
          : n,
      0,
    );
  }
  blockName(b: Block<Skill>) {
    return (
      b.combo?.map((s) => this.reps(s) + " × " + s.name).join(" → ") ?? b.s.name
    );
  }
  reps(s: Skill) {
    return s.level > 2 ? 2 : 5;
  }
  hold() {
    if (this.phase === "feedback" && !this.editing) {
      this.editing = true;
      this.checkpoint();
    }
  }
  startRest() {
    const until = Date.now() + this.restLeft * 1000;
    this.interval = window.setInterval(() => {
      const previous = this.restLeft;
      this.restLeft = Math.max(0, Math.ceil((until - Date.now()) / 1000));
      if (!this.restLeft) {
        this.pause();
        if (!this.editing && !this.invalidResult) this.submit();
      } else if (previous !== this.restLeft && this.restLeft % 5 === 0)
        this.checkpoint();
      this.cd.markForCheck();
    }, 200);
  }
  submit() {
    const s = this.selected,
      training = this.phase === "feedback";
    if (this.invalidResult) return;
    if (training) this.pause();
    const lines = [this.feeling, this.note.trim()];
    if (this.combo) {
      const reviews = (this.data.reviews ??= {});
      for (const move of this.combo)
        if (this.done(move))
          reviews[move.id] = grade(reviews[move.id], this.feeling);
      this.log(
        "Kombi · " + this.blockName(this.current),
        lines.filter(Boolean).join(" · ") || "Geübt",
        this.elapsed,
        this.session,
      );
      this.data.log[0].comboIds = this.combo.map((move) => move.id);
      if (this.rounds !== null) this.data.log[0].rounds = this.rounds;
      this.save();
      this.practiced += this.elapsed;
      this.advance();
      return;
    }
    const pr = this.mixedResult;
    const prElapsed = pr ? this.prTime - this.remaining : 0;
    if (
      this.challenge &&
      this.record &&
      this.record <= (this.data.records[s.id] ?? 0)
    )
      lines.push("Versuch: " + this.record + " " + s.unit);
    if (training) {
      const reviews = (this.data.reviews ??= {});
      if (this.learnedNow) reviews[s.id] = grade(reviews[s.id], this.feeling);
      else delete reviews[s.id];
    }
    if (this.learnedNow && !this.done(s)) {
      this.data.done = [...this.data.done, s.id];
      lines.push("Ziel erreicht");
    }
    if (!this.learnedNow && this.done(s)) {
      this.data.done = this.data.done.filter((id) => id !== s.id);
      lines.push("Wieder in Übung");
    }
    if (
      !pr &&
      this.learnedNow &&
      this.record &&
      this.record > (this.data.records[s.id] || 0) &&
      Number.isInteger(this.record)
    ) {
      this.data.records[s.id] = this.record;
      lines.push("Rekord: " + this.record + " " + this.unit);
    }
    if (this.challenge) lines.unshift("Rekordversuch");
    if (training || lines.some(Boolean))
      this.log(
        s.name,
        lines.filter(Boolean).join(" · ") || "Geübt",
        training ? this.elapsed - prElapsed : 0,
        training ? this.session : 0,
      );
    if (pr) {
      const reviews = (this.data.reviews ??= {});
      reviews[pr.id] = grade(reviews[pr.id], "");
      const best = this.record && this.record > (this.data.records[pr.id] ?? 0);
      if (best && this.record) this.data.records[pr.id] = this.record;
      const result = this.record ? (best ? "Rekord: " : "Versuch: ") + this.record + " " + pr.unit : "Rekordversuch";
      this.log(pr.name, result, prElapsed, this.session);
    }
    this.save();
    this.saved = true;
    if (!training) this.drafts.delete(s.id);
    this.note = "";
    this.record = null;
    if (training) {
      this.practiced += this.elapsed;
      this.advance();
    }
  }
  skipped = 0;
  advance() {
    if (++this.index === this.blocks.length) {
      this.page = 2;
      this.phase = "complete";
      this.clearSession();
      window.scrollTo(0, 0);
    } else this.begin();
  }
  skip() {
    this.pause();
    this.skipped++;
    this.advance();
  }
  get summary() {
    return this.data.log.filter((e) => e.session === this.session);
  }
  get sessionSkills() {
    return [...new Set(this.summary.map((e) => e.name))];
  }
  get remainingTotal() {
    return (
      this.blocks.slice(this.index + 1).reduce((n, b) => n + b.time, 0) +
      (this.phase === "practice" ? this.remaining : 0)
    );
  }
  get sessionKey() {
    return this.storageKey + ":active";
  }
  recovery = this.readSession();
  readSession(): Checkpoint | null {
    try {
      const data: Checkpoint = JSON.parse(
        localStorage.getItem(this.sessionKey) ?? "null",
      );
      if (
        !data?.blocks?.[data.index] ||
        !data.blocks.every((b) => skills.some((s) => s.id === b.id)) ||
        !["practice", "feedback"].includes(data.phase)
      )
        return null;
      return data;
    } catch {
      return null;
    }
  }
  @HostListener("window:pagehide")
  checkpoint() {
    if (this.phase !== "practice" && this.phase !== "feedback") return;
    const c: Checkpoint = {
      blocks: this.blocks.map((b) => ({
        id: b.s.id,
        label: b.label,
        kind: b.kind,
        prId: b.prSkill?.id,
        prSeconds: b.prSeconds,
        comboIds: b.combo?.map((s) => s.id),
        time: b.time,
      })),
      session: this.session,
      index: this.index,
      skipped: this.skipped,
      restSeconds: this.restSeconds,
      restLeft: this.restLeft,
      rounds: this.rounds,
      editing: this.editing,
      practiced: this.practiced,
      remaining: this.remaining,
      phase: this.phase,
      duration: this.duration,
      focus: this.focus,
      goal: this.goal,
      feeling: this.feeling,
      learnedNow: this.learnedNow,
      note: this.note,
      record: this.record,
    };
    localStorage.setItem(this.sessionKey, JSON.stringify(c));
  }
  clearSession() {
    this.recovery = null;
    localStorage.removeItem(this.sessionKey);
  }
  park() {
    this.pause();
    this.checkpoint();
    this.recovery = this.readSession();
    this.phase = "";
    this.navigate(0);
    window.scrollTo(0, 0);
  }
  continueTraining() {
    const c = this.recovery;
    if (!c) return;
    this.plan(c.focus, c.goal);
    this.phase = c.phase;
    this.handsFree = false;
    this.estimate = 0;
    this.session = c.session;
    this.index = c.index;
    this.skipped = c.skipped;
    this.restSeconds = c.restSeconds ?? 30;
    this.restLeft = c.restLeft ?? 0;
    this.rounds = c.rounds ?? null;
    this.editing = c.editing ?? true;
    this.duration = c.duration;
    this.focus = c.focus;
    this.practiced = c.practiced;
    this.blocks = c.blocks.map((b) => ({
      s: skills.find((s) => s.id === b.id)!,
      time: b.time,
      label: b.label,
      kind: b.kind ?? "focus",
      prSkill: skills.find((s) => s.id === b.prId),
      prSeconds: b.prSeconds,
      combo: b.comboIds?.map((id) => skills.find((s) => s.id === id)!),
    }));
    const block = this.blocks[this.index];
    this.remaining = c.remaining;
    this.prepare(c.phase === "practice" && this.prTime && !this.beforePR ? block.prSkill! : block.s);
    this.elapsed = block.time - c.remaining;
    this.note = c.note;
    this.feeling = c.feeling;
    this.record = c.record;
    if (c.phase === "feedback") this.learnedNow = c.learnedNow;
    this.recovery = null;
    if (this.phase === "feedback" && this.restLeft > 0) this.startRest();
    window.scrollTo(0, 0);
  }
  @HostListener("window:keydown.space", ["$event"])
  togglePause(e: Event) {
    if (
      this.phase !== "practice" ||
      !(e.target === document.body) ||
      (e as KeyboardEvent).repeat
    )
      return;
    e.preventDefault();
    this.interval ? this.pause() : this.resume();
  }
  duration = 15;
  goal: Goal = "learn";
  goals: { id: Goal; icon: string; title: string; text: string }[] = [
    {
      id: "learn",
      icon: "pi-sparkles",
      title: "Neues lernen",
      text: "Die leichtesten offenen Skills üben und Bekanntes wiederholen.",
    },
    {
      id: "review",
      icon: "pi-refresh",
      title: "Gelerntes festigen",
      text: "Gelernte Skills wiederholen. Fällige und unsichere zuerst.",
    },
    {
      id: "basic",
      icon: "pi-bolt",
      title: "Grundlagen",
      text: "Rhythmus, Fußarbeit und Seilführung im Wechsel trainieren.",
    },
  ];
  focus: number | null = null;
  blocks: Block<Skill>[] = [];
  get newMoves() {
    return [
      ...new Set(
        this.blocks.filter((b) => !this.done(b.s)).map((b) => b.s.name),
      ),
    ];
  }
  get mix() {
    const total = this.duration * 60;
    const warm = this.blocks
      .filter((b) => b.kind === "warm")
      .reduce((n, b) => n + b.time, 0);
    const fresh = this.blocks
      .filter((b) => b.kind !== "warm" && !this.done(b.s))
      .reduce((sum, b) => sum + b.time, 0);
    return [
      { name: "Aufwärmen", time: warm, color: "#f3b354" },
      { name: "Neu", time: fresh, color: "#7047ef" },
      { name: "Gelernt", time: total - warm - fresh, color: "#1aa487" },
    ].filter((v) => v.time > 0);
  }
  plan(id: number | null = null, goal?: Goal) {
    this.dance = false;
    this.page = 1;
    window.scrollTo(0, 0);
    this.chooseGoal(
      goal ?? (id !== null && this.data.done.includes(id) ? "review" : "learn"),
      id,
    );
  }
  chooseGoal(goal: Goal, id: number | null = null) {
    this.goal = goal;
    this.focus = id;
    this.options = skills
      .filter((s) => (goal === "review" ? this.done(s) : !this.done(s)))
      .map((s) => ({ name: s.name, id: s.id, disabled: !this.allowed(s) }));
    this.build();
  }
  get valid() {
    return (
      Number.isInteger(this.duration) &&
      this.duration >= 3 &&
      this.duration <= 90
    );
  }
  build() {
    this.blocks = makePlan(skills, {
      duration: this.duration,
      goal: this.goal,
      done: this.data.done,
      due: this.due.map((s) => s.id),
      focus: this.focus,
      records: this.data.records,
      reviews: this.data.reviews,
    });
  }
  phase: "" | "practice" | "feedback" | "complete" = "";
  practiced = 0;
  index = 0;
  session = 0;
  elapsed = 0;
  remaining = 0;
  end = 0;
  interval = 0;
  @ViewChild(Counter) counter?: Counter;
  handsFree = false;
  estimate = 0;
  get canSuggest() {
    const skill = this.mixedResult ?? this.selected;
    return !this.combo && (this.mixedResult || this.learnedNow) &&
      [0, 27, 3, 4, 28, 29, 30].includes(skill.id) &&
      skill.unit === "Wiederholungen" &&
      (this.mixedResult || this.challenge || this.estimate > (this.data.records[skill.id] ?? 0));
  }
  useEstimate() {
    this.hold();
    this.record = this.estimate;
    this.checkpoint();
  }
  clock(n: number) {
    return [Math.floor(n / 60), n % 60]
      .map((v) => String(v).padStart(2, "0"))
      .join(":");
  }
  start() {
    if (!this.blocks.length) return;
    if (
      this.recovery &&
      !confirm(
        "Pausiertes Training durch diesen Plan ersetzen? Gespeicherte Einträge bleiben erhalten.",
      )
    )
      return;
    this.recovery = null;
    this.skipped = 0;
    this.practiced = 0;
    this.index = 0;
    this.session = Date.now();
    this.handsFree = false;
    this.begin();
  }
  begin() {
    this.counter?.reset();
    this.estimate = 0;
    const b = this.blocks[this.index];
    this.prepare(b.s);
    this.note = "";
    this.editing = false;
    this.rounds = null;
    this.restLeft = 0;
    this.remaining = b.time;
    this.phase = "practice";
    window.scrollTo(0, 0);
    this.checkpoint();
    this.resume();
  }
  resume() {
    this.end = Date.now() + this.remaining * 1000;
    this.interval = window.setInterval(() => {
      const previous = this.remaining;
      this.remaining = Math.max(0, Math.ceil((this.end - Date.now()) / 1000));
      if (previous > this.prTime && this.remaining <= this.prTime && this.prTime) {
        this.counter?.reset();
        this.estimate = 0;
        this.prepare(this.current.prSkill!);
        this.checkpoint();
      }
      if (!this.remaining) this.finish();
      else if (previous !== this.remaining && this.remaining % 5 === 0)
        this.checkpoint();
      this.cd.markForCheck();
    }, 200);
  }
  pause() {
    clearInterval(this.interval);
    this.interval = 0;
    this.checkpoint();
  }
  finish() {
    this.pause();
    this.elapsed = this.blocks[this.index].time - this.remaining;
    if (this.selected !== this.current.s) {
      this.prepare(this.current.s);
      this.note = "";
    }
    this.phase = "feedback";
    this.feeling = "";
    this.restLeft = this.lastBlock ? 0 : this.restSeconds;
    if (this.restLeft) this.startRest();
    this.checkpoint();
    window.scrollTo(0, 0);
  }
  stop() {
    if (confirm("Training beenden? Gespeichertes Feedback bleibt erhalten.")) {
      this.pause();
      this.clearSession();
      this.phase = "";
      window.scrollTo(0, 0);
    }
  }

  status = "Lokal gespeichert";
  drive?: Awaited<ReturnType<typeof connect>>;
  queue = Promise.resolve();
  async login() {
    if (!this.profile) return;
    this.busy = true;
    try {
      const drive = await connect(this.profile.sub),
        remote = await drive.read();
      if (this.page !== 3) return;
      if (remote) {
        if (
          !Array.isArray(remote.done) ||
          !remote.log ||
          !remote.dances ||
          !remote.records
        )
          throw Error();
        if (JSON.stringify(remote) !== JSON.stringify(this.data)) {
          if (
            confirm(
              "Google Drive laden und lokalen Stand ersetzen? Abbrechen für weitere Optionen.",
            )
          ) {
            this.data = parseBackup(remote);
            this.clearSession();
            this.resetView();
          } else if (
            !confirm(
              "Den Stand in Google Drive mit deinen lokalen Daten überschreiben? Abbrechen beendet die Verbindung.",
            )
          )
            return;
        }
      } else if (!confirm("Lokalen Stand in diesem Google-Konto speichern?"))
        return;
      this.drive = drive;
      this.save();
    } catch {
      this.status = "Verbindung fehlgeschlagen";
    } finally {
      this.busy = false;
      this.cd.markForCheck();
    }
    this.cd.markForCheck();
  }
  sync() {
    const drive = this.drive;
    if (!drive) return;
    this.status = "Speichert …";
    this.queue = this.queue.then(async () => {
      if (this.drive !== drive) return;
      try {
        await drive.write(this.data);
        if (this.drive !== drive) return;
        this.status = "In Google Drive gespeichert";
      } catch {
        if (this.drive !== drive) return;
        this.status = "Nur lokal gespeichert · erneut verbinden";
        this.drive = undefined;
      }
      this.cd.markForCheck();
    });
  }
  disconnect() {
    this.drive = undefined;
    this.status = "Lokal gespeichert";
  }
}
bootstrapApplication(App, {
  providers: [
    provideZonelessChangeDetection(),
    provideAnimationsAsync(),
    providePrimeNG({
      theme: { preset: Aura, options: { darkModeSelector: false } },
    }),
  ],
});
