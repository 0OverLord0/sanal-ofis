#!/bin/zsh
# Sanal Ofis'i açar. Finder'da çift tıklayın.
cd "$(dirname "$0")" || exit 1
if ! command -v node >/dev/null 2>&1; then
  echo "Node.js bulunamadı. KUR.md adım 1'e bakın."
  read -k1 "?Kapatmak için bir tuşa basın..."
  exit 1
fi
if [ ! -f ofis/ui/dist/index.html ]; then
  echo "Ekran ilk kez hazırlanıyor (bir kez, birkaç dakika sürebilir)..."
  npm run kur || { read -k1 "?Hata oldu. Kapatmak için bir tuşa basın..."; exit 1; }
fi
echo "Ofis açılıyor: http://127.0.0.1:4848"
echo "Bu pencere açık kaldıkça ofis çalışır. Kapatmak için pencereyi kapatın."
node ofis/sunucu.js --ac
