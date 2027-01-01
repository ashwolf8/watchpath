#!/bin/bash
set -eu
cd "$(dirname "$0")"
python3 posters.py
tmp=$(mktemp -d)
xcrun --sdk macosx clang Tests/NoticeSwipe.c -o "$tmp/notice-tests"
"$tmp/notice-tests"
xcrun --sdk macosx clang -fobjc-arc Tests/TransferPolicy.m -framework Foundation -o "$tmp/transfer-tests"
"$tmp/transfer-tests"
app="$tmp/Payload/WatchPath.app"
mkdir -p "$app"
cp -R Resources/. "$app/"
kit="$app/Notices"
mkdir -p "$kit"
xcrun --sdk iphoneos clang -arch arm64 -miphoneos-version-min=16.0 -fobjc-arc -fblocks -Oz -c Source/Main.m -o "$kit/Main.o"
source remux.sh
xcrun --sdk iphoneos clang -arch arm64 -miphoneos-version-min=16.0 "$kit/Main.o" "$kit/Remux.o" -L"$phone/libavformat" -L"$phone/libavcodec" -L"$phone/libavutil" "${libs[@]}" -framework UserNotifications -framework UIKit -framework CoreGraphics -framework Foundation -framework AuthenticationServices -framework WebKit -framework JavaScriptCore -framework QuartzCore -framework AVFoundation -framework AVKit -framework LocalAuthentication -framework UniformTypeIdentifiers -framework CoreMedia -Wl,-dead_strip -Wl,-adhoc_codesign -o "$app/WatchPath"
(cd "$tmp" && zip -qr -n .webp watchpath.ipa Payload)
mv "$tmp/watchpath.ipa" .
