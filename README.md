# Jarimatika — Belajar Perkalian 6–10 dengan Jari

Web app (PWA) untuk anak usia 4–9 tahun. Tiga tahap: Lihat Jari Dulu
(tutorial), Coba Soal (latihan), Main & Skor (game 10 soal + bintang).
Level 1–4, skor tersimpan lokal, tanpa login/iklan/data pribadi.

## v2 (1 Des 2026)

- Desain modern: gradient lembut, kartu berbayang, transisi layar ~250 ms.
- Tangan SVG interaktif — tiap jari bisa ditekan (klik/sentuh/Enter/Space),
  menekuk dengan animasi ~250 ms, hitungan update live. Dipakai di tutorial,
  latihan, dan game.
- Tangan hero beranda melambai, bintang pop + goyang saat salah,
  `prefers-reduced-motion` dihormati.
- Ikon PWA 192 + 512 px terisi di `manifest.json`, service worker `jarimatika-v2`
  (cache-first, offline penuh).

## Struktur

- `index.html`, `app.js`, `styles.css`, `manifest.json`, `sw.js`
- `icons/icon-192.png`, `icons/icon-512.png`
- `assets/nunito-latin.woff2`

Vanilla HTML/CSS/JS + inline SVG, tanpa framework/CDN — cepat dan offline penuh.
