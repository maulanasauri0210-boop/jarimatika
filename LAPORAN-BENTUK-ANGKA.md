# Laporan Implementasi Bentuk Angka

## Yang dibuat

Mode baru ditambahkan sebagai menu **Bentuk Angka** di beranda. Alurnya memakai tiga tantangan berikut.

1. Bentuk 5 dengan fokus nilai ibu jari.
2. Bentuk 7 dengan gabungan ibu jari dan dua jari lain.
3. Bentuk 12 dengan tangan kiri 10 dan tangan kanan 2.

Setiap tantangan menyediakan area ketuk terpisah untuk lima jari, hitungan langsung, petunjuk berbasis posisi jari, tombol **Periksa**, dan umpan balik nilai jari saat benar. Area ketuk manis dan kelingking memakai path terpisah dari ilustrasi tangan. Jari yang berubah diberi highlight singkat.

## Cara menguji

- Buka `index.html` pada viewport 360px dan 390px.
- Pilih **Bentuk Angka** dari beranda.
- Pada Bentuk 5, buka ibu jari lalu tekan **Periksa**. Pastikan muncul `Ibu jari bernilai 5!`.
- Pada Bentuk 7, buka ibu jari dan telunjuk sehingga nilai 6, lalu tekan **Periksa**. Pastikan hint menyebut buka jari tengah untuk menambah 1. Buka jari tengah dan periksa.
- Pada Bentuk 12, buka telunjuk kiri dan telunjuk serta jari tengah kanan. Pastikan penjelasan menyebut tangan kiri 10 dan tangan kanan 2.
- Ulangi pengujian dengan kesalahan pada satu atau lebih tantangan. Pastikan ringkasan mencantumkan jumlah benar percobaan pertama, nama tantangan yang keliru, dan konsep orang tua yang sesuai.
- Tekan **Coba lagi soal tadi**. Pastikan hanya tantangan yang keliru yang muncul kembali.
- Ketuk manis dan kelingking satu per satu. Pastikan hitungan dan highlight berubah pada jari yang sesuai.

## Verifikasi teknis

- `node --check app.js` berhasil.
- Pemeriksaan git diff memastikan perubahan hanya pada `index.html`, `app.js`, `styles.css`, serta dua dokumen laporan.
- Playwright dan browser headless tidak tersedia secara operasional di environment ini, sehingga screenshot otomatis tidak dapat dibuat dalam workspace. Skenario manual di atas menjadi prosedur verifikasi untuk Muse.
