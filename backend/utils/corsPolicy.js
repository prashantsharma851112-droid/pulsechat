const config = require('../config');

const DEFAULT_ALLOWED_ORIGINS = [
  'https://pulsechat-ten-theta.vercel.app',
  'https://pulsechat-api-v2.onrender.com',
  'capacitor://localhost',
  'ionic://localhost',
  'http://localhost',
  'https://localhost'
];

function normalizeOrigin(origin) {
  return String(origin || '').trim().replace(/\/+$/, '');
}

function getAllowedOriginsSet() {
  const allowed = new Set(DEFAULT_ALLOWED_ORIGINS.map(normalizeOrigin));

  if (config.FRONTEND_URL) {
    allowed.add(normalizeOrigin(config.FRONTEND_URL));
  }

  const extra = process.env.ALLOWED_ORIGINS || process.env.CORS_ORIGINS || '';
  if (extra) {
    extra.split(',').forEach((item) => {
      const clean = normalizeOrigin(item);
      if (clean) allowed.add(clean);
    });
  }

  return allowed;
}

function isLocalOrLanOrigin(origin) {
  try {
    const u = new URL(origin);
    const host = (u.hostname || '').toLowerCase();
    return (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '[::1]' ||
      host.startsWith('192.168.') ||
      host.startsWith('10.') ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host)
    );
  } catch {
    return false;
  }
}

function isOriginAllowed(origin) {
  // Native mobile HTTP clients, CLI tools, and same-server requests omit Origin
  if (!origin) return true;

  const normalized = normalizeOrigin(origin);
  if (getAllowedOriginsSet().has(normalized)) return true;

  // In development/test, allow localhost and LAN IP origins for Vite / mobile testing
  if (process.env.NODE_ENV !== 'production' && isLocalOrLanOrigin(normalized)) {
    return true;
  }

  return false;
}

function createExpressCorsOptions() {
  return {
    origin(origin, callback) {
      if (isOriginAllowed(origin)) {
        return callback(null, true);
      }
      const err = new Error(`CORS policy blocked origin: ${origin}`);
      err.status = 403;
      return callback(err, false);
    },
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS', 'PATCH'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'Accept', 'Origin', 'X-Device-Id', 'X-Ghost-Mode'],
    credentials: true
  };
}

function createSocketCorsOptions() {
  return {
    origin(origin, callback) {
      if (isOriginAllowed(origin)) {
        return callback(null, true);
      }
      return callback(new Error(`Socket.IO CORS blocked origin: ${origin}`), false);
    },
    methods: ['GET', 'POST'],
    credentials: true
  };
}

module.exports = {
  isOriginAllowed,
  createExpressCorsOptions,
  createSocketCorsOptions
};
