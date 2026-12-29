import assert from "node:assert/strict";
import { once } from "node:events";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { chromium } from "playwright-core";

const server = createServer(async (req, res) => {
  const file =
    new URL(req.url, "http://localhost").pathname.slice(1) || "index.html";
  try {
    if (!/^[a-zA-Z0-9._/-]+$/.test(file) || file.includes("..")) throw Error();
    const body = await readFile("dist/browser/" + file);
    const types = {
      js: "text/javascript",
      css: "text/css",
      html: "text/html",
      svg: "image/svg+xml",
    };
    res.setHeader(
      "content-type",
      types[file.split(".").pop()] || "application/octet-stream",
    );
    res.end(body);
  } catch {
    res.writeHead(404).end();
  }
});

const browser = await chromium.launch({
  channel: process.env.BROWSER || "msedge",
  args: [
    "--use-fake-device-for-media-stream",
    "--use-fake-ui-for-media-stream",
  ],
});
try {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const errors = [];
  for (const denied of [false, true]) {
    const page = await browser.newPage({
      viewport: denied
        ? { width: 390, height: 844 }
        : { width: 1024, height: 768 },
      hasTouch: true,
    });
    page.setDefaultTimeout(12000);
    page.on("pageerror", (e) => errors.push(e.message));
    await page.route("https://**", (r) => r.abort());
    await page.addInitScript((denied) => {
      window.testTracks = [];
      window.testRequests = 0;
      navigator.mediaDevices.getUserMedia = async (constraints) => {
        window.testRequests++;
        if (denied) throw new DOMException("Test denied", "NotAllowedError");
        if (!constraints.audio || !constraints.video)
          throw Error("Both sensors required");
        // Edge can immediately end fake hardware tracks on machines without
        // audio devices. Use real browser MediaStream tracks from local sources.
        const canvas = document.createElement("canvas");
        canvas.width = 640;
        canvas.height = 480;
        const ctx = canvas.getContext("2d");
        const audio = new AudioContext();
        const destination = audio.createMediaStreamDestination();
        const stream = canvas.captureStream(25);
        stream.addTrack(destination.stream.getAudioTracks()[0]);
        const start = performance.now() + 1800;
        let last = -1;
        const timer = setInterval(() => {
          if (!stream.active) {
            clearInterval(timer);
            audio.close();
            return;
          }
          const elapsed = Math.max(0, performance.now() - start);
          const cycle = Math.floor(elapsed / 520);
          const t = elapsed % 520;
          const lift = t < 320 ? 24 * Math.sin(Math.PI * t / 320) : 0;
          ctx.fillStyle = "black";
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.fillStyle = "white";
          for (const y of [65, 108, 169, 217, 282, 329])
            ctx.fillRect(250, y - lift, 140, 19);
          if (t >= 280 && cycle !== last) {
            last = cycle;
            const tone = audio.createOscillator();
            tone.connect(destination);
            tone.start();
            tone.stop(audio.currentTime + 0.035);
          }
        }, 40);
        window.testTracks.push(...stream.getTracks());
        return stream;
      };
    }, denied);
    await page.goto("http://127.0.0.1:" + server.address().port);
    await page.locator(".hero .p-button").click();
    const button = (name) => page.getByText(name, { exact: true });
    await button("Training starten").click();
    await page.locator(".timer").waitFor();
    assert.equal(await page.evaluate(() => window.testRequests), 0);
    await button("Freihändig zählen").click();
    if (denied) {
      await page
        .getByText(/Kamera oder Mikrofon/i)
        .first()
        .waitFor();
      assert.ok(await page.evaluate(() => window.testRequests > 0));
      const time = await page.locator(".timer").textContent();
      await page.waitForFunction(
        (time) => document.querySelector(".timer")?.textContent !== time,
        time,
        { timeout: 5000 },
      );
      await button("Block abschließen").click();
      await page.getByRole("heading", { name: "Feedback" }).waitFor();
    } else {
      await page.waitForFunction(() => {
        const video = document.querySelector("app-counter video");
        return video?.videoWidth && !video.paused && video.currentTime > 0;
      });
      assert.deepEqual(
        await page.evaluate(() =>
          window.testTracks
            .filter((track) => track.readyState === "live")
            .map((track) => track.kind)
            .sort(),
        ),
        ["audio", "video"],
      );
      await page.waitForFunction(() =>
        Number(document.querySelector(".results div:nth-child(2) b")?.textContent) >= 3);
      await button("Pause").click();
      // Retain references to the original tracks even after the video is removed.
      await page.waitForFunction(() =>
        window.testTracks.every((t) => t.readyState === "ended"),
      );
      await button("Block abschließen").click();
      await page.getByText(/Geschätzte beste Serie/).waitFor();
    }
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await page.close();
  }
  assert.deepEqual(errors, []);
  console.log(
    "Hands-free opt-in, live simulated camera and microphone, pause and denial passed.",
  );
} finally {
  await browser.close();
  server.close();
}
