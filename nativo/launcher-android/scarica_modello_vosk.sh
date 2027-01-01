#!/bin/zsh
# Dalla v0.4.1 il modello vocale di «Ehi MONOS» NON è più dentro l'APK: il launcher lo scarica da solo (una volta, ~48 MB)
# quando si accende «Ehi MONOS». Questo script resta per compatibilità con i comandi di build e toglie eventuali copie vecchie.
rm -rf "${1:-.}/app/src/main/assets/vosk-it"
exit 0
