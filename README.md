# XGPT WhatsApp

Bot WhatsApp self-hosted yang berjalan di HP Android.

> Versi awal: baru dashboard dan mesin lokal. **Koneksi WhatsApp belum tersedia.**

## Unduh APK (Android 8.0+)
1. Buka [halaman Releases](https://github.com/adelloakhmallatief-dot/Xgpt-Wa-bot/releases).
2. Di bagian **Assets**, ketuk file `.apk`.
3. Buka file yang terunduh, lalu izinkan **Instal dari sumber tidak dikenal** jika diminta.
4. Buka aplikasi, tekan **START**.

## Arsitektur
- UI (proses utama) <-> Unix socket privat <-> Node.js (proses `:engine`, foreground service)
- Node.js 24 dari digidem/nodejs-mobile (`libnode.so`), dipanggil lewat JNI
- SQLite memakai `node:sqlite` bawaan, tanpa native addon
- STOP mematikan proses engine karena Node hanya bisa start sekali per proses
- Foreground service tipe `specialUse` (tipe `dataSync` dibatasi waktunya di Android 15)

## Struktur
- `app/src/main/java/id/xcoder/xgpt/` : dashboard, service, penyimpanan API key
- `app/src/main/cpp/` : jembatan JNI
- `app/src/main/assets/nodejs-project/` : engine (database, logging, engine, ipc)
- Modul berikutnya masuk ke `nodejs-project/src/`: connection, commands, ai, media, protection, streak

## Catatan
- Sharp tidak punya build resmi untuk nodejs-mobile. Stiker (Tahap 7) akan diolah di Kotlin (Bitmap ke WebP).
- Baileys 7 butuh Node 20+, jadi Node 24 cukup.
- Build ini APK debug. Untuk rilis publik perlu keystore sendiri.
- Matikan optimasi baterai untuk aplikasi ini di pengaturan HP agar tidak dimatikan sistem.

## Build
Setiap push menjalankan build. Rilis baru terbit saat `versionName` di `app/build.gradle.kts` dinaikkan.
