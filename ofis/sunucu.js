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
const guncelleme = require(path.join(__dirname, "guncelleme.js"));

const PORT = Number(process.env.OFIS_PORT || 4848);
const HOST = "127.0.0.1";
const DIST = path.join(__dirname, "ui", "dist");
const TIPLER = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml", ".png": "image/png", ".json": "application/json; charset=utf-8", ".ico": "image/x-icon",
  ".woff2": "font/woff2",
};

// Güncelleme kontrolünün sonucu ({ surum, adres } ya da null). Açılışta arka planda, sonra 24 saatte bir yenilenir.
let guncellemeBilgisi = null;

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
    guncelleme: ayar.guncellemeKontrolu !== false && guncellemeBilgisi ? guncellemeBilgisi : null,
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

// Yalnızca bu sunucunun adresleri kabul edilir: DNS yeniden bağlama ve başka sitelerden erişimi keser.
function hostIzinli(req) {
  const h = String(req.headers.host || "").toLowerCase();
  return h === `${HOST}:${PORT}` || h === `localhost:${PORT}`;
}

// Başka bir sitenin tarayıcı üzerinden ayar değiştirmesini engeller.
function guvenliIstek(req) {
  const origin = req.headers.origin;
  const izinli = [`http://${HOST}:${PORT}`, `http://localhost:${PORT}`];
  if (origin && !izinli.includes(origin)) return false;
  return (req.headers["content-type"] || "").startsWith("application/json");
}

const GOVDE_SINIRI = 1e5;
function govdeOku(req) {
  return new Promise((ok, hata) => {
    const parcalar = [];
    let boyut = 0;
    let bitti = false;
    // Yanıt ya da hata yalnızca bir kez verilir; fazla veri sessizce atılır.
    const bitir = (f, v) => { if (!bitti) { bitti = true; f(v); } };
    req.on("data", (p) => {
      if (bitti) return;
      boyut += p.length;
      if (boyut > GOVDE_SINIRI) {
        parcalar.length = 0;
        const e = new Error("çok büyük");
        e.kod = 413;
        bitir(hata, e);
        return;
      }
      parcalar.push(p);
    });
    req.on("end", () => {
      if (bitti) return;
      const metin = Buffer.concat(parcalar).toString("utf-8");
      let v;
      try { v = JSON.parse(metin || "{}"); } catch (e) { e.kod = 400; return bitir(hata, e); }
      if (!v || typeof v !== "object" || Array.isArray(v)) {
        const e = new Error("gövde JSON nesnesi olmalı");
        e.kod = 400;
        return bitir(hata, e);
      }
      bitir(ok, v);
    });
    req.on("error", (e) => bitir(hata, e));
  });
}

const dinleyenler = new Set();
function yayinla() {
  if (!dinleyenler.size) return;
  const veri = "data: " + JSON.stringify(durum()) + "\n\n";
  for (const res of dinleyenler) {
    try { res.write(veri); } catch { dinleyenler.delete(res); }
  }
}

// Dosyalar değişince ekranı güncelle (izleme + yedek olarak 2 sn'de bir).
let bekleyen = null;
function degisti() {
  if (bekleyen) return;
  bekleyen = setTimeout(() => { bekleyen = null; yayinla(); }, 150);
}
fs.mkdirSync(c.YOL.veri, { recursive: true });
for (const k of [c.YOL.veri, c.YOL.departmanlar, c.YOL.arsiv, path.dirname(c.YOL.ayarlar)]) {
  // İzlenen klasör silinirse 'error' olayı süreci düşürmesin; 2 sn'lik yedek yayın sürer.
  try { fs.watch(k, { recursive: true }, degisti).on("error", () => {}); } catch { try { fs.watch(k, degisti).on("error", () => {}); } catch {} }
}
setInterval(yayinla, 2000);

// Güncelleme kontrolü açılışı bekletmez. Hata yutulur; sunucu bu yüzden düşmez.
function guncellemeyiDene() {
  guncelleme.guncellemeKontrolEt({ ayar: c.ayarlariOku() })
    .then((sonuc) => { guncellemeBilgisi = sonuc; degisti(); })
    .catch(() => {});
}

