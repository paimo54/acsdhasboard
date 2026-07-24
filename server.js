import express from 'express';
import cors from 'cors';
import sqlite3 from 'sqlite3';
import bcrypt from 'bcryptjs';
import path from 'path';
import { fileURLToPath } from 'url';
import jwt from 'jsonwebtoken';
import dotenv from 'dotenv';
import qrcode from 'qrcode';
import cron from 'node-cron';
import getdeviceRouter from './getdevice.js';
import virtualparameterRouter from './virtualparameter.js';
import summonDeviceRouter from './summon-device.js';
import summonDetailDeviceRouter from './summon-detaildevice.js';
import { getDetailDevice } from './getdetaildevice.js';
import vendorManagementRouter from './vendor-management.js';
import dashboardRouter from './dashboard.js';
import deleteDeviceRouter from './delete-device.js';
import wifiSecurityConfigRouter from './wifi-security-config.js';
import ssidConfigRouter from './ssid-config.js';
import wanConfigRouter from './wan-config.js';
import credentialConfigRouter from './credential-config.js';
import rebootDeviceRouter from './reboot-device.js';
import securityConfigRouter from './security-config.js';
import mapSettingsRouter from './map-settings.js';
import mappingDataRouter from './mapping-data.js';
import checkWanRouter from './check-wan.js';
import checkGponEponRouter from './check-gponepon.js';
import addWanPPPRouter from './addwanppp.js';
import addWanBridgeRouter from './addwanbridge.js';
import deleteWanRouter from './delete-wan.js';
import tagManagementRouter from './tag-management.js';
import deleteFaultRouter from './delete-fault.js';
import publicRouter from './public.js';
import portalRouter from './portal.js';
import faultsRouter from './faults.js';
import { mikrotikRouter } from './mikrotik.js';
import { billingRouter } from './billing.js';
import TelegramBotServer from './bot/server-bot.js';
import dockerRouter from './docker.js';
import { whatsappRouter } from './whatsapp.js';
// import { provisioningWanBridge, scheduleProvisioning } from './provisioning-WANBridge.js';

// Initialize Telegram Bot instance
const telegramBot = new TelegramBotServer();


const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load environment variables
dotenv.config();

const app = express();
// Use environment variable PORT or default to 1945 for production
const PORT = process.env.PORT || 1997;

// JWT Configuration
const JWT_SECRET = process.env.JWT_SECRET || 'fallback-secret-key-for-development-only';
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '1h';
const REFRESH_TOKEN_EXPIRES_IN = process.env.REFRESH_TOKEN_EXPIRES_IN || '7d';

// Middleware
app.use(cors());
app.use(express.json({ limit: '50mb' }));


// Serve static files in production (when public folder exists)
const publicPath = path.join(__dirname, 'public');
if (process.env.NODE_ENV === 'production') {
  app.use(express.static(publicPath));
}

// Database setup
const dbPath = path.join(__dirname, 'database.sqlite');
const db = new sqlite3.Database(dbPath, (err) => {
  if (err) {
    console.error('Could not connect to database', err);
  } else {
    initializeDatabase();
  }
});

