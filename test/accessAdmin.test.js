import assert from 'node:assert/strict';
import test from 'node:test';

process.env.FIREBASE_PROJECT_ID = 'sai-finance-test';
const { accessAdminRouter } = await import('../server/accessAdmin.js');

const fakeResponse = () => ({
  statusCode: 200,
  status(code) { this.statusCode = code; return this; },
  json(value) { this.payload = value; },
});

test('staff cannot list or change account access', () => {
  const guard = accessAdminRouter.stack[0].handle;
  const response = fakeResponse();
  guard({ role: 'staff' }, response, () => assert.fail('Staff passed administrator middleware'));
  assert.equal(response.statusCode, 403);
});

test('the app cannot grant administrator privileges', async () => {
  const route = accessAdminRouter.stack.find((layer) => layer.route?.methods.patch);
  const response = fakeResponse();
  await route.route.stack[0].handle({ params: { uid: 'other-user' }, body: { role: 'admin' } }, response);
  assert.equal(response.statusCode, 400);
});
