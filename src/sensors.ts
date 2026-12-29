// Estimate the direction of torso motion from short, textured horizontal
// strips. A stationary background gets no vote. Each strip votes at most
// once so a swinging arm cannot dominate the whole picture.
const width = 80;
const height = 160;
function verticalShift(prev: Uint8Array, next: Uint8Array) {
  let distance = 0;
  let votes = 0;
  for (let y = 12; y < 112; y += 10) {
    for (let x = 0; x < width; x += 16) {
      let best = Infinity,
        still = 0,
        shift = 0;
      for (let dy = -5; dy <= 5; dy++) {
        let error = 0;
        for (let row = y; row < y + 10; row++) {
          const end = row * width + x + 16;
          for (let i = end - 16; i < end; i += 2)
            error += Math.abs(prev[i] - next[i + dy * width]);
        }
        if (!dy) still = error;
        if (error < best) {
          best = error;
          shift = dy;
        }
      }
      if (still - best > 80 && best < still * 0.78) {
        distance += shift;
        votes++;
      }
    }
  }
  return votes >= 3 ? distance / votes : 0;
}

function watchMotion(video: HTMLVideoElement, emit: (ms: number) => void) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw Error("Kameraauswertung nicht verfügbar");
  let prev = new Uint8Array(width * height);
  let next = new Uint8Array(prev.length);
  let last = -Infinity,
    rise = 0,
    fall = 0,
    started = 0;
  return (now: number) => {
    if (video.readyState < 2 || now - last < 24) return;
    const w = video.videoWidth,
      h = video.videoHeight;
    if (!w || !h) return;
    const crop = Math.min(w, h * 0.52);
    ctx.drawImage(video, (w - crop) / 2, 0, crop, h, 0, 0, width, height);
    const pixels = ctx.getImageData(0, 0, width, height).data;
    for (let i = 0; i < next.length; i++) {
      const j = i * 4;
      next[i] = (pixels[j] + pixels[j + 1] * 2 + pixels[j + 2]) >> 2;
    }
    const gap = now - last > 160;
    const dy = gap ? 0 : verticalShift(prev, next);
    [prev, next] = [next, prev];
    last = now;
    if (gap || now - started > 480) rise = fall = 0;
    if (dy < -0.5) {
      if (!rise) started = now;
      rise -= dy;
      fall = 0;
    } else if (dy > 0.5 && rise) {
      fall += dy;
      if (rise < 1.5) rise = 0;
      else if (fall >= Math.min(3, rise * 0.55) && now - started >= 60) {
        emit(now);
        rise = fall = 0;
      }
    }
  };
}

function watchImpacts(
  audio: AudioContext,
  stream: MediaStream,
  emit: (ms: number) => void,
) {
  const filter = audio.createBiquadFilter();
  filter.type = "highpass";
  filter.frequency.value = 120;
  const meter = audio.createAnalyser();
  meter.fftSize = 2048;
  // No connection to the speakers and no audio recording.
  audio.createMediaStreamSource(stream).connect(filter).connect(meter);
  const samples = new Float32Array(meter.fftSize);
  let floor = 0,
    last = -Infinity,
    previous = 0;
  const warm = performance.now() + 600;
  return () => {
    const now = performance.now();
    meter.getFloatTimeDomainData(samples);
    let energy = 0;
    for (const sample of samples) energy += sample * sample;
    const level = Math.sqrt(energy / samples.length);
    if (
      now > warm &&
      now - last > 155 &&
      level > Math.max(0.001, floor * 1.8, previous * 1.22)
    ) {
      last = now;
      emit(now);
    }
    // Let sustained noise raise the baseline, but limit the influence of
    // individual loud impacts so the next quiet landing is still detectable.
    floor +=
      now < warm
        ? (level - floor) * 0.18
        : (Math.min(level, floor * 3 + 0.001) - floor) * 0.035;
    previous = level;
  };
}

export class Sensors {
  private cleanup?: () => void;

  async start(
    video: HTMLVideoElement,
    camera: (ms: number) => void,
    sound: (ms: number) => void,
    failed: () => void,
  ): Promise<void> {
    this.stop();
    if (document.hidden) throw Error("Training nicht sichtbar");
    const frame = watchMotion(video, camera);
    const audio = new AudioContext();
    let stream: MediaStream | undefined;
    let animation = 0,
      timer = 0;
    const abort = () => {
      if (this.cleanup !== cleanup) return;
      this.stop();
      failed();
    };
    const visibility = () => {
      if (document.hidden) abort();
    };
    const cleanup = () => {
      cancelAnimationFrame(animation);
      clearInterval(timer);
      window.removeEventListener("pagehide", abort);
      document.removeEventListener("visibilitychange", visibility);
      for (const track of stream?.getTracks() ?? []) {
        track.removeEventListener("ended", abort);
        track.stop();
      }
      if (video.srcObject === stream) video.srcObject = null;
      void audio.close().catch(() => {});
    };
    this.cleanup = cleanup;
    window.addEventListener("pagehide", abort);
    document.addEventListener("visibilitychange", visibility);
    try {
      // Start both requests in the user gesture, including on iPadOS.
      const resume = audio.resume().catch(() => {});
      stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: "user",
          width: { ideal: 640 },
          height: { ideal: 480 },
        },
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
        },
      });
      if (this.cleanup !== cleanup) {
        for (const track of stream.getTracks()) track.stop();
        return;
      }
      for (const track of stream.getTracks())
        track.addEventListener("ended", abort);
      video.muted = true;
      video.playsInline = true;
      video.srcObject = stream;
      // Some mobile browsers suspend audio between automatically started blocks.
      // Release the camera if playback stalls instead of leaving capture open.
      timer = window.setTimeout(abort, 8000);
      await Promise.all([video.play(), resume]);
      clearTimeout(timer);
      if (this.cleanup !== cleanup) return;
      if (audio.state !== "running" || document.hidden)
        throw Error("Kamera oder Mikrofon nicht aktiv");
      const impacts = watchImpacts(audio, stream, sound);
      timer = window.setInterval(impacts, 16);
      const loop = () => {
        if (this.cleanup !== cleanup) return;
        animation = requestAnimationFrame(loop);
        try {
          frame(performance.now());
        } catch {
          abort();
        }
      };
      loop();
    } catch (error) {
      if (this.cleanup !== cleanup) return;
      this.stop();
      throw error;
    }
  }

  stop() {
    const release = this.cleanup;
    this.cleanup = undefined;
    release?.();
  }
}
