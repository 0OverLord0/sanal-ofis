// Güncelleme uyarısı: GitHub'daki son yayını yerel sürümle karşılaştırır ve yalnızca haber verir.
// İndirmez, çalıştırmaz, güncellemez. Dış paket yok: Node'un global fetch'i kullanılır.
// Gönderilen tek veri: GitHub API'sine yapılan GET isteği (User-Agent: sanal-ofis).
"use strict";

const fs = require("fs");
const path = require("path");
const c = require(path.join(__dirname, "cekirdek.js"));

const KONTROL_ARALIGI_MS = 24 * 60 * 60 * 1000; // önbellek bu süreden yeniyse ağa çıkılmaz
const ZAMAN_ASIMI_MS = 5000;
const ONBELLEK_ADI = "guncelleme.json";

// "v1.2.0" ve "1.10.0" gibi biçimleri karşılaştırır; baştaki "v" yok sayılır.
// a < b → -1, eşit → 0, a > b → 1. Eksik bölümler 0 sayılır ("1.2" = "1.2.0").
function surumKarsilastir(a, b) {
  const parcala = (s) => String(s || "").trim().replace(/^v/i, "").split(".").map((p) => parseInt(p, 10) || 0);
  const x = parcala(a);
  const y = parcala(b);
  const n = Math.max(x.length, y.length);
  for (let i = 0; i < n; i++) {
    const fark = (x[i] || 0) - (y[i] || 0);
    if (fark) return fark < 0 ? -1 : 1;
  }
  return 0;
}

// "repository" alanından GitHub sahibi ve depo adını çıkarır. Tanınmazsa null.
// Biçimler: { url: "https://github.com/sahip/depo.git" }, "https://github.com/sahip/depo", "github:sahip/depo".
function depoOku(paket) {
  const r = paket && paket.repository;
  const adres = typeof r === "string" ? r : r && typeof r.url === "string" ? r.url : "";
  const e = /(?:github\.com[/:]|^github:)([^/\s]+)\/([^/\s]+?)(?:\.git)?\/?$/.exec(adres.trim());
  return e ? { sahip: e[1], depo: e[2] } : null;
}

function kokPaketiOku() {
  return c.jsonOku(path.join(c.YOL.kok, "package.json"), {});
}

function onbellekYaz(yol, kayit) {
  try {
    fs.mkdirSync(path.dirname(yol), { recursive: true });
    fs.writeFileSync(yol, JSON.stringify(kayit, null, 2) + "\n");
  } catch {}
}

// GitHub'dan son yayını ister. Ağ hatası, 404, zaman aşımı ya da bozuk yanıtta null döner.
async function sonYayiniGetir(depo, getir) {
  const url = `https://api.github.com/repos/${depo.sahip}/${depo.depo}/releases/latest`;
  const denetci = new AbortController();
  const zaman = setTimeout(() => denetci.abort(), ZAMAN_ASIMI_MS);
  try {
    const yanit = await getir(url, {
      headers: { "User-Agent": "sanal-ofis", Accept: "application/vnd.github+json" },
      signal: denetci.signal,
    });
    if (!yanit || !yanit.ok) return null;
    const j = await yanit.json();
    const etiket = j && typeof j.tag_name === "string" ? j.tag_name : "";
    if (!/^v?\d+(\.\d+)*$/i.test(etiket)) return null;
    // Bağlantı yalnızca GitHub adresi olabilir; değilse bağlantı gösterilmez.
    const adres = j && typeof j.html_url === "string" && j.html_url.startsWith("https://github.com/") ? j.html_url : null;
    return { surum: etiket.replace(/^v/i, ""), adres };
  } catch {
    return null;
  } finally {
    clearTimeout(zaman);
  }
}

// Güncelleme kontrolü. Yeni sürüm varsa { surum, adres }; yoksa ya da kontrol başarısızsa null döner.
// Hiçbir durumda hata fırlatmaz; sunucu bu yüzden çökmez.
// Önbellek (veri klasöründeki guncelleme.json) 24 saatten yeniyse ağa çıkılmaz. Her deneme zamanını kaydeder,
// böylece en çok günde bir istek atılır (başarısız denemeler de sayılır).
// Parametreler testlerde ayrıca verilebilir: getir (fetch yerine), onbellekYolu, simdi, ayar, paket.
async function guncellemeKontrolEt({
  ayar = c.ayarlariOku(),
  paket = kokPaketiOku(),
  onbellekYolu = path.join(c.YOL.veri, ONBELLEK_ADI),
  simdi = Date.now(),
  getir = (...args) => fetch(...args),
} = {}) {
  try {
    if (!ayar || ayar.guncellemeKontrolu === false) return null;
    const depo = depoOku(paket);
    if (!depo || typeof paket.version !== "string") return null;

    const kayit = c.jsonOku(onbellekYolu, null);
    const taze = kayit && typeof kayit.zaman === "number" && simdi >= kayit.zaman && simdi - kayit.zaman < KONTROL_ARALIGI_MS;
    let sonuc;
    if (taze) {
      sonuc = kayit.sonuc && typeof kayit.sonuc.surum === "string" ? kayit.sonuc : null;
    } else {
      sonuc = await sonYayiniGetir(depo, getir);
      onbellekYaz(onbellekYolu, { zaman: simdi, sonuc });
    }

    if (!sonuc || surumKarsilastir(sonuc.surum, paket.version) <= 0) return null;
    return { surum: sonuc.surum, adres: sonuc.adres };
  } catch {
    return null;
  }
}

module.exports = { surumKarsilastir, depoOku, kokPaketiOku, guncellemeKontrolEt, KONTROL_ARALIGI_MS };
