import { expect, test } from '@playwright/test';
import { fixtures } from '../../fixtures';

test('预览页列出所有 fixture，且没有报错', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));

  await page.goto('/');

  await expect(page.locator('#cards li')).toHaveCount(fixtures.length);
  expect(errors).toEqual([]);
});
