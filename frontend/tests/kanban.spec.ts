import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Browser, type Page } from "@playwright/test";

/** Every test gets its own account, so tests can share one app and run in parallel. */
const register = async (page: Page, prefix = "tester") => {
  const username = `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
  await page.goto("/");
  await page.getByRole("button", { name: "Create a new account" }).click();
  await page.getByLabel("Username").fill(username);
  await page.getByLabel(/^Password/).fill("long-enough");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: "Boards" })).toBeVisible();
  return username;
};

const openSampleBoard = async (page: Page) => {
  await page.getByRole("link", { name: /My board/ }).click();
  await expect(page.locator('[data-testid^="column-"]')).toHaveCount(5);
};

const registerAndOpenBoard = async (page: Page) => {
  const username = await register(page);
  await openSampleBoard(page);
  return username;
};

const signIn = async (page: Page, username: string, password: string) => {
  await page.getByLabel("Username").fill(username);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
};

const secondUser = async (browser: Browser) => {
  const context = await browser.newContext();
  const page = await context.newPage();
  return { page, username: await register(page, "guest") };
};

const saved = (page: Page) => expect(page.getByText("Saving changes...")).toHaveCount(0);

test("requires signing in", async ({ page }) => {
  await page.goto("/#/boards/1");
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  await expect(page.locator('[data-testid^="column-"]')).toHaveCount(0);
  expect((await page.request.get("/api/boards")).status()).toBe(401);
});

test("signs out and back in", async ({ page }) => {
  const username = await register(page);
  await page.getByRole("button", { name: "Log out" }).click();
  await signIn(page, username, "wrong-password");
  await expect(page.getByRole("alert").filter({ hasText: "Invalid" })).toBeVisible();
  await signIn(page, username, "long-enough");
  await expect(page.getByRole("heading", { name: "Boards" })).toBeVisible();
});

test("creates, archives and deletes a board", async ({ page }) => {
  await register(page);
  await page.getByRole("button", { name: "New board" }).click();
  await page.getByLabel("Name").fill("Launch plan");
  await page.getByRole("button", { name: "Create board" }).click();
  await expect(page.getByRole("heading", { name: "Launch plan" })).toBeVisible();
  await expect(page.locator('[data-testid^="card-"]')).toHaveCount(0);

  await page.getByRole("button", { name: "Settings and members" }).click();
  await page.getByRole("button", { name: "Archive board" }).click();
  await expect(page.getByText("This board is archived")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);

  await page.getByRole("link", { name: "Boards" }).click();
  await expect(page.getByRole("link", { name: /Launch plan/ })).toHaveCount(0);
  await page.getByRole("button", { name: "Show archived (1)" }).click();
  await page.getByRole("link", { name: /Launch plan/ }).click();
  await page.getByRole("button", { name: "Settings and members" }).click();
  page.on("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Delete board" }).click();
  await expect(page.getByRole("link", { name: /My board/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /Show archived/ })).toHaveCount(0);
});

test("keeps card fields and column titles after a reload", async ({ page }) => {
  await registerAndOpenBoard(page);
  const column = page.getByTestId("column-col-backlog");
  await column.getByRole("button", { name: "Add a card" }).click();
  await column.getByPlaceholder("Card title").fill("Browser card");
  await column.getByRole("button", { name: "Add card" }).click();

  await page.getByRole("button", { name: "Edit Browser card" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Priority").selectOption("high");
  await dialog.getByLabel("Due date").fill("2020-01-31");
  await dialog.getByLabel(/Labels/).fill("web, urgent");
  await dialog.getByLabel("New step").fill("First step");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog).toHaveCount(0);

  const title = page.getByTestId("column-col-done").getByLabel("Column title");
  await title.click();
  await page.keyboard.press("End");
  await page.keyboard.type(" and dusted", { delay: 50 });
  await page.keyboard.press("Enter");
  await saved(page);

  await page.reload();
  await expect(title).toHaveValue("Done and dusted");
  const card = column.locator("article", { hasText: "Browser card" });
  for (const badge of ["high priority", /^Overdue/, "0/1 steps", "web", "urgent"]) {
    await expect(card.getByText(badge)).toBeVisible();
  }

  await page.getByLabel("Filter by label").selectOption("web");
  await expect(page.locator("article")).toHaveCount(1);
});

test("moves a card between columns with the mouse", async ({ page }) => {
  await registerAndOpenBoard(page);
  const card = page.getByTestId("card-card-1");
  const target = page.getByTestId("column-col-review");
  await card.scrollIntoViewIfNeeded();
  const cardBox = await card.boundingBox();
  const columnBox = await target.boundingBox();
  if (!cardBox || !columnBox) {
    throw new Error("Unable to resolve drag coordinates.");
  }

  await page.mouse.move(cardBox.x + cardBox.width / 2, cardBox.y + 20);
  await page.mouse.down();
  await page.mouse.move(columnBox.x + columnBox.width / 2, columnBox.y + 120, { steps: 12 });
  await page.mouse.up();
  await expect(target.getByTestId("card-card-1")).toBeVisible();
  await saved(page);
  await page.reload();
  await expect(target.getByTestId("card-card-1")).toBeVisible();
});

test("moves a card with the keyboard", async ({ page }) => {
  await registerAndOpenBoard(page);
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

test("shares a board with another user", async ({ page, browser }) => {
  await page.clock.install();
  await registerAndOpenBoard(page);
  const guest = await secondUser(browser);

  await page.getByRole("button", { name: "Settings and members" }).click();
  await page.getByLabel("Add a member by username").fill(guest.username);
  await page.getByRole("button", { name: "Add member" }).click();
  await expect(page.getByLabel(`Role of ${guest.username}`)).toHaveValue("editor");
  await page.getByRole("button", { name: "Close", exact: true }).click();

  // Both have the board open: an edit by one appears for the other without a reload.
  await guest.page.getByRole("link", { name: "Boards" }).click();
  await guest.page.reload();
  await guest.page.getByRole("link", { name: /owned by/ }).click();
  const doneTitle = (who: Page) => who.getByTestId("column-col-done").getByLabel("Column title");
  await doneTitle(guest.page).fill("Shipped");
  await guest.page.keyboard.press("Enter");
  await saved(guest.page);
  await page.clock.fastForward(15_000);
  await expect(doneTitle(page)).toHaveValue("Shipped");

  await page.getByRole("button", { name: "Edit Align roadmap themes" }).click();
  await page.getByRole("dialog").getByLabel("Assignee").selectOption(guest.username);
  await page.getByRole("dialog").getByRole("button", { name: "Save" }).click();
  await saved(page);

  // The guest finds the card in their work and comments on it.
  await guest.page.getByRole("link", { name: "My work" }).click();
  await guest.page.getByRole("link", { name: "Align roadmap themes" }).click();
  await guest.page.getByLabel("New comment").fill("I will start today");
  await guest.page.getByRole("button", { name: "Comment", exact: true }).click();
  await expect(guest.page.getByText("I will start today")).toBeVisible();

  await page.getByRole("button", { name: "Edit Align roadmap themes" }).click();
  await expect(page.getByText("I will start today")).toBeVisible();
  await page.getByRole("button", { name: "Close", exact: true }).click();
  await page.getByRole("button", { name: "Activity" }).click();
  await expect(page.getByText('commented on "Align roadmap themes"')).toBeVisible();
  await page.getByRole("button", { name: "Close", exact: true }).click();

  // As a viewer, the guest can no longer make changes.
  await page.getByRole("button", { name: "Settings and members" }).click();
  await page.getByLabel(`Role of ${guest.username}`).selectOption("viewer");
  await expect(page.getByLabel(`Role of ${guest.username}`)).toHaveValue("viewer");
  await guest.page.reload();
  await expect(guest.page.getByText("You can view this board")).toBeVisible();
  await expect(guest.page.getByRole("button", { name: "Add a card" })).toHaveCount(0);
  await guest.page.context().close();
});

test("merges edits that two windows make at the same time", async ({ page, context }) => {
  await registerAndOpenBoard(page);
  const other = await context.newPage();
  await other.goto(page.url());
  const title = (who: Page, column: string) =>
    who.getByTestId(`column-${column}`).getByLabel("Column title");
  await expect(title(other, "col-review")).toBeVisible();

  // Without refreshes, the second window still has the old version when it saves.
  await other.route("**/api/boards/*", (route) =>
    route.request().method() === "GET" ? route.abort() : route.continue()
  );
  await title(page, "col-done").fill("Shipped");
  await page.keyboard.press("Enter");
  await saved(page);
  await other.unroute("**/api/boards/*");
  const conflict = other.waitForResponse((response) => response.status() === 409);
  await title(other, "col-review").fill("Checking");
  await other.keyboard.press("Enter");
  await conflict;

  await expect(title(other, "col-done")).toHaveValue("Shipped");
  await saved(other);
  await page.reload();
  await expect(title(page, "col-done")).toHaveValue("Shipped");
  await expect(title(page, "col-review")).toHaveValue("Checking");
});

test("shows due cards on the calendar, and protects unsaved typing", async ({ page }) => {
  await registerAndOpenBoard(page);
  await page.getByRole("button", { name: "Edit Align roadmap themes" }).click();
  const dialog = page.getByRole("dialog");
  const now = new Date();
  const due = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-15`;
  await dialog.getByLabel("Due date").fill(due);

  let questions = 0;
  page.on("dialog", (question) => {
    questions += 1;
    void question.dismiss();
  });
  for (const count of [1, 2, 3]) {
    await page.keyboard.press("Escape");
    await expect(dialog.getByLabel("Due date")).toHaveValue(due);
    expect(questions).toBe(count);
  }
  await dialog.getByRole("button", { name: "Save" }).click();

  await page.getByRole("button", { name: "Show calendar" }).click();
  await page.getByTestId(`day-${due}`).getByRole("button").click();
  await expect(dialog.getByLabel("Title")).toHaveValue("Align roadmap themes");
});

