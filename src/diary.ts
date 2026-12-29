import { Component, computed, input, output, signal } from "@angular/core";
import { InputTextModule } from "primeng/inputtext";

type Entry = {
  name: string;
  date: string;
  text: string;
  seconds: number;
  session: number;
  comboIds?: number[];
  rounds?: number;
};
type Skill = { id: number; name: string; unit: string };
type Group = { session: number; date: string; seconds: number; items: Entry[] };

@Component({
  selector: "app-diary",
  imports: [InputTextModule],
  templateUrl: "./diary.html",
  styleUrl: "./diary.css",
})
export class Diary {
  readonly log = input.required<Entry[]>();
  readonly skills = input.required<Skill[]>();
  readonly records = input.required<Record<number, number>>();
  readonly selectSkill = output<number>();
  readonly logChange = output<Entry[]>();
  readonly pending = signal<Entry | null>(null);
  remove(entry: Entry) {
    if (this.pending() !== entry) return;
    this.pending.set(null);
    this.logChange.emit(this.log().filter((item) => item !== entry));
  }
  readonly query = signal("");
  readonly filter = signal("Alle");
  readonly filters = [
    "Alle",
    "Trainings",
    "Kombis",
    "Einzeleinträge",
    "Rekorde",
    "Gelernte Skills",
  ];
  readonly byName = computed(
    () => new Map(this.skills().map((s) => [s.name, s])),
  );
  readonly byId = computed(() => new Map(this.skills().map((s) => [s.id, s])));
  readonly bests = computed(() =>
    this.skills().filter((s) => this.records()[s.id] > 0),
  );
  readonly sessions = computed(
    () =>
      new Set(
        this.log()
          .map((e) => e.session)
          .filter(Boolean),
      ).size,
  );
  readonly time = computed(() =>
    this.duration(this.log().reduce((n, e) => n + (e.seconds || 0), 0)),
  );
  readonly groups = computed(() => {
    const term = this.query().trim().toLowerCase();
    const groups: Group[] = [];
    const sessions = new Map<number, Group>();
    for (const e of this.log()) {
      if (
        term &&
        ![e.name, e.text, e.date].join(" ").toLowerCase().includes(term) &&
        !e.comboIds?.some((id) =>
          this.byId().get(id)?.name.toLowerCase().includes(term),
        )
      )
        continue;
      switch (this.filter()) {
        case "Kombis":
          if (!e.comboIds?.length) continue;
          break;
        case "Trainings":
          if (!e.session) continue;
          break;
        case "Einzeleinträge":
          if (e.session) continue;
          break;
        case "Rekorde":
          if (!e.text.includes("Rekord:")) continue;
          break;
        case "Gelernte Skills":
          if (!e.text.includes("Ziel erreicht")) continue;
          break;
      }
      let group = sessions.get(e.session);
      if (!group) {
        group = {
          session: e.session,
          date: e.session
            ? new Date(e.session).toLocaleString("de-DE", {
                dateStyle: "medium",
                timeStyle: "short",
              })
            : e.date,
          seconds: 0,
          items: [],
        };
        groups.push(group);
        if (e.session) sessions.set(e.session, group);
      }
      group.seconds += e.seconds || 0;
      group.items.push(e);
    }
    // Entries are saved newest first. Show each training in practice order.
    for (const group of groups) group.items.reverse();
    return groups;
  });
  duration(seconds: number) {
    const minutes = Math.floor(seconds / 60);
    return [
      minutes ? minutes + " Min." : "",
      seconds % 60 || !minutes ? (seconds % 60) + " Sek." : "",
    ]
      .filter(Boolean)
      .join(" ");
  }
}
