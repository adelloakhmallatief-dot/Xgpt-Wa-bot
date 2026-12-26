<div align="center">

# 🤖 XGPT WhatsApp

**Bot WhatsApp self-hosted yang berjalan langsung di HP Android atau PC Windows. Tanpa VPS, tanpa hosting.**

[![Build](https://github.com/adelloakhmallatief-dot/Xgpt-Wa-bot/actions/workflows/build.yml/badge.svg)](https://github.com/adelloakhmallatief-dot/Xgpt-Wa-bot/actions/workflows/build.yml)
![Android](https://img.shields.io/badge/Android-8.0%2B-3DDC84?logo=android&logoColor=white)
![License](https://img.shields.io/badge/License-MIT-blue)

### [⬇️ Unduh APK](https://github.com/adelloakhmallatief-dot/Xgpt-Wa-bot/releases)

</div>

> [!IMPORTANT]
> Proyek masih tahap awal. Pairing WhatsApp baru ditambahkan dan masih diuji. Gunakan nomor cadangan.

## 📲 Cara pasang

1. Buka [halaman Releases](https://github.com/adelloakhmallatief-dot/Xgpt-Wa-bot/releases).
2. Di bagian **Assets**, ketuk file `.apk`.
3. Buka file yang terunduh, lalu izinkan **Instal dari sumber tidak dikenal** jika diminta.
4. Buka aplikasi dan tekan **START**.
5. Isi nomor WhatsApp, tekan **MINTA KODE PAIRING**. Ulangi untuk nomor lain (maksimal 5).
6. Di WhatsApp: **Perangkat tertaut > Tautkan perangkat > Tautkan dengan nomor telepon**, lalu masukkan kodenya.
7. Kirim `./menu` ke chat mana saja untuk mengetes.

Agar bot tidak dimatikan sistem, nonaktifkan optimasi baterai untuk aplikasi ini.

## 🖥️ Windows (10/11, 64-bit)
1. Di [Releases](https://github.com/adelloakhmallatief-dot/Xgpt-Wa-bot/releases), unduh file `-windows.exe`.
2. Jalankan langsung, tanpa instalasi. Bila muncul SmartScreen (aplikasi belum ditandatangani), pilih **More info > Run anyway**.
3. Tekan **START**, lalu pairing nomor. PC harus tetap menyala.

Mesin bot sama dengan versi Android, dan file cadangannya bisa saling dipakai.

## 💾 Cadangan data
1. Tekan **EKSPOR DATA**, pilih lokasi, lalu buat password (minimal 8 karakter).
2. Di HP baru atau setelah instal ulang, tekan **IMPOR DATA**, pilih file `.xgpt`, masukkan password, lalu **START**.

File cadangan berisi akses ke WhatsApp kamu. Jangan bagikan file atau passwordnya. Jangan jalankan session yang sama di dua HP sekaligus.

## ✨ Fitur

Semua fitur di bawah berstatus **uji coba**: lulus tes otomatis, tetapi belum diuji penuh dengan WhatsApp asli.

| Command | Fungsi |
|---|---|
| `./menu`, `./help`, `./ping`, `./info` | Command dasar |
| `./ai <pesan>` | Tanya AI (OpenRouter) |
| `./brat <kata>` | Stiker teks |
| `./brat` + foto (atau balas foto) | Foto jadi stiker |
| `./toimg` (balas stiker) | Stiker jadi gambar |
| `./antispam on/off` | Hapus spam (5 pesan sama dalam 30 detik) dan keluarkan pelaku |
| `./antikudeta on/off` | Pulihkan admin yang diturunkan tanpa izin |
| `./kuxdeta @admin` | Tambah admin tepercaya (`hapus @admin` untuk mencabut) |
| `./streak kirim/terima/pulihkan/photo` | Streak 🔥 |
| `./streak pengingat` | Atur pengingat (default 20:30 dan 21:30 WIB) |
| `./antilink on/off` | Hapus link dari yang bukan admin |
| `./welcome on/off` | Sapa anggota masuk dan keluar |
| `./welcome set <pesan>` | Pesan sambutan sendiri, bisa pakai `{nama}` dan `{grup}` (`reset` untuk bawaan) |
| `./tagall <pesan>` | Tag semua anggota (admin) |
| `./leaderboard` | Peringkat paling rajin jaga streak |
| `./polling`, `./pilih`, `./dadu`, `./hitung`, `./ingatkan` | Alat dan hiburan |
| `./oadmin on/off` | Mode khusus pemilik |

Salah ketik (misalnya `./bear`) akan dibalas dengan saran command.

### Banyak nomor
- Maksimal 5 nomor. Session, mode pemilik, proteksi grup, dan streak terpisah per nomor.
- Bila beberapa nomor itu ada di grup yang sama, hanya satu yang membalas command orang lain.
- Semakin banyak nomor, semakin besar pemakaian memori dan baterai.

### Aturan streak
- Grup 2–4 anggota: minimal 2 orang aktif per 24 jam. Grup 5 orang atau lebih: minimal 3 orang.
- Jatah pemulihan: 3 di awal, 5 untuk rekor 1–50 hari, lalu bertambah 2 tiap 50 hari.
- Aktivitas saat bot mati tidak terhitung.
- Nama grup otomatis ditambah `🔥N` (dihapus saat streak putus). Bila bot tidak diizinkan mengubah nama grup, angkanya dikirim lewat pesan. Nama anggota grup tidak bisa diubah.
- Chat pribadi: ketik `./streak nama Budi` (khusus pemilik) agar nama kontak menjadi `Budi 🔥N`. Tanpa itu, angkanya dikirim lewat pesan.

### Catatan
- Antispam dan antikudeta butuh bot menjadi admin grup. Antikudeta tidak bisa menjamin pencegahan penuh.
- Untuk `./ai`, isi API key di dashboard. Pemakaian oleh orang lain memakai kuota key kamu; aktifkan `./oadmin` bila perlu.
- Bot menahan HP tetap terjaga saat berjalan, sehingga baterai lebih boros. Tekan **STOP** bila tidak dipakai.

## 🏗️ Arsitektur

```
Dashboard (Kotlin)
      │  Unix socket privat
Foreground service (proses :engine)
      │  JNI
Node.js 24 (nodejs-mobile) ── SQLite
```

| Lokasi | Isi |
|---|---|
| `app/src/main/java/` | Dashboard, service, penyimpanan API key |
| `app/src/main/cpp/` | Jembatan JNI ke Node.js |
| `app/nodejs-project/` | Mesin bot |
| `app/src/test/` | Tes mesin |

## 🛠️ Build

Setiap push menjalankan build lewat GitHub Actions. Rilis baru terbit saat `versionName` di `app/build.gradle.kts` dinaikkan.

Tes mesin (butuh Node.js 22.13 atau lebih baru):

```bash
node app/src/test/engine.test.js
```

## ⚠️ Disclaimer

Proyek ini tidak berafiliasi dengan WhatsApp atau Meta. Koneksi WhatsApp nantinya memakai library tidak resmi (Baileys), sehingga nomor berisiko diblokir. Gunakan nomor cadangan dan jangan dipakai untuk spam.

## 📄 Lisensi

[MIT](LICENSE) © 2026 XCoder. Komponen pihak ketiga, termasuk [nodejs-mobile](https://github.com/digidem/nodejs-mobile), mengikuti lisensinya masing-masing.
