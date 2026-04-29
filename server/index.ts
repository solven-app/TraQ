import express from 'express';
import cors from 'cors';
import Database from 'better-sqlite3';
import path from 'path';
import bcrypt from 'bcrypt';
import argon2 from 'argon2';
import { randomBytes, createHash } from 'crypto';
import cookieParser from 'cookie-parser';
import { v4 as uuidv4 } from 'uuid';
import { Bot, Context, session, SessionFlavor } from 'grammy';

const app = express();
const PORT = process.env.PORT || 3001;

// GrammY bot manager
interface UserSession {
  chatId: number | undefined;
}

type BotContext = Context & SessionFlavor<UserSession>;

class TelegramBotManager {
  private bots: Map<number, Bot<BotContext>> = new Map();

  async createOrUpdateBot(userId: number): Promise<Bot<BotContext> | null> {
    const user = db.prepare(
      'SELECT telegram_bot_token, telegram_webhook_url, telegram_chat_id, name FROM users WHERE id = ?'
    ).get(userId) as { telegram_bot_token: string; telegram_webhook_url: string; telegram_chat_id: string; name: string } | undefined;

    if (!user?.telegram_bot_token) return null;

    // Stop existing bot if any
    await this.stopBot(userId);

    const bot = new Bot<BotContext>(user.telegram_bot_token);

    // Session middleware
    bot.use(session({
      initial: (): UserSession => ({ chatId: user.telegram_chat_id ? parseInt(user.telegram_chat_id) : undefined }),
    }));

    // Handle incoming messages
    bot.on('message:text', async (ctx) => {
      const chatId = ctx.chat.id;
      const firstName = ctx.from?.first_name || 'there';

      // Save chat ID to database
      db.prepare('UPDATE users SET telegram_chat_id = ? WHERE id = ?').run(chatId.toString(), userId);
      ctx.session.chatId = chatId;

      addLog(userId, 'telegram', 'success', 'Chat ID detected from user message', { chatId });

      // Send confirmation
      await ctx.reply(`✅ *Connection Complete!*\n\nHi ${firstName}! Your Telegram is now linked to your account. You'll receive reminders here.`, {
        parse_mode: 'Markdown',
      });

      addLog(userId, 'telegram', 'success', 'Confirmation message sent', { chatId });
    });

    // Start the bot (long polling) - wrapped in try-catch to prevent server crash
    try {
      bot.start();
      this.bots.set(userId, bot);
    } catch (err: any) {
      console.error(`Failed to start bot for user ${userId}:`, err?.message || err);
      addLog(userId, 'telegram', 'error', `Bot failed to start: ${err?.message || err}`);
    }

    return bot;
  }

  async stopBot(userId: number): Promise<void> {
    const bot = this.bots.get(userId);
    if (bot) {
      try {
        await bot.stop();
      } catch (e) {
        console.error(`Error stopping bot for user ${userId}:`, e);
      }
      this.bots.delete(userId);
    }
  }

  async stopAllBots(): Promise<void> {
    for (const userId of this.bots.keys()) {
      await this.stopBot(userId);
    }
  }

  async initializeAllBots(): Promise<void> {
    const users = db.prepare(
      'SELECT id FROM users WHERE telegram_bot_token IS NOT NULL'
    ).all() as { id: number }[];

    for (const user of users) {
      try {
        await this.createOrUpdateBot(user.id);
      } catch (e) {
        console.error(`Failed to initialize bot for user ${user.id}:`, e);
      }
    }
  }

  async sendMessage(userId: number, text: string, parseMode?: 'Markdown' | 'HTML'): Promise<boolean> {
    const user = db.prepare('SELECT telegram_chat_id FROM users WHERE id = ?').get(userId) as { telegram_chat_id: string } | undefined;
    if (!user?.telegram_chat_id) return false;

    let bot = this.bots.get(userId);
    
    if (!bot) {
      // Try to create bot if we have token
      const newBot = await this.createOrUpdateBot(userId);
      if (!newBot) return false;
      bot = newBot;
    }

    try {
      await bot.api.sendMessage(parseInt(user.telegram_chat_id), text, { parse_mode: parseMode });
      return true;
    } catch {
      return false;
    }
  }
}

const botManager = new TelegramBotManager();

const db = new Database(path.join(process.cwd(), 'data.db'));

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    timezone TEXT DEFAULT 'UTC',
    profile_picture TEXT,
    profile_emoji TEXT,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS tasks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    type TEXT NOT NULL CHECK (type IN ('static', 'dynamic')),
    points_per_hour REAL,
    static_points REAL,
    estimated_hours REAL DEFAULT 0,
    day_of_week TEXT,
    scheduled_date TEXT,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS task_completions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    task_id INTEGER NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
    date TEXT NOT NULL,
    completed INTEGER DEFAULT 0 CHECK (completed IN (0, 1)),
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(task_id, date)
  );

  CREATE TABLE IF NOT EXISTS time_entries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    task_id INTEGER NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
    date TEXT NOT NULL,
    hours REAL NOT NULL,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS reminders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    task_id INTEGER REFERENCES tasks(id) ON DELETE SET NULL,
    title TEXT NOT NULL,
    description TEXT,
    time TEXT NOT NULL,
    day_pattern TEXT DEFAULT 'all',
    scheduled_date TEXT,
    is_sent INTEGER DEFAULT 0,
    last_sent_date TEXT,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS sessions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash TEXT NOT NULL UNIQUE,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    expires_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS api_keys (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    key_hash TEXT NOT NULL UNIQUE,
    label TEXT DEFAULT 'My API Key',
    domain TEXT,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'active', 'revoked')),
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    can_read_tasks INTEGER DEFAULT 0,
    can_write_tasks INTEGER DEFAULT 0,
    can_read_analytics INTEGER DEFAULT 0,
    can_manage_reminders INTEGER DEFAULT 0,
    can_manage_time INTEGER DEFAULT 0,
    can_read_dashboard INTEGER DEFAULT 0,
    can_read_logs INTEGER DEFAULT 0
  );
