import { expect, test, type Page } from "@playwright/test";

const signIn = async (page: Page) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: /sign in/i })).toBeVisible();
  await page.getByLabel("Username").fill("user");
  await page.getByLabel("Password").fill("password");
  await page.getByRole("button", { name: /sign in/i }).click();
  await expect(page.getByRole("heading", { name: "Kanban Studio" })).toBeVisible();
};

test("loads the kanban board", async ({ page }) => {
  await signIn(page);
  await expect(page.locator('[data-testid^="column-"]')).toHaveCount(5);
});

test("adds a card to a column", async ({ page }) => {
  await signIn(page);
  const firstColumn = page.locator('[data-testid^="column-"]').first();
  await firstColumn.getByRole("button", { name: /add a card/i }).click();
  await firstColumn.getByPlaceholder("Card title").fill("Playwright card");
  await firstColumn.getByPlaceholder("Details").fill("Added via e2e.");
  await firstColumn.getByRole("button", { name: /add card/i }).click();
  await expect(firstColumn.getByText("Playwright card")).toBeVisible();
});

test("moves a card between columns", async ({ page }) => {
  await signIn(page);
  const card = page.getByTestId("card-card-1");
  const targetColumn = page.getByTestId("column-col-review");
  await card.scrollIntoViewIfNeeded();
  const cardBox = await card.boundingBox();
  const columnBox = await targetColumn.boundingBox();
  if (!cardBox || !columnBox) {
    throw new Error("Unable to resolve drag coordinates.");
  }

  await page.mouse.move(
    cardBox.x + cardBox.width / 2,
    cardBox.y + cardBox.height / 2
  );
  await page.mouse.down();
  await page.mouse.move(
    columnBox.x + columnBox.width / 2,
    columnBox.y + 120,
    { steps: 12 }
  );
  await page.mouse.up();
  await expect(targetColumn.getByTestId("card-card-1")).toBeVisible();
});

test("logs out back to sign in screen", async ({ page }) => {
  await signIn(page);
  await page.getByRole("button", { name: /log out/i }).click();
  await expect(page.getByRole("heading", { name: /sign in/i })).toBeVisible();
});

test("requires signing in", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: /sign in/i })).toBeVisible();
  await expect(page.locator('[data-testid^="column-"]')).toHaveCount(0);
  expect((await page.request.get("/api/board")).status()).toBe(401);
});

test("keeps an edited card and column title after a reload", async ({ page }) => {
  await signIn(page);
  await page.getByRole("button", { name: "Edit Close onboarding sprint" }).click();
  await page.getByLabel("Edit title").fill("Edited in browser");
  await page.getByRole("button", { name: "Save", exact: true }).click();

  const title = page.getByTestId("column-col-done").getByLabel("Column title");
  await title.click();
  await page.keyboard.press("End");
  await page.keyboard.type(" and dusted", { delay: 50 });
  await page.keyboard.press("Enter");
  await expect(page.getByText("Saving changes...")).toHaveCount(0);

  await page.reload();
  await expect(page.getByText("Edited in browser")).toBeVisible();
  await expect(title).toHaveValue("Done and dusted");
});

test("moves a card with the keyboard", async ({ page }) => {
  await signIn(page);
  await page.getByRole("button", { name: "Move Prototype analytics view" }).focus();
  await page.keyboard.press("Space");
  await page.waitForTimeout(200);
  await page.keyboard.press("ArrowRight");
  await page.waitForTimeout(300);
  await page.keyboard.press("Space");
  await expect(
    page.getByTestId("column-col-progress").getByTestId("card-card-3")
  ).toBeVisible();
});

test("shows board changes from the AI chat", async ({ page }) => {
  await signIn(page);
  await page.route("**/api/ai/board-chat", async (route) => {
    const board = await (await page.request.get("/api/board")).json();
    board.cards["card-2"].title = "Renamed by AI";
    await route.fulfill({
      json: { assistant_message: "Renamed the card.", operations: [], board },
    });
  });
  await page.getByLabel("Message to the AI assistant").fill("Rename card-2");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByText("Renamed the card.")).toBeVisible();
  await expect(page.getByText("Renamed by AI")).toBeVisible();
});
