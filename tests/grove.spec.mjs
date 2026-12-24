import { expect, test } from "@playwright/test";

function luminance(color) {
  const [red, green, blue] = color.match(/[\d.]+/g).slice(0, 3).map(Number);
  const linear = (channel) => {
    const value = channel / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * linear(red) + 0.7152 * linear(green) + 0.0722 * linear(blue);
}

function contrastRatio(first, second) {
  const values = [luminance(first), luminance(second)].sort((a, b) => b - a);
  return (values[0] + 0.05) / (values[1] + 0.05);
}

function normalizeColor(color) {
  let hex = color.trim().replace(/^#/, "");
  if (hex.length === 3) hex = [...hex].map((channel) => channel + channel).join("");
  if (hex.length !== 6) return color;
  const channels = [0, 2, 4].map((offset) => Number.parseInt(hex.slice(offset, offset + 2), 16));
  return `rgb(${channels.join(", ")})`;
}

test("desktop keeps a draft while browsing and resets preview data on reload", async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/preview");
  const amount = page.getByLabel("Amount or calculation");
  const account = page.locator(".sidebar .account-list").getByText("GCash").locator("..");
  await expect(account).toContainText("5,730.50");
  await page.screenshot({ caret: "initial", path: testInfo.outputPath("desktop.png") });
  await amount.fill("125+80/2");
  await page.getByPlaceholder("Optional").fill("Market lunch");
  await page.getByRole("button", { name: "Activity", exact: true }).click();
  await expect(amount).toHaveValue("125+80/2");
  await page.getByRole("button", { name: "Wallet", exact: true }).click();
  await expect(amount).toHaveValue("125+80/2");
  await page.getByRole("button", { name: "Activity", exact: true }).click();
  await page.getByRole("button", { name: "Save expense" }).click();
  await expect(page.getByRole("button", { name: "Save expense" })).toBeFocused();
  await expect(account).toContainText("5,565.50");
  await expect(page.locator("summary").getByText("Market lunch")).toBeVisible();
  await page.locator("summary").getByText("Market lunch").click();
  await expect(page.locator("details[open] .details")).toContainText("GCash");
  await page.getByRole("button", { name: "Budgets" }).click();
  await expect(page.locator("progress")).toHaveCount(4);
  await page.reload();
  await expect(account).toContainText("5,730.50");
});

test("desktop keeps a draft across Activity and Wallet at 1024px", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 800 });
  await page.goto("/preview");
  const amount = page.getByLabel("Amount or calculation");
  await amount.fill("42");
  await page.getByPlaceholder("Optional").fill("Desktop check");

  await page.locator(".sidebar .account-list").getByRole("button", { name: /GCash/ }).click();
  await expect(page.getByLabel("Filter account")).toHaveValue("GCash");
  await page.getByRole("button", { name: "Wallet", exact: true }).click();
  await expect(amount).toHaveValue("42");
  await expect(page.getByPlaceholder("Optional")).toHaveValue("Desktop check");
  await page.getByRole("button", { name: "Activity", exact: true }).click();
  await page.getByRole("button", { name: "Save expense" }).click();

  await expect(page.locator(".notice")).toContainText("Expense saved");
  await expect(page.getByRole("button", { name: "Save expense" })).toBeFocused();
  await expect(page.getByPlaceholder("Optional")).toHaveValue("");
});