`);

try {
  db.exec(`ALTER TABLE users ADD COLUMN profile_picture TEXT`);
} catch (e: any) {}
try {
  db.exec(`ALTER TABLE users ADD COLUMN profile_emoji TEXT`);
} catch (e: any) {}
try {
  db.exec(`ALTER TABLE users ADD COLUMN telegram_chat_id TEXT`);
} catch (e: any) {}
try {
  db.exec(`ALTER TABLE users ADD COLUMN telegram_bot_token TEXT`);
} catch (e: any) {}
try {
  db.exec(`ALTER TABLE users ADD COLUMN telegram_webhook_url TEXT`);
} catch (e: any) {}
try {
  db.exec(`ALTER TABLE reminders ADD COLUMN description TEXT`);
} catch (e: any) {}
try {
  db.exec(`ALTER TABLE reminders ADD COLUMN scheduled_date TEXT`);
} catch (e: any) {}
try {
  db.exec(`ALTER TABLE users ADD COLUMN time_format TEXT DEFAULT '24h'`);
} catch (e: any) {}

try {
  db.exec('DROP TABLE IF EXISTS logs');
} catch (e: any) {}

db.exec(`CREATE INDEX IF NOT EXISTS idx_reminders_user_id ON reminders(user_id);`);
db.exec(`CREATE INDEX IF NOT EXISTS idx_reminders_task_id ON reminders(task_id);`);

db.exec(`CREATE INDEX IF NOT EXISTS idx_tasks_user_id ON tasks(user_id);`);
db.exec(`CREATE INDEX IF NOT EXISTS idx_tasks_type ON tasks(type);`);
db.exec(`CREATE INDEX IF NOT EXISTS idx_tasks_day_of_week ON tasks(day_of_week);`);
db.exec(`CREATE INDEX IF NOT EXISTS idx_task_completions_task_date ON task_completions(task_id, date);`);
db.exec(`CREATE INDEX IF NOT EXISTS idx_time_entries_task_date ON time_entries(task_id, date);`);

// Migration has been removed to prevent cascading drops on restart.

app.use(cors({
  origin: 'http://localhost:5173',
  credentials: true,
}));
app.use(express.json({ limit: '5mb' }));
app.use(cookieParser());

// File logging setup
const LOG_FILE = path.join(process.cwd(), 'logs', 'server.log');
const fs = require('fs');

try {
  const logsDir = path.dirname(LOG_FILE);
  if (!fs.existsSync(logsDir)) {
    fs.mkdirSync(logsDir, { recursive: true });
  }
} catch (e) {
  console.error('Failed to create logs directory:', e);
}

const addLog = (userId: number | null, source: string, level: 'error' | 'warning' | 'info' | 'success', message: string, details?: any) => {
  try {
    const timestamp = new Date().toISOString();
    const logLine = `[${timestamp}] [${level}] [${source}] [user:${userId || 'system'}] ${message}${details ? ` - ${JSON.stringify(details)}` : ''}\n`;
    fs.appendFileSync(LOG_FILE, logLine);
  } catch (e) {
    console.error('Failed to write log:', e);
  }
};

// ============================================================
// SESSION CACHE (60-second TTL)
// ============================================================
interface CacheEntry { userId: number; expires: number; }
const sessionCache = new Map<string, CacheEntry>();

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

function getUserIdFromSession(token: string): number | null {
  const now = Date.now();
  const cached = sessionCache.get(token);
  if (cached && cached.expires > now) return cached.userId;

  // Hit DB
  const tokenHash = hashToken(token);
  const row = db.prepare(
    `SELECT user_id FROM sessions WHERE token_hash = ? AND expires_at > datetime('now')`
  ).get(tokenHash) as { user_id: number } | undefined;

  if (!row) {
    sessionCache.delete(token);
    return null;
  }

  sessionCache.set(token, { userId: row.user_id, expires: now + 60_000 });
  return row.user_id;
}

function createSession(userId: number): string {
  const token = uuidv4() + '-' + randomBytes(16).toString('hex');
  const tokenHash = hashToken(token);
  const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(); // 30 days
  db.prepare(
    `INSERT INTO sessions (user_id, token_hash, expires_at) VALUES (?, ?, ?)`
  ).run(userId, tokenHash, expiresAt);
  return token;
}

// ============================================================
// AUTH MIDDLEWARE (Cookie-based for UI routes)
// ============================================================
function requireAuth(req: express.Request, res: express.Response, next: express.NextFunction) {
  const token = req.cookies?.traq_session;
  if (!token) return res.status(401).json({ error: 'Unauthorized: no session' });

  const userId = getUserIdFromSession(token);
  if (!userId) return res.status(401).json({ error: 'Unauthorized: invalid or expired session' });

  (req as any).userId = userId;
  next();
}

// ============================================================
// BEARER TOKEN MIDDLEWARE (API agent routes /api/v1/*)
// ============================================================

// In-memory bearer cache: hash → { userId, expires }
interface BearerCacheEntry {
  userId: number;
  expires: number;
}
const bearerCache = new Map<string, BearerCacheEntry>();

async function resolveBearerKey(rawKey: string): Promise<BearerCacheEntry | null> {
  const now = Date.now();
  const keyHash = createHash('sha256').update(rawKey).digest('hex');

  const cached = bearerCache.get(keyHash);
  if (cached && cached.expires > now) return cached;

  // Fetch all active keys for comparison
  const rows = db.prepare(`SELECT user_id, key_hash FROM api_keys WHERE status = 'active'`).all() as any[];

  for (const row of rows) {
    try {
      const match = await argon2.verify(row.key_hash, rawKey);
      if (match) {
        const entry: BearerCacheEntry = {
          userId: row.user_id,
          expires: now + 60_000,
        };
        bearerCache.set(keyHash, entry);
        return entry;
      }
    } catch { /* continue */ }
  }
  return null;
}

function requireBearer(...ignoredPerms: string[]) {
  return async (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const authHeader = req.headers['authorization'];
    if (!authHeader?.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Unauthorized: missing Bearer token' });
    }
    const rawKey = authHeader.slice(7);
    const entry = await resolveBearerKey(rawKey);
    if (!entry) return res.status(401).json({ error: 'Unauthorized: invalid or inactive API key' });

    (req as any).userId = entry.userId;
    next();
  };
}

// Helper used by all existing route handlers
const getUserId = (req: express.Request): number => {
  return (req as any).userId as number;
};

const VALID_IANA_TIMEZONES = [
  'UTC',
  'America/New_York', 'America/Chicago', 'America/Denver', 'America/Los_Angeles', 'America/Anchorage',
  'America/Toronto', 'America/Vancouver', 'America/Mexico_City', 'America/Phoenix', 'America/Havana',
  'America/Bogota', 'America/Lima', 'America/Santiago', 'America/Sao_Paulo', 'America/Buenos_Aires',
  'America/Montevideo', 'America/Caracas', 'America/Asuncion', 'America/Jamaica', 'America/Panama',
  'America/Costa_Rica', 'America/Guadalajara',
  'Europe/London', 'Europe/Paris', 'Europe/Berlin', 'Europe/Rome', 'Europe/Madrid',
  'Europe/Amsterdam', 'Europe/Brussels', 'Europe/Vienna', 'Europe/Zurich', 'Europe/Stockholm',
  'Europe/Oslo', 'Europe/Copenhagen', 'Europe/Helsinki', 'Europe/Athens', 'Europe/Warsaw',
  'Europe/Prague', 'Europe/Budapest', 'Europe/Bucharest', 'Europe/Kiev', 'Europe/Moscow',
  'Europe/Istanbul', 'Europe/Dublin', 'Europe/Lisbon', 'Europe/Riga', 'Europe/Vilnius',
  'Europe/Tallinn', 'Europe/Sofia', 'Europe/Belgrade', 'Europe/Zagreb', 'Europe/Ljubljana', 'Europe/Bratislava',
  'Asia/Tokyo', 'Asia/Seoul', 'Asia/Osaka', 'Asia/Shanghai', 'Asia/Beijing', 'Asia/Hong_Kong',
  'Asia/Taipei', 'Asia/Singapore', 'Asia/Kuala_Lumpur', 'Asia/Manila', 'Asia/Jakarta',
  'Asia/Bangkok', 'Asia/Ho_Chi_Minh', 'Asia/Phnom_Penh', 'Asia/Vientiane', 'Asia/Baghdad',
  'Asia/Riyadh', 'Asia/Dubai', 'Asia/Abu_Dhabi', 'Asia/Muscat', 'Asia/Doha', 'Asia/Kuwait',
  'Asia/Tehran', 'Asia/Kabul', 'Asia/Tashkent', 'Asia/Almaty', 'Asia/Bishkek', 'Asia/Dhaka',
  'Asia/Colombo', 'Asia/Kolkata', 'Asia/Mumbai', 'Asia/New_Delhi', 'Asia/Kathmandu',
  'Asia/Karachi', 'Asia/Lahore', 'Asia/Islamabad', 'Asia/Yekaterinburg', 'Asia/Novosibirsk',
  'Asia/Krasnoyarsk', 'Asia/Irkutsk', 'Asia/Yakutsk', 'Asia/Vladivostok', 'Asia/Magadan',
  'Asia/Srednekolymsk', 'Asia/Kamchatka', 'Asia/Anadyr', 'Asia/Perth',
  'Pacific/Sydney', 'Pacific/Melbourne', 'Pacific/Brisbane', 'Pacific/Adelaide', 'Pacific/Hobart',
  'Pacific/Auckland', 'Pacific/Wellington', 'Pacific/Fiji', 'Pacific/Tahiti', 'Pacific/Honolulu',
  'Pacific/Guam', 'Pacific/Port_Moresby', 'Pacific/Noumea', 'Pacific/Suva', 'Pacific/Easter',
  'Africa/Cairo', 'Africa/Johannesburg', 'Africa/Cape_Town', 'Africa/Lagos', 'Africa/Nairobi',
  'Africa/Addis_Ababa', 'Africa/Khartoum', 'Africa/Dar_es_Salaam', 'Africa/Kampala', 'Africa/Kigali',
  'Africa/Lusaka', 'Africa/Harare', 'Africa/Maputo', 'Africa/Accra', 'Africa/Dakar',
  'Africa/Casablanca', 'Africa/Tunis', 'Africa/Algiers', 'Africa/Abuja',
  'Indian/Maldives', 'Indian/Mauritius', 'Indian/Reunion', 'Indian/Seychelles',
  'Atlantic/Reykjavik', 'Atlantic/Azores', 'Atlantic/Canary', 'Atlantic/St_Helena', 'Atlantic/South_Georgia',
];
const VALID_TZ_SET = new Set(VALID_IANA_TIMEZONES);

function getAnalyticsTimezone(req: express.Request): string {
  const q = req.query.timezone;
  if (typeof q === 'string' && VALID_TZ_SET.has(q)) return q;
  const userId = getUserId(req);
  const row = db.prepare('SELECT timezone FROM users WHERE id = ?').get(userId) as { timezone: string } | undefined;
  if (row?.timezone && VALID_TZ_SET.has(row.timezone)) return row.timezone;
  return 'UTC';
}

function ymdInTimezone(tz: string): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}

function addCalendarDaysYmd(ymd: string, delta: number): string {
  const [y, m, d] = ymd.split('-').map(Number);
  const utc = Date.UTC(y, m - 1, d + delta);
  return new Date(utc).toISOString().slice(0, 10);
}

function getRollingPeriodBounds(period: string | undefined, tz: string): { start: string; end: string } | null {
  const p = period ?? '7';
  if (p === '0') {
    const d = ymdInTimezone(tz);
    const start = addCalendarDaysYmd(d, -1);
    return { start, end: d };
  }
  if (p === 'all') return null;
  const n = parseInt(p, 10);
  if (!Number.isFinite(n) || n < 1) return null;
  const end = ymdInTimezone(tz);
  const start = addCalendarDaysYmd(end, -(n - 1));
  return { start, end };
}

function getPreviousRollingPeriodBounds(period: string | undefined, tz: string): { start: string; end: string } | null {
  const p = period ?? '7';
  if (p === '0') {
    const today = ymdInTimezone(tz);
    const start = addCalendarDaysYmd(today, -3);
    const end = addCalendarDaysYmd(today, -2);
    return { start, end };
  }
  if (p === 'all') return null;
  const cur = getRollingPeriodBounds(p, tz);
  if (!cur) return null;
  const n = parseInt(p, 10) || 30;
  const prevEnd = addCalendarDaysYmd(cur.start, -1);
  const prevStart = addCalendarDaysYmd(prevEnd, -(n - 1));
  return { start: prevStart, end: prevEnd };
}

// ============================================================
// AUTH ROUTES (public - no requireAuth)
// ============================================================

app.post('/api/auth/signup', async (req, res) => {
  const { name, email, password, timezone, profile_picture, profile_emoji } = req.body;
  if (!name || !email || !password) {
    return res.status(400).json({ error: 'Name, email and password are required' });
  }
  if (!profile_picture && !profile_emoji) {
    return res.status(400).json({ error: 'Profile picture or emoji is required' });
  }
  const userTimezone = timezone && VALID_TZ_SET.has(timezone) ? timezone : 'UTC';
  try {
    const passwordHash = await bcrypt.hash(password, 12);
    const result = db.prepare(
      'INSERT INTO users (name, email, password_hash, timezone, profile_picture, profile_emoji) VALUES (?, ?, ?, ?, ?, ?)'
    ).run(name, email, passwordHash, userTimezone, profile_picture || null, profile_emoji || null);
    const userId = result.lastInsertRowid as number;
    const token = createSession(userId);
    res.cookie('traq_session', token, {
      httpOnly: true,
      sameSite: 'lax',
      maxAge: 30 * 24 * 60 * 60 * 1000,
    });
    res.json({ id: userId, name, email, timezone: userTimezone });
  } catch (error: any) {
    if (error.message?.includes('UNIQUE constraint')) {
      return res.status(400).json({ error: 'Oops! This email is already registered. Try logging in or use a different email.' });
    }
    res.status(500).json({ error: 'Registration failed' });
  }
});

// Keep old register endpoint for backwards compat during migration
app.post('/api/auth/register', async (req, res) => {
  req.url = '/api/auth/signup';
  return res.redirect(307, '/api/auth/signup');
});

app.post('/api/auth/signin', async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) return res.status(400).json({ error: 'Email and password are required' });
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email) as any;
  if (!user) return res.status(401).json({ error: 'Invalid email or password' });
  const valid = await bcrypt.compare(password, user.password_hash);
  if (!valid) return res.status(401).json({ error: 'Invalid email or password' });
  const token = createSession(user.id);
  res.cookie('traq_session', token, {
    httpOnly: true,
    sameSite: 'lax',
    maxAge: 30 * 24 * 60 * 60 * 1000,
  });
  res.json({ id: user.id, name: user.name, email: user.email, timezone: user.timezone });
});

app.post('/api/auth/logout', (req, res) => {
  const token = req.cookies?.traq_session;
  if (token) {
    sessionCache.delete(token);
    const tokenHash = hashToken(token);
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
  }
  res.clearCookie('traq_session');
  res.json({ message: 'Logged out' });
});

app.get('/api/auth/me', requireAuth, (req, res) => {
  const userId = getUserId(req);
  const user = db.prepare(
    'SELECT id, name, email, timezone, profile_picture, profile_emoji, time_format FROM users WHERE id = ?'
  ).get(userId) as any;
  if (!user) return res.status(404).json({ error: 'User not found' });
  res.json(user);
});

// ============================================================
// API KEY ROUTES (require cookie auth)
// ============================================================

app.post('/api/connect', async (req, res) => {
  const { email, domain, label } = req.body;
  if (!email || !domain) {
    return res.status(400).json({ error: 'Email and domain are required' });
  }

  const user = db.prepare('SELECT id FROM users WHERE email = ?').get(email) as { id: number } | undefined;
  if (!user) {
    return res.status(404).json({ error: 'No account found with this email. Please create an account in TRAQ first.' });
  }

  const rawKey = 'traq_' + randomBytes(32).toString('hex');
  const keyHash = await argon2.hash(rawKey, { type: argon2.argon2i });
  
  db.prepare(
    `INSERT INTO api_keys (user_id, key_hash, label, domain, status) VALUES (?, ?, ?, ?, 'pending')`
  ).run(user.id, keyHash, label || 'External Skill', domain);

  // In a real app, we might notify the user (email, websocket, etc.)
  res.status(202).json({ 
    message: 'Connection request sent. Please approve it in your TRAQ Dashboard.',
    key: rawKey // We give the key now, but it won't work until 'active'
  });
});

app.post('/api/keys/generate', requireAuth, async (req, res) => {
  const userId = getUserId(req);
  const { label } = req.body;
  const rawKey = 'traq_' + randomBytes(32).toString('hex');
  const keyHash = await argon2.hash(rawKey, { type: argon2.argon2i });
  db.prepare(
    `INSERT INTO api_keys (user_id, key_hash, label, status) VALUES (?, ?, ?, 'pending')`
  ).run(userId, keyHash, label || 'My API Key');
  res.json({ key: rawKey, status: 'pending', message: 'API key created. Activate it in Settings to use it.' });
});

app.get('/api/keys', requireAuth, (req, res) => {
  const userId = getUserId(req);
  const keys = db.prepare(
    `SELECT id, label, domain, status, created_at, can_read_tasks, can_write_tasks, can_read_analytics,
     can_manage_reminders, can_manage_time, can_read_dashboard, can_read_logs
     FROM api_keys WHERE user_id = ? ORDER BY created_at DESC`
  ).all(userId);
  res.json(keys);
});

app.patch('/api/keys/:id/approve', requireAuth, (req, res) => {
  const userId = getUserId(req);
  const { id } = req.params;

  const key = db.prepare('SELECT id FROM api_keys WHERE id = ? AND user_id = ?').get(id, userId);
  if (!key) return res.status(404).json({ error: 'Connection request not found' });

  db.prepare(`UPDATE api_keys SET status = 'active' WHERE id = ? AND user_id = ?`).run(id, userId);
  res.json({ message: 'Connection approved. The agent now has full access to your productivity data.' });
});

app.delete('/api/keys/:id/reject', requireAuth, (req, res) => {
  const userId = getUserId(req);
  const { id } = req.params;
  const key = db.prepare('SELECT id FROM api_keys WHERE id = ? AND user_id = ? AND status = "pending"').get(id, userId);
  if (!key) return res.status(404).json({ error: 'Connection request not found' });
  db.prepare('DELETE FROM api_keys WHERE id = ? AND user_id = ?').run(id, userId);
  res.json({ message: 'Connection rejected' });
});

app.patch('/api/keys/:id', requireAuth, (req, res) => {
  const userId = getUserId(req);
  const { id } = req.params;
  const { label, status } = req.body;

  const key = db.prepare('SELECT id FROM api_keys WHERE id = ? AND user_id = ?').get(id, userId);
  if (!key) return res.status(404).json({ error: 'API key not found' });

  db.prepare(`
    UPDATE api_keys SET
      label = COALESCE(?, label),
      status = COALESCE(?, status)
    WHERE id = ? AND user_id = ?
  `).run(label ?? null, status ?? null, id, userId);
  res.json({ message: 'API key updated' });
});

app.delete('/api/keys/:id', requireAuth, (req, res) => {
  const userId = getUserId(req);
  const { id } = req.params;
  db.prepare('DELETE FROM api_keys WHERE id = ? AND user_id = ?').run(id, userId);
  res.json({ message: 'API key revoked' });
});

// ============================================================
// PROTECTED USER ROUTES
// ============================================================

app.get('/api/user', requireAuth, (req, res) => {
  const userId = getUserId(req);
  const user = db.prepare('SELECT id, name, email, timezone, profile_picture, profile_emoji, telegram_bot_token, telegram_webhook_url, time_format FROM users WHERE id = ?').get(userId) as { id: number; name: string; email: string; timezone: string; profile_picture: string | null; profile_emoji: string | null; telegram_bot_token: string | null; telegram_webhook_url: string | null; time_format: string } | undefined;
  if (!user) return res.status(404).json({ error: 'User not found' });
  res.json(user);
});

app.get('/api/users/exists', (req, res) => {
  // Public endpoint: used by the UI to decide whether to show login or signup
  const result = db.prepare('SELECT COUNT(*) as count FROM users').get() as { count: number };
  res.json({ exists: result.count > 0 });
});

app.put('/api/user/profile', requireAuth, (req, res) => {
  const userId = getUserId(req);
  const { profile_picture, profile_emoji } = req.body;
  db.prepare('UPDATE users SET profile_picture = ?, profile_emoji = ? WHERE id = ?').run(profile_picture || null, profile_emoji || null, userId);
  res.json({ message: 'Profile updated' });
});

app.put('/api/user/timezone', requireAuth, (req, res) => {
  const userId = getUserId(req);
  const { timezone } = req.body;
  if (!timezone || !VALID_TZ_SET.has(timezone)) {
    return res.status(400).json({ error: 'Invalid timezone' });
  }
  db.prepare('UPDATE users SET timezone = ? WHERE id = ?').run(timezone, userId);
  res.json({ message: 'Timezone updated', timezone });
});

app.put('/api/user/time-format', requireAuth, (req, res) => {
  const userId = getUserId(req);
  const { time_format } = req.body;
  if (!time_format || !['24h', '12h'].includes(time_format)) {
    return res.status(400).json({ error: 'Invalid time format. Must be 24h or 12h' });
  }
  db.prepare('UPDATE users SET time_format = ? WHERE id = ?').run(time_format, userId);
  res.json({ message: 'Time format updated', time_format });
});

app.get('/api/tasks', requireAuth, (req, res) => {
  const userId = getUserId(req);
  const tasks = db.prepare(`
    SELECT id, name, type, points_per_hour, static_points, estimated_hours, 
           day_of_week, scheduled_date, created_at 
    FROM tasks 
    WHERE user_id = ? 
    ORDER BY created_at DESC
  `).all(userId);
  const formattedTasks = tasks.map((t: any) => ({
    ...t,
    day: t.scheduled_date || t.day_of_week || 'all'
  }));
  res.json(formattedTasks);
});

app.post('/api/tasks', requireAuth, (req, res) => {
  const userId = getUserId(req);
  const { name, type, pointsPerHour, staticPoints, days, estimatedHours } = req.body;
  
  if (!name || typeof name !== 'string' || name.trim().length === 0) {
    return res.status(400).json({ error: 'Task name is required' });
  }
  
  if (!type || !['static', 'dynamic'].includes(type)) {
    return res.status(400).json({ error: 'Task type must be "static" or "dynamic"' });
  }
  
  if (type === 'dynamic' && (!pointsPerHour || pointsPerHour <= 0)) {
    return res.status(400).json({ error: 'Dynamic tasks require positive points per hour' });
  }
  
  if (type === 'static' && (!staticPoints || staticPoints <= 0)) {
    return res.status(400).json({ error: 'Static tasks require positive static points' });
  }
  
  if (type === 'static' && estimatedHours && estimatedHours < 0) {
    return res.status(400).json({ error: 'Estimated hours cannot be negative' });
  }
  
  const ALL_DAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
  let dayOfWeek: string | null = null;
  let scheduledDate: string | null = null;
  
  if (days === 'all' || days === null || days === undefined) {
    dayOfWeek = null;
    scheduledDate = null;
  } else if (typeof days === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(days)) {
    dayOfWeek = null;
    scheduledDate = days;
  } else if (Array.isArray(days)) {
    if (days.length === 0 || days.length === 7) {
      dayOfWeek = null;
      scheduledDate = null;
    } else {
      const validDays = days.filter(d => ALL_DAYS.includes(d));
      dayOfWeek = validDays.join(',');
      scheduledDate = null;
    }
  } else if (typeof days === 'string' && ALL_DAYS.includes(days)) {
    dayOfWeek = days;
    scheduledDate = null;
  } else {
    dayOfWeek = null;
    scheduledDate = null;
  }
  
  const stmt = db.prepare(`
    INSERT INTO tasks (user_id, name, type, day_of_week, scheduled_date, points_per_hour, static_points, estimated_hours) 
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const result = stmt.run(
    userId, name, type, dayOfWeek, scheduledDate, 
    pointsPerHour || null, staticPoints || null, estimatedHours || 0
  );
  
  res.json({ 
    id: result.lastInsertRowid, name, type, days,
    points_per_hour: pointsPerHour, 
    static_points: staticPoints, 
    estimated_hours: estimatedHours,
    day_of_week: dayOfWeek,
    scheduled_date: scheduledDate
  });
});

