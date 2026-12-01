require('dotenv').config();
const express = require('express');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { Pool } = require('pg');

const { DATABASE_URL, JWT_SECRET, TZ_NAME = 'Asia/Kolkata', PORT = 3000, FRONTEND_URL = '' } = process.env;
if (!DATABASE_URL || !JWT_SECRET) {
  console.error('Missing DATABASE_URL or JWT_SECRET. Copy .env.example to .env and fill it in.');
  process.exit(1);
}

// Neon needs SSL
const pool = new Pool({ connectionString: DATABASE_URL, ssl: { rejectUnauthorized: false } });
const q = (text, params) => pool.query(text, params);

const app = express();
app.use(express.json());

// Only your own frontend (Vercel link) and local VS Code Live Server may call this API
const allowed = FRONTEND_URL.split(',').map((s) => s.trim().replace(/\/$/, '')).filter(Boolean)
  .concat(['http://localhost:5500', 'http://127.0.0.1:5500', 'http://localhost:3000']);
app.use(cors({
  origin: (origin, cb) => (!origin || allowed.includes(origin) ? cb(null, true) : cb(new Error('Not allowed by CORS')))
}));

// ---------- helpers ----------
const dayKey = (d = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ_NAME }).format(d);
const yesterdayKey = () => dayKey(new Date(Date.now() - 864e5));
const nameKey = (n) => String(n).trim().toLowerCase();
const isId = (s) => /^\d{1,10}$/.test(String(s));
const wrap = (fn) => (req, res) =>
  fn(req, res).catch((e) => {
    console.error(e);
    if (e.code === '23505') return res.status(409).json({ error: 'Already exists.' });
    res.status(500).json({ error: 'Server error' });
  });

function secondsToMidnight() {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: TZ_NAME, hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false
  }).formatToParts(new Date());
  const get = (t) => Number(parts.find((p) => p.type === t).value);
  return 86400 - ((get('hour') % 24) * 3600 + get('minute') * 60 + get('second'));
}

function score(doneTasks, names) {
  const m = Object.create(null);
  names.forEach((n) => (m[n] = 0));
  doneTasks.forEach((t) => { if (t.done_by in m) m[t.done_by] += t.points; });
  return Object.keys(m).map((name) => ({ name, pts: m[name] })).sort((a, b) => b.pts - a.pts);
}

async function auth(req, res, next) {
  try {
    const token = (req.headers.authorization || '').replace('Bearer ', '');
    const data = jwt.verify(token, JWT_SECRET);
    const { rows } = await q('SELECT key, name FROM friends WHERE key = $1', [data.key]);
    if (!rows.length) return res.status(401).json({ error: 'You are not in the group.' });
    req.user = rows[0];
    next();
  } catch {
    res.status(401).json({ error: 'Please log in.' });
  }
}

// ---------- health check (Render uses this) ----------
app.get('/', (req, res) => res.json({ ok: true, app: 'Squad To-Do API' }));

// ---------- login / join ----------
app.post('/api/login', wrap(async (req, res) => {
  const name = String(req.body.name || '').trim().slice(0, 20);
  const pin = String(req.body.pin || '');
  if (!name || !/^\d{4}$/.test(pin)) return res.status(400).json({ error: 'Enter a name and a 4-digit PIN.' });
  const key = nameKey(name);
  const found = await q('SELECT * FROM friends WHERE key = $1', [key]);
  let f = found.rows[0];
  if (f) {
    if (!(await bcrypt.compare(pin, f.pin_hash))) return res.status(401).json({ error: 'Wrong PIN for that name.' });
  } else {
    const ins = await q('INSERT INTO friends (key, name, pin_hash) VALUES ($1,$2,$3) RETURNING *',
      [key, name, await bcrypt.hash(pin, 10)]);
    f = ins.rows[0];
  }
  res.json({ token: jwt.sign({ key: f.key }, JWT_SECRET, { expiresIn: '30d' }), name: f.name });
}));

