import assert from 'node:assert/strict';
import test from 'node:test';
import { openGuest } from './browser.mjs';

const text = (page, label) => page.getByText(label, { exact: true });
const clinicDistrict = 'Quận Sơn Trà, Đà Nẵng';
const baseDistrict = 'Quận Hải Châu, Đà Nẵng';
const search = /\/experts\?/;

async function openClinics(t) {
  const page = await openGuest(t, [{
    id: 'expert', displayName: 'KTV Minh Anh', specialtyTier: 'PHYSIOTHERAPY',
    minPriceVnd: 150000, yearsOfExperience: 5, ratingCount: 0, district: null,
  }]);
  const response = page.waitForResponse(search);
  await text(page, 'Tại phòng khám').click();
  const query = new URL((await response).url()).searchParams;
  assert.equal(query.get('serviceMode'), 'CLINIC');
  assert.equal(query.has('district'), false);
  await text(page, 'KTV Minh Anh').waitFor();
  return page;
}

test('all clinics and missing expert districts do not imply Đà Nẵng', async (t) => {
  const page = await openClinics(t);
  assert.doesNotMatch(await page.locator('body').innerText(), /Đà Nẵng/);
  await text(page, 'Tất cả quận/huyện · Khám tại phòng').click();
  await text(page, 'Quận Sơn Trà').click();
  const request = page.waitForRequest(search);
  await text(page, 'Áp dụng bộ lọc').click();
  assert.equal(new URL((await request).url()).searchParams.get('district'), clinicDistrict);
  await text(page, 'Quận Sơn Trà · Khám tại phòng').waitFor();
});

test('the gender filter can request OTHER', async (t) => {
  const page = await openClinics(t);
  await page.getByText(/· Khám tại phòng$/).click();
  await text(page, 'Giới tính chuyên gia').waitFor();
  assert.equal(await text(page, 'Khác').isVisible(), true);
  await text(page, 'Khác').click();
  const request = page.waitForRequest(search);
  await text(page, 'Áp dụng bộ lọc').click();
  assert.equal(new URL((await request).url()).searchParams.get('gender'), 'OTHER');
});

async function openAvailability(t) {
  const page = await openGuest(t);
  const email = 'expert@example.com';
  await page.route('**/auth/login', route => route.fulfill({ json: {
    id: 'expert', email, role: 'EXPERT', accessToken: 'test', requiresOtp: false,
  } }));
  await page.route('**/users/profile', route => route.fulfill({ json: {
    profileCompleted: true, expertProfile: { verificationStatus: 'APPROVED' },
  } }));
  await page.route('**/users/availability', route => route.fulfill({
    json: route.request().method() === 'PUT' ? route.request().postDataJSON() : {
      acceptsHome: true, acceptsClinic: true, maxRadiusKm: 10, freeTravelRadiusKm: 3,
      extraKmFeeVnd: 15000, bufferMinutes: 15, weeklySlots: [],
      baseLat: 16.06, baseLng: 108.22, district: baseDistrict,
      clinicAddress: '12 Ngô Quyền', clinicDistrict,
    },
  }));
  await text(page, 'Đăng nhập').click();
  await page.getByPlaceholder('name@example.com').fill(email);
  await page.getByPlaceholder('Nhập mật khẩu').fill('Example123!');
  await text(page, 'Tiếp tục').click();
  await text(page, 'Lịch làm').click();
  await text(page, 'Địa chỉ phòng khám công khai').waitFor();
  return page;
}

async function save(page) {
  const request = page.waitForRequest(req => req.method() === 'PUT' && req.url().endsWith('/users/availability'));
  await text(page, 'Lưu cấu hình lịch').click();
  return (await request).postDataJSON();
}

test('choosing a GPS origin clears the old district without inventing a city', async (t) => {
  const page = await openAvailability(t);
  await page.context().grantPermissions(['geolocation']);
  await page.context().setGeolocation({ latitude: 21.03, longitude: 105.85 });
  await text(page, baseDistrict).click();
  await text(page, 'Dùng vị trí GPS hiện tại').click();
  await text(page, 'Vị trí hiện tại (GPS)').waitFor();
  const payload = await save(page);
  assert.equal(payload.baseLat, 21.03);
  assert.equal(payload.baseLng, 105.85);
  assert.equal(payload.district, null);
  assert.equal(payload.clinicDistrict, clinicDistrict);
});

test('experts can change the clinic district independently of their origin', async (t) => {
  const page = await openAvailability(t);
  assert.equal(await text(page, 'Quận Sơn Trà').isVisible(), true);
  await text(page, 'Quận Thanh Khê').click();
  const payload = await save(page);
  assert.equal(payload.clinicDistrict, 'Quận Thanh Khê, Đà Nẵng');
  assert.equal(payload.district, baseDistrict);
  assert.equal(payload.clinicAddress, '12 Ngô Quyền');
});