app.delete('/api/tasks/:id', requireAuth, (req, res) => {
  const userId = getUserId(req);
  const taskId = req.params.id;
  db.prepare('DELETE FROM reminders WHERE task_id = ? AND user_id = ?').run(taskId, userId);
  db.prepare('DELETE FROM tasks WHERE id = ? AND user_id = ?').run(taskId, userId);
  res.json({ message: 'Task and associated reminders deleted' });
});

app.put('/api/tasks/:id', requireAuth, (req, res) => {
  const userId = getUserId(req);
  const { name, type, pointsPerHour, staticPoints, days, estimatedHours } = req.body;
  
  if (!name || typeof name !== 'string' || name.trim().length === 0) {
    return res.status(400).json({ error: 'Task name is required' });
  }
  
  if (!type || !['static', 'dynamic'].includes(type)) {
    return res.status(400).json({ error: 'Task type must be "static" or "dynamic"' });
  }
  
  if (type === 'dynamic' && (!pointsPerHour || pointsPerHour <= 0)) {
    return res.status(400).json({ error: 'Dynamic tasks require positive points per hour' });
  }
  
  if (type === 'static' && (!staticPoints || staticPoints <= 0)) {
    return res.status(400).json({ error: 'Static tasks require positive static points' });
  }
  
  if (type === 'static' && estimatedHours && estimatedHours < 0) {
    return res.status(400).json({ error: 'Estimated hours cannot be negative' });
  }
  
  const ALL_DAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
  let dayOfWeek: string | null = null;
  let scheduledDate: string | null = null;
  
  if (days === 'all' || days === null || days === undefined) {
    dayOfWeek = null;
    scheduledDate = null;
  } else if (typeof days === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(days)) {
    dayOfWeek = null;
    scheduledDate = days;
  } else if (Array.isArray(days)) {
    if (days.length === 0 || days.length === 7) {
      dayOfWeek = null;
      scheduledDate = null;
    } else {
      const validDays = days.filter(d => ALL_DAYS.includes(d));
      dayOfWeek = validDays.join(',');
      scheduledDate = null;
    }
  } else if (typeof days === 'string' && ALL_DAYS.includes(days)) {
    dayOfWeek = days;
    scheduledDate = null;
  } else {
    dayOfWeek = null;
    scheduledDate = null;
  }
  
  db.prepare(`
    UPDATE tasks SET name = ?, type = ?, day_of_week = ?, scheduled_date = ?, 
                     points_per_hour = ?, static_points = ?, estimated_hours = ?
    WHERE id = ? AND user_id = ?
  `).run(name, type, dayOfWeek, scheduledDate, pointsPerHour || null, staticPoints || null, estimatedHours || 0, req.params.id, userId);
  
  res.json({ message: 'Task updated' });
});

app.get('/api/dashboard/:date', requireAuth, (req, res) => {
  const userId = getUserId(req);
  const { date } = req.params;
  
  const dayOfWeek = new Date(date as string).toLocaleDateString('en-US', { weekday: 'long' }).toLowerCase();
  
  const tasks = db.prepare(`
    SELECT 
      t.id, t.name, t.type, t.day_of_week, t.scheduled_date, 
      t.points_per_hour, t.static_points, t.estimated_hours,
      tc.id as completion_id, tc.completed,
      COALESCE(SUM(te.hours), 0) as time_logged
    FROM tasks t
    LEFT JOIN task_completions tc ON t.id = tc.task_id AND tc.date = ?
    LEFT JOIN time_entries te ON t.id = te.task_id AND te.date = ?
    WHERE t.user_id = ? AND (
      (t.day_of_week IS NULL AND t.scheduled_date IS NULL) OR
      (t.day_of_week IS NOT NULL AND (t.day_of_week = ? OR t.day_of_week LIKE ? OR t.day_of_week LIKE ? OR t.day_of_week LIKE ?)) OR
      t.scheduled_date = ?
    )
    GROUP BY t.id
    ORDER BY t.created_at DESC
  `).all(date, date, userId, dayOfWeek, `${dayOfWeek},%`, `%,${dayOfWeek},%`, `%,${dayOfWeek}`, date);

  const tasksWithEntries = db.prepare(`
    SELECT te.id, te.task_id, te.hours, te.created_at 
    FROM time_entries te
    JOIN tasks t ON te.task_id = t.id
    WHERE t.user_id = ? AND te.date = ?
    ORDER BY te.created_at DESC
  `).all(userId, date) as { id: number; task_id: number; hours: number; created_at: string }[];

  const timeEntriesMap = new Map<number, { id: number; hours: number; created_at: string }[]>();
  for (const entry of tasksWithEntries) {
    if (!timeEntriesMap.has(entry.task_id)) {
      timeEntriesMap.set(entry.task_id, []);
    }
    timeEntriesMap.get(entry.task_id)!.push({ id: entry.id, hours: entry.hours, created_at: entry.created_at });
  }

  const tasksWithData = tasks.map((task: any) => ({
    id: task.id, 
    name: task.name, 
    type: task.type, 
    day: task.scheduled_date || task.day_of_week || 'all',
    day_of_week: task.day_of_week,
    scheduled_date: task.scheduled_date,
    points_per_hour: task.points_per_hour, 
    static_points: task.static_points,
    estimated_hours: task.estimated_hours,
    daily_id: task.completion_id, 
    completed: !!task.completed, 
    time_logged: task.time_logged || 0, 
    time_entries: timeEntriesMap.get(task.id) || []
  }));

  const summary = db.prepare(`
    WITH todays_tasks AS (
      SELECT t.id, t.static_points, t.points_per_hour
      FROM tasks t
      WHERE t.user_id = ? AND (
        (t.day_of_week IS NULL AND t.scheduled_date IS NULL) OR
        (t.day_of_week IS NOT NULL AND (t.day_of_week = ? OR t.day_of_week LIKE ? OR t.day_of_week LIKE ? OR t.day_of_week LIKE ?)) OR
        t.scheduled_date = ?
      )
    )
    SELECT 
      COALESCE((SELECT SUM(tt.static_points) FROM task_completions tc JOIN todays_tasks tt ON tc.task_id = tt.id WHERE tc.date = ? AND tc.completed = 1), 0) +
      COALESCE((SELECT SUM(te.hours * tt.points_per_hour) FROM time_entries te JOIN todays_tasks tt ON te.task_id = tt.id WHERE te.date = ?), 0) as total_points,
      (SELECT COUNT(*) FROM task_completions tc JOIN todays_tasks tt ON tc.task_id = tt.id WHERE tc.date = ? AND tc.completed = 1) as completed_tasks,
      (SELECT COUNT(*) FROM todays_tasks) as total_tasks,
      (SELECT COALESCE(SUM(te.hours), 0) FROM time_entries te JOIN todays_tasks tt ON te.task_id = tt.id WHERE te.date = ?) as total_hours
  `).get(userId, dayOfWeek, `${dayOfWeek},%`, `%,${dayOfWeek},%`, `%,${dayOfWeek}`, date, date, date, date, date);

  res.json({ date, tasks: tasksWithData, summary });
});

app.post('/api/dashboard/complete', requireAuth, (req, res) => {
  const userId = getUserId(req);
  const { taskId, date, completed } = req.body;
  
  const task = db.prepare('SELECT type, estimated_hours FROM tasks WHERE id = ? AND user_id = ?').get(taskId, userId) as any;
  if (!task) {
    return res.status(404).json({ error: 'Task not found' });
  }
  
  const existing = db.prepare('SELECT id FROM task_completions WHERE task_id = ? AND date = ?').get(taskId, date) as any;
  
  if (completed) {
    if (existing) {
      db.prepare(`UPDATE task_completions SET completed = 1 WHERE id = ?`).run(existing.id);
    } else {
      db.prepare(`INSERT INTO task_completions (task_id, date, completed) VALUES (?, ?, 1)`).run(taskId, date);
    }
    // Auto-log estimated_hours for static tasks when completed
    if (task.type === 'static' && task.estimated_hours > 0) {
      db.prepare('INSERT INTO time_entries (task_id, date, hours) VALUES (?, ?, ?)').run(taskId, date, task.estimated_hours);
    }
  } else {
    if (existing) {
      db.prepare(`UPDATE task_completions SET completed = 0 WHERE id = ?`).run(existing.id);
    }
    // Remove auto-logged time when static task is uncompleted
    if (task.type === 'static' && task.estimated_hours > 0) {
      db.prepare('DELETE FROM time_entries WHERE task_id = ? AND date = ? AND hours = ?')
        .run(taskId, date, task.estimated_hours);
    }
  }
  
  res.json({ message: 'Task completion updated' });
});

app.post('/api/dashboard/log-time', requireAuth, (req, res) => {
  const userId = getUserId(req);
  const { taskId, date, hours } = req.body;
  
  if (!hours || hours <= 0) {
    return res.status(400).json({ error: 'Hours must be greater than 0' });
  }
  
  const task = db.prepare('SELECT id FROM tasks WHERE id = ? AND user_id = ?').get(taskId, userId);
  if (!task) {
    return res.status(404).json({ error: 'Task not found' });
  }
  
  db.prepare(`INSERT INTO time_entries (task_id, date, hours) VALUES (?, ?, ?)`).run(taskId, date, hours);
  
  const existing = db.prepare('SELECT id FROM task_completions WHERE task_id = ? AND date = ?').get(taskId, date);
  
  if (!existing) {
    db.prepare(`INSERT INTO task_completions (task_id, date, completed) VALUES (?, ?, 1)`).run(taskId, date);
  }
  
  res.json({ message: 'Time logged successfully' });
});

app.delete('/api/dashboard/time-entry/:id', requireAuth, (req, res) => {
  const userId = getUserId(req);
  const { id } = req.params;
  
  const entry = db.prepare(`
    SELECT te.task_id, te.date, te.hours 
    FROM time_entries te
    JOIN tasks t ON te.task_id = t.id
    WHERE te.id = ? AND t.user_id = ?
  `).get(id, userId) as { task_id: number; date: string; hours: number } | undefined;
  
  if (!entry) {
    return res.status(404).json({ error: 'Time entry not found' });
  }
  
  db.prepare('DELETE FROM time_entries WHERE id = ?').run(id);
  
  const totalHours = db.prepare(`
    SELECT COALESCE(SUM(hours), 0) as total FROM time_entries WHERE task_id = ? AND date = ?
  `).get(entry.task_id, entry.date) as { total: number };
  
  const existing = db.prepare('SELECT id FROM task_completions WHERE task_id = ? AND date = ?').get(entry.task_id, entry.date);
  
  if (totalHours.total > 0 && existing) {
    db.prepare(`UPDATE task_completions SET completed = 1 WHERE id = ?`).run((existing as any).id);
  } else if (existing) {
    db.prepare(`UPDATE task_completions SET completed = 0 WHERE id = ?`).run((existing as any).id);
  }
  
  res.json({ message: 'Time entry deleted' });
});

app.get('/api/dashboard/time-entries/:taskId/:date', requireAuth, (req, res) => {
  const userId = getUserId(req);
  const { taskId, date } = req.params;
  
  const task = db.prepare('SELECT id FROM tasks WHERE id = ? AND user_id = ?').get(taskId, userId);
  if (!task) {
    return res.status(404).json({ error: 'Task not found' });
  }
  
  const entries = db.prepare(`
    SELECT id, hours, created_at FROM time_entries 
    WHERE task_id = ? AND date = ? 
    ORDER BY created_at DESC
  `).all(taskId, date);
  res.json(entries);
});

app.get('/api/analytics/productivity-trend', requireAuth, (req, res) => {
  const userId = getUserId(req);
  const { period } = req.query;
  const tz = getAnalyticsTimezone(req);

  if (period === 'all') {
    const firstDate = db.prepare(`
      SELECT MIN(tc.date) as first_date FROM task_completions tc
      JOIN tasks t ON tc.task_id = t.id
      WHERE t.user_id = ? AND ((tc.completed = 1) OR EXISTS (SELECT 1 FROM time_entries te WHERE te.task_id = tc.task_id AND te.date = tc.date))
    `).get(userId) as { first_date: string } | undefined;

    if (!firstDate?.first_date) {
      return res.json([]);
    }
    const end = ymdInTimezone(tz);
    const result = db.prepare(`
      WITH RECURSIVE dates(date) AS (
        SELECT ?
        UNION ALL
        SELECT date(date, '+1 day')
        FROM dates
        WHERE date < ?
      )
      SELECT 
        d.date,
        COALESCE((SELECT SUM(t.static_points) FROM task_completions tc JOIN tasks t ON tc.task_id = t.id WHERE tc.date = d.date AND tc.completed = 1 AND t.user_id = ?), 0) +
        COALESCE((SELECT SUM(te.hours * t.points_per_hour) FROM time_entries te JOIN tasks t ON te.task_id = t.id WHERE te.date = d.date AND t.user_id = ?), 0) as total_points
      FROM dates d
      ORDER BY d.date
    `).all(firstDate.first_date, end, userId, userId);
    return res.json(result);
  }

  const bounds = getRollingPeriodBounds(period as string, tz);
  if (!bounds) {
    return res.json([]);
  }
  const result = db.prepare(`
    WITH RECURSIVE dates(date) AS (
      SELECT ?
      UNION ALL
      SELECT date(date, '+1 day')
      FROM dates
      WHERE date < ?
    ),
    daily_static AS (
      SELECT tc.date, SUM(t.static_points) as points
      FROM task_completions tc
      JOIN tasks t ON tc.task_id = t.id
      WHERE t.user_id = ? AND tc.completed = 1 AND tc.date >= ? AND tc.date <= ?
      GROUP BY tc.date
    ),
    daily_dynamic AS (
      SELECT te.date, SUM(te.hours * t.points_per_hour) as points
      FROM time_entries te
      JOIN tasks t ON te.task_id = t.id
      WHERE t.user_id = ? AND te.date >= ? AND te.date <= ?
      GROUP BY te.date
    )
    SELECT 
      d.date,
      COALESCE(ds.points, 0) + COALESCE(dd.points, 0) as total_points
    FROM dates d
    LEFT JOIN daily_static ds ON d.date = ds.date
    LEFT JOIN daily_dynamic dd ON d.date = dd.date
    ORDER BY d.date
  `).all(bounds.start, bounds.end, userId, bounds.start, bounds.end, userId, bounds.start, bounds.end);
  return res.json(result);
});

