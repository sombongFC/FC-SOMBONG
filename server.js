// FC Sombong League - Musim 2027
'use strict';
const express = require('express');
const path = require('path');
const crypto = require('crypto');
const { buildState, TEAMS, score, scheduleAfterFirst } = require('./lib/logic');
const { supabaseStore, memoryStore } = require('./lib/store');

const PORT = process.env.PORT || 3000;
const SEASON = Number(process.env.SEASON || 2027);
const SESSION_SECRET = process.env.SESSION_SECRET || (process.env.STORE === 'memory' ? 'dev-secret' : null);
const SETUP_TOKEN = process.env.SETUP_TOKEN || '';
if (!SESSION_SECRET) { console.error('FATAL: SESSION_SECRET wajib di-set.'); process.exit(1); }

let store;
if (process.env.STORE === 'memory') {
  store = memoryStore(process.env.SEED ? require(path.resolve(process.env.SEED)) : null);
} else {
  const { createClient } = require('@supabase/supabase-js');
  if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_KEY) { console.error('FATAL: SUPABASE_URL dan SUPABASE_SERVICE_KEY wajib di-set.'); process.exit(1); }
  store = supabaseStore(createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY, { auth: { persistSession: false } }));
}

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(express.json({ limit: '200kb' }));
app.use((req, res, next) => {
  res.set('X-Content-Type-Options', 'nosniff');
  res.set('Referrer-Policy', 'same-origin');
  res.set('X-Frame-Options', 'DENY');
  res.set('Content-Security-Policy', "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; script-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'");
  next();
});

// ---------- sesi ----------
const sign = (s) => crypto.createHmac('sha256', SESSION_SECRET).update(s).digest('base64url');
function makeCookie(user) {
  const body = Buffer.from(JSON.stringify({ u: user.username, r: user.role, e: Date.now() + 30 * 864e5 })).toString('base64url');
  return body + '.' + sign(body);
}
function readSession(req) {
  const raw = (req.headers.cookie || '').split(';').map((c) => c.trim()).find((c) => c.startsWith('fcs_sess='));
  if (!raw) return null;
  const [body, sig] = raw.slice(9).split('.');
  if (!body || !sig) return null;
  const want = sign(body);
  if (want.length !== sig.length || !crypto.timingSafeEqual(Buffer.from(want), Buffer.from(sig))) return null;
  try { const s = JSON.parse(Buffer.from(body, 'base64url').toString()); return s.e > Date.now() ? s : null; } catch (e) { return null; }
}
function setCookie(res, value, maxAge) {
  res.set('Set-Cookie', `fcs_sess=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${process.env.STORE === 'memory' ? '' : '; Secure'}`);
}
const hashPass = (pw, salt = crypto.randomBytes(16).toString('hex')) => salt + ':' + crypto.scryptSync(pw, salt, 32).toString('hex');
function checkPass(pw, stored) {
  const [salt, h] = String(stored).split(':');
  if (!salt || !h) return false;
  const got = crypto.scryptSync(pw, salt, 32).toString('hex');
  return crypto.timingSafeEqual(Buffer.from(got), Buffer.from(h));
}
const need = (role) => (req, res, next) => {
  const s = readSession(req);
  if (!s) return res.status(401).json({ error: 'Silakan login dulu.' });
  if (role === 'superadmin' && s.r !== 'superadmin') return res.status(403).json({ error: 'Hanya superadmin.' });
  req.user = s; next();
};
// Tolak permintaan tulis dari situs lain
app.use('/api', (req, res, next) => {
  if (req.method === 'GET') return next();
  const origin = req.headers.origin;
  if (origin && origin !== `${req.protocol}://${req.get('host')}`) return res.status(403).json({ error: 'Asal permintaan ditolak.' });
  next();
});

const tries = new Map();
function limited(ip) {
  const now = Date.now(), t = (tries.get(ip) || []).filter((x) => now - x < 10 * 60e3);
  tries.set(ip, t);
  return t.length >= 8;
}

