import { expect, test } from '@playwright/test';

test.describe('command palette', () => {
  test('opens with Control K, finds a scenario, and navigates to it', async ({ page }) => {
    await page.goto('/');
    await page.keyboard.press('Control+K');
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await page.getByRole('combobox').fill('stampede');
    await expect(page.getByRole('option').first()).toContainText(/stampede/i);
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/(scenarios|learn)\//);
  });

  test('closes with Escape and returns focus to the trigger', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: /Jump to/ }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toBeHidden();
    await expect(page.getByRole('button', { name: /Jump to/ })).toBeFocused();
  });
});

test.describe('flashcards', () => {
  test('starts a session, reveals an answer and grades it', async ({ page }) => {
    await page.goto('/review');
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await page.getByRole('button', { name: 'Start a review session' }).click();
    await expect(page.getByRole('article')).toBeVisible();
    await page.getByRole('button', { name: /Show answer/ }).click();
    await page.getByRole('button', { name: /^Good/ }).click();
    const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('eu-srs') ?? '{}'));
    expect(Object.keys(stored).length).toBe(1);
    const card = Object.values(stored)[0] as { interval: number; reps: number };
    expect(card).toMatchObject({ interval: 1, reps: 1 });
  });
});

test.describe('labs', () => {
  test('runs the saga with a failing shipment and shows the undo order', async ({ page }) => {
    await page.goto('/labs');
    await page.getByRole('button', { name: 'Shipment fails: earlier steps are undone' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Result:' })).toContainText('compensated');
    await expect(page.getByRole('listitem').filter({ hasText: 'undo: Charge payment' })).toBeVisible();
  });

  test('calculates Little’s law from the inputs', async ({ page }) => {
    await page.goto('/labs');
    await page.getByLabel('Requests per second (λ)').fill('100');
    await page.getByLabel('Seconds in the system (W)').fill('0.2');
    await expect(page.locator('#little-title').locator('..').getByRole('status')).toContainText('20 requests in flight');
  });
});

test.describe('filters', () => {
  test('filters the lesson search by module and text together', async ({ page }) => {
    await page.goto('/search');
    const before = await page.getByRole('status').first().textContent();
    await page.getByLabel('Module').selectOption('networking-browser');
    await page.getByRole('searchbox', { name: 'Search lessons' }).fill('dns');
    await expect(page.getByRole('status').first()).not.toHaveText(before ?? '');
    await expect(page.getByRole('link', { name: /DNS|Internet|browser/i }).first()).toBeVisible();
  });

  test('filters scenarios by difficulty', async ({ page }) => {
    await page.goto('/scenarios');
    await page.getByLabel('Difficulty').selectOption('advanced');
    const status = page.getByRole('status').first();
    await expect(status).toContainText(/of \d+ scenarios/);
    const text = (await status.textContent()) ?? '';
    const shown = Number(text.split(' ')[0]);
    expect(shown).toBeGreaterThan(0);
    expect(shown).toBeLessThan(200);
  });
});

test.describe('offline reading', () => {
  test('serves a visited lesson with the network off, and lists it in the offline library', async ({ page, context }) => {
    await page.goto('/learn/linux-git-nginx/linux-git-shell-and-nginx');
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.reload(); // the page is now controlled by the service worker
    await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
    await page.goto('/learn/linux-git-nginx/linux-git-shell-and-nginx');
    await expect(page.locator('.prose')).toBeVisible();

    await context.setOffline(true);
    await page.goto('/learn/linux-git-nginx/linux-git-shell-and-nginx');
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Linux, git, shell scripting and nginx');
    await page.goto('/offline');
    await expect(page.getByText(/lesson[s]? saved on this device/)).toBeVisible();
    await page.getByRole('button', { name: /Read .* offline/ }).first().click();
    await expect(page.locator('#offline-reading')).toBeVisible();
    await context.setOffline(false);
  });
});