app.get('/api/analytics/productivity-trend/previous', requireAuth, (req, res) => {
  const userId = getUserId(req);
  const { period } = req.query;
  const tz = getAnalyticsTimezone(req);

  if (period === 'all') {
    return res.json([]);
  }

  const bounds = getPreviousRollingPeriodBounds(period as string, tz);
  if (!bounds) {
    return res.json([]);
  }
  const result = db.prepare(`
    WITH RECURSIVE dates(date) AS (
      SELECT ?
      UNION ALL
      SELECT date(date, '+1 day')
      FROM dates
      WHERE date < ?
    ),
    daily_static AS (
      SELECT tc.date, SUM(t.static_points) as points
      FROM task_completions tc
      JOIN tasks t ON tc.task_id = t.id
      WHERE t.user_id = ? AND tc.completed = 1 AND tc.date >= ? AND tc.date <= ?
      GROUP BY tc.date
    ),
    daily_dynamic AS (
      SELECT te.date, SUM(te.hours * t.points_per_hour) as points
      FROM time_entries te
      JOIN tasks t ON te.task_id = t.id
      WHERE t.user_id = ? AND te.date >= ? AND te.date <= ?
      GROUP BY te.date
    )
    SELECT 
      d.date,
      COALESCE(ds.points, 0) + COALESCE(dd.points, 0) as total_points
    FROM dates d
    LEFT JOIN daily_static ds ON d.date = ds.date
    LEFT JOIN daily_dynamic dd ON d.date = dd.date
    ORDER BY d.date
  `).all(bounds.start, bounds.end, userId, bounds.start, bounds.end, userId, bounds.start, bounds.end);
  return res.json(result);
});

app.get('/api/analytics/task-contribution', requireAuth, (req, res) => {
  const userId = getUserId(req);
  const { period } = req.query;
  const tz = getAnalyticsTimezone(req);

  if (period === 'all') {
    const firstDate = db.prepare(`
      SELECT MIN(tc.date) as first_date FROM task_completions tc
      JOIN tasks t ON tc.task_id = t.id
      WHERE t.user_id = ? AND ((tc.completed = 1) OR EXISTS (SELECT 1 FROM time_entries te WHERE te.task_id = tc.task_id AND te.date = tc.date))
    `).get(userId) as { first_date: string } | undefined;

    if (!firstDate?.first_date) {
      return res.json([]);
    }
    const end = ymdInTimezone(tz);
    const result = db.prepare(`
      WITH task_static AS (
        SELECT tc.task_id, SUM(t.static_points) as points
        FROM task_completions tc
        JOIN tasks t ON tc.task_id = t.id
        WHERE tc.completed = 1 AND tc.date >= ? AND tc.date <= ? AND t.user_id = ?
        GROUP BY tc.task_id
      ),
      task_dynamic AS (
        SELECT te.task_id, SUM(te.hours * t.points_per_hour) as points
        FROM time_entries te
        JOIN tasks t ON te.task_id = t.id
        WHERE te.date >= ? AND te.date <= ? AND t.user_id = ?
        GROUP BY te.task_id
      )
      SELECT 
        t.name,
        COALESCE(ts.points, 0) + COALESCE(td.points, 0) as total_points
      FROM tasks t
      LEFT JOIN task_static ts ON t.id = ts.task_id
      LEFT JOIN task_dynamic td ON t.id = td.task_id
      WHERE t.user_id = ? AND (ts.points IS NOT NULL OR td.points IS NOT NULL)
      ORDER BY total_points DESC
    `).all(firstDate.first_date, end, userId, firstDate.first_date, end, userId, userId);
    return res.json(result);
  }

  const bounds = getRollingPeriodBounds(period as string, tz);
  if (!bounds) {
    return res.json([]);
  }
  const result = db.prepare(`
    WITH task_static AS (
      SELECT tc.task_id, SUM(t.static_points) as points
      FROM task_completions tc
      JOIN tasks t ON tc.task_id = t.id
      WHERE tc.completed = 1 AND tc.date >= ? AND tc.date <= ? AND t.user_id = ?
      GROUP BY tc.task_id
    ),
    task_dynamic AS (
      SELECT te.task_id, SUM(te.hours * t.points_per_hour) as points
      FROM time_entries te
      JOIN tasks t ON te.task_id = t.id
      WHERE te.date >= ? AND te.date <= ? AND t.user_id = ?
      GROUP BY te.task_id
    )
    SELECT 
      t.name,
      COALESCE(ts.points, 0) + COALESCE(td.points, 0) as total_points
    FROM tasks t
    LEFT JOIN task_static ts ON t.id = ts.task_id
    LEFT JOIN task_dynamic td ON t.id = td.task_id
    WHERE t.user_id = ? AND (ts.points IS NOT NULL OR td.points IS NOT NULL)
    ORDER BY total_points DESC
  `).all(bounds.start, bounds.end, userId, bounds.start, bounds.end, userId, userId);
  return res.json(result);
});

app.get('/api/analytics/task-contribution/previous', requireAuth, (req, res) => {
  const userId = getUserId(req);
  const { period } = req.query;
  const tz = getAnalyticsTimezone(req);

  if (period === 'all') {
    return res.json([]);
  }

  const bounds = getPreviousRollingPeriodBounds(period as string, tz);
  if (!bounds) {
    return res.json([]);
  }
  const result = db.prepare(`
    WITH task_static AS (
      SELECT tc.task_id, SUM(t.static_points) as points
      FROM task_completions tc
      JOIN tasks t ON tc.task_id = t.id
      WHERE tc.completed = 1 AND tc.date >= ? AND tc.date <= ? AND t.user_id = ?
      GROUP BY tc.task_id
    ),
    task_dynamic AS (
      SELECT te.task_id, SUM(te.hours * t.points_per_hour) as points
      FROM time_entries te
      JOIN tasks t ON te.task_id = t.id
      WHERE te.date >= ? AND te.date <= ? AND t.user_id = ?
      GROUP BY te.task_id
    )
    SELECT 
      t.name,
      COALESCE(ts.points, 0) + COALESCE(td.points, 0) as total_points
    FROM tasks t
    LEFT JOIN task_static ts ON t.id = ts.task_id
    LEFT JOIN task_dynamic td ON t.id = td.task_id
    WHERE t.user_id = ? AND (ts.points IS NOT NULL OR td.points IS NOT NULL)
    ORDER BY total_points DESC
  `).all(bounds.start, bounds.end, userId, bounds.start, bounds.end, userId, userId);
  return res.json(result);
});

app.get('/api/analytics/task-completion-rate', requireAuth, (req, res) => {
  const userId = getUserId(req);
  const { period } = req.query;
  const tz = getAnalyticsTimezone(req);

  if (period === 'all') {
    const firstDate = db.prepare(`
      SELECT MIN(tc.date) as first_date FROM task_completions tc
      JOIN tasks t ON tc.task_id = t.id
      WHERE t.user_id = ?
    `).get(userId) as { first_date: string } | undefined;

    if (!firstDate?.first_date) {
      return res.json([]);
    }
    const end = ymdInTimezone(tz);
    const result = db.prepare(`
      SELECT 
        t.name,
        COUNT(tc.id) as total_days,
        COUNT(CASE WHEN tc.completed THEN 1 END) as completed_days,
        CASE 
          WHEN COUNT(tc.id) > 0 
          THEN ROUND(CAST(COUNT(CASE WHEN tc.completed THEN 1 END) AS REAL) * 100.0 / COUNT(tc.id), 1)
          ELSE 0 
        END as completion_rate
      FROM tasks t
      LEFT JOIN task_completions tc ON t.id = tc.task_id AND tc.date >= ? AND tc.date <= ?
      WHERE t.user_id = ?
      GROUP BY t.id, t.name
      ORDER BY completion_rate DESC
    `).all(firstDate.first_date, end, userId);
    return res.json(result);
  }

  const bounds = getRollingPeriodBounds(period as string, tz);
  if (!bounds) {
    return res.json([]);
  }
  const result = db.prepare(`
    SELECT 
      t.name,
      COUNT(tc.id) as total_days,
      COUNT(CASE WHEN tc.completed THEN 1 END) as completed_days,
      CASE 
        WHEN COUNT(tc.id) > 0 
        THEN ROUND(CAST(COUNT(CASE WHEN tc.completed THEN 1 END) AS REAL) * 100.0 / COUNT(tc.id), 1)
        ELSE 0 
      END as completion_rate
    FROM tasks t
    LEFT JOIN task_completions tc ON t.id = tc.task_id AND tc.date >= ? AND tc.date <= ?
    WHERE t.user_id = ?
    GROUP BY t.id, t.name
    ORDER BY completion_rate DESC
  `).all(bounds.start, bounds.end, userId);
  return res.json(result);
});

app.get('/api/analytics/task-completion-rate/previous', requireAuth, (req, res) => {
  const userId = getUserId(req);
  const { period } = req.query;
  const tz = getAnalyticsTimezone(req);

  if (period === 'all') {
    return res.json([]);
  }

  const bounds = getPreviousRollingPeriodBounds(period as string, tz);
  if (!bounds) {
    return res.json([]);
  }
  const result = db.prepare(`
    SELECT 
      t.name,
      COUNT(tc.id) as total_days,
      COUNT(CASE WHEN tc.completed THEN 1 END) as completed_days,
      CASE 
        WHEN COUNT(tc.id) > 0 
        THEN ROUND(CAST(COUNT(CASE WHEN tc.completed THEN 1 END) AS REAL) * 100.0 / COUNT(tc.id), 1)
        ELSE 0 
      END as completion_rate
    FROM tasks t
    LEFT JOIN task_completions tc ON t.id = tc.task_id AND tc.date >= ? AND tc.date <= ?
    WHERE t.user_id = ?
    GROUP BY t.id, t.name
    ORDER BY completion_rate DESC
  `).all(bounds.start, bounds.end, userId);
  return res.json(result);
});

app.get('/api/analytics/time-allocation', requireAuth, (req, res) => {
  const userId = getUserId(req);
  const { period } = req.query;
  const tz = getAnalyticsTimezone(req);

  if (period === 'all') {
    const firstDate = db.prepare(`
      SELECT MIN(te.date) as first_date FROM time_entries te
      JOIN tasks t ON te.task_id = t.id
      WHERE t.user_id = ?
    `).get(userId) as { first_date: string } | undefined;

    if (!firstDate?.first_date) {
      return res.json([]);
    }
    const end = ymdInTimezone(tz);
    const result = db.prepare(`
      SELECT 
        t.name,
        COALESCE(SUM(te.hours), 0) as total_hours
      FROM tasks t
      LEFT JOIN time_entries te ON t.id = te.task_id AND te.date >= ? AND te.date <= ?
      WHERE t.user_id = ?
      GROUP BY t.id, t.name
      HAVING total_hours > 0
      ORDER BY total_hours DESC
    `).all(firstDate.first_date, end, userId);
    return res.json(result);
  }

  const bounds = getRollingPeriodBounds(period as string, tz);
  if (!bounds) {
    return res.json([]);
  }
  const result = db.prepare(`
    SELECT 
      t.name,
      COALESCE(SUM(te.hours), 0) as total_hours
    FROM tasks t
    LEFT JOIN time_entries te ON t.id = te.task_id AND te.date >= ? AND te.date <= ?
    WHERE t.user_id = ?
    GROUP BY t.id, t.name
    HAVING total_hours > 0
    ORDER BY total_hours DESC
  `).all(bounds.start, bounds.end, userId);
  return res.json(result);
});

app.get('/api/analytics/time-allocation/previous', requireAuth, (req, res) => {
  const userId = getUserId(req);
  const { period } = req.query;
  const tz = getAnalyticsTimezone(req);

  if (period === 'all') {
    return res.json([]);
  }

  const bounds = getPreviousRollingPeriodBounds(period as string, tz);
  if (!bounds) {
    return res.json([]);
  }
  const result = db.prepare(`
    SELECT 
      t.name,
      COALESCE(SUM(te.hours), 0) as total_hours
    FROM tasks t
    LEFT JOIN time_entries te ON t.id = te.task_id AND te.date >= ? AND te.date <= ?
    WHERE t.user_id = ?
    GROUP BY t.id, t.name
    HAVING total_hours > 0
    ORDER BY total_hours DESC
  `).all(bounds.start, bounds.end, userId);
  return res.json(result);
});

app.get('/api/analytics/time-trend', requireAuth, (req, res) => {
  const userId = getUserId(req);
  const { period } = req.query;
  const tz = getAnalyticsTimezone(req);

  if (period === 'all') {
    const firstDate = db.prepare(`
      SELECT MIN(te.date) as first_date FROM time_entries te
      JOIN tasks t ON te.task_id = t.id
      WHERE t.user_id = ?
    `).get(userId) as { first_date: string } | undefined;

    if (!firstDate?.first_date) {
      return res.json([]);
    }
    const end = ymdInTimezone(tz);
    const result = db.prepare(`
      WITH RECURSIVE dates(date) AS (
        SELECT ?
        UNION ALL
        SELECT date(date, '+1 day')
        FROM dates
        WHERE date < ?
      )
      SELECT 
        d.date,
        COALESCE((SELECT SUM(te.hours) FROM time_entries te JOIN tasks t ON te.task_id = t.id WHERE te.date = d.date AND t.user_id = ?), 0) as total_hours
      FROM dates d
      ORDER BY d.date
    `).all(firstDate.first_date, end, userId);
    return res.json(result);
  }

  const bounds = getRollingPeriodBounds(period as string, tz);
  if (!bounds) {
    return res.json([]);
  }
  const result = db.prepare(`
    WITH RECURSIVE dates(date) AS (
      SELECT ?
      UNION ALL
      SELECT date(date, '+1 day')
      FROM dates
      WHERE date < ?
    )
    SELECT 
      d.date,
      COALESCE((SELECT SUM(te.hours) FROM time_entries te JOIN tasks t ON te.task_id = t.id WHERE te.date = d.date AND t.user_id = ?), 0) as total_hours
    FROM dates d
    ORDER BY d.date
  `).all(bounds.start, bounds.end, userId);
  return res.json(result);
});

app.get('/api/analytics/time-trend/previous', requireAuth, (req, res) => {
  const userId = getUserId(req);
  const { period } = req.query;
  const tz = getAnalyticsTimezone(req);

  if (period === 'all') {
    return res.json([]);
  }

  const bounds = getPreviousRollingPeriodBounds(period as string, tz);
  if (!bounds) {
    return res.json([]);
  }
  const result = db.prepare(`
    WITH RECURSIVE dates(date) AS (
      SELECT ?
      UNION ALL
      SELECT date(date, '+1 day')
      FROM dates
      WHERE date < ?
    )
    SELECT 
      d.date,
      COALESCE((SELECT SUM(te.hours) FROM time_entries te JOIN tasks t ON te.task_id = t.id WHERE te.date = d.date AND t.user_id = ?), 0) as total_hours
    FROM dates d
    ORDER BY d.date
  `).all(bounds.start, bounds.end, userId);
  return res.json(result);
});

