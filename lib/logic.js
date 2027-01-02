// FC Sombong League - perhitungan klasemen, statistik dan milestone (dipakai server)
'use strict';

const TEAMS = ['Team A', 'Team B', 'Team C'];
// Urutan 6 match per matchday: tiap pasangan bertemu 2x
const MATCH_ORDER = [['Team A', 'Team B'], ['Team C', 'Team A'], ['Team B', 'Team C'], ['Team A', 'Team B'], ['Team C', 'Team A'], ['Team B', 'Team C']];

function score(match, events) {
  let h = 0, a = 0;
  for (const e of events) {
    if (e.match_id !== match.id) continue;
    if (e.type === 'goal') { if (e.team === match.home) h++; else if (e.team === match.away) a++; }
    if (e.type === 'og') { if (e.team === match.home) a++; else if (e.team === match.away) h++; }
  }
  return { h, a };
}

// Poin: menang 3, seri + menang penalti 2, seri + kalah penalti 1, kalah 0
function resultPoints(gf, ga, team, penWinner) {
  if (gf > ga) return { pts: 3, r: 'W' };
  if (gf < ga) return { pts: 0, r: 'L' };
  if (!penWinner) return { pts: 1, r: 'D' };
  return penWinner === team ? { pts: 2, r: 'PW' } : { pts: 1, r: 'PL' };
}

function blankRow(team) {
  return { team, p: 0, w: 0, pw: 0, pl: 0, l: 0, gf: 0, ga: 0, gd: 0, pts: 0, yellow: 0 };
}

function tableFrom(results, teams) {
  const rows = {};
  teams.forEach((t) => { rows[t] = blankRow(t); });
  for (const m of results) {
    for (const [t, gf, ga] of [[m.home, m.h, m.a], [m.away, m.a, m.h]]) {
      if (!rows[t]) continue;
      const r = rows[t];
      const res = resultPoints(gf, ga, t, m.pen_winner);
      r.p++; r.gf += gf; r.ga += ga; r.gd = r.gf - r.ga; r.pts += res.pts;
      if (res.r === 'W') r.w++; else if (res.r === 'L') r.l++; else if (res.r === 'PW') r.pw++; else r.pl++;
    }
  }
  return rows;
}

function cmpBasic(a, b) { return b.pts - a.pts || b.gd - a.gd || b.gf - a.gf; }

// Urutan: poin, lalu head-to-head (poin, selisih gol, gol) di antara tim yang sama poin,
// lalu selisih gol, gol, fair play (kartu kuning lebih sedikit), lalu abjad.
function rankTeams(results, yellowByTeam) {
  const all = tableFrom(results, TEAMS);
  Object.values(all).forEach((r) => { r.yellow = yellowByTeam[r.team] || 0; });
  const resolve = (teams) => {
    if (teams.length <= 1) return teams;
    const sub = results.filter((m) => teams.includes(m.home) && teams.includes(m.away));
    const mini = tableFrom(sub, teams);
    const groups = {};
    teams.forEach((t) => { const k = [mini[t].pts, mini[t].gd, mini[t].gf].join('|'); (groups[k] = groups[k] || []).push(t); });
    const keys = Object.keys(groups).sort((x, y) => {
      const [p1, d1, g1] = x.split('|').map(Number), [p2, d2, g2] = y.split('|').map(Number);
      return p2 - p1 || d2 - d1 || g2 - g1;
    });
    if (keys.length === 1) {
      return teams.slice().sort((x, y) => all[y].gd - all[x].gd || all[y].gf - all[x].gf || all[x].yellow - all[y].yellow || x.localeCompare(y));
    }
    return keys.flatMap((k) => resolve(groups[k]));
  };
  const byPts = {};
  TEAMS.forEach((t) => { (byPts[all[t].pts] = byPts[all[t].pts] || []).push(t); });
  const order = Object.keys(byPts).map(Number).sort((x, y) => y - x).flatMap((p) => resolve(byPts[p]));
  return order.map((t, i) => Object.assign({ rank: i + 1 }, all[t]));
}


