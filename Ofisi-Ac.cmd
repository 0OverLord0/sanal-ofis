@echo off
rem Sanal Ofis'i acar (Windows). Explorer'da cift tiklayin.
rem Dosya yalnizca ASCII tutuldu; Turkce karakter kullanmayin.
chcp 65001 >nul
setlocal
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js bulunamadi. KUR.md adim 1'e bakin.
  pause
  exit /b 1
)

if not exist "ofis\ui\dist\index.html" (
  echo Ekran ilk kez hazirlaniyor ^(bir kez, birkac dakika surebilir^)...
  call npm run kur
  if errorlevel 1 (
    echo Hata oldu. KUR.md'ye bakin.
    pause
    exit /b 1
  )
)

echo Ofis aciliyor: http://127.0.0.1:4848
echo Bu pencere acik kaldikca ofis calisir. Kapatmak icin pencereyi kapatin.
node ofis\sunucu.js --ac
if errorlevel 1 pause