app.get('/api/analytics/most-productive-day', requireAuth, (req, res) => {
  const userId = getUserId(req);
  const { period } = req.query;
  const tz = getAnalyticsTimezone(req);

  if (period === 'all') {
    const firstDate = db.prepare(`
      SELECT MIN(tc.date) as first_date FROM task_completions tc
      JOIN tasks t ON tc.task_id = t.id
      WHERE t.user_id = ? AND ((tc.completed = 1) OR EXISTS (SELECT 1 FROM time_entries te WHERE te.task_id = tc.task_id AND te.date = tc.date))
    `).get(userId) as { first_date: string } | undefined;

    if (!firstDate?.first_date) {
      return res.json([]);
    }
    const end = ymdInTimezone(tz);
    const result = db.prepare(`
      SELECT 
        strftime('%w', tc.date) as day_num,
        CASE strftime('%w', tc.date)
          WHEN '0' THEN 'Sunday'
          WHEN '1' THEN 'Monday'
          WHEN '2' THEN 'Tuesday'
          WHEN '3' THEN 'Wednesday'
          WHEN '4' THEN 'Thursday'
          WHEN '5' THEN 'Friday'
          WHEN '6' THEN 'Saturday'
        END as day_name,
        AVG(CASE WHEN tc.completed THEN COALESCE(t.static_points, 0) ELSE 0 END + COALESCE(te.hours * t.points_per_hour, 0)) as avg_points
      FROM task_completions tc
      JOIN tasks t ON tc.task_id = t.id
      LEFT JOIN time_entries te ON tc.task_id = te.task_id AND tc.date = te.date
      WHERE tc.date >= ? AND tc.date <= ? AND t.user_id = ?
      GROUP BY strftime('%w', tc.date)
      ORDER BY day_num
    `).all(firstDate.first_date, end, userId);
    return res.json(result);
  }

  const bounds = getRollingPeriodBounds(period as string, tz);
  if (!bounds) {
    return res.json([]);
  }
  const result = db.prepare(`
    SELECT 
      strftime('%w', tc.date) as day_num,
      CASE strftime('%w', tc.date)
        WHEN '0' THEN 'Sunday'
        WHEN '1' THEN 'Monday'
        WHEN '2' THEN 'Tuesday'
        WHEN '3' THEN 'Wednesday'
        WHEN '4' THEN 'Thursday'
        WHEN '5' THEN 'Friday'
        WHEN '6' THEN 'Saturday'
      END as day_name,
      AVG(CASE WHEN tc.completed THEN COALESCE(t.static_points, 0) ELSE 0 END + COALESCE(te.hours * t.points_per_hour, 0)) as avg_points
    FROM task_completions tc
    JOIN tasks t ON tc.task_id = t.id
    LEFT JOIN time_entries te ON tc.task_id = te.task_id AND tc.date = te.date
    WHERE tc.date >= ? AND tc.date <= ? AND t.user_id = ?
    GROUP BY strftime('%w', tc.date)
    ORDER BY day_num
  `).all(bounds.start, bounds.end, userId);
  return res.json(result);
});

app.get('/api/analytics/most-productive-day/previous', requireAuth, (req, res) => {
  const userId = getUserId(req);
  const { period } = req.query;
  const tz = getAnalyticsTimezone(req);

  if (period === 'all') {
    return res.json([]);
  }

  const bounds = getPreviousRollingPeriodBounds(period as string, tz);
  if (!bounds) {
    return res.json([]);
  }
  const result = db.prepare(`
    SELECT 
      strftime('%w', tc.date) as day_num,
      CASE strftime('%w', tc.date)
        WHEN '0' THEN 'Sunday'
        WHEN '1' THEN 'Monday'
        WHEN '2' THEN 'Tuesday'
        WHEN '3' THEN 'Wednesday'
        WHEN '4' THEN 'Thursday'
        WHEN '5' THEN 'Friday'
        WHEN '6' THEN 'Saturday'
      END as day_name,
      AVG(CASE WHEN tc.completed THEN COALESCE(t.static_points, 0) ELSE 0 END + COALESCE(te.hours * t.points_per_hour, 0)) as avg_points
    FROM task_completions tc
    JOIN tasks t ON tc.task_id = t.id
    LEFT JOIN time_entries te ON tc.task_id = te.task_id AND tc.date = te.date
    WHERE tc.date >= ? AND tc.date <= ? AND t.user_id = ?
    GROUP BY strftime('%w', tc.date)
    ORDER BY day_num
  `).all(bounds.start, bounds.end, userId);
  return res.json(result);
});

app.get('/api/analytics/productivity-trend-compare', requireAuth, (req, res) => {
  const userId = getUserId(req);
  const { period } = req.query;
  const tz = getAnalyticsTimezone(req);

  if (period === 'all') {
    return res.json([]);
  }

  if (period === '0') {
    const today = ymdInTimezone(tz);
    const yest = addCalendarDaysYmd(today, -1);
    const cur = db.prepare(`
      SELECT (COALESCE((SELECT SUM(t2.static_points) FROM task_completions tc JOIN tasks t2 ON tc.task_id = t2.id WHERE tc.date = ? AND tc.completed = 1 AND t2.user_id = ?), 0) + COALESCE((SELECT SUM(te.hours * t2.points_per_hour) FROM time_entries te JOIN tasks t2 ON te.task_id = t2.id WHERE te.date = ? AND t2.user_id = ?), 0)) as v
    `).get(today, userId, today, userId) as { v: number } | undefined;
    const prev = db.prepare(`
      SELECT (COALESCE((SELECT SUM(t2.static_points) FROM task_completions tc JOIN tasks t2 ON tc.task_id = t2.id WHERE tc.date = ? AND tc.completed = 1 AND t2.user_id = ?), 0) + COALESCE((SELECT SUM(te.hours * t2.points_per_hour) FROM time_entries te JOIN tasks t2 ON te.task_id = t2.id WHERE te.date = ? AND t2.user_id = ?), 0)) as v
    `).get(yest, userId, yest, userId) as { v: number } | undefined;
    return res.json([{
      date: 'Today',
      current: cur?.v ?? 0,
      previous: prev?.v ?? 0
    }]);
  }

  const curBounds = getRollingPeriodBounds(period as string, tz);
  const prevBounds = getPreviousRollingPeriodBounds(period as string, tz);
  if (!curBounds || !prevBounds) {
    return res.json([]);
  }
  const current = db.prepare(`
    WITH RECURSIVE dates(date) AS (
      SELECT ? UNION ALL
      SELECT date(date, '+1 day') FROM dates WHERE date < ?
    )
    SELECT d.date,
      COALESCE(SUM(CASE WHEN tc.completed THEN t.static_points ELSE 0 END), 0) +
      COALESCE(SUM(te.hours * t.points_per_hour), 0) as current
    FROM dates d
    LEFT JOIN task_completions tc ON d.date = tc.date
    LEFT JOIN tasks t ON tc.task_id = t.id AND t.user_id = ?
    LEFT JOIN time_entries te ON tc.task_id = te.task_id AND tc.date = te.date
    GROUP BY d.date
    ORDER BY d.date
  `).all(curBounds.start, curBounds.end, userId) as { date: string; current: number }[];

  const previous = db.prepare(`
    WITH RECURSIVE dates(date) AS (
      SELECT ? UNION ALL
      SELECT date(date, '+1 day') FROM dates WHERE date < ?
    )
    SELECT d.date,
      COALESCE(SUM(CASE WHEN tc.completed THEN t.static_points ELSE 0 END), 0) +
      COALESCE(SUM(te.hours * t.points_per_hour), 0) as previous
    FROM dates d
    LEFT JOIN task_completions tc ON d.date = tc.date
    LEFT JOIN tasks t ON tc.task_id = t.id AND t.user_id = ?
    LEFT JOIN time_entries te ON tc.task_id = te.task_id AND tc.date = te.date
    GROUP BY d.date
    ORDER BY d.date
  `).all(prevBounds.start, prevBounds.end, userId) as { date: string; previous: number }[];

  const result = current.map((row, i) => ({
    date: row.date,
    current: row.current,
    previous: previous[i]?.previous ?? 0
  }));
  return res.json(result);
});

app.get('/api/analytics/time-trend-compare', requireAuth, (req, res) => {
  const userId = getUserId(req);
  const { period } = req.query;
  const tz = getAnalyticsTimezone(req);

  if (period === 'all') {
    return res.json([]);
  }

  if (period === '0') {
    const today = ymdInTimezone(tz);
    const yest = addCalendarDaysYmd(today, -1);
    const cur = db.prepare(`
      SELECT COALESCE(SUM(te.hours), 0) as v
      FROM time_entries te
      JOIN tasks t ON te.task_id = t.id
      WHERE te.date = ? AND t.user_id = ?
    `).get(today, userId) as { v: number } | undefined;
    const prev = db.prepare(`
      SELECT COALESCE(SUM(te.hours), 0) as v
      FROM time_entries te
      JOIN tasks t ON te.task_id = t.id
      WHERE te.date = ? AND t.user_id = ?
    `).get(yest, userId) as { v: number } | undefined;
    return res.json([{
      date: 'Today',
      current: cur?.v ?? 0,
      previous: prev?.v ?? 0
    }]);
  }

  const curBounds = getRollingPeriodBounds(period as string, tz);
  const prevBounds = getPreviousRollingPeriodBounds(period as string, tz);
  if (!curBounds || !prevBounds) {
    return res.json([]);
  }
  const current = db.prepare(`
    WITH RECURSIVE dates(date) AS (
      SELECT ? UNION ALL
      SELECT date(date, '+1 day') FROM dates WHERE date < ?
    )
    SELECT d.date,
      COALESCE(SUM(te.hours), 0) as current
    FROM dates d
    LEFT JOIN time_entries te ON d.date = te.date
    LEFT JOIN tasks t ON te.task_id = t.id AND t.user_id = ?
    GROUP BY d.date
    ORDER BY d.date
  `).all(curBounds.start, curBounds.end, userId) as { date: string; current: number }[];

  const previous = db.prepare(`
    WITH RECURSIVE dates(date) AS (
      SELECT ? UNION ALL
      SELECT date(date, '+1 day') FROM dates WHERE date < ?
    )
    SELECT d.date,
      COALESCE(SUM(te.hours), 0) as previous
    FROM dates d
    LEFT JOIN time_entries te ON d.date = te.date
    LEFT JOIN tasks t ON te.task_id = t.id AND t.user_id = ?
    GROUP BY d.date
    ORDER BY d.date
  `).all(prevBounds.start, prevBounds.end, userId) as { date: string; previous: number }[];

  const result = current.map((row, i) => ({
    date: row.date,
    current: row.current,
    previous: previous[i]?.previous ?? 0
  }));
  return res.json(result);
});

app.get('/api/analytics/efficiency-trend-compare', requireAuth, (req, res) => {
  const userId = getUserId(req);
  const { period } = req.query;
  const tz = getAnalyticsTimezone(req);

  if (period === 'all') {
    return res.json([]);
  }

  if (period === '0') {
    const today = ymdInTimezone(tz);
    const yest = addCalendarDaysYmd(today, -1);
    const current = db.prepare(`
      SELECT 
        (COALESCE((SELECT SUM(t2.static_points) FROM task_completions tc JOIN tasks t2 ON tc.task_id = t2.id WHERE tc.date = ? AND tc.completed = 1 AND t2.user_id = ?), 0) +
         COALESCE((SELECT SUM(te.hours * t2.points_per_hour) FROM time_entries te JOIN tasks t2 ON te.task_id = t2.id WHERE te.date = ? AND t2.user_id = ?), 0)) as total_points,
        (COALESCE((SELECT SUM(te.hours) FROM time_entries te JOIN tasks t2 ON te.task_id = t2.id WHERE te.date = ? AND t2.user_id = ?), 0)) as total_hours
    `).get(today, userId, today, userId, today, userId) as { total_points: number; total_hours: number };
    const previous = db.prepare(`
      SELECT 
        (COALESCE((SELECT SUM(t2.static_points) FROM task_completions tc JOIN tasks t2 ON tc.task_id = t2.id WHERE tc.date = ? AND tc.completed = 1 AND t2.user_id = ?), 0) +
         COALESCE((SELECT SUM(te.hours * t2.points_per_hour) FROM time_entries te JOIN tasks t2 ON te.task_id = t2.id WHERE te.date = ? AND t2.user_id = ?), 0)) as total_points,
        (COALESCE((SELECT SUM(te.hours) FROM time_entries te JOIN tasks t2 ON te.task_id = t2.id WHERE te.date = ? AND t2.user_id = ?), 0)) as total_hours
    `).get(yest, userId, yest, userId, yest, userId) as { total_points: number; total_hours: number };
    const currentEff = current && current.total_hours > 0 ? current.total_points / current.total_hours : 0;
    const previousEff = previous && previous.total_hours > 0 ? previous.total_points / previous.total_hours : 0;
    return res.json([{ date: 'Today', current: currentEff, previous: previousEff }]);
  }

  const curBounds = getRollingPeriodBounds(period as string, tz);
  const prevBounds = getPreviousRollingPeriodBounds(period as string, tz);
  if (!curBounds || !prevBounds) {
    return res.json([]);
  }
  const current = db.prepare(`
    WITH RECURSIVE dates(date) AS (
      SELECT ? UNION ALL
      SELECT date(date, '+1 day') FROM dates WHERE date < ?
    )
    SELECT d.date,
      COALESCE((SELECT SUM(t2.static_points) FROM task_completions tc JOIN tasks t2 ON tc.task_id = t2.id WHERE tc.date = d.date AND tc.completed = 1 AND t2.user_id = ?), 0) +
      COALESCE((SELECT SUM(te.hours * t2.points_per_hour) FROM time_entries te JOIN tasks t2 ON te.task_id = t2.id WHERE te.date = d.date AND t2.user_id = ?), 0) as total_points,
      COALESCE((SELECT SUM(te.hours) FROM time_entries te JOIN tasks t2 ON te.task_id = t2.id WHERE te.date = d.date AND t2.user_id = ?), 0) as total_hours
    FROM dates d
    ORDER BY d.date
  `).all(curBounds.start, curBounds.end, userId, userId, userId) as { date: string; total_points: number; total_hours: number }[];

  const previous = db.prepare(`
    WITH RECURSIVE dates(date) AS (
      SELECT ? UNION ALL
      SELECT date(date, '+1 day') FROM dates WHERE date < ?
    )
    SELECT d.date,
      COALESCE((SELECT SUM(t2.static_points) FROM task_completions tc JOIN tasks t2 ON tc.task_id = t2.id WHERE tc.date = d.date AND tc.completed = 1 AND t2.user_id = ?), 0) +
      COALESCE((SELECT SUM(te.hours * t2.points_per_hour) FROM time_entries te JOIN tasks t2 ON te.task_id = t2.id WHERE te.date = d.date AND t2.user_id = ?), 0) as total_points,
      COALESCE((SELECT SUM(te.hours) FROM time_entries te JOIN tasks t2 ON te.task_id = t2.id WHERE te.date = d.date AND t2.user_id = ?), 0) as total_hours
    FROM dates d
    ORDER BY d.date
  `).all(prevBounds.start, prevBounds.end, userId, userId, userId) as { date: string; total_points: number; total_hours: number }[];

  const result = current.map((d, i) => {
    const currentEff = d.total_hours > 0 ? d.total_points / d.total_hours : 0;
    const p = previous[i];
    const previousEff = p && p.total_hours > 0 ? p.total_points / p.total_hours : 0;
    return { date: d.date, current: currentEff, previous: previousEff };
  });
  return res.json(result);
});