test("phone keypad saves to a chosen account and privacy masks totals", async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/preview");
  await expect(page.locator(".landscape")).toContainText("40,362.50");
  await page.screenshot({ caret: "initial", path: testInfo.outputPath("phone.png") });
  await page.getByLabel("Add expense").click();
  await page.getByLabel("Pay from").selectOption("Cash");
  await page.screenshot({ caret: "initial", path: testInfo.outputPath("entry.png") });
  for (const name of ["5", "0"])
    await page.locator(".keys").getByRole("button", { name, exact: true }).click();
  await page.getByPlaceholder("Optional").fill("Jeepney");
  await page.getByText("Save expense").click();
  await expect(page.locator(".transaction").first()).toContainText("JeepneyCash");
  await expect(page.locator(".landscape")).toContainText("40,312.50");
  await page.getByLabel("Appearance").selectOption("dark");
  await expect(page.locator(".grove")).toHaveCSS("background-color", "rgb(16, 29, 23)");
  await page.getByLabel("Hide balances").click();
  await expect(page.locator(".landscape")).not.toContainText("40,312.50");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test("weekly spending days stay tappable and announce their date and private amount", async ({
  page,
}) => {
  for (const [width, height] of [
    [320, 568],
    [390, 844],
  ]) {
    await page.setViewportSize({ width, height });
    await page.goto("/preview");

    const days = page.locator(".bars button");
    await expect(days).toHaveCount(7);
    const labels = await days.evaluateAll((buttons) =>
      buttons.map((button) => button.getAttribute("aria-label") ?? ""),
    );
    expect(labels.every((label) => /(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday),/.test(label))).toBe(
      true,
    );
    const emptyDayLabel = labels.find((label) => label.includes("₱0.00"));
    expect(emptyDayLabel).toBeTruthy();

    for (let index = 0; index < labels.length; index += 1) {
      const label = labels[index];
      const box = await days.nth(index).boundingBox();
      expect(box?.width).toBeGreaterThanOrEqual(24);
      expect(box?.height).toBeGreaterThanOrEqual(24);
      if (width >= 390) expect(box?.width).toBeGreaterThanOrEqual(44);
      expect(box?.x).toBeGreaterThanOrEqual(0);
      expect((box?.x ?? width) + (box?.width ?? 0)).toBeLessThanOrEqual(width);

      const dateText = label.split(" · ")[0];
      const calendarDate = dateText.split(", ").slice(1).join(", ");
      const expectedDate = new Date(`${calendarDate} UTC`).toISOString().slice(0, 10);
      await days.nth(index).click();
      await expect(page.getByRole("heading", { name: "Activity", exact: true })).toBeVisible();
      await expect(page.getByLabel("Filter date")).toHaveValue(expectedDate);
      if (label === emptyDayLabel) {
        await expect(page.getByText("No matching expenses.", { exact: true })).toBeVisible();
      }
      await page.getByRole("button", { name: "Home", exact: true }).click();
    }

    await page.getByLabel("Hide balances").click();
    const privateLabels = await days.evaluateAll((buttons) =>
      buttons.map((button) => button.getAttribute("aria-label") ?? ""),
    );
    expect(privateLabels.every((label) => label.split(" · ")[1] === "••••••")).toBe(true);
  }
});

test("short phone entry keeps Save clear of the keypad", async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/preview");
  await page.getByLabel("Add expense").click();
  await page.screenshot({ caret: "initial", path: testInfo.outputPath("phone-320-entry.png") });

  const amount = page.getByLabel("Amount or calculation");
  const save = page.getByRole("button", { name: "Save expense" });
  await expect(save).toBeInViewport({ ratio: 1 });
  await expect(page.locator(".keys button").last()).toBeInViewport({ ratio: 1 });
  const transactionsBeforeKey = await page.locator(".transaction").count();
  await page.locator(".keys").getByRole("button", { name: "8", exact: true }).click();
  await expect(amount).toHaveValue("8");
  await expect(page.locator(".transaction")).toHaveCount(transactionsBeforeKey);

  const keys = page.locator(".keys button");
  for (let index = 0; index < (await keys.count()); index += 1) {
    const key = keys.nth(index);
    await key.scrollIntoViewIfNeeded();
    const keyBox = await key.boundingBox();
    const saveBox = await save.boundingBox();
    const overlaps =
      keyBox !== null &&
      saveBox !== null &&
      keyBox.x < saveBox.x + saveBox.width &&
      keyBox.x + keyBox.width > saveBox.x &&
      keyBox.y < saveBox.y + saveBox.height &&
      keyBox.y + keyBox.height > saveBox.y;
    expect(overlaps).toBe(false);
  }

  for (const name of ["0", "00", "."]) {
    const key = page.locator(".keys").getByRole("button", { name, exact: true });
    await key.scrollIntoViewIfNeeded();
    await key.click();
  }
  await expect(amount).toHaveValue("8000.");
  await expect(page.locator(".transaction")).toHaveCount(transactionsBeforeKey);
});

