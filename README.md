# XGPT WhatsApp (Tahap 1-3: Core System)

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
Setiap push ke GitHub menjalankan build. Unduh APK dari tab Actions > Artifacts (`xgpt-apk`).
