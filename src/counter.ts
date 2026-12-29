import { Component, ElementRef, input, output, signal, ViewChild, inject, ChangeDetectorRef } from "@angular/core";
import { Sensors } from "./sensors";
import { Streak } from "./streak";

@Component({
  selector: "app-counter",
  templateUrl: "./counter.html",
  styleUrl: "./counter.css",
})
export class Counter {
  readonly enabled = input(false);
  readonly running = input(false);
  readonly enabledChange = output<boolean>();
  readonly measured = output<number>();
  @ViewChild("preview", {static:true}) preview!: ElementRef<HTMLVideoElement>;
  private cd = inject(ChangeDetectorRef);
  private sensors?: Sensors;
  private refresh = 0;
  private lock?: WakeLockSentinel;
  private ready = false;
  private cameraAt = -Infinity;
  private soundAt = -Infinity;
  streak = new Streak();
  cameraPulse = false;
  soundPulse = false;
  status = signal("");
  error = signal("");

  ngAfterViewInit() { this.update(); }
  ngOnChanges() { if (this.preview) this.update(); }
  ngOnDestroy() { this.stop(); }

  reset() {
    this.streak = new Streak();
    this.cameraAt = this.soundAt = -Infinity;
    this.measured.emit(0);
    this.cd.markForCheck();
  }
  toggle() {
    this.error.set("");
    if (this.enabled()) this.stop();
    this.enabledChange.emit(!this.enabled());
  }
  private update() {
    if (!this.enabled() || !this.running()) this.stop();
    else if (!this.sensors) void this.start();
  }
  private stop() {
    this.ready = false;
    const old = this.sensors;
    this.sensors = undefined;
    old?.stop();
    void this.lock?.release().catch(() => {});
    this.lock = undefined;
    clearInterval(this.refresh);
    this.streak.interrupt();
    this.cameraPulse = this.soundPulse = false;
    this.status.set("");
  }
  private async start() {
    const sensors = this.sensors = new Sensors();
    this.status.set("Zugriff wird angefragt …");
    const fail = () => {
      if (sensors !== this.sensors) return;
      this.stop();
      this.error.set("Kamera oder Mikrofon nicht verfügbar. Prüfe die Website-Berechtigungen und schließe andere Kamera-Apps. Du kannst manuell weitertrainieren.");
      this.enabledChange.emit(false);
    };
    try {
      await sensors.start(this.preview.nativeElement, ms => {
        if (this.sensors !== sensors || !this.ready) return;
        this.cameraAt = ms;
        this.streak.camera(ms);
      }, ms => {
        if (this.sensors !== sensors || !this.ready) return;
        this.soundAt = ms;
        this.streak.sound(ms);
      }, fail);
      if (this.sensors !== sensors) return;
      const start = performance.now();
      this.status.set("Kurz still stehen …");
      this.refresh = window.setInterval(() => {
        const now = performance.now();
        if (!this.ready && now - start >= 1200) {
          this.ready = true;
          this.status.set("Live · Schätzung");
        }
        this.cameraPulse = now - this.cameraAt < 260;
        this.soundPulse = now - this.soundAt < 260;
        this.streak.tick(now);
        this.measured.emit(this.streak.best);
        this.cd.markForCheck();
      }, 100);
      if (navigator.wakeLock) {
        const lock = await navigator.wakeLock.request("screen").catch(() => null);
        if (lock && sensors === this.sensors) this.lock = lock;
        else if (lock) void lock.release().catch(() => {});
      }
    } catch { fail(); }
  }
}