test("invalid amount points to its field and keeps the expense draft", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/preview");
  await page.getByLabel("Add expense").click();

  const amount = page.getByLabel("Amount or calculation");
  const note = page.getByLabel("Note");
  const account = page.getByLabel("Pay from");
  const category = page.locator(".entry select").nth(1);
  await account.selectOption("Cash");
  await category.selectOption("Transport");
  await note.fill("Market check");
  const date = page.locator(".entry input[type=date]");
  const selectedDate = await date.inputValue();
  await page.getByRole("button", { name: "Save expense" }).click();

  const message = page.getByText("Enter a valid amount greater than zero.", { exact: true });
  await expect(message).toBeVisible();
  await expect(amount).toHaveAttribute("aria-invalid", "true");
  await expect(amount).toHaveAttribute("aria-describedby", "expense-validation");
  const fieldBox = await amount.boundingBox();
  const messageBox = await message.boundingBox();
  expect(fieldBox?.y).toBeGreaterThanOrEqual(0);
  expect((fieldBox?.y ?? 568) + (fieldBox?.height ?? 0)).toBeLessThanOrEqual(568);
  expect(messageBox?.y).toBeGreaterThanOrEqual(0);
  expect((messageBox?.y ?? 568) + (messageBox?.height ?? 0)).toBeLessThanOrEqual(568);
  await expect(account).toHaveValue("Cash");
  await expect(category).toHaveValue("Transport");
  await expect(date).toHaveValue(selectedDate);
  await expect(note).toHaveValue("Market check");
  await expect(page.getByText("Expense saved", { exact: false })).toHaveCount(0);

  await amount.fill("50");
  await expect(message).toHaveCount(0);
  await page.getByRole("button", { name: "Save expense" }).click();
  await expect(page.locator(".notice")).toContainText("Expense saved · Cash");
  await page.getByRole("button", { name: "Activity", exact: true }).click();
  const saved = page.locator(".transaction").filter({ hasText: "Market check" });
  await expect(saved).toHaveCount(1);
  await expect(saved.first()).toContainText("Transport");
  await expect(saved.first()).toContainText("Cash");
});

test("view changes reveal their heading and phone entry returns focus to Add expense", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/preview");
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));

  const activityButton = page.getByRole("button", { name: "Activity", exact: true });
  await activityButton.focus();
  await page.keyboard.press("Enter");
  const activityHeading = page.getByRole("heading", { name: "Activity", exact: true });
  await expect(activityHeading).toBeVisible();
  await expect(activityHeading).toBeInViewport();
  await expect(activityHeading).toBeFocused();
  await expect(activityHeading).toHaveCSS("outline-width", "2px");
  await expect(page.getByLabel("Search activity")).toBeInViewport();
  await expect(page.getByLabel("Filter account")).toBeInViewport();
  await expect(page.getByLabel("Filter category")).toBeInViewport();

  await page.getByRole("button", { name: "Home", exact: true }).click();
  const accountCard = page.locator(".mobile .account-list").getByRole("button", { name: /GCash/ });
  await accountCard.scrollIntoViewIfNeeded();
  await accountCard.click();
  await expect(page.getByRole("heading", { name: "Activity", exact: true })).toBeFocused();
  await expect(page.getByLabel("Filter account")).toHaveValue("GCash");

  const addExpense = page.getByLabel("Add expense");
  await addExpense.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByLabel("Amount or calculation")).toBeFocused();
  await page.getByLabel("Close").focus();
  await page.keyboard.press("Enter");
  await expect(addExpense).toBeFocused();
});

