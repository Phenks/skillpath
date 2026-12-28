import {
  Component,
  Input,
  Output,
  EventEmitter,
  signal,
  OnChanges,
} from "@angular/core";
import { ButtonModule } from "primeng/button";
import { intervals, type Review } from "./review";
import skills from "./skills.json";

type Data = {
  done: number[];
  records: Record<number, number>;
  reviews?: Record<number, Review>;
  dances: string[];
  log: {
    name: string;
    date: string;
    text: string;
    seconds: number;
    session: number;
    comboIds?: number[];
    rounds?: number;
  }[];
};

const ids = new Set(skills.map((s) => s.id));
function object(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}
function natural(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}
function validKey(key: string) {
  return String(Number(key)) === key && ids.has(Number(key));
}
function label(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

// Older saves have no reviews. Keep their learned skills eligible for review.
export function parseBackup(value: unknown): Data {
  if (!object(value)) throw Error("Dateiformat");
  const { done, dances, log, records, reviews = {} } = value;
  if (
    !Array.isArray(done) ||
    !done.every((id) => ids.has(id)) ||
    new Set(done).size !== done.length
  )
    throw Error("Skills");
  if (
    !Array.isArray(dances) ||
    !dances.length ||
    !dances.every(label) ||
    new Set(dances).size !== dances.length
  )
    throw Error("Tänze");
  if (!Array.isArray(log)) throw Error("Tagebuch");
  const entries = log.map((item) => {
    if (!object(item)) throw Error("Tagebuch");
    const { name, date, text, seconds, session } = item;
    if (
      !label(name) ||
      !label(date) ||
      typeof text !== "string" ||
      !natural(seconds) ||
      !natural(session)
    )
      throw Error("Tagebuch");
    const { comboIds, rounds } = item;
    if (
      comboIds !== undefined &&
      (!Array.isArray(comboIds) ||
        comboIds.length < 2 ||
        comboIds.length > 3 ||
        new Set(comboIds).size !== comboIds.length ||
        !comboIds.every((id) => ids.has(id)))
    )
      throw Error("Kombi");
    if (rounds !== undefined && (!comboIds || !natural(rounds)))
      throw Error("Runden");
    return { name, date, text, seconds, session, comboIds, rounds };
  });
  if (!object(records) || !object(reviews))
    throw Error("Rekorde oder Wiederholungen");
  const scores: Data["records"] = {};
  for (const [key, n] of Object.entries(records)) {
    if (!validKey(key) || !natural(n) || !n) throw Error("Rekorde");
    scores[Number(key)] = n;
  }
  const schedule: Record<number, Review> = {};
  for (const [key, r] of Object.entries(reviews)) {
    if (!validKey(key) || !done.includes(Number(key)) || !object(r))
      throw Error("Wiederholungen");
    const { last, due, box } = r;
    if (
      !natural(last) ||
      !natural(due) ||
      due < last ||
      !natural(box) ||
      box >= intervals.length
    )
      throw Error("Wiederholungen");
    schedule[Number(key)] = { last, due, box };
  }
  return { done, dances, log: entries, records: scores, reviews: schedule };
}

@Component({
  selector: "app-backup",
  standalone: true,
  imports: [ButtonModule],
  template: `
    <h3><i class="pi pi-database"></i> Datensicherung</h3>
    <p>
      Speichere deinen Fortschritt mit Rekorden, Wiederholungen, Tänzen und
      Tagebuch als JSON-Datei.
    </p>
    <div class="buttons">
      <button type="button" pButton (click)="download()">
        <i class="pi pi-download"></i> Sicherung herunterladen
      </button>
      @if(!connected){<input
        #file
        hidden
        type="file"
        accept=".json,application/json"
        (change)="read(file)"
      />
      <button type="button" class="pill" (click)="file.click()">
        <i class="pi pi-upload"></i> Datei auswählen
      </button>}
    </div>
    <div aria-live="polite">
      @if (message()) {
        <p>{{ message() }}</p>
      }
      @if (preview(); as pending) {
        <section>
          <strong>VORSCHAU</strong>
          <h4>{{ pending.name }}</h4>
          <table>
            <thead>
              <tr>
                <th>Fortschritt</th>
                <th>Aktuell</th>
                <th>Datei</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <th>Gelernte Skills</th>
                <td>{{ data.done.length }}</td>
                <td>{{ pending.data.done.length }}</td>
              </tr>
              <tr>
                <th>Rekorde</th>
                <td>{{ count(data) }}</td>
                <td>{{ count(pending.data) }}</td>
              </tr>
              <tr>
                <th>Einträge</th>
                <td>{{ data.log.length }}</td>
                <td>{{ pending.data.log.length }}</td>
              </tr>
              <tr>
                <th>Tänze</th>
                <td>{{ data.dances.length }}</td>
                <td>{{ pending.data.dances.length }}</td>
              </tr>
            </tbody>
          </table>
          <p>
            Die Datei ersetzt deinen lokalen Fortschritt und entfernt ein eventuell pausiertes Training. Dein Google Drive bleibt unverändert. Lade bei Bedarf zuerst eine Sicherung herunter.
          </p>
          <div class="buttons">
            <button type="button" class="pill" (click)="reset()">
              Abbrechen
            </button>
            <button type="button" pButton (click)="apply()">
              Fortschritt ersetzen
            </button>
          </div>
        </section>
      }
    </div>
  `,
  styles: [
    `
      :host {
        display: block;
        margin-top: 24px;
        padding-top: 24px;
        border-top: 1px solid var(--line);
      }
      .buttons {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 8px;
      }
      section {
        margin-top: 16px;
        background: #f7f5ff;
        padding: 16px;
        border-radius: 12px;
      }
      h4 {
        margin: 8px 0;
        overflow-wrap: anywhere;
      }
      table {
        width: 100%;
        border-collapse: collapse;
        font-size: 14px;
      }
      th,
      td {
        text-align: right;
        border-bottom: 1px solid var(--line);
        padding: 8px 2px;
      }
      th:first-child {
        text-align: left;
      }
    `,
  ],
})
export class Backup implements OnChanges {
  @Input({ required: true }) data!: Data;
  @Input() connected=false;
  @Output() restore = new EventEmitter<Data>();
  preview = signal<{ name: string; data: Data } | null>(null);
  message = signal("");
  private revision = 0;
  ngOnChanges() {
    this.reset();
  }
  count(data: Data) {
    return Object.keys(data.records).length;
  }
  reset() {
    this.revision++;
    this.preview.set(null);
    this.message.set("");
  }
  download() {
    const blob = new Blob([JSON.stringify(this.data)], {
      type: "application/json",
    });
    const a = document.createElement("a");
    const url = URL.createObjectURL(blob);
    a.href = url;
    a.download = "skillpath-" + new Date().toISOString().slice(0, 10) + ".json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
  async read(input: HTMLInputElement) {
    const file = input.files?.[0];
    if (!file) return;
    input.value = "";
    this.reset();
    const revision = this.revision;
    this.message.set("Datei wird geprüft …");
    let value: unknown;
    try {
      value = JSON.parse((await file.text()).replace(/^\uFEFF/, ""));
    } catch {
      if (revision === this.revision)
        this.message.set("Die Datei konnte nicht als JSON gelesen werden.");
      return;
    }
    if (revision !== this.revision) return;
    try {
      this.preview.set({ name: file.name, data: parseBackup(value) });
      this.message.set("");
    } catch (error) {
      this.message.set(
        "Ungültige Sicherung. Bitte prüfe den Bereich „" +
          (error instanceof Error ? error.message : "Dateiformat") +
          "“.",
      );
    }
  }
  apply() {
    const pending = this.preview();
    if (!pending) return;
    this.reset();
    this.restore.emit(pending.data);
  }
}