// ---------- everything the page needs ----------
app.get('/api/state', auth, wrap(async (req, res) => {
  const today = dayKey();
  const names = (await q('SELECT name FROM friends ORDER BY created_at, id')).rows.map((r) => r.name);
  const todays = (await q('SELECT * FROM tasks WHERE day = $1 ORDER BY created_at, id', [today])).rows;
  const doneToday = todays.filter((t) => t.done && t.done_day === today);
  const doneYesterday = (await q('SELECT done_by, points FROM tasks WHERE done = true AND done_day = $1', [yesterdayKey()])).rows;
  const yBoard = score(doneYesterday, names);
  res.json({
    me: req.user.name,
    friends: names,
    tasks: todays.map((t) => ({
      id: String(t.id), text: t.text, points: t.points, addedBy: t.added_by, done: t.done, doneBy: t.done_by
    })),
    leaderboard: score(doneToday, names),
    yesterday: yBoard.length && yBoard[0].pts > 0 ? yBoard[0] : null,
    secondsLeft: secondsToMidnight()
  });
}));

// ---------- tasks ----------
app.post('/api/tasks', auth, wrap(async (req, res) => {
  const text = String(req.body.text || '').trim().slice(0, 120);
  const points = [5, 10, 20].includes(Number(req.body.points)) ? Number(req.body.points) : 10;
  if (!text) return res.status(400).json({ error: 'Task text is required.' });
  await q('INSERT INTO tasks (text, points, added_by, day) VALUES ($1,$2,$3,$4)', [text, points, req.user.name, dayKey()]);
  res.json({ ok: true });
}));

app.post('/api/tasks/:id/done', auth, wrap(async (req, res) => {
  if (!isId(req.params.id)) return res.status(400).json({ error: 'Bad task id.' });
  const r = await q(
    'UPDATE tasks SET done = true, done_by = $1, done_day = $2 WHERE id = $3 AND day = $2 AND done = false',
    [req.user.name, dayKey(), req.params.id]);
  res.json({ ok: r.rowCount === 1 });
}));

app.post('/api/tasks/:id/undo', auth, wrap(async (req, res) => {
  if (!isId(req.params.id)) return res.status(400).json({ error: 'Bad task id.' });
  const r = await q(
    'UPDATE tasks SET done = false, done_by = NULL, done_day = NULL WHERE id = $1 AND done = true AND done_by = $2',
    [req.params.id, req.user.name]);
  res.json({ ok: r.rowCount === 1 });
}));

app.delete('/api/tasks/:id', auth, wrap(async (req, res) => {
  if (!isId(req.params.id)) return res.status(400).json({ error: 'Bad task id.' });
  await q('DELETE FROM tasks WHERE id = $1 AND day = $2', [req.params.id, dayKey()]);
  res.json({ ok: true });
}));

// ---------- friends ----------
app.post('/api/friends', auth, wrap(async (req, res) => {
  const name = String(req.body.name || '').trim().slice(0, 20);
  const pin = String(req.body.pin || '');
  if (!name || !/^\d{4}$/.test(pin)) return res.status(400).json({ error: 'Enter a name and a 4-digit PIN.' });
  const exists = await q('SELECT 1 FROM friends WHERE key = $1', [nameKey(name)]);
  if (exists.rowCount) return res.status(409).json({ error: 'That friend already exists.' });
  await q('INSERT INTO friends (key, name, pin_hash) VALUES ($1,$2,$3)', [nameKey(name), name, await bcrypt.hash(pin, 10)]);
  res.json({ ok: true });
}));

app.delete('/api/friends/:name', auth, wrap(async (req, res) => {
  const key = nameKey(req.params.name);
  if (key === req.user.key) return res.status(400).json({ error: 'You cannot remove yourself.' });
  await q('DELETE FROM friends WHERE key = $1', [key]);
  res.json({ ok: true });
}));

// ---------- start ----------
async function start() {
  await q(require('fs').readFileSync(require('path').join(__dirname, 'schema.sql'), 'utf8'));
  app.listen(PORT, () => console.log('Squad To-Do API running on port ' + PORT));
}
start().catch((e) => { console.error('Could not start:', e.message); process.exit(1); });
