import assert from 'node:assert/strict';
import test from 'node:test';
import { openGuest } from './browser.mjs';

const expert = {
  id: 'expert', displayName: 'KTV Minh Anh', specialtyTier: 'PHYSIOTHERAPY',
  acceptsHome: true, acceptsClinic: false, credentials: [], clinicPackages: [],
  homePackages: [
    { id: 'short', name: 'Gói ngắn', durationMinutes: 30, priceVnd: 150000 },
    { id: 'long', name: 'Gói dài', durationMinutes: 60, priceVnd: 250000 },
  ],
  minPriceVnd: 150000, yearsOfExperience: 5, ratingCount: 0,
  district: 'Hải Châu', distanceKm: 5, withinServiceRadius: true,
  maxRadiusKm: 10, freeTravelRadiusKm: 3, extraKmFeeVnd: 10000,
  estimatedTravelFeeVnd: 20000,
};
const slot = { startTime: '09:30', endTime: '10:00', available: true };
const proceed = 'Tiếp tục sàng lọc';
const text = (page, label) => page.getByText(label, { exact: true });

async function openDetail(t, {
  time = '09:00',
  slots = () => [slot],
  profile = expert,
  reviews = route => route.fulfill({ json: { items: [] } }),
} = {}) {
  const page = await openGuest(t, [profile]);
  await page.clock.install({ time: new Date(`2026-12-31T${time}:00+07:00`) });
  await page.route('**/experts/expert**', route => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith('/reviews')) return reviews(route);
    if (url.pathname.endsWith('/availability-slots')) {
      return route.fulfill({ json: {
        slotSource: 'SCHEDULE_ONLY', slots: slots(url.searchParams.get('date')),
      } });
    }
    return route.fulfill({ json: profile });
  });
  await text(page, profile.displayName).click();
  await text(page, 'Hồ sơ chuyên gia').waitFor();
  return page;
}

async function selectSlot(page) {
  await text(page, slot.startTime).click();
  await text(page, proceed).waitFor();
}

async function changeAddress(page) {
  await text(page, 'Đổi').filter({ visible: true }).click();
  await text(page, 'Quận Thanh Khê, Đà Nẵng').click();
}

const review = { id: 'review', authorName: 'An', rating: 5, comment: 'Hướng dẫn rất kỹ.' };
const ratedExpert = { ...expert, ratingCount: 1, ratingAvg: 5 };

test('a review network failure offers retry instead of claiming there are no comments', async t => {
  let attempts = 0;
  const page = await openDetail(t, {
    profile: ratedExpert,
    reviews: route => ++attempts === 1
      ? route.abort('failed')
      : route.fulfill({ json: { items: [review] } }),
  });
  await selectSlot(page);
  const error = text(page, 'Không tải được đánh giá.');
  const empty = page.getByText(/Nhận xét văn bản chi tiết|Chưa có nhận xét chi tiết/);
  await error.or(empty).waitFor();
  assert.equal(await empty.isVisible(), false);
  await text(page, 'Thử lại').click();
  await text(page, review.comment).waitFor();
  assert.equal(await error.isVisible(), false);
  assert.equal(await text(page, proceed).locator('..').getAttribute('aria-disabled'), null);
  assert.equal(await text(page, proceed).isVisible(), true);
});

test('slow reviews allow slot selection and survive an address change without refetching', async t => {
  const gate = Promise.withResolvers();
  let requests = 0;
  const page = await openDetail(t, {
    profile: ratedExpert,
    reviews: async route => {
      requests++;
      await gate.promise;
      await route.fulfill({ json: { items: [review] } });
    },
  });
  try {
    await selectSlot(page);
    await text(page, 'Đang tải đánh giá...').waitFor();
    await Promise.all([
      page.waitForResponse('**/experts/expert?lat=16.0668&**'),
      changeAddress(page),
    ]);
  } finally {
    gate.resolve();
  }
  await text(page, review.comment).waitFor();
  assert.equal(requests, 1);
  assert.equal(await text(page, proceed).isVisible(), true);
});