// Pemain Terproduktif: gol + assist terbanyak; seri -> gol lebih banyak -> tim juara -> dibagi
function productive(ms, pById, champTeam) {
  const c = {};
  const add = (id, team, k) => { if (!id) return; const x = c[id] = c[id] || { player_id: id, name: (pById[id] || {}).name || '?', team, goals: 0, assists: 0 }; x[k]++; if (k === 'goals') x.team = team; };
  ms.forEach((m) => m.events.forEach((e) => { if (e.type === 'goal') { add(e.player_id, e.team, 'goals'); add(e.assist_id, e.team, 'assists'); } }));
  const list = Object.values(c).map((x) => Object.assign(x, { n: x.goals + x.assists })).filter((x) => x.n > 0);
  if (!list.length) return [];
  list.sort((a, b) => b.n - a.n || b.goals - a.goals);
  let top = list.filter((x) => x.n === list[0].n && x.goals === list[0].goals);
  if (top.length > 1 && champTeam) { const ch = top.filter((x) => x.team === champTeam); if (ch.length) top = ch; }
  return top.sort((a, b) => a.name.localeCompare(b.name));
}

function buildState(db, opts) {
  const season = opts.season;
  const players = db.players.slice().sort((a, b) => a.name.localeCompare(b.name));
  const pById = Object.fromEntries(players.map((p) => [p.id, p]));
  const mds = db.matchdays.filter((d) => d.season === season).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.id - b.id));
  const mdIds = new Set(mds.map((d) => d.id));
  const matches = db.matches.filter((m) => mdIds.has(m.matchday_id)).sort((a, b) => a.matchday_id - b.matchday_id || a.no - b.no);
  const mIds = new Set(matches.map((m) => m.id));
  const events = db.events.filter((e) => mIds.has(e.match_id)).sort((a, b) => a.id - b.id);
  const lineups = db.lineups.filter((l) => mdIds.has(l.matchday_id));
  const mdOf = Object.fromEntries(matches.map((m) => [m.id, m.matchday_id]));

  // match dengan skor
  const matchViews = matches.map((m) => {
    const s = score(m, events);
    const ev = events.filter((e) => e.match_id === m.id).map((e) => ({
      id: e.id, type: e.type, team: e.team, player_id: e.player_id, assist_id: e.assist_id, loan: e.loan,
      player: (pById[e.player_id] || {}).name || '?', assist: e.assist_id ? (pById[e.assist_id] || {}).name || '?' : ''
    }));
    return { id: m.id, matchday_id: m.matchday_id, no: m.no, home: m.home, away: m.away, h: s.h, a: s.a, pen_winner: m.pen_winner, status: m.status, events: ev };
  });

  const yellowsIn = (ids) => {
    const y = {};
    events.filter((e) => e.type === 'card' && ids.has(e.match_id)).forEach((e) => { y[e.team] = (y[e.team] || 0) + 1; });
    return y;
  };

  // matchday + klasemen malam itu
  let champStreak = { team: null, n: 0 };
  const titles = { 'Team A': 0, 'Team B': 0, 'Team C': 0 };
  const seasonRun = { goals: {}, assists: {} };
  const matchdayViews = mds.map((d) => {
    const ms = matchViews.filter((m) => m.matchday_id === d.id);
    const done = ms.filter((m) => m.status === 'selesai');
    // Klasemen sementara ikut match yang sedang berjalan (skor saat ini)
    const counted = ms.filter((m) => m.status === 'selesai' || (d.status !== 'selesai' && m.status === 'live'));
    const standings = rankTeams(counted, yellowsIn(new Set(counted.map((m) => m.id))));
    // Performa per match: M menang, S seri, L kalah (urut match); slot kosong untuk match yang belum dimainkan
    standings.forEach((r) => {
      const mine = counted.filter((m) => m.home === r.team || m.away === r.team).sort((a, b) => a.no - b.no);
      r.form = mine.map((m) => { const gf = m.home === r.team ? m.h : m.a, ga = m.home === r.team ? m.a : m.h; return gf > ga ? 'M' : gf < ga ? 'L' : 'S'; });
      while (r.form.length < 4) r.form.push('');
    });
    const lineup = lineups.filter((l) => l.matchday_id === d.id).map((l) => ({ player_id: l.player_id, team: l.team }));
    // clean sheet: kiper di susunan tim yang timnya tidak kebobolan di match yang sudah selesai
    const keepers = lineup.filter((l) => (pById[l.player_id] || {}).position === 'kiper');
    ms.forEach((m) => {
      m.cleanSheets = [];
      if (m.status !== 'selesai') return;
      keepers.forEach((k) => {
        if ((k.team === m.home && m.a === 0) || (k.team === m.away && m.h === 0)) m.cleanSheets.push({ player_id: k.player_id, name: pById[k.player_id].name, team: k.team });
      });
    });
    const view = Object.assign({}, d, { matches: ms, standings, lineup, champion: null, milestones: [], productive: [] });
    if (d.status === 'selesai' && done.length) {
      const champ = standings[0].team;
      view.champion = champ;
      titles[champ]++;
      champStreak = champStreak.team === champ ? { team: champ, n: champStreak.n + 1 } : { team: champ, n: 1 };
      view.milestones = milestonesFor(ms, pById, seasonRun, champStreak, titles[champ]);
    }
    view.productive = productive(counted, pById, view.champion || (counted.length ? standings[0].team : null));
    return view;
  });

  // statistik musim (semua kejadian yang sudah tercatat)
  const tally = (pred, key) => {
    const c = {};
    events.filter(pred).forEach((e) => { const id = e[key]; if (id) c[id] = (c[id] || 0) + 1; });
    return Object.entries(c).map(([id, n]) => ({ player_id: Number(id), name: (pById[id] || {}).name || '?', n }))
      .sort((a, b) => b.n - a.n || a.name.localeCompare(b.name));
  };
  const leaders = {
    goals: tally((e) => e.type === 'goal', 'player_id'),
    assists: tally((e) => e.type === 'goal' && e.assist_id, 'assist_id'),
    yellows: tally((e) => e.type === 'card', 'player_id'),
    ownGoals: tally((e) => e.type === 'og', 'player_id')
  };
  const finishedMds = matchdayViews.filter((d) => d.status === 'selesai');
  // gelar Pemain Terproduktif per matchday
  const prodCount = {};
  finishedMds.forEach((d) => d.productive.forEach((x) => { prodCount[x.player_id] = (prodCount[x.player_id] || 0) + 1; }));
  leaders.productive = Object.entries(prodCount).map(([id, n]) => ({ player_id: Number(id), name: pById[id].name, n })).sort((a, b) => b.n - a.n || a.name.localeCompare(b.name));
  // Pemain Terproduktif bulanan
  const monthly = {};
  [...new Set(finishedMds.map((d) => d.date.slice(0, 7)))].forEach((k) => {
    const inM = finishedMds.filter((d) => d.date.slice(0, 7) === k);
    const ms = inM.flatMap((d) => d.matches.filter((m) => m.status === 'selesai'));
    const ct = {}; inM.forEach((d) => { if (d.champion) ct[d.champion] = (ct[d.champion] || 0) + 1; });
    const topTeam = Object.keys(ct).sort((a, b) => ct[b] - ct[a])[0];
    monthly[k] = productive(ms, pById, topTeam);
  });
  leaders.monthlyProductive = monthly;
  // clean sheet kiper
  const cs = {};
  matchdayViews.forEach((d) => d.matches.forEach((m) => (m.cleanSheets || []).forEach((k) => { cs[k.player_id] = (cs[k.player_id] || 0) + 1; })));
  leaders.cleanSheets = Object.entries(cs).map(([id, n]) => ({ player_id: Number(id), name: pById[id].name, n })).sort((a, b) => b.n - a.n || a.name.localeCompare(b.name));
  // duet: pemberi assist -> pencetak gol
  const duo = {};
  events.filter((e) => e.type === 'goal' && e.assist_id).forEach((e) => { const k = e.assist_id + '>' + e.player_id; duo[k] = (duo[k] || 0) + 1; });
  leaders.duos = Object.entries(duo).map(([k, n]) => { const [a, g] = k.split('>').map(Number); return { assist_id: a, scorer_id: g, assist: (pById[a] || {}).name || '?', scorer: (pById[g] || {}).name || '?', n }; })
    .sort((a, b) => b.n - a.n || a.scorer.localeCompare(b.scorer));
  // lagi panas: gol di 4 matchday selesai terakhir
  const recent = new Set(finishedMds.slice(-4).flatMap((d) => d.matches.map((m) => m.id)));
  leaders.hot = tally((e) => e.type === 'goal' && recent.has(e.match_id), 'player_id').slice(0, 3);
  leaders.hotFrom = finishedMds.length ? finishedMds.slice(-4)[0].date : null;

  // profil pemain
  const doneMatches = matchViews.filter((m) => m.status === 'selesai');
  const profiles = {};
  for (const p of players) {
    const pe = events.filter((e) => e.player_id === p.id);
    const goalsByTeam = {};
    pe.filter((e) => e.type === 'goal').forEach((e) => { goalsByTeam[e.team] = (goalsByTeam[e.team] || 0) + 1; });
    let played = 0, won = 0, pts = 0;
    const playedByTeam = {};
    // Tim per match: tim dari kejadiannya di match itu (gol/kartu), kalau tidak ada pakai susunan matchday
    for (const l of lineups.filter((x) => x.player_id === p.id)) {
      for (const m of doneMatches.filter((x) => x.matchday_id === l.matchday_id)) {
        const own = m.events.find((e) => e.player_id === p.id && e.type !== 'og');
        const team = own ? own.team : l.team;
        if (m.home !== team && m.away !== team) continue;
        const gf = m.home === team ? m.h : m.a, ga = m.home === team ? m.a : m.h;
        const r = resultPoints(gf, ga, team, m.pen_winner);
        played++; pts += r.pts; if (r.r === 'W' || r.r === 'PW') won++;
        playedByTeam[team] = (playedByTeam[team] || 0) + 1;
      }
    }
    const perMatch = {};
    pe.filter((e) => e.type === 'goal').forEach((e) => { perMatch[e.match_id] = (perMatch[e.match_id] || 0) + 1; });
    const total = db.totals.filter((t) => t.player_id === p.id);
    profiles[p.id] = {
      goals: pe.filter((e) => e.type === 'goal').length,
      assists: events.filter((e) => e.type === 'goal' && e.assist_id === p.id).length,
      yellows: pe.filter((e) => e.type === 'card').length,
      ownGoals: pe.filter((e) => e.type === 'og').length,
      hatTricks: Object.values(perMatch).filter((n) => n >= 3).length,
      cleanSheets: (leaders.cleanSheets.find((x) => x.player_id === p.id) || {}).n || 0,
      productive: (leaders.productive.find((x) => x.player_id === p.id) || {}).n || 0,
      productiveMonths: Object.keys(monthly).filter((k) => monthly[k].some((x) => x.player_id === p.id)),
      hot: leaders.hot.some((x) => x.player_id === p.id),
      assistedBy: leaders.duos.filter((d) => d.scorer_id === p.id).slice(0, 3).map((d) => ({ player_id: d.assist_id, name: d.assist, n: d.n })),
      assistedTo: leaders.duos.filter((d) => d.assist_id === p.id).slice(0, 3).map((d) => ({ player_id: d.scorer_id, name: d.scorer, n: d.n })),
      goalsByTeam, played, playedByTeam, won, winRate: played ? Math.round(won / played * 100) : null, pointsForTeam: pts,
      history: total.map((t) => ({ season: t.season, goals: t.goals, assists: t.assists, yellows: t.yellows, ownGoals: t.own_goals })),
      teamHistory: db.teamHistory.filter((h) => h.player_id === p.id).sort((a, b) => (a.from_date < b.from_date ? -1 : 1)).map((h) => ({ team: h.team, from: h.from_date }))
    };
  }

  // head-to-head musim ini
  const h2h = [];
  for (const [t1, t2] of [['Team A', 'Team B'], ['Team A', 'Team C'], ['Team B', 'Team C']]) {
    const r = { t1, t2, n: 0, w1: 0, w2: 0, d: 0, g1: 0, g2: 0, pen1: 0, pen2: 0, months: {} };
    for (const m of doneMatches.filter((x) => [x.home, x.away].sort().join() === [t1, t2].join())) {
      const g1 = m.home === t1 ? m.h : m.a, g2 = m.home === t1 ? m.a : m.h;
      const d = mds.find((x) => x.id === m.matchday_id), mo = d.date.slice(5, 7);
      const mm = r.months[mo] = r.months[mo] || [0, 0, 0];
      r.n++; r.g1 += g1; r.g2 += g2;
      if (g1 > g2) { r.w1++; mm[0]++; } else if (g2 > g1) { r.w2++; mm[1]++; } else { r.d++; mm[2]++; if (m.pen_winner === t1) r.pen1++; if (m.pen_winner === t2) r.pen2++; }
    }
    h2h.push(r);
  }

  // ---------- rekor musim ----------
  const records = (() => {
    const fin = matchdayViews.filter((d) => d.status === 'selesai');
    const ms = fin.flatMap((d) => d.matches.filter((m) => m.status === 'selesai').map((m) => Object.assign({ date: d.date, matchday_id: d.id }, m)));
    const mBrief = (m) => m && { match_id: m.id, matchday_id: m.matchday_id, date: m.date, home: m.home, away: m.away, h: m.h, a: m.a };
    const best = (arr, key) => arr.slice().sort((x, y) => key(y) - key(x) || x.date.localeCompare(y.date))[0];
    const bigWin = ms.filter((m) => m.h !== m.a).length ? best(ms.filter((m) => m.h !== m.a), (m) => Math.abs(m.h - m.a) * 100 + m.h + m.a) : null;
    const goalFest = ms.length ? best(ms, (m) => m.h + m.a) : null;
    // juara beruntun
    let cur = { team: null, n: 0, from: null }, champ = { team: null, n: 0 };
    fin.forEach((d) => { if (!d.champion) return; cur = cur.team === d.champion ? Object.assign(cur, { n: cur.n + 1, to: d.date }) : { team: d.champion, n: 1, from: d.date, to: d.date }; if (cur.n > champ.n) champ = Object.assign({}, cur); });
    // tak terkalahkan beruntun (per match, seri dihitung tidak kalah)
    const unbeaten = { team: null, n: 0 }, winRun = { team: null, n: 0 };
    TEAMS.forEach((t) => {
      let u = 0, w = 0;
      ms.filter((m) => m.home === t || m.away === t).forEach((m) => {
        const gf = m.home === t ? m.h : m.a, ga = m.home === t ? m.a : m.h;
        u = gf >= ga ? u + 1 : 0; w = gf > ga ? w + 1 : 0;
        if (u > unbeaten.n) Object.assign(unbeaten, { team: t, n: u });
        if (w > winRun.n) Object.assign(winRun, { team: t, n: w });
      });
    });
    // hat-trick & gol terbanyak satu match / satu matchday
    const hat = [], perMd = {};
    ms.forEach((m) => {
      const c = {};
      m.events.forEach((e) => { if (e.type === 'goal' && e.player_id) { c[e.player_id] = (c[e.player_id] || 0) + 1; const k = m.matchday_id + ':' + e.player_id; perMd[k] = (perMd[k] || 0) + 1; } });
      Object.entries(c).forEach(([id, n]) => { if (n >= 3) hat.push(Object.assign({ player_id: Number(id), name: (pById[id] || {}).name || '?', goals: n }, mBrief(m))); });
    });
    hat.sort((a, b) => b.goals - a.goals || a.date.localeCompare(b.date));
    const mdTop = Object.entries(perMd).map(([k, n]) => { const [md, id] = k.split(':').map(Number); return { player_id: id, name: (pById[id] || {}).name || '?', goals: n, matchday_id: md, date: (fin.find((d) => d.id === md) || {}).date }; })
      .sort((a, b) => b.goals - a.goals || a.date.localeCompare(b.date))[0] || null;
    const mdGoals = fin.map((d) => ({ matchday_id: d.id, date: d.date, goals: d.matches.reduce((t, m) => t + m.h + m.a, 0) })).sort((a, b) => b.goals - a.goals || a.date.localeCompare(b.date))[0] || null;
    const mostPts = fin.map((d) => ({ matchday_id: d.id, date: d.date, team: d.standings[0].team, pts: d.standings[0].pts })).sort((a, b) => b.pts - a.pts || a.date.localeCompare(b.date))[0] || null;
    return { matches: ms.length, matchdays: fin.length, bigWin: mBrief(bigWin), goalFest: mBrief(goalFest), champStreak: champ.n ? champ : null, unbeaten: unbeaten.n ? unbeaten : null, winRun: winRun.n ? winRun : null, hatTricks: hat, mdTop, mdGoals, mostPts };
  })();

  return {
    season, teams: TEAMS, records,
    players: players.map((p) => ({ id: p.id, name: p.name, status: p.status, position: p.position, home_team: p.home_team, captain: !!p.is_captain })),
    matchdays: matchdayViews, leaders, titles, profiles, h2h,
    audit: db.audit.filter((a) => !a.match_id || mIds.has(a.match_id)).sort((a, b) => b.id - a.id)
      .map((a) => ({ id: a.id, match_id: a.match_id, username: a.username, summary: a.summary, reason: a.reason, at: a.created_at }))
  };
}

