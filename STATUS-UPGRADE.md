# Status Upgrade Langkah 1 — Suara

## Ditambahkan

- Efek bunyi Web Audio API tanpa file audio atau dependensi baru untuk klik tombol, jawaban benar, jawaban salah yang lembut, fanfare selesai game, dan detak timer yang siap dipakai oleh mode lomba waktu.
- `speechSynthesis` bahasa Indonesia dengan rate 0.9 untuk pujian, penyemangat, dan pembacaan soal pada mode Bermain. Ucapan sebelumnya dibatalkan sebelum ucapan baru.
- Tombol mute `#mute-btn` di header dengan ikon speaker hidup/bisu. Pilihan tersimpan global di `localStorage` dengan key `jarimatika-muted`.
- Cache service worker dinaikkan dari `jarimatika-v3` ke `jarimatika-v4`.

## Cara mengetes

1. Buka aplikasi, pastikan halaman pertama tidak mengucapkan apa pun.
2. Klik tombol **Mulai belajar** lalu klik beberapa tombol tutorial. Blip terdengar setelah interaksi pertama.
3. Buka **Belajar perkalian**, klik jawaban salah lalu benar. Dengarkan nada lembut, nada naik, dan ucapan Indonesia bila perangkat menyediakan suara `id-ID`.
4. Buka **Bermain**. Soal dibacakan setelah masuk ke mode tersebut. Jawab 10 soal untuk mendengar fanfare selesai dan melihat bintang.
5. Klik ikon speaker di header. SFX dan ucapan harus berhenti, lalu pilihan tetap sama setelah halaman dimuat ulang.
6. Buka **Bentuk Angka**, periksa jawaban salah dan benar untuk menguji bunyi umpan balik.

## Validasi

- `node --check app.js` lulus.
- `git diff --check` lulus.
- Tidak ada file audio, CDN, atau dependensi baru.