// ---------- data ----------
let cache = null;
async function loadAll() {
  const [players, matchdays, lineups, matches, events, audit, totals, teamHistory] = await Promise.all(
    ['players', 'matchdays', 'lineups', 'matches', 'events', 'audit', 'totals', 'teamHistory'].map((n) => store.all(n)));
  return { players, matchdays, lineups, matches, events, audit, totals, teamHistory };
}
async function state() {
  if (cache && Date.now() - cache.at < 15000) return cache.value;
  const value = buildState(await loadAll(), { season: SEASON });
  cache = { at: Date.now(), value };
  return value;
}
const dirty = () => { cache = null; };
const wrap = (fn) => (req, res) => Promise.resolve(fn(req, res)).catch((e) => {
  console.error(e);
  res.status(e.status || 500).json({ error: e.status ? e.message : 'Terjadi kesalahan di server. Coba lagi.' });
});
const fail = (status, message) => Object.assign(new Error(message), { status });
const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ''));
const clean = (s, n = 120) => String(s || '').trim().slice(0, n);

async function getMatchday(id) {
  const [d] = await store.all('matchdays', { id: Number(id) });
  if (!d) throw fail(404, 'Matchday tidak ditemukan.');
  return d;
}
async function getMatch(id) {
  const [m] = await store.all('matches', { id: Number(id) });
  if (!m) throw fail(404, 'Match tidak ditemukan.');
  return m;
}
async function activePlayer(id) {
  const [p] = await store.all('players', { id: Number(id) });
  if (!p) throw fail(400, 'Pemain tidak ditemukan.');
  return p;
}
function assertAdminCanEdit(user, md) {
  if (md.status === 'selesai' && user.r !== 'superadmin') throw fail(403, 'Matchday sudah ditutup. Koreksi hanya oleh superadmin.');
}

// Matchday tanpa susunan tersimpan: isi dulu dengan tim tetap semua pemain aktif
async function ensureLineup(mdId) {
  if ((await store.all('lineups', { matchday_id: mdId })).length) return;
  const rows = (await store.all('players')).filter((p) => p.status === 'aktif' && p.home_team).map((p) => ({ matchday_id: mdId, player_id: p.id, team: p.home_team }));
  if (rows.length) await store.insert('lineups', rows);
}

// ---------- API publik ----------
app.get('/api/state', wrap(async (req, res) => {
  res.set('Cache-Control', 'no-store');
  res.json(await state());
}));
app.get('/api/me', (req, res) => {
  const s = readSession(req);
  res.json({ user: s ? { username: s.u, role: s.r } : null });
});
app.get('/api/setup', wrap(async (req, res) => {
  const users = await store.all('users');
  res.json({ needed: users.length === 0 });
}));

// ---------- login ----------
app.post('/api/setup', wrap(async (req, res) => {
  const users = await store.all('users');
  if (users.length) throw fail(400, 'Superadmin sudah dibuat.');
  if (!SETUP_TOKEN || req.body.token !== SETUP_TOKEN) throw fail(403, 'Kode setup salah.');
  const username = clean(req.body.username, 40).toLowerCase(), password = String(req.body.password || '');
  if (!/^[a-z0-9._-]{3,40}$/.test(username)) throw fail(400, 'Username 3-40 huruf kecil/angka.');
  if (password.length < 8) throw fail(400, 'Password minimal 8 karakter.');
  const [u] = await store.insert('users', { username, pass_hash: hashPass(password), role: 'superadmin' });
  setCookie(res, makeCookie(u), 30 * 86400);
  res.json({ user: { username: u.username, role: u.role } });
}));
app.post('/api/login', wrap(async (req, res) => {
  const ip = req.ip;
  if (limited(ip)) throw fail(429, 'Terlalu banyak percobaan. Tunggu 10 menit.');
  const username = clean(req.body.username, 40).toLowerCase();
  const [u] = await store.all('users', { username });
  if (!u || !checkPass(String(req.body.password || ''), u.pass_hash)) {
    tries.get(ip).push(Date.now());
    throw fail(401, 'Username atau password salah.');
  }
  setCookie(res, makeCookie(u), 30 * 86400);
  res.json({ user: { username: u.username, role: u.role } });
}));
app.post('/api/logout', (req, res) => { setCookie(res, '', 0); res.json({ ok: true }); });