function milestonesFor(ms, pById, run, streak, titleCount) {
  const out = [];
  const name = (id) => (pById[id] || {}).name || '?';
  const night = { g: {}, a: {} };
  for (const m of ms) {
    const per = {};
    for (const e of m.events) {
      if (e.type !== 'goal') continue;
      per[e.player_id] = (per[e.player_id] || 0) + 1;
      night.g[e.player_id] = (night.g[e.player_id] || 0) + 1;
      if (e.assist_id) night.a[e.assist_id] = (night.a[e.assist_id] || 0) + 1;
    }
    Object.entries(per).filter(([, n]) => n >= 3).forEach(([id, n]) => out.push({ kind: 'hattrick', text: name(id) + ' hat-trick di Match ' + m.no + ' (' + n + ' gol)' }));
  }
  Object.entries(night.g).filter(([, n]) => n >= 3).forEach(([id, n]) => out.push({ kind: 'night', text: name(id) + ' ' + n + ' gol dalam satu malam' }));
  Object.entries(night.a).filter(([, n]) => n >= 3).forEach(([id, n]) => out.push({ kind: 'night', text: name(id) + ' ' + n + ' assist dalam satu malam' }));
  for (const [key, label] of [['goals', 'gol'], ['assists', 'assist']]) {
    const add = key === 'goals' ? night.g : night.a;
    for (const [id, n] of Object.entries(add)) {
      const before = run[key][id] || 0, after = before + n;
      run[key][id] = after;
      const step = key === 'goals' ? 10 : 5;
      if (Math.floor(after / step) > Math.floor(before / step)) out.push({ kind: 'total', text: name(id) + ' tembus ' + Math.floor(after / step) * step + ' ' + label + ' musim ini' });
    }
  }
  if (streak.n >= 2) out.push({ kind: 'team', text: streak.team + ' juara ' + streak.n + ' matchday beruntun · gelar ke-' + titleCount + ' musim ini' });
  return out;
}

// Match 2-6 setelah Match 1: pemenang lanjut lawan tim ketiga, lalu tiap pasangan ketemu 2x
function scheduleAfterFirst(first, winner) {
  const loser = winner === first.home ? first.away : first.home;
  const third = TEAMS.find((t) => t !== first.home && t !== first.away);
  return [[winner, third], [third, loser], [first.away, first.home], [third, winner], [loser, third]];
}

module.exports = { TEAMS, MATCH_ORDER, scheduleAfterFirst, score, resultPoints, rankTeams, buildState };
