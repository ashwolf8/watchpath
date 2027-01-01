#!/bin/bash
set -eu
cd "$(dirname "$0")"
python3 posters.py
tmp=$(mktemp -d)
xcrun --sdk macosx clang Tests/NoticeSwipe.c -o "$tmp/notice-tests"
"$tmp/notice-tests"
xcrun --sdk macosx clang -fobjc-arc Tests/TransferPolicy.m -framework Foundation -o "$tmp/transfer-tests"
"$tmp/transfer-tests"
xcrun --sdk macosx clang -fobjc-arc -fblocks Tests/Background.m -framework Foundation -o "$tmp/background-tests"
"$tmp/background-tests"
xcrun --sdk macosx clang -fobjc-arc -fblocks -DWP_LOCAL_TEST Tests/NativeTransfer.m -framework Foundation -o "$tmp/native-tests"
python3 Tests/ServeTransfer.py "$tmp/native-tests"
app="$tmp/Payload/WatchPath.app"
mkdir -p "$app"
cp -R Resources/. "$app/"
kit="$app/Notices"
objects="$tmp/objects"
mkdir -p "$kit" "$objects"
xcrun --sdk iphoneos clang -arch arm64 -miphoneos-version-min=16.0 -fobjc-arc -fblocks -Oz -c Source/Main.m -o "$objects/Main.o"
source remux.sh
xcrun --sdk iphoneos clang -arch arm64 -miphoneos-version-min=16.0 "$objects/Main.o" "$objects/Remux.o" -L"$phone/libavformat" -L"$phone/libavcodec" -L"$phone/libavutil" "${libs[@]}" -framework UserNotifications -framework UIKit -framework CoreGraphics -framework Foundation -framework AuthenticationServices -framework WebKit -framework JavaScriptCore -framework QuartzCore -framework AVFoundation -framework AVKit -framework LocalAuthentication -framework UniformTypeIdentifiers -framework CoreMedia -Wl,-dead_strip -Wl,-adhoc_codesign -o "$app/WatchPath"
# Sideloadly treats loose Mach-O objects as apps to sign. Keep relink inputs as data.
COPYFILE_DISABLE=1 tar -czf "$kit/objects.tar.gz" -C "$objects" Main.o Remux.o
(cd "$tmp" && zip -qr -n .webp watchpath.ipa Payload)
python3 Tests/Package.py "$tmp/watchpath.ipa"
mv "$tmp/watchpath.ipa" .
