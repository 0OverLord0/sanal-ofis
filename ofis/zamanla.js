#!/usr/bin/env node
// Günlük çalışan departmanları işletim sisteminin zamanlayıcısına kurar.
//   Mac:     launchd. ~/Library/LaunchAgents/com.sanalofis.<id>.plist yazılır.
//   Windows: Görev Zamanlayıcı (schtasks). Görev adı SanalOfis-<id>.
// Her görev yalnızca şunu çalıştırır:  <node> ofis/zamanli-calistir.js <id>
// Görev metni departman.json'dan zamanli-calistir.js tarafından okunur; burada
// ya da zamanlayıcının komut satırında görünmez.
//
// Kullanım: node ofis/zamanla.js                 (listele, hiçbir şey değiştirmez)
//           node ofis/zamanla.js --kur           (kur / güncelle)
//           node ofis/zamanla.js --kaldir        (ofis görevlerinin hepsini kaldır)
//           node ofis/zamanla.js --kur --kuru    (yazmadan, ne yapacağını göster)
//
// Zamanlama saatinde bilgisayar kapalıysa o günkü iş ÇALIŞMAZ.
//   Mac: launchd yalnızca uykudan uyanınca telafi eder; tam kapalıyken atlanır.
//   Windows: schtasks bu betikte kaçırılan görevi sonra çalıştırma ayarını açmaz
//   (o ayar yalnızca görev XML'inde ya da Görev Zamanlayıcı arayüzünde var).
// Yeni zamanlanmış iş eklemek kullanıcı onayı ister (kurallar/onaylar.md madde 9).
"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");
const { execFileSync } = require("child_process");
const c = require(path.join(__dirname, "cekirdek.js"));

const kur = process.argv.includes("--kur");
const kaldir = process.argv.includes("--kaldir");
const kuru = process.argv.includes("--kuru");
const ZAMANLI = path.join(__dirname, "zamanli-calistir.js");
const LA = path.join(os.homedir(), "Library", "LaunchAgents");
const ON = "com.sanalofis.";
const TN = "SanalOfis-";
const platform = process.platform;

if ((kur || kaldir) && platform !== "darwin" && platform !== "win32") {
  console.error("Zamanlama yalnızca Mac (launchd) ve Windows (Görev Zamanlayıcı) için. Şu an: " + platform);
  process.exit(1);
}

const xml = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

