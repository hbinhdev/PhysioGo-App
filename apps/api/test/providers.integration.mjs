import { bookingTests } from './bookings.integration.mjs';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

import { User } from '../dist/modules/auth/entities/user.entity.js';
export async function providerTests({
  customerId,
  images,
  storage,
  db,
  api,
  admin,
  headers,
  get,
  write,
  a,
  b,
}) {
  const account = {
    email: randomUUID() + '@example.org',
    password: randomUUID(),
  };
  await write('provider-accounts', { ...account, role: 'ADMIN' }).expect(400);
  const uid = (await write('provider-accounts', account).expect(201)).body.id;
  try {
    await get('providers', '').expect(401);
    await get('providers', b).expect(403);
    const specialty = (await get('specialties').expect(200)).body.find(
      (s) => s.requiresCertificate,
    );
    const profile = {
      userId: uid,
      type: 'BUSINESS',
      displayName: uid,
      specialtyIds: [specialty.id],
    };
    const { provider, application } = (
      await write('providers', profile).expect(201)
    ).body;
    const p = 'providers/' + provider.id;
    const path = 'provider-applications/' + application.id;
    await write('providers', profile).expect(409);
    const list = await get('providers?search=' + uid).expect(200);
    assert.equal(list.body.data[0].application.status, 'DRAFT');
    await write(path + '/submit', { version: 1 }).expect(409);
    const file = Buffer.from('%PDF-1.4\n%%EOF');
    function upload(version, kind, bytes = file) {
      const r = api
        .post(admin + path + '/documents')
        .set(headers)
        .set('Cookie', a)
        .field('version', String(version))
        .field('kind', kind);
      if (kind === 'CERTIFICATE') r.field('specialtyId', specialty.id);
      return r.attach('file', bytes, 'fake.pdf');
    }
    await upload(1, 'BUSINESS_LICENSE', Buffer.from('bad')).expect(400);
    const png = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAQAAAAECAIAAAAmkwkpAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAAEElEQVQImWNgYPiPhIjiAACOsw/xX0IioQAAAABJRU5ErkJggg==',
      'base64',
    );
    const license = (await upload(1, 'BUSINESS_LICENSE', png).expect(201)).body
      .documentId;
    await write(path + '/submit', { version: 2 }).expect(409);
    const certificate = (await upload(2, 'CERTIFICATE').expect(201)).body
      .documentId;
    const docs = await get(p + '/documents').expect(200);
    assert.equal(docs.body.length, 2);
    assert.ok(!('content' in docs.body[0]));
    const doc = (id) => 'provider-documents/' + id;
    await write(doc(license) + '/access', {}, b).expect(403);
    const downloaded = await write(doc(license) + '/access', {}).expect(200);
    assert.deepEqual(downloaded.body, png);
    assert.ok(!('cloudinaryId' in docs.body[0]));
    const [record] = await db.query(
      'SELECT content, "cloudinaryId" FROM provider_documents WHERE id=$1',
      [license],
    );
    assert.equal(record.content, null);
    assert.ok(record.cloudinaryId);
    assert.deepEqual(
      (await write(doc(certificate) + '/access', {}).expect(200)).body,
      file,
    );
    await write(path + '/submit', { version: 3 }).expect(200);
    const [one, two] = await Promise.all(
      [1, 2].map(() => write(path + '/start-review', { version: 4 })),
    );
    assert.deepEqual(
      [one.status, two.status].sort((x, y) => x - y),
      [200, 409],
    );
    const approve = (version) =>
      write(path + '/approve', {
        version,
        approvedSpecialtyIds: [specialty.id],
        internalNote: 'private',
      });
    await approve(5).expect(409);
    await write(doc(license) + '/approve', { version: 5 }).expect(200);
    await write(doc(certificate) + '/reject', {
      version: 6,
      reason: 'blur',
    }).expect(200);
    await write(path + '/request-update', {
      version: 7,
      requiredDocuments: ['CERTIFICATE'],
      reason: 'blur',
    }).expect(200);
    await write(path + '/submit', { version: 8 }).expect(409);
    const replacement = (await upload(8, 'CERTIFICATE').expect(201)).body
      .documentId;
    await write(path + '/submit', { version: 9 }).expect(200);
    await write(path + '/start-review', { version: 10 }).expect(200);
    await write(doc(replacement) + '/approve', { version: 11 }).expect(200);
    await approve(12).expect(200);
    await approve(12).expect(409);
    assert.equal((await get(p).expect(200)).body.eligible, true);
    assert.equal(
      (await get(path + '/history').expect(200)).body.data.length,
      13,
    );
    const notices = await get(p + '/notifications').expect(200);
    assert.equal(notices.body.data.length, 2);
    assert.ok(!JSON.stringify(notices.body).includes('private'));
    await bookingTests({
      db,
      api,
      admin,
      headers,
      a,
      b,
      get,
      write,
      customerId,
      providerId: provider.id,
      specialtyId: specialty.id,
    });
    await write(p + '/suspend', { version: 2, reason: 'test' }).expect(200);
    assert.equal((await get(p).expect(200)).body.eligible, false);
    await write(p + '/reactivate', { version: 3, reason: 'resolved' }).expect(
      200,
    );
    await write(path + '/reopen', { version: 13, reason: 'renewal' }).expect(
      200,
    );
    assert.equal((await get(p).expect(200)).body.eligible, false);

    const batch = () =>
      api
        .post(admin + path + '/documents')
        .set(headers)
        .set('Cookie', a)
        .field('version', '14')
        .field('kind', 'BUSINESS_LICENSE')
        .attach('files', png, 'a.png')
        .attach('files', png, 'b.png');
    const original = storage.upload;
    let count = 0;
    storage.upload = async (...args) => {
      if (++count === 2) throw new Error('test failure');
      return original(...args);
    };
    await batch().expect(500);
    storage.upload = original;
    assert.equal(images.size, 1);
    const ids = (await batch().expect(201)).body.documentIds;
    assert.equal(ids.length, 2);
    assert.equal(images.size, 3);
    await upload(15, 'BUSINESS_LICENSE', png).expect(409);
    assert.equal(images.size, 3);
    await api
      .post(admin + path + '/documents')
      .set(headers)
      .set('Cookie', a)
      .field('version', '15')
      .field('kind', 'BUSINESS_LICENSE')
      .field('replaceDocumentId', license)
      .attach('file', png, 'new.png')
      .expect(201);
    assert.equal(images.has(record.cloudinaryId), false);
    await write(doc(license) + '/access', {}).expect(404);
    const remove = (v) =>
      api
        .delete(admin + doc(ids[0]) + '?version=' + v)
        .set(headers)
        .set('Cookie', a);
    await remove(15).expect(409);
    await remove(16).expect(200);
    assert.equal(images.size, 2);
    await write(doc(ids[0]) + '/access', {}).expect(404);
    await write(doc(ids[1]) + '/access', {}).expect(200);
  } finally {
    await db.transaction(async (tx) => {
      const target =
        'SELECT id FROM provider_applications WHERE "providerId" IN (SELECT id FROM providers WHERE "userId"=$1)';
      await tx.query('DELETE FROM provider_notifications WHERE "userId"=$1', [
        uid,
      ]);
      for (const table of ['provider_review_histories', 'provider_documents'])
        await tx.query(
          'DELETE FROM ' + table + ' WHERE "applicationId" IN (' + target + ')',
          [uid],
        );
      await tx.query(
        'DELETE FROM provider_applications WHERE id IN (' + target + ')',
        [uid],
      );
      await tx.query('DELETE FROM providers WHERE "userId"=$1', [uid]);
      await tx.delete(User, uid);
    });
  }
}