app.get('/api/users', need('superadmin'), wrap(async (req, res) => {
  res.json((await store.all('users')).map((u) => ({ id: u.id, username: u.username, role: u.role })));
}));
app.post('/api/users', need('superadmin'), wrap(async (req, res) => {
  const username = clean(req.body.username, 40).toLowerCase(), password = String(req.body.password || '');
  const role = req.body.role === 'superadmin' ? 'superadmin' : 'admin';
  if (!/^[a-z0-9._-]{3,40}$/.test(username)) throw fail(400, 'Username 3-40 huruf kecil/angka.');
  if (password.length < 8) throw fail(400, 'Password minimal 8 karakter.');
  if ((await store.all('users', { username })).length) throw fail(400, 'Username sudah dipakai.');
  await store.insert('users', { username, pass_hash: hashPass(password), role });
  res.json({ ok: true });
}));
app.post('/api/password', need('admin'), wrap(async (req, res) => {
  const [u] = await store.all('users', { username: req.user.u });
  if (!u || !checkPass(String(req.body.old || ''), u.pass_hash)) throw fail(400, 'Password lama salah.');
  if (String(req.body.password || '').length < 8) throw fail(400, 'Password minimal 8 karakter.');
  await store.update('users', { id: u.id }, { pass_hash: hashPass(String(req.body.password)) });
  res.json({ ok: true });
}));
app.delete('/api/users/:id', need('superadmin'), wrap(async (req, res) => {
  const [u] = await store.all('users', { id: Number(req.params.id) });
  if (!u) throw fail(404, 'User tidak ditemukan.');
  if (u.username === req.user.u) throw fail(400, 'Tidak bisa menghapus akun sendiri.');
  await store.remove('users', { id: u.id });
  res.json({ ok: true });
}));

// ---------- pemain ----------
app.post('/api/players', need('superadmin'), wrap(async (req, res) => {
  const name = clean(req.body.name, 40);
  if (name.length < 2) throw fail(400, 'Nama terlalu pendek.');
  if ((await store.all('players')).some((p) => p.name.toLowerCase() === name.toLowerCase())) throw fail(400, 'Nama sudah ada.');
  const team = TEAMS.includes(req.body.home_team) ? req.body.home_team : null;
  const [p] = await store.insert('players', { name, status: 'aktif', position: req.body.position === 'kiper' ? 'kiper' : 'pemain', home_team: team });
  if (team) await store.insert('teamHistory', { player_id: p.id, team, from_date: new Date().toISOString().slice(0, 10), created_by: req.user.u });
  dirty(); res.json(p);
}));
app.patch('/api/players/:id', need('superadmin'), wrap(async (req, res) => {
  const p = await activePlayer(req.params.id);
  const patch = {};
  if (['aktif', 'pensiun'].includes(req.body.status)) patch.status = req.body.status;
  if (['pemain', 'kiper'].includes(req.body.position)) patch.position = req.body.position;
  if (req.body.name) patch.name = clean(req.body.name, 40);
  if (typeof req.body.captain === 'boolean') patch.is_captain = req.body.captain;
  if (TEAMS.includes(req.body.home_team) && req.body.home_team !== p.home_team) {
    patch.home_team = req.body.home_team;
    await store.insert('teamHistory', { player_id: p.id, team: req.body.home_team, from_date: isDate(req.body.from) ? req.body.from : new Date().toISOString().slice(0, 10), created_by: req.user.u });
  }
  await store.update('players', { id: p.id }, patch);
  dirty(); res.json({ ok: true });
}));