app.get('/api/analytics/daily/:date', requireAuth, (req, res) => {
  const userId = getUserId(req);
  const { date } = req.params;
  
  const result = db.prepare(`
    SELECT 
      COALESCE(SUM(CASE WHEN tc.completed THEN t.static_points ELSE 0 END), 0) +
      COALESCE(SUM(te.hours * t.points_per_hour), 0) as total_points,
      COALESCE(SUM(te.hours), 0) as total_hours,
      COUNT(CASE WHEN tc.completed THEN 1 END) as completed_tasks,
      COUNT(DISTINCT t.id) as total_tasks
    FROM tasks t
    LEFT JOIN task_completions tc ON t.id = tc.task_id AND tc.date = ?
    LEFT JOIN time_entries te ON t.id = te.task_id AND tc.date = te.date
    WHERE t.user_id = ?
  `).get(date, userId);

  const avgResult = db.prepare(`
    SELECT AVG(daily_points) as avg_points FROM (
      SELECT 
        COALESCE(SUM(CASE WHEN tc.completed THEN t.static_points ELSE 0 END), 0) +
        COALESCE(SUM(te.hours * t.points_per_hour), 0) as daily_points
      FROM tasks t
      LEFT JOIN task_completions tc ON t.id = tc.task_id
      LEFT JOIN time_entries te ON t.id = te.task_id AND tc.date = te.date
      WHERE tc.date IS NOT NULL AND t.user_id = ?
      GROUP BY tc.date
    )
  `).get(userId) as { avg_points: number } | undefined;

  res.json({
    ...(result as object),
    average_productivity: avgResult?.avg_points || 0
  });
});

app.post('/api/reset', requireAuth, (req, res) => {
  const userId = getUserId(req);
  db.prepare('DELETE FROM time_entries WHERE task_id IN (SELECT id FROM tasks WHERE user_id = ?)').run(userId);
  db.prepare('DELETE FROM task_completions WHERE task_id IN (SELECT id FROM tasks WHERE user_id = ?)').run(userId);
  db.prepare('DELETE FROM reminders WHERE user_id = ?').run(userId);
  db.prepare('DELETE FROM tasks WHERE user_id = ?').run(userId);
  res.json({ message: 'Data reset successfully' });
});

// ==================== REMINDERS ====================

app.get('/api/reminders', requireAuth, (req, res) => {
  const userId = getUserId(req);
  const reminders = db.prepare(`
    SELECT r.*, t.name as task_name
    FROM reminders r
    LEFT JOIN tasks t ON r.task_id = t.id
    WHERE r.user_id = ?
    ORDER BY r.time ASC
  `).all(userId);
  res.json(reminders);
});

