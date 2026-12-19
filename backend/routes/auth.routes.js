const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const axios = require('axios');
const User = require('../models/User.model');
const UserSession = require('../models/UserSession.model');
const Role = require('../models/Role.model');
const { authenticateUser, clearAuthCache } = require('../middleware/auth.middleware');

// REMINDER: DO NOT HARDCODE THE URL, OR ADD ANY FALLBACKS OR REDIRECT URLS, THIS BREAKS THE AUTH

// Helper to generate custom user_id
const generateUserId = () => {
  return `user_${crypto.randomBytes(6).toString('hex')}`;
};

// Helper to create session
const createSession = async (userId) => {
  const sessionToken = `session_${crypto.randomBytes(16).toString('hex')}`;
  const expiresAt = new Date();
  expiresAt.setDate(expiresAt.getDate() + 7); // 7 days

  await UserSession.create({
    user_id: userId,
    session_token: sessionToken,
    expires_at: expiresAt
  });

  return sessionToken;
};

// Register
router.post('/register', async (req, res) => {
  try {
    const { email, password, name } = req.body || {};
    const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail) || normalizedEmail.length > 255 ||
        typeof password !== 'string' || password.length < 8 || password.length > 128 ||
        typeof name !== 'string' || !name.trim() || name.length > 100) {
      return res.status(400).json({ error: 'Valid email, name, and password (8–128 characters) are required' });
    }

    // Check if user exists
    const existingUser = await User.findOne({ email: normalizedEmail });
    if (existingUser) {
      return res.status(400).json({ error: 'Email already registered' });
    }

    // Hash password
    const hashedPassword = await bcrypt.hash(password, 10);

    // Public registration always receives the least-privileged standard role.
    const roleDoc = await Role.findOne({ name: 'Weaver' });
    if (!roleDoc) {
      return res.status(503).json({ error: 'Registration is temporarily unavailable' });
    }

    // Create user
    const userId = generateUserId();
    const newUser = await User.create({
      user_id: userId,
      email: normalizedEmail,
      password: hashedPassword,
      name,
      role_id: roleDoc._id
    });

    // Create session
    const sessionToken = await createSession(userId);

    // Set cookie
    res.cookie('session_token', sessionToken, {
      httpOnly: true,
      secure: true,
      sameSite: 'none',
      path: '/',
      maxAge: 7 * 24 * 60 * 60 * 1000
    });

    const userResponse = await User.findOne({ user_id: userId }, { _id: 0, password: 0 })
      .populate('role_id');

    res.json({
      user: userResponse,
      session_token: sessionToken
    });
  } catch (error) {
    console.error('Register error:', error);
    res.status(500).json({ error: 'Registration failed' });
  }
});

// Login
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body || {};
    if (typeof email !== 'string' || typeof password !== 'string') {
      return res.status(400).json({ error: 'Email and password are required' });
    }

    // Find user
    const user = await User.findOne({ email: email.trim().toLowerCase() }).populate('role_id');
    if (!user) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    // Check password
    const isValid = await bcrypt.compare(password, user.password);
    if (!isValid) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    if (!user.is_active) {
      return res.status(403).json({ error: 'Account is inactive' });
    }

    // Create session
    const sessionToken = await createSession(user.user_id);

    // Set cookie
    res.cookie('session_token', sessionToken, {
      httpOnly: true,
      secure: true,
      sameSite: 'none',
      path: '/',
      maxAge: 7 * 24 * 60 * 60 * 1000
    });

    const userResponse = {
      user_id: user.user_id,
      email: user.email,
      name: user.name,
      picture: user.picture,
      role: user.role_id,
      factory: user.factory_id,
      phone: user.phone
    };

    res.json({
      user: userResponse,
      session_token: sessionToken
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'Login failed' });
  }
});

// Google OAuth Session Exchange
router.post('/session', async (req, res) => {
  try {
    const sessionId = req.headers['x-session-id'];
    if (typeof sessionId !== 'string' || !sessionId.trim() || sessionId.length > 4096) {
      return res.status(400).json({ error: 'Valid session ID required' });
    }

    // Call Emergent Auth API
    const response = await axios.get(
      'https://demobackend.emergentagent.com/auth/v1/env/oauth/session-data',
      {
        headers: { 'X-Session-ID': sessionId }
      }
    );

    const identity = response.data;
    const email = typeof identity?.email === 'string' ? identity.email.trim().toLowerCase() : '';
    const name = typeof identity?.name === 'string' ? identity.name.trim() : '';
    const picture = typeof identity?.picture === 'string' ? identity.picture : null;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 255 || !name || name.length > 100) {
      return res.status(401).json({ error: 'OAuth identity is invalid' });
    }

    // Find or create user
    let user = await User.findOne({ email });
    if (user && !user.is_active) return res.status(403).json({ error: 'Account is inactive' });
    
    if (!user) {
      // Get default role
      let roleDoc = await Role.findOne({ name: 'Weaver' });
      if (!roleDoc) {
        roleDoc = await Role.create({
          name: 'Weaver',
          permissions: {
            menus: ['Dashboard', 'Loom Monitoring'],
            apis: ['looms.view']
          }
        });
      }

      const userId = generateUserId();
      user = await User.create({
        user_id: userId,
        email,
        name,
        picture,
        google_id: String(identity.id || ''),
        role_id: roleDoc._id
      });
    } else {
      // Update existing user
      if (!user.google_id) {
        user.google_id = String(identity.id || '');
      }
      if (picture && picture !== user.picture) {
        user.picture = picture;
      }
      await user.save();
    }

    // Create session
    const sessionToken = await createSession(user.user_id);

    // Set cookie
    res.cookie('session_token', sessionToken, {
      httpOnly: true,
      secure: true,
      sameSite: 'none',
      path: '/',
      maxAge: 7 * 24 * 60 * 60 * 1000
    });

    const userResponse = await User.findOne({ user_id: user.user_id }, { _id: 0, password: 0 })
      .populate('role_id');

    res.json({
      user: userResponse,
      session_token: sessionToken
    });
  } catch (error) {
    console.error('Session exchange error:', error);
    res.status(500).json({ error: 'Session exchange failed' });
  }
});

// Get current user
router.get('/me', authenticateUser, async (req, res) => {
  try {
    const userResponse = {
      user_id: req.user.user_id,
      email: req.user.email,
      name: req.user.name,
      picture: req.user.picture,
      role: req.user.role_id,
      factory: req.user.factory_id,
      phone: req.user.phone
    };
    res.json(userResponse);
  } catch (error) {
    console.error('Get user error:', error);
    res.status(500).json({ error: 'Failed to get user' });
  }
});

// Logout
router.post('/logout', authenticateUser, async (req, res) => {
  try {
    const token = req.cookies.session_token || req.headers.authorization?.substring(7);
    if (token) {
      await UserSession.deleteOne({ session_token: token });
      clearAuthCache(token);
    }

    res.clearCookie('session_token', {
      httpOnly: true,
      secure: true,
      sameSite: 'none',
      path: '/'
    });

    res.json({ message: 'Logged out successfully' });
  } catch (error) {
    console.error('Logout error:', error);
    res.status(500).json({ error: 'Logout failed' });
  }
});

module.exports = router;
