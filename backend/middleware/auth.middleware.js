const UserSession = require('../models/UserSession.model');
const User = require('../models/User.model');
const { prisma } = require('../db');
const AUTHENTICATED_REQUEST = Symbol('authenticatedRequest');
// These caches are deliberately short-lived. They coalesce concurrent page
// requests while keeping logout/session and permission changes responsive.
const AUTH_CACHE_TTL_MS = 10 * 1000;
const PERMISSION_CACHE_TTL_MS = 10 * 1000;
const verifiedUserCache = new Map();
const permissionResultCache = new Map();

function trimCache(cache, maxEntries = 1000) {
  while (cache.size > maxEntries) {
    cache.delete(cache.keys().next().value);
  }
}

function getRequestToken(req) {
  let token = req.cookies?.session_token;
  if (!token) {
    const authHeader = req.headers?.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) token = authHeader.substring(7);
  }
  return token;
}

async function loadVerifiedUser(token) {
  const now = Date.now();
  const cached = verifiedUserCache.get(token);
  if (cached && cached.expiresAt > now) return cached.promise;

  const entry = { expiresAt: now + AUTH_CACHE_TTL_MS, promise: null };
  entry.promise = (async () => {
    const session = await UserSession.findOne({ session_token: token });
    if (!session) return null;

    const sessionExpiresAt = new Date(session.expires_at).getTime();
    if (!Number.isFinite(sessionExpiresAt) || sessionExpiresAt < Date.now()) {
      if (session._id != null) await UserSession.deleteOne({ _id: session._id });
      return { sessionExpired: true };
    }

    const user = await User.findOne({ user_id: session.user_id }, { _id: 0 }).populate('role_id');
    if (!user || !user.is_active) return null;
    return { user, sessionExpiresAt };
  })();

  verifiedUserCache.set(token, entry);
  trimCache(verifiedUserCache);

  try {
    const result = await entry.promise;
    if (!result) {
      verifiedUserCache.delete(token);
      return null;
    }
    entry.expiresAt = Math.min(now + AUTH_CACHE_TTL_MS, result.sessionExpiresAt);
    return result;
  } catch (error) {
    verifiedUserCache.delete(token);
    throw error;
  }
}

function clearAuthCache(token) {
  if (token) verifiedUserCache.delete(token);
  else verifiedUserCache.clear();
}

const authenticateUser = async (req, res, next) => {
  if (req[AUTHENTICATED_REQUEST]) return next();

  try {
    const token = getRequestToken(req);
    if (!token) return res.status(401).json({ error: 'Authentication required' });

    const verified = await loadVerifiedUser(token);
    if (verified?.sessionExpired) {
      verifiedUserCache.delete(token);
      return res.status(401).json({ error: 'Session expired' });
    }
    if (!verified) return res.status(401).json({ error: 'Invalid session' });

    req.user = verified.user;
    req[AUTHENTICATED_REQUEST] = true;
    next();
  } catch (error) {
    console.error('Auth middleware error:', error);
    res.status(500).json({ error: 'Authentication failed' });
  }
};

function permissionForRequest(req) {
  const methodActions = { GET: 'view', HEAD: 'view', POST: 'create', PUT: 'update', PATCH: 'update', DELETE: 'delete' };
  const action = methodActions[req.method] || 'view';
  const segments = (req.baseUrl || '').split('/').filter(Boolean);
  let resource = segments[1] || 'settings';
  const routePath = req.path || '/';
  if (resource === 'settings') {
    if (routePath.startsWith('/roles')) resource = 'roles';
    else if (routePath.startsWith('/users')) resource = 'users';
    else if (routePath.startsWith('/permissions')) resource = 'permissions';
    else if (routePath.startsWith('/menus')) resource = 'menus';
    else if (routePath.startsWith('/audit')) resource = 'audit';
    else resource = 'settings';
  }
  return { resource, action, code: `api:${resource}.${action}` };
}

async function hasPermission(user, permissionCode) {
  const role = user?.role_id;
  if (!role || role.is_active === false) return false;
  const roleId = Number(role.id ?? role._id);
  if (!Number.isInteger(roleId)) return false;

  const cacheKey = `${roleId}:${permissionCode}`;
  const now = Date.now();
  const cached = permissionResultCache.get(cacheKey);
  if (cached && cached.expiresAt > now) return cached.promise;

  const entry = { expiresAt: now + PERMISSION_CACHE_TTL_MS, promise: null };
  entry.promise = (async () => {
    const grant = await prisma.role_permissions.findFirst({
      where: {
        role_id: roleId,
        permission: { code: { in: [permissionCode, 'api:*'] }, is_active: true },
      },
      select: { permission: { select: { code: true } } },
    });
    if (grant) return true;

    const legacyApis = Array.isArray(role.permissions?.apis) ? role.permissions.apis : [];
    const rawCode = permissionCode.startsWith('api:') ? permissionCode.slice(4) : permissionCode;
    return legacyApis.includes('*') || legacyApis.includes(rawCode);
  })();
  permissionResultCache.set(cacheKey, entry);
  trimCache(permissionResultCache);
  try {
    return await entry.promise;
  } catch (error) {
    permissionResultCache.delete(cacheKey);
    throw error;
  }
}

const checkPermission = (requiredPermission) => async (req, res, next) => {
  try {
    if (!req.user) return res.status(401).json({ error: 'Authentication required' });

    const permissionCache = req.permissionCache || (req.permissionCache = new Map());
    if (!permissionCache.has(requiredPermission)) {
      permissionCache.set(requiredPermission, hasPermission(req.user, requiredPermission));
    }
    if (!(await permissionCache.get(requiredPermission))) {
      return res.status(403).json({ error: 'Insufficient permissions' });
    }
    next();
  } catch (error) {
    console.error('Permission check error:', error);
    res.status(500).json({ error: 'Permission check failed' });
  }
};

async function hasExplicitPermission(user, permissionCode) {
  const role = user?.role_id;
  const roleId = Number(role?.id ?? role?._id);
  if (!Number.isInteger(roleId) || role?.is_active === false) return false;
  const grant = await prisma.role_permissions.findFirst({
    where: { role_id: roleId, permission: { code: permissionCode, is_active: true } },
    select: { role_id: true },
  });
  if (grant) return true;
  const rawCode = permissionCode.startsWith('api:') ? permissionCode.slice(4) : permissionCode;
  const legacyApis = Array.isArray(role.permissions?.apis) ? role.permissions.apis : [];
  return legacyApis.includes(rawCode);
}

const authorizeApi = async (req, res, next) => {
  if (req.baseUrl === '/api/settings' && req.path === '/navigation') {
    if (!req.user) return res.status(401).json({ error: 'Authentication required' });
    return next();
  }
  const { code } = permissionForRequest(req);
  return checkPermission(code)(req, res, next);
};

const checkRole = () => authorizeApi;

module.exports = {
  authenticateUser,
  clearAuthCache,
  checkRole,
  checkPermission,
  authorizeApi,
  hasPermission,
  hasExplicitPermission,
  permissionForRequest,
};
