#!/bin/bash
# Called from build.sh. Retain the exact source, options and relinkable
# application objects in the IPA so this LGPL build can be rebuilt offline.
set -eu
project="$PWD"
archive="ffmpeg-8.1.4.tar.xz"
kit="$app/Notices"
mkdir -p "$kit"
curl -fsSL --retry 3 "https://ffmpeg.org/releases/$archive" -o "$kit/$archive"
echo "8155bdaf6640bfcec206d543a152832d1737a225eb64edf7d9e4f912f0f04bac  $kit/$archive" | shasum -a 256 -c -
tar xf "$kit/$archive" -C "$tmp"
src="$tmp/ffmpeg-8.1.4"
cp "$src/COPYING.LGPLv2.1" "$kit/"
cp remux.sh build.sh Source/Remux.c "$kit/"
common=(--disable-autodetect --disable-asm --disable-programs --disable-doc --disable-debug --disable-network --disable-avdevice --disable-avfilter --disable-swscale --disable-swresample --disable-everything --enable-small --enable-zlib --enable-protocol=file --enable-demuxer=matroska,mov --enable-muxer=mp4 --enable-parser=h264,hevc,aac,ac3 --enable-decoder=h264,hevc,aac,ac3,eac3)
build_libs(){
 local dir="$1"
 shift
 mkdir -p "$dir"
 (cd "$dir"; "$src/configure" "${common[@]}" "$@" > configure.log || { tail -50 ffbuild/config.log; exit 1; }
  make -j4 libavformat/libavformat.a libavcodec/libavcodec.a libavutil/libavutil.a > make.log 2>&1 || { tail -60 make.log; exit 1; })
}
libs=(-lavformat -lavcodec -lavutil -lz -liconv -lbz2 -lpthread -lm -framework CoreFoundation -framework CoreMedia -framework CoreVideo -framework VideoToolbox -framework Security -framework AudioToolbox)
mac="$tmp/mac"
build_libs "$mac" --cc=clang
xcrun --sdk macosx clang -fblocks -DWP_TEST -I"$mac" -I"$src" Source/Remux.c -L"$mac/libavformat" -L"$mac/libavcodec" -L"$mac/libavutil" "${libs[@]}" -o "$tmp/test-remux"
# Generate a short synthetic clip with silent audio on the Mac. The test-only
# encoder is kept out of the iPhone bundle and no user media is necessary.
python3 -m pip install --no-deps --only-binary=:all: --target "$tmp/generator" imageio-ffmpeg==0.6.0
generator=$(find "$tmp/generator/imageio_ffmpeg/binaries" -type f -name 'ffmpeg-*' | head -1)
"$generator" -v error -f lavfi -i 'testsrc2=size=128x72:rate=24000/1001' -f lavfi -i 'anullsrc=r=48000:cl=5.1' -t 1.8 -c:v libx265 -pix_fmt yuv420p10le -x265-params 'log-level=error:pools=2' -crf 36 -c:a eac3 -b:a 192k "$tmp/synthetic.mkv"
"$tmp/test-remux" "$tmp/synthetic.mkv" "$tmp/test.mp4"
"$generator" -v error -xerror -i "$tmp/test.mp4" -f null -
phone="$tmp/phone"
sdk=$(xcrun --sdk iphoneos --show-sdk-path)
build_libs "$phone" --enable-cross-compile --target-os=darwin --arch=arm64 --cc="$(xcrun --sdk iphoneos -f clang)" --sysroot="$sdk" --extra-cflags="-arch arm64 -miphoneos-version-min=16.0" --extra-ldflags="-arch arm64 -miphoneos-version-min=16.0"
xcrun --sdk iphoneos clang -arch arm64 -miphoneos-version-min=16.0 -fblocks -Oz -I"$phone" -I"$src" -c Source/Remux.c -o "$objects/Remux.o"
cat > "$kit/README.txt" <<'EOF'
WatchPath uses FFmpeg 8.1.4 under LGPL 2.1 or later, https://ffmpeg.org/.
The unmodified library source, license and build flags are included here.
To relink with a modified library on macOS, work in this Notices folder.
Extract the source tarball, make your changes, set tmp to a fresh absolute
temporary directory and src to the absolute extracted path. In bash use
the common, build_libs and libs definitions and phone build commands in
remux.sh. Set app=$PWD/.. and objects="$tmp/objects", then run
mkdir -p "$objects" && tar -xzf objects.tar.gz -C "$objects"
Run the last clang link command from build.sh and re-sign the resulting app.
Library modification and reverse engineering for debugging such changes
are permitted. No FFmpeg code is used to fetch network content.
EOF
