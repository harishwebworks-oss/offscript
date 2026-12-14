import { chromium } from "@playwright/test";
const [,, url, out, w = "1440", h = "900", theme = "dark", full = "0", scrollTo = ""] = process.argv;
const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox"] });
const page = await browser.newPage({ viewport: { width: +w, height: +h }, colorScheme: theme });
page.on("pageerror", (e) => console.log("PAGEERROR", e.message));
page.on("console", (m) => { if (m.type() === "error") console.log("CONSOLE", m.text()); });
await page.addInitScript((t) => localStorage.setItem("offscript-theme", t), theme);
await page.goto(url, { waitUntil: "networkidle", timeout: 90000 });
await page.waitForTimeout(800);
if (scrollTo) { await page.locator(scrollTo).first().evaluate((el) => el.scrollIntoView({ block: "start" })); await page.waitForTimeout(300); }
await page.screenshot({ path: out, fullPage: full === "1" });
await browser.close();
