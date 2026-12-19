// Uji alur lengkap API di server lokal (STORE=memory)
const B = 'http://localhost:3000';
let cookie = '';
async function call(m, u, body) {
  const r = await fetch(B + u, { method: m, headers: Object.assign({ 'Content-Type': 'application/json' }, cookie ? { cookie } : {}), body: body ? JSON.stringify(body) : undefined });
  const sc = r.headers.get('set-cookie'); if (sc) cookie = sc.split(';')[0];
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(m + ' ' + u + ' -> ' + r.status + ' ' + j.error);
  return j;
}
const expectFail = async (p, msg) => { try { await p; throw new Error('harusnya gagal: ' + msg); } catch (e) { if (e.message.startsWith('harusnya')) throw e; console.log('  ok ditolak:', msg, '|', e.message.split('-> ')[1]); } };
(async () => {
  await expectFail(call('POST', '/api/matchdays/1/start'), 'tanpa login');
  await expectFail(call('POST', '/api/setup', { token: 'salah', username: 'alfin', password: '12345678' }), 'token salah');
  await call('POST', '/api/setup', { token: 'dev', username: 'alfin', password: 'rahasia123' });
  await call('POST', '/api/users', { username: 'admin1', password: 'admin12345', role: 'admin' });
  let S = await call('GET', '/api/state');
  const id = (n) => S.players.find((p) => p.name === n).id;
  // pinjam Otong ke Team A di susunan
  const lu = S.players.filter((p) => p.status === 'aktif').map((p) => ({ player_id: p.id, team: p.name === 'Otong' ? 'Team A' : p.home_team }));
  await call('PUT', '/api/matchdays/1/lineup', { lineup: lu });
  await call('POST', '/api/matchdays/1/start', { home: 'Team A', away: 'Team B' });
  S = await call('GET', '/api/state');
  let M = S.matchdays[0].matches; console.log('match:', M.map((m) => m.no + ':' + m.home + '-' + m.away).join(' '));
  const ev = (no, type, team, p, a, loan) => call('POST', `/api/matches/${M[no - 1].id}/events`, { type, team, player_id: id(p), assist_id: a ? id(a) : null, loan });
  // M1 A-B 2-1 (Alin assist Alung, Otong pinjam, OG Bije-> no; Manted)
  await ev(1, 'goal', 'Team A', 'Alin', 'Alung'); await ev(1, 'goal', 'Team A', 'Otong'); await ev(1, 'goal', 'Team B', 'Manted', 'Bije'); await ev(1, 'card', 'Team B', 'Bije');
  await expectFail(call('POST', `/api/matches/${M[0].id}/events`, { type: 'goal', team: 'Team C', player_id: id('Toni') }), 'tim tidak main');
  await call('POST', `/api/matches/${M[0].id}/finish`, {});
  S = await call('GET', '/api/state'); M = S.matchdays[0].matches; console.log('jadwal:', M.map((m) => m.no + ':' + m.home + '-' + m.away).join(' '));
  // M2 C-A 1-1 -> wajib penalti
  await ev(2, 'goal', 'Team C', 'Toni'); await ev(2, 'og', 'Team C', 'Tomo');
  await expectFail(call('POST', `/api/matches/${M[1].id}/finish`, {}), 'seri tanpa penalti');
  await call('POST', `/api/matches/${M[1].id}/finish`, { pen_winner: 'Team C' });
  // M3 B-C 0-3 dengan hat-trick Samuel, Toni pinjam? pakai Pemain lain: Koko Lobang untuk Team B (loan)
  await ev(3, 'goal', 'Team C', 'Samuel'); await ev(3, 'goal', 'Team C', 'Samuel'); await ev(3, 'goal', 'Team C', 'Samuel', 'Toni');
  await call('POST', `/api/matches/${M[2].id}/finish`, {});
  for (const no of [4, 5, 6]) { if (no === 6) await ev(6, 'goal', 'Team B', 'Koko Lobang', null, true); await call('POST', `/api/matches/${M[no - 1].id}/finish`, no === 6 ? {} : { pen_winner: M[no - 1].home }); }
  await call('POST', '/api/matchdays/1/finish');
  S = await call('GET', '/api/state');
  const d = S.matchdays[0];
  console.log('skor:', d.matches.map((m) => m.h + '-' + m.a + (m.pen_winner ? '(p ' + m.pen_winner.slice(-1) + ')' : '')).join(' '));
  console.log('klasemen:', d.standings.map((r) => r.team + ' ' + r.pts + ' (' + r.gd + ')').join(' | '), 'juara', d.champion);
  console.log('milestone:', d.milestones.map((x) => x.text));
  console.log('top skor:', S.leaders.goals.slice(0, 3).map((x) => x.name + ' ' + x.n).join(', '), '| assist:', S.leaders.assists.map((x) => x.name + ' ' + x.n).join(', '), '| kartu:', S.leaders.yellows.map((x) => x.name).join(','), '| og:', S.leaders.ownGoals.map((x) => x.name).join(','));
  const pk = S.profiles[id('Koko Lobang')]; console.log('Koko: main', pk.played, JSON.stringify(pk.playedByTeam), 'gol/tim', JSON.stringify(pk.goalsByTeam), 'win', pk.winRate, 'poin', pk.pointsForTeam);
  const po = S.profiles[id('Otong')]; console.log('Otong: main', po.played, JSON.stringify(po.playedByTeam), 'riwayat', JSON.stringify(po.history));
  // admin biasa tidak bisa ubah setelah ditutup
  cookie = ''; await call('POST', '/api/login', { username: 'admin1', password: 'admin12345' });
  await expectFail(ev(1, 'goal', 'Team A', 'Alin'), 'admin setelah matchday ditutup');
  await expectFail(call('POST', `/api/matches/${M[0].id}/correct`, { reason: 'x', events: [] }), 'koreksi oleh admin');
  // superadmin koreksi M1: gol Otong ternyata Alung, assist Harianto
  cookie = ''; await call('POST', '/api/login', { username: 'alfin', password: 'rahasia123' });
  const cur = S.matchdays[0].matches[0].events.map((e) => ({ type: e.type, team: e.team, player_id: e.player_id, assist_id: e.assist_id }));
  cur[1] = { type: 'goal', team: 'Team A', player_id: id('Alung'), assist_id: id('Harianto') };
  await expectFail(call('POST', `/api/matches/${M[0].id}/correct`, { reason: '', events: cur }), 'koreksi tanpa alasan');
  await expectFail(call('POST', `/api/matches/${M[0].id}/correct`, { reason: 'jadi seri', events: cur.slice(1) }), 'koreksi jadi seri tanpa penalti');
  await call('POST', `/api/matches/${M[0].id}/correct`, { reason: 'Salah input pencetak gol', events: cur });
  S = await call('GET', '/api/state');
  console.log('setelah koreksi top skor:', S.leaders.goals.slice(0, 4).map((x) => x.name + ' ' + x.n).join(', '));
  console.log('audit:', S.audit[0].summary, '| alasan:', S.audit[0].reason);
  await expectFail(call('POST', '/api/login', { username: 'alfin', password: 'salah' }), 'password salah');
  const pub = await (await fetch(B + '/api/state')).text();
  console.log('state publik memuat pass_hash?', pub.includes('pass_hash'), '| memuat username admin1?', pub.includes('admin1'));
  console.log('SELESAI OK');
})().catch((e) => { console.error('GAGAL', e.message); process.exit(1); });
