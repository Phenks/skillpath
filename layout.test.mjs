import { chromium } from "playwright-core";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { once } from "node:events";
import assert from "node:assert/strict";

const server = createServer(async (req, res) => {
  const file =
    new URL(req.url, "http://localhost").pathname.slice(1) || "index.html";
  try {
    if (!/^[a-zA-Z0-9._/-]+$/.test(file) || file.includes("..")) throw Error();
    const contents = await readFile("dist/browser/" + file);
    const types = {
      js: "text/javascript",
      css: "text/css",
      svg: "image/svg+xml",
      html: "text/html",
    };
    res.setHeader(
      "content-type",
      types[file.split(".").pop()] || "application/octet-stream",
    );
    res.end(contents);
  } catch {
    res.writeHead(404).end();
  }
});

const browser = await chromium.launch({
  channel: process.env.BROWSER || "msedge",
});
const failures = [];
try {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const origin = "http://127.0.0.1:" + server.address().port;
  for (const width of [390, 640, 768, 1024, 1440, 1920]) {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    page.setDefaultTimeout(12000);
    page.on("pageerror", (e) => failures.push(width + "px " + e.message));
    await page.route("**/*", (r) =>
      new URL(r.request().url()).origin === origin ? r.continue() : r.abort(),
    );
    async function check(view, first, second) {
      const a = page.locator(first);
      const b = page.locator(second);
      await Promise.all([a.waitFor(), b.waitFor()]);
      await page.evaluate(() => document.fonts.ready);
      const [left, right] = await Promise.all([
        a.boundingBox(),
        b.boundingBox(),
      ]);
      const tag = width + "px " + view;
      const overflow = await page.evaluate(
        () =>
          document.documentElement.scrollWidth -
          document.documentElement.clientWidth,
      );
      if (overflow > 0) failures.push(tag + " overflow by " + overflow + "px");
      if (width >= 640) {
        const separate =
          left.x + left.width <= right.x + 1 ||
          right.x + right.width <= left.x + 1;
        const overlap =
          Math.min(left.y + left.height, right.y + right.height) -
          Math.max(left.y, right.y);
        if (!separate || overlap <= 0)
          failures.push(tag + " expected two columns");
        if (view === "roadmap" && left.x >= right.x)
          failures.push(tag + " expected rail on left");
      }
      if (width >= 1440) {
        const main = await page.locator("main").boundingBox();
        if (main.width <= width * 0.9)
          failures.push(tag + " main too narrow at " + main.width);
      }
    }
    try {
      await page.goto(origin);
      await check("roadmap", ".rail", ".skillpanel");
      await page.screenshot({
        path: "dist/layout-" + width + ".png",
        animations: "disabled",
      });
      await page.getByText("Lernkarte", { exact: true }).click();
      await page.locator(".node").first().waitFor();
      await check("map", ".rail", ".skillpanel");
      await page.getByText("Tagebuch", { exact: true }).first().click();
      await page.locator("app-diary").waitFor();
      assert(
        await page.evaluate(
          () =>
            document.documentElement.scrollWidth <=
            document.documentElement.clientWidth,
        ),
      );
      await page.getByText("Training", { exact: true }).first().click();
      await check("planner", ".grid > section", ".settings");
      await page.getByRole("button", { name: "Training starten" }).click();
      await check(
        "training",
        ".workout > :first-child",
        ".workout > :last-child",
      );
    } catch (e) {
      failures.push(width + "px " + e.message);
    } finally {
      await page.close();
    }
  }
  assert.deepEqual(failures, []);
  console.log("Responsive layout checks passed at all six widths.");
} finally {
  await browser.close();
  server.close();
}
