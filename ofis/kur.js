#!/usr/bin/env node
// Ofis ekranını kurar ve derler. Hiçbir dosyayı değiştirmez:
// ofis/ui klasöründe çalışır, kilit dosyasına (package-lock.json) sadık kalır.
// Kullanım: npm run kur   (ya da: node ofis/kur.js)
"use strict";

const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");

const ui = path.join(__dirname, "ui");
const windows = process.platform === "win32";

function calistir(args) {
  console.log("> npm " + args.join(" "));
  // Windows'ta npm bir .cmd dosyasıdır; kabuk gerekir. Argümanlar sabittir, dışarıdan metin girmez.
  const r = spawnSync(windows ? "npm.cmd" : "npm", args, { cwd: ui, stdio: "inherit", shell: windows });
  if (r.error) { console.error("npm başlatılamadı: " + r.error.message + " (Node.js kurulu mu? KUR.md adım 1)"); process.exit(1); }
  if (r.status !== 0) { console.error("Kurulum başarısız: npm " + args.join(" ")); process.exit(r.status || 1); }
}

if (!fs.existsSync(path.join(ui, "package.json"))) {
  console.error("ofis/ui/package.json bulunamadı. Klasör eksik indirilmiş olabilir.");
  process.exit(1);
}
// Kilit dosyası varsa npm ci: tam o sürümleri kurar, dosyaları değiştirmez.
const kilitli = fs.existsSync(path.join(ui, "package-lock.json"));
calistir(kilitli ? ["ci", "--no-audit", "--no-fund"] : ["install", "--no-audit", "--no-fund"]);
calistir(["run", "build"]);
console.log("Ekran hazır: ofis/ui/dist/index.html");
