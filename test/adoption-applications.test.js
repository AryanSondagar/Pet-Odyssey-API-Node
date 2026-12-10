const assert = require('node:assert/strict');
const { once } = require('node:events');
const { test } = require('node:test');
const cookieParser = require('cookie-parser');
const express = require('express');
const { startMongoReplicaSet, stopMongoReplicaSet } = require('./helpers/mongo');

process.env.JWT_SECRET = 'adoption-applications-test-secret';

const { createAccessToken } = require('./helpers/auth');
const { createCsrfToken } = require('../src/common/utils/csrf');
const { requireBrowserRequest } = require('../src/common/middleware/browser-request.middleware');
const { publicRouter, adminRouter } = require('../src/modules/adoption/adoption.routes');
const Pet = require('../src/modules/adoption/adoption.model');

test('submitted adoption data is available only to administrators', async (t) => {
  const mongo = await startMongoReplicaSet('pet-odyssey-adoption-applications-test');
  t.after(() => stopMongoReplicaSet(mongo));

  const { insertedId: petId } = await Pet.collection.insertOne({ petName: 'Milo' });
  const origin = 'http://localhost:4200';
  const app = express();
  app.use(express.json(), cookieParser());
  app.use('/api', requireBrowserRequest([origin]));
  app.use('/api/pets', publicRouter);
  app.use('/api/admin/pets', adminRouter);
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const api = `http://127.0.0.1:${server.address().port}/api`;

  const csrfToken = createCsrfToken();
  const form = {
    petId: petId.toString(),
    name: 'Test Applicant',
    email: 'applicant@example.test',
    phone: '1234567890',
    address: '10 Test Street',
    reason: 'I have space and time to care for Milo.',
    isAdult: true,
    hasPets: false,
  };
  const submitted = await fetch(`${api}/pets/apply`, {
    method: 'POST',
    headers: { Origin: origin, 'Content-Type': 'application/json', Cookie: `csrfToken=${csrfToken}`, 'X-CSRF-Token': csrfToken },
    body: JSON.stringify(form),
  });
  assert.equal(submitted.status, 201);
  const { data: application } = await submitted.json();

  const applicationsUrl = `${api}/admin/pets/applications`;
  const unauthorized = await fetch(applicationsUrl);
  assert.equal(unauthorized.status, 401);
  assert.equal('data' in await unauthorized.json(), false);
  const member = await fetch(applicationsUrl, {
    headers: { Cookie: `accessToken=${createAccessToken(petId.toString())}` },
  });
  assert.equal(member.status, 403);
  assert.equal('data' in await member.json(), false);

  const admin = await fetch(applicationsUrl, {
    headers: { Cookie: `accessToken=${createAccessToken(petId.toString(), 'admin')}` },
  });
  assert.equal(admin.status, 200);
  assert.equal(admin.headers.get('Cache-Control'), 'no-store');
  assert.deepEqual(await admin.json(), { success: true, data: [{
    ...form, _id: application._id, petName: 'Milo', status: 'pending', createdAt: application.createdAt,
  }] });
});