// Initialize database with tables
function initializeDatabase() {
  // Create users table
  db.run(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      password TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'user',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `, function (err) {
    if (err) {
      console.error('Error creating users table', err);
    } else {

      // Check if admin user exists
      db.get('SELECT * FROM users WHERE username = ?', ['admin'], (err, row) => {
        if (err) {
          console.error('Error checking admin user', err);
        } else if (!row) {
          // Create default admin user if not exists
          bcrypt.hash('admin123', 12, (err, hash) => {
            if (err) {
              console.error('Error hashing password', err);
            } else {
              db.run(
                'INSERT INTO users (username, password, role) VALUES (?, ?, ?)',
                ['admin', hash, 'Superadmin'],
                function (err) {
                  if (err) {
                    console.error('Error creating admin user', err);
                  } else {
                  }
                }
              );
            }
          });
        }
      });
    }
  });

  // Create settings table
  db.run(`
    CREATE TABLE IF NOT EXISTS settings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      key TEXT UNIQUE NOT NULL,
      value TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `, function (err) {
    if (err) {
      console.error('Error creating settings table', err);
    } else {

      // Check if app name setting exists
      db.get('SELECT * FROM settings WHERE key = ?', ['appName'], (err, row) => {
        if (err) {
          console.error('Error checking app name setting', err);
        } else if (!row) {
          // Create default app name if not exists
          db.run(
            'INSERT INTO settings (key, value) VALUES (?, ?)',
            ['appName', 'GenieACS Panel'],
            function (err) {
              if (err) {
                console.error('Error creating app name setting', err);
              } else {
              }
            }
          );
        }
      });

      // Check if genieAcsUrl setting exists
      db.get('SELECT * FROM settings WHERE key = ?', ['genieAcsUrl'], (err, row) => {
        if (err) {
          console.error('Error checking genieAcsUrl setting', err);
        } else if (!row) {
          // Create default genieAcsUrl if not exists
          db.run(
            'INSERT INTO settings (key, value) VALUES (?, ?)',
            ['genieAcsUrl', 'http://localhost:7557/devices'],
            function (err) {
              if (err) {
                console.error('Error creating genieAcsUrl setting', err);
              } else {
              }
            }
          );
        }
      });

      // Check if rxPowerThresholds setting exists
      db.get('SELECT * FROM settings WHERE key = ?', ['rxPowerThresholds'], (err, row) => {
        if (err) {
          console.error('Error checking rxPowerThresholds setting', err);
        } else if (!row) {
          // Create default rxPowerThresholds if not exists
          const defaultThresholds = JSON.stringify({ excellent: -21, fair: -25 });
          db.run(
            'INSERT INTO settings (key, value) VALUES (?, ?)',
            ['rxPowerThresholds', defaultThresholds],
            function (err) {
              if (err) {
                console.error('Error creating rxPowerThresholds setting', err);
              } else {
                console.log('✓ Created default RX Power thresholds');
              }
            }
          );
        }
      });
    }
  });

  // Create mikrotiks table
  db.run(`
    CREATE TABLE IF NOT EXISTS mikrotiks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      host TEXT NOT NULL,
      port INTEGER NOT NULL DEFAULT 8728,
      username TEXT NOT NULL,
      password TEXT NOT NULL,
      status TEXT DEFAULT 'unknown',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  // Create packages table
  db.run(`
    CREATE TABLE IF NOT EXISTS packages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      speed TEXT,
      price REAL NOT NULL,
      description TEXT,
      normal_profile TEXT DEFAULT 'default',
      isolir_profile TEXT DEFAULT 'terisolir',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  // Migrate: add profile columns to packages if not exist
  db.run(`ALTER TABLE packages ADD COLUMN normal_profile TEXT DEFAULT 'default'`, () => {});
  db.run(`ALTER TABLE packages ADD COLUMN isolir_profile TEXT DEFAULT 'terisolir'`, () => {});

  // Create customers table
  db.run(`
    CREATE TABLE IF NOT EXISTS customers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      address TEXT,
      phone TEXT,
      username_ppp TEXT,
      password_ppp TEXT,
      package_id INTEGER,
      mikrotik_id INTEGER,
      status TEXT DEFAULT 'active',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (package_id) REFERENCES packages(id),
      FOREIGN KEY (mikrotik_id) REFERENCES mikrotiks(id)
    )
  `);

  // Create invoices table
  db.run(`
    CREATE TABLE IF NOT EXISTS invoices (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      customer_id INTEGER NOT NULL,
      amount REAL NOT NULL,
      status TEXT DEFAULT 'unpaid',
      midtrans_id TEXT,
      due_date DATE,
      paid_at DATETIME,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (customer_id) REFERENCES customers(id)
    )
  `);
}

// Generate JWT tokens
function generateTokens(user) {
  // Create access token (short-lived)
  const accessToken = jwt.sign(
    {
      userId: user.id,
      username: user.username,
      role: user.role
    },
    JWT_SECRET,
    { expiresIn: JWT_EXPIRES_IN }
  );

  // Create refresh token (long-lived)
  const refreshToken = jwt.sign(
    {
      userId: user.id,
      tokenType: 'refresh'
    },
    JWT_SECRET,
    { expiresIn: REFRESH_TOKEN_EXPIRES_IN }
  );

  return { accessToken, refreshToken };
}

// Verify JWT token
function verifyToken(token) {
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    return decoded;
  } catch (error) {
    console.error('Token verification error:', error.message);
    return null;
  }
}

// Auth middleware
function authenticateToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    return res.status(401).json({ message: 'Authentication token required' });
  }

  // Verify JWT token
  jwt.verify(token, JWT_SECRET, (err, user) => {
    if (err) {
      // Handle different JWT errors
      if (err.name === 'TokenExpiredError') {
        return res.status(401).json({
          message: 'Token expired',
          code: 'token_expired'
        });
      }

      return res.status(403).json({
        message: 'Invalid token',
        code: 'invalid_token'
      });
    }

    // Add user data to request
    req.user = user;
    next();
  });
}

// Role-based access control middleware
const authorizeRole = (allowedRoles) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ message: 'Unauthorized' });
    }

    // Normalize roles (assume case-insensitive or exact match based on implementation)
    // admin mapped to Superadmin if necessary
    const userRole = req.user.role === 'admin' ? 'Superadmin' : req.user.role;

    if (allowedRoles.includes(userRole)) {
      next();
    } else {
      res.status(403).json({ message: 'Access forbidden: Insufficient permissions' });
    }
  };
};

// Health check endpoint for Docker
app.get('/health', (req, res) => {
  res.status(200).json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Register public routes (no authentication required)
app.use('/api/public', publicRouter);

// Register check-wan endpoint
app.use('/api/check-wan', authenticateToken, checkWanRouter);

// Register check-gponepon endpoint (X_CT-COM auto-detect GPON/EPON)
app.use('/api/check-gponepon', authenticateToken, checkGponEponRouter);

// Register add-wan-ppp endpoint
app.use('/api/add-wan-ppp', authenticateToken, addWanPPPRouter);

// Register add-wan-bridge endpoint
app.use('/api/add-wan-bridge', authenticateToken, addWanBridgeRouter);

// Register delete-wan endpoint
app.use('/api/delete-wan', authenticateToken, deleteWanRouter);

// Register tag management endpoints
app.use('/api/devices', authenticateToken, tagManagementRouter);

// Register portal endpoints
app.use('/api/portal', authenticateToken, portalRouter);
// Docker Hub helpers (public)
app.use('/api/docker', dockerRouter);

// Register delete-fault endpoint
app.use('/api/delete-faults', authenticateToken, deleteFaultRouter);

// Register WhatsApp endpoint
app.use('/api/whatsapp', authenticateToken, authorizeRole(['Superadmin']), whatsappRouter);

// Register Mikrotik endpoint
app.use('/api/mikrotik', authenticateToken, authorizeRole(['Superadmin', 'Teknisi']), mikrotikRouter);

// Register Billing endpoint
app.use('/api/billing', authenticateToken, authorizeRole(['Superadmin', 'Finance']), billingRouter);

// Routes
// Register getdevice router
app.use('/api/getdevice', authenticateToken, getdeviceRouter);

// Register virtualparameter router
app.use('/api/virtualparameters', authenticateToken, virtualparameterRouter);

// Register summon-device router
app.use('/api/summon-device', authenticateToken, summonDeviceRouter);

// Register summon-detaildevice router
app.use('/api/summon-detaildevice', authenticateToken, summonDetailDeviceRouter);

// Register vendor-management router
app.use('/api/vendor-management', authenticateToken, vendorManagementRouter);

// Register dashboard router
app.use('/api/dashboard', authenticateToken, dashboardRouter);

// Register delete-device router
app.use('/api/delete-device', authenticateToken, deleteDeviceRouter);

// Register wifi-security-config router
app.use('/api/wifi-security-config', authenticateToken, wifiSecurityConfigRouter);

// Register ssid-config router
app.use('/api/ssid-config', authenticateToken, ssidConfigRouter);

// Register wan-config router
app.use('/api/wan-config', authenticateToken, wanConfigRouter);

// Register credential-config router
app.use('/api/credential-config', authenticateToken, credentialConfigRouter);

// Register reboot-device router
app.use('/api/reboot-device', authenticateToken, rebootDeviceRouter);

// Register security-config router
app.use('/api/security-config', authenticateToken, securityConfigRouter);

// Register map-settings router
app.use('/api/map-settings', authenticateToken, mapSettingsRouter);

// Register mapping-data router
app.use('/api/mapping-data', authenticateToken, mappingDataRouter);

// Register faults router
app.use('/api/faults', authenticateToken, faultsRouter);

// Get detail device route
app.get('/api/getdetaildevice/:deviceId', authenticateToken, async (req, res) => {
  try {
    // Express auto-decodes URL params
    // Use decoded device ID directly (same approach as summon-device)
    const { deviceId } = req.params;

    if (!deviceId) {
      return res.status(400).json({ error: 'Device ID parameter is required' });
    }

    const deviceDetail = await getDetailDevice(deviceId);
    res.json(deviceDetail);
  } catch (error) {
    console.error('Error fetching device detail:', error);

    if (error.message === 'Device not found') {
      return res.status(404).json({
        error: 'Device not found',
        deviceId: req.params.deviceId,
        message: 'Device ID not found in GenieACS. Please verify the device ID is correct.'
      });
    }

    res.status(500).json({ error: 'Failed to fetch device details', detail: error.message });
  }
});

// Login route
app.post('/api/auth/login', (req, res) => {
  const { username, password } = req.body;

  if (!username || !password) {
    return res.status(400).json({ message: 'Username and password are required' });
  }

  db.get('SELECT * FROM users WHERE username = ?', [username], (err, user) => {
    if (err) {
      console.error('Database error during login', err);
      return res.status(500).json({ message: 'Internal server error' });
    }

    if (!user) {
      return res.status(401).json({ message: 'Invalid username or password' });
    }

    bcrypt.compare(password, user.password, (err, isMatch) => {
      if (err) {
        console.error('Password comparison error', err);
        return res.status(500).json({ message: 'Internal server error' });
      }

      if (!isMatch) {
        return res.status(401).json({ message: 'Invalid username or password' });
      }

      // Generate JWT tokens
      const { accessToken, refreshToken } = generateTokens(user);

      // Store refresh token in database (optional, implemented in future)

      res.json({
        user: {
          id: user.id,
          username: user.username,
          role: user.role,
          createdAt: user.created_at,
          updatedAt: user.updated_at
        },
        token: accessToken,
        refreshToken
      });
    });
  });
});

// Get current user
app.get('/api/auth/user', authenticateToken, (req, res) => {
  db.get('SELECT id, username, role, created_at, updated_at FROM users WHERE id = ?', [req.user.userId], (err, user) => {
    if (err) {
      console.error('Error getting user', err);
      return res.status(500).json({ message: 'Internal server error' });
    }

    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    res.json({
      id: user.id,
      username: user.username,
      role: user.role,
      createdAt: user.created_at,
      updatedAt: user.updated_at
    });
  });
});

// Logout endpoint
app.post('/api/auth/logout', authenticateToken, (req, res) => {
  res.json({ message: 'Logout successful' });
});

// Refresh token endpoint
app.post('/api/auth/refresh', (req, res) => {
  const { refreshToken } = req.body;

  if (!refreshToken) {
    return res.status(400).json({ message: 'Refresh token is required' });
  }

  try {
    // Verify the refresh token
    const decoded = jwt.verify(refreshToken, JWT_SECRET);

    // Check if token is a refresh token
    if (!decoded.tokenType || decoded.tokenType !== 'refresh') {
      return res.status(403).json({ message: 'Invalid token type' });
    }

    // Get user from database
    db.get('SELECT * FROM users WHERE id = ?', [decoded.userId], (err, user) => {
      if (err) {
        console.error('Database error during token refresh', err);
        return res.status(500).json({ message: 'Internal server error' });
      }

      if (!user) {
        return res.status(404).json({ message: 'User not found' });
      }

      // Generate new tokens
      const { accessToken, refreshToken: newRefreshToken } = generateTokens(user);

      // Return new tokens
      return res.json({
        token: accessToken,
        refreshToken: newRefreshToken
      });
    });
  } catch (error) {
    if (error.name === 'TokenExpiredError') {
      return res.status(403).json({ message: 'Refresh token expired' });
    }

    return res.status(403).json({ message: 'Invalid refresh token' });
  }
});

// Change password
// Change username endpoint
app.post('/api/auth/change-username', authenticateToken, (req, res) => {
  const { currentUsername, newUsername } = req.body;

  if (!currentUsername || !newUsername) {
    return res.status(400).json({ message: 'Current username and new username are required' });
  }

  db.get('SELECT * FROM users WHERE id = ?', [req.user.userId], (err, user) => {
    if (err) {
      console.error('Database error during username change', err);
      return res.status(500).json({ message: 'Internal server error' });
    }

    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    // Check if current username matches
    if (user.username !== currentUsername) {
      return res.status(401).json({ message: 'Current username is incorrect' });
    }

    // Check if new username already exists
    db.get('SELECT * FROM users WHERE username = ? AND id != ?', [newUsername, req.user.userId], (err, existingUser) => {
      if (err) {
        console.error('Database error checking existing username', err);
        return res.status(500).json({ message: 'Internal server error' });
      }

      if (existingUser) {
        return res.status(409).json({ message: 'Username already taken' });
      }

      db.run(
        'UPDATE users SET username = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
        [newUsername, req.user.userId],
        function (err) {
          if (err) {
            console.error('Error updating username', err);
            return res.status(500).json({ message: 'Internal server error' });
          }

          res.json({ message: 'Username updated successfully' });
        }
      );
    });
  });
});

app.post('/api/auth/change-password', authenticateToken, (req, res) => {
  const { currentPassword, newPassword } = req.body;

  if (!currentPassword || !newPassword) {
    return res.status(400).json({ message: 'Current password and new password are required' });
  }

  db.get('SELECT * FROM users WHERE id = ?', [req.user.userId], (err, user) => {
    if (err) {
      console.error('Database error during password change', err);
      return res.status(500).json({ message: 'Internal server error' });
    }

    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    bcrypt.compare(currentPassword, user.password, (err, isMatch) => {
      if (err) {
        console.error('Password comparison error', err);
        return res.status(500).json({ message: 'Internal server error' });
      }

      if (!isMatch) {
        return res.status(401).json({ message: 'Current password is incorrect' });
      }

      bcrypt.hash(newPassword, 12, (err, hash) => {
        if (err) {
          console.error('Error hashing password', err);
          return res.status(500).json({ message: 'Internal server error' });
        }

        db.run(
          'UPDATE users SET password = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
          [hash, req.user.userId],
          function (err) {
            if (err) {
              console.error('Error updating password', err);
              return res.status(500).json({ message: 'Internal server error' });
            }

            res.json({ message: 'Password updated successfully' });
          }
        );
      });
    });
  });
});

// Settings endpoints
app.get('/api/settings', authenticateToken, (req, res) => {
  db.all('SELECT key, value FROM settings', [], (err, settings) => {
    if (err) {
      console.error('Error getting settings', err);
      return res.status(500).json({ message: 'Internal server error' });
    }

    // Convert to object format
    const settingsObj = settings.reduce((acc, setting) => {
      acc[setting.key] = setting.value;
      return acc;
    }, {});

    // Add environment variables that should be exposed to frontend
    settingsObj.add_wan = process.env.add_wan || 'no';

    res.json(settingsObj);
  });
});

// Test GenieACS connection (must be before /:key route)
app.post('/api/settings/test-genieacs', authenticateToken, async (req, res) => {
  const { url } = req.body;

  if (!url) {
    return res.status(400).json({ message: 'URL is required' });
  }

  try {
    // Add ?limit=1 to the URL
    let testUrl = url.trim();

    // Remove trailing slash if exists
    if (testUrl.endsWith('/')) {
      testUrl = testUrl.slice(0, -1);
    }

    // Add ?limit=1 parameter
    testUrl = `${testUrl}?limit=1`;


    // Use dynamic import for node-fetch
    const fetch = (await import('node-fetch')).default;

    const response = await fetch(testUrl, {
      method: 'GET',
      headers: {
        'Accept': 'application/json',
      },
      // Set timeout
      signal: AbortSignal.timeout(10000)
    });

    if (!response.ok) {
      return res.status(502).json({
        success: false,
        message: `GenieACS server returned status ${response.status}`,
        statusCode: response.status
      });
    }

    // Try to parse response as JSON
    const data = await response.json();

    // Check if response is an array (expected format from GenieACS)
    if (Array.isArray(data)) {
      return res.json({
        success: true,
        message: 'Connection successful!',
        deviceCount: data.length
      });
    } else {
      return res.json({
        success: true,
        message: 'Connection successful, but unexpected response format'
      });
    }
  } catch (error) {
    console.error('GenieACS connection test failed:', error);

    if (error.name === 'AbortError' || error.type === 'request-timeout') {
      return res.status(504).json({
        success: false,
        message: 'Connection timeout - GenieACS server did not respond'
      });
    }

    if (error.code === 'ECONNREFUSED') {
      return res.status(502).json({
        success: false,
        message: 'Connection refused - GenieACS server is not running or URL is incorrect'
      });
    }

    return res.status(502).json({
      success: false,
      message: error.message || 'Failed to connect to GenieACS server'
    });
  }
});

app.get('/api/settings/:key', authenticateToken, (req, res) => {
  const { key } = req.params;

  db.get('SELECT value FROM settings WHERE key = ?', [key], (err, setting) => {
    if (err) {
      console.error(`Error getting setting ${key}`, err);
      return res.status(500).json({ message: 'Internal server error' });
    }

    if (!setting) {
      return res.status(404).json({ message: 'Setting not found' });
    }

    res.json({ [key]: setting.value });
  });
});

app.put('/api/settings/:key', authenticateToken, (req, res) => {
  const { key } = req.params;
  const { value } = req.body;

  if (!value) {
    return res.status(400).json({ message: 'Value is required' });
  }

  db.get('SELECT * FROM settings WHERE key = ?', [key], (err, setting) => {
    if (err) {
      console.error(`Error checking setting ${key}`, err);
      return res.status(500).json({ message: 'Internal server error' });
    }

    if (!setting) {
      // Insert new setting
      db.run(
        'INSERT INTO settings (key, value) VALUES (?, ?)',
        [key, value],
        function (err) {
          if (err) {
            console.error(`Error creating setting ${key}`, err);
            return res.status(500).json({ message: 'Internal server error' });
          }

          res.json({ [key]: value });
        }
      );
    } else {
      // Update existing setting
      db.run(
        'UPDATE settings SET value = ?, updated_at = CURRENT_TIMESTAMP WHERE key = ?',
        [value, key],
        function (err) {
          if (err) {
            console.error(`Error updating setting ${key}`, err);
            return res.status(500).json({ message: 'Internal server error' });
          }

          res.json({ [key]: value });
        }
      );
    }
  });
});

// Validate Portal API Key
app.post('/api/auth/validate-api-key', (req, res) => {
  const { apiKey } = req.body;

  if (!apiKey) {
    return res.status(400).json({ message: 'API key is required' });
  }

  // Check API key against stored portalApiKey
  db.get('SELECT value FROM settings WHERE key = ?', ['portalApiKey'], (err, row) => {
    if (err) {
      console.error('Database error during API key validation', err);
      return res.status(500).json({ message: 'Internal server error' });
    }

    if (!row || row.value !== apiKey) {
      return res.status(401).json({ message: 'Invalid API key' });
    }

    // Generate JWT token for portal
    const token = jwt.sign(
      {
        portal: true,
        apiKey: apiKey
      },
      JWT_SECRET,
      { expiresIn: JWT_EXPIRES_IN }
    );

    res.json({
      token: token,
      message: 'API key validated successfully'
    });
  });
});

// Telegram Bot API endpoints

// Get bot settings
app.get('/api/telegram-bot/settings', authenticateToken, (req, res) => {
  db.all('SELECT key, value FROM settings WHERE key IN (?, ?, ?)',
    ['telegramBotToken', 'telegramChatIds', 'telegramBotEnabled'],
    (err, rows) => {
      if (err) {
        console.error('Error getting telegram bot settings', err);
        return res.status(500).json({ message: 'Internal server error' });
      }

      const settings = {
        botToken: '',
        chatIds: '',
        enabled: false
      };

      rows.forEach(row => {
        if (row.key === 'telegramBotToken') settings.botToken = row.value;
        else if (row.key === 'telegramChatIds') settings.chatIds = row.value;
        else if (row.key === 'telegramBotEnabled') settings.enabled = row.value === 'true';
      });

      res.json(settings);
    }
  );
});

// Get bot status
app.get('/api/telegram-bot/status', authenticateToken, (req, res) => {
  const isRunning = telegramBot.bot !== null;
  res.json({
    isRunning: isRunning,
    hasBot: !!telegramBot.botToken
  });
});

// Test bot token
app.post('/api/telegram-bot/test', authenticateToken, async (req, res) => {
  const { token } = req.body;

  if (!token) {
    return res.status(400).json({ success: false, message: 'Token is required' });
  }

  try {
    // Import dynamically to avoid require issues if package not installed
    const TelegramBot = (await import('node-telegram-bot-api')).default;
    const testBot = new TelegramBot(token, { polling: false });
    const botInfo = await testBot.getMe();

    res.json({
      success: true,
      message: 'Bot connected successfully',
      botInfo: {
        id: botInfo.id,
        username: botInfo.username,
        first_name: botInfo.first_name
      }
    });
  } catch (error) {
    console.error('Error testing bot token:', error);
    res.status(400).json({
      success: false,
      message: error.message || 'Invalid bot token or connection failed'
    });
  }
});

// Save bot settings
app.post('/api/telegram-bot/save-settings', authenticateToken, async (req, res) => {
  const { botToken, chatIds, enabled } = req.body;

  try {
    // Get current settings before saving
    const currentSettings = await new Promise((resolve, reject) => {
      db.all(
        'SELECT key, value FROM settings WHERE key IN (?, ?, ?)',
        ['telegramBotToken', 'telegramChatIds', 'telegramBotEnabled'],
        (err, rows) => {
          if (err) reject(err);
          else {
            const settings = { enabled: false };
            rows.forEach(row => {
              if (row.key === 'telegramBotToken') settings.botToken = row.value;
              else if (row.key === 'telegramChatIds') settings.chatIds = row.value;
              else if (row.key === 'telegramBotEnabled') settings.enabled = row.value === 'true';
            });
            resolve(settings);
          }
        }
      );
    });

    // Save settings to database
    const savePromises = [];

    if (botToken !== undefined) {
      savePromises.push(new Promise((resolve, reject) => {
        db.run('INSERT OR REPLACE INTO settings (key, value, updated_at) VALUES (?, ?, CURRENT_TIMESTAMP)',
          ['telegramBotToken', botToken], (err) => err ? reject(err) : resolve());
      }));
    }

    if (chatIds !== undefined) {
      savePromises.push(new Promise((resolve, reject) => {
        db.run('INSERT OR REPLACE INTO settings (key, value, updated_at) VALUES (?, ?, CURRENT_TIMESTAMP)',
          ['telegramChatIds', chatIds], (err) => err ? reject(err) : resolve());
      }));
    }

    if (enabled !== undefined) {
      savePromises.push(new Promise((resolve, reject) => {
        db.run('INSERT OR REPLACE INTO settings (key, value, updated_at) VALUES (?, ?, CURRENT_TIMESTAMP)',
          ['telegramBotEnabled', enabled ? 'true' : 'false'], (err) => err ? reject(err) : resolve());
      }));
    }

    await Promise.all(savePromises);

    // Determine if we need to restart or just update
    const tokenChanged = botToken !== undefined && botToken !== currentSettings.botToken;
    const enabledChanged = enabled !== undefined && enabled !== currentSettings.enabled;
    const chatIdsChanged = chatIds !== undefined && chatIds !== currentSettings.chatIds;

    if (enabledChanged && !enabled) {
      // Bot is being disabled
      await telegramBot.stop();
      res.json({ success: true, message: 'Settings saved and bot stopped' });
    } else if (enabledChanged && enabled) {
      // Bot is being enabled (potentially after being disabled)
      console.log('🔄 Re-enabling bot after disable, waiting for cleanup...');
      await new Promise(resolve => setTimeout(resolve, 5000)); // 5 second wait
      const success = await telegramBot.initialize();
      res.json({ success: true, message: success ? 'Settings saved and bot started' : 'Settings saved but bot failed to start' });
    } else if (tokenChanged) {
      // Token changed, need full restart
      const success = await telegramBot.initialize();
      res.json({ success: true, message: success ? 'Settings saved and bot restarted' : 'Settings saved but bot failed to restart' });
    } else if (chatIdsChanged && telegramBot.bot && currentSettings.enabled) {
      // Only chat IDs changed and bot is running, update without restart
      telegramBot.chatIds = chatIds ? chatIds.split(',').map(id => id.trim()) : [];
      console.log(`📝 Updated chat IDs to ${telegramBot.chatIds.length} ID(s) without restarting bot`);
      res.json({ success: true, message: 'Settings saved and chat IDs updated' });
    } else {
      // No changes that affect bot operation
      res.json({ success: true, message: 'Settings saved' });
    }
  } catch (error) {
    console.error('Error saving telegram bot settings:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
});

// Restart bot manually
app.post('/api/telegram-bot/restart', authenticateToken, async (req, res) => {
  try {
    console.log('🔄 Restarting Telegram bot...');

    // First ensure any existing bot is stopped
    await telegramBot.stop();

    // Wait additional time before restart
    await new Promise(resolve => setTimeout(resolve, 5000));

    const success = await telegramBot.initialize();

    if (success) {
      console.log('✅ Bot restarted successfully');
      res.json({ success: true, message: 'Bot restarted successfully' });
    } else {
      console.log('❌ Bot restart failed');
      res.status(500).json({ success: false, message: 'Failed to restart bot. Check logs.' });
    }
  } catch (error) {
    console.error('❌ Bot restart error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// Serve billing standalone page
app.get('/billing', (req, res) => {
  res.sendFile(path.join(publicPath, 'billing', 'index.html'));
});

// Serve frontend in production - catch all routes for SPA
if (process.env.NODE_ENV === 'production') {
  app.use((req, res) => {
    res.sendFile(path.join(publicPath, 'index.html'));
  });
}


// Start server

app.listen(PORT, async () => {
  console.log(`======================================`);
  console.log(`Server running on port ${PORT}`);
  console.log(`Environment: ${process.env.NODE_ENV || 'development'}`);
  if (process.env.NODE_ENV === 'production') {
    console.log(`Frontend: http://localhost:${PORT}`);
    console.log(`API: http://localhost:${PORT}/api`);
  }
  console.log(`======================================`);

  // Initialize Telegram bot on server start
  try {
    console.log('🤖 Initializing Telegram Bot...');
    await telegramBot.initialize();
  } catch (error) {
    console.error('❌ Failed to initialize Telegram bot:', error.message);
  }

  // Scheduler: Cek pelangan telat bayar (Cron Job) - 00:00 Setiap Hari
  cron.schedule('0 0 * * *', () => {
    console.log('⏰ Running daily billing check...');
    const today = new Date().toISOString().split('T')[0];
    
    // Cari invoice yang belum bayar dan jatuh tempo hari ini atau sebelumnya
    const query = `
      SELECT i.id as invoice_id, c.id as customer_id, c.phone, c.username_ppp, c.mikrotik_id 
      FROM invoices i 
      JOIN customers c ON i.customer_id = c.id 
      WHERE i.status = 'unpaid' AND i.due_date <= ? AND c.status = 'active'
    `;

    db.all(query, [today], async (err, rows) => {
      if (err) {
        console.error('❌ Error daily billing check:', err);
        return;
      }

      for (const row of rows) {
        console.log(`🔒 Isolating customer: ${row.customer_id} (Invoice #${row.invoice_id})`);
        
        // 1. ISOLIR di Mikrotik
        if (row.mikrotik_id && row.username_ppp) {
          const success = await mtService.setProfile(row.mikrotik_id, row.username_ppp, 'terisolir');
          if (success) {
            // 2. Update status customer di DB
            db.run('UPDATE customers SET status = "isolated" WHERE id = ?', [row.customer_id]);
            
            // 3. Kirim WA pemberitahuan
            await waGateway.sendMessage(row.phone, `🚨 Mohon Maaf, layanan internet Anda diisolir karena tagihan #${row.invoice_id} melewati jatuh tempo. Silakan lakukan pembayaran untuk mengaktifkan kembali.`);
          }
        }
      }
    });
  });

  // // Run provisioning once on startup
  // try {
  //   await provisioningWanBridge();
  // } catch (e) {
  //   console.error('Provisioning on startup failed:', e.message || e);
  // }

  // // Start cron schedule for provisioning
  // const cronSchedule = process.env.PROVISION_CRON || '*/1 * * * *'; // default every 5 minutes
  // try {
  //   scheduleProvisioning(cronSchedule);
  // } catch (e) {
  //   console.error('Failed to start provisioning cron:', e.message || e);
  // }
});
