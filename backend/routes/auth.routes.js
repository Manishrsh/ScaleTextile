const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const { v4: uuidv4 } = require('crypto');
const axios = require('axios');
const User = require('../models/User.model');
const UserSession = require('../models/UserSession.model');
const Role = require('../models/Role.model');
const { authenticateUser } = require('../middleware/auth.middleware');

// REMINDER: DO NOT HARDCODE THE URL, OR ADD ANY FALLBACKS OR REDIRECT URLS, THIS BREAKS THE AUTH

// Helper to generate custom user_id
const generateUserId = () => {
  return `user_${uuidv4().replace(/-/g, '').substring(0, 12)}`;
};

// Helper to create session
const createSession = async (userId) => {
  const sessionToken = `session_${uuidv4().replace(/-/g, '')}`;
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
    const { email, password, name, role = 'Weaver' } = req.body;

    // Check if user exists
    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(400).json({ error: 'Email already registered' });
    }

    // Hash password
    const hashedPassword = await bcrypt.hash(password, 10);

    // Get role
    let roleDoc = await Role.findOne({ name: role });
    if (!roleDoc) {
      roleDoc = await Role.findOne({ name: 'Weaver' });
    }

    // Create user
    const userId = generateUserId();
    const newUser = await User.create({
      user_id: userId,
      email,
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
      .populate('role_id')
      .populate('factory_id');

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
    const { email, password } = req.body;

    // Find user
    const user = await User.findOne({ email }).populate('role_id').populate('factory_id');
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
    if (!sessionId) {
      return res.status(400).json({ error: 'Session ID required' });
    }

    // Call Emergent Auth API
    const response = await axios.get(
      'https://demobackend.emergentagent.com/auth/v1/env/oauth/session-data',
      {
        headers: { 'X-Session-ID': sessionId }
      }
    );

    const { email, name, picture } = response.data;

    // Find or create user
    let user = await User.findOne({ email });
    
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
        google_id: response.data.id,
        role_id: roleDoc._id
      });
    } else {
      // Update existing user
      if (!user.google_id) {
        user.google_id = response.data.id;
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
      .populate('role_id')
      .populate('factory_id');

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