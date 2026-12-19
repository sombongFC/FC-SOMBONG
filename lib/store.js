// FC Sombong League - akses data (Supabase di server, memori untuk tes lokal)
'use strict';

const TABLES = {
  players: 'liga_players', matchdays: 'liga_matchdays', lineups: 'liga_lineups', matches: 'liga_matches',
  events: 'liga_events', users: 'liga_users', audit: 'liga_audit', totals: 'liga_season_totals', teamHistory: 'liga_team_history'
};

function supabaseStore(supabase) {
  const t = (name) => supabase.from(TABLES[name]);
  const ok = ({ data, error }) => { if (error) throw new Error(error.message); return data; };
  const applyWhere = (q, where) => { for (const [k, v] of Object.entries(where || {})) q = q.eq(k, v); return q; };
  return {
    async all(name, where) {
      const out = [];
      for (let from = 0; ; from += 1000) {
        const rows = ok(await applyWhere(t(name).select('*'), where).range(from, from + 999));
        out.push(...rows);
        if (rows.length < 1000) return out;
      }
    },
    async insert(name, rows) { return ok(await t(name).insert(rows).select('*')); },
    async update(name, where, patch) { return ok(await applyWhere(t(name).update(patch), where).select('*')); },
    async remove(name, where) {
      if (!where || !Object.keys(where).length) throw new Error('remove tanpa filter ditolak');
      return ok(await applyWhere(t(name).delete(), where).select('*'));
    }
  };
}

function memoryStore(seed) {
  const data = {}; const seq = {};
  Object.keys(TABLES).forEach((k) => { data[k] = (seed && seed[k] ? seed[k] : []).map((r) => Object.assign({}, r)); seq[k] = data[k].reduce((m, r) => Math.max(m, r.id || 0), 0); });
  const match = (r, where) => Object.entries(where || {}).every(([k, v]) => r[k] === v);
  return {
    data,
    async all(name, where) { return data[name].filter((r) => match(r, where)).map((r) => Object.assign({}, r)); },
    async insert(name, rows) {
      const list = Array.isArray(rows) ? rows : [rows];
      const out = list.map((r) => {
        const row = Object.assign({ created_at: new Date().toISOString() }, r);
        if (!['lineups', 'totals'].includes(name)) row.id = ++seq[name];
        data[name].push(row); return Object.assign({}, row);
      });
      return out;
    },
    async update(name, where, patch) { const out = []; data[name].forEach((r) => { if (match(r, where)) { Object.assign(r, patch); out.push(Object.assign({}, r)); } }); return out; },
    async remove(name, where) {
      if (!where || !Object.keys(where).length) throw new Error('remove tanpa filter ditolak');
      const out = data[name].filter((r) => match(r, where)); data[name] = data[name].filter((r) => !match(r, where)); return out;
    }
  };
}

module.exports = { supabaseStore, memoryStore, TABLES };
