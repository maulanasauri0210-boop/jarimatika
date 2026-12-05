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

## Status Upgrade Langkah 2 — Dua mini-game

### Ditambahkan

- Menu beranda sekarang memiliki **Lomba Waktu** (`data-screen="race"`) dan **Tebak Jari** (`data-screen="tebak"`).
- Lomba Waktu menjalankan 60 detik soal perkalian dari faktor level aktif, skor berjalan, kombo, bintang bonus setiap tiga jawaban benar beruntun, detak 10 detik terakhir, dan ringkasan akhir. Timer dibersihkan saat waktu habis atau saat keluar layar.
- Tebak Jari menjalankan 10 ronde. Ronde 1–5 memakai angka 1–10 dengan satu tangan, ronde 6–10 memakai angka 11–20 dengan dua tangan besar dari renderer tangan yang sudah ada. Jawaban benar memberi bintang dan layar akhir menyediakan Main lagi serta Ke beranda.
- Kedua game memakai SFX dan suara bahasa Indonesia dari langkah 1.

### Cara mengetes

1. Buka beranda, klik **Lomba Waktu**. Pastikan timer mulai dari 60, soal perkalian dan skor tampil, jawaban benar menaikkan kombo, dan jawaban salah mereset kombo tanpa mengurangi skor.
2. Tetap di Lomba Waktu sampai 10 detik terakhir untuk mendengar detak, atau klik kembali lalu masuk lagi untuk memastikan timer lama berhenti. Tunggu sampai 0 untuk melihat skor, soal benar, kombo terbaik, dan bintang, lalu uji **Main lagi** serta **Ke beranda**.
3. Buka beranda, klik **Tebak Jari**. Pastikan ronde 1–5 menampilkan satu tangan besar dengan pilihan 1–10, lalu ronde 6–10 menampilkan dua tangan dengan pilihan 11–20. Uji jawaban salah, benar, bintang, dan tombol pada layar akhir.

### Validasi

- `node --check app.js` lulus.
- `git diff --check` lulus.
- Tidak ada file gambar/audio, CDN, atau dependensi baru.

## Status Upgrade Langkah 7 — Ringkasan orang tua per anak + reset progres

### Ditambahkan

- Layar **Untuk orang tua** sekarang menampilkan kartu ringkasan untuk setiap profil, berisi nama, rekor bintang, soal selesai, benar percobaan pertama, materi perlu diulang, serta jumlah dan nama lencana.
- Setiap profil memiliki input nama dan tombol **Simpan**. Nama tersimpan di `jarimatika-profiles` dan langsung tampil di beranda.
- Setiap profil memiliki tombol **Reset progres** dengan `confirm()`. Reset hanya menghapus bintang, level, lencana, tanggal main, level selesai, dan sesi terakhir milik profil tersebut.
- Catatan privasi tetap ditampilkan dan elemen `#parent-summary` tetap digunakan.

### Cara mengetes

1. Dari beranda, klik **Untuk orang tua**. Pastikan kartu **Kakak** dan **Adik** menampilkan ringkasan masing-masing.
2. Ubah nama pada salah satu input, klik **Simpan**, lalu kembali ke beranda. Pastikan nama baru tampil dan profil lain tetap sama.
3. Pada satu profil, selesaikan beberapa soal atau game agar bintang, sesi, dan lencana terisi. Buka lagi **Untuk orang tua** untuk melihat nilainya.
4. Klik **Reset progres** pada profil tersebut dan pilih **OK**. Pastikan hanya profil itu yang kembali ke nol dan lencananya menjadi **Belum ada**. Ganti ke profil lain untuk memastikan progresnya tetap ada.
5. Pilih **Batal** pada konfirmasi reset. Pastikan progres tidak berubah.

### Validasi

- `node --check app.js` lulus.
- `git diff --check` lulus.
- Tidak ada file gambar/audio, CDN, atau dependensi baru.

## Status Upgrade Langkah 4 — Profil per anak

### Ditambahkan

- Dua profil bawaan, **Kakak** dan **Adik**, dengan tombol kecil di beranda. Profil aktif menampilkan nama dan rekor bintangnya.
- Progres level, level terbuka, rekor bintang, dan sesi terakhir memakai namespace profil melalui `getProfileKey()` dan `getActiveProfile()`.
- Migrasi satu kali dari key progres lama ke profil `kakak`, dengan penanda `jarimatika-migrated-profiles`.
- Fungsi `renameProfile(id, nama)` serta input nama profil pada layar orang tua.

### Cara mengetes

1. Buka beranda dan pastikan **Kakak** aktif dengan jumlah bintang di sebelah namanya.
2. Klik tombol **Adik**. Nama aktif dan bintang berubah tanpa menghapus progres Kakak.
3. Masuk ke **Belajar perkalian**, pilih level atau selesaikan soal, kembali ke beranda, lalu ganti profil dan pastikan level/progresnya terpisah.
4. Buka **Untuk orang tua**, ubah nama salah satu profil, tekan Enter atau pindah fokus, lalu kembali ke beranda untuk melihat nama baru.
5. Untuk menguji migrasi, hapus `jarimatika-migrated-profiles`, isi key lama `jarimatika-stars` atau `jarimatika-level`, muat ulang, dan pastikan nilainya muncul pada Kakak lalu key lama dihapus.

### Validasi

- `node --check app.js` lulus.
- `git diff --check` lulus.
- Tidak ada file gambar/audio, CDN, atau dependensi baru.