// ---------- matchday ----------
app.post('/api/matchdays', need('admin'), wrap(async (req, res) => {
  if (!isDate(req.body.date)) throw fail(400, 'Tanggal tidak valid.');
  const [d] = await store.insert('matchdays', { season: SEASON, date: req.body.date, time_text: clean(req.body.time_text, 20) || null, venue: clean(req.body.venue, 80) || null, referee: clean(req.body.referee, 60) || null, status: 'terjadwal' });
  dirty(); res.json(d);
}));
app.patch('/api/matchdays/:id', need('admin'), wrap(async (req, res) => {
  const d = await getMatchday(req.params.id);
  assertAdminCanEdit(req.user, d);
  const patch = {};
  if (isDate(req.body.date)) patch.date = req.body.date;
  if ('time_text' in req.body) patch.time_text = clean(req.body.time_text, 20) || null;
  if ('venue' in req.body) patch.venue = clean(req.body.venue, 80) || null;
  if ('referee' in req.body) patch.referee = clean(req.body.referee, 60) || null;
  await store.update('matchdays', { id: d.id }, patch);
  dirty(); res.json({ ok: true });
}));
app.post('/api/matchdays/:id/postpone', need('admin'), wrap(async (req, res) => {
  const d = await getMatchday(req.params.id);
  if (d.status === 'selesai' || d.status === 'live') throw fail(400, 'Matchday sudah berjalan.');
  const patch = { status: 'ditunda', postponed_from: d.postponed_from || d.date, postpone_reason: clean(req.body.reason, 80) || 'Karena hujan' };
  if (isDate(req.body.new_date)) { patch.date = req.body.new_date; patch.status = 'terjadwal'; }
  if ('time_text' in req.body) patch.time_text = clean(req.body.time_text, 20) || null;
  if ('venue' in req.body) patch.venue = clean(req.body.venue, 80) || null;
  await store.update('matchdays', { id: d.id }, patch);
  dirty(); res.json({ ok: true });
}));
app.delete('/api/matchdays/:id', need('superadmin'), wrap(async (req, res) => {
  const d = await getMatchday(req.params.id);
  if ((await store.all('matches', { matchday_id: d.id })).length) throw fail(400, 'Matchday sudah punya match. Tidak bisa dihapus.');
  await store.remove('lineups', { matchday_id: d.id });
  await store.remove('matchdays', { id: d.id });
  dirty(); res.json({ ok: true });
}));
app.put('/api/matchdays/:id/lineup', need('admin'), wrap(async (req, res) => {
  const d = await getMatchday(req.params.id);
  assertAdminCanEdit(req.user, d);
  const list = Array.isArray(req.body.lineup) ? req.body.lineup : [];
  const players = new Set((await store.all('players')).map((p) => p.id));
  const seen = new Set(), rows = [];
  for (const l of list) {
    const pid = Number(l.player_id);
    if (!players.has(pid) || seen.has(pid) || !TEAMS.includes(l.team)) continue;
    seen.add(pid); rows.push({ matchday_id: d.id, player_id: pid, team: l.team });
  }
  await store.remove('lineups', { matchday_id: d.id });
  if (rows.length) await store.insert('lineups', rows);
  dirty(); res.json({ ok: true, count: rows.length });
}));
app.post('/api/matchdays/:id/start', need('admin'), wrap(async (req, res) => {
  const d = await getMatchday(req.params.id);
  if (d.status === 'selesai') throw fail(400, 'Matchday sudah selesai.');
  await ensureLineup(d.id);
  if (!(await store.all('matches', { matchday_id: d.id })).length) {
    const { home, away } = req.body || {};
    if (!TEAMS.includes(home) || !TEAMS.includes(away) || home === away) throw fail(400, 'Pilih dua tim untuk Match 1.');
    await store.insert('matches', { matchday_id: d.id, no: 1, home, away, status: 'belum' });
  }
  await store.update('matchdays', { id: d.id }, { status: 'live' });
  dirty(); res.json({ ok: true });
}));
app.post('/api/matchdays/:id/finish', need('admin'), wrap(async (req, res) => {
  const d = await getMatchday(req.params.id);
  const ms = await store.all('matches', { matchday_id: d.id });
  if (ms.length < 6 || ms.some((m) => m.status !== 'selesai')) throw fail(400, 'Semua 6 match harus selesai dulu.');
  await store.update('matchdays', { id: d.id }, { status: 'selesai' });
  dirty(); res.json({ ok: true });
}));