test("Wallet uses the active theme and custom account initials stay readable", async ({ page }) => {
  await page.goto("/preview");
  await page.getByLabel("Appearance").selectOption("dark");
  await page.getByRole("button", { name: "Wallet", exact: true }).click();
  await page.getByRole("button", { name: "Add account" }).click();
  const form = page.locator(".account-editor form");
  const search = page.getByPlaceholder("Search providers");
  await search.fill("maya");
  await search.focus();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Shift+Tab");
  const searchFocus = await search.evaluate((element) => {
    const styles = getComputedStyle(element);
    const root = getComputedStyle(element.closest(".grove"));
    return {
      background: styles.backgroundColor,
      ring: root.getPropertyValue("--focus-ring").trim(),
      inner: root.getPropertyValue("--focus-inner").trim(),
      visible: element.matches(":focus-visible"),
    };
  });
  expect(searchFocus.visible).toBe(true);
  expect(
    Math.max(
      contrastRatio(normalizeColor(searchFocus.ring), searchFocus.background),
      contrastRatio(normalizeColor(searchFocus.inner), searchFocus.background),
    ),
  ).toBeGreaterThanOrEqual(3);
  await page.getByRole("button", { name: "Maya", exact: true }).click();

  const walletColors = await form.evaluate((element) => {
    const styles = getComputedStyle(element);
    const input = element.querySelector('input[type="search"]');
    const accountName = element.querySelector('input[name="name"]');
    const accountType = element.querySelector("select");
    const selected = element.querySelector('button[aria-pressed="true"]');
    const inputStyles = getComputedStyle(input);
    const accountNameStyles = getComputedStyle(accountName);
    const accountTypeStyles = getComputedStyle(accountType);
    const selectedStyles = getComputedStyle(selected);
    return {
      surface: styles.getPropertyValue("--surface").trim(),
      soft: styles.getPropertyValue("--soft").trim(),
      ink: styles.getPropertyValue("--ink").trim(),
      formBackground: styles.backgroundColor,
      formText: styles.color,
      inputBackground: inputStyles.backgroundColor,
      inputText: inputStyles.color,
      accountNameBackground: accountNameStyles.backgroundColor,
      accountNameText: accountNameStyles.color,
      accountTypeBackground: accountTypeStyles.backgroundColor,
      accountTypeText: accountTypeStyles.color,
      selectedBackground: selectedStyles.backgroundColor,
      selectedText: selectedStyles.color,
    };
  });
  expect(walletColors.formBackground).toBe(normalizeColor(walletColors.soft));
  expect(walletColors.formText).toBe(normalizeColor(walletColors.ink));
  expect(walletColors.inputBackground).toBe(normalizeColor(walletColors.surface));
  expect(walletColors.inputText).toBe(normalizeColor(walletColors.ink));
  expect(walletColors.accountNameBackground).toBe(normalizeColor(walletColors.surface));
  expect(walletColors.accountNameText).toBe(normalizeColor(walletColors.ink));
  expect(walletColors.accountTypeBackground).toBe(normalizeColor(walletColors.surface));
  expect(walletColors.accountTypeText).toBe(normalizeColor(walletColors.ink));
  expect(walletColors.selectedBackground).not.toBe("rgb(255, 255, 255)");

  await page.getByLabel("Appearance").selectOption("light");
  const lightWalletColors = await form.evaluate((element) => {
    const styles = getComputedStyle(element);
    const searchInput = element.querySelector('input[type="search"]');
    const selected = element.querySelector('button[aria-pressed="true"]');
    return {
      surface: styles.getPropertyValue("--surface").trim(),
      soft: styles.getPropertyValue("--soft").trim(),
      formBackground: styles.backgroundColor,
      inputBackground: getComputedStyle(searchInput).backgroundColor,
      selectedBackground: getComputedStyle(selected).backgroundColor,
    };
  });
  expect(lightWalletColors.formBackground).toBe(normalizeColor(lightWalletColors.soft));
  expect(lightWalletColors.inputBackground).toBe(normalizeColor(lightWalletColors.surface));
  expect(lightWalletColors.selectedBackground).not.toBe("rgb(255, 255, 255)");
  await page.getByLabel("Appearance").selectOption("dark");

  await page.getByRole("button", { name: "Custom account" }).click();
  await page.getByLabel("Account name").fill("Travel jar");
  await page.getByRole("button", { name: "Save account" }).click();
  const row = page.locator(".workspace .account-list").getByRole("button", { name: /Travel jar/ });
  const badgeColors = await row.evaluate((button) => {
    const badge = button.querySelector('[aria-hidden="true"]');
    if (!badge) return null;
    const styles = getComputedStyle(badge);
    return {
      initial: badge.textContent,
      hidden: badge.getAttribute("aria-hidden"),
      foreground: styles.color,
      background: styles.backgroundColor,
    };
  });
  expect(badgeColors).not.toBeNull();
  expect(badgeColors?.initial).toBe("T");
  expect(badgeColors?.hidden).toBe("true");
  expect(contrastRatio(badgeColors.foreground, badgeColors.background)).toBeGreaterThanOrEqual(4.5);

  for (const theme of ["light", "dark"]) {
    await page.getByLabel("Appearance").selectOption(theme);
    const contrast = await row.evaluate((button) => {
      const badge = button.querySelector('[aria-hidden="true"]');
      const styles = getComputedStyle(badge);
      return { foreground: styles.color, background: styles.backgroundColor };
    });
    expect(contrastRatio(contrast.foreground, contrast.background)).toBeGreaterThanOrEqual(4.5);
  }
});

