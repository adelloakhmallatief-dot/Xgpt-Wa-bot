<div align="center">

# 🤖 XGPT WhatsApp

**Bot WhatsApp self-hosted yang berjalan langsung di HP Android. Tanpa VPS, tanpa hosting.**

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
5. Isi nomor WhatsApp, tekan **MINTA KODE PAIRING**.
6. Di WhatsApp: **Perangkat tertaut > Tautkan perangkat > Tautkan dengan nomor telepon**, lalu masukkan kodenya.
7. Kirim `./ping` ke chat mana saja untuk mengetes.

Agar bot tidak dimatikan sistem, nonaktifkan optimasi baterai untuk aplikasi ini.

## ✨ Fitur

| Fitur | Status |
|---|---|
| Dashboard (START, PAUSE, RESUME, STOP, log) | ✅ Tersedia |
| Mesin Node.js lokal | ✅ Tersedia |
| Penyimpanan API key terenkripsi | ✅ Tersedia |
| Login WhatsApp dengan Pairing Code | 🧪 Uji coba |
| Command `./ping` | 🧪 Uji coba |
| `./oadmin on/off` (mode khusus pemilik) | 🧪 Uji coba |
| Command `./menu` dan lainnya | 🔜 Direncanakan |
| AI lewat OpenRouter | 🔜 Direncanakan |
| Stiker | 🔜 Direncanakan |
| Antispam dan antikudeta | 🔜 Direncanakan |
| Streak 🔥 | 🔜 Direncanakan |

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
