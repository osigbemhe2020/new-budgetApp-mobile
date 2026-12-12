import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getAccountUserId, normalizeSessionUser } from './identity';

const base64UrlToken = (claims: Record<string, unknown>) => {
  const payload = Buffer.from(JSON.stringify(claims)).toString('base64url');
  return `header.${payload}.signature`;
};

test('missing runtime userId does not become the string undefined', () => {
  const token = base64UrlToken({ id: 24 });
  const user = normalizeSessionUser({ username: 'Phone Test', email: 'phone@test.com' }, token);

  assert.equal(getAccountUserId(user), '24');
  assert.notEqual(getAccountUserId(user), 'undefined');
});

test('legacy cached UserID is normalized to one account id', () => {
  const token = base64UrlToken({ id: 24 });
  const user = normalizeSessionUser({
    UserID: 24,
    FullName: 'Phone Test',
    Email: 'phone@test.com',
  }, token);

  assert.equal(user?.userId, 24);
  assert.equal(user?.username, 'Phone Test');
  assert.equal(user?.email, 'phone@test.com');
  assert.equal(getAccountUserId(user), '24');
});

test('identity stays absent when no id exists in the user or token', () => {
  const user = normalizeSessionUser({ username: 'Phone Test' }, 'bad.token');

  assert.equal(user, null);
  assert.equal(getAccountUserId(user), null);
});
