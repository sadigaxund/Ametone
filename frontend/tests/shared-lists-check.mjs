// Shared lists in the page (spec SHR-14, SHR-16, SHR-25 to SHR-29), at computer and phone width: the + on Shared and
// its chooser, Keep Up to Date with its mark, what such a list does not offer, Edit, your own link, the guest's page.
// Usage: npm run build && node frontend/tests/shared-lists-check.mjs [folder for screenshots]   (starts its own server)
import { execFileSync } from "node:child_process";
import path from "node:path";
import { loadPlaywright, newContext, reporter, sleep, startBackend, tone } from "./guard-lib.mjs";

const shots = process.argv[2];
const { chromium } = await loadPlaywright();
const { check, finish } = reporter();
const s = await startBackend("shared");
process.on("uncaughtException", (e) => { console.error(String(e).slice(0, 1200)); void s.stop().then(() => process.exit(1)); });
const mp3 = path.join(s.dir, "a.mp3");
tone(mp3, 3);
for (const [id, title, artist] of [["t1", "Neon Rain", "Low Tide"], ["t2", "Last Exit", "Vera Lund"], ["t3", "Glass City", "Vera Lund"], ["t4", "Harbour", "Low Tide"]]) await s.upload({ id, title, artist, audio: mp3 });
const items = await s.items();
const T = Object.fromEntries(items.map((it) => [it.title, it]));
for (const t of ["Neon Rain", "Glass City"]) await s.api("PATCH", `/library/${T[t].id}`, { custom_tags: [{ key: "Mood", value: "Calm" }] });
const pl = (await s.api("POST", "/playlists", { name: "Night Drive With a Rather Long Name Indeed" })).id;
await s.api("POST", `/playlists/${pl}/tracks`, { track_id: T["Neon Rain"].track_id });
const shares = async () => (await s.api("GET", "/shares")).shares;

