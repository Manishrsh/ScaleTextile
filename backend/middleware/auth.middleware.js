const UserSession = require('../models/UserSession.model');
const User = require('../models/User.model');
const Role = require('../models/Role.model');

const authenticateUser = async (req, res, next) => {
  try {
    // Check for token in cookies first, then Authorization header
    let token = req.cookies.session_token;
    
    if (!token) {
      const authHeader = req.headers.authorization;
      if (authHeader && authHeader.startsWith('Bearer ')) {
        token = authHeader.substring(7);
      }
    }

    if (!token) {
      return res.status(401).json({ error: 'Authentication required' });
    }

    // Find session
    const session = await UserSession.findOne({ session_token: token });
    if (!session) {
      return res.status(401).json({ error: 'Invalid session' });
    }

    // Check expiry
    const now = new Date();
    const expiresAt = new Date(session.expires_at);
    if (expiresAt < now) {
      await UserSession.deleteOne({ _id: session._id });
      return res.status(401).json({ error: 'Session expired' });
    }

    // Find user
    const user = await User.findOne({ user_id: session.user_id }, { _id: 0 })
      .populate('role_id')
      .populate('factory_id');
    
    if (!user || !user.is_active) {
      return res.status(401).json({ error: 'User not found or inactive' });
    }

    // Attach user to request
    req.user = user;
    next();
  } catch (error) {
    console.error('Auth middleware error:', error);
    res.status(500).json({ error: 'Authentication failed' });
  }
};

const checkRole = (allowedRoles) => {
  return async (req, res, next) => {
    try {
      if (!req.user || !req.user.role_id) {
        return res.status(403).json({ error: 'Access denied' });
      }

      const roleName = req.user.role_id.name;
      if (!allowedRoles.includes(roleName)) {
        return res.status(403).json({ error: 'Insufficient permissions' });
      }

      next();
    } catch (error) {
      console.error('Role check error:', error);
      res.status(500).json({ error: 'Permission check failed' });
    }
  };
};

const checkPermission = (requiredPermission) => {
  return async (req, res, next) => {
    try {
      if (!req.user || !req.user.role_id) {
        return res.status(403).json({ error: 'Access denied' });
      }

      const permissions = req.user.role_id.permissions;
      if (!permissions || !permissions.apis) {
        return res.status(403).json({ error: 'No permissions configured' });
      }

      if (!permissions.apis.includes(requiredPermission)) {
        return res.status(403).json({ error: 'Insufficient API permissions' });
      }

      next();
    } catch (error) {
      console.error('Permission check error:', error);
      res.status(500).json({ error: 'Permission check failed' });
    }
  };
};

module.exports = {
  authenticateUser,
  checkRole,
  checkPermission
};