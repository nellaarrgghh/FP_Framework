// Run with the API, seeded database and Vite server already running.
const { chromium } = require("playwright-core");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const base = process.env.BEATFORGE_URL || "http://localhost:5173";
const shots = fs.mkdtempSync(path.join(os.tmpdir(), "beatforge-smoke-"));

async function checkWidth(page) {
  const dimensions = await page.evaluate(() => ({
    width: document.documentElement.clientWidth,
    scroll: document.documentElement.scrollWidth,
  }));
  assert.ok(
    dimensions.scroll <= dimensions.width,
    `Horizontal overflow: ${JSON.stringify(dimensions)}`,
  );
}
async function openSong(page) {
  await page
    .getByRole("textbox", { name: "Search songs" })
    .fill("Neon Ensemble");
  await page.waitForResponse(
    (r) =>
      new URL(r.url()).pathname === "/beatmaps" &&
      new URL(r.url()).searchParams.get("search") === "Neon Ensemble",
  );
  await page.getByRole("button", { name: /Neon Ensemble Overdrive/ }).click();
  await page.getByRole("button", { name: "Easy", exact: true }).click();
  await page.getByRole("button", { name: /Play solo/ }).waitFor();
  await page.getByRole("button", { name: /Play solo/ }).click();
  await page.getByRole("heading", { name: "Ready to play?" }).waitFor();
}
async function play(page) {
  await page.locator(".play-audio-label select").selectOption("click");
  await page.getByRole("button", { name: "Start session" }).click();
  await page.getByText("Solo results").waitFor({ timeout: 90000 });
}

(async () => {
  const browser = await chromium.launch({
    channel: process.env.BROWSER_CHANNEL || "msedge",
    headless: true,
  });
  try {
    const guest = await browser.newContext({
      viewport: { width: 1440, height: 900 },
    });
    const blockExternalVideo = async (context) => {
      await context.route(
        /https?:\/\/([^/]*\.)?(youtube\.com|youtube-nocookie\.com|ytimg\.com|googlevideo\.com)\//,
        (route) => route.abort(),
      );
    };
    await blockExternalVideo(guest);
    const page = await guest.newPage();
    const scorePosts = [];
    page.on("request", (req) => {
      if (req.method() === "POST" && new URL(req.url()).pathname === "/scores")
        scorePosts.push(req);
    });
    await page.goto(base);
    await page.locator(".bf-song.bf-selected").waitFor();
    const firstTitle = await page
      .locator(".bf-song.bf-selected strong")
      .innerText();
    await page.getByRole("heading", { name: firstTitle }).waitFor();
    await checkWidth(page);
    await page.screenshot({
      path: path.join(shots, "desktop.png"),
      fullPage: true,
    });
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.getByRole("button", { name: "Log in as guest" }).click();
    await page.getByText("Guest · Scores not saved").waitFor();
    await openSong(page);
    await play(page);
    await page
      .getByText("Guest play · This score will not be saved.")
      .waitFor();
    assert.equal(scorePosts.length, 0, "Guest must not submit scores");
    assert.equal(
      await page.evaluate(() => localStorage.length),
      0,
      "Guest must not persist a session",
    );
    await guest.close();

    const phone = await browser.newContext({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
    });
    await blockExternalVideo(phone);
    const mobile = await phone.newPage();
    await mobile.goto(base);
    await mobile.locator(".bf-song").first().waitFor();
    await checkWidth(mobile);
    await mobile.screenshot({
      path: path.join(shots, "phone.png"),
      fullPage: true,
    });
    await mobile.locator(".bf-song").first().click();
    await checkWidth(mobile);
    await mobile.screenshot({
      path: path.join(shots, "phone-detail.png"),
      fullPage: true,
    });
    await phone.close();

    const player = await browser.newContext({
      viewport: { width: 1440, height: 900 },
    });
    await blockExternalVideo(player);
    const signed = await player.newPage();
    await signed.goto(base);
    await signed.getByRole("button", { name: "Sign in" }).click();
    await signed
      .getByLabel("Email", { exact: true })
      .fill("player@beatforge.local");
    await signed.getByLabel("Password", { exact: true }).fill("Password123!");
    await signed.getByRole("button", { name: "Sign in" }).click();
    await signed.getByRole("button", { name: /player_one/ }).waitFor();
    await openSong(signed);
    const response = signed.waitForResponse(
      (r) =>
        r.request().method() === "POST" &&
        new URL(r.url()).pathname === "/scores",
      { timeout: 90000 },
    );
    await play(signed);
    const saved = await response;
    assert.ok(saved.ok(), `Score submission returned ${saved.status()}`);
    await signed.getByText(/Score saved/).waitFor();
    await player.close();
    console.log("Smoke tests passed. Screenshots:", shots);
  } finally {
    await browser.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