test("expense hints and keyboard focus keep contrast across appearance modes", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 800 });
  await page.goto("/preview");
  const appearance = page.getByLabel("Appearance");

  const assertPlaceholders = async () => {
    const colors = await page.locator(".entry").evaluate((form) => {
      const amount = form.querySelector(".expression");
      const note = form.querySelector('.meta input[placeholder="Optional"]');
      const background = getComputedStyle(form).backgroundColor;
      const amountStyle = getComputedStyle(amount, "::placeholder");
      const noteStyle = getComputedStyle(note, "::placeholder");
      return {
        background,
        amount: { color: amountStyle.color, opacity: amountStyle.opacity },
        note: { color: noteStyle.color, opacity: noteStyle.opacity },
      };
    });
    expect(colors.amount.opacity).toBe("1");
    expect(colors.note.opacity).toBe("1");
    expect(contrastRatio(colors.amount.color, colors.background)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(colors.note.color, colors.background)).toBeGreaterThanOrEqual(4.5);
  };
  const assertFocusRing = async (control) => {
    await control.focus();
    await page.keyboard.press("Tab");
    await page.keyboard.press("Shift+Tab");
    const colors = await control.evaluate((element) => {
      const style = getComputedStyle(element);
      const root = getComputedStyle(element.closest(".grove"));
      return {
        background: style.backgroundColor,
        ring: root.getPropertyValue("--focus-ring").trim(),
        inner: root.getPropertyValue("--focus-inner").trim(),
        visible: element.matches(":focus-visible"),
      };
    });
    expect(colors.visible).toBe(true);
    const target = colors.background;
    expect(
      Math.max(
        contrastRatio(normalizeColor(colors.ring), target),
        contrastRatio(normalizeColor(colors.inner), target),
      ),
    ).toBeGreaterThanOrEqual(3);
  };

  for (const theme of ["light", "dark"]) {
    await appearance.selectOption(theme);
    await assertPlaceholders();

    await page.getByRole("button", { name: "Activity", exact: true }).click();
    await assertFocusRing(page.getByLabel("Search activity"));
    await page.getByRole("button", { name: "Home", exact: true }).click();
    await assertFocusRing(page.locator(".entry .picks button[aria-pressed='true']").first());
  }

  await page.setViewportSize({ width: 390, height: 844 });
  const brandedAccount = page.locator(".mobile .account-list button[data-provider='gcash']");
  for (const theme of ["light", "dark"]) {
    await appearance.selectOption(theme);
    await assertFocusRing(brandedAccount);
  }

  await page.emulateMedia({ colorScheme: "dark" });
  await appearance.selectOption("system");
  await assertPlaceholders();
});

test("a provider logo stays with a custom account name", async ({ page }) => {
  await page.goto("/preview");
  await page.getByRole("button", { name: "Wallet", exact: true }).click();
  await page.getByRole("button", { name: "Add account" }).click();
  await page.getByPlaceholder("Search providers").fill("maya");
  const maya = page.getByRole("button", { name: "Maya", exact: true });
  await expect(maya.locator(".bank")).toHaveCSS("background-image", /maya.png/);
  await maya.click();
  await page.getByLabel("Account name").fill("Allowance");
  await page.getByRole("button", { name: "Save account" }).click();
  const row = page.locator(".workspace .account-list button").filter({ hasText: "Allowance" });
  await expect(row.locator(".bank")).toHaveAttribute("data-bank", "maya");
  await expect(row.locator(".bank")).toHaveCSS("background-image", /maya.png/);
});