const dualModeExpert = {
  ...expert,
  acceptsClinic: true,
  clinicPackages: [{ ...expert.homePackages[0], id: 'clinic' }],
  clinicAddress: '12 Nguyễn Văn Thoại',
};

test('the district and travel distance reflect the active service mode', async t => {
  const page = await openDetail(t, {
    profile: { ...dualModeExpert, clinicDistrict: 'Sơn Trà' },
  });
  const origin = text(page, 'Hải Châu · Cách bạn ~5 km');
  await origin.waitFor();
  await text(page, 'Tại phòng (1)').click();
  assert.equal(await text(page, 'Sơn Trà').isVisible(), true);
  assert.equal(await origin.isVisible(), false);
  await text(page, 'Tại nhà (2)').click();
  await origin.waitFor();
  assert.equal(await text(page, 'Sơn Trà').isVisible(), false);
});

test('an unknown clinic district never falls back to the home origin', async t => {
  const page = await openDetail(t, {
    profile: { ...dualModeExpert, clinicDistrict: null },
  });
  await text(page, 'Tại phòng (1)').click();
  await text(page, dualModeExpert.clinicAddress).waitFor();
  assert.equal(await text(page, expert.district).isVisible(), false);
});

test('changing address hides old fee and distance and locks continuation until radius is known', async t => {
  const page = await openDetail(t);
  await selectSlot(page);
  const fee = text(page, '+20.000đ phí di chuyển dự kiến');
  await fee.waitFor();
  const gate = Promise.withResolvers();
  await page.route('**/experts/expert?lat=16.0668&**', async route => {
    await gate.promise;
    await route.fulfill({ json: { ...expert, distanceKm: 12, withinServiceRadius: false } });
  });
  await Promise.all([
    page.waitForRequest('**/experts/expert?lat=16.0668&**'),
    changeAddress(page),
  ]);
  assert.deepEqual({
    fee: await fee.isVisible(),
    distance: await page.getByText(/Cách bạn ~5 km/).isVisible(),
    disabled: await text(page, proceed).locator('..').getAttribute('aria-disabled'),
  }, { fee: false, distance: false, disabled: 'true' });
  gate.resolve();
  await text(page, 'Ngoài bán kính').waitFor();
  assert.equal(await text(page, 'Ngoài bán kính').locator('..').getAttribute('aria-disabled'), 'true');
});

test('valid address refresh keeps a still-available slot', async t => {
  const page = await openDetail(t);
  await selectSlot(page);
  await page.route('**/experts/expert?lat=16.0668&**', route => route.fulfill({
    json: { ...expert, distanceKm: 4, estimatedTravelFeeVnd: 10000 },
  }));
  await changeAddress(page);
  await text(page, '+10.000đ phí di chuyển dự kiến').waitFor();
  await text(page, slot.startTime).waitFor();
  assert.equal(await text(page, proceed).isVisible(), true);
  assert.equal(await text(page, proceed).locator('..').getAttribute('aria-disabled'), null);
});

test('pressing the selected service tab retains the package and slot', async t => {
  const page = await openDetail(t);
  await text(page, 'Gói dài').click();
  await selectSlot(page);
  await text(page, 'Tại nhà (2)').click();
  assert.equal(await text(page, '60 phút · Tại nhà').isVisible(), true);
  assert.equal(await text(page, proceed).isVisible(), true);
});

test('a slot eligible at exactly 30 minutes expires at the next VN minute', async t => {
  const page = await openDetail(t);
  await selectSlot(page);
  await page.clock.fastForward(60_000);
  await text(page, 'Chọn giờ hẹn').waitFor();
  assert.equal(await text(page, slot.startTime).locator('..').getAttribute('aria-disabled'), 'true');
});

test('continuation rechecks time even before a delayed timer fires', async t => {
  const page = await openDetail(t);
  await selectSlot(page);
  await page.clock.setSystemTime(new Date('2026-12-31T09:20:00+07:00'));
  await text(page, proceed).click();
  await text(page, 'Chọn giờ hẹn').waitFor();
  assert.equal(await text(page, 'Hồ sơ chuyên gia').isVisible(), true);
});

