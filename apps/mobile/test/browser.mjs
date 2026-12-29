import { chromium } from 'playwright-core';

// Start Expo Web on port 8093 before running node --test test/*.test.mjs.
export async function openGuest(t, items = []) {
  const browser = await chromium.launch({ channel: 'chrome' });
  t.after(() => browser.close());
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    timezoneId: 'Asia/Ho_Chi_Minh',
  });
  page.setDefaultTimeout(5000);
  await page.route(/\/experts\?/, route => route.fulfill({
    json: { items, total: items.length, page: 1, limit: 12 },
  }));
  await page.goto('http://localhost:8093');
  const loaded = page.waitForResponse(/\/experts\?/);
  await page.getByText('Khám phá', { exact: true }).click({ timeout: 30000 });
  await loaded;
  return page;
}
