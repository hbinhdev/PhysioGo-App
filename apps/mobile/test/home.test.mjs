import assert from 'node:assert/strict';
import test from 'node:test';
import { openGuest } from './browser.mjs';

const text = (page, label) => page.getByText(label, { exact: true });
const search = /\/experts\?/;

function makeExpert(idx, overrides = {}) {
  return {
    id: `expert-${idx}`,
    displayName: `KTV Chuyên Gia ${idx}`,
    avatarUrl: null,
    gender: 'MALE',
    specialtyTier: idx % 2 === 0 ? 'PHYSIOTHERAPY' : 'STRETCHING',
    yearsOfExperience: 4,
    bio: `Mô tả ${idx}`,
    district: 'Quận Hải Châu, Đà Nẵng',
    acceptsHome: true,
    acceptsClinic: true,
    maxRadiusKm: 10,
    ratingAvg: 4.8,
    ratingCount: 10,
    verifiedBadge: true,
    minPriceVnd: 300000,
    distanceKm: 2.5,
    distanceSource: 'HAVERSINE',
    estimatedTravelFeeVnd: 0,
    ...overrides,
  };
}

test('load more handles failure retry and deduplicates returned experts', async (t) => {
  const page1Items = Array.from({ length: 12 }, (_, i) => makeExpert(i + 1));
  const page = await openGuest(t, page1Items);
  await page.route(search, (route) => {
    const url = new URL(route.request().url());
    const p = url.searchParams.get('page');
    if (p === '1') {
      return route.fulfill({
        json: { items: page1Items, total: 14, page: 1, limit: 12 },
      });
    }
    return route.abort('failed');
  });

  // Trigger fresh page 1 with total=14
  await text(page, 'Giãn cơ').first().click();
  await text(page, 'Xem thêm (2)').waitFor();

  await text(page, 'Xem thêm (2)').click();
  await text(page, 'Thử tải thêm lại').waitFor();

  await page.route(search, (route) =>
    route.fulfill({
      json: {
        items: [makeExpert(12), makeExpert(13), makeExpert(14)],
        total: 14,
        page: 2,
        limit: 12,
      },
    }),
  );
  await text(page, 'Thử tải thêm lại').click();
  await text(page, 'KTV Chuyên Gia 14').waitFor();
  assert.equal(await text(page, 'KTV Chuyên Gia 12').count(), 1);
  assert.equal(await text(page, 'Xem thêm (0)').isVisible(), false);
});

test('category card navigates to Experts tab with specialty filter and persists across tab switches', async (t) => {
  const page = await openGuest(t, [makeExpert(1)]);
  const reqPromise = page.waitForRequest(
    (req) => search.test(req.url()) && req.url().includes('specialtyTier=STRETCHING'),
  );
  await page.getByText('Giảm mỏi vai gáy, thư giãn cơ sâu').click();
  const req = await reqPromise;
  assert.equal(new URL(req.url()).searchParams.get('specialtyTier'), 'STRETCHING');

  // Switch back to HOME tab and confirm list header preserves filter context
  await text(page, 'Trang chủ').click();
  await text(page, 'Bộ lọc (1)').waitFor();

  const clearReqPromise = page.waitForRequest(
    (req2) => search.test(req2.url()) && !req2.url().includes('specialtyTier='),
  );
  await text(page, 'Tất cả').click();
  await clearReqPromise;
});

test('filter modal applies price presets and sort options', async (t) => {
  const page = await openGuest(t, [makeExpert(1)]);

  const openAndApply = async (labels) => {
    await page.getByText(/^Bộ lọc/).click();
    for (const label of labels) {
      await text(page, label).click();
    }
    const reqPromise = page.waitForRequest(search);
    await text(page, 'Áp dụng bộ lọc').click();
    return new URL((await reqPromise).url()).searchParams;
  };

  let params = await openAndApply(['Dưới 300k', 'Giá thấp → cao']);
  assert.equal(params.get('maxPrice'), '299999');
  assert.equal(params.has('minPrice'), false);
  assert.equal(params.get('sortBy'), 'PRICE_ASC');

  params = await openAndApply(['300k – 500k']);
  assert.equal(params.get('minPrice'), '300000');
  assert.equal(params.get('maxPrice'), '500000');

  params = await openAndApply(['Trên 500k']);
  assert.equal(params.get('minPrice'), '500001');
  assert.equal(params.has('maxPrice'), false);
});

test('search input debounces query parameter q', async (t) => {
  const page = await openGuest(t, [makeExpert(1)]);
  const reqPromise = page.waitForRequest(
    (req) => search.test(req.url()) && new URL(req.url()).searchParams.get('q') === 'cột sống',
  );
  await page.getByPlaceholder(/Tìm chuyên gia/).fill('cột sống');
  await reqPromise;
});

test('error state retries cleanly and empty state resets filters', async (t) => {
  const page = await openGuest(t, [makeExpert(1)]);

  await page.route(search, (route) => route.abort('failed'), { times: 1 });
  await text(page, 'VLTL / Nắn chỉnh').first().click();
  await text(page, 'Không tải được dữ liệu').waitFor();

  await page.route(search, (route) =>
    route.fulfill({ json: { items: [], total: 0, page: 1, limit: 12 } }),
  );
  await text(page, 'Thử lại').click();
  await text(page, 'Chưa tìm thấy chuyên gia phù hợp').waitFor();

  await page.route(search, (route) =>
    route.fulfill({
      json: { items: [makeExpert(9)], total: 1, page: 1, limit: 12 },
    }),
  );
  const resetReqPromise = page.waitForRequest(
    (req) => search.test(req.url()) && !req.url().includes('specialtyTier='),
  );
  await text(page, 'Xóa bộ lọc').click();
  await resetReqPromise;
  await text(page, 'KTV Chuyên Gia 9').waitFor();
});
