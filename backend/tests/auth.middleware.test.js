const test = require('node:test');
const assert = require('node:assert/strict');
const { authenticateUser, authorizeApi, checkPermission, permissionForRequest } = require('../middleware/auth.middleware');
const { prisma } = require('../db');
const UserSession = require('../models/UserSession.model');
const User = require('../models/User.model');

function responseRecorder() {
  return {
    statusCode: 200,
    body: null,
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
  };
}

test('authentication middleware does not trust a pre-populated user object', async () => {
  const res = responseRecorder();
  await authenticateUser({ user: { user_id: 'forged-user' } }, res, () => assert.fail('must not continue'));
  assert.equal(res.statusCode, 401);
});

test('authentication middleware reuses a user verified earlier in the same request', async (context) => {
  const originalSessionFind = UserSession.findOne;
  const originalUserFind = User.findOne;
  context.after(() => {
    UserSession.findOne = originalSessionFind;
    User.findOne = originalUserFind;
  });

  let sessionLookups = 0;
  let userLookups = 0;
  const user = { user_id: 'user-1', is_active: true };
  UserSession.findOne = async () => {
    sessionLookups += 1;
    return { user_id: 'user-1', expires_at: new Date(Date.now() + 60_000) };
  };
  User.findOne = () => {
    userLookups += 1;
    return { populate: async () => user };
  };

  const req = { cookies: { session_token: 'valid-test-token' } };
  const res = responseRecorder();
  let continued = 0;
  await authenticateUser(req, res, () => { continued += 1; });
  await authenticateUser(req, res, () => { continued += 1; });

  assert.equal(continued, 2);
  assert.equal(sessionLookups, 1);
  assert.equal(userLookups, 1);
  assert.equal(res.statusCode, 200);
});

test('permission middleware rejects unauthenticated requests with 401', async () => {
  const res = responseRecorder();
  await checkPermission('api:dashboard.view')({}, res, () => assert.fail('must not continue'));
  assert.equal(res.statusCode, 401);
});

test('permission middleware fails closed for users without an active role grant', async () => {
  const res = responseRecorder();
  await checkPermission('api:dashboard.view')({ user: { role_id: null } }, res, () => assert.fail('must not continue'));
  assert.equal(res.statusCode, 403);
});

test('permission middleware denies inactive roles', async () => {
  const res = responseRecorder();
  await checkPermission('api:dashboard.view')({ user: { role_id: { id: 9, is_active: false } } }, res, () => assert.fail('must not continue'));
  assert.equal(res.statusCode, 403);
});

test('resource policy resolves action from method and protected router', () => {
  assert.deepEqual(permissionForRequest({ method: 'GET', baseUrl: '/api/looms', path: '/7' }), {
    resource: 'looms', action: 'view', code: 'api:looms.view',
  });
  assert.deepEqual(permissionForRequest({ method: 'DELETE', baseUrl: '/api/groups', path: '/7' }), {
    resource: 'groups', action: 'delete', code: 'api:groups.delete',
  });
  assert.deepEqual(permissionForRequest({ method: 'PUT', baseUrl: '/api/settings', path: '/roles/3' }), {
    resource: 'roles', action: 'update', code: 'api:roles.update',
  });
});

test('API authorization returns 403 when the requested action is not granted', async (context) => {
  const original = prisma.role_permissions.findFirst;
  context.after(() => { prisma.role_permissions.findFirst = original; });
  prisma.role_permissions.findFirst = async () => null;
  const res = responseRecorder();
  await authorizeApi({
    method: 'DELETE', baseUrl: '/api/groups', path: '/7',
    user: { role_id: { id: 17, is_active: true, permissions: { apis: [] } } },
  }, res, () => assert.fail('must not continue'));
  assert.equal(res.statusCode, 403);
});

test('repeated permission middleware checks reuse the request result', async (context) => {
  const original = prisma.role_permissions.findFirst;
  context.after(() => { prisma.role_permissions.findFirst = original; });
  let databaseCalls = 0;
  prisma.role_permissions.findFirst = async () => {
    databaseCalls += 1;
    return { permission: { code: 'api:users.view' } };
  };

  const req = { user: { role_id: { id: 23, is_active: true, permissions: { apis: [] } } } };
  const middleware = checkPermission('api:users.view');
  let continued = 0;
  await middleware(req, responseRecorder(), () => { continued += 1; });
  await middleware(req, responseRecorder(), () => { continued += 1; });

  assert.equal(continued, 2);
  assert.equal(databaseCalls, 1);
});

test('normalized grant authorizes the intended API action', async (context) => {
  const original = prisma.role_permissions.findFirst;
  context.after(() => { prisma.role_permissions.findFirst = original; });
  prisma.role_permissions.findFirst = async () => ({ permission: { code: 'api:looms.view' } });
  const res = responseRecorder();
  let continued = false;
  await authorizeApi({
    method: 'GET', baseUrl: '/api/looms', path: '/',
    user: { role_id: { id: 17, is_active: true, permissions: { apis: [] } } },
  }, res, () => { continued = true; });
  assert.equal(continued, true);
  assert.equal(res.statusCode, 200);
});
