#!/usr/bin/env bash
# Pasang APK di emulator, tekan START, pastikan mesin ONLINE.
set -e
mkdir -p screens
adb install app/build/outputs/apk/debug/app-debug.apk
adb shell pm grant id.xcoder.xgpt android.permission.POST_NOTIFICATIONS
adb shell am start -W -n id.xcoder.xgpt/.MainActivity
sleep 8
adb exec-out screencap -p > screens/1-awal.png
dump() { adb shell uiautomator dump /sdcard/ui.xml >/dev/null && adb shell cat /sdcard/ui.xml; }
xy=$(dump | python3 -c 'import re,sys; m=re.search(r"text=\"START\"[^>]*bounds=\"\[(\d+),(\d+)\]\[(\d+),(\d+)\]", sys.stdin.read()); a,b,c,d=map(int,m.groups()); print((a+c)//2,(b+d)//2)')
adb shell input tap $xy
for i in $(seq 1 20); do
  sleep 3
  if dump | grep -q 'text="● ONLINE"'; then
    adb exec-out screencap -p > screens/2-online.png
    echo "MESIN ONLINE DI ANDROID"
    exit 0
  fi
done
adb exec-out screencap -p > screens/gagal.png
adb logcat -d | grep -iE "xgpt|AndroidRuntime|FATAL|node" | tail -60
exit 1