// ---------- match & kejadian ----------
async function matchContext(id, user) {
  const m = await getMatch(id);
  const d = await getMatchday(m.matchday_id);
  assertAdminCanEdit(user, d);
  return { m, d };
}
async function validateEvent(e, m) {
  const type = ['goal', 'og', 'card'].includes(e.type) ? e.type : null;
  if (!type) throw fail(400, 'Jenis kejadian tidak dikenal.');
  if (![m.home, m.away].includes(e.team)) throw fail(400, 'Tim tidak main di match ini.');
  const p = await activePlayer(e.player_id);
  let assist = null;
  if (type === 'goal' && e.assist_id) {
    assist = (await activePlayer(e.assist_id)).id;
    if (assist === p.id) throw fail(400, 'Assist tidak boleh pemain yang sama.');
  }
  return { match_id: m.id, type, team: e.team, player_id: p.id, assist_id: assist, loan: !!e.loan };
}
app.post('/api/matches/:id/events', need('admin'), wrap(async (req, res) => {
  const { m, d } = await matchContext(req.params.id, req.user);
  const row = await validateEvent(req.body, m);
  await ensureLineup(d.id);
  await store.insert('events', row);
  // Pemain yang dicatat untuk tim lain otomatis tercatat main untuk tim itu di matchday ini
  const lu = await store.all('lineups', { matchday_id: d.id, player_id: row.player_id });
  if (row.type !== 'og' && (!lu.length || lu[0].team !== row.team)) {
    await store.remove('lineups', { matchday_id: d.id, player_id: row.player_id });
    await store.insert('lineups', { matchday_id: d.id, player_id: row.player_id, team: row.team });
  }
  if (m.status === 'belum') await store.update('matches', { id: m.id }, { status: 'live' });
  dirty(); res.json({ ok: true });
}));
app.delete('/api/events/:id', need('admin'), wrap(async (req, res) => {
  const [e] = await store.all('events', { id: Number(req.params.id) });
  if (!e) throw fail(404, 'Kejadian tidak ditemukan.');
  const { m } = await matchContext(e.match_id, req.user);
  if (m.status === 'selesai' && req.user.r !== 'superadmin') throw fail(400, 'Match sudah disimpan. Buka lagi match dulu.');
  await store.remove('events', { id: e.id });
  dirty(); res.json({ ok: true });
}));
app.post('/api/matches/:id/finish', need('admin'), wrap(async (req, res) => {
  const { m } = await matchContext(req.params.id, req.user);
  const s = score(m, await store.all('events', { match_id: m.id }));
  let pen = null;
  if (s.h === s.a) {
    if (![m.home, m.away].includes(req.body.pen_winner)) throw fail(400, 'Skor seri: pilih pemenang adu penalti.');
    pen = req.body.pen_winner;
  }
  await store.update('matches', { id: m.id }, { status: 'selesai', pen_winner: pen });
  if (m.no === 1) {
    // Jadwal Match 2-6 mengikuti pemenang Match 1 (dibuat ulang selama match itu belum ada kejadian)
    const winner = s.h > s.a ? m.home : s.a > s.h ? m.away : pen;
    const later = (await store.all('matches', { matchday_id: m.matchday_id })).filter((x) => x.no > 1);
    const evs = await store.all('events');
    const used = later.filter((x) => x.status !== 'belum' || evs.some((e) => e.match_id === x.id));
    if (!used.length) {
      for (const x of later) await store.remove('matches', { id: x.id });
      await store.insert('matches', scheduleAfterFirst(m, winner).map(([home, away], i) => ({ matchday_id: m.matchday_id, no: i + 2, home, away, status: 'belum' })));
    }
  }
  dirty(); res.json({ ok: true });
}));
app.post('/api/matches/:id/teams', need('admin'), wrap(async (req, res) => {
  const { m } = await matchContext(req.params.id, req.user);
  const { home, away } = req.body || {};
  if (m.no !== 1) throw fail(400, 'Hanya tim Match 1 yang bisa dipilih.');
  if ((await store.all('events', { match_id: m.id })).length || m.status === 'selesai') throw fail(400, 'Match 1 sudah ada kejadian. Batalkan dulu kejadiannya.');
  if (!TEAMS.includes(home) || !TEAMS.includes(away) || home === away) throw fail(400, 'Pilih dua tim berbeda.');
  for (const x of (await store.all('matches', { matchday_id: m.matchday_id })).filter((x) => x.no > 1)) {
    if (x.status !== 'belum' || (await store.all('events', { match_id: x.id })).length) throw fail(400, 'Match lain sudah berjalan.');
    await store.remove('matches', { id: x.id });
  }
  await store.update('matches', { id: m.id }, { home, away, status: 'belum' });
  dirty(); res.json({ ok: true });
}));
app.post('/api/matches/:id/reopen', need('admin'), wrap(async (req, res) => {
  const { m } = await matchContext(req.params.id, req.user);
  await store.update('matches', { id: m.id }, { status: 'live', pen_winner: null });
  dirty(); res.json({ ok: true });
}));

