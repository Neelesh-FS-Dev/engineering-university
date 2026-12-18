import { expect, test } from '@playwright/test';

const LESSON = '/learn/linux-git-nginx/linux-git-shell-and-nginx';

test.describe('lesson reader', () => {
  test('draws Mermaid diagrams and keeps their source available', async ({ page }) => {
    await page.goto(LESSON);
    await expect(page.locator('figure.mermaid-figure svg').first()).toBeVisible();
    await expect(page.locator('figure.mermaid-figure details summary').first()).toHaveText('Diagram source');
    await expect(page.locator('pre.mermaid-src')).toHaveCount(0);
  });

  test('highlights a passage, keeps it after reload, and removes it from the list', async ({ page }) => {
    await page.goto(LESSON);
    await page.locator('.prose p').nth(1).waitFor();
    await page.evaluate(() => {
      const p = document.querySelectorAll('.prose p')[1] as HTMLElement;
      p.scrollIntoView({ block: 'center' });
      const text = p.firstChild as Text;
      const range = document.createRange();
      range.setStart(text, 0);
      range.setEnd(text, Math.min(40, text.data.length));
      const sel = window.getSelection()!;
      sel.removeAllRanges();
      sel.addRange(range);
    });
    await page.getByRole('button', { name: 'Highlight', exact: true }).click();
    await expect(page.locator('.prose mark.hl')).not.toHaveCount(0);

    await page.reload();
    await expect(page.locator('.prose mark.hl')).not.toHaveCount(0);
    await expect(page.getByText('Highlights in this lesson (1)')).toBeVisible();

    await page.getByText('Highlights in this lesson (1)').click(); // open the collapsed panel
    await page.getByRole('button', { name: /^Remove highlight/ }).click();
    await expect(page.locator('.prose mark.hl')).toHaveCount(0);
    await expect(page.getByText('Highlights in this lesson (0)')).toBeVisible();
  });

  test('does not show the tutor when no API key is configured', async ({ page, request }) => {
    const status = await request.get('/api/tutor');
    expect(await status.json()).toEqual({ enabled: false });
    const ask = await request.post('/api/tutor', { data: { lessonId: 'L018', question: 'what is nginx' } });
    expect(ask.status()).toBe(503);
    await page.goto(LESSON);
    await expect(page.getByRole('heading', { name: 'Ask the tutor' })).toHaveCount(0);
  });

  test('saves the lesson to the offline library when it opens', async ({ page }) => {
    await page.goto(LESSON);
    await expect.poll(async () => page.evaluate(() => new Promise<number>((resolve) => {
      const open = indexedDB.open('eu-offline', 1);
      open.onsuccess = () => {
        const q = open.result.transaction('lessons').objectStore('lessons').count();
        q.onsuccess = () => resolve(q.result);
      };
      open.onerror = () => resolve(-1);
    })), { timeout: 15_000 }).toBeGreaterThan(0);
  });
});
