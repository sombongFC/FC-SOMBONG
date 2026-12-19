# FC Sombong League — Musim 2027

Website liga mini soccer FC Sombong (3 tim, matchday Kamis malam).

- `server.js` — Express API + login admin/superadmin (cookie bertanda tangan, password di-hash)
- `lib/logic.js` — klasemen matchday, tiebreak, statistik musim, profil, head-to-head, milestone
- `lib/store.js` — akses data Supabase (tabel `liga_*`)
- `public/` — aplikasi web (PWA), ekspor gambar untuk WA

## Environment
`SUPABASE_URL`, `SUPABASE_SERVICE_KEY`, `SESSION_SECRET`, `SETUP_TOKEN` (sekali pakai untuk membuat superadmin pertama).

## Coba lokal tanpa database
`npm install && npm run dev` lalu buka http://localhost:3000 (kode setup: `dev`). `node test/flow.js` menguji alur matchday penuh.
