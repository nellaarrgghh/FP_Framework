// Band room end-to-end: two seeded players create/join a room, claim parts,
// ready up and start. Run with the API, seeded database and Vite running.
const { chromium } = require("playwright-core");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const base = process.env.BEATFORGE_URL || "http://localhost:5173";
const shots = process.env.SHOTS || fs.mkdtempSync(path.join(os.tmpdir(), "beatforge-band-"));

async function signIn(browser, email, name, viewport) {
  const ctx = await browser.newContext({ viewport });
  await ctx.route(/youtube\.com|ytimg\.com/, (r) => r.abort());
  const page = await ctx.newPage();
  await page.goto(base);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill("Password123!");
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.getByRole("button", { name: new RegExp(name) }).first().waitFor();
  return page;
}
async function openBand(page) {
  await page.getByRole("button", { name: "Menu" }).first().click();
  await page.getByRole("heading", { name: "My notebook" }).waitFor();
  await page.getByRole("button", { name: "Band rooms" }).click();
  await page.getByRole("heading", { name: "Open rooms" }).waitFor();
}

(async () => {
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || "msedge" });
  try {
    const host = await signIn(browser, "creator@beatforge.local", "chart_master", { width: 1440, height: 900 });
    const guest = await signIn(browser, "player@beatforge.local", "player_one", { width: 375, height: 812 });

    await host.getByRole("button", { name: "Menu" }).first().click();
    await host.getByRole("heading", { name: "My notebook" }).waitFor();
    await host.screenshot({ path: path.join(shots, "menu-desk.png") });
    await host.getByRole("button", { name: "Band rooms" }).click();
    await host.getByRole("heading", { name: "Open rooms" }).waitFor();
    await host.screenshot({ path: path.join(shots, "band-desk.png") });

    await host.getByRole("button", { name: "Create room" }).click();
    const title = await host.getByRole("heading", { name: /^Room / }).innerText();
    const code = title.replace("Room ", "").trim();

    await openBand(guest);
    await guest.screenshot({ path: path.join(shots, "band-phone.png"), fullPage: true });
    await guest.getByLabel("Room code").fill(code);
    await guest.getByRole("button", { name: "Join", exact: true }).first().click();
    await guest.getByRole("heading", { name: `Room ${code}` }).waitFor();

    await host.getByRole("button", { name: "Claim" }).first().click();
    await guest.getByRole("button", { name: "Claim" }).first().click();
    await host.getByRole("button", { name: "Ready up" }).click();
    await guest.getByRole("button", { name: "Ready up" }).click();
    await host.getByText("2 / 2 ready").waitFor();
    await guest.screenshot({ path: path.join(shots, "lobby-phone.png"), fullPage: true });
    await host.screenshot({ path: path.join(shots, "lobby-desk.png") });

    await host.getByRole("button", { name: "Start band" }).click();
    for (const page of [host, guest]) await page.getByText(`Band session · Room ${code}`).waitFor();
    await host.getByText("Band starts in").waitFor();
    // Pulses only arrive once play begins (3 s countdown).
    for (const page of [host, guest]) await page.locator(".play-mates li").nth(1).waitFor({ timeout: 10000 });
    await host.screenshot({ path: path.join(shots, "live-desk.png") });
    await guest.screenshot({ path: path.join(shots, "live-phone.png") });
    console.log(`Band test passed (room ${code}). Screenshots: ${shots}`);
  } finally {
    await browser.close();
  }
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
