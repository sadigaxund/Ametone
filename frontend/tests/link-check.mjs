// Usage: start an owner server (sign-in off) with three tracks "Tone 1-3" shared as a list titled "Late Night Drive", an
// app server, and the web client (npm run build:client, served statically), then:
//   SERVER=<app server> SERVER_ID=<its /config server_id> node frontend/tests/link-check.mjs <web client url> <owner url> <token> [screenshot.png]
// PLAYWRIGHT=/abs/path/index.mjs overrides the Playwright import.
// The app (one address) opens another server's share link as a guest: page, Save, play, heart, listen, ended.
const { chromium } = await import(process.env.PLAYWRIGHT ?? "/home/sakhund/Personal/Projects/Portfolio/node_modules/playwright/index.mjs");
const [APP, OWNER, TOKEN, SHOT] = process.argv.slice(2);
const results = [];
const check = (name, ok, detail = "") => { results.push(!!ok); console.log(`${ok ? "PASS" : "FAIL"} ${name}${ok ? "" : `  (${detail})`}`); };
const owner = async () => (await (await fetch(`${OWNER}/shares`)).json());
const mine = async () => { const d = await owner(); return (Array.isArray(d) ? d : d.shares ?? d.links ?? []).find((x) => x.token === TOKEN); };

const browser = await chromium.launch({ args: ["--mute-audio", "--autoplay-policy=no-user-gesture-required"] });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const SERVER = process.env.SERVER;
if (SERVER) await page.addInitScript(([base, id]) => { if (!localStorage.getItem("ametone.server")) localStorage.setItem("ametone.server", JSON.stringify({ base, token: "", mediaKey: "", addresses: [base], serverId: id })); }, [SERVER, process.env.SERVER_ID ?? ""]);
const errors = [];
const audioReqs = [];
page.on("response", (r) => { if (r.url().includes("/api/audio/")) audioReqs.push(`${r.url()} ${r.status()}`); });
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
const link = `${OWNER}/share/${TOKEN}/`;
await page.goto(`${APP}/#/library/link/${encodeURIComponent(link)}`);
await page.getByRole("heading", { name: "Late Night Drive" }).waitFor({ timeout: 30000 });
check("the guest page opens in the Library", true);
check("it says Shared with You and the server", (await page.getByText("Shared with You").count()) > 0 && (await page.getByRole("button", { name: `Shared with you from ${new URL(OWNER).host}.` }).count()) > 0);
check("the open counted on the link", (await mine())?.opens >= 1, JSON.stringify(await mine()));
await page.getByRole("button", { name: "Save to Shared with Me" }).click();
await page.getByText("Shared with Me", { exact: true }).first().waitFor({ timeout: 5000 });
check("one visit counts one open, however often the page redraws", (await mine())?.opens === 1, (await mine())?.opens);
check("Save puts it in Shared with Me", (await page.locator("nav[aria-label='Library sources']").getByText("Late Night Drive").count()) > 0);
await page.getByRole("button", { name: /^Play Tone 1/ }).or(page.getByText("Tone 1", { exact: true })).first().click();
await page.waitForTimeout(5000);
check("a track plays from the owner's server", audioReqs.some((u) => u.startsWith(OWNER) && u.includes("/api/audio/") && u.includes("g=")), audioReqs.join(" "));
const pos = await page.locator("[role=slider]").first().getAttribute("aria-valuenow").catch(() => null);
check("the player's position moves", Number(pos) > 1, pos);
await page.getByRole("button", { name: /^Heart Tone 2/ }).click();
await page.waitForTimeout(1500);
const s1 = await mine();
check("a heart counts on the link", Object.values(s1?.hearts ?? {}).some((n) => n > 0), JSON.stringify(s1?.hearts));
await page.getByText("Tone 3", { exact: true }).first().click(); // ends the first listen
await page.waitForTimeout(3000);
const s2 = await mine();
check("the listen counted on the link", (s2?.seconds ?? 0) > 0, JSON.stringify(s2));
const own = await (await fetch(`${process.env.SERVER ?? APP}/stats?range=all`)).json().catch(() => ({}));
check("nothing reached your own stats as Tone", !JSON.stringify(own).includes("tone1__"), "found");
await page.reload();
await page.getByRole("heading", { name: "Late Night Drive" }).waitFor({ timeout: 30000 });
check("after a reload the saved link is still there", (await page.locator("nav[aria-label='Library sources']").getByText("Late Night Drive").count()) > 0);
check("the page now says Library › Shared with Me", (await page.getByText("Shared with Me").count()) >= 2);
if (SHOT) await page.screenshot({ path: SHOT, clip: { x: 0, y: 0, width: 1280, height: 800 } });
await fetch(`${OWNER}/shares/${TOKEN}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ end: true }) });
await page.goto(`${APP}/#/library`);
await page.reload();
await page.waitForTimeout(4000);
const entry = page.locator("nav[aria-label='Library sources']").getByText("Ended");
check("an ended link shows Ended in the sidebar", (await entry.count()) > 0);
await page.getByRole("button", { name: "Remove Late Night Drive" }).click();
check("× removes it", (await page.getByText("Shared with Me", { exact: true }).count()) === 0);
check("no errors in the console", errors.filter((e) => !/favicon|404|Failed to load resource/.test(e)).length === 0, errors.join(" | "));
await browser.close();
console.log(`\n${results.filter(Boolean).length}/${results.length} passed`);
process.exit(results.every(Boolean) ? 0 : 1);
