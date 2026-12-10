#!/usr/bin/env bash
# Runs inside the Android emulator job: installs Hush, opens the test page (served by the build machine at 10.0.2.2),
# and checks what the page reports. Prints a small screenshot into the log for review.
set -u
cd "$(dirname "$0")"
adb install -r ../../../Hush.apk
adb logcat -c
adb shell am start -a android.intent.action.VIEW -d "http://10.0.2.2:8765/test.html" com.bmonte.hush
sleep 40
adb exec-out screencap -p > /tmp/android.png
python3 - <<'PY'
import base64, subprocess
try:
    from PIL import Image
    im = Image.open('/tmp/android.png').convert('RGB')
    im.thumbnail((540, 1200))
    im.save('/tmp/android.jpg', quality=55)
    data = open('/tmp/android.jpg', 'rb').read()
except Exception:
    data = open('/tmp/android.png', 'rb').read()
print('SHOT-BEGIN android.png')
print(base64.b64encode(data).decode())
print('SHOT-END android.png')
PY
echo "--- crashes"
adb logcat -d | grep -E "FATAL EXCEPTION|AndroidRuntime" -A 12 | head -60
echo "--- page reported"
cat results.txt 2>/dev/null || true
ok=1
grep -q "cookie=rejected" results.txt 2>/dev/null || { echo "::error::Android: cookie banner was not rejected"; ok=0; }
grep -q "ad=none" results.txt 2>/dev/null || { echo "::error::Android: ad box was not hidden"; ok=0; }
grep -q "banner=none" results.txt 2>/dev/null || { echo "::error::Android: cookie banner was not hidden"; ok=0; }
[ $ok = 1 ] && echo "Android ad hiding and cookie rejection: OK"
[ $ok = 1 ]