test('foreground revalidates the selected slot against updated hours', async t => {
  let hours = [slot];
  const page = await openDetail(t, { slots: () => hours });
  await selectSlot(page);
  hours = [{ startTime: '11:00', endTime: '11:30', available: true }];
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await text(page, '11:00').waitFor();
  assert.equal(await text(page, 'Chọn giờ hẹn').isVisible(), true);
});

test('VN midnight rolls the seven dates forward and loads the new day', async t => {
  const page = await openDetail(t, {
    time: '23:59', slots: date => date === '2027-01-01' ? [slot] : [],
  });
  await page.getByText(/Chuyên gia nghỉ/).waitFor();
  await page.clock.fastForward(60_000);
  await text(page, '07').waitFor();
  assert.equal(await text(page, '31').isVisible(), false);
  await selectSlot(page);
});

test('clinic-only expert disables Home tab and auto-selects Clinic tab', async t => {
  const clinicOnly = {
    ...expert,
    acceptsHome: false,
    acceptsClinic: true,
    homePackages: [],
    clinicPackages: [{ id: 'clinic-1', name: 'Trị liệu tại phòng', durationMinutes: 60, priceVnd: 320000 }],
    clinicAddress: '48 Hoàng Diệu',
    clinicDistrict: 'Quận Hải Châu, Đà Nẵng',
  };
  const page = await openDetail(t, { profile: clinicOnly });
  await text(page, 'Trị liệu tại phòng').waitFor();
  assert.equal(await text(page, 'Tại nhà (0)').locator('..').getAttribute('aria-disabled'), 'true');
  assert.equal(await text(page, 'Tại phòng (1)').locator('..').getAttribute('aria-disabled'), null);
});

test('missing base coordinates warn and disable continuation in Home mode', async t => {
  const page = await openDetail(t, {
    profile: { ...expert, distanceKm: null, withinServiceRadius: null, estimatedTravelFeeVnd: null },
  });
  await text(page, 'Chưa cập nhật tọa độ gốc').waitFor();
  await text(page, 'Chưa hỗ trợ').waitFor();
  assert.equal(await text(page, 'Chưa hỗ trợ').locator('..').getAttribute('aria-disabled'), 'true');
});

test('slots error offers retry and empty schedule displays friendly message', async t => {
  let attempt = 0;
  const page = await openGuest(t, [expert]);
  await page.clock.install({ time: new Date('2026-12-31T09:00:00+07:00') });
  await page.route('**/experts/expert**', route => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith('/reviews')) return route.fulfill({ json: { items: [] } });
    if (url.pathname.endsWith('/availability-slots')) {
      attempt++;
      if (attempt === 1) return route.abort('failed');
      return route.fulfill({ json: { slotSource: 'SCHEDULE_ONLY', slots: [] } });
    }
    return route.fulfill({ json: expert });
  });
  await text(page, expert.displayName).click();
  await text(page, 'Thử lại').waitFor();
  await text(page, 'Thử lại').click();
  await text(page, 'Chuyên gia nghỉ hoặc không có khung giờ trống ngày này.').waitFor();
});

test('renders verified credentials and clears selected slot when switching packages', async t => {
  const page = await openDetail(t, {
    profile: {
      ...expert,
      credentials: [{ id: 'cred-1', title: 'Vật lý trị liệu', verified: true }],
    },
  });
  await text(page, 'Vật lý trị liệu').waitFor();
  await selectSlot(page);
  await text(page, 'Gói dài').click();
  await text(page, 'Chọn giờ hẹn').waitFor();
});

test('unauthenticated continuation opens login screen', async t => {
  const page = await openDetail(t);
  await selectSlot(page);
  await text(page, proceed).click();
  await page.getByPlaceholder('name@example.com').waitFor();
});

test('narrow 360px viewport keeps footer CTA inside screen bounds', async t => {
  const page = await openDetail(t, {
    profile: { ...expert, estimatedTravelFeeVnd: 120000 },
  });
  await page.setViewportSize({ width: 360, height: 800 });
  await selectSlot(page);
  const box = await text(page, proceed).locator('..').boundingBox();
  assert.ok(box, 'CTA button bounding box missing');
  assert.ok(box.x + box.width <= 360.5, `CTA overflows viewport: ${box.x + box.width}`);
});
