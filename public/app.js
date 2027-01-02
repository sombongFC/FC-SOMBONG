/* FC Sombong League 2027 - aplikasi web */
'use strict';
(function () {
  const $app = document.getElementById('app');
  let S = null, ME = null, HOF = null;
  const UI = { mdTab: {}, live: {}, statTab: 'goals', h2h: 0, h2hSeason: 2027, h2hMonth: null, lineupDraft: {}, lineupView: 'Team A', correct: null, kTab: 'md', kMonth: null };
  const TEAMS = ['Team A', 'Team B', 'Team C'];
  const BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

  // ---------- util ----------
  const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const dt = (s) => { const [y, m, d] = String(s).split('-').map(Number); return new Date(y, m - 1, d); };
  const fmtDate = (s, long) => { if (!s) return ''; const d = dt(s); return (long ? HARI[d.getDay()] + ', ' : '') + d.getDate() + ' ' + BULAN[d.getMonth()] + ' ' + d.getFullYear(); };
  const pName = (id) => { const p = S.players.find((x) => x.id === id); return p ? p.name : '?'; };
  const player = (id) => S.players.find((x) => x.id === id);
  const isAdmin = () => !!ME;
  const isSuper = () => ME && ME.role === 'superadmin';
  const short = (t) => t.replace('Team ', '');
  const formDots = (f) => `<span class="form" aria-label="Performa: ${(f || []).filter(Boolean).join(' ') || 'belum main'}">${(f || []).map((x) => (x ? `<i class="${x}">${x}</i>` : '<i class="x"></i>')).join('')}</span>`;
  const mdInfo = (d) => [d.time_text ? 'Jam ' + d.time_text : '', d.venue || '', d.referee ? 'Wasit: ' + d.referee : ''].filter(Boolean).map(esc).join(' · ');
  const infoLine = (d) => { const t = mdInfo(d); if (t) return t; return isAdmin() ? `<a href="#/md/${d.id}/info" style="color:inherit">Isi jam, lapangan &amp; wasit</a>` : 'Jam &amp; lapangan menyusul'; };
  const capB = (p) => (p && p.captain ? ' <span class="cap" title="Kapten" aria-label="Kapten">C</span>' : '');
  function toast(msg) {
    const el = document.createElement('div'); el.className = 'toast'; el.setAttribute('role', 'status'); el.textContent = msg;
    document.body.appendChild(el); setTimeout(() => el.remove(), 2600);
  }
  async function api(method, url, body) {
    const r = await fetch(url, { method, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined, credentials: 'same-origin' });
    let j = {}; try { j = await r.json(); } catch (e) { /* kosong */ }
    if (!r.ok) throw new Error(j.error || 'Gagal (' + r.status + ')');
    return j;
  }
  async function refresh() {
    const [st, me] = await Promise.all([api('GET', '/api/state'), api('GET', '/api/me')]);
    S = st; ME = me.user;
  }
  async function act(fn, okMsg) {
    try { await fn(); await refresh(); if (okMsg) toast(okMsg); render(); }
    catch (e) { toast(e.message); }
  }

  // ---------- data turunan ----------
  const mdById = (id) => S.matchdays.find((d) => d.id === Number(id));
  const matchById = (id) => { for (const d of S.matchdays) { const m = d.matches.find((x) => x.id === Number(id)); if (m) return { m, d }; } return null; };
  function nextMatchday() {
    const open = S.matchdays.filter((d) => d.status !== 'selesai');
    return open.find((d) => d.status === 'live') || open[0] || null;
  }
  const lastDone = () => S.matchdays.filter((d) => d.status === 'selesai').slice(-1)[0] || null;
  function lineupOf(d) {
    const map = {};
    if (d.lineup.length) d.lineup.forEach((l) => { map[l.player_id] = l.team; });
    else S.players.filter((p) => p.status === 'aktif' && p.home_team).forEach((p) => { map[p.id] = p.home_team; });
    return map;
  }
  const teamPlayers = (d, team) => { const lu = lineupOf(d); return S.players.filter((p) => lu[p.id] === team).sort((a, b) => a.name.localeCompare(b.name)); };

  // ---------- potongan tampilan ----------
  function matchCard(m, link) {
    const side = (team) => {
      const list = m.events.filter((e) => (e.type === 'goal' && e.team === team) || (e.type === 'og' && e.team !== team));
      const extra = m.events.filter((e) => e.type === 'card' && e.team === team);
      const items = list.map((e) => e.type === 'og'
        ? `<div class="g">${esc(e.player)} <small>own goal</small></div>`
        : `<div class="g">${esc(e.player)}${e.assist ? `<small>assist ${esc(e.assist)}</small>` : ''}</div>`);
      extra.forEach((e) => items.push(`<div class="g"><span><span class="tag yel">Kartu kuning</span> ${esc(e.player)}</span></div>`));
      return items.join('') || '<div class="g" style="color:#9AA1AA">—</div>';
    };
    const st = m.status === 'selesai' ? (m.pen_winner ? `<span class="tag grey">Seri · menang penalti ${esc(m.pen_winner)}</span>` : '') : m.status === 'live' ? '<span class="tag">LIVE</span>' : '<span class="tag grey">Belum main</span>';
    const tag = link ? 'a' : 'div';
    return `<${tag} class="match" ${link ? `href="#/m/${m.id}"` : ''}>
<div class="row"><span class="colh" style="color:var(--mute2)">MATCH ${m.no}</span>${st}</div>
<div class="mhead"><b style="font-weight:${m.h > m.a ? 800 : 600}">${esc(m.home)}</b><span class="score">${m.h}–${m.a}</span><b class="r" style="font-weight:${m.a > m.h ? 800 : 600}">${esc(m.away)}</b></div>
<div class="goals"><div class="col">${side(m.home)}</div><div class="sep"></div><div class="col r">${side(m.away)}</div></div>
</${tag}>`;
  }
  function standingsTable(rows) {
    return `<table class="table"><thead><tr><th>#</th><th>Tim</th><th>M</th><th>S</th><th>K</th><th>SG</th><th>Poin</th></tr></thead><tbody>${rows.map((r, i) => `<tr><td>${r.rank}</td><td><b>${esc(r.team)}</b>${formDots(r.form)}${i === rows.length - 1 && r.p ? '<br><span class="tag">Dasar klasemen</span>' : ''}</td><td>${r.w}</td><td>${r.pw + r.pl}</td><td>${r.l}</td><td>${r.gd > 0 ? '+' : ''}${r.gd}</td><td class="b">${r.pts}</td></tr>`).join('')}</tbody></table>
<div class="sub">Bulatan = hasil 4 match tiap tim: <b style="color:#1E8E3E">M</b> menang · <b style="color:#5B6470">S</b> seri · <b style="color:var(--red)">L</b> kalah. Kolom M/S/K: menang, seri (adu penalti), kalah. Poin: menang 3, seri + menang penalti 2, kalah penalti 1.</div>`;
  }
  const prodNames = (list) => list.map((x) => esc(x.name)).join(' &amp; ');
  const prodLine = (list) => list.map((x) => `${esc(x.name)} <span class="sub">(${esc(x.team || '')}) · ${x.goals} gol · ${x.assists} assist</span>`).join('<br>');
  function prodCard(list, title, live) {
    if (!list || !list.length) return '';
    return `<div class="card"><span class="colh">${title}${live ? ' · SEMENTARA' : ''}</span><div class="d" style="font-size:24px;font-weight:800">${list.map((x) => `<a href="#/p/${x.player_id}" style="color:inherit;text-decoration:none">${esc(x.name)}</a>`).join(' &amp; ')}</div><div class="sub">${list.map((x) => `${esc(x.team || '')} · ${x.goals} gol + ${x.assists} assist = <b>${x.n}</b>`).join('<br>')}</div><div class="sub" style="font-size:12px">Otomatis: gol + assist terbanyak. Seri → gol lebih banyak → tim juara.</div></div>`;
  }
  function leaderList(list, unit, limit) {
    if (!list.length) return '<div class="empty">Belum ada data musim ini.</div>';
    return `<div class="list">${list.slice(0, limit || 50).map((r, i) => `<a class="li" href="#/p/${r.player_id}"><span class="n">${i + 1}</span><span class="nm">${esc(r.name)}</span><span class="v">${r.n}</span><span class="sub">${unit}</span></a>`).join('')}</div>`;
  }

  // ---------- halaman ----------
  const pages = {};

  pages.home = () => {
    const d = nextMatchday(), last = lastDone();
    let next = '<div class="card"><h2>Belum ada jadwal</h2><div class="sub">Admin bisa membuat matchday di menu Lainnya › Admin.</div></div>';
    if (d) {
      const tunda = d.postponed_from ? `<div><span class="pill soft">Ditunda dari ${esc(fmtDate(d.postponed_from, true))}</span></div>` : '';
      next = `<div class="card ${d.status === 'live' ? 'red' : ''}">
<div class="row"><span class="colh">${d.status === 'live' ? 'LIVE SEKARANG' : 'MATCHDAY BERIKUTNYA'}</span>${d.status === 'ditunda' ? '<span class="pill soft">Ditunda</span>' : ''}</div>
<div class="d" style="font-size:26px;font-weight:800">${esc(fmtDate(d.date, true))}</div>
<div class="sub">${infoLine(d)}${d.postpone_reason ? ' · ' + esc(d.postpone_reason) : ''}</div>${tunda}
<div class="grid2"><a class="btn ${d.status === 'live' ? '' : 'primary'}" href="#/md/${d.id}">${d.status === 'live' ? 'Lihat skor live' : 'Lihat matchday'}</a><a class="btn" href="#/md/${d.id}/tim">Susunan tim</a></div>
${isAdmin() ? `<a class="btn dark" href="#/md/${d.id}/live">Mode Matchday (admin)</a><a class="btn" href="#/md/${d.id}/info">Ubah jam, lapangan &amp; wasit</a><a class="btn" href="#/md/${d.id}/pengingat">Pengingat WA (H-1)</a>` : ''}
</div>${d.status === 'live' ? `<div class="card"><div class="row"><h2>Klasemen sementara</h2><span class="pill red">LIVE</span></div>${standingsTable(d.standings)}</div>` : ''}`;
    }
    const lastCard = last ? `<a class="card" href="#/md/${last.id}" style="text-decoration:none"><div class="row"><span class="colh" style="color:var(--mute2)">MATCHDAY TERAKHIR</span><span class="sub">${esc(fmtDate(last.date))}</span></div>
<div class="row"><span class="d" style="font-size:24px;font-weight:800">Juara: ${esc(last.champion)}</span><span class="pill red">${last.standings[0].pts} poin</span></div></a>` : '';
    const g = S.leaders.goals.slice(0, 3);
    const hot = S.leaders.hot.length ? `<div class="card"><div class="row"><h2>🔥 On Fire</h2><a class="sub" href="#/statistik">Semua</a></div><div class="sub">Gol terbanyak di 4 matchday terakhir${S.leaders.hotFrom ? ' (sejak ' + esc(fmtDate(S.leaders.hotFrom)) + ')' : ''}.</div>${leaderList(S.leaders.hot, 'gol', 3)}</div>` : '';
    const lastProd = last && last.productive.length ? `<div class="sub">Pemain Terproduktif: <b>${prodNames(last.productive)}</b></div>` : '';
    return `<h1>Musim ${S.season}</h1><div class="sub">Kamis malam. Tiga tim. Satu juara.</div>${next}${lastCard.replace('</a>', lastProd + '</a>')}${hot}
<div class="card"><div class="row"><h2>Juara mingguan</h2><a class="sub" href="#/klasemen">Semua</a></div>
<div class="grid3">${TEAMS.map((t) => `<div class="stat" style="background:var(--bg)"><b>${S.titles[t]}</b><span>${esc(t)}</span></div>`).join('')}</div></div>
<div class="card"><div class="row"><h2>Top skor</h2><a class="sub" href="#/statistik">Semua</a></div>${leaderList(g, 'gol', 3)}</div>`;
  };

  // ---------- klasemen periode (bulanan / tahunan) ----------
  const TEAM_CLR = { 'Team A': 'var(--red)', 'Team B': 'var(--ink)', 'Team C': '#2B6CB0' };
  const monthKey = (d) => d.date.slice(0, 7);
  const monthName = (k) => BULAN[Number(k.slice(5, 7)) - 1] + ' ' + k.slice(0, 4);
  function periodTable(mds) {
    const rows = {};
    TEAMS.forEach((t) => { rows[t] = { team: t, p: 0, w: 0, pw: 0, pl: 0, l: 0, gf: 0, ga: 0, gd: 0, pts: 0, titles: 0, md: 0, form: [] }; });
    const ms = [];
    mds.forEach((d) => {
      d.standings.forEach((r) => { const x = rows[r.team]; if (!x || !r.p) return; ['p', 'w', 'pw', 'pl', 'l', 'gf', 'ga', 'pts'].forEach((k) => { x[k] += r[k]; }); x.md++; });
      if (d.champion) rows[d.champion].titles++;
      d.matches.filter((m) => m.status === 'selesai').forEach((m) => ms.push(m));
    });
    const list = Object.values(rows);
    list.forEach((r) => {
      r.gd = r.gf - r.ga;
      const mine = ms.filter((m) => m.home === r.team || m.away === r.team).slice(-4);
      r.form = mine.map((m) => { const gf = m.home === r.team ? m.h : m.a, ga = m.home === r.team ? m.a : m.h; return gf > ga ? 'M' : gf < ga ? 'L' : 'S'; });
      while (r.form.length < 4) r.form.push('');
    });
    list.sort((a, b) => b.pts - a.pts || b.gd - a.gd || b.gf - a.gf || b.titles - a.titles || a.team.localeCompare(b.team));
    list.forEach((r, i) => { r.rank = i + 1; });
    return list;
  }
  function periodTableHtml(rows) {
    return `<table class="table"><thead><tr><th>#</th><th>Tim</th><th>MD</th><th>M</th><th>S</th><th>K</th><th>SG</th><th>Juara</th><th>Poin</th></tr></thead><tbody>${rows.map((r) => `<tr><td>${r.rank}</td><td><b>${esc(r.team)}</b>${formDots(r.form)}</td><td>${r.md}</td><td>${r.w}</td><td>${r.pw + r.pl}</td><td>${r.l}</td><td>${r.gd > 0 ? '+' : ''}${r.gd}</td><td>${r.titles}×</td><td class="b">${r.pts}</td></tr>`).join('')}</tbody></table>
<div class="sub">MD = matchday dimainkan · Juara = berapa kali juara matchday · Bulatan = 4 match terakhir di periode ini. Urutan: poin, selisih gol, gol, jumlah juara.</div>`;
  }
  function raceChart(mds) {
    if (mds.length < 2) return '';
    const n = mds.length, ranks = {}; TEAMS.forEach((t) => { ranks[t] = []; });
    let fin = [];
    for (let i = 1; i <= n; i++) { fin = periodTable(mds.slice(0, i)); fin.forEach((r) => ranks[r.team].push(r.rank)); }
    const W = 320, H = 150, X = (i) => 34 + i * (W - 44) / Math.max(1, n - 1), Y = (r) => 14 + (r - 1) * (H - 40) / 2;
    const off = { 'Team A': -2, 'Team B': 0, 'Team C': 2 };
    let grid = [1, 2, 3].map((r) => `<line x1="30" x2="${W - 6}" y1="${Y(r)}" y2="${Y(r)}" stroke="#EEF0F2"/><text x="4" y="${Y(r) + 4}" font-size="11" fill="#7A828C">#${r}</text>`).join('');
    let last = '';
    mds.forEach((d, i) => { const k = monthKey(d); if (k !== last) { last = k; grid += `<text x="${X(i)}" y="${H - 6}" font-size="10" fill="#7A828C" text-anchor="middle">${BULAN[Number(k.slice(5, 7)) - 1]}</text>`; } });
    const lines = TEAMS.map((t) => `<polyline fill="none" stroke="${TEAM_CLR[t]}" stroke-width="3" stroke-linejoin="round" points="${ranks[t].map((r, i) => X(i).toFixed(1) + ',' + (Y(r) + off[t]).toFixed(1)).join(' ')}"/>${ranks[t].map((r, i) => `<circle cx="${X(i).toFixed(1)}" cy="${(Y(r) + off[t]).toFixed(1)}" r="3" fill="${TEAM_CLR[t]}"/>`).join('')}`).join('');
    const leadCount = {}; TEAMS.forEach((t) => { leadCount[t] = ranks[t].filter((r) => r === 1).length; });
    return `<svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto" role="img" aria-label="Posisi klasemen tahunan tiap tim setelah tiap matchday">${grid}${lines}</svg>
<div class="row" style="justify-content:flex-start;gap:14px;font-size:12px;font-weight:600;flex-wrap:wrap">${TEAMS.map((t) => `<span><span class="tag" style="background:${TEAM_CLR[t]};color:#fff">&nbsp;</span> ${esc(t)} · memimpin ${leadCount[t]}×</span>`).join('')}</div>`;
  }

  pages.klasemen = () => {
    const done = S.matchdays.filter((d) => d.status === 'selesai').slice().reverse();
    const cur = nextMatchday();
    const asc = done.slice().reverse();
    const months = [...new Set(asc.map(monthKey))];
    const tab = UI.kTab;
    const tabs = `<div class="tabs">${[['md', 'Matchday'], ['bulan', 'Bulanan'], ['tahun', 'Tahunan']].map((x) => `<button class="btn ${x[0] === tab ? 'on' : ''}" data-act="kTab" data-v="${x[0]}">${x[1]}</button>`).join('')}</div>`;
    let content = '';
    if (tab === 'md') {
      content = `<div class="sub">Klasemen dihitung per matchday (satu malam). Juara mingguan musim ini:</div>
<div class="grid3">${TEAMS.map((t) => `<div class="stat"><b>${S.titles[t]}</b><span>${esc(t)}</span></div>`).join('')}</div>
${(() => {
      const show = cur && cur.status === 'live' ? cur : done[0];
      if (!show) return '';
      const live = show.status === 'live';
      const played = show.matches.filter((m) => m.status !== 'belum').length;
      return `<div class="card"><div class="row"><h2>${live ? 'Klasemen sementara' : 'Klasemen matchday terakhir'}</h2>${live ? '<span class="pill red">LIVE</span>' : ''}</div>
<div class="sub">${esc(fmtDate(show.date, true))} · ${played} dari 6 match${live ? ' (termasuk skor match yang sedang berjalan)' : ''}</div>${standingsTable(show.standings)}
<a class="btn" href="#/md/${show.id}">Lihat semua hasil match</a></div>`;
    })()}
<div class="card"><h2>Riwayat matchday</h2><div class="list">${done.map((d) => `<a class="li" href="#/md/${d.id}"><span class="nm">${esc(fmtDate(d.date, true))}</span><span class="pill red">${esc(d.champion)}</span></a>`).join('') || '<div class="empty">Belum ada matchday selesai.</div>'}</div></div>
`;
    } else if (!asc.length) {
      content = '<div class="card"><div class="empty">Belum ada matchday selesai musim ini.</div></div>';
    } else if (tab === 'bulan') {
      const sel = months.includes(UI.kMonth) ? UI.kMonth : months[months.length - 1];
      const mds = asc.filter((d) => monthKey(d) === sel), rows = periodTable(mds);
      const mp = (S.leaders.monthlyProductive || {})[sel] || [];
      content = `<div class="chips">${months.map((k) => `<button class="btn sm ${k === sel ? 'on' : ''}" data-act="kMonth" data-v="${k}">${monthName(k)}</button>`).join('')}</div>
${mp.length ? prodCard(mp, 'PEMAIN TERPRODUKTIF ' + monthName(sel).toUpperCase()).replace('</div></div>', '</div><button class="btn primary" data-act="exProd" data-v="' + sel + '">Bagikan poster Pemain Terproduktif</button></div>') : ''}
<div class="card"><div class="row"><h2>Klasemen ${monthName(sel)}</h2></div><div class="sub">${mds.length} matchday selesai · memimpin: <b>${esc(rows[0].team)}</b></div>${periodTableHtml(rows)}
<button class="btn" data-act="exPeriode" data-v="${sel}">Bagikan klasemen ${monthName(sel)}</button></div>`;
    } else {
      const rows = periodTable(asc);
      const lead = months.map((k) => {
        const upto = asc.filter((d) => monthKey(d) <= k), inM = asc.filter((d) => monthKey(d) === k);
        return `<div class="li"><span class="nm">${monthName(k)}</span><span class="sub">juara bulan: <b>${esc(periodTable(inM)[0].team)}</b></span><span class="pill red">${esc(periodTable(upto)[0].team)}</span></div>`;
      }).join('');
      content = `<div class="card"><h2>Klasemen Tahunan ${S.season || ''}</h2><div class="sub">${asc.length} matchday selesai · memimpin: <b>${esc(rows[0].team)}</b></div>${periodTableHtml(rows)}
<button class="btn" data-act="exPeriode" data-v="tahun">Bagikan klasemen tahunan</button></div>
<div class="card"><h2>Perburuan gelar</h2><div class="sub">Posisi tiap tim di klasemen tahunan setelah setiap matchday. Garis paling atas = pemimpin.</div>${raceChart(asc)}</div>
<div class="card"><h2>Pemimpin tiap bulan</h2><div class="sub">Label merah = pemimpin klasemen tahunan di akhir bulan itu.</div><div class="list">${lead}</div></div>`;
    }
    return `<h1>Klasemen</h1>${tabs}${content}
<div class="card"><h2>Riwayat matchday</h2><div class="list">${done.map((d) => `<a class="li" href="#/md/${d.id}"><span class="nm">${esc(fmtDate(d.date, true))}</span><span class="pill red">${esc(d.champion)}</span></a>`).join('') || '<div class="empty">Belum ada matchday selesai.</div>'}</div></div>
<a class="btn" href="#/h2h">Head-to-head antar tim</a><a class="btn" href="#/hof">Hall of Fame 2026</a>`;
  };

  pages.md = (id) => {
    const d = mdById(id); if (!d) return notFound();
    const ms = d.matches;
    const status = { terjadwal: 'Terjadwal', ditunda: 'Ditunda', live: 'LIVE', selesai: 'Selesai' }[d.status];
    const admin = isAdmin() ? `<div class="grid2"><a class="btn dark" href="#/md/${d.id}/live">Mode Matchday</a><a class="btn" href="#/md/${d.id}/tim">Susunan tim</a></div>
<a class="btn" href="#/md/${d.id}/info">Ubah jam, lapangan &amp; wasit</a>
${d.status !== 'selesai' ? `<a class="btn" href="#/md/${d.id}/pengingat">Pengingat WA (H-1)</a>` : ''}
${d.status !== 'selesai' && d.status !== 'live' ? `<a class="btn" href="#/md/${d.id}/tunda">Tunda / ubah jadwal</a>` : ''}` : `<a class="btn" href="#/md/${d.id}/tim">Susunan tim</a>`;
    const ml = d.milestones.length ? `<div class="card"><h2>Milestone malam ini</h2>${d.milestones.map((x) => `<div class="ms"><i>★</i><span>${esc(x.text)}</span></div>`).join('')}</div>` : '';
    return `<div class="row"><h1>${esc(fmtDate(d.date, true))}</h1><span class="pill ${d.status === 'live' ? 'red' : ''}">${status}</span></div>
<div class="sub">${infoLine(d)}</div>
${d.champion ? `<div class="card red"><span class="colh">JUARA MATCHDAY</span><div class="row"><span class="d" style="font-size:30px;font-weight:800">${esc(d.champion)}</span><span class="d" style="font-size:30px;font-weight:800">${d.standings[0].pts} poin</span></div></div>` : ''}
${prodCard(d.productive, 'PEMAIN TERPRODUKTIF', d.status !== 'selesai')}
<div class="card"><div class="row"><h2>${d.status === 'selesai' ? 'Klasemen malam itu' : 'Klasemen sementara'}</h2>${d.status === 'live' ? '<span class="pill red">LIVE</span>' : ''}</div>${d.status !== 'selesai' ? '<div class="sub">Termasuk skor match yang sedang berjalan.</div>' : ''}${standingsTable(d.standings)}</div>
${admin}
${ms.length ? '<h2 style="margin-top:6px">Hasil pertandingan</h2>' + ms.map((m) => matchCard(m, true)).join('') : '<div class="card"><div class="sub">Match dibuat otomatis saat admin memulai Mode Matchday.</div></div>'}
${ml}
${ms.some((m) => m.status === 'selesai') ? `<div class="grid2"><button class="btn primary" data-act="exRekap" data-id="${d.id}">Bagikan rekap</button><button class="btn" data-act="exKlasemen" data-id="${d.id}">Bagikan klasemen</button></div>` : ''}`;
  };

  pages.tim = (id) => {
    const d = mdById(id); if (!d) return notFound();
    const canEdit = isAdmin() && (d.status !== 'selesai' || isSuper());
    if (!UI.lineupDraft[d.id]) UI.lineupDraft[d.id] = Object.assign({}, lineupOf(d));
    const draft = UI.lineupDraft[d.id];
    const view = UI.lineupView;
    const active = S.players.filter((p) => p.status === 'aktif' || draft[p.id]);
    const counts = TEAMS.map((t) => active.filter((p) => draft[p.id] === t).length);
    const tabs = [...TEAMS, 'Tidak main'].map((t, i) => `<button class="btn ${t === view ? 'on' : ''}" data-act="luView" data-v="${esc(t)}">${t === 'Tidak main' ? 'Lainnya' : esc(short(t))}<br><small style="font-weight:600;opacity:.8">${i < 3 ? counts[i] : active.filter((p) => !draft[p.id]).length}</small></button>`).join('');
    const rows = active.filter((p) => (view === 'Tidak main' ? !draft[p.id] : draft[p.id] === view)).sort((a, b) => a.name.localeCompare(b.name)).map((p) => {
      const now = draft[p.id];
      const loan = now && p.home_team && now !== p.home_team;
      const seg = canEdit ? `<div class="seg" role="group" aria-label="Tim ${esc(p.name)}">${TEAMS.map((t) => `<button class="${now === t ? 'on' : ''}" aria-pressed="${now === t}" data-act="luSet" data-id="${p.id}" data-v="${esc(t)}" aria-label="${esc(p.name)} main untuk ${esc(t)}">${short(t)}</button>`).join('')}<button class="off ${!now ? 'on' : ''}" aria-pressed="${!now}" data-act="luSet" data-id="${p.id}" data-v="" aria-label="${esc(p.name)} tidak main">–</button></div>` : '';
      return `<div class="lineup-row"><div class="nm">${esc(p.name)}${capB(p)}${p.position === 'kiper' ? ' <span class="tag grey">Kiper</span>' : ''}${loan ? `<br><span class="tag">Pinjam · dari ${esc(p.home_team)}</span>` : ''}${!p.home_team && now ? '<br><span class="tag grey">Belum punya tim tetap</span>' : ''}</div>${seg}</div>`;
    }).join('') || '<div class="empty">Tidak ada pemain di sini.</div>';
    return `<div class="row"><h1>Susunan tim</h1><a class="sub" href="#/md/${d.id}">Matchday</a></div>
<div class="sub">${esc(fmtDate(d.date, true))}${canEdit ? ' · ketuk A / B / C untuk pinjam khusus matchday ini, – untuk tidak main' : ''}</div>
<div class="tabs">${tabs}</div>${rows}
${canEdit ? `<div class="grid2"><button class="btn" data-act="luReset" data-id="${d.id}">Reset ke tim tetap</button><button class="btn primary" data-act="luSave" data-id="${d.id}">Simpan</button></div>` : ''}
<button class="btn" data-act="exTim" data-id="${d.id}">Bagikan gambar susunan tim</button>`;
  };

  pages.live = (id) => {
    const d = mdById(id); if (!d) return notFound();
    if (!isAdmin()) return loginNeeded();
    if (d.status === 'selesai' && !isSuper()) return `<h1>Matchday selesai</h1><div class="sub">Koreksi hanya oleh superadmin lewat halaman detail match.</div><a class="btn" href="#/md/${d.id}">Lihat hasil</a>`;
    if (!d.matches.length) {
      const pick = UI.firstPair || ['Team A', 'Team B'];
      const pairs = [['Team A', 'Team B'], ['Team A', 'Team C'], ['Team B', 'Team C']];
      return `<h1>Mode Matchday</h1><div class="sub">${esc(fmtDate(d.date, true))}. Pilih dua tim untuk Match 1, atau acak.</div>
<a class="btn" href="#/md/${d.id}/tim">Cek susunan tim</a>
<div class="card"><h2>Match 1</h2><div class="grid3">${pairs.map((p) => `<button class="btn sm ${p.join() === [...pick].sort().join() ? 'on' : ''}" data-act="fpPick" data-v="${p.join('|')}">${short(p[0])} vs ${short(p[1])}</button>`).join('')}</div>
<button class="btn sm dash" data-act="fpRandom">Acak tim</button>
<div class="mhead" style="margin-top:4px"><b class="d" style="font-size:20px">${esc(pick[0])}</b><span class="score" style="font-size:28px">vs</span><b class="d r" style="font-size:20px">${esc(pick[1])}</b></div>
<div class="sub">Pemenang Match 1 lanjut melawan tim ketiga di Match 2. Match 3–6 menyusul otomatis sampai tiap pasangan bertemu 2 kali.</div></div>
<button class="btn primary" data-act="mdStart" data-id="${d.id}">Mulai Match 1</button>`;
    }
    const L = UI.live[d.id] = UI.live[d.id] || { match: null, mode: 'scorer', pending: null, side: null };
    const cur = d.matches.find((m) => m.id === L.match) || d.matches.find((m) => m.status !== 'selesai') || d.matches[d.matches.length - 1];
    L.match = cur.id;
    const tabs = `<div class="scroller">${d.matches.map((m) => `<button class="btn sm ${m.id === cur.id ? 'on' : ''}" data-act="lvMatch" data-id="${d.id}" data-v="${m.id}">M${m.no} ${short(m.home)}-${short(m.away)} ${m.status === 'selesai' ? '✓' : m.status === 'live' ? '•' : ''}</button>`).join('')}${d.matches.length === 1 ? '<span class="sub" style="align-self:center;flex:none">M2–M6 muncul setelah Match 1 selesai</span>' : ''}</div>`;
    const canSwap = cur.no === 1 && !cur.events.length && cur.status !== 'selesai';
    if (canSwap && UI.swapFirst === d.id) {
      const pick = UI.firstPair || [cur.home, cur.away];
      const pairs = [['Team A', 'Team B'], ['Team A', 'Team C'], ['Team B', 'Team C']];
      return `<h1>Ganti tim Match 1</h1><div class="card"><div class="grid3">${pairs.map((p) => `<button class="btn sm ${p.join() === [...pick].sort().join() ? 'on' : ''}" data-act="fpPick" data-v="${p.join('|')}">${short(p[0])} vs ${short(p[1])}</button>`).join('')}</div>
<button class="btn sm dash" data-act="fpRandom">Acak tim</button>
<div class="mhead"><b class="d" style="font-size:20px">${esc(pick[0])}</b><span class="score" style="font-size:28px">vs</span><b class="d r" style="font-size:20px">${esc(pick[1])}</b></div></div>
<div class="grid2"><button class="btn" data-act="swapCancel">Batal</button><button class="btn primary" data-act="swapSave" data-id="${cur.id}">Simpan Match 1</button></div>`;
    }
    const head = `${canSwap ? `<button class="btn sm dash" data-act="swapOpen" data-id="${d.id}">Ganti tim Match 1 / acak</button>` : ''}<div class="card"><div class="row"><span class="colh" style="color:var(--red)">${cur.status === 'selesai' ? 'SELESAI' : 'LIVE'} · MATCH ${cur.no} DARI 6</span><a class="btn sm" href="#/md/${d.id}/tim">Ubah susunan</a></div>
<div class="mhead"><b class="d" style="font-size:20px">${esc(cur.home)}</b><span class="score" style="font-size:48px">${cur.h}–${cur.a}</span><b class="d r" style="font-size:20px">${esc(cur.away)}</b></div>${cur.pen_winner ? `<div class="sub" style="text-align:center">Menang adu penalti: ${esc(cur.pen_winner)}</div>` : ''}</div>`;
    const log = `<div class="card"><h2>Catatan match</h2>${cur.events.length ? cur.events.map((e) => `<div class="row" style="font-size:14px"><span>${e.type === 'goal' ? 'Gol' : e.type === 'og' ? 'Own goal' : 'Kartu kuning'}: <b>${esc(e.player)}</b>${e.assist ? ', assist ' + esc(e.assist) : ''} <span class="sub">(${esc(e.team)}${e.loan ? ', pinjam' : ''})</span></span></div>`).join('') : '<div class="sub">Belum ada kejadian. Ketuk nama pemain saat gol terjadi.</div>'}</div>`;
    let body = '';
    const done = cur.status === 'selesai';
    if (done) {
      body = `<div class="card"><div class="sub">Match ini sudah disimpan.</div><button class="btn" data-act="lvReopen" data-id="${cur.id}">Buka lagi match ini</button></div>`;
    } else if (L.mode === 'scorer') {
      const col = (team) => teamPlayers(d, team).map((p) => {
        const n = cur.events.filter((e) => e.type === 'goal' && e.player_id === p.id).length;
        return `<button class="player" data-act="lvScorer" data-id="${p.id}" data-v="${esc(team)}"><span>${esc(p.name)}${capB(p)}</span><span class="c">${n || ''}</span></button>`;
      }).join('') || '<div class="sub">Belum ada pemain. Atur susunan tim.</div>';
      body = `<div class="sub">Ketuk nama pencetak gol, skor otomatis bertambah.</div>
<div class="grid2"><span class="colh">GOL ${esc(cur.home.toUpperCase())}</span><span class="colh">GOL ${esc(cur.away.toUpperCase())}</span></div>
<div class="grid2" style="align-items:start"><div style="display:flex;flex-direction:column;gap:8px">${col(cur.home)}</div><div style="display:flex;flex-direction:column;gap:8px">${col(cur.away)}</div></div>
<div class="grid3"><button class="btn sm dash" data-act="lvMode" data-v="other">Pemain lain…</button><button class="btn sm" data-act="lvMode" data-v="og">Own goal</button><button class="btn sm yel" data-act="lvMode" data-v="card">Kartu kuning</button></div>`;
    } else if (L.mode === 'assist') {
      const pd = L.pending;
      const mates = teamPlayers(d, pd.team).filter((p) => p.id !== pd.player_id);
      body = `<div class="row"><h2>Assist untuk gol ${esc(pName(pd.player_id))}?</h2><button class="btn sm" data-act="lvMode" data-v="scorer">Kembali</button></div>
<div class="grid2"><button class="player" data-act="lvAssist" data-id="0"><span>Tanpa assist</span></button>${mates.map((p) => `<button class="player" data-act="lvAssist" data-id="${p.id}"><span>${esc(p.name)}</span></button>`).join('')}</div>`;
    } else if (L.mode === 'other') {
      const side = L.side || cur.home;
      const lu = lineupOf(d);
      const others = S.players.filter((p) => p.status === 'aktif' && lu[p.id] !== cur.home && lu[p.id] !== cur.away).sort((a, b) => a.name.localeCompare(b.name));
      body = `<div class="row"><h2>Pemain lain</h2><button class="btn sm" data-act="lvMode" data-v="scorer">Kembali</button></div>
<div class="sub">Pemain yang tidak ada di susunan. Otomatis tercatat dipinjam ke tim yang dipilih untuk matchday ini.</div>
<div class="grid2">${[cur.home, cur.away].map((t) => `<button class="btn sm ${side === t ? 'on' : ''}" data-act="lvSide" data-v="${esc(t)}">Gol untuk ${esc(t)}</button>`).join('')}</div>
<div class="grid2">${others.map((p) => `<button class="player" data-act="lvOther" data-id="${p.id}"><span>${esc(p.name)}<small>${esc(lu[p.id] ? 'Main untuk ' + lu[p.id] : p.home_team ? 'Tim tetap: ' + p.home_team : 'Tanpa tim')}</small></span></button>`).join('')}</div>`;
    } else if (L.mode === 'og' || L.mode === 'card') {
      const list = [cur.home, cur.away].flatMap((t) => teamPlayers(d, t).map((p) => ({ p, t })));
      body = `<div class="row"><h2>${L.mode === 'og' ? 'Siapa yang own goal?' : 'Kartu kuning untuk?'}</h2><button class="btn sm" data-act="lvMode" data-v="scorer">Kembali</button></div>
<div class="sub">${L.mode === 'og' ? 'Gol dihitung untuk tim lawan.' : 'Masuk peringkat kartu kuning musim ini.'}</div>
<div class="grid2">${list.map(({ p, t }) => `<button class="player" data-act="${L.mode === 'og' ? 'lvOg' : 'lvCard'}" data-id="${p.id}" data-v="${esc(t)}"><span>${esc(p.name)}<small>${esc(t)}</small></span></button>`).join('')}</div>`;
    } else if (L.mode === 'pen') {
      body = `<div class="card"><h2 class="d" style="font-size:22px">Skor seri. Siapa menang adu penalti?</h2><div class="sub">Wajib dipilih sebelum menyimpan. Menang penalti 2 poin, kalah penalti 1 poin.</div>
<div class="grid2">${[cur.home, cur.away].map((t) => `<button class="btn dark" data-act="lvPen" data-id="${cur.id}" data-v="${esc(t)}">${esc(t)}</button>`).join('')}</div><button class="btn" data-act="lvMode" data-v="scorer">Kembali</button></div>`;
    }
    const allDone = d.matches.length === 6 && d.matches.every((m) => m.status === 'selesai');
    const foot = done ? '' : `<div class="grid2"><button class="btn" data-act="lvUndo" data-id="${cur.id}" ${cur.events.length ? '' : 'disabled'}>Batalkan terakhir</button><button class="btn primary" data-act="lvFinish" data-id="${cur.id}">Selesai &amp; simpan</button></div>`;
    const close = allDone && d.status !== 'selesai' ? `<div class="card red"><b>Semua 6 match selesai.</b><div class="sub">Tutup matchday untuk menetapkan juara dan membuat rekap. Setelah ditutup, koreksi hanya oleh superadmin.</div><button class="btn" data-act="mdFinish" data-id="${d.id}">Tutup matchday</button></div>` : '';
    return `${tabs}${head}${body}${foot}${log}${close}`;
  };

  pages.match = (id) => {
    const x = matchById(id); if (!x) return notFound();
    const { m, d } = x;
    const audit = S.audit.filter((a) => a.match_id === m.id);
    let corr = '';
    if (isSuper()) {
      if (UI.correct && UI.correct.id === m.id) {
        const c = UI.correct;
        const tp = (team) => S.players.filter((p) => p.status === 'aktif' || c.events.some((e) => e.player_id === p.id || e.assist_id === p.id)).sort((a, b) => a.name.localeCompare(b.name));
        const opts = (sel, team, allowNone) => (allowNone ? '<option value="0">Tanpa assist</option>' : '') + tp(team).map((p) => `<option value="${p.id}" ${p.id === sel ? 'selected' : ''}>${esc(p.name)}</option>`).join('');
        const rows = c.events.map((e, i) => `<div class="card" style="background:var(--bg);gap:8px">
<div class="grid2"><label class="f">Jenis<select class="i" data-ch="cType" data-i="${i}">${[['goal', 'Gol'], ['og', 'Own goal'], ['card', 'Kartu kuning']].map(([v, l]) => `<option value="${v}" ${e.type === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
<label class="f">Pemain dari tim<select class="i" data-ch="cTeam" data-i="${i}">${[m.home, m.away].map((t) => `<option ${e.team === t ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label></div>
<div class="grid2"><label class="f">Pemain<select class="i" data-ch="cPlayer" data-i="${i}">${opts(e.player_id, e.team)}</select></label>
${e.type === 'goal' ? `<label class="f">Assist<select class="i" data-ch="cAssist" data-i="${i}">${opts(e.assist_id || 0, e.team, true)}</select></label>` : '<span></span>'}</div>
<button class="btn sm" data-act="cDel" data-i="${i}">Hapus kejadian ini</button></div>`).join('');
        let h = 0, a = 0; c.events.forEach((e) => { if (e.type === 'goal') { if (e.team === m.home) h++; else a++; } if (e.type === 'og') { if (e.team === m.home) a++; else h++; } });
        const draw = h === a && m.status === 'selesai';
        corr = `<div class="card" style="border:2px solid var(--yel-line)"><div class="row"><h2>Koreksi match</h2><span class="pill yel">Superadmin</span></div>
<div class="d score" style="font-size:34px;text-align:center">${esc(m.home)} ${h}–${a} ${esc(m.away)}</div>${rows}
<div class="grid3"><button class="btn sm dash" data-act="cAdd" data-v="goal">+ Gol</button><button class="btn sm dash" data-act="cAdd" data-v="og">+ Own goal</button><button class="btn sm dash" data-act="cAdd" data-v="card">+ Kartu</button></div>
${draw ? `<label class="f">Skor seri: pemenang adu penalti<select class="i" data-ch="cPen">${['', m.home, m.away].map((t) => `<option value="${esc(t)}" ${c.pen === t ? 'selected' : ''}>${t ? esc(t) : 'Pilih…'}</option>`).join('')}</select></label>` : ''}
<label class="f" for="cReason">Alasan koreksi (wajib)</label><input class="i" id="cReason" data-ch="cReason" value="${esc(c.reason)}" placeholder="Contoh: salah input pencetak gol" maxlength="200">
<div class="grid2"><button class="btn" data-act="cCancel">Batal</button><button class="btn primary" data-act="cSave" data-id="${m.id}">Simpan koreksi</button></div></div>`;
      } else {
        corr = `<button class="btn dark" data-act="cStart" data-id="${m.id}">Koreksi match (superadmin)</button>`;
      }
    }
    return `<div class="row"><h1>Match ${m.no}</h1><a class="sub" href="#/md/${d.id}">${esc(fmtDate(d.date))}</a></div>
${matchCard(m, false)}${corr}
<div class="card"><h2>Riwayat koreksi</h2>${audit.map((a) => `<div class="audit"><b>${esc(a.username)} · ${esc(new Date(a.at).toLocaleString('id-ID'))}</b><span>${esc(a.summary)}</span><span class="sub">Alasan: ${esc(a.reason)}</span></div>`).join('') || '<div class="sub">Belum ada koreksi. Setiap koreksi tercatat di sini dan terlihat semua orang.</div>'}</div>`;
  };

  pages.statistik = () => {
    const tabs = [['goals', 'Top skor', 'gol'], ['assists', 'Assist', 'assist'], ['productive', 'Terproduktif', '×'], ['cleanSheets', 'Clean sheet', 'CS'], ['duos', 'Duet', 'gol'], ['hot', 'On Fire', 'gol'], ['yellows', 'Kartu kuning', 'kartu'], ['ownGoals', 'Own goal', 'OG']];
    const t = tabs.find((x) => x[0] === UI.statTab) || tabs[0];
    const note = { productive: 'Berapa kali jadi Pemain Terproduktif matchday (gol + assist terbanyak malam itu).', cleanSheets: 'Match tanpa kebobolan. Dihitung untuk kiper yang ada di susunan tim match itu.', duos: 'Pemberi assist → pencetak gol yang paling sering.', hot: 'Gol terbanyak di 4 matchday terakhir.' }[t[0]];
    const body = t[0] === 'duos' ? (S.leaders.duos.length ? `<div class="list">${S.leaders.duos.slice(0, 10).map((r, i) => `<div class="li"><span class="n">${i + 1}</span><span class="nm"><a href="#/p/${r.assist_id}" style="color:inherit">${esc(r.assist)}</a> → <a href="#/p/${r.scorer_id}" style="color:inherit">${esc(r.scorer)}</a></span><span class="v">${r.n}</span><span class="sub">gol</span></div>`).join('')}</div>` : '<div class="empty">Belum ada data musim ini.</div>') : leaderList(S.leaders[t[0]], t[2]);
    return `<h1>Statistik</h1><div class="sub">Akumulasi Musim ${S.season} (Jan–Des).</div>
<div class="grid2">${tabs.map((x) => `<button class="btn sm ${x[0] === t[0] ? 'on' : ''}" data-act="statTab" data-v="${x[0]}">${x[1]}</button>`).join('')}</div>
<a class="btn" href="#/rekor">🏆 Rekor musim</a>
<div class="card"><h2>${t[1]}</h2>${note ? `<div class="sub">${note}</div>` : ''}${body}</div>
${S.leaders[t[0]].length && t[0] !== 'duos' && t[0] !== 'hot' ? `<button class="btn primary" data-act="exLeader" data-v="${t[0]}">Bagikan gambar ${t[1].toLowerCase()}</button>` : ''}`;
  };

  pages.pemain = () => {
    const cols = [['goals', 'Gol'], ['assists', 'Assist'], ['ownGoals', 'OG'], ['yellows', 'YC']];
    const key = UI.pemSort || 'goals';
    const sortRows = (list) => list.map((p) => Object.assign({ p }, S.profiles[p.id] || {}))
      .sort((a, b) => (key === 'name' ? a.p.name.localeCompare(b.p.name) : (b[key] || 0) - (a[key] || 0) || (b.goals || 0) - (a.goals || 0) || a.p.name.localeCompare(b.p.name)));
    const aktif = S.players.filter((p) => p.status === 'aktif'), pensiun = S.players.filter((p) => p.status !== 'aktif');
    const th = (k, label, full) => `<th style="padding:0"><button data-act="pemSort" data-v="${k}" aria-pressed="${key === k}" aria-label="Urutkan berdasarkan ${full}" style="min-height:44px;width:100%;border:0;background:${key === k ? 'var(--ink)' : 'transparent'};color:${key === k ? '#fff' : 'var(--mute2)'};border-radius:10px;font-size:12px;font-weight:800;text-align:${k === 'name' ? 'left' : 'center'};padding:0 8px">${label}${key === k ? (k === 'name' ? ' ↑' : ' ↓') : ''}</button></th>`;
    const head = `<thead><tr><th style="width:28px"></th>${th('name', 'Nama', 'nama')}${cols.map(([k, l]) => th(k, l, { goals: 'gol', assists: 'assist', ownGoals: 'own goal', yellows: 'kartu kuning' }[k])).join('')}</tr></thead>`;
    const body = (list) => sortRows(list).map((r, i) => `<tr><td style="color:var(--mute2);font-weight:700;width:28px">${i + 1}</td><td><a href="#/p/${r.p.id}" style="text-decoration:none;font-weight:600">${esc(r.p.name)}</a>${capB(r.p)}${r.p.position === 'kiper' ? ' <span class="tag grey">GK</span>' : ''}<div class="sub" style="font-size:12px">${esc(r.p.home_team || '')}</div></td>${cols.map(([k]) => `<td style="text-align:center;${key === k ? 'font-weight:800;color:var(--ink)' : 'color:var(--ink2)'}">${r[k] || 0}</td>`).join('')}</tr>`).join('');
    return `<h1>Pemain</h1><div class="sub">${aktif.length} pemain aktif. Angka = Musim ${S.season}. Ketuk judul kolom untuk mengurutkan.</div>
<div class="card" style="padding:8px 10px"><table class="table">${head}<tbody>${body(aktif)}</tbody></table></div>
<div class="sub">Gol · Assist · OG = own goal · YC = kartu kuning</div>
<button class="btn sm ${UI.showRetired ? 'on' : ''}" data-act="pemRetired" aria-pressed="${!!UI.showRetired}">${UI.showRetired ? 'Sembunyikan pemain pensiun' : 'Tampilkan pemain pensiun (' + pensiun.length + ')'}</button>
${UI.showRetired ? `<div class="card" style="padding:8px 10px"><h2 style="padding:6px 4px 0">Pensiun</h2><table class="table">${head}<tbody>${body(pensiun)}</tbody></table></div>` : ''}`;
  };

  pages.profil = (id) => {
    const p = player(Number(id)); if (!p) return notFound();
    const pr = S.profiles[p.id];
    const rank = S.leaders.goals.findIndex((x) => x.player_id === p.id);
    const gbt = Object.entries(pr.goalsByTeam).sort((a, b) => b[1] - a[1]);
    const maxG = Math.max(1, ...gbt.map((x) => x[1]));
    const pbt = Object.entries(pr.playedByTeam);
    const hist = pr.history.concat([{ season: S.season, goals: pr.goals, assists: pr.assists, yellows: pr.yellows }]).sort((a, b) => a.season - b.season);
    return `<div class="card" style="flex-direction:row;align-items:center;gap:14px"><div style="width:72px;height:72px;border-radius:36px;background:var(--chip);display:flex;align-items:center;justify-content:center;font-family:Display;font-weight:800;font-size:28px;color:var(--mute)">${esc(p.name.slice(0, 1))}</div>
<div style="display:flex;flex-direction:column;gap:4px"><h1 style="margin:0">${esc(p.name)}${capB(p)}</h1><div class="sub">${p.status === 'pensiun' ? 'Pensiun' : 'Tim tetap: <b>' + esc(p.home_team || 'belum ada') + '</b>'}${p.position === 'kiper' ? ' · Kiper' : ''}${p.captain ? ' · Kapten' : ''}</div>
<div style="display:flex;gap:6px;flex-wrap:wrap">${rank >= 0 && rank < 10 ? `<span class="pill red">#${rank + 1} Top skor</span>` : ''}${pr.hatTricks ? `<span class="pill">${pr.hatTricks} hat-trick</span>` : ''}${pr.hot ? '<span class="pill red">🔥 On Fire</span>' : ''}${pr.productive ? `<span class="pill">Terproduktif ${pr.productive}×</span>` : ''}${pr.productiveMonths.map((k) => `<span class="pill">Terproduktif ${monthName(k)}</span>`).join('')}</div></div></div>
<div class="grid3">${[[pr.goals, 'Gol'], [pr.assists, 'Assist'], [pr.goals + pr.assists, 'Gol + assist'], [pr.yellows, 'Kartu kuning'], [pr.ownGoals, 'Own goal'], [pr.played, 'Match dimainkan']].concat(p.position === 'kiper' ? [[pr.cleanSheets, 'Clean sheet']] : []).map(([v, l]) => `<div class="stat"><b>${v}</b><span>${l}</span></div>`).join('')}</div>
<div class="grid2"><div class="stat"><b>${pr.winRate == null ? '–' : pr.winRate + '%'}</b><span>Win rate (menang + menang penalti)</span></div><div class="stat"><b>${pr.pointsForTeam}</b><span>Poin untuk tim</span></div></div>
${pr.assistedBy.length || pr.assistedTo.length ? `<div class="card"><h2>Duet</h2>${pr.assistedBy.length ? `<div class="sub">Paling sering di-assist oleh</div>${pr.assistedBy.map((x) => `<div class="row"><a href="#/p/${x.player_id}">${esc(x.name)}</a><b>${x.n}×</b></div>`).join('')}` : ''}${pr.assistedTo.length ? `<div class="sub">Paling sering memberi assist ke</div>${pr.assistedTo.map((x) => `<div class="row"><a href="#/p/${x.player_id}">${esc(x.name)}</a><b>${x.n}×</b></div>`).join('')}` : ''}</div>` : ''}
<div class="card"><h2>Main untuk tim</h2>${pbt.length ? pbt.map(([t, n]) => `<div class="row"><span>${esc(t)} ${p.home_team && t !== p.home_team ? '<span class="tag">pinjam</span>' : ''}</span><b>${n}×</b></div>`).join('') : '<div class="sub">Belum ada match musim ini.</div>'}</div>
<div class="card"><h2>Gol per tim</h2>${gbt.length ? gbt.map(([t, n]) => `<div style="display:grid;grid-template-columns:96px minmax(0,1fr) 32px;gap:10px;align-items:center;font-size:14px"><span>${esc(t)}</span><div class="bar"><span style="width:${Math.round(n / maxG * 100)}%;background:${p.home_team && t !== p.home_team ? 'var(--red)' : 'var(--ink)'}"></span></div><b style="text-align:right">${n}</b></div>`).join('') : '<div class="sub">Belum ada gol musim ini.</div>'}</div>
<div class="card"><h2>Sepanjang masa</h2><table class="table"><thead><tr><th>Musim</th><th></th><th>Gol</th><th>Assist</th><th>Kartu</th></tr></thead><tbody>${hist.map((h) => `<tr><td>${h.season}</td><td></td><td class="b">${h.goals}</td><td>${h.assists}</td><td>${h.yellows}</td></tr>`).join('')}</tbody></table><div class="sub">Gol 2026 termasuk data awal sebelum pencatatan per match.</div></div>
<div class="card"><h2>Riwayat tim tetap</h2>${pr.teamHistory.map((h) => `<div class="row"><span>${esc(h.team)}</span><span class="sub">sejak ${esc(fmtDate(h.from))}</span></div>`).join('') || '<div class="sub">Belum ada.</div>'}
<button class="btn primary" data-act="exKartu" data-id="${p.id}">Bagikan kartu pemain</button>
${isSuper() ? `<a class="btn" href="#/admin/p/${p.id}">Ubah pemain / transfer permanen</a>` : ''}</div>`;
  };

  pages.h2h = () => {
    const data = UI.h2hSeason === 2026 ? HOF && HOF.h2h : S.h2h;
    if (!data) { loadHof(); return '<div class="empty">Memuat…</div>'; }
    const x = data[UI.h2h];
    const n = x.n || 1;
    const months = Object.keys(x.months).sort();
    const sel = UI.h2hMonth && x.months[UI.h2hMonth] ? UI.h2hMonth : months[months.length - 1];
    const v = sel ? x.months[sel] : null;
    const max = Math.max(1, ...months.map((k) => Math.max(x.months[k][0], x.months[k][1])));
    return `<div class="row"><h1>Head-to-head</h1><div class="seg">${[2027, 2026].map((y) => `<button class="${UI.h2hSeason === y ? 'on' : ''}" style="width:64px" data-act="h2hSeason" data-v="${y}">${y}</button>`).join('')}</div></div>
<div class="tabs">${data.map((q, i) => `<button class="btn ${i === UI.h2h ? 'on' : ''}" data-act="h2hPair" data-v="${i}">${short(q.t1)} vs ${short(q.t2)}</button>`).join('')}</div>
<div class="card"><div class="mhead" style="align-items:end"><div><div class="score" style="font-size:40px;color:var(--red)">${x.w1}</div><div class="sub">${esc(x.t1)} menang</div></div><div style="text-align:center"><div class="score" style="font-size:26px;color:var(--mute2)">${x.d}</div><div class="sub">seri</div></div><div class="r"><div class="score" style="font-size:40px">${x.w2}</div><div class="sub">${esc(x.t2)} menang</div></div></div>
<div class="bar" role="img" aria-label="${esc(x.t1)} ${x.w1} menang, ${x.d} seri, ${esc(x.t2)} ${x.w2} menang"><span style="width:${x.w1 / n * 100}%;background:var(--red)"></span><span style="width:${x.d / n * 100}%;background:#C9CED4"></span><span style="width:${x.w2 / n * 100}%;background:var(--ink)"></span></div>
<div class="grid3"><div class="stat" style="background:var(--bg)"><b>${x.n}</b><span>Pertemuan</span></div><div class="stat" style="background:var(--bg)"><b style="font-size:20px">${x.g1}–${x.g2}</b><span>Gol</span></div><div class="stat" style="background:var(--bg)"><b>${x.pen1}–${x.pen2}</b><span>Menang penalti</span></div></div></div>
<div class="card"><div class="row"><h2>Kemenangan per bulan</h2><span class="sub">Ketuk bulan</span></div>
<div class="row" style="justify-content:flex-start;gap:14px;font-size:12px;font-weight:600"><span><span class="tag" style="background:var(--red);color:#fff">&nbsp;</span> ${esc(x.t1)}</span><span><span class="tag" style="background:var(--ink);color:#fff">&nbsp;</span> ${esc(x.t2)}</span></div>
${months.length ? `<div class="chart" style="--n:${months.length}">${months.map((k) => `<button class="${k === sel ? 'on' : ''}" data-act="h2hMonth" data-v="${k}" aria-label="${BULAN[Number(k) - 1]}: ${esc(x.t1)} ${x.months[k][0]}, ${esc(x.t2)} ${x.months[k][1]}, seri ${x.months[k][2]}"><span style="height:${Math.max(2, x.months[k][0] / max * 130)}px;background:var(--red)"></span><span style="height:${Math.max(2, x.months[k][1] / max * 130)}px;background:var(--ink)"></span></button>`).join('')}</div>
<div class="chart" style="--n:${months.length};height:auto;border:0">${months.map((k) => `<span style="width:auto;text-align:center;font-size:12px;color:var(--mute)">${BULAN[Number(k) - 1]}</span>`).join('')}</div>
<div class="audit" style="font-size:14px">${BULAN[Number(sel) - 1]} ${UI.h2hSeason}: ${esc(x.t1)} ${v[0]} menang, ${esc(x.t2)} ${v[1]} menang, ${v[2]} seri.</div>` : '<div class="empty">Belum ada pertemuan.</div>'}</div>`;
  };

  pages.hof = () => {
    if (!HOF) { loadHof(); return '<div class="empty">Memuat…</div>'; }
    const top = (list, unit) => `<div class="list">${list.map((r, i) => `<div class="li"><span class="n">${i + 1}</span><span class="nm">${esc(r.name)}</span><span class="v">${r.n}</span><span class="sub">${unit}</span></div>`).join('')}</div>`;
    return `<h1>Hall of Fame 2026</h1><div class="sub">${HOF.matches} match · ${HOF.matchdays} matchday · ${HOF.goals} gol · ${HOF.shootouts} adu penalti · ${HOF.hatTricks} hat-trick</div>
<div class="card red"><span class="colh">JUARA MUSIM 2026</span><span class="d" style="font-size:34px;font-weight:800">${esc(HOF.champion.team)}</span><span class="sub">${esc(HOF.champion.note)}</span></div>
<div class="card"><table class="table"><thead><tr><th>#</th><th>Tim</th><th>Gol</th><th>SG</th><th>Juara mg.</th><th>Poin</th></tr></thead><tbody>${HOF.table.map((r, i) => `<tr><td>${i + 1}</td><td><b>${esc(r.team)}</b></td><td>${r.gf}–${r.ga}</td><td>${r.gd > 0 ? '+' : ''}${r.gd}</td><td>${r.titles}</td><td class="b">${r.pts}</td></tr>`).join('')}</tbody></table></div>
<div class="card"><h2>Top skor</h2>${top(HOF.topScorers, 'gol')}<div class="sub">${esc(HOF.goals_note)}</div></div>
<div class="card"><h2>Top assist</h2>${top(HOF.topAssists, 'assist')}</div>
<div class="card"><h2>Kartu kuning</h2>${top(HOF.yellows, 'kartu')}</div>
<div class="card"><h2>Own goal</h2>${top(HOF.ownGoals, 'OG')}</div>`;
  };

  pages.lainnya = () => `<h1>Lainnya</h1>
<a class="btn" href="#/rekor">Rekor musim</a><a class="btn" href="#/h2h">Head-to-head antar tim</a><a class="btn" href="#/hof">Hall of Fame 2026</a><a class="btn" href="#/klasemen">Riwayat matchday</a>
<a class="btn ${ME ? 'dark' : ''}" href="#/admin">${ME ? 'Admin (' + esc(ME.username) + ')' : 'Login admin'}</a>`;

  const mLink = (m) => m ? `<a href="#/m/${m.match_id}" style="color:inherit"><b>${esc(m.home)} ${m.h}–${m.a} ${esc(m.away)}</b></a><div class="sub">${esc(fmtDate(m.date, true))}</div>` : '<div class="sub">Belum ada.</div>';
  pages.rekor = () => {
    const R = S.records;
    if (!R.matches) return `<h1>Rekor musim ${S.season}</h1><div class="card"><div class="empty">Rekor muncul setelah ada matchday selesai.</div></div>`;
    const box = (t, body) => `<div class="card"><span class="colh">${t}</span>${body}</div>`;
    return `<h1>Rekor musim ${S.season}</h1><div class="sub">${R.matchdays} matchday · ${R.matches} match selesai. Diperbarui otomatis.</div>
${box('KEMENANGAN TERBESAR', mLink(R.bigWin))}
${box('MATCH PALING BANYAK GOL', R.goalFest ? mLink(R.goalFest).replace('<div class="sub">', '<div class="sub"><b>' + (R.goalFest.h + R.goalFest.a) + ' gol</b> · ') : '')}
${box('JUARA MATCHDAY BERUNTUN', R.champStreak ? `<b>${esc(R.champStreak.team)} · ${R.champStreak.n}× berturut-turut</b><div class="sub">${esc(fmtDate(R.champStreak.from))} – ${esc(fmtDate(R.champStreak.to))}</div>` : '<div class="sub">Belum ada.</div>')}
${box('MENANG BERUNTUN (MATCH)', R.winRun ? `<b>${esc(R.winRun.team)} · ${R.winRun.n} match</b>` : '<div class="sub">Belum ada.</div>')}
${box('TAK TERKALAHKAN BERUNTUN (MATCH)', R.unbeaten ? `<b>${esc(R.unbeaten.team)} · ${R.unbeaten.n} match</b><div class="sub">Menang atau seri, tanpa kalah.</div>` : '<div class="sub">Belum ada.</div>')}
${box('POIN TERBANYAK DALAM 1 MATCHDAY', R.mostPts ? `<a href="#/md/${R.mostPts.matchday_id}" style="color:inherit"><b>${esc(R.mostPts.team)} · ${R.mostPts.pts} poin</b></a><div class="sub">${esc(fmtDate(R.mostPts.date, true))}</div>` : '')}
${box('MATCHDAY PALING BANYAK GOL', R.mdGoals ? `<a href="#/md/${R.mdGoals.matchday_id}" style="color:inherit"><b>${R.mdGoals.goals} gol</b></a><div class="sub">${esc(fmtDate(R.mdGoals.date, true))}</div>` : '')}
${box('GOL TERBANYAK 1 PEMAIN DALAM 1 MATCHDAY', R.mdTop ? `<a href="#/p/${R.mdTop.player_id}" style="color:inherit"><b>${esc(R.mdTop.name)} · ${R.mdTop.goals} gol</b></a><div class="sub">${esc(fmtDate(R.mdTop.date, true))}</div>` : '')}
<div class="card"><h2>Hat-trick</h2>${R.hatTricks.length ? `<div class="list">${R.hatTricks.map((h) => `<a class="li" href="#/m/${h.match_id}"><span class="nm">${esc(h.name)}<div class="sub">${esc(h.home)} ${h.h}–${h.a} ${esc(h.away)} · ${esc(fmtDate(h.date))}</div></span><span class="v">${h.goals}</span><span class="sub">gol</span></a>`).join('')}</div>` : '<div class="empty">Belum ada hat-trick musim ini.</div>'}</div>
<button class="btn primary" data-act="exRekor">Bagikan gambar rekor musim</button>`;
  };

  function reminderText(d) {
    const lu = {}; TEAMS.forEach((t) => { lu[t] = []; });
    d.lineup.forEach((l) => { if (lu[l.team]) lu[l.team].push(l.player_id); });
    if (!d.lineup.length) S.players.filter((p) => p.status === 'aktif' && p.home_team).forEach((p) => lu[p.home_team].push(p.id));
    const nm = (id) => { const p = player(id); return p ? p.name + (p.captain ? ' (C)' : '') : '?'; };
    return [`⚽ *FC SOMBONG — MATCHDAY*`, `📅 ${fmtDate(d.date, true)}`, `⏰ Kick-off: ${d.time_text || 'menyusul'}`, `📍 ${d.venue || 'Lapangan menyusul'}`, d.referee ? `🧑‍⚖️ Wasit: ${d.referee}` : '', '',
      ...TEAMS.flatMap((t) => [`*${t}*`, lu[t].map(nm).sort((a, b) => a.localeCompare(b)).join(', ') || '-', '']),
      `Cek klasemen & statistik: ${location.origin}`].filter((x, i, a) => x !== '' || a[i - 1] !== '').join('\n');
  }
  pages.pengingat = (id) => {
    const d = mdById(id); if (!d) return notFound();
    if (!isAdmin()) return loginNeeded();
    const txt = reminderText(d);
    return `<h1>Pengingat matchday</h1><div class="sub">${esc(fmtDate(d.date, true))}. Kirim H-1 ke grup WA. Teks & gambar ikut jam, lapangan, wasit dan susunan tim terbaru.</div>
<div class="card"><textarea class="i" id="remTxt" rows="14" style="font-family:inherit;font-size:14px">${esc(txt)}</textarea>
<a class="btn primary" href="https://wa.me/?text=${encodeURIComponent(txt)}" target="_blank" rel="noopener">Kirim teks ke WhatsApp</a>
<button class="btn" data-act="remCopy">Salin teks</button>
<button class="btn" data-act="exTim" data-id="${d.id}">Bagikan gambar jadwal & susunan tim</button></div>
<div class="sub">Belum lengkap? <a href="#/md/${d.id}/info">Isi jam, lapangan &amp; wasit</a> · <a href="#/md/${d.id}/tim">Atur susunan tim</a></div>`;
  };

  pages.info = (id) => {
    const d = mdById(id); if (!d) return notFound();
    if (!isAdmin()) return loginNeeded();
    return `<h1>Info matchday</h1><div class="sub">${esc(fmtDate(d.date, true))}. Tanggal diubah lewat menu Tunda / ubah jadwal.</div>
<div class="card"><label class="f">Jam kick-off<input class="i" id="iTime" value="${esc(d.time_text || '')}" placeholder="contoh 20.00" maxlength="20"></label>
<label class="f">Nama lapangan<input class="i" id="iVenue" value="${esc(d.venue || '')}" placeholder="contoh Lapangan Mini Soccer ..." maxlength="80"></label>
<label class="f">Nama wasit<input class="i" id="iRef" value="${esc(d.referee || '')}" placeholder="Nama wasit" maxlength="60"></label>
<button class="btn primary" data-act="iSave" data-id="${d.id}">Simpan</button></div>
<div class="sub">Muncul di beranda, halaman matchday, dan gambar rekap, susunan tim, serta poster.</div>`;
  };

  pages.tunda = (id) => {
    const d = mdById(id); if (!d) return notFound();
    if (!isAdmin()) return loginNeeded();
    return `<h1>Tunda / ubah jadwal</h1><div class="sub">Jadwal sekarang: ${esc(fmtDate(d.date, true))}</div>
<div class="card"><label class="f">Alasan<select class="i" id="tReason">${['Karena hujan', 'Karena lapangan tidak bisa dipakai', 'Karena hari libur'].map((r) => `<option ${d.postpone_reason === r ? 'selected' : ''}>${r}</option>`).join('')}</select></label>
<label class="f">Tanggal baru (kosongkan kalau belum tahu)<input class="i" type="date" id="tDate"></label>
<label class="f">Jam<input class="i" id="tTime" value="${esc(d.time_text || '')}" placeholder="contoh 20.00" maxlength="20"></label>
<label class="f">Lapangan<input class="i" id="tVenue" value="${esc(d.venue || '')}" placeholder="Nama lapangan" maxlength="80"></label>
<button class="btn primary" data-act="tSave" data-id="${d.id}">Simpan penundaan</button></div>
${d.postponed_from ? `<button class="btn primary" data-act="exTunda" data-id="${d.id}">Bagikan poster penundaan</button>` : '<div class="sub">Setelah disimpan, poster resmi bisa dibagikan ke grup WA.</div>'}`;
  };

  pages.admin = () => {
    if (!ME) {
      if (UI.setupNeeded) return `<h1>Buat superadmin</h1><div class="sub">Sekali saja. Masukkan kode setup dari Claude.</div>
<div class="card"><label class="f">Kode setup<input class="i" id="sToken" autocomplete="off"></label><label class="f">Username<input class="i" id="sUser" autocapitalize="none" autocomplete="username"></label><label class="f">Password (min. 8 karakter)<input class="i" id="sPass" type="password" autocomplete="new-password"></label><button class="btn primary" data-act="setup">Buat superadmin</button></div>`;
      return `<h1>Login admin</h1><div class="card"><label class="f">Username<input class="i" id="lUser" autocapitalize="none" autocomplete="username"></label><label class="f">Password<input class="i" id="lPass" type="password" autocomplete="current-password"></label><button class="btn primary" data-act="login">Masuk</button></div>
<div class="sub">Pemain biasa tidak perlu login. Semua skor dan statistik bisa dilihat tanpa akun.</div>`;
    }
    const mds = S.matchdays.slice().reverse();
    return `<div class="row"><h1>Admin</h1><span class="pill ${isSuper() ? 'yel' : ''}">${esc(ME.username)} · ${esc(ME.role)}</span></div>
<div class="card"><h2>Matchday baru</h2><div class="grid2"><label class="f">Tanggal<input class="i" type="date" id="nDate"></label><label class="f">Jam<input class="i" id="nTime" placeholder="20.00" maxlength="20"></label></div><label class="f">Lapangan<input class="i" id="nVenue" maxlength="80"></label><label class="f">Wasit<input class="i" id="nRef" maxlength="60"></label><button class="btn primary" data-act="mdNew">Buat matchday</button></div>
<div class="card"><h2>Semua matchday</h2><div class="list">${mds.map((d) => `<a class="li" href="#/md/${d.id}"><span class="nm">${esc(fmtDate(d.date, true))}</span><span class="pill">${esc(d.status)}</span></a>`).join('')}</div></div>
${isSuper() ? `<div class="card"><h2>Pemain baru</h2><div class="grid2"><label class="f">Nama<input class="i" id="pName" maxlength="40"></label><label class="f">Tim tetap<select class="i" id="pTeam"><option value="">Belum</option>${TEAMS.map((t) => `<option>${t}</option>`).join('')}</select></label></div><label class="f">Posisi<select class="i" id="pPos"><option value="pemain">Pemain</option><option value="kiper">Kiper</option></select></label><button class="btn" data-act="pNew">Tambah pemain</button></div>
<div class="card"><h2>Akun admin</h2><div id="users" class="list"><div class="sub">Memuat…</div></div><div class="grid2"><label class="f">Username<input class="i" id="uUser" autocapitalize="none"></label><label class="f">Password<input class="i" id="uPass" type="password" autocomplete="new-password"></label></div><label class="f">Peran<select class="i" id="uRole"><option value="admin">Admin (input matchday)</option><option value="superadmin">Superadmin (bisa koreksi)</option></select></label><button class="btn" data-act="uNew">Tambah akun</button></div>` : ''}
<div class="card"><h2>Ganti password</h2><label class="f">Password lama<input class="i" id="cOld" type="password" autocomplete="current-password"></label><label class="f">Password baru<input class="i" id="cNew" type="password" autocomplete="new-password"></label><button class="btn" data-act="pw">Ganti password</button></div>
<button class="btn" data-act="logout">Keluar</button>`;
  };

  pages.adminPlayer = (id) => {
    const p = player(Number(id)); if (!p || !isSuper()) return notFound();
    return `<h1>Ubah ${esc(p.name)}</h1><div class="card"><label class="f">Nama<input class="i" id="ePName" value="${esc(p.name)}" maxlength="40"></label>
<label class="f">Status<select class="i" id="ePStatus"><option value="aktif" ${p.status === 'aktif' ? 'selected' : ''}>Aktif</option><option value="pensiun" ${p.status === 'pensiun' ? 'selected' : ''}>Pensiun</option></select></label>
<label class="f">Posisi<select class="i" id="ePPos"><option value="pemain" ${p.position === 'pemain' ? 'selected' : ''}>Pemain</option><option value="kiper" ${p.position === 'kiper' ? 'selected' : ''}>Kiper</option></select></label>
<label class="f">Tim tetap (transfer permanen)<select class="i" id="ePTeam"><option value="">${p.home_team ? esc(p.home_team) + ' (tetap)' : 'Belum'}</option>${TEAMS.filter((t) => t !== p.home_team).map((t) => `<option>${t}</option>`).join('')}</select></label>
<label class="f">Berlaku mulai<input class="i" type="date" id="ePFrom"></label>
<label class="row" style="justify-content:flex-start;gap:10px;font-weight:600;min-height:44px"><input type="checkbox" id="ePCap" ${p.captain ? 'checked' : ''} style="width:22px;height:22px"> Kapten tim</label>
<button class="btn primary" data-act="pSave" data-id="${p.id}">Simpan</button></div>`;
  };

  function notFound() { return '<h1>Tidak ditemukan</h1><a class="btn" href="#/">Ke beranda</a>'; }
  function loginNeeded() { return '<h1>Khusus admin</h1><div class="sub">Silakan login dulu.</div><a class="btn primary" href="#/admin">Login admin</a>'; }
  async function loadHof() { if (HOF) return; try { HOF = await (await fetch('/hof2026.json')).json(); render(); } catch (e) { toast('Gagal memuat data 2026.'); } }

  // ---------- router ----------
  function route() {
    const h = (location.hash || '#/').slice(1).split('/').filter(Boolean);
    const [a, b, c] = h;
    if (!a) return ['home', pages.home()];
    if (a === 'md' && c === 'tim') return ['klasemen', pages.tim(b)];
    if (a === 'md' && c === 'live') return ['home', pages.live(b)];
    if (a === 'md' && c === 'tunda') return ['home', pages.tunda(b)];
    if (a === 'md' && c === 'info') return ['home', pages.info(b)];
    if (a === 'md' && c === 'pengingat') return ['home', pages.pengingat(b)];
    if (a === 'rekor') return ['statistik', pages.rekor()];
    if (a === 'md') return ['klasemen', pages.md(b)];
    if (a === 'm') return ['klasemen', pages.match(b)];
    if (a === 'p') return ['pemain', pages.profil(b)];
    if (a === 'admin' && b === 'p') return ['lainnya', pages.adminPlayer(c)];
    if (a === 'h2h') return ['lainnya', pages.h2h()];
    if (a === 'hof') return ['lainnya', pages.hof()];
    if (pages[a]) return [a, pages[a]()];
    return ['home', notFound()];
  }
  function render() {
    if (!S) return;
    const [nav, html] = route();
    $app.innerHTML = html;
    document.querySelectorAll('.nav a').forEach((x) => x.classList.toggle('on', x.dataset.nav === nav));
    document.getElementById('who').innerHTML = ME ? `<a class="pill ${isSuper() ? 'yel' : ''}" href="#/admin" style="text-decoration:none">${esc(ME.username)}</a>` : '';
    if (location.hash === '#/admin' && isSuper()) loadUsers();
  }
  async function loadUsers() {
    try {
      const us = await api('GET', '/api/users');
      const el = document.getElementById('users'); if (!el) return;
      el.innerHTML = us.map((u) => `<div class="li"><span class="nm">${esc(u.username)}</span><span class="pill">${esc(u.role)}</span>${u.username !== ME.username ? `<button class="btn sm" data-act="uDel" data-id="${u.id}">Hapus</button>` : ''}</div>`).join('');
    } catch (e) { /* abaikan */ }
  }

  // ---------- aksi ----------
  const val = (id) => (document.getElementById(id) || {}).value || '';
  const A = {
    luView: (el) => { UI.lineupView = el.dataset.v; render(); },
    luSet: (el) => { const d = mdById(location.hash.split('/')[2]); const dr = UI.lineupDraft[d.id]; if (el.dataset.v) dr[el.dataset.id] = el.dataset.v; else delete dr[el.dataset.id]; render(); },
    luReset: (el) => { const d = mdById(el.dataset.id); const m = {}; S.players.filter((p) => p.status === 'aktif' && p.home_team).forEach((p) => { m[p.id] = p.home_team; }); UI.lineupDraft[d.id] = m; render(); },
    luSave: (el) => act(async () => {
      const dr = UI.lineupDraft[el.dataset.id];
      await api('PUT', `/api/matchdays/${el.dataset.id}/lineup`, { lineup: Object.entries(dr).map(([pid, team]) => ({ player_id: Number(pid), team })) });
      delete UI.lineupDraft[el.dataset.id];
    }, 'Susunan tim tersimpan.'),
    mdStart: (el) => { const p = UI.firstPair || ['Team A', 'Team B']; act(() => api('POST', `/api/matchdays/${el.dataset.id}/start`, { home: p[0], away: p[1] }), 'Match 1 dimulai: ' + p[0] + ' vs ' + p[1] + '.'); },
    swapOpen: (el) => { UI.swapFirst = Number(el.dataset.id); UI.firstPair = null; render(); },
    swapCancel: () => { UI.swapFirst = null; render(); },
    swapSave: (el) => { const p = UI.firstPair; if (!p) { UI.swapFirst = null; render(); return; } act(async () => { await api('POST', `/api/matches/${el.dataset.id}/teams`, { home: p[0], away: p[1] }); UI.swapFirst = null; }, 'Match 1: ' + p[0] + ' vs ' + p[1] + '.'); },
    fpPick: (el) => { UI.firstPair = el.dataset.v.split('|'); render(); },
    fpRandom: () => { const t = TEAMS.slice().sort(() => Math.random() - 0.5); UI.firstPair = [t[0], t[1]]; render(); },
    mdFinish: (el) => act(() => api('POST', `/api/matchdays/${el.dataset.id}/finish`), 'Matchday ditutup. Rekap siap dibagikan.').then(() => { location.hash = '#/md/' + el.dataset.id; }),
    lvMatch: (el) => { const L = UI.live[el.dataset.id]; L.match = Number(el.dataset.v); L.mode = 'scorer'; render(); },
    lvMode: (el) => { const L = curLive(); L.mode = el.dataset.v; L.pending = null; render(); },
    lvSide: (el) => { curLive().side = el.dataset.v; render(); },
    lvScorer: (el) => { const L = curLive(); L.pending = { player_id: Number(el.dataset.id), team: el.dataset.v, loan: false }; L.mode = 'assist'; render(); },
    lvOther: (el) => { const L = curLive(); const d = mdById(location.hash.split('/')[2]); const m = d.matches.find((x) => x.id === L.match); L.pending = { player_id: Number(el.dataset.id), team: L.side || m.home, loan: true }; L.mode = 'assist'; render(); },
    lvAssist: (el) => { const L = curLive(); const pd = L.pending; L.mode = 'scorer'; L.pending = null; act(() => api('POST', `/api/matches/${L.match}/events`, { type: 'goal', team: pd.team, player_id: pd.player_id, assist_id: Number(el.dataset.id) || null, loan: pd.loan }), 'Gol ' + pName(pd.player_id) + ' tercatat.'); },
    lvOg: (el) => { const L = curLive(); L.mode = 'scorer'; act(() => api('POST', `/api/matches/${L.match}/events`, { type: 'og', team: el.dataset.v, player_id: Number(el.dataset.id) }), 'Own goal tercatat.'); },
    lvCard: (el) => { const L = curLive(); L.mode = 'scorer'; act(() => api('POST', `/api/matches/${L.match}/events`, { type: 'card', team: el.dataset.v, player_id: Number(el.dataset.id) }), 'Kartu kuning tercatat.'); },
    lvUndo: (el) => { const x = matchById(el.dataset.id); const last = x.m.events[x.m.events.length - 1]; if (last) act(() => api('DELETE', `/api/events/${last.id}`), 'Kejadian terakhir dibatalkan.'); },
    lvFinish: (el) => {
      const x = matchById(el.dataset.id);
      if (x.m.h === x.m.a) { curLive().mode = 'pen'; render(); return; }
      const L = curLive(); act(() => api('POST', `/api/matches/${x.m.id}/finish`, {}), 'Match ' + x.m.no + ' tersimpan.').then(() => { L.match = null; render(); });
    },
    lvPen: (el) => { const L = curLive(); L.mode = 'scorer'; act(() => api('POST', `/api/matches/${el.dataset.id}/finish`, { pen_winner: el.dataset.v }), 'Tersimpan, menang penalti ' + el.dataset.v + '.').then(() => { L.match = null; render(); }); },
    lvReopen: (el) => act(() => api('POST', `/api/matches/${el.dataset.id}/reopen`), 'Match dibuka lagi.'),
    cStart: (el) => { const x = matchById(el.dataset.id); UI.correct = { id: x.m.id, pen: x.m.pen_winner || '', reason: '', events: x.m.events.map((e) => ({ type: e.type, team: e.team, player_id: e.player_id, assist_id: e.assist_id || 0 })) }; render(); },
    cCancel: () => { UI.correct = null; render(); },
    cDel: (el) => { UI.correct.events.splice(Number(el.dataset.i), 1); render(); },
    cAdd: (el) => { const x = matchById(UI.correct.id); const first = teamPlayers(x.d, x.m.home)[0] || S.players[0]; UI.correct.events.push({ type: el.dataset.v, team: x.m.home, player_id: first.id, assist_id: 0 }); render(); },
    cSave: (el) => {
      const c = UI.correct;
      if (!c.reason.trim()) { toast('Isi alasan koreksi dulu.'); return; }
      act(async () => { await api('POST', `/api/matches/${el.dataset.id}/correct`, { reason: c.reason, pen_winner: c.pen || null, events: c.events.map((e) => ({ type: e.type, team: e.team, player_id: e.player_id, assist_id: e.type === 'goal' && e.assist_id ? e.assist_id : null })) }); UI.correct = null; }, 'Koreksi tersimpan. Klasemen dan statistik dihitung ulang.');
    },
    exRekor: () => exportImg('rekor'),
    exKartu: (el) => exportImg('kartu', Number(el.dataset.id)),
    remCopy: () => { const t = document.getElementById('remTxt'); t.select(); (navigator.clipboard ? navigator.clipboard.writeText(t.value) : Promise.reject()).then(() => toast('Teks tersalin.'), () => { document.execCommand('copy'); toast('Teks tersalin.'); }); },
    exProd: (el) => exportImg('prod', el.dataset.v),
    kTab: (el) => { UI.kTab = el.dataset.v; render(); },
    kMonth: (el) => { UI.kMonth = el.dataset.v; render(); },
    exPeriode: (el) => { const asc = S.matchdays.filter((d) => d.status === 'selesai'); const v = el.dataset.v; const mds = v === 'tahun' ? asc : asc.filter((d) => monthKey(d) === v); exportImg('periode', { title: v === 'tahun' ? 'Klasemen tahunan' : 'Klasemen ' + monthName(v), mds }); },
    statTab: (el) => { UI.statTab = el.dataset.v; render(); },
    pemSort: (el) => { UI.pemSort = el.dataset.v; render(); },
    pemRetired: () => { UI.showRetired = !UI.showRetired; render(); },
    h2hPair: (el) => { UI.h2h = Number(el.dataset.v); UI.h2hMonth = null; render(); },
    h2hSeason: (el) => { UI.h2hSeason = Number(el.dataset.v); UI.h2hMonth = null; render(); },
    h2hMonth: (el) => { UI.h2hMonth = el.dataset.v; render(); },
    iSave: (el) => act(() => api('PATCH', `/api/matchdays/${el.dataset.id}`, { time_text: val('iTime'), venue: val('iVenue'), referee: val('iRef') }), 'Info matchday tersimpan.').then(() => { location.hash = '#/md/' + el.dataset.id; }),
    tSave: (el) => act(() => api('POST', `/api/matchdays/${el.dataset.id}/postpone`, { reason: val('tReason'), new_date: val('tDate') || null, time_text: val('tTime'), venue: val('tVenue') }), 'Penundaan tersimpan.'),
    login: () => act(async () => { await api('POST', '/api/login', { username: val('lUser'), password: val('lPass') }); }, 'Berhasil masuk.'),
    setup: () => act(async () => { await api('POST', '/api/setup', { token: val('sToken').trim(), username: val('sUser'), password: val('sPass') }); UI.setupNeeded = false; }, 'Superadmin dibuat.'),
    logout: () => act(() => api('POST', '/api/logout'), 'Sudah keluar.'),
    mdNew: () => act(async () => { const d = await api('POST', '/api/matchdays', { date: val('nDate'), time_text: val('nTime'), venue: val('nVenue'), referee: val('nRef') }); location.hash = '#/md/' + d.id; }, 'Matchday dibuat.'),
    pNew: () => act(() => api('POST', '/api/players', { name: val('pName'), home_team: val('pTeam') || null, position: val('pPos') }), 'Pemain ditambahkan.'),
    pSave: (el) => act(() => api('PATCH', `/api/players/${el.dataset.id}`, { name: val('ePName'), status: val('ePStatus'), position: val('ePPos'), home_team: val('ePTeam') || undefined, from: val('ePFrom') || undefined, captain: document.getElementById('ePCap').checked }), 'Pemain tersimpan.').then(() => { location.hash = '#/p/' + el.dataset.id; }),
    uNew: () => act(() => api('POST', '/api/users', { username: val('uUser'), password: val('uPass'), role: val('uRole') }), 'Akun dibuat.'),
    uDel: (el) => { if (confirm('Hapus akun ini?')) act(() => api('DELETE', `/api/users/${el.dataset.id}`), 'Akun dihapus.'); },
    pw: () => act(() => api('POST', '/api/password', { old: val('cOld'), password: val('cNew') }), 'Password diganti.'),
    exRekap: (el) => exportImg('rekap', mdById(el.dataset.id)),
    exKlasemen: (el) => exportImg('klasemen', mdById(el.dataset.id)),
    exTim: (el) => exportImg('tim', mdById(el.dataset.id)),
    exTunda: (el) => exportImg('tunda', mdById(el.dataset.id)),
    exLeader: (el) => exportImg('leader', el.dataset.v)
  };
  function curLive() { const id = Number(location.hash.split('/')[2]); return UI.live[id]; }
  document.addEventListener('click', (ev) => {
    const el = ev.target.closest('[data-act]');
    if (!el || !A[el.dataset.act] || el.disabled) return;
    ev.preventDefault(); A[el.dataset.act](el);
  });
  document.addEventListener('change', (ev) => {
    const el = ev.target; const c = UI.correct; if (!el.dataset.ch || !c) return;
    const i = Number(el.dataset.i), e = c.events[i];
    if (el.dataset.ch === 'cType') { e.type = el.value; if (e.type !== 'goal') e.assist_id = 0; }
    if (el.dataset.ch === 'cTeam') { e.team = el.value; }
    if (el.dataset.ch === 'cPlayer') e.player_id = Number(el.value);
    if (el.dataset.ch === 'cAssist') e.assist_id = Number(el.value);
    if (el.dataset.ch === 'cPen') c.pen = el.value;
    if (el.dataset.ch !== 'cReason') render();
  });
  document.addEventListener('input', (ev) => { if (ev.target.dataset.ch === 'cReason' && UI.correct) UI.correct.reason = ev.target.value; });

  // ---------- ekspor gambar ----------
  const exHead = (right) => `<div style="display:flex;justify-content:space-between;align-items:center"><div style="display:flex;align-items:center;gap:14px"><img src="/logo.png" style="width:64px;height:64px;object-fit:contain" alt=""><span class="d" style="font-weight:800;font-size:28px">FC Sombong</span></div><span style="background:#F2F3F1;border-radius:999px;padding:10px 18px;font-size:22px;font-weight:600">${esc(right)}</span></div>`;
  const exFoot = '<div style="margin-top:36px;padding-top:22px;border-top:2px solid #F0F1F2;display:flex;justify-content:space-between;font-size:20px;color:#5B6470"><span>Poin: menang 3 · seri + menang penalti 2 · kalah penalti 1</span><b style="color:#0E1116">' + esc(location.host) + '</b></div>';
  function exStandings(rows) {
    return `<div style="margin-top:24px">${rows.map((r, i) => `<div style="display:grid;grid-template-columns:56px minmax(0,1fr) 72px 72px 72px 80px 96px;padding:14px 8px;border-top:2px solid #F0F1F2;font-size:30px;align-items:center"><span style="font-weight:700;color:#5B6470">${r.rank}</span><span style="display:flex;flex-direction:column;gap:6px"><span style="display:flex;align-items:center;gap:12px;flex-wrap:wrap"><b>${esc(r.team)}</b><span style="display:inline-flex;gap:6px">${(r.form || []).map((x) => `<span style="width:32px;height:32px;border-radius:16px;display:inline-flex;align-items:center;justify-content:center;font-size:16px;font-weight:800;color:#fff;${x === 'M' ? 'background:#1E8E3E' : x === 'S' ? 'background:#9AA1AA' : x === 'L' ? 'background:#C8102E' : 'border:3px solid #C9CED4;box-sizing:border-box'}">${x}</span>`).join('')}</span></span>${i === rows.length - 1 ? '<span style="align-self:flex-start;font-size:18px;color:#9B0C24;background:#FCE8EB;border-radius:999px;padding:4px 10px;font-weight:700">Dasar klasemen</span>' : ''}</span><span style="text-align:right">${r.w}</span><span style="text-align:right">${r.pw + r.pl}</span><span style="text-align:right">${r.l}</span><span style="text-align:right">${r.gd > 0 ? '+' : ''}${r.gd}</span><b style="text-align:right">${r.pts}</b></div>`).join('')}
<div style="display:grid;grid-template-columns:56px minmax(0,1fr) 72px 72px 72px 80px 96px;padding:8px;font-size:18px;color:#5B6470;font-weight:700"><span></span><span></span><span style="text-align:right">M</span><span style="text-align:right">S</span><span style="text-align:right">K</span><span style="text-align:right">SG</span><span style="text-align:right">Poin</span></div>
<div style="margin-top:6px;font-size:20px;color:#5B6470">Bulatan: <b style="color:#1E8E3E">M</b> menang · <b style="color:#5B6470">S</b> seri · <b style="color:#C8102E">L</b> kalah (4 match tiap tim)</div></div>`;
  }
  function exMatch(m) {
    const side = (team, right) => {
      const list = m.events.filter((e) => (e.type === 'goal' && e.team === team) || (e.type === 'og' && e.team !== team));
      const cards = m.events.filter((e) => e.type === 'card' && e.team === team);
      const items = list.map((e) => `<div style="display:flex;flex-direction:column"><span style="font-size:26px;font-weight:700">${esc(e.player)}</span><span style="font-size:20px;color:#5B6470">${e.type === 'og' ? 'own goal' : e.assist ? 'assist ' + esc(e.assist) : ''}</span></div>`);
      cards.forEach((e) => items.push(`<div style="font-size:22px"><span style="background:#FFF6D6;color:#5C4600;border-radius:999px;padding:3px 10px;font-weight:700">Kartu kuning</span> ${esc(e.player)}</div>`));
      return `<div style="display:flex;flex-direction:column;gap:10px;${right ? 'text-align:right;align-items:flex-end' : ''}">${items.join('') || '<span style="font-size:26px;color:#9AA1AA">—</span>'}</div>`;
    };
    return `<div style="background:#F5F6F4;border-radius:24px;padding:22px 28px 24px;display:flex;flex-direction:column;gap:14px">
<div style="font-size:18px;font-weight:700;color:#5B6470">MATCH ${m.no}${m.pen_winner ? ' · seri, menang penalti ' + esc(m.pen_winner) : ''}</div>
<div style="display:grid;grid-template-columns:minmax(0,1fr) 200px minmax(0,1fr);align-items:center"><span class="d" style="font-size:34px;font-weight:${m.h > m.a ? 800 : 700}">${esc(m.home)}</span><span class="d" style="text-align:center;font-size:52px;font-weight:800">${m.h}–${m.a}</span><span class="d" style="text-align:right;font-size:34px;font-weight:${m.a > m.h ? 800 : 700}">${esc(m.away)}</span></div>
<div style="display:grid;grid-template-columns:minmax(0,1fr) 2px minmax(0,1fr);column-gap:24px;border-top:2px solid #E6E8EB;padding-top:14px">${side(m.home)}<div style="background:#D9DCE0"></div>${side(m.away, true)}</div></div>`;
  }
  function exHtml(kind, x) {
    if (kind === 'rekor') {
      const R = S.records;
      const row = (t, v, sub) => `<div style="display:flex;justify-content:space-between;gap:20px;padding:22px 0;border-top:2px solid #F0F1F2;align-items:center"><div><div style="font-size:20px;font-weight:700;letter-spacing:.06em;color:#C8102E">${t}</div><div style="font-size:22px;color:#5B6470;margin-top:4px">${sub || ''}</div></div><div class="d" style="font-size:38px;font-weight:800;text-align:right">${v}</div></div>`;
      const mt = (m) => m ? `${esc(m.home)} ${m.h}–${m.a} ${esc(m.away)}` : '–';
      return `<div class="ex">${exHead('Musim ' + S.season)}
<h1 class="d" style="margin:44px 0 0;font-size:84px;font-weight:800;line-height:1">Rekor musim</h1>
<div style="margin:14px 0 24px;font-size:26px;color:#4A525C">${R.matchdays} matchday · ${R.matches} match</div>
${row('KEMENANGAN TERBESAR', mt(R.bigWin), R.bigWin ? esc(fmtDate(R.bigWin.date)) : '')}
${row('MATCH PALING BANYAK GOL', mt(R.goalFest), R.goalFest ? (R.goalFest.h + R.goalFest.a) + ' gol · ' + esc(fmtDate(R.goalFest.date)) : '')}
${row('JUARA BERUNTUN', R.champStreak ? esc(R.champStreak.team) + ' ' + R.champStreak.n + '×' : '–', 'matchday berturut-turut')}
${row('MENANG BERUNTUN', R.winRun ? esc(R.winRun.team) + ' ' + R.winRun.n : '–', 'match')}
${row('TAK TERKALAHKAN', R.unbeaten ? esc(R.unbeaten.team) + ' ' + R.unbeaten.n : '–', 'match berturut-turut')}
${row('POIN 1 MATCHDAY', R.mostPts ? esc(R.mostPts.team) + ' ' + R.mostPts.pts : '–', R.mostPts ? esc(fmtDate(R.mostPts.date)) : '')}
${row('GOL 1 PEMAIN, 1 MALAM', R.mdTop ? esc(R.mdTop.name) + ' ' + R.mdTop.goals : '–', R.mdTop ? esc(fmtDate(R.mdTop.date)) : '')}
${row('HAT-TRICK', R.hatTricks.length + '×', R.hatTricks.slice(0, 3).map((h) => esc(h.name)).join(', '))}
<div style="margin-top:28px;padding-top:22px;border-top:2px solid #F0F1F2;display:flex;justify-content:flex-end;font-size:20px"><b>${esc(location.host)}</b></div></div>`;
    }
    if (kind === 'kartu') {
      const p = player(x), pr = S.profiles[x];
      const team = p.home_team || '';
      const clr = { 'Team A': '#C8102E', 'Team B': '#0E1116', 'Team C': '#2B6CB0' }[team] || '#0E1116';
      const ini = p.name.replace(/[^A-Za-z ]/g, '').split(' ').filter(Boolean).map((w) => w[0]).join('').slice(0, 2).toUpperCase();
      const stats = [[pr.goals, 'Gol'], [pr.assists, 'Assist'], [pr.played, 'Match']].concat(p.position === 'kiper' ? [[pr.cleanSheets, 'Clean sheet']] : [[pr.goals + pr.assists, 'G + A']]);
      const badges = [pr.productive ? '⭐ Terproduktif ' + pr.productive + '×' : '', pr.hatTricks ? pr.hatTricks + ' hat-trick' : '', pr.hot ? '🔥 On Fire' : '', pr.winRate != null ? 'Win rate ' + pr.winRate + '%' : ''].filter(Boolean);
      return `<div class="ex" style="padding:0;overflow:hidden">
<div style="background:linear-gradient(160deg,${clr} 0%,#0E1116 75%);color:#fff;padding:56px 64px 64px;position:relative">
<div style="display:flex;justify-content:space-between;align-items:center"><div style="display:flex;align-items:center;gap:14px"><img src="/logo.png" style="width:72px;height:72px;object-fit:contain" alt=""><span class="d" style="font-weight:800;font-size:28px">FC Sombong</span></div><span style="font-size:24px;font-weight:700;color:#FFD66B">MUSIM ${S.season}</span></div>
<div style="margin-top:56px;display:flex;align-items:center;gap:36px"><div style="width:220px;height:220px;border-radius:110px;background:rgba(255,255,255,.12);border:6px solid #FFD66B;display:flex;align-items:center;justify-content:center;font-family:Display;font-weight:800;font-size:96px">${esc(ini)}</div>
<div><div class="d" style="font-size:${p.name.length > 12 ? 64 : 84}px;font-weight:800;line-height:1">${esc(p.name)}${p.captain ? ' <span style="background:#FFD66B;color:#0E1116;border-radius:12px;padding:0 14px;font-size:48px">C</span>' : ''}</div>
<div style="margin-top:14px;font-size:30px;color:#E6E8EB">${esc(team || 'Pensiun')}${p.position === 'kiper' ? ' · Kiper' : ''}</div></div></div></div>
<div style="padding:48px 64px 56px"><div style="display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:16px">${stats.map(([v, l]) => `<div style="background:#F2F3F1;border-radius:24px;padding:28px 10px;text-align:center"><div class="d" style="font-size:80px;font-weight:800;line-height:1">${v}</div><div style="font-size:22px;margin-top:8px;color:#4A525C">${l}</div></div>`).join('')}</div>
${badges.length ? `<div style="margin-top:28px;display:flex;flex-wrap:wrap;gap:12px">${badges.map((b) => `<span style="border:2px solid #E6E8EB;border-radius:999px;padding:10px 22px;font-size:24px;font-weight:700">${esc(b)}</span>`).join('')}</div>` : ''}
<div style="margin-top:36px;padding-top:22px;border-top:2px solid #F0F1F2;display:flex;justify-content:space-between;font-size:20px;color:#5B6470"><span>Statistik musim ${S.season}</span><b style="color:#0E1116">${esc(location.host)}</b></div></div></div>`;
    }
    if (kind === 'prod') {
      const list = S.leaders.monthlyProductive[x] || [];
      const mds = S.matchdays.filter((d) => d.status === 'selesai' && d.date.slice(0, 7) === x);
      return `<div class="ex">${exHead(monthName(x))}
<div style="margin-top:60px;font-size:28px;font-weight:700;letter-spacing:.08em;color:#C8102E">PEMAIN TERPRODUKTIF</div>
<h1 class="d" style="margin:10px 0 0;font-size:${list.length > 1 ? 80 : 110}px;font-weight:800;line-height:1.02">${list.map((p) => esc(p.name)).join('<br>&amp; ')}</h1>
<div style="margin-top:14px;font-size:30px;color:#4A525C">${esc([...new Set(list.map((p) => p.team))].join(' · '))} · ${monthName(x)}</div>
<div style="margin-top:48px;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:18px">${[[list[0].goals, 'Gol'], [list[0].assists, 'Assist'], [list[0].n, 'Gol + assist']].map(([v, l]) => `<div style="background:${l === 'Gol + assist' ? '#C8102E' : '#F2F3F1'};color:${l === 'Gol + assist' ? '#fff' : '#0E1116'};border-radius:28px;padding:34px 20px;text-align:center"><div class="d" style="font-size:96px;font-weight:800;line-height:1">${v}</div><div style="font-size:26px;margin-top:8px">${l}</div></div>`).join('')}</div>
<div style="margin-top:36px;font-size:24px;color:#4A525C">Dihitung otomatis dari ${mds.length} matchday: gol + assist terbanyak sebulan. Seri → gol lebih banyak → tim yang paling sering juara.</div>
<div style="margin-top:36px;padding-top:22px;border-top:2px solid #F0F1F2;display:flex;justify-content:flex-end;font-size:20px"><b>${esc(location.host)}</b></div></div>`;
    }
    if (kind === 'periode') {
      const rows = periodTable(x.mds), ms = x.mds.flatMap((d) => d.matches.filter((m) => m.status === 'selesai'));
      const goals = ms.reduce((t, m) => t + m.h + m.a, 0);
      return `<div class="ex">${exHead('Musim ' + (S.season || ''))}
<h1 class="d" style="margin:44px 0 0;font-size:76px;font-weight:800;line-height:1">${esc(x.title)}</h1>
<div style="margin-top:14px;font-size:26px;color:#4A525C">${x.mds.length} matchday · ${ms.length} match · ${goals} gol</div>
<div style="margin-top:32px;background:#C8102E;color:#fff;border-radius:28px;padding:28px 36px;display:flex;align-items:center;justify-content:space-between"><div><div style="font-size:22px;font-weight:700;color:#FFE3E7;letter-spacing:.06em">MEMIMPIN KLASEMEN</div><div class="d" style="font-weight:800;font-size:64px;line-height:1.05">${esc(rows[0].team)}</div><div style="font-size:22px;color:#FFE3E7">${rows[0].titles}× juara matchday</div></div><div style="text-align:right"><div class="d" style="font-weight:800;font-size:72px;line-height:1">${rows[0].pts}</div><div style="font-size:22px;color:#FFE3E7">poin</div></div></div>
${exStandings(rows)}
<div style="margin-top:14px;font-size:22px;color:#4A525C">Juara matchday: ${rows.map((r) => esc(r.team) + ' ' + r.titles + '×').join(' · ')}</div>${exFoot}</div>`;
    }
    if (kind === 'klasemen' || kind === 'rekap') {
      const d = x, done = d.matches.filter((m) => m.status === 'selesai');
      const goals = done.reduce((s, m) => s + m.h + m.a, 0), assists = done.reduce((s, m) => s + m.events.filter((e) => e.assist_id).length, 0);
      const champ = d.champion || d.standings[0].team;
      let html = `<div class="ex">${exHead(fmtDate(d.date, true))}
<h1 class="d" style="margin:44px 0 0;font-size:76px;font-weight:800;line-height:1">${kind === 'rekap' ? 'Rekap matchday' : 'Klasemen matchday'}</h1>
<div style="margin-top:14px;font-size:26px;color:#4A525C">${done.length} match · ${goals} gol · ${assists} assist tercatat${d.status !== 'selesai' ? ' · sementara' : ''}</div>${mdInfo(d) ? `<div style="margin-top:6px;font-size:24px;color:#4A525C">${mdInfo(d)}</div>` : ''}
<div style="margin-top:32px;background:#C8102E;color:#fff;border-radius:28px;padding:28px 36px;display:flex;align-items:center;justify-content:space-between"><div><div style="font-size:22px;font-weight:700;color:#FFE3E7;letter-spacing:.06em">${d.status === 'selesai' ? 'JUARA MATCHDAY' : 'MEMIMPIN SEMENTARA'}</div><div class="d" style="font-weight:800;font-size:64px;line-height:1.05">${esc(champ)}</div></div><div style="text-align:right"><div class="d" style="font-weight:800;font-size:72px;line-height:1">${d.standings[0].pts}</div><div style="font-size:22px;color:#FFE3E7">poin</div></div></div>
${exStandings(d.standings)}`;
      if (kind === 'rekap') {
        html += `<h2 class="d" style="margin:36px 0 16px;font-size:40px;font-weight:800">Hasil pertandingan</h2><div style="display:flex;flex-direction:column;gap:16px">${done.map(exMatch).join('')}</div>`;
        const y = done.flatMap((m) => m.events.filter((e) => e.type === 'card')).length, og = done.flatMap((m) => m.events.filter((e) => e.type === 'og')).length;
        html += `<div style="margin-top:16px;display:grid;grid-template-columns:1fr 1fr;gap:16px;font-size:24px"><div style="border:2px solid #F0F1F2;border-radius:18px;padding:18px 24px;display:flex;justify-content:space-between"><b>Kartu kuning</b><span style="color:#5B6470">${y || 'Tidak ada'}</span></div><div style="border:2px solid #F0F1F2;border-radius:18px;padding:18px 24px;display:flex;justify-content:space-between"><b>Own goal</b><span style="color:#5B6470">${og || 'Tidak ada'}</span></div></div>`;
        const csn = [...new Set(done.flatMap((m) => (m.cleanSheets || []).map((k) => k.name)))];
        if (d.productive.length || csn.length) html += `<div style="margin-top:16px;display:flex;flex-direction:column;gap:12px;font-size:26px">${d.productive.length ? `<div style="background:#FFF6D6;border-radius:18px;padding:18px 24px"><b>⭐ Pemain Terproduktif:</b> ${d.productive.map((p) => esc(p.name) + ' (' + p.goals + ' gol + ' + p.assists + ' assist)').join(' &amp; ')}</div>` : ''}${csn.length ? `<div style="border:2px solid #F0F1F2;border-radius:18px;padding:18px 24px"><b>🧤 Clean sheet:</b> ${csn.map(esc).join(', ')}</div>` : ''}</div>`;
        if (d.milestones.length) html += `<h2 class="d" style="margin:36px 0 12px;font-size:40px;font-weight:800">Milestone malam ini</h2>${d.milestones.map((m) => `<div style="display:flex;gap:18px;align-items:center;font-size:26px;margin-top:10px"><span style="width:52px;height:52px;flex:none;border-radius:26px;background:#FCE8EB;color:#C8102E;display:flex;align-items:center;justify-content:center;font-weight:800">★</span>${esc(m.text)}</div>`).join('')}`;
      }
      return html + exFoot + '</div>';
    }
    if (kind === 'tim') {
      const d = x, lu = lineupOf(d);
      const col = (t) => `<div style="background:#F5F6F4;border-radius:24px;padding:24px"><div class="d" style="font-size:36px;font-weight:800;margin-bottom:12px">${esc(t)}</div>${S.players.filter((p) => lu[p.id] === t).sort((a, b) => a.name.localeCompare(b.name)).map((p) => `<div style="font-size:24px;padding:6px 0;border-top:1px solid #E6E8EB">${esc(p.name)}${p.captain ? ' <span style="display:inline-flex;align-items:center;justify-content:center;width:30px;height:30px;border-radius:15px;background:#F5C400;color:#3D2E00;font-size:16px;font-weight:800;vertical-align:middle">C</span>' : ''}${p.home_team && p.home_team !== t ? ` <span style="font-size:16px;color:#9B0C24;background:#FCE8EB;border-radius:999px;padding:2px 8px">dari ${esc(p.home_team)}</span>` : ''}</div>`).join('')}</div>`;
      return `<div class="ex">${exHead(fmtDate(d.date, true))}<h1 class="d" style="margin:44px 0 0;font-size:76px;font-weight:800;line-height:1">Susunan tim</h1><div style="margin-top:14px;font-size:26px;color:#4A525C">${mdInfo(d) || 'Jam &amp; lapangan menyusul'}</div><div style="margin-top:32px;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px;align-items:start">${TEAMS.map(col).join('')}</div>${exFoot}</div>`;
    }
    if (kind === 'tunda') {
      const d = x;
      return `<div class="ex" style="padding:0"><div style="background:#0E1116;color:#fff;padding:64px 72px 56px">${exHead('PENGUMUMAN RESMI').replace('background:#F2F3F1', 'background:#fff;color:#0E1116')}<div style="margin-top:120px;font-size:28px;font-weight:600;color:#FFE3E7">${esc(d.postpone_reason || 'Karena hujan')}</div><h1 class="d" style="margin:12px 0 0;font-size:120px;font-weight:800;line-height:.95">Matchday<br>ditunda</h1></div>
<div style="padding:56px 72px 64px"><div style="display:grid;grid-template-columns:1fr 1fr;gap:24px"><div style="background:#F5F6F4;border-radius:28px;padding:32px 36px"><div style="font-size:22px;font-weight:700;color:#5B6470">JADWAL SEMULA</div><div class="d" style="margin-top:14px;font-size:44px;font-weight:800;color:#5B6470;text-decoration:line-through">${esc(fmtDate(d.postponed_from, true))}</div></div>
<div style="background:#C8102E;color:#fff;border-radius:28px;padding:32px 36px"><div style="font-size:22px;font-weight:700;color:#FFE3E7">JADWAL BARU</div><div class="d" style="margin-top:14px;font-size:44px;font-weight:800">${d.status === 'ditunda' ? 'Menyusul' : esc(fmtDate(d.date, true))}</div></div></div>
<div style="margin-top:32px;font-size:30px;line-height:1.8">Kick-off <b>${esc(d.time_text || 'menyusul')}</b><br><b>${esc(d.venue || 'Lapangan menyusul')}</b>${d.referee ? '<br>Wasit: <b>' + esc(d.referee) + '</b>' : ''}<br>Susunan tim tetap sama seperti yang sudah dibagikan</div>
<div style="margin-top:36px;padding-top:22px;border-top:2px solid #F0F1F2;display:flex;justify-content:space-between;font-size:22px;color:#5B6470"><span>Diumumkan oleh admin FC Sombong</span><b style="color:#0E1116">${esc(location.host)}</b></div></div></div>`;
    }
    if (kind === 'leader') {
      const meta = { goals: ['Top skor', 'gol'], assists: ['Top assist', 'assist'], yellows: ['Kartu kuning', 'kartu'], ownGoals: ['Own goal', 'OG'], productive: ['Pemain Terproduktif', '×'], cleanSheets: ['Clean sheet kiper', 'CS'] }[x];
      const list = S.leaders[x].slice(0, 10);
      return `<div class="ex">${exHead('Musim ' + S.season)}<h1 class="d" style="margin:48px 0 0;font-size:76px;font-weight:800;line-height:1">${meta[0]}</h1><div style="margin-top:14px;font-size:26px;color:#4A525C">Akumulasi Musim ${S.season}</div>
<div style="margin-top:32px;background:#C8102E;color:#fff;border-radius:28px;padding:30px 36px;display:flex;align-items:center;gap:28px"><div class="d" style="width:96px;height:96px;border-radius:48px;background:#fff;color:#0E1116;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:44px">1</div><div class="d" style="flex:1;font-weight:800;font-size:58px">${esc(list[0].name)}</div><div style="text-align:right"><div class="d" style="font-weight:800;font-size:80px;line-height:1">${list[0].n}</div><div style="font-size:22px;color:#FFE3E7">${meta[1]}</div></div></div>
<div style="margin-top:20px">${list.slice(1).map((r, i) => `<div style="display:grid;grid-template-columns:64px minmax(0,1fr) 96px;padding:16px 8px;border-bottom:2px solid #F0F1F2;font-size:30px;align-items:center"><span style="font-weight:700;color:#5B6470">${i + 2}</span><span style="font-weight:600">${esc(r.name)}</span><b style="text-align:right">${r.n}</b></div>`).join('')}</div>
<div style="margin-top:36px;padding-top:22px;border-top:2px solid #F0F1F2;display:flex;justify-content:flex-end;font-size:20px"><b>${esc(location.host)}</b></div></div>`;
    }
    return '';
  }
  async function exportImg(kind, x) {
    const stage = document.getElementById('stage');
    stage.innerHTML = exHtml(kind, x);
    toast('Membuat gambar…');
    try {
      await document.fonts.ready;
      await Promise.all([...stage.querySelectorAll('img')].map((i) => (i.complete ? 0 : new Promise((r) => { i.onload = i.onerror = r; }))));
      const node = stage.firstElementChild;
      const blob = await window.htmlToImage.toBlob(node, { pixelRatio: 1, backgroundColor: '#ffffff', width: 1080, height: node.scrollHeight });
      const name = 'fc-sombong-' + kind + '-' + (x && x.date ? x.date : S.season) + '.png';
      const file = new File([blob], name, { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: 'FC Sombong' }).catch(() => {});
      } else {
        const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      }
    } catch (e) { console.error(e); toast('Gagal membuat gambar. Coba lagi.'); }
    stage.innerHTML = '';
  }

  // ---------- mulai ----------
  window.addEventListener('hashchange', () => { if (!location.hash.startsWith('#/m/')) UI.correct = null; window.scrollTo(0, 0); render(); });
  (async function start() {
    try { await refresh(); } catch (e) { $app.innerHTML = '<div class="empty">Gagal memuat data. Periksa koneksi lalu muat ulang.</div>'; return; }
    try { UI.setupNeeded = (await api('GET', '/api/setup')).needed; } catch (e) { /* abaikan */ }
    render();
    // pembaruan otomatis untuk penonton (tidak saat admin sedang mengetik/koreksi)
    setInterval(async () => {
      if (document.hidden || UI.correct || /\/(tim|live|tunda)$|#\/admin/.test(location.hash)) return;
      try { await refresh(); render(); } catch (e) { /* abaikan */ }
    }, 20000);
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
  })();
})();
