// #104 suite : le chat occupé (429) le dit, et « Réessayer » repose la même question une seule fois.
import { expect, test } from "@playwright/test";
import { dismissNotForNav, showLeftPanel } from "../helpers.js";

const ANSWER = "Wind 14 kn from the north-east, sea 1.2 m.";
const QUESTION = "What is the wind?";

for (const lang of ["en", "fr"]) {
  test(`${lang}: a busy chat says so, and Retry asks the same question once`, async ({ page }) => {
    await page.addInitScript((l) => localStorage.setItem("naviguide_lang_v4", l), lang);
    const bodies = [];
    await page.route("**/logbook/chat", (route) => {
      bodies.push(route.request().postDataJSON());
      if (bodies.length === 1) {
        return route.fulfill({ status: 429, contentType: "application/json", body: JSON.stringify({ detail: "trop de requêtes — réessayez dans une minute" }) });
      }
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ answer: ANSWER, status: "ready", logged: false, engine: "facts", t: new Date().toISOString() }),
      });
    });
    await page.goto("/");
    await dismissNotForNav(page);
    await showLeftPanel(page);
    const input = page.getByTestId("logbook-chat-input");
    await expect(input).toBeVisible({ timeout: 15_000 });
    await input.fill(QUESTION);
    await input.press("Enter");

    const error = page.getByTestId("logbook-chat-error");
    await expect(error).toHaveText(lang === "fr" ? /occupé/ : /busy/);
    const retry = page.getByTestId("logbook-chat-retry");
    await expect(retry).toHaveText(lang === "fr" ? "Réessayer" : "Retry");
    await retry.click();

    const list = page.getByTestId("logbook-chat-list");
    await expect(list).toContainText(ANSWER);
    await expect(error).toHaveCount(0);
    await expect(retry).toHaveCount(0);
    expect(bodies.map((b) => b.question)).toEqual([QUESTION, QUESTION]);
    // La question n'apparaît qu'une fois dans l'historique.
    await expect(list.locator(":scope > div", { hasText: QUESTION })).toHaveCount(1);
  });
}