## Status Upgrade Langkah 3 — Mode Berhitung

### Ditambahkan

- Menu beranda memiliki tombol **Berhitung** (`data-screen="berhitung"`).
- Mode ini menjalankan 10 soal tambah dan kurang dengan hasil 1–20, empat pilihan jawaban besar, dan visual satu atau dua tangan dari renderer jari yang sudah ada.
- Jawaban benar memberi bintang, jawaban salah memberi bunyi dan kesempatan mencoba lagi, lalu layar akhir menampilkan jumlah bintang dan pujian. Soal, pujian, dan hasil akhir dibacakan dengan suara Indonesia dari langkah 1.
- Pengurangan memakai hasil minimum 1 agar anak usia 5 tahun berlatih operasi yang menghasilkan bilangan positif dan tidak perlu menafsirkan hasil kosong atau nol pada tahap awal.

### Cara mengetes

1. Buka beranda lalu klik **Berhitung**.
2. Pastikan soal menampilkan tanda tambah atau kurang, visual jari besar untuk kedua bilangan, dan empat pilihan jawaban.
3. Klik jawaban salah untuk menguji bunyi salah dan pesan coba lagi. Klik jawaban benar untuk menguji bunyi benar, bintang, suara pujian, dan perpindahan soal.
4. Selesaikan 10 soal untuk melihat bintang penuh atau kosong, pujian, tombol **Main lagi**, dan tombol **Ke beranda**. Uji juga tombol mute.

### Validasi

- `node --check app.js` lulus.
- `git diff --check` lulus.
- Tidak ada file gambar/audio, CDN, atau dependensi baru.

## Status Upgrade Langkah 5 — Lencana / Stiker (Koleksiku)

### Ditambahkan

- Menu beranda **Koleksiku** dan layar grid lima lencana per profil. Lencana yang didapat berwarna, sedangkan lencana terkunci berwarna abu-abu dengan syaratnya.
- Penyimpanan lencana, tanggal bermain, dan level perkalian selesai memakai namespace profil langkah 4.
- Banner `Lencana baru: <nama>!` saat lencana baru didapat.
- Pelacakan streak jawaban benar, jumlah jawaban salah pada Bermain, empat level selesai, tanggal bermain, dan bintang dari game-game yang selesai.

### Cara mengetes

1. **Bintang Pertama** — pilih **Bermain**, jawab satu soal dengan benar, selesaikan 10 soal, lalu buka **Koleksiku**.
2. **10 Benar Beruntun** — pilih **Bermain**, jawab semua 10 soal benar tanpa salah, lalu buka **Koleksiku**.
3. **Master Perkalian** — pilih **Bermain**, jawab semua 10 soal benar tanpa pernah memilih jawaban salah, lalu buka **Koleksiku**.
4. **Rajin 3 Hari** — mulai salah satu permainan pada tiga tanggal kalender berbeda pada profil yang sama, lalu buka **Koleksiku**.
5. **Penakluk Level** — buka **Belajar perkalian**, selesaikan satu soal pada Level 1, lanjutkan sampai Level 4, lalu buka **Koleksiku**.
6. Ganti profil dari beranda dan pastikan lencana, tanggal, serta level selesai setiap profil terpisah. Muat ulang aplikasi untuk menguji pemeriksaan lencana saat dibuka.

### Validasi

- `node --check app.js` lulus.
- `git diff --check` lulus.
- Tidak ada file gambar/audio, CDN, atau dependensi baru.

## Status Upgrade Langkah 6 — Reaksi maskot dan confetti

### Ditambahkan

- Area reaksi maskot `.mascot-reaction` pada Bermain, Lomba Waktu, Tebak Jari, Berhitung, Bentuk Angka, dan latihan perkalian. Jawaban benar menampilkan pujian acak dengan emoji ceria, sedangkan jawaban salah menampilkan penyemangat lembut. `speak()` tetap dipanggil pada alur jawaban yang sudah ada.
- Confetti CSS murni sebanyak 40 potong dibuat di DOM dan dihapus otomatis setelah animasi. Confetti muncul saat permainan selesai, lencana baru didapat, latihan membuka level baru, dan ringkasan Bentuk Angka selesai.
- Tidak ada gambar, audio, CDN, atau dependensi baru.

### Cara mengetes

1. Buka **Bermain**, **Lomba Waktu**, **Tebak Jari**, **Berhitung**, **Bentuk Angka**, dan **Belajar perkalian**. Pada tiap mode, klik satu jawaban salah lalu jawaban benar. Pastikan area reaksi menampilkan pesan penyemangat atau pujian beremoji dan suara mengikuti pengaturan mute.
2. Selesaikan **Bermain** sampai 10 soal, atau selesaikan salah satu mini-game sampai layar hasil. Pastikan sekitar 40 potong confetti jatuh lalu hilang otomatis.
3. Dapatkan lencana baru dari kondisi yang sesuai dan buka **Koleksiku**. Pastikan banner lencana dan confetti tampil.
4. Di **Belajar perkalian**, selesaikan soal pada level terbuka terakhir. Pastikan level berikutnya terbuka dan confetti tampil.
5. Uji lebar layar 360px dan 390px. Pastikan tidak ada scroll horizontal.

### Validasi

- `node --check app.js` lulus.
- `git diff --check` lulus.
- Tidak ada file gambar/audio, CDN, atau dependensi baru.
