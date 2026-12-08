const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { once } = require('node:events');
const { test } = require('node:test');
const bcrypt = require('bcryptjs');
const cookieParser = require('cookie-parser');
const express = require('express');
const { startMongoReplicaSet, stopMongoReplicaSet } = require('./helpers/mongo');

const origin = 'http://localhost:4200';
process.env.JWT_SECRET = 'password-reset-test-secret';
process.env.PASSWORD_RESET_ORIGIN = origin;
process.env.PASSWORD_RESET_FROM = 'Pet Odyssey <accounts@example.test>';
process.env.RESEND_API_KEY = 're_test';

const { requireBrowserRequest } = require('../src/common/middleware/browser-request.middleware');
const authRoutes = require('../src/modules/auth/auth.routes');
const User = require('../src/modules/users/user.model');

test('password reset is private, expiring, single-use and invalidates old refresh sessions', async (t) => {
  const mongo = await startMongoReplicaSet('pet-odyssey-password-reset-test');
  t.after(() => stopMongoReplicaSet(mongo));

  const email = 'account@example.test';
  const oldPassword = 'old-password';
  const newPassword = 'a-longer-replacement-password';
  const { insertedId: userId } = await User.collection.insertOne({
    name: 'Existing User', email, password: await bcrypt.hash(oldPassword, 10), role: 'user',
  });

  const fetch = globalThis.fetch;
  const emails = [];
  t.mock.method(globalThis, 'fetch', (url, options) => {
    assert.equal(url, 'https://api.resend.com/emails');
    assert.equal(options.headers.Authorization, 'Bearer re_test');
    emails.push(JSON.parse(options.body));
    return Promise.resolve(new Response('{}', { status: 200 }));
  });

  const app = express();
  app.use(express.json(), cookieParser(), requireBrowserRequest([origin]));
  app.use('/api/auth', authRoutes);
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const authUrl = `http://127.0.0.1:${server.address().port}/api/auth`;
  const csrfResponse = await fetch(`${authUrl}/csrf`);
  const { csrfToken } = await csrfResponse.json();
  const reusedCsrfResponse = await fetch(`${authUrl}/csrf`, {
    headers: { Cookie: `csrfToken=${csrfToken}` },
  });
  assert.deepEqual(await reusedCsrfResponse.json(), { csrfToken });
  assert.equal(reusedCsrfResponse.headers.get('set-cookie'), null);

  const post = (path, body, extraCookie = '') => fetch(`${authUrl}/${path}`, {
    method: 'POST',
    headers: {
      Origin: origin,
      'Content-Type': 'application/json',
      'X-CSRF-Token': csrfToken,
      Cookie: `csrfToken=${csrfToken}${extraCookie ? `; ${extraCookie}` : ''}`,
    },
    body: JSON.stringify(body),
  });

  const initialLogin = await post('login', { email, password: oldPassword });
  assert.equal(initialLogin.status, 200);
  const refreshCookie = initialLogin.headers.getSetCookie()
    .find((cookie) => cookie.startsWith('refreshToken=')).split(';')[0];

  const responses = await Promise.all([
    post('forgot-password', { email }),
    post('forgot-password', { email }),
    post('forgot-password', { email: 'unknown@example.test' }),
  ]);
  const responsesJson = await Promise.all(responses.map((response) => response.json()));
  for (const response of responses) assert.equal(response.status, 202);
  assert.deepEqual(responsesJson[0], responsesJson[1]);
  assert.deepEqual(responsesJson[0], responsesJson[2]);
  assert.equal(emails.length, 1);
  assert.deepEqual(emails[0].to, [email]);

  const emailLink = (message) => new URL(message.text.match(/https?:\/\/[^\s]+/)[0]);
  const firstLink = emailLink(emails[0]);
  assert.equal(firstLink.origin, origin);
  assert.equal(firstLink.pathname, '/UserLogin/reset-password');
  assert.equal(firstLink.search, '');
  assert.ok(emails[0].html.includes(`href="${firstLink.href}"`));
  assert.ok(emails[0].html.includes(`src="${origin}/assets/image/logo.png"`));
  assert.match(emails[0].html, /This link expires in 30 minutes/);
  const expiredToken = firstLink.hash.slice(1);
  const user = await User.collection.findOne({ _id: userId });
  assert.equal(user.passwordResetTokenHash, createHash('sha256').update(expiredToken).digest('hex'));

  await User.updateOne({ _id: userId }, { passwordResetExpiresAt: new Date(0) });
  const expired = await post('reset-password', { token: expiredToken, password: newPassword });
  assert.equal(expired.status, 400);

  const reissue = await post('forgot-password', { email });
  assert.equal(reissue.status, 202);
  const token = emailLink(emails[1]).hash.slice(1);
  assert.notEqual(token, expiredToken);

  const longUnicodePassword = await post('reset-password', { token, password: '🐾'.repeat(19) });
  assert.equal(longUnicodePassword.status, 400);
  const resetResponses = await Promise.all([
    post('reset-password', { token, password: newPassword }),
    post('reset-password', { token, password: newPassword }),
  ]);
  assert.deepEqual(resetResponses.map((response) => response.status).sort(), [200, 400]);
  assert.equal((await post('refresh', {}, refreshCookie)).status, 401);
  assert.equal((await post('login', { email, password: oldPassword })).status, 401);
  const newLogin = await post('login', { email, password: newPassword });
  assert.equal(newLogin.status, 200);
  const newRefreshCookie = newLogin.headers.getSetCookie()
    .find((cookie) => cookie.startsWith('refreshToken=')).split(';')[0];
  assert.equal((await post('refresh', {}, newRefreshCookie)).status, 200);
});