app.post('/api/reminders', requireAuth, (req, res) => {
  const userId = getUserId(req);
  const { title, description, time, day_pattern, scheduled_date, task_id } = req.body;
  
  if (!title || !time) {
    return res.status(400).json({ error: 'Title and time are required' });
  }

  // Verify task_id ownership if provided
  if (task_id) {
    const task = db.prepare('SELECT id FROM tasks WHERE id = ? AND user_id = ?').get(task_id, userId);
    if (!task) {
      return res.status(403).json({ error: 'Task not found or does not belong to you' });
    }
  }
  
  try {
    const result = db.prepare(`
      INSERT INTO reminders (user_id, title, description, time, day_pattern, scheduled_date, task_id)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(userId, title, description || null, time, day_pattern || 'all', scheduled_date || null, task_id || null);
    
    res.json({ 
      id: result.lastInsertRowid, 
      title, 
      description, 
      time, 
      day_pattern: day_pattern || 'all', 
      scheduled_date: scheduled_date || null,
      task_id 
    });
  } catch (error) {
    res.status(500).json({ error: 'Failed to create reminder' });
  }
});

app.put('/api/reminders/:id', requireAuth, (req, res) => {
  const userId = getUserId(req);
  const { id } = req.params;
  const { title, description, time, day_pattern, scheduled_date, task_id } = req.body;
  
  const existing = db.prepare('SELECT * FROM reminders WHERE id = ? AND user_id = ?').get(id, userId) as any;
  if (!existing) {
    return res.status(404).json({ error: 'Reminder not found' });
  }

  // Verify task_id ownership if provided
  if (task_id) {
    const task = db.prepare('SELECT id FROM tasks WHERE id = ? AND user_id = ?').get(task_id, userId);
    if (!task) {
      return res.status(403).json({ error: 'Task not found or does not belong to you' });
    }
  }
  
  try {
    db.prepare(`
      UPDATE reminders SET title = ?, description = ?, time = ?, day_pattern = ?, scheduled_date = ?, task_id = ?
      WHERE id = ? AND user_id = ?
    `).run(
      title !== undefined ? title : existing.title, 
      description !== undefined ? description : existing.description, 
      time !== undefined ? time : existing.time, 
      day_pattern !== undefined ? day_pattern : existing.day_pattern, 
      scheduled_date !== undefined ? scheduled_date : existing.scheduled_date, 
      task_id !== undefined ? task_id : existing.task_id, 
      id, 
      userId
    );
    
    res.json({ message: 'Reminder updated' });
  } catch (error) {
    res.status(500).json({ error: 'Failed to update reminder' });
  }
});

app.delete('/api/reminders/:id', requireAuth, (req, res) => {
  const userId = getUserId(req);
  const { id } = req.params;
  
  db.prepare('DELETE FROM reminders WHERE id = ? AND user_id = ?').run(id, userId);
  res.json({ message: 'Reminder deleted' });
});

app.get('/api/reminders/due', requireAuth, (req, res) => {
  const userId = getUserId(req);
  const today = new Date().toISOString().split('T')[0];
  
  const reminders = db.prepare(`
    SELECT r.*, t.name as task_name
    FROM reminders r
    LEFT JOIN tasks t ON r.task_id = t.id
    WHERE r.user_id = ?
    AND (r.is_sent = 0 OR r.last_sent_date != ?)
    ORDER BY r.time ASC
  `).all(userId, today);
  
  res.json(reminders);
});

app.post('/api/reminders/:id/sent', requireAuth, (req, res) => {
  const userId = getUserId(req);
  const { id } = req.params;
  const today = new Date().toISOString().split('T')[0];
  
  db.prepare(`
    UPDATE reminders SET is_sent = 1, last_sent_date = ?
    WHERE id = ? AND user_id = ?
  `).run(today, id, userId);
  
  res.json({ message: 'Reminder marked as sent' });
});

app.post('/api/reminders/:id/reset', requireAuth, (req, res) => {
  const userId = getUserId(req);
  const { id } = req.params;
  
  db.prepare(`
    UPDATE reminders SET is_sent = 0, last_sent_date = NULL
    WHERE id = ? AND user_id = ?
  `).run(id, userId);
  
  res.json({ message: 'Reminder reset' });
});

// ==================== TELEGRAM (grammY) ====================

app.get('/api/telegram/status', requireAuth, (req, res) => {
  const userId = getUserId(req);
  const user = db.prepare(
    'SELECT telegram_bot_token, telegram_webhook_url, telegram_chat_id FROM users WHERE id = ?'
  ).get(userId) as {
    telegram_bot_token: string | null;
    telegram_webhook_url: string | null;
    telegram_chat_id: string | null;
  } | undefined;

  const hasToken = !!user?.telegram_bot_token;
  const hasWebhook = !!user?.telegram_webhook_url;
  const hasChatId = !!user?.telegram_chat_id;
  const connected = hasToken && hasChatId;

  res.json({
    hasToken,
    hasWebhook,
    hasChatId,
    connected,
    chatId: user?.telegram_chat_id || null,
  });
});

app.post('/api/telegram/test', requireAuth, async (req, res) => {
  const userId = getUserId(req);
  const user = db.prepare('SELECT telegram_bot_token, telegram_chat_id FROM users WHERE id = ?').get(userId) as {
    telegram_bot_token: string | null;
    telegram_chat_id: string | null;
  } | undefined;

  if (!user?.telegram_bot_token) {
    return res.status(400).json({ error: 'Telegram bot not configured' });
  }

  if (!user?.telegram_chat_id) {
    return res.status(400).json({ error: 'No chat ID found. Send a message to your bot first.' });
  }

  try {
    const success = await botManager.sendMessage(
      userId,
      '✅ Test message successful! Your Telegram integration is working.'
    );

    if (success) {
      addLog(userId, 'telegram', 'success', 'Test message sent');
      res.json({ success: true, message: 'Test message sent successfully' });
    } else {
      res.status(400).json({ error: 'Failed to send test message' });
    }
  } catch (error) {
    res.status(500).json({ error: 'Failed to connect to Telegram' });
  }
});

app.post('/api/telegram/validate-token', requireAuth, async (req, res) => {
  const { token } = req.body;

  if (!token) {
    return res.status(400).json({ error: 'Token is required' });
  }

  try {
    const bot = new Bot(token);
    const me = await bot.api.getMe();
    
    res.json({
      success: true,
      bot: {
        id: me.id,
        username: me.username,
        first_name: me.first_name,
      },
    });
  } catch (error) {
    res.status(400).json({ error: 'Invalid bot token' });
  }
});

app.post('/api/telegram/save-token', requireAuth, async (req, res) => {
  const userId = getUserId(req);
  const { token } = req.body;

  if (!token) {
    return res.status(400).json({ error: 'Token is required' });
  }

  // Check if token is already used by another user
  const existing = db.prepare('SELECT id FROM users WHERE telegram_bot_token = ? AND id != ?').get(token, userId);
  if (existing) {
    return res.status(400).json({ error: 'This bot token is already in use by another account' });
  }

  try {
    db.prepare('UPDATE users SET telegram_bot_token = ? WHERE id = ?').run(token, userId);
    addLog(userId, 'telegram', 'success', 'Bot token saved');

    // Start the bot with long polling
    await botManager.createOrUpdateBot(userId);

    res.json({ message: 'Token saved and bot started successfully' });
  } catch (error) {
    addLog(userId, 'telegram', 'error', 'Failed to save bot token');
    res.status(500).json({ error: 'Failed to save token' });
  }
});
app.post('/api/telegram/save-webhook', requireAuth, async (req, res) => {
  const userId = getUserId(req);
  const { url } = req.body;

  if (!url) {
    return res.status(400).json({ error: 'Webhook URL is required' });
  }

  // Validate URL format
  try {
    new URL(url);
  } catch {
    return res.status(400).json({ error: 'Invalid URL format' });
  }

  try {
    db.prepare('UPDATE users SET telegram_webhook_url = ? WHERE id = ?').run(url, userId);
    addLog(userId, 'telegram', 'success', 'Webhook URL saved', { url });
    res.json({ message: 'Webhook URL saved successfully' });
  } catch (error) {
    addLog(userId, 'telegram', 'error', 'Failed to save webhook URL');
    res.status(500).json({ error: 'Failed to save webhook URL' });
  }
});

// GrammY handles messages via long polling - no webhook endpoint needed!

app.post('/api/telegram/disconnect', requireAuth, async (req, res) => {
  const userId = getUserId(req);

  try {
    await botManager.stopBot(userId);
    db.prepare('UPDATE users SET telegram_bot_token = NULL, telegram_webhook_url = NULL, telegram_chat_id = NULL WHERE id = ?').run(userId);
    addLog(userId, 'telegram', 'info', 'Telegram disconnected');
    res.json({ message: 'Telegram disconnected successfully' });
  } catch (error) {
    addLog(userId, 'telegram', 'error', 'Failed to disconnect Telegram');
    res.status(500).json({ error: 'Failed to disconnect' });
  }
});

// ==================== LOGS ====================

app.get('/api/logs', requireAuth, (req, res) => {
  const userId = getUserId(req);
  const { source, level, limit = '200' } = req.query;
  
  try {
    if (!fs.existsSync(LOG_FILE)) {
      return res.json([]);
    }
    
    const content = fs.readFileSync(LOG_FILE, 'utf-8');
    const lines = content.trim().split('\n').filter((line: string) => line.length > 0);
    
    const logs = lines.map((line: string, index: number) => {
      // Parse: [timestamp] [level] [source] [user:userId] message - details
      const match = line.match(/^\[([^\]]+)\] \[([^\]]+)\] \[([^\]]+)\] \[user:([^\]]+)\] (.+)$/);
      if (match) {
        const [, timestamp, logLevel, logSource, logUser, rest] = match;
        
        // Filter by user ID
        if (logUser !== userId.toString() && logUser !== 'system') {
          return null;
        }

        const detailMatch = rest.match(/^(.+) - (.+)$/);
        return {
          id: index,
          created_at: timestamp,
          level: logLevel,
          source: logSource,
          message: detailMatch ? detailMatch[1] : rest,
          details: detailMatch ? detailMatch[2] : null,
        };
      }
      return null;
    }).filter(Boolean);
    
    let filtered = logs as any[];
    
    if (source) {
      filtered = filtered.filter(l => l.source === source);
    }
    
    if (level) {
      filtered = filtered.filter(l => l.level === level);
    }
    
    // Sort by newest first and limit
    filtered = filtered.reverse().slice(0, parseInt(limit as string));
    
    res.json(filtered);
  } catch (error) {
    console.error('Failed to fetch logs:', error);
    res.status(500).json({ error: 'Failed to fetch logs' });
  }
});

app.delete('/api/logs', requireAuth, (req, res) => {
  const userId = getUserId(req);
  try {
    if (fs.existsSync(LOG_FILE)) {
      const content = fs.readFileSync(LOG_FILE, 'utf-8');
      const lines = content.trim().split('\n').filter((line: string) => line.length > 0);
      
      const userTag = `[user:${userId}]`;
      const remainingLines = lines.filter(line => !line.includes(userTag));
      
      if (remainingLines.length === 0) {
        fs.unlinkSync(LOG_FILE);
      } else {
        fs.writeFileSync(LOG_FILE, remainingLines.join('\n') + '\n');
      }
    }
    res.json({ message: 'Your logs cleared' });
  } catch (error) {
    res.status(500).json({ error: 'Failed to clear logs' });
  }
});

// ==================== TELEGRAM REMINDER JOB ====================

const DAY_MAP: Record<number, string> = {
  0: 'sunday',
  1: 'monday',
  2: 'tuesday',
  3: 'wednesday',
  4: 'thursday',
  5: 'friday',
  6: 'saturday',
};

function formatTimeByPreference(time: string, timeFormat: string): string {
  const [hours, minutes] = time.split(':').map(Number);
  if (timeFormat === '24h') {
    return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
  }
  const period = hours >= 12 ? 'PM' : 'AM';
  const hour12 = hours % 12 || 12;
  return `${hour12}:${String(minutes).padStart(2, '0')} ${period}`;
}

async function sendTelegramReminder(reminder: any, timeFormat: string = '24h') {
  const today = new Date();
  
  let message = `🔔 *Reminder*\n`;
  message += `━━━━━━━━━━━━━━━\n`;
  message += `📝 "${reminder.title}"\n`;
  message += `⏰ ${formatTimeByPreference(reminder.time, timeFormat)}\n`;
  message += `📅 ${formatDate(today)}\n`;
  
  if (reminder.description) {
    message += `📋 Note: ${reminder.description}\n`;
  }
  
  if (reminder.task_name) {
    message += `📌 Task: ${reminder.task_name}`;
  }
  
  return await botManager.sendMessage(reminder.user_id, message, 'Markdown');
}

function formatDate(date: Date): string {
  const options: Intl.DateTimeFormatOptions = { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' };
  return date.toLocaleDateString('en-US', options);
}

function checkAndSendReminders() {
  const now = new Date();
  
  const reminders = db.prepare(`
    SELECT r.*, t.name as task_name, u.time_format, u.timezone
    FROM reminders r
    LEFT JOIN tasks t ON r.task_id = t.id
    LEFT JOIN users u ON r.user_id = u.id
    WHERE r.is_sent = 0 OR r.scheduled_date IS NULL
  `).all() as any[];
  
  for (const reminder of reminders) {
    const tz = reminder.timezone || 'UTC';
    let userTimeStr = '';
    let userDateStr = '';
    let userDayName = '';

    try {
      userTimeStr = new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(now);
      userDateStr = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
      userDayName = new Intl.DateTimeFormat('en-US', { timeZone: tz, weekday: 'long' }).format(now).toLowerCase();
    } catch (e) {
      // Fallback to UTC if timezone is invalid
      userTimeStr = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(now);
      userDateStr = new Intl.DateTimeFormat('en-CA', { timeZone: 'UTC', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
      userDayName = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', weekday: 'long' }).format(now).toLowerCase();
    }

    if (reminder.time !== userTimeStr) continue;
    if (reminder.last_sent_date === userDateStr) continue;

    let shouldSend = false;
    
    if (reminder.scheduled_date) {
      // One-time reminder: only send if scheduled for user's today
      shouldSend = reminder.scheduled_date === userDateStr;
    } else {
      // Recurring reminder: check day_pattern against user's today
      const dayPattern = reminder.day_pattern;
      shouldSend = dayPattern === 'all' || dayPattern.split(',').includes(userDayName);
    }
    
    if (shouldSend) {
      sendTelegramReminder(reminder, reminder.time_format || '24h').then((sent: boolean) => {
        if (sent) {
          const isOneTime = !!reminder.scheduled_date;
          if (isOneTime) {
            db.prepare(`
              DELETE FROM reminders
              WHERE id = ?
            `).run(reminder.id);
          } else {
            db.prepare(`
              UPDATE reminders SET last_sent_date = ?
              WHERE id = ?
            `).run(userDateStr, reminder.id);
          }
          addLog(reminder.user_id, 'reminder', 'success', `Reminder sent: ${reminder.title}`);
        }
      }).catch(() => {
        addLog(reminder.user_id, 'reminder', 'error', `Failed to send reminder: ${reminder.title}`);
      });
    }
  }
}

// ============================================================
// /api/v1/* — AI AGENT ROUTES (Bearer token auth)
// All routes mirror the UI routes but authenticate via API key.
// ============================================================

// ── PROFILE / USER ───────────────────────────────────────────
app.get('/api/v1/user/context', requireBearer(), (req, res) => {
  const userId = getUserId(req);
  const user = db.prepare(
    'SELECT id, name, email, timezone, profile_emoji, time_format, telegram_chat_id, telegram_bot_token FROM users WHERE id = ?'
  ).get(userId) as any;
  
  if (!user) return res.status(404).json({ error: 'User not found' });

  const tz = user.timezone || 'UTC';
  const today = ymdInTimezone(tz);
  const dayOfWeek = new Date(today).toLocaleDateString('en-US', { weekday: 'long' }).toLowerCase();

  // Get today's summary stats
  const summary = db.prepare(`
    WITH todays_tasks AS (
      SELECT t.id, t.static_points, t.points_per_hour
      FROM tasks t
      WHERE t.user_id = ? AND (
        (t.day_of_week IS NULL AND t.scheduled_date IS NULL) OR
        (t.day_of_week IS NOT NULL AND (t.day_of_week = ? OR t.day_of_week LIKE ? OR t.day_of_week LIKE ? OR t.day_of_week LIKE ?)) OR
        t.scheduled_date = ?
      )
    )
    SELECT 
      COALESCE((SELECT SUM(tt.static_points) FROM task_completions tc JOIN todays_tasks tt ON tc.task_id = tt.id WHERE tc.date = ? AND tc.completed = 1), 0) +
      COALESCE((SELECT SUM(te.hours * tt.points_per_hour) FROM time_entries te JOIN todays_tasks tt ON te.task_id = tt.id WHERE te.date = ?), 0) as total_points,
      (SELECT COUNT(*) FROM task_completions tc JOIN todays_tasks tt ON tc.task_id = tt.id WHERE tc.date = ? AND tc.completed = 1) as completed_tasks,
      (SELECT COUNT(*) FROM todays_tasks) as total_tasks,
      (SELECT COALESCE(SUM(te.hours), 0) FROM time_entries te JOIN todays_tasks tt ON te.task_id = tt.id WHERE te.date = ?) as total_hours
  `).get(userId, dayOfWeek, `${dayOfWeek},%`, `%,${dayOfWeek},%`, `%,${dayOfWeek}`, today, today, today, today, today) as any;

  res.json({
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      timezone: user.timezone,
      time_format: user.time_format,
      profile_emoji: user.profile_emoji
    },
    telegram: {
      connected: !!user.telegram_chat_id,
      bot_configured: !!user.telegram_bot_token
    },
    today: {
      date: today,
      day_name: dayOfWeek,
      summary: summary
    }
  });
});

app.patch('/api/v1/user/settings', requireBearer(), (req, res) => {
  const userId = getUserId(req);
  const { timezone, time_format, profile_emoji } = req.body;
  
  if (timezone && !VALID_TZ_SET.has(timezone)) {
    return res.status(400).json({ error: 'Invalid timezone' });
  }
  if (time_format && !['24h', '12h'].includes(time_format)) {
    return res.status(400).json({ error: 'Invalid time format' });
  }

  db.prepare(`
    UPDATE users SET
      timezone = COALESCE(?, timezone),
      time_format = COALESCE(?, time_format),
      profile_emoji = COALESCE(?, profile_emoji)
    WHERE id = ?
  `).run(timezone ?? null, time_format ?? null, profile_emoji ?? null, userId);

  res.json({ message: 'Settings updated' });
});

app.get('/api/v1/me', requireBearer(), (req, res) => {
  const userId = getUserId(req);
  const user = db.prepare(
    'SELECT id, name, email, timezone, profile_emoji, time_format FROM users WHERE id = ?'
  ).get(userId) as any;
  if (!user) return res.status(404).json({ error: 'User not found' });
  res.json(user);
});

// ── TASKS ────────────────────────────────────────────────────
app.get('/api/v1/tasks', requireBearer('can_read_tasks'), (req, res) => {
  const userId = getUserId(req);
  const tasks = db.prepare(`
    SELECT id, name, type, points_per_hour, static_points, estimated_hours,
           day_of_week, scheduled_date, created_at
    FROM tasks WHERE user_id = ? ORDER BY created_at DESC
  `).all(userId);
  res.json(tasks.map((t: any) => ({ ...t, day: t.scheduled_date || t.day_of_week || 'all' })));
});

app.get('/api/v1/tasks/:id', requireBearer('can_read_tasks'), (req, res) => {
  const userId = getUserId(req);
  const task = db.prepare(
    'SELECT * FROM tasks WHERE id = ? AND user_id = ?'
  ).get(req.params.id, userId) as any;
  if (!task) return res.status(404).json({ error: 'Task not found' });
  res.json(task);
});

app.post('/api/v1/tasks', requireBearer('can_write_tasks'), (req, res) => {
  const userId = getUserId(req);
  const { name, type, days, pointsPerHour, staticPoints, estimatedHours } = req.body;
  
  if (!name || !type) return res.status(400).json({ error: 'name and type are required' });
  
  const ALL_DAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
  let dayOfWeek: string | null = null;
  let scheduledDate: string | null = null;
  
  if (days === 'all' || !days) {
    dayOfWeek = null;
    scheduledDate = null;
  } else if (typeof days === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(days)) {
    scheduledDate = days;
  } else if (Array.isArray(days)) {
    const validDays = days.filter(d => ALL_DAYS.includes(d));
    dayOfWeek = validDays.length === 0 || validDays.length === 7 ? null : validDays.join(',');
  } else if (typeof days === 'string' && ALL_DAYS.includes(days)) {
    dayOfWeek = days;
  }

  const result = db.prepare(`
    INSERT INTO tasks (user_id, name, type, day_of_week, scheduled_date, points_per_hour, static_points, estimated_hours)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(userId, name, type, dayOfWeek, scheduledDate,
    type === 'dynamic' ? (pointsPerHour ?? 0) : null,
    type === 'static' ? (staticPoints ?? 0) : null,
    estimatedHours ?? 0);
  
  res.status(201).json({ id: result.lastInsertRowid, name, type, day: days || 'all' });
});

app.put('/api/v1/tasks/:id', requireBearer('can_write_tasks'), (req, res) => {
  const userId = getUserId(req);
  const { name, type, days, pointsPerHour, staticPoints, estimatedHours } = req.body;
  const existing = db.prepare('SELECT * FROM tasks WHERE id = ? AND user_id = ?').get(req.params.id, userId) as any;
  if (!existing) return res.status(404).json({ error: 'Task not found' });

  let dayOfWeek = existing.day_of_week;
  let scheduledDate = existing.scheduled_date;
  
  if (days !== undefined) {
    const ALL_DAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
    if (days === 'all' || !days) {
      dayOfWeek = null;
      scheduledDate = null;
    } else if (typeof days === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(days)) {
      scheduledDate = days;
      dayOfWeek = null;
    } else if (Array.isArray(days)) {
      const validDays = days.filter(d => ALL_DAYS.includes(d));
      dayOfWeek = validDays.length === 0 || validDays.length === 7 ? null : validDays.join(',');
      scheduledDate = null;
    } else if (typeof days === 'string' && ALL_DAYS.includes(days)) {
      dayOfWeek = days;
      scheduledDate = null;
    }
  }

  db.prepare(`
    UPDATE tasks SET
      name = COALESCE(?, name),
      type = COALESCE(?, type),
      day_of_week = ?,
      scheduled_date = ?,
      points_per_hour = COALESCE(?, points_per_hour),
      static_points = COALESCE(?, static_points),
      estimated_hours = COALESCE(?, estimated_hours)
    WHERE id = ? AND user_id = ?
  `).run(name ?? null, type ?? null, dayOfWeek, scheduledDate,
    pointsPerHour ?? null, staticPoints ?? null, estimatedHours ?? null,
    req.params.id, userId);
  res.json({ message: 'Task updated' });
});

app.delete('/api/v1/tasks/:id', requireBearer('can_write_tasks'), (req, res) => {
  const userId = getUserId(req);
  const existing = db.prepare('SELECT id FROM tasks WHERE id = ? AND user_id = ?').get(req.params.id, userId);
  if (!existing) return res.status(404).json({ error: 'Task not found' });
  db.prepare('DELETE FROM tasks WHERE id = ? AND user_id = ?').run(req.params.id, userId);
  res.json({ message: 'Task deleted' });
});

// ── DASHBOARD ────────────────────────────────────────────────
app.get('/api/v1/dashboard/:date', requireBearer('can_read_dashboard'), (req, res) => {
  // Proxy to the main dashboard handler by re-calling the same DB logic inline
  const userId = getUserId(req);
  const { date } = req.params;
  const dayOfWeek = new Date(date as string).toLocaleDateString('en-US', { weekday: 'long' }).toLowerCase();

  const tasks = db.prepare(`
    SELECT t.id, t.name, t.type, t.day_of_week, t.scheduled_date,
           t.points_per_hour, t.static_points, t.estimated_hours,
           COALESCE(tc.completed, 0) AS completed,
           COALESCE((SELECT SUM(hours) FROM time_entries WHERE task_id = t.id AND date = ?), 0) AS hours_logged
    FROM tasks t
    LEFT JOIN task_completions tc ON tc.task_id = t.id AND tc.date = ?
    WHERE t.user_id = ?
      AND (t.day_of_week = 'all'
        OR t.day_of_week LIKE '%${dayOfWeek}%'
        OR t.scheduled_date = ?)
    ORDER BY t.created_at ASC
  `).all(date, date, userId, date);

  res.json({ date, tasks });
});

app.post('/api/v1/dashboard/complete', requireBearer('can_read_dashboard'), (req, res) => {
  const userId = getUserId(req);
  const { taskId, date, completed } = req.body;
  if (!taskId || !date) return res.status(400).json({ error: 'taskId and date required' });
  
  const task = db.prepare('SELECT type, estimated_hours FROM tasks WHERE id = ? AND user_id = ?').get(taskId, userId) as any;
  if (!task) return res.status(404).json({ error: 'Task not found' });

  // Mirrored logic from /api/dashboard/complete
  const existing = db.prepare('SELECT id FROM task_completions WHERE task_id = ? AND date = ?').get(taskId, date) as any;
  if (completed) {
    if (existing) db.prepare('UPDATE task_completions SET completed = 1 WHERE id = ?').run(existing.id);
    else db.prepare('INSERT INTO task_completions (task_id, date, completed) VALUES (?, ?, 1)').run(taskId, date);
    if (task.type === 'static' && task.estimated_hours > 0) {
      db.prepare('INSERT INTO time_entries (task_id, date, hours) VALUES (?, ?, ?)').run(taskId, date, task.estimated_hours);
    }
  } else {
    if (existing) db.prepare('UPDATE task_completions SET completed = 0 WHERE id = ?').run(existing.id);
    if (task.type === 'static' && task.estimated_hours > 0) {
      db.prepare('DELETE FROM time_entries WHERE task_id = ? AND date = ? AND hours = ?').run(taskId, date, task.estimated_hours);
    }
  }
  res.json({ message: 'Completion updated' });
});

app.post('/api/v1/dashboard/log-time', requireBearer('can_manage_time'), (req, res) => {
  const userId = getUserId(req);
  const { taskId, date, hours } = req.body;
  if (!taskId || !date || hours == null) return res.status(400).json({ error: 'taskId, date, and hours required' });
  if (hours <= 0) return res.status(400).json({ error: 'hours must be positive' });
  const task = db.prepare('SELECT id FROM tasks WHERE id = ? AND user_id = ?').get(taskId, userId);
  if (!task) return res.status(404).json({ error: 'Task not found' });
  const result = db.prepare('INSERT INTO time_entries (task_id, date, hours) VALUES (?, ?, ?)').run(taskId, date, hours);
  db.prepare(`
    INSERT INTO task_completions (task_id, date, completed) VALUES (?, ?, 1)
    ON CONFLICT(task_id, date) DO UPDATE SET completed = 1
  `).run(taskId, date);
  res.status(201).json({ id: result.lastInsertRowid, taskId, date, hours });
});

app.get('/api/v1/dashboard/time-entries/:taskId/:date', requireBearer('can_manage_time'), (req, res) => {
  const userId = getUserId(req);
  const { taskId, date } = req.params;
  const task = db.prepare('SELECT id FROM tasks WHERE id = ? AND user_id = ?').get(taskId, userId);
  if (!task) return res.status(404).json({ error: 'Task not found' });
  const entries = db.prepare('SELECT * FROM time_entries WHERE task_id = ? AND date = ? ORDER BY created_at ASC').all(taskId, date);
  res.json(entries);
});

app.delete('/api/v1/dashboard/time-entry/:id', requireBearer('can_manage_time'), (req, res) => {
  const userId = getUserId(req);
  const entry = db.prepare(`
    SELECT te.id FROM time_entries te
    JOIN tasks t ON t.id = te.task_id
    WHERE te.id = ? AND t.user_id = ?
  `).get(req.params.id, userId);
  if (!entry) return res.status(404).json({ error: 'Time entry not found' });
  db.prepare('DELETE FROM time_entries WHERE id = ?').run(req.params.id);
  res.json({ message: 'Time entry deleted' });
});

// ── REMINDERS ────────────────────────────────────────────────
app.get('/api/v1/reminders', requireBearer('can_manage_reminders'), (req, res) => {
  const userId = getUserId(req);
  const reminders = db.prepare(`
    SELECT r.*, t.name as task_name
    FROM reminders r
    LEFT JOIN tasks t ON r.task_id = t.id
    WHERE r.user_id = ?
    ORDER BY r.time ASC
  `).all(userId);
  res.json(reminders);
});

app.get('/api/v1/reminders/due', requireBearer('can_manage_reminders'), (req, res) => {
  const userId = getUserId(req);
  const today = new Date().toISOString().split('T')[0];
  const reminders = db.prepare(`
    SELECT r.*, t.name as task_name
    FROM reminders r
    LEFT JOIN tasks t ON r.task_id = t.id
    WHERE r.user_id = ? AND (r.is_sent = 0 OR r.last_sent_date != ?)
    ORDER BY r.time ASC
  `).all(userId, today);
  res.json(reminders);
});

app.post('/api/v1/reminders/:id/sent', requireBearer('can_manage_reminders'), (req, res) => {
  const userId = getUserId(req);
  const today = new Date().toISOString().split('T')[0];
  db.prepare('UPDATE reminders SET is_sent = 1, last_sent_date = ? WHERE id = ? AND user_id = ?').run(today, req.params.id, userId);
  res.json({ message: 'Marked as sent' });
});

app.post('/api/v1/reminders/:id/reset', requireBearer('can_manage_reminders'), (req, res) => {
  const userId = getUserId(req);
  db.prepare('UPDATE reminders SET is_sent = 0, last_sent_date = NULL WHERE id = ? AND user_id = ?').run(req.params.id, userId);
  res.json({ message: 'Reminder reset' });
});

app.get('/api/v1/reminders/:id', requireBearer('can_manage_reminders'), (req, res) => {
  const userId = getUserId(req);
  const reminder = db.prepare('SELECT * FROM reminders WHERE id = ? AND user_id = ?').get(req.params.id, userId);
  if (!reminder) return res.status(404).json({ error: 'Reminder not found' });
  res.json(reminder);
});

app.post('/api/v1/reminders', requireBearer('can_manage_reminders'), (req, res) => {
  const userId = getUserId(req);
  const { title, description, time, day_pattern, scheduled_date, task_id } = req.body;
  if (!title || !time) return res.status(400).json({ error: 'title and time are required' });

  // Verify task_id ownership if provided
  if (task_id) {
    const task = db.prepare('SELECT id FROM tasks WHERE id = ? AND user_id = ?').get(task_id, userId);
    if (!task) {
      return res.status(403).json({ error: 'Task not found or does not belong to you' });
    }
  }

  const result = db.prepare(`
    INSERT INTO reminders (user_id, task_id, title, description, time, day_pattern, scheduled_date)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(userId, task_id ?? null, title, description ?? null, time, day_pattern ?? 'all', scheduled_date ?? null);
  res.status(201).json({ id: result.lastInsertRowid, title, time, day_pattern: day_pattern ?? 'all' });
});

app.put('/api/v1/reminders/:id', requireBearer('can_manage_reminders'), (req, res) => {
  const userId = getUserId(req);
  const existing = db.prepare('SELECT id FROM reminders WHERE id = ? AND user_id = ?').get(req.params.id, userId);
  if (!existing) return res.status(404).json({ error: 'Reminder not found' });
  const { title, description, time, day_pattern, scheduled_date, task_id } = req.body;

  // Verify task_id ownership if provided
  if (task_id) {
    const task = db.prepare('SELECT id FROM tasks WHERE id = ? AND user_id = ?').get(task_id, userId);
    if (!task) {
      return res.status(403).json({ error: 'Task not found or does not belong to you' });
    }
  }

  db.prepare(`
    UPDATE reminders SET
      title = COALESCE(?, title),
      description = COALESCE(?, description),
      time = COALESCE(?, time),
      day_pattern = COALESCE(?, day_pattern),
      scheduled_date = COALESCE(?, scheduled_date),
      task_id = COALESCE(?, task_id),
      is_sent = 0
    WHERE id = ? AND user_id = ?
  `).run(title ?? null, description ?? null, time ?? null, day_pattern ?? null, scheduled_date ?? null, task_id ?? null, req.params.id, userId);
  res.json({ message: 'Reminder updated' });
});

app.delete('/api/v1/reminders/:id', requireBearer('can_manage_reminders'), (req, res) => {
  const userId = getUserId(req);
  const existing = db.prepare('SELECT id FROM reminders WHERE id = ? AND user_id = ?').get(req.params.id, userId);
  if (!existing) return res.status(404).json({ error: 'Reminder not found' });
  db.prepare('DELETE FROM reminders WHERE id = ? AND user_id = ?').run(req.params.id, userId);
  res.json({ message: 'Reminder deleted' });
});

// ── TELEGRAM ─────────────────────────────────────────────────
app.post('/api/v1/telegram/token', requireBearer(), async (req, res) => {
  const userId = getUserId(req);
  const { token } = req.body;
  if (!token) return res.status(400).json({ error: 'Token is required' });

  const existing = db.prepare('SELECT id FROM users WHERE telegram_bot_token = ? AND id != ?').get(token, userId);
  if (existing) return res.status(400).json({ error: 'Token already in use' });

  try {
    db.prepare('UPDATE users SET telegram_bot_token = ? WHERE id = ?').run(token, userId);
    await botManager.createOrUpdateBot(userId);
    res.json({ message: 'Token saved and bot started' });
  } catch (e) {
    res.status(500).json({ error: 'Failed to start bot' });
  }
});

app.post('/api/v1/telegram/disconnect', requireBearer(), async (req, res) => {
  const userId = getUserId(req);
  await botManager.stopBot(userId);
  db.prepare('UPDATE users SET telegram_bot_token = NULL, telegram_chat_id = NULL WHERE id = ?').run(userId);
  res.json({ message: 'Telegram disconnected' });
});

// ── DATA RESET ───────────────────────────────────────────────
app.post('/api/v1/reset', requireBearer(), (req, res) => {
  const userId = getUserId(req);
  const { confirm } = req.body;
  if (confirm !== 'PERMANENTLY DELETE ALL DATA') {
    return res.status(400).json({ error: 'To reset, you must provide the confirmation string: PERMANENTLY DELETE ALL DATA' });
  }
  db.prepare('DELETE FROM time_entries WHERE task_id IN (SELECT id FROM tasks WHERE user_id = ?)').run(userId);
  db.prepare('DELETE FROM task_completions WHERE task_id IN (SELECT id FROM tasks WHERE user_id = ?)').run(userId);
  db.prepare('DELETE FROM reminders WHERE user_id = ?').run(userId);
  db.prepare('DELETE FROM tasks WHERE user_id = ?').run(userId);
  res.json({ message: 'All user data has been reset' });
});

// ── ANALYTICS ────────────────────────────────────────────────
// Helper: proxy analytics by reusing the same resolver
function analyticsProxy(path: string, perm: Permission) {
  app.get(`/api/v1${path}`, requireBearer(perm), (req, res) => {
    // Re-use the same internal handler by issuing an internal redirect
    req.url = path + (req.url.includes('?') ? req.url.slice(req.url.indexOf('?')) : '');
    (req as any).userId = (req as any).userId; // already set
    app._router.handle(req, res, () => res.status(404).json({ error: 'Not found' }));
  });
}

// Directly define analytics routes for v1 (clean, no redirect needed)
const analyticsPaths: Array<[string, string]> = [
  ['/analytics/productivity-trend', 'can_read_analytics'],
  ['/analytics/productivity-trend/previous', 'can_read_analytics'],
  ['/analytics/task-contribution', 'can_read_analytics'],
  ['/analytics/task-contribution/previous', 'can_read_analytics'],
  ['/analytics/task-completion-rate', 'can_read_analytics'],
  ['/analytics/task-completion-rate/previous', 'can_read_analytics'],
  ['/analytics/time-allocation', 'can_read_analytics'],
  ['/analytics/time-allocation/previous', 'can_read_analytics'],
  ['/analytics/time-trend', 'can_read_analytics'],
  ['/analytics/time-trend/previous', 'can_read_analytics'],
  ['/analytics/most-productive-day', 'can_read_analytics'],
  ['/analytics/most-productive-day/previous', 'can_read_analytics'],
  ['/analytics/productivity-trend-compare', 'can_read_analytics'],
  ['/analytics/time-trend-compare', 'can_read_analytics'],
  ['/analytics/efficiency-trend-compare', 'can_read_analytics'],
  ['/analytics/daily/:date', 'can_read_analytics'],
];

for (const [path, perm] of analyticsPaths) {
  app.get(`/api/v1${path}`, requireBearer(perm as Permission), (req: express.Request, res: express.Response, next: express.NextFunction) => {
    // Rewrite URL to /api/... and re-route through the same router stack
    const dateParam = (req.params.date as string) ?? '';
    const resolvedPath = path.includes(':date') ? path.split(':date').join(dateParam) : path;
    const qs = req.url.includes('?') ? req.url.slice(req.url.indexOf('?')) : '';
    req.url = `/api${resolvedPath}${qs}`;
    app._router.handle({ ...req, url: req.url } as any, res, next);
  });
}

// ── LOGS ─────────────────────────────────────────────────────
app.get('/api/v1/logs', requireBearer('can_read_logs'), (req, res) => {
  const userId = getUserId(req);
  const { limit = '50', page = '1', level, source } = req.query as Record<string, string>;
  const pageNum = Math.max(1, parseInt(page));
  const limitNum = Math.min(200, Math.max(1, parseInt(limit)));
  const offset = (pageNum - 1) * limitNum;

  // Read from file log, filtered
  const fs = require('fs');
  const LOG_FILE_PATH = require('path').join(process.cwd(), 'logs', 'server.log');
  if (!fs.existsSync(LOG_FILE_PATH)) return res.json({ logs: [], total: 0 });

  const userTag = `[user:${userId}]`;
  const systemTag = `[user:system]`;
  const allLines: string[] = fs.readFileSync(LOG_FILE_PATH, 'utf8').split('\n').filter(Boolean);
  
  const filtered = allLines.filter((l: string) => {
    // Only show user's logs or system logs
    if (!l.includes(userTag) && !l.includes(systemTag)) return false;
    
    if (level && !l.includes(`[${level}]`)) return false;
    if (source && !l.toLowerCase().includes(source.toLowerCase())) return false;
    return true;
  }).reverse();

  res.json({
    logs: filtered.slice(offset, offset + limitNum),
    total: filtered.length,
    page: pageNum,
    limit: limitNum,
  });
});

app.delete('/api/v1/logs', requireBearer('can_read_logs'), (req, res) => {
  const userId = getUserId(req);
  const fs = require('fs');
  const LOG_FILE_PATH = require('path').join(process.cwd(), 'logs', 'server.log');
  try { 
    if (fs.existsSync(LOG_FILE_PATH)) {
      const content = fs.readFileSync(LOG_FILE_PATH, 'utf-8');
      const lines = content.trim().split('\n').filter((line: string) => line.length > 0);
      
      const userTag = `[user:${userId}]`;
      const remainingLines = lines.filter(line => !line.includes(userTag));
      
      if (remainingLines.length === 0) {
        fs.unlinkSync(LOG_FILE_PATH);
      } else {
        fs.writeFileSync(LOG_FILE_PATH, remainingLines.join('\n') + '\n');
      }
    }
  } catch {}
  res.json({ message: 'Your logs cleared' });
});

// ── API KEY INFO (self-inspection) ───────────────────────────
app.get('/api/v1/key/info', requireBearer(), (req, res) => {
  // Returns permissions for the current key
  const userId = getUserId(req);
  const authHeader = req.headers['authorization'] as string;
  const rawKey = authHeader.slice(7);
  const keyHash = createHash('sha256').update(rawKey).digest('hex');
  const cached = bearerCache.get(keyHash);
  if (!cached) return res.status(404).json({ error: 'Key not in cache yet, retry in a moment' });
  res.json({ userId: cached.userId, permissions: cached.permissions });
});

// ── HEALTH ───────────────────────────────────────────────────
app.get('/api/v1/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString(), version: '1.0.0' });
});

// Start reminder job
setInterval(checkAndSendReminders, 60000); // Check every minute


// Initialize Telegram bots
botManager.initializeAllBots().then(() => {
  console.log('Telegram bots initialized');
}).catch((err) => {
  console.error('Failed to initialize Telegram bots:', err);
});

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});

// Graceful shutdown
const shutdown = async () => {
  console.log('Shutting down gracefully...');
  await botManager.stopAllBots();
  db.close();
  process.exit(0);
};

process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);
