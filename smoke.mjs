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
  // A single feedback screen after both exercises, with separate times and PR.
  const mixed = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await mixed.route("https://**", (r) => r.abort());
  await mixed.clock.install();
  await mixed.goto(page.url());
  await mixed.evaluate(() => localStorage.setItem("skillpath-v1", JSON.stringify({
    done: [0], records: {}, log: [], dances: ["Salsa"]
  })));
  await mixed.reload();
  await mixed.locator(".hero .p-button").click();
  await mixed.getByText("5 min", { exact: true }).click();
  await mixed.getByText("Training starten", { exact: true }).click();
  await mixed.locator(".timer").waitFor();
  await mixed.clock.fastForward(181000);
  await mixed.locator(".challenge").waitFor();
  assert.match(await mixed.locator(".session h1").innerText(), /Single Bounce/);
  await mixed.clock.fastForward(120000);
  await mixed.getByLabel(/Single Bounce.*Bester Versuch/).fill("42");
  await mixed.getByText("Training abschließen", { exact: true }).click();
  const result = await mixed.evaluate(() => JSON.parse(localStorage.getItem("skillpath-v1")));
  assert.equal(result.records[0], 42);
  assert.deepEqual(result.log.map(e => e.seconds), [120, 180]);
  assert.deepEqual(result.done, [0]);
  await mixed.close();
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
  const rest = page.getByLabel("Pause zwischen Blöcken");
  const restValues = await rest
    .locator("option")
    .evaluateAll((options) =>
      options.map((o) => Number(o.value.split(":").at(-1))),
    );
  assert.deepEqual(restValues, [5, 15, 30, 45, 60, 90, 120]);
  assert.equal(Number((await rest.inputValue()).split(":").at(-1)), 30);
  const preset = async (minutes) => {
    await click(minutes + " min");
    await page.waitForFunction(
      (minutes) => document.querySelector(".settings input[type=number]")?.value === String(minutes),
      minutes,
    );
    assert.equal(
      await page.locator(".settings input[type=number]").inputValue(),
      String(minutes),
    );
    assert.equal(await blocks.count(), minutes / 5);
    const times = await blocks.locator(":scope > b").allTextContents();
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
  assert.match(await blocks.nth(0).innerText(), /Boxer Step/);
  assert.match(await blocks.nth(1).innerText(), /Single Bounce/);
  assert.match(await blocks.nth(2).innerText(), /Alternating Step/);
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
  assert.match(
    await blocks.first().innerText(),
    /Single Bounce|Rhythmus|Grundlagen/,
  );
  assert.equal(await page.locator(".settings p-select").count(), 0);
  await chooser.getByText("Neues lernen", { exact: true }).click();
  await preset(5);
  assert.match(await blocks.first().innerText(), /Boxer Step/);
  assert.doesNotMatch(await blocks.first().innerText(), /Alternating Step/);
  await preset(15);
  await rest.selectOption({ index: restValues.indexOf(5) });
  await click("Training starten");
  await page.locator(".session h1").filter({ hasText: "Boxer Step" }).waitFor();
  await click("Pause");
  await click("Später weiter");
  await page.reload();
  await click("Training fortsetzen");
  await page.getByText("Weiter", { exact: true }).waitFor();
  assert.equal(await page.locator("[role=dialog]").count(), 0);
  await page.screenshot({ path: "dist/session.png" });
  await click("Block abschließen");
  assert.equal(await page.locator(".session input[type=number]").count(), 0);
  await click("Skill abschließen");
  await page.locator(".session input[type=number]").fill("70");
  await click("Okay");
  await page.getByLabel("Trainingsnotiz").fill("Testnotiz");
  // An edited draft must stay open even after the five-second break expires.
  await page.waitForTimeout(5300);
  assert.equal(
    await page.getByLabel("Trainingsnotiz").inputValue(),
    "Testnotiz",
  );
  await click("Später weiter");
  await page.reload();
  await click("Training fortsetzen");
  assert.equal(
    await page.locator(".session input[type=number]").inputValue(),
    "70",
  );
  assert.equal(
    await page.getByLabel("Trainingsnotiz").inputValue(),
    "Testnotiz",
  );
  await click("Speichern & weiter");
  await page.waitForSelector("iframe");
  await page.getByText(/BLOCK 2 VON 3/).waitFor();
  const beforeRest = Date.now();
  await click("Block abschließen");
  // An untouched break, in contrast, must advance automatically.
  await page.getByText(/BLOCK 3 VON 3/).waitFor();
  assert(Date.now() - beforeRest >= 4900);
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
    .filter({ hasText: "Boxer Step" })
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
  await chooser.getByText("Gelerntes festigen", { exact: true }).click();
  await preset(5);
  await page.getByText(/3 Wiederholungen fällig · 3 im Plan/).waitFor();
  for (const move of ["Boxer Step", "High Knee", "Side Straddle"]) {
    assert((await blocks.first().innerText()).includes(move));
  }
  await click("Roadmap");
  await page.getByLabel("Skills filtern").selectOption({ label: "Fällig" });
  assert.equal(await page.locator(".skillLink").count(), 3);
  await click("Training");
  await chooser.getByText("Gelerntes festigen", { exact: true }).click();
  await preset(15);
  await click("Training starten");
  await page.getByText("Kombi-Loop").waitFor();
  await click("Block abschließen");
  await page.getByLabel("Ganze Runden").fill("12");
  await click("Sehr gut");
  await click("Speichern & weiter");
  await click("Ohne Wertung überspringen");
  await page.locator(".challenge").waitFor();
  await click("Block abschließen");
  await page.getByLabel(/Bester Versuch/).fill("90");
  await click("Training abschließen");
  await click("Zum Tagebuch");
  await page.getByText("12 Runden").waitFor();
  const saved = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("skillpath-v1")),
  );
  assert.equal(saved.log[1].comboIds.length, 3);
  assert.equal(saved.log[1].rounds, 12);
  assert.match(saved.log[0].text, /Rekord: 90/);
  for (const id of saved.log[1].comboIds) assert(saved.reviews[id].due > 3);
  const diary = page.locator("app-diary");
  const comboEntry = diary.locator(".item").filter({ hasText: "12 Runden" });
  const removeEntry = comboEntry.getByLabel("Eintrag löschen", { exact: true });
  const readProfile = () =>
    page.evaluate(() => JSON.parse(localStorage.getItem("skillpath-v1")));
  await removeEntry.click();
  await diary.getByRole("button", { name: "Abbrechen", exact: true }).click();
  await removeEntry.waitFor();
  assert.deepEqual((await readProfile()).log, saved.log);
  await removeEntry.click();
  await diary.getByRole("button", { name: "Endgültig löschen" }).click();
  await comboEntry.waitFor({ state: "detached" });
  await page.reload();
  await click("Tagebuch");
  await diary.locator(".item").first().waitFor();
  assert.equal(await comboEntry.count(), 0);
  const afterDelete = await readProfile();
  assert.deepEqual(afterDelete.log, saved.log.filter((_, i) => i !== 1));
  assert.deepEqual(afterDelete.records, saved.records);
  assert.deepEqual(afterDelete.done, saved.done);
  assert.deepEqual(afterDelete.reviews, saved.reviews);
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
  await preset(10);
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
