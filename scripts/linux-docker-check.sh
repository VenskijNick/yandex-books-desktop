#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
ARCH=$(docker info --format '{{.Architecture}}')
case "$ARCH" in
  aarch64|arm64) EB_ARCH=--arm64; DIR=linux-arm64-unpacked ;;
  *) EB_ARCH=--x64; DIR=linux-unpacked ;;
esac
VERSION=$(node -p "require('./package.json').version")
npx electron-vite build
npx electron-builder --linux dir "$EB_ARCH" --publish never
mkdir -p test-results
docker run --rm -v "$PWD":/app -w /app node:22-bookworm bash -c "
  set -e
  export DEBIAN_FRONTEND=noninteractive
  apt-get update -qq >/dev/null
  apt-get install -y -qq xvfb xauth dbus dbus-x11 libgtk-3-0 libnss3 libasound2 libgbm1 libxss1 libxtst6 \
    libatk-bridge2.0-0 libdrm2 libxkbcommon0 libsecret-1-0 fonts-dejavu-core >/dev/null 2>&1
  dbus-run-session -- xvfb-run -a -s '-screen 0 1440x900x24' \
    node scripts/linux-check.mjs /app/release/$VERSION/$DIR/yabooks 2>&1 \
    | grep -vE 'Fontconfig|dri3|libva|viz_main|gpu_init|command_buffer|ui/gl|GPU|vaapi|sandbox|dbus-daemon'
"
