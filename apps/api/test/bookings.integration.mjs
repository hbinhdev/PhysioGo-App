import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { User } from '../dist/modules/auth/entities/user.entity.js';
export async function bookingTests({
  db,
  api,
  admin,
  headers,
  a,
  b,
  get,
  write,
  customerId,
  providerId,
  specialtyId,
}) {
  const other = await db
    .getRepository(User)
    .save({
      email: randomUUID() + '@example.org',
      role: 'CUSTOMER',
      passwordHash: 'disabled',
    });
  try {
    const date = new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10);
    const at = (m) =>
      new Date(Date.parse(date + 'T08:00:00+07:00') + 60000 * m).toISOString();
    const shift = async (staff, bed, m = 0) =>
      (
        await write('booking-shifts', {
          providerId,
          specialtyId,
          staff,
          bed,
          start: at(m),
          end: at(240),
          duration: 50,
          buffer: 10,
          price: 250000,
        }).expect(201)
      ).body.id;
    const shiftId = await shift('A', '1');
    const query = '?providerId=' + providerId + '&date=' + date;
    const shifts = await get('booking-shifts' + query).expect(200);
    assert.equal(shifts.body[0].id, shiftId);
    await get('availability' + query, b).expect(403);
    assert.equal(
      (await get('availability' + query).expect(200)).body.length,
      4,
    );
    const body = { shiftId, customerId, start: at(0), source: 'COUNTER' };
    const requests = Array.from({ length: 20 }, () => ({
      ...body,
      requestId: randomUUID(),
    }));
    const results = await Promise.all(
      requests.map((r) => write('bookings', r)),
    );
    assert.equal(results.filter((r) => r.status === 201).length, 1);
    assert.equal(results.filter((r) => r.status === 409).length, 19);
    const i = results.findIndex((r) => r.status === 201);
    const id = results[i].body.id;
    assert.equal(
      (await write('bookings', requests[i]).expect(201)).body.id,
      id,
    );
    await write('bookings', { ...requests[i], start: at(60) }).expect(409);
    for (const [staff, bed] of [
      ['B', '1'],
      ['A', '2'],
    ]) {
      await write('bookings', {
        ...body,
        requestId: randomUUID(),
        shiftId: await shift(staff, bed, 30),
        start: at(30),
        customerId: other.id,
      }).expect(409);
    }
    await write('bookings', {
      ...body,
      shiftId: await shift('C', '3'),
      requestId: randomUUID(),
    }).expect(409);
    const next = (
      await write('bookings', {
        ...body,
        requestId: randomUUID(),
        start: at(60),
      }).expect(201)
    ).body;
    const patch = (id, route, data) =>
      api
        .patch(admin + 'bookings/' + id + '/' + route)
        .set(headers)
        .set('Cookie', a)
        .send(data);
    await patch(id, 'reschedule', {
      shiftId,
      start: at(60),
      version: 1,
    }).expect(409);
    assert.equal(
      (await get('bookings/' + id).expect(200)).body.booking.start,
      at(0),
    );
    await patch(id, 'reschedule', {
      shiftId,
      start: at(120),
      version: 1,
    }).expect(200);
    await patch(id, 'cancel', { version: 1, reason: 'test' }).expect(409);
    await patch(id, 'cancel', { version: 2, reason: 'test' }).expect(200);
    assert.equal(
      (await get('bookings/' + id).expect(200)).body.events.length,
      3,
    );
    assert.equal((await get('bookings' + query).expect(200)).body.length, 2);
    assert.ok(
      (await get('availability' + query).expect(200)).body.some(
        (s) => s.start === at(120),
      ),
    );
    const event = (version, status) =>
      write('bookings/' + next.id + '/events', { version, status });
    await event(1, 'COMPLETED').expect(409);
    await db.query(
      `UPDATE bookings SET "start"=now()-interval '1 hour',"end"=now()-interval '10 minutes',"blockedUntil"=now() WHERE id=$1`,
      [next.id],
    );
    await event(1, 'IN_PROGRESS').expect(201);
    await event(2, 'COMPLETED').expect(201);
    await patch(next.id, 'cancel', { version: 3, reason: 'test' }).expect(409);
    await api
      .patch(admin + 'booking-shifts/' + shiftId + '/close')
      .set(headers)
      .set('Cookie', a)
      .send({})
      .expect(200);
    await write('bookings', { ...body, requestId: randomUUID() }).expect(409);
    console.log('Admin booking integration passed: 1 created, 19 conflicts');
  } finally {
    await db.transaction(async (tx) => {
      await tx.query(
        'DELETE FROM booking_events WHERE "bookingId" IN (SELECT id FROM bookings WHERE "providerId"=$1)',
        [providerId],
      );
      await tx.query('DELETE FROM bookings WHERE "providerId"=$1', [
        providerId,
      ]);
      await tx.query(
        'DELETE FROM audit_logs WHERE "targetId" IN (SELECT id FROM booking_shifts WHERE "providerId"=$1)',
        [providerId],
      );
      await tx.query('DELETE FROM booking_shifts WHERE "providerId"=$1', [
        providerId,
      ]);
      await tx.delete(User, other.id);
    });
  }
}
