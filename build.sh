#!/bin/sh
# Builds dist/xray.zip: a folder you can unzip and load in chrome://extensions,
# and the same files are what you upload to the Chrome Web Store.
set -e
cd "$(dirname "$0")"
rm -rf dist && mkdir -p dist/xray
cp manifest.json bridge.js content.js content.css popup.html popup.css popup.js dist/xray/
cp -R icons dist/xray/
(cd dist && zip -qr xray.zip xray)
echo "Built dist/xray.zip ($(du -h dist/xray.zip | cut -f1))"
