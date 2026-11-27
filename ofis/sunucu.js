#!/usr/bin/env node
// Ofis sunucusu. Yalnızca bu bilgisayardan açılır (127.0.0.1).
// - Ekranı (ofis/ui/dist) sunar.
// - Departmanları, olayları, limiti ve ayarları ekrana canlı akıtır (/api/akis).
// - Ekrandan gelen sınır ayarlarını kurallar/ayarlar.json dosyasına yazar.
// Dış paket gerekmez. Başlatma: node ofis/sunucu.js  (ya da npm start)
"use strict";

const http = require("http");
const fs = require("fs");
const path = require("path");
const c = require(path.join(__dirname, "cekirdek.js"));

const PORT = Number(process.env.OFIS_PORT || 4848);
const HOST = "127.0.0.1";
const DIST = path.join(__dirname, "ui", "dist");
const TIPLER = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml", ".png": "image/png", ".json": "application/json; charset=utf-8", ".ico": "image/x-icon",
  ".woff2": "font/woff2",
};

function durum() {
  const simdi = Date.now();
  const olaylar = c.sonOlaylar();
  const { oturumlar, ajanlar } = c.durumuCikar(olaylar, simdi);
  const ayar = c.ayarlariOku();
  const limit = c.limitiOku(simdi);
  // Bitmiş ajanları bir süre daha göster (soluklaşarak), sonra masadan kaldır.
  const GOSTER_DK = 10;
  return {
    simdi,
    ayar,
    limit,
    karar: c.kararVer(limit, ayar),
    departmanlar: c.departmanlariOku().map(({ id, ad, gorev, model, calisanSayisi, calisma, dolapAciklamasi, gorunum, hatalar, dolap }) =>
      ({ id, ad, gorev, model, calisanSayisi, calisma, dolapAciklamasi, gorunum, hatalar, dolap })),
    arsiv: c.dolapListesi(c.YOL.arsiv),
    oturumlar: oturumlar.filter((o) => o.durum !== "kapandi" && simdi - o.son < 6 * 3600000),
    ajanlar: ajanlar.filter((a) => a.durum === "calisiyor" || a.durum === "bekliyor" || simdi - (a.bitti || a.son) < GOSTER_DK * 60000),
    akis: olaylar.slice(-40).reverse().map((o) => ({
      ts: o.ts, olay: o.olay, ajan: o.agent_type || (o.agent_id ? "ajan" : "şef"), arac: o.tool_name, girdi: o.girdi,
      departman: o.departman, reddedildi: o.reddedildi, rapor: o.rapor,
    })),
  };
}

function gonder(res, kod, govde, tip = "application/json; charset=utf-8") {
  res.writeHead(kod, { "Content-Type": tip, "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" });
  res.end(typeof govde === "string" || Buffer.isBuffer(govde) ? govde : JSON.stringify(govde));
}

// Başka bir sitenin tarayıcı üzerinden ayar değiştirmesini engeller.
function guvenliIstek(req) {
  const origin = req.headers.origin;
  const izinli = [`http://${HOST}:${PORT}`, `http://localhost:${PORT}`];
  if (origin && !izinli.includes(origin)) return false;
  return (req.headers["content-type"] || "").startsWith("application/json");
}

function govdeOku(req) {
  return new Promise((ok, hata) => {
    let s = "";
    req.on("data", (p) => { s += p; if (s.length > 1e5) { hata(new Error("çok büyük")); req.destroy(); } });
    req.on("end", () => { try { ok(JSON.parse(s || "{}")); } catch (e) { hata(e); } });
  });
}

const dinleyenler = new Set();
function yayinla() {
  if (!dinleyenler.size) return;
  const veri = "data: " + JSON.stringify(durum()) + "\n\n";
  for (const res of dinleyenler) res.write(veri);
}

// Dosyalar değişince ekranı güncelle (izleme + yedek olarak 2 sn'de bir).
let bekleyen = null;
function degisti() {
  if (bekleyen) return;
  bekleyen = setTimeout(() => { bekleyen = null; yayinla(); }, 150);
}
fs.mkdirSync(c.YOL.veri, { recursive: true });
for (const k of [c.YOL.veri, c.YOL.departmanlar, c.YOL.arsiv, path.dirname(c.YOL.ayarlar)]) {
  try { fs.watch(k, { recursive: true }, degisti); } catch { try { fs.watch(k, degisti); } catch {} }
}
setInterval(yayinla, 2000);

const sunucu = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${HOST}`);
  try {
    if (url.pathname === "/api/durum") return gonder(res, 200, durum());

    if (url.pathname === "/api/akis") {
      res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-store", Connection: "keep-alive" });
      res.write("data: " + JSON.stringify(durum()) + "\n\n");
      dinleyenler.add(res);
      req.on("close", () => dinleyenler.delete(res));
      return;
    }

    if (req.method === "POST") {
      if (!guvenliIstek(req)) return gonder(res, 403, { hata: "izin yok" });
      const g = await govdeOku(req);

      if (url.pathname === "/api/ayarlar") {
        const { ayar, hatalar } = c.ayarDenetle(g);
        if (hatalar.length) return gonder(res, 400, { hatalar });
        const eski = c.ayarlariOku();
        c.ayarlariYaz(ayar);
        const degisen = Object.keys(ayar).filter((k) => k !== "gorunum" && ayar[k] !== eski[k]);
        if (degisen.includes("durduruldu")) c.ekranMesajiYaz(ayar.durduruldu ? "dur" : "devam", "");
        const sinir = degisen.filter((k) => k !== "durduruldu");
        if (sinir.length) c.ekranMesajiYaz("ayar", sinir.map((k) => `${k}=${ayar[k]}`).join(", "));
        degisti();
        return gonder(res, 200, { ayar });
      }

      if (url.pathname === "/api/not") {
        const metin = String(g.metin || "").trim();
        if (!metin) return gonder(res, 400, { hata: "boş not" });
        c.ekranMesajiYaz("not", metin);
        return gonder(res, 200, { tamam: true });
      }
      return gonder(res, 404, { hata: "yok" });
    }

    // Ekran dosyaları
    let dosya = path.normalize(path.join(DIST, decodeURIComponent(url.pathname)));
    if (!dosya.startsWith(DIST)) return gonder(res, 403, "izin yok", "text/plain");
    if (!fs.existsSync(dosya) || fs.statSync(dosya).isDirectory()) dosya = path.join(DIST, "index.html");
    if (!fs.existsSync(dosya)) {
      return gonder(res, 503, "Ekran henüz derlenmedi. Bu klasörde şunu çalıştırın: npm run kur", "text/plain; charset=utf-8");
    }
    return gonder(res, 200, fs.readFileSync(dosya), TIPLER[path.extname(dosya)] || "application/octet-stream");
  } catch (e) {
    return gonder(res, 500, { hata: String(e.message || e) });
  }
});

sunucu.on("error", (e) => {
  if (e.code === "EADDRINUSE") {
    console.log(`Ofis zaten açık olabilir: http://${HOST}:${PORT}`);
    process.exit(0);
  }
  throw e;
});

sunucu.listen(PORT, HOST, () => {
  console.log(`Sanal Ofis açık: http://${HOST}:${PORT}`);
  if (process.argv.includes("--ac")) {
    const komut = process.platform === "darwin" ? "open" : process.platform === "win32" ? "start" : "xdg-open";
    require("child_process").exec(`${komut} http://${HOST}:${PORT}`);
  }
});
