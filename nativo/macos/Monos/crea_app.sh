#!/bin/bash
# Compila e impacchetta Monos.app (firma ad hoc, solo per questo Mac). Uso: ./crea_app.sh [cartella dist del Workspace]
set -euo pipefail
cd "$(dirname "$0")"
DIST="${1:-../../../dist}"
[ -f "$DIST/index.html" ] || { echo "Manca $DIST/index.html: prima 'npm run build' dentro workspace/"; exit 1; }
swift build -c release
APP="build/Monos.app"
rm -rf "$APP"
mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources"
cp .build/release/Monos "$APP/Contents/MacOS/Monos"
cp App/Info.plist "$APP/Contents/Info.plist"
iconutil -c icns App/AppIcon.iconset -o "$APP/Contents/Resources/AppIcon.icns"   # icona dell'app (la M)
cp -R "$DIST" "$APP/Contents/Resources/dist"
# Voce di Monos nel pacchetto: Python, mlx-audio e il modello (preparati da ../../../../voce_pacchetto o da VOCE_DIR). Senza, l'app funziona con la voce del dispositivo.
VOCE="${VOCE_DIR:-$HOME/Desktop/MONOSPLAY/voce_pacchetto}"
if [ -f "$VOCE/PRONTO" ] && [ -d "$VOCE/python" ] && [ -d "$VOCE/lib" ] && [ -d "$VOCE/hf" ]; then
  mkdir -p "$APP/Contents/Resources/voce"
  cp -R "$VOCE/python" "$VOCE/lib" "$VOCE/hf" "$APP/Contents/Resources/voce/"
  echo "Voce inclusa nel pacchetto."
else
  echo "Voce non inclusa (manca $VOCE)."
fi
xattr -cr "$APP" 2>/dev/null || true
xattr -cr "$APP" 2>/dev/null || true
codesign --force --sign - "$APP" || { xattr -cr "$APP"; codesign --force --sign - "$APP"; }
echo "Pronta: $(pwd)/$APP"
