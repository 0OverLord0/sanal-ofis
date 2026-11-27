#!/usr/bin/env node
// Günlük çalışan departmanları Mac'in zamanlayıcısına (launchd) kurar.
// Her günlük departman için ~/Library/LaunchAgents/com.sanalofis.<ad>.plist yazar.
// Görev saatinde: claude -p "<departmanın günlük işi>" bu klasörde çalışır.
// Mac o saatte kapalı ya da uykudaysa iş, Mac açıldığında bir kez çalışır.
//
// Kullanım: node ofis/zamanla.js          (listele, değiştirmeden göster)
//           node ofis/zamanla.js --kur    (kur / güncelle)
//           node ofis/zamanla.js --kaldir (hepsini kaldır)
// Yeni zamanlanmış iş eklemek kullanıcı onayı ister (kurallar/onaylar.md madde 9).
"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");
const { execFileSync } = require("child_process");
const c = require(path.join(__dirname, "cekirdek.js"));

const kur = process.argv.includes("--kur");
const kaldir = process.argv.includes("--kaldir");
const LA = path.join(os.homedir(), "Library", "LaunchAgents");
const ON = "com.sanalofis.";

if (process.platform !== "darwin") {
  console.log("Bu betik yalnızca Mac'te çalışır (launchd). Şu an: " + process.platform);
  if (kur || kaldir) process.exit(1);
}

const xml = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function claudeYolu() {
  try { return execFileSync("/bin/zsh", ["-lc", "command -v claude"], { encoding: "utf-8" }).trim(); } catch { return "claude"; }
}

function plist(d, claude) {
  const [saat, dakika] = d.calisma.saat.split(":").map(Number);
  const istem =
    `DURUM.md ve kurallar/orkestrasyon.md dosyalarını oku. Bu zamanlanmış günlük iştir. ` +
    `Limit oku (node .claude/skills/sef/limit.js); DUR ise hiçbir şey başlatma, DURUM.md'ye not düş ve bitir. ` +
    `Değilse dep-${d.id} ajanına şu görevi DEPARTMAN: ${d.id} başlıklı tarifle ver: ${d.calisma.gorev} ` +
    `Sonucu raporlar/${d.id}/ altına yazdır, DURUM.md'yi güncelle. Onay gerektiren hiçbir iş yapma.`;
  const gunluk = path.join(c.YOL.veri, `zamanli-${d.id}.log`);
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>${ON}${d.id}</string>
  <key>WorkingDirectory</key><string>${xml(c.YOL.kok)}</string>
  <key>ProgramArguments</key>
  <array>
    <string>/bin/zsh</string><string>-lc</string>
    <string>${xml(`"${claude}" -p ${JSON.stringify(istem)} --allowedTools "Read,Write,Edit,Glob,Grep,WebSearch,WebFetch,Agent,Bash(node .claude/skills/sef/limit.js)"`)}</string>
  </array>
  <key>StartCalendarInterval</key>
  <dict><key>Hour</key><integer>${saat}</integer><key>Minute</key><integer>${dakika}</integer></dict>
  <key>StandardOutPath</key><string>${xml(gunluk)}</string>
  <key>StandardErrorPath</key><string>${xml(gunluk)}</string>
</dict>
</plist>
`;
}

const gunlukler = c.departmanlariOku().filter((d) => !d.hatalar.length && d.calisma && d.calisma.tur === "gunluk");
const mevcut = fs.existsSync(LA) ? fs.readdirSync(LA).filter((f) => f.startsWith(ON)) : [];

if (kaldir) {
  for (const f of mevcut) {
    try { execFileSync("launchctl", ["unload", path.join(LA, f)]); } catch {}
    fs.unlinkSync(path.join(LA, f));
    console.log("KALDIRILDI " + f);
  }
  process.exit(0);
}

if (!gunlukler.length) console.log("Günlük çalışan departman yok.");
const claude = kur ? claudeYolu() : "claude";
for (const d of gunlukler) {
  const dosya = path.join(LA, `${ON}${d.id}.plist`);
  if (!kur) { console.log(`GÜNLÜK ${d.id}: her gün ${d.calisma.saat} → ${d.calisma.gorev}`); continue; }
  fs.mkdirSync(LA, { recursive: true });
  try { execFileSync("launchctl", ["unload", dosya], { stdio: "ignore" }); } catch {}
  fs.writeFileSync(dosya, plist(d, claude));
  execFileSync("launchctl", ["load", dosya]);
  console.log(`KURULDU ${d.id}: her gün ${d.calisma.saat}`);
}
// Artık günlük olmayan departmanların zamanlamasını kaldır.
if (kur) {
  const ad = new Set(gunlukler.map((d) => `${ON}${d.id}.plist`));
  for (const f of mevcut) {
    if (ad.has(f)) continue;
    try { execFileSync("launchctl", ["unload", path.join(LA, f)]); } catch {}
    fs.unlinkSync(path.join(LA, f));
    console.log("KALDIRILDI " + f);
  }
}
