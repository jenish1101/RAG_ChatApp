import { chromium } from "playwright-core";

const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox"] });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });

let capturedBody = null;
await page.route("**/api/chat", async (route) => {
  capturedBody = route.request().postDataJSON();
  await route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ answer: "Hi Jenish, ready to help!", sources: [] }),
  });
});

await page.goto("http://localhost:5199", { waitUntil: "networkidle" });
await page.waitForTimeout(500);

// open settings
await page.locator('button[aria-label="Open settings"]').click();
await page.waitForTimeout(300);
await page.screenshot({ path: "/tmp/claude-1000/-home-jay-Desktop-jenish-C-RAG/78355ab9-f924-4f44-b51c-4ef32a14292d/scratchpad/settings_open.png" });

// fill profile + credentials
await page.fill('input[placeholder="e.g. Jenish"]', "Jenish");
await page.fill('textarea[placeholder^="e.g. I\'m a full-stack developer"]', "Full-stack dev testing the app.");
await page.fill('input[placeholder^="hf_"]', "hf_my_custom_token");
await page.fill('input[placeholder^="e.g. Qwen"]', "meta-llama/Llama-3.1-8B-Instruct");

await page.screenshot({ path: "/tmp/claude-1000/-home-jay-Desktop-jenish-C-RAG/78355ab9-f924-4f44-b51c-4ef32a14292d/scratchpad/settings_filled.png" });

// save
await page.locator('.modal-btn.primary-btn').click();
await page.waitForTimeout(300);

const modalGone = await page.locator('.settings-panel').count();
console.log(JSON.stringify({ modalGoneAfterSave: modalGone === 0 }));

// pill should now reflect custom model
const pillText = await page.locator('.model-pills span').first().textContent();
console.log(JSON.stringify({ pillText }));

// ask a question and inspect the request body sent
await page.fill('input[aria-label="Question"]', "hi");
await page.click('button[type="submit"]');
await page.waitForTimeout(600);

console.log(JSON.stringify({ capturedBody }));

// reload and confirm settings persisted
await page.reload({ waitUntil: "networkidle" });
await page.waitForTimeout(600);
await page.locator('button[aria-label="Open settings"]').click();
await page.waitForTimeout(300);
const nameVal = await page.locator('input[placeholder="e.g. Jenish"]').inputValue();
const tokenVal = await page.locator('input[placeholder^="hf_"]').inputValue();
console.log(JSON.stringify({ nameValAfterReload: nameVal, tokenValAfterReload: tokenVal }));

await browser.close();
