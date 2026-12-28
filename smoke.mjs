import { chromium } from "playwright-core";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
const server = createServer(async (req, res) => {
  const file =
    new URL(req.url, "http://localhost").pathname.slice(1) || "index.html";
  try {
    if (!/^[a-zA-Z0-9._/-]+$/.test(file) || file.includes("..")) throw Error();
    const contents = await readFile("dist/browser/" + file);
    res.setHeader(
      "content-type",
      {
        js: "text/javascript",
        css: "text/css",
        svg: "image/svg+xml",
        html: "text/html",
      }[file.split(".").pop()] || "application/octet-stream",
    );
    res.end(contents);
  } catch {
    res.writeHead(404).end();
  }
});
server.listen(0, "127.0.0.1");
const browser = await chromium.launch({
  channel: process.env.BROWSER || "msedge",
});
try {
  const page = await browser.newPage({
    viewport: { width: 1366, height: 900 },
  });
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on("pageerror", (err) => errors.push(err.message));
  await page.route("https://**", (r) => r.abort());
  await page.goto("http://127.0.0.1:" + server.address().port);
  const click = (t) => page.getByText(t, { exact: true }).first().click();
  await page.waitForSelector(".hero");
  await page.screenshot({ path: "dist/home.png" });
  await click("Lernkarte");
  await page.locator(".node[aria-pressed=true]").waitFor();
  assert.equal(await page.locator(".node").count(), 10);
  await page.screenshot({ path: "dist/map.png" });
  await page.getByRole("searchbox").fill("Awesome Annie");
  await page.locator(".skillLink").filter({ hasText: "Awesome Annie" }).click();
  await click("Mein Lernweg");
  await page.locator(".node").filter({ hasText: "Crougar" }).first().waitFor();
  await page.locator(".neighbors").getByText("Toad", { exact: true }).click();
  await page
    .locator(".skillHeader h2")
    .getByText("Toad", { exact: true })
    .waitFor();
  await page.getByRole("button", { name: "Karte einpassen" }).click();
  await page.getByRole("searchbox").fill("Single Bounce");
  await page.locator(".skillLink").first().click();
  await page.getByRole("searchbox").fill("");
  await click("Skill ansehen");
  await page.locator(".skillLink").filter({ hasText: "Single Bounce" }).click();
  await page.getByText(/Erste Wiederholung/).waitFor();
  await page.setViewportSize({ width: 390, height: 844 });
  assert(
    await page.evaluate(() => document.documentElement.scrollWidth <= 390),
  );
  await page.screenshot({ path: "dist/mobile.png" });
  const search = page.getByRole("searchbox");
  await search.fill("Between Leg Stall");
  await page
    .locator(".skillLink")
    .filter({ hasText: "Between Leg Stall" })
    .click();
  await page.locator("iframe[src*='start=796']").waitFor();
  assert.match(await page.locator("iframe").getAttribute("src"), /start=796/);
  assert.equal(await page.locator("[role=dialog]").count(), 0);
  await page.locator(".skillpanel .master").click();
  assert.equal(
    await page.locator(".master").getAttribute("aria-pressed"),
    "true",
  );
  await page.getByText(/Morgen wiederholen/).waitFor();
  await page.locator(".skillpanel .master").click();
  await click("← Alle Skills");
  await search.fill("");
  await click("Training planen");
  const chooser = page.getByRole("group", { name: "Trainingsziel" });
  const selectedGoal = chooser.locator("button[aria-pressed=true] b");
  const blocks = page.locator(".planBlocks .stat");
  const preset = async (minutes) => {
    await click(minutes + " min");
    assert.equal(
      await page.locator(".settings input[type=number]").inputValue(),
      String(minutes),
    );
    const times = await blocks.locator("b").allTextContents();
    const seconds = times.map((time) => {
      const [m, s] = time.trim().split(":").map(Number);
      return 60 * m + s;
    });
    assert.equal(
      seconds.reduce((sum, n) => sum + n, 0),
      minutes * 60,
    );
  };
  assert.equal(await selectedGoal.innerText(), "Neues lernen");
  await preset(15);
  assert.match(
    await page.locator(".targetList").innerText(),
    /Boxer Step.*Alternating Step/,
  );
  await chooser.getByText("Gelerntes festigen", { exact: true }).click();
  assert.equal(await selectedGoal.innerText(), "Gelerntes festigen");
  await preset(10);
  assert(
    (await blocks.allTextContents()).every((text) =>
      text.includes("Single Bounce"),
    ),
  );
  await chooser.getByText("Grundlagen", { exact: true }).click();
  assert.equal(await selectedGoal.innerText(), "Grundlagen");
  await preset(20);
  await blocks.filter({ hasText: "Seilführung" }).first().waitFor();
  await blocks.filter({ hasText: "Fußarbeit" }).first().waitFor();
  assert.equal(await page.locator(".settings p-select").count(), 0);
  await chooser.getByText("Neues lernen", { exact: true }).click();
  await preset(5);
  assert.match(await page.locator(".targetList").innerText(), /Boxer Step/);
  assert.doesNotMatch(
    await page.locator(".targetList").innerText(),
    /Alternating Step/,
  );
  await page.locator("input[type=number]").fill("3");
  await click("Training starten");
  await click("Pause");
  await click("Später weiter");
  await page.reload();
  await click("Training fortsetzen");
  await page.getByText("Weiter", { exact: true }).waitFor();
  assert.equal(await page.locator("[role=dialog]").count(), 0);
  await page.screenshot({ path: "dist/session.png" });
  await click("Block abschließen");
  await click("Okay");
  await page.getByLabel("Trainingsnotiz").fill("Testnotiz");
  await page.reload();
  await click("Training fortsetzen");
  assert.equal(
    await page.getByLabel("Trainingsnotiz").inputValue(),
    "Testnotiz",
  );
  await click("Speichern & weiter");
  await page.waitForSelector("iframe");
  await click("Block abschließen");
  assert.equal(await page.locator(".session input[type=number]").count(), 0);
  await click("Skill abschließen");
  await page.locator(".session input[type=number]").fill("70");
  await click("Speichern & weiter");
  await click("Block abschließen");
  await click("Training abschließen");
  await click("Zum Tagebuch");
  await page.reload();
  await page.getByText(/2 von 128/).waitFor();
  await click("Tagebuch");
  await page.getByText(/70 Sekunden/).waitFor();
  await page.getByLabel("Tagebuch durchsuchen").fill("Testnotiz");
  assert.equal(await page.locator("app-diary .note").count(), 1);
  await page.locator("app-diary .item button").first().click();
  await page
    .locator(".skillHeader h2")
    .filter({ hasText: "Single Bounce" })
    .waitFor();
  await page.evaluate(() => {
    const data = JSON.parse(localStorage.getItem("skillpath-v1"));
    data.done = [0, 1, 2, 3, 4];
    data.reviews = {
      1: { due: 1, last: 0, box: 3 },
      2: { due: 2, last: 1, box: 0 },
      3: { due: 3, last: 2, box: 0 },
      4: { due: 100000, last: 4, box: 1 },
      0: { due: 100000, last: 4, box: 1 },
    };
    localStorage.setItem("skillpath-v1", JSON.stringify(data));
  });
  await page.reload();
  await click("Training");
  await page.locator("input[type=number]").fill("3");
  await page.getByText(/3 Wiederholungen fällig · 2 im Plan/).waitFor();
  await page.locator(".stat").filter({ hasText: "Boxer Step" }).waitFor();
  assert.equal(
    await page.locator(".stat").filter({ hasText: "Side Straddle" }).count(),
    0,
  );
  await page.locator(".stat").filter({ hasText: "High Knee" }).waitFor();
  await click("Roadmap");
  await page.getByLabel("Skills filtern").selectOption({ label: "Fällig" });
  assert.equal(await page.locator(".skillLink").count(), 3);
  await page.getByLabel("Konto").click();
  await page.getByText("Gastprofil").waitFor();
  const file = page.locator("input[type=file]");
  const upload = async (data) =>
    file.setInputFiles({
      name: "test.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(data)),
    });
  await upload({ invalid: true });
  await page.getByText(/Ungültige Sicherung/).waitFor();
  await upload({ done: [0], records: {}, log: [], dances: ["Salsa"] });
  await page.getByText("VORSCHAU").waitFor();
  await click("Fortschritt ersetzen");
  await page.getByText(/wiederhergestellt/).waitFor();
  await click("Roadmap");
  await page.getByLabel("Skills filtern").selectOption({ label: "Startklar" });
  assert.equal(
    await page.locator(".skillLink").filter({ hasText: "High Knee" }).count(),
    0,
  );
  await click("Training");
  await click("5 min");
  await click("Training starten");
  await click("Ohne Wertung überspringen");
  await page.getByText(/BLOCK 2 VON/).waitFor();
  assert.equal(
    await page.evaluate(
      () => JSON.parse(localStorage.getItem("skillpath-v1")).log.length,
    ),
    0,
  );
  assert.deepEqual(errors, []);
  console.log("passed");
} finally {
  await browser.close();
  server.close();
}