test("the daily ledger does not request the welcome portrait", async ({ page }) => {
  const welcomeRequests = [];
  page.on("request", (request) => {
    if (request.url().includes("kuwi-welcome")) welcomeRequests.push(request.url());
  });

  await page.goto("/preview");
  await expect(page.getByRole("heading", { name: "Hi, Anthony" })).toBeVisible();
  expect(welcomeRequests).toEqual([]);
});

test("selected account follows a phone expense through save, edit and undo", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await page.goto("/preview");
  await page.getByRole("button", { name: "Wallet", exact: true }).click();
  await page.locator(".workspace .account-list button").filter({ hasText: "Travel fund" }).click();
  const add = page.getByLabel("Add expense");
  await add.click();
  await expect(page.getByLabel("Pay from")).toHaveValue("Travel fund");
  const save = page.getByRole("button", { name: "Save expense" });
  await expect(save).toBeInViewport({ ratio: 1 });
  const amount = page.getByLabel("Amount or calculation");
  await amount.fill("45");
  await page.keyboard.press("Escape");
  await expect(add).toBeFocused();
  await add.click();
  await expect(amount).toHaveValue("45");
  await save.click();
  await expect(page.locator(".transaction").first()).toContainText("$45.00");
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.locator(".transaction")).toHaveCount(1);
  await page.locator(".transaction").first().click();
  await page.getByRole("button", { name: "Edit expense" }).click();
  await expect(amount).toHaveValue("15.00");
  await amount.fill("12.35");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.locator(".transaction")).toHaveCount(1);
  await expect(page.locator(".transaction")).toContainText("$12.35");
});

test("chart filters by currency until explicitly cleared", async ({ page }) => {
  await page.goto("/preview");
  await page.locator(".bars button").nth(2).click();
  await expect(page.getByLabel("Filter currency")).toHaveValue("PHP");
  await expect(page.locator(".transaction")).toHaveCount(0);
  await page.getByLabel("Filter currency").selectOption("");
  await expect(page.locator(".transaction")).toContainText("Travel SIM");
});

test("provider choice and close preserve the entire account draft", async ({ page }) => {
  await page.goto("/preview");
  await page.getByRole("button", { name: "Wallet", exact: true }).click();
  const add = page.getByRole("button", { name: "Add account" });
  await add.click();
  await page.locator("#newAccountName").fill("Trip");
  await page.locator("#newAccountCurrency").selectOption("USD");
  await page.locator("#newAccountType").selectOption("credit");
  await page.locator("#newOpeningBalance").fill("500");
  await page.locator("#newCreditLimit").fill("3000");
  await page.getByRole("button", { name: "BPI", exact: true }).click();
  await page.getByRole("button", { name: "Close", exact: true }).click();
  await add.click();
  await expect(page.locator("#newAccountName")).toHaveValue("Trip");
  await expect(page.locator("#newAccountCurrency")).toHaveValue("USD");
  await expect(page.locator("#newOpeningBalance")).toHaveValue("500");
  await expect(page.locator("#newCreditLimit")).toHaveValue("3000");
  await page.getByRole("button", { name: "Discard draft" }).click();
  await add.click();
  await expect(page.locator("#newOpeningBalance")).toHaveValue("0");
  await expect(page.locator("#newAccountName")).toHaveValue("");
});

test("a draft keeps its account and asks before posting outside the selected account", async ({ page }) => {
  await page.goto("/preview");
  const amount = page.getByLabel("Amount or calculation");
  await amount.fill("22");
  await page.locator(".sidebar .account-list button").filter({ hasText: "Travel fund" }).click();
  await expect(page.getByLabel("Pay from")).toHaveValue("GCash");
  await expect(page.locator(".account-warning")).toContainText("Travel fund");
  page.once("dialog", (dialog) => dialog.dismiss());
  await page.getByRole("button", { name: "Save expense" }).click();
  await expect(amount).toHaveValue("22");
  await expect(page.locator(".notice")).toHaveCount(0);
  await page.getByRole("button", { name: "Reset" }).click();
  await expect(page.getByLabel("Pay from")).toHaveValue("Travel fund");
});

test("unavailable provider art has a readable fallback", async ({ page }) => {
  await page.route("**/grove/maya.png", (route) => route.abort());
  await page.goto("/preview");
  await page.getByRole("button", { name: "Wallet", exact: true }).click();
  await page.getByRole("button", { name: "Add account" }).click();
  await expect(page.getByRole("button", { name: "Maya", exact: true }).locator(".bank")).toHaveText("MA");
});