// Mac: node'un tam yolu ve betik ayrı ayrı ProgramArguments olarak yazılır.
function plist(d) {
  const [saat, dakika] = d.calisma.saat.split(":").map(Number);
  const gunluk = path.join(c.YOL.veri, `zamanli-${d.id}.log`);
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>${ON}${d.id}</string>
  <key>WorkingDirectory</key><string>${xml(c.YOL.kok)}</string>
  <key>ProgramArguments</key>
  <array>
    <string>${xml(process.execPath)}</string>
    <string>${xml(ZAMANLI)}</string>
    <string>${xml(d.id)}</string>
  </array>
  <key>StartCalendarInterval</key>
  <dict><key>Hour</key><integer>${saat}</integer><key>Minute</key><integer>${dakika}</integer></dict>
  <key>StandardOutPath</key><string>${xml(gunluk)}</string>
  <key>StandardErrorPath</key><string>${xml(gunluk)}</string>
</dict>
</plist>
`;
}

// Windows: /TR değeri tırnaklı node yolu, tırnaklı betik yolu ve id'den oluşur.
// execFileSync argümanları kendisi tırnaklar; kabuk yoktur.
function gorevArgumanlari(d) {
  const [saat, dakika] = d.calisma.saat.split(":");
  const tr = `"${process.execPath}" "${ZAMANLI}" ${d.id}`;
  return ["/Create", "/SC", "DAILY", "/TN", TN + d.id, "/ST", `${saat}:${dakika}`, "/TR", tr, "/F"];
}

function windowsGorevleri() {
  let cikti = "";
  try { cikti = execFileSync("schtasks", ["/Query", "/FO", "CSV", "/NH"], { encoding: "utf-8" }); } catch { return []; }
  const ad = new Set();
  for (const satir of cikti.split(/\r?\n/)) {
    const m = /^"\\?(SanalOfis-[a-z0-9-]+)"/.exec(satir);
    if (m) ad.add(m[1]);
  }
  return [...ad];
}

function mevcutMac() {
  return fs.existsSync(LA) ? fs.readdirSync(LA).filter((f) => f.startsWith(ON)) : [];
}

const gunlukler = c.departmanlariOku().filter((d) => !d.hatalar.length && d.calisma && d.calisma.tur === "gunluk");

if (kaldir) {
  if (platform === "darwin") {
    for (const f of mevcutMac()) {
      if (kuru) { console.log(`KURU: launchctl unload ${f}; sil`); continue; }
      try { execFileSync("launchctl", ["unload", path.join(LA, f)]); } catch {}
      fs.unlinkSync(path.join(LA, f));
      console.log("KALDIRILDI " + f);
    }
  } else {
    for (const ad of windowsGorevleri()) {
      if (kuru) { console.log(`KURU: schtasks /Delete /TN ${ad} /F`); continue; }
      execFileSync("schtasks", ["/Delete", "/TN", ad, "/F"]);
      console.log("KALDIRILDI " + ad);
    }
  }
  process.exit(0);
}

if (!kur) {
  if (!gunlukler.length) console.log("Günlük çalışan departman yok.");
  for (const d of gunlukler) console.log(`GÜNLÜK ${d.id}: her gün ${d.calisma.saat} → ${d.calisma.gorev}`);
  if (platform === "darwin") console.log("Mevcut zamanlamalar: " + (mevcutMac().join(", ") || "yok"));
  else if (platform === "win32") console.log("Mevcut zamanlamalar: " + (windowsGorevleri().join(", ") || "yok"));
  process.exit(0);
}

if (!gunlukler.length) console.log("Günlük çalışan departman yok.");

if (platform === "darwin") {
  const dizin = LA;
  const ad = new Set(gunlukler.map((d) => `${ON}${d.id}.plist`));
  for (const d of gunlukler) {
    const dosya = path.join(dizin, `${ON}${d.id}.plist`);
    if (kuru) {
      console.log(`KURU: ${dosya} → ProgramArguments: ${process.execPath} ${ZAMANLI} ${d.id}; her gün ${d.calisma.saat}`);
      continue;
    }
    fs.mkdirSync(dizin, { recursive: true });
    try { execFileSync("launchctl", ["unload", dosya], { stdio: "ignore" }); } catch {}
    fs.writeFileSync(dosya, plist(d));
    execFileSync("launchctl", ["load", dosya]);
    console.log(`KURULDU ${d.id}: her gün ${d.calisma.saat}`);
  }
  for (const f of mevcutMac()) {
    if (ad.has(f)) continue;
    if (kuru) { console.log(`KURU: ${f} kaldırılır`); continue; }
    try { execFileSync("launchctl", ["unload", path.join(dizin, f)]); } catch {}
    fs.unlinkSync(path.join(dizin, f));
    console.log("KALDIRILDI " + f);
  }
} else {
  const ad = new Set(gunlukler.map((d) => TN + d.id));
  for (const d of gunlukler) {
    const args = gorevArgumanlari(d);
    if (kuru) {
      console.log("KURU: schtasks " + args.map((a) => (/[\s"]/.test(a) ? JSON.stringify(a) : a)).join(" "));
      continue;
    }
    execFileSync("schtasks", args);
    console.log(`KURULDU ${d.id}: her gün ${d.calisma.saat}`);
  }
  for (const g of windowsGorevleri()) {
    if (ad.has(g)) continue;
    if (kuru) { console.log(`KURU: schtasks /Delete /TN ${g} /F`); continue; }
    execFileSync("schtasks", ["/Delete", "/TN", g, "/F"]);
    console.log("KALDIRILDI " + g);
  }
}