const browser = await chromium.launch({ args: ["--mute-audio"] });
for (const [label, viewport] of [["computer", { width: 1280, height: 860 }], ["phone", { width: 390, height: 844 }], ["narrow phone", { width: 320, height: 700 }]]) {
  for (const x of await shares()) await fetch(`${s.base}/shares/${x.token}`, { method: "DELETE" });
  const phone = label !== "computer";
  const ctx = await newContext(browser, { viewport, hasTouch: phone });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.setDefaultTimeout(8000);
  const ok = (c, m) => check(c, `${label}: ${m}`);
  const shot = (n) => shots && page.screenshot({ path: path.join(shots, `${label.replace(" ", "-")}-${n}.png`) });
  const nav = page.locator("nav[aria-label='Library sources']");
  const sources = async () => { if (!phone) return nav.waitFor(); const b = page.locator(".sources-toggle button").first(); await b.waitFor(); if (await b.getAttribute("aria-expanded") !== "true") await b.click(); await sleep(400); };
  const dialog = page.getByRole("dialog");
  await page.goto(`${s.base}/#/library`);
  await sources();

  await nav.getByRole("button", { name: "New Shared List" }).click();
  await dialog.getByText("Pick Tracks").waitFor();
  await sleep(300);
  await shot("1-chooser");
  ok(await dialog.getByText("Night Drive With").count() === 1 && await dialog.getByText("Favorites").count() === 1, "the chooser lists Pick Tracks, Favorites and the playlists");
  await dialog.getByText("Mood", { exact: true }).click();
  ok(await dialog.getByText("Calm", { exact: true }).count() === 1, "a custom key that is no tab in Browse is here");
  await dialog.getByText("Artists", { exact: true }).click();
  await dialog.getByText("Vera Lund").waitFor();
  await sleep(300);
  const rows = await dialog.locator("button:has-text('Vera Lund'), button:has-text('Low Tide')").evaluateAll((b) => b.map((x) => x.getBoundingClientRect()).map((r) => [r.top, r.bottom]));
  ok(rows.length >= 2 && rows[1][0] >= rows[0][1] - 0.5, `rows do not overlap (${JSON.stringify(rows)})`);
  await dialog.getByRole("textbox", { name: "Search everything" }).fill("ca");
  await dialog.getByText("Calm", { exact: true }).waitFor();
  ok(await dialog.getByText("Vera Lund").count() === 0, "the search looks through everything");
  await dialog.getByRole("textbox", { name: "Search everything" }).fill("vera");
  await dialog.getByText("Vera Lund").click();
  await dialog.getByText("Share “Vera Lund”").waitFor();
  await shot("2-share");
  await dialog.getByRole("button", { name: "Back" }).click();
  ok(await dialog.getByRole("textbox", { name: "Search everything" }).inputValue() === "vera", "Back returns to the chooser as it was");
  await dialog.getByText("Vera Lund").click();
  await dialog.getByRole("switch", { name: "Keep Up to Date" }).click();
  await dialog.getByRole("button", { name: /Display/ }).click();
  const box = await dialog.locator(".aspect-video").boundingBox(), body = await dialog.boundingBox();
  ok(Math.abs(box.width / box.height - 16 / 9) < 0.03 && box.width > body.width * 0.8, `the preview is wide (${Math.round(box.width)} of ${Math.round(body.width)})`);
  await dialog.getByRole("button", { name: "More" }).click();
  ok(await dialog.getByRole("slider", { name: "Reaction" }).count() === 1, "More shows the look's own rows");
  await dialog.getByRole("slider", { name: "Reaction" }).focus();
  await page.keyboard.press("Home");
  await dialog.getByRole("slider", { name: "Reaction" }).scrollIntoViewIfNeeded();
  await shot("3-display");
  if (shots) {
    // A tall picture, its top in the middle: what the preview shows of it.
    const png = path.join(s.dir, "tall.png");
    execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-f", "lavfi", "-i", "testsrc=size=600x900", "-frames:v", "1", png]);
    await dialog.getByRole("combobox", { name: "Background" }).click();
    await page.getByRole("option", { name: "Picture" }).click();
    await dialog.locator("input[type=file]").setInputFiles(png);
    await dialog.getByRole("button", { name: "More" }).click();
    await dialog.getByRole("slider", { name: "Top to Bottom" }).focus();
    await page.keyboard.press("Home");
    await shot("3b-picture-top");
    await dialog.getByText("Whole Image").click();
    await dialog.locator(".aspect-video").scrollIntoViewIfNeeded();
    await shot("3c-picture-whole");
    await dialog.getByRole("combobox", { name: "Background" }).click();
    await page.getByRole("option", { name: "Fog" }).click();
  }
  await dialog.getByRole("button", { name: "Create Link" }).click();
  await dialog.getByRole("button", { name: "Done" }).click();
  const made = (await shares())[0];
  ok(made.follow && made.track_ids.length === 2, "the link keeps up to date");
  ok(made.bg.reaction?.fog === 0, "the look's setting is stored on the link");

  await sources();
  const entry = nav.locator("div", { hasText: "Vera Lund" }).last();
  await nav.getByRole("img", { name: "Keeps up to date" }).waitFor();
  ok(true, "the sidebar shows the mark");
  await entry.click();
  const head = page.locator("header", { has: page.getByRole("heading", { name: "Vera Lund" }) });
  await head.waitFor();
  await sleep(400);
  await shot("4-list");
  ok(await head.getByRole("img", { name: "Keeps up to date" }).count() === 1, "the header shows the mark");
  ok(await page.getByRole("button", { name: "Add Tracks" }).count() === 0, "no Add Tracks");
  await page.getByRole("button", { name: /Last Exit/ }).first().click({ button: "right" });
  await page.getByRole("menuitem", { name: "Add to Queue" }).waitFor();
  ok(await page.getByRole("menuitem", { name: "Remove" }).count() === 0, "no Remove on its rows");
  await page.keyboard.press("Escape");
  if (!phone) {
    await s.api("PATCH", `/library/${T.Harbour.id}`, { artists: ["Vera Lund"] });
    await page.goto(`${s.base}/#/library`);
    await page.reload();
    await nav.getByText("Vera Lund").click();
    await page.getByText("Harbour").waitFor();
    ok(true, "a track given to the artist shows up");
    await s.api("PATCH", `/library/${T.Harbour.id}`, { artists: ["Low Tide"] });
  }

  // A long name never runs under the mark.
  const long = await s.api("POST", "/shares", { kind: "playlist", ref: pl, title: "x", duration: "24h", follow: true });
  await page.goto(`${s.base}/#/library/shared/${long.token}`);
  await page.reload();
  const title = page.getByRole("heading", { name: /Night Drive With/ });
  await title.waitFor();
  await sleep(300);
  const [tb, mb] = [await title.boundingBox(), await page.locator("header").getByRole("img", { name: "Keeps up to date" }).boundingBox()];
  ok(tb.x + tb.width <= mb.x, `the name stays clear of the mark (${Math.round(tb.x + tb.width)} / ${Math.round(mb.x)})`);
  ok((await page.locator("nav[aria-label=Breadcrumb] .truncate").evaluateAll((e) => e.filter((x) => x.scrollWidth > x.clientWidth).length)) === 0, "the breadcrumb is not cut");
  await shot("5-long-name");

  // Edit: the name is the source's while it keeps up, yours once switched off.
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  const name = dialog.getByRole("textbox", { name: "Name" });
  ok(await name.isDisabled(), "the name waits while it keeps up to date");
  await shot("6-edit");
  await dialog.getByRole("switch", { name: "Keep Up to Date" }).click();
  await name.fill("My Own Name");
  await dialog.getByRole("button", { name: "Save" }).click();
  await page.getByRole("heading", { name: "My Own Name" }).waitFor();
  ok(await page.getByRole("button", { name: "Add Tracks" }).count() === 1, "switched off: a plain list with Add Tracks");

  // Pick Tracks.
  await sources();
  await nav.getByRole("button", { name: "New Shared List" }).click();
  await dialog.getByText("Pick Tracks").click();
  await dialog.getByText("Harbour").click();
  await dialog.getByText("Last Exit").click();
  await shot("7-pick");
  await dialog.getByRole("button", { name: "Next" }).click();
  ok(await dialog.getByRole("switch", { name: "Keep Up to Date" }).count() === 0, "picked tracks have nothing to keep up with");
  await dialog.getByRole("textbox", { name: "Name" }).fill("Two Songs");
  await shot("8-picked-share");
  await dialog.getByRole("button", { name: "Create Link" }).click();
  await dialog.getByRole("button", { name: "Done" }).click();
  const two = (await shares()).find((x) => x.title === "Two Songs");
  ok(two?.kind === "tracks" && two.track_ids.join() === [T.Harbour, T["Last Exit"]].map((t) => t.track_id).join(), "in the order they were picked");

  // Your own link opens your own list and counts nothing.
  await page.goto(`${s.base}/#/library/link/${encodeURIComponent(`${s.base}/share/${two.token}/`)}`);
  await page.waitForURL(new RegExp(`library/shared/${two.token}`));
  await sleep(500);
  ok((await shares()).find((x) => x.token === two.token).opens === 0, "your own link opens your own list, without a visit");
  ok(errors.length === 0, `no errors (${errors.join(" | ")})`);

  // Also one the page has not heard of yet (made on another device).
  const later = await s.api("POST", "/shares", { kind: "favorites", ref: "", title: "Made Elsewhere", duration: "once" });
  await page.goto(`${s.base}/#/library/link/${encodeURIComponent(`${s.base}/share/${later.token}/`)}`);
  await page.waitForURL(new RegExp(`library/shared/${later.token}`));
  ok((await shares()).find((x) => x.token === later.token).opens === 0, "also one made on another device meanwhile");

  // The guest's page.
  const guest = await newContext(browser, { viewport, hasTouch: phone, ...(phone ? { userAgent: "Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 Chrome/130 Mobile Safari/537.36" } : {}) });
  const g = await guest.newPage();
  await g.goto(`${s.base}/share/${made.token}/`);
  await g.getByRole("heading", { name: "Vera Lund" }).waitFor();
  await sleep(400);
  if (shots) await g.screenshot({ path: path.join(shots, `${label.replace(" ", "-")}-9-guest.png`) });
  ok(await g.getByRole("img", { name: "Keeps up to date" }).count() === 1, "a guest sees the mark");
  const open = g.getByRole("button", { name: "Open in App" });
  ok(await open.count() === (phone ? 1 : 0), "Open in App only in an Android browser");
  if (phone) {
    const b = await open.boundingBox();
    ok(b.y + b.height < 60 && b.x + b.width <= viewport.width - 8 && b.x > viewport.width / 2, "in the header, at its right end");
  }
  ok(await g.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "nothing wider than the screen");
  await guest.close();
  await ctx.close();
}
await browser.close();
finish(s.stop);