test("Wallet preserves a credit draft across views and identifies each invalid amount", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await page.goto("/preview");
  const wallet = page.getByRole("button", { name: "Wallet", exact: true });
  await wallet.click();
  await page.getByRole("button", { name: "Add account" }).click();
  await page.locator("#newAccountName").fill("Trip card");
  await page.locator("#newAccountType").selectOption("credit");
  const opening = page.locator("#newOpeningBalance");
  const limit = page.locator("#newCreditLimit");
  await opening.fill("10.222");
  await limit.fill("-20");
  await page.getByRole("button", { name: "Home", exact: true }).click();
  await expect(opening).toBeHidden();
  await wallet.click();
  await expect(opening).toHaveValue("10.222");
  await expect(limit).toHaveValue("-20");
  await expect(page.locator("#newAccountName")).toHaveValue("Trip card");
  const save = page.getByRole("button", { name: "Save account" });
  await save.click();
  await expect(opening).toBeFocused();
  await expect(opening).toHaveAttribute("aria-describedby", "openingBalance-error");
  await expect(limit).toHaveAttribute("aria-describedby", "creditLimit-error");
  await expect(page.locator("#openingBalance-error")).toContainText("Amount owed");
  await expect(page.locator("#creditLimit-error")).toContainText("Credit limit");
  for (const theme of ["dark", "light"]) {
    await page.getByLabel("Appearance").selectOption(theme);
    const colors = await page.locator("#creditLimit-error").evaluate((el) => [
      getComputedStyle(el).color,
      getComputedStyle(el.closest("form")).backgroundColor,
    ]);
    expect(contrastRatio(...colors)).toBeGreaterThanOrEqual(4.5);
  }
  await opening.fill("10");
  await save.click();
  await expect(limit).toBeFocused();
  await expect(page.locator("#openingBalance-error")).toHaveCount(0);
  await limit.fill("100");
  await save.click();
  await expect(page.locator(".wallet-detail dl")).toContainText("₱100.00");
});

test("phone account details follow the selection and privacy setting", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/preview");
  await page.getByRole("button", { name: "Wallet", exact: true }).click();
  const details = page.locator(".wallet-detail dl");
  await page.getByLabel("Account details").selectOption("Metrobank Card");
  await expect(details).toBeVisible();
  await expect(details).toContainText("₱3,250.00");
  await expect(details).toContainText("₱50,000.00");
  await page.getByLabel("Hide balances").click();
  await expect(details.locator("dd")).toHaveText(["••••••", "••••••"]);
  await page.getByLabel("Show balances").click();
  await page.getByLabel("Account details").selectOption("Cash");
  await expect(details).toContainText("Opening balance");
  await expect(details).toContainText("₱2,350.00");
});

test("short phone Tab order follows the keypad before the extra fields", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/preview");
  await page.getByLabel("Add expense").click();
  await page.locator(".picks button").last().focus();
  await page.keyboard.press("Tab");
  await expect(page.locator(".keys button").first()).toBeFocused();
  await page.locator(".keys button").last().focus();
  await page.keyboard.press("Tab");
  await expect(page.locator(".entry-fields > label:not(.pay) select")).toBeFocused();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator(".meta + .keys")).toBeVisible();
  await page.locator(".picks button").last().focus();
  await page.keyboard.press("Tab");
  await expect(page.locator(".entry-fields > label:not(.pay) select")).toBeFocused();
});

test("weekday labels fit at desktop size and with doubled phone text", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/preview");
  const days = page.locator(".bars button");
  await expect(days.first()).toHaveCSS("font-size", "12px");
  await page.setViewportSize({ width: 320, height: 568 });
  await days.evaluateAll((buttons) => buttons.forEach((button) => { button.style.fontSize = "24px"; }));
  await expect(page.locator(".weekday-short").first()).toBeVisible();
  await expect(days).toHaveText(Array(7).fill(/^[A-Z]$/), { useInnerText: true });
  expect(await days.evaluateAll((buttons) => buttons.every((b) => b.scrollWidth <= b.clientWidth))).toBe(true);
});
