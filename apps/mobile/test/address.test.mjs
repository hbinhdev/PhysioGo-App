import assert from 'node:assert/strict';
import test from 'node:test';
import { openGuest } from './browser.mjs';

const home = 'Quận Hải Châu, Đà Nẵng';
const preset = 'Quận Sơn Trà, Đà Nẵng';
const address = '82 Nguyễn Văn Linh';
const place = { placeId: '82', label: address, secondaryText: 'Đà Nẵng' };
const unavailable = 'Không thể tải gợi ý địa chỉ';
const autocomplete = '**/experts/places/autocomplete?*';
const input = (page) => page.getByPlaceholder(/Nhập tên đường/);
const text = (page, label) => page.getByText(label, { exact: true });
const respond = (route, items) => route.fulfill({
  json: { provider: 'GOONG', configured: true, items },
});

async function openPicker(t) {
  const page = await openGuest(t);
  await text(page, home).first().click();
  await input(page).waitFor();
  return page;
}

async function showAddress(page) {
  await page.route(autocomplete, (route) => respond(route, [place]), { times: 1 });
  await input(page).fill('Nguyễn');
  await text(page, address).waitFor();
}

for (const gpsFirst of [true, false]) {
  const winner = gpsFirst ? 'address' : 'GPS';
  test(`earlier completion cannot override a later ${winner} choice`, { timeout: 45_000 }, async (t) => {
    const page = await openPicker(t);
    await showAddress(page);
    await page.evaluate(() => {
      navigator.geolocation.getCurrentPosition = (success) => {
        window.finishGPS = () => success({ coords: { latitude: 16.04, longitude: 108.21 } });
      };
    });
    const details = Promise.withResolvers();
    await page.route('**/experts/places/details?*', (route) => details.resolve(route));
    const gps = () => text(page, 'Dùng vị trí GPS hiện tại').click();
    if (gpsFirst) await gps();
    await text(page, address).click();
    const route = await details.promise;
    if (!gpsFirst) await gps();
    const finishGps = () => page.evaluate(() => window.finishGPS());
    const finishDetails = () => route.fulfill({
      json: { ...place, district: 'Hải Châu', lat: 16.06, lng: 108.22 },
    });
    await (gpsFirst ? finishGps : finishDetails)();
    await page.evaluate(() => new Promise((resolve) => {
      requestAnimationFrame(() => requestAnimationFrame(resolve));
    }));
    assert.equal(await input(page).isVisible(), true, 'stale choice closed the picker');
    await (gpsFirst ? finishDetails : finishGps)();
    await input(page).waitFor({ state: 'hidden' });
    await text(page, gpsFirst ? address : 'Vị trí hiện tại (GPS)').first().waitFor();
  });
}

test('editing hides stale suggestions even while the next lookup is pending', async (t) => {
  const page = await openPicker(t);
  await showAddress(page);
  await page.route(autocomplete, () => {});
  const request = page.waitForRequest(autocomplete);
  await input(page).fill('Hoàng');
  await request;
  assert.equal(await text(page, address).isVisible(), false);
});

test('reopening the picker does not expose the previous results during debounce', async (t) => {
  const page = await openPicker(t);
  await showAddress(page);
  await page.getByLabel('Đóng', { exact: true }).click();
  await input(page).waitFor({ state: 'hidden' });
  await text(page, home).first().click();
  await input(page).waitFor();
  assert.equal(await text(page, address).isVisible(), false);
});

test('timeout removes stale results and offers usable districts', async (t) => {
  const page = await openPicker(t);
  await showAddress(page);
  await page.clock.install();
  await page.route(autocomplete, () => {});
  const failed = page.waitForEvent('requestfailed', (request) => request.url().includes('/places/autocomplete'));
  const request = page.waitForRequest(autocomplete);
  await input(page).fill('Hoàng');
  await request;
  await page.clock.fastForward(10_001);
  await failed;
  assert.equal(await text(page, address).isVisible(), false);
  await page.getByText(unavailable).waitFor();
  await choosePreset(page);
});

async function choosePreset(page) {
  await text(page, preset).click();
  await input(page).waitFor({ state: 'hidden' });
  await text(page, preset).first().waitFor();
}

for (const [scenario, handler] of [
  ['offline', (route) => route.abort('internetdisconnected')],
  ['HTTP failure', (route) => route.fulfill({ status: 503 })],
  ['provider failure', (route) => route.fulfill({ json: { provider: 'FALLBACK', configured: true, items: [] } })],
]) {
  test(`${scenario} differs from zero results and permits district selection`, async (t) => {
    const page = await openPicker(t);
    await page.route(autocomplete, handler);
    await input(page).fill('Hoàng');
    await page.getByText(unavailable).waitFor({ timeout: 2500 });
    assert.equal(await page.getByText('Không tìm thấy địa chỉ chi tiết').isVisible(), false);
    await choosePreset(page);
  });
}

test('a successful empty search offers districts without reporting an outage', async (t) => {
  const page = await openPicker(t);
  await showAddress(page);
  await page.route(autocomplete, (route) => respond(route, []));
  await input(page).fill('Hoàng');
  await page.getByText('Không tìm thấy địa chỉ chi tiết').waitFor();
  assert.equal(await page.getByText(unavailable).isVisible(), false);
  await choosePreset(page);
});

test('Photon suggestion with inline coordinates selects directly without calling details', async (t) => {
  const page = await openPicker(t);
  let detailsCalled = false;
  await page.route('**/experts/places/details?*', (route) => {
    detailsCalled = true;
    return route.abort('failed');
  });
  await page.route(autocomplete, (route) =>
    route.fulfill({
      json: {
        provider: 'PHOTON_OSM',
        configured: true,
        items: [
          {
            placeId: 'photon:W:123:16.06040,108.22160',
            label: 'Đường Bạch Đằng',
            secondaryText: 'Hải Châu, Đà Nẵng',
            district: 'Hải Châu, Đà Nẵng',
            lat: 16.0604,
            lng: 108.2216,
          },
        ],
      },
    }),
  );
  await input(page).fill('Bạch Đằng');
  await text(page, 'Đường Bạch Đằng').click();
  await input(page).waitFor({ state: 'hidden' });
  await text(page, 'Đường Bạch Đằng, Hải Châu, Đà Nẵng').first().waitFor();
  assert.equal(detailsCalled, false);
});