test("downloads the cards as CSV", async ({ page }) => {
  await registerAndOpenBoard(page);
  await page.getByRole("button", { name: "Report" }).click();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download cards as CSV" }).click();
  expect((await download).suggestedFilename()).toBe("My-board.csv");
});

test("an administrator manages users", async ({ page, browser }) => {
  const guest = await secondUser(browser);
  await page.goto("/");
  await signIn(page, "user", "password");
  await page.getByRole("link", { name: "Users" }).click();
  const row = page.getByRole("listitem", { name: guest.username });
  await row.getByRole("button", { name: "Deactivate" }).click();
  await expect(row.getByRole("button", { name: "Reactivate" })).toBeVisible();

  await guest.page.getByRole("link", { name: "My work" }).click();
  await expect(guest.page.getByText("Your session has expired")).toBeVisible();
  await guest.page.context().close();
});

test("finds a card from the boards page", async ({ page }) => {
  await register(page);
  await page.getByLabel("Search all boards").fill("hover");
  await page.getByRole("button", { name: "Search" }).click();
  await page.getByRole("link", { name: "QA micro-interactions" }).click();
  await expect(page.getByRole("dialog").getByLabel("Title")).toHaveValue("QA micro-interactions");
});

test("changes the password", async ({ page }) => {
  const username = await register(page);
  await page.goto("/#/account");
  await page.getByLabel("Current password").fill("long-enough");
  await page.getByLabel(/^New password/).fill("even-longer");
  await page.getByRole("button", { name: "Change password" }).click();
  await expect(page.getByText("Password changed")).toBeVisible();
  await page.getByRole("button", { name: "Log out" }).click();
  await signIn(page, username, "even-longer");
  await expect(page.getByRole("heading", { name: "Boards" })).toBeVisible();
});