// Bir isteği işler. Her hata çağıranda (sunucu katmanında) yakalanır.
async function isle(req, res) {
  if (!hostIzinli(req)) return gonder(res, 403, { hata: "izin yok" });

  let url;
  try {
    url = new URL(req.url, `http://${HOST}:${PORT}`);
  } catch {
    return gonder(res, 400, { hata: "geçersiz adres" });
  }

  if (url.pathname === "/api/durum") return gonder(res, 200, durum());

  if (url.pathname === "/api/akis") {
    res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-store", Connection: "keep-alive" });
    res.write("data: " + JSON.stringify(durum()) + "\n\n");
    dinleyenler.add(res);
    // Bağlantı kopunca dinleyiciyi bırak. req yerine res dinlenir: req 'close' gövde bitince de tetiklenebilir.
    res.on("close", () => dinleyenler.delete(res));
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
      const sinir = degisen.filter((k) => k !== "durduruldu" && k !== "guncellemeKontrolu");
      if (sinir.length) c.ekranMesajiYaz("ayar", sinir.map((k) => `${k}=${ayar[k]}`).join(", "));
      // Güncelleme kontrolü yeniden açıldıysa hemen bak (önbellek tazeyse ağa çıkılmaz).
      if (degisen.includes("guncellemeKontrolu") && ayar.guncellemeKontrolu) guncellemeyiDene();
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
  let kayit;
  try {
    kayit = decodeURIComponent(url.pathname);
  } catch {
    return gonder(res, 400, "geçersiz adres", "text/plain; charset=utf-8");
  }
  if (kayit.includes("\0")) return gonder(res, 400, "geçersiz adres", "text/plain; charset=utf-8");
  const dosya0 = path.normalize(path.join(DIST, kayit));
  if (dosya0 !== DIST && !dosya0.startsWith(DIST + path.sep)) return gonder(res, 403, "izin yok", "text/plain");
  let dosya = dosya0;
  if (!fs.existsSync(dosya) || fs.statSync(dosya).isDirectory()) dosya = path.join(DIST, "index.html");
  if (!fs.existsSync(dosya)) {
    return gonder(res, 503, "Ekran henüz derlenmedi. Bu klasörde şunu çalıştırın: npm run kur", "text/plain; charset=utf-8");
  }
  return gonder(res, 200, fs.readFileSync(dosya), TIPLER[path.extname(dosya)] || "application/octet-stream");
}

// Hata yanıtı. Yanıt zaten başladıysa (SSE gibi) yalnızca bağlantıyı kapatır.
function hataYaniti(res, e) {
  if (res.headersSent) {
    try { res.end(); } catch {}
    return;
  }
  const kod = Number.isInteger(e && e.kod) ? e.kod : 500;
  // Gövde sınırı aşıldıysa bağlantı kapatılır; kalan veri okunmaz.
  if (kod === 413) res.setHeader("Connection", "close");
  try { gonder(res, kod, { hata: String((e && e.message) || e) }); } catch {}
}

const sunucu = http.createServer((req, res) => {
  // Kopmuş bağlantıda oluşan hata süreci düşürmesin.
  req.on("error", () => {});
  res.on("error", () => {});
  isle(req, res).catch((e) => hataYaniti(res, e));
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
  // Kontrol açılıştan sonra, arka planda çalışır. Zamanlayıcı süreci açık tutmaz (unref).
  setImmediate(guncellemeyiDene);
  setInterval(guncellemeyiDene, guncelleme.KONTROL_ARALIGI_MS).unref();
  if (process.argv.includes("--ac")) {
    const adres = `http://${HOST}:${PORT}`;
    // Windows'ta "start" ilk tırnaklı argümanı pencere başlığı sayar; boş başlık verilir.
    const komut = process.platform === "darwin" ? `open "${adres}"`
      : process.platform === "win32" ? `start "" "${adres}"`
        : `xdg-open "${adres}"`;
    require("child_process").exec(komut, (e) => {
      if (e) console.log(`Tarayıcı açılamadı, adresi elle açın: ${adres}`);
    });
  }
});
