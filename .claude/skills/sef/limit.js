#!/usr/bin/env node
// Genel şef için limit okuyucu.
// Kaynak: ofis/veri/limit.json (durum çubuğu betiği her yenilemede yazar).
// Eşikler: kurallar/ayarlar.json (kullanıcı ofis ekranından ayarlar).
// Çıktı: tek satır özet + KARAR (NORMAL / DIKKAT / DUR / BILINMIYOR),
// altında ekrandan bırakılmış mesajlar (EKRAN DUR / EKRAN NOT).
"use strict";

const path = require("path");
const c = require(path.resolve(__dirname, "..", "..", "..", "ofis", "cekirdek.js"));

const simdi = Date.now();
const ayar = c.ayarlariOku();
const limit = c.limitiOku(simdi);
const { karar, neden } = c.kararVer(limit, ayar);

const saat = (ts) =>
  new Date(ts * 1000).toLocaleString("tr-TR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
const kalan = (ts) => {
  const s = ts - Math.floor(simdi / 1000);
  if (s <= 0) return "şimdi";
  const g = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60);
  return (g ? g + "g " : "") + (h ? h + "s " : "") + m + "dk sonra";
};
const parca = (ad, v) => {
  if (!v) return ad + ": veri yok";
  if (v.gecmis) return ad + ": sıfırlanmış olmalı (eski değer %" + v.yuzde + ")";
  return ad + ": %" + v.yuzde + (v.sifirlanma ? " (sıfırlanma " + saat(v.sifirlanma) + ", " + kalan(v.sifirlanma) + ")" : "");
};

const aktif = c.aktifAjanSayisi(simdi);
let satir = "KARAR: " + karar + " (" + neden + ")";
if (limit.var) satir += " | " + parca("5 saat", limit.besSaat) + " | " + parca("hafta", limit.hafta) + " | veri yaşı: " + limit.yasDakika + " dk";
satir += " | çalışan ajan: " + aktif + "/" + c.ajanSiniri(limit, ayar);
satir += " | eşikler: dikkat %" + ayar.limitDikkat + ", dur %" + ayar.limitDur;
console.log(satir);

for (const m of c.ekranMesajlariniAl()) {
  if (m.tur === "dur") console.log("EKRAN DUR: kullanıcı ofis ekranından DUR'a bastı");
  else if (m.tur === "devam") console.log("EKRAN NOT: kullanıcı DUR'u kaldırdı, devam edilebilir");
  else if (m.tur === "not") console.log("EKRAN NOT: " + m.metin.replace(/\s+/g, " "));
  else if (m.tur === "ayar") console.log("EKRAN NOT: sınırlar değişti → " + m.metin);
}