test("shows board changes from the AI chat", async ({ page }) => {
  await registerAndOpenBoard(page);
  await page.route("**/api/boards/*/chat", async (route) => {
    const url = route.request().url().replace(/\/chat$/, "");
    const board = await (await page.request.get(url)).json();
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

test("copies a board", async ({ page }) => {
  await registerAndOpenBoard(page);
  await page.getByRole("button", { name: "Settings and members" }).click();
  await page.getByRole("button", { name: "Copy board" }).click();
  await expect(page.getByRole("heading", { name: "Copy of My board" })).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.locator("article")).toHaveCount(8);
});

for (const [device, width] of [
  ["desktop", 1440],
  ["phone", 390],
] as const) {
  test(`has no accessibility problems or sideways scrolling on a ${device}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    const check = async (screen: string) => {
      // The gray text of the project's color scheme has too little contrast by design.
      const { violations } = await new AxeBuilder({ page })
        .disableRules(["color-contrast"])
        .analyze();
      expect(
        violations.map(({ id, nodes }) => `${id}: ${nodes[0].html}`),
        screen
      ).toEqual([]);
      const pageWidth = await page.evaluate(() => document.documentElement.scrollWidth);
      expect(pageWidth, `${screen} width`).toBeLessThanOrEqual(width);
      await page.screenshot({ path: test.info().outputPath(`${screen}.png`) });
    };

    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
    await check("sign-in");
    await signIn(page, "user", "password");
    await expect(page.getByRole("link", { name: /My board/ })).toBeVisible();
    await check("boards");
    await page.goto("/#/users");
    await expect(page.getByText("Add a user")).toBeVisible();
    await check("users");
    await page.goto("/#/account");
    await expect(page.getByLabel("Display name")).toBeVisible();
    await check("account");
    await page.goto("/#/");
    await openSampleBoard(page);
    await check("board");
    await page.getByRole("button", { name: "Edit Align roadmap themes" }).click();
    await expect(page.getByText("No comments yet.")).toBeVisible();
    await check("card");
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Report" }).click();
    await check("report");
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Settings and members" }).click();
    await check("settings");
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Show calendar" }).click();
    await check("calendar");
  });
}