// Koreksi oleh superadmin: ganti seluruh daftar kejadian satu match, alasan wajib, tercatat di riwayat
app.post('/api/matches/:id/correct', need('superadmin'), wrap(async (req, res) => {
  const m = await getMatch(req.params.id);
  const reason = clean(req.body.reason, 200);
  if (reason.length < 3) throw fail(400, 'Isi alasan koreksi.');
  const list = Array.isArray(req.body.events) ? req.body.events.slice(0, 60) : [];
  const rows = [];
  for (const e of list) rows.push(await validateEvent(e, m));
  const after = score(m, rows.map((r) => Object.assign({ match_id: m.id }, r)));
  let pen = null;
  if (after.h === after.a && m.status === 'selesai') {
    if (![m.home, m.away].includes(req.body.pen_winner)) throw fail(400, 'Skor jadi seri: pilih pemenang adu penalti.');
    pen = req.body.pen_winner;
  }
  const beforeEvents = await store.all('events', { match_id: m.id });
  const before = score(m, beforeEvents);
  const names = Object.fromEntries((await store.all('players')).map((p) => [p.id, p.name]));
  const desc = (evs) => evs.map((e) => (e.type === 'goal' ? 'gol ' : e.type === 'og' ? 'own goal ' : 'kartu ') + names[e.player_id] + (e.assist_id ? ' (assist ' + names[e.assist_id] + ')' : '')).join(', ') || 'tanpa kejadian';
  await store.remove('events', { match_id: m.id });
  if (rows.length) await store.insert('events', rows);
  const patch = {};
  if (m.status === 'selesai') patch.pen_winner = pen;
  if (Object.keys(patch).length) await store.update('matches', { id: m.id }, patch);
  const summary = `Match ${m.no} ${m.home} vs ${m.away}: skor ${before.h}–${before.a} jadi ${after.h}–${after.a}` + (pen ? `, menang penalti ${pen}` : '') + `. Sebelum: ${desc(beforeEvents)}. Sesudah: ${desc(rows)}.`;
  await store.insert('audit', { match_id: m.id, username: req.user.u, summary: summary.slice(0, 900), reason, before: beforeEvents, after: rows });
  dirty(); res.json({ ok: true });
}));

// ---------- halaman ----------
const pub = path.join(__dirname, 'public');
app.get('/sw.js', (req, res) => { res.set('Cache-Control', 'no-cache'); res.set('Service-Worker-Allowed', '/'); res.sendFile(path.join(pub, 'sw.js')); });
app.use(express.static(pub, { index: false, setHeaders: (res, p) => { if (/\.(html|js|css|webmanifest|json)$/.test(p)) res.set('Cache-Control', 'no-cache'); } }));
app.use('/api', (req, res) => res.status(404).json({ error: 'Tidak ditemukan.' }));
app.get(/.*/, (req, res) => { res.set('Cache-Control', 'no-cache'); res.sendFile(path.join(pub, 'index.html')); });

app.listen(PORT, () => console.log(`FC Sombong 2027 jalan di port ${PORT} (${process.env.STORE === 'memory' ? 'memori' : 'Supabase'})`));
