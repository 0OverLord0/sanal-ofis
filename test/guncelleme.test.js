// Güncelleme uyarısı testleri. Gerçek ağa çıkılmaz: getir parametresiyle sahte fetch verilir.
// Önbellek her testte geçici bir klasöre yazılır; gerçek ofis/veri'ye dokunulmaz.
// Çalıştırma: node --test test/guncelleme.test.js
"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const KOK = path.resolve(__dirname, "..");
const g = require(path.join(KOK, "ofis", "guncelleme.js"));

const PAKET = { name: "sanal-ofis", version: "0.1.0", repository: { type: "git", url: "https://github.com/0OverLord0/sanal-ofis.git" } };
const SAAT = 60 * 60 * 1000;
const SIMDI = Date.UTC(2026, 11, 2, 12, 0, 0);

// Her çağrıyı kaydeden sahte fetch. yanit: nesne ya da (çağrıda çalışan) fonksiyon.
function sahteGetir(yanit) {
  const cagri = [];
  const getir = async (url, secenek) => {
    cagri.push({ url, secenek });
    return typeof yanit === "function" ? yanit() : yanit;
  };
  return { getir, cagri };
}

const yanit = (kod, govde) => ({ ok: kod >= 200 && kod < 300, status: kod, json: async () => govde });
const YENI_YAYIN = { tag_name: "v0.2.0", html_url: "https://github.com/0OverLord0/sanal-ofis/releases/tag/v0.2.0" };

function gecici(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ofis-guncelleme-test-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return path.join(dir, "guncelleme.json");
}

function onbellekYaz(yol, kayit) {
  fs.writeFileSync(yol, JSON.stringify(kayit));
}

test("surumKarsilastir: v öneki yok sayılır ve eşitlik 0 döner", () => {
  assert.equal(g.surumKarsilastir("v1.2.0", "1.2.0"), 0);
  assert.equal(g.surumKarsilastir("1.2", "v1.2.0"), 0);
  assert.equal(g.surumKarsilastir("V0.1.0", "0.1.0"), 0);
});

test("surumKarsilastir: 1.10 > 1.9 (sayısal karşılaştırma) ve işaretler doğru", () => {
  assert.equal(g.surumKarsilastir("1.10.0", "1.9.0"), 1);
  assert.equal(g.surumKarsilastir("1.9.0", "1.10.0"), -1);
  assert.equal(g.surumKarsilastir("v1.10.0", "v1.9.9"), 1);
  assert.equal(g.surumKarsilastir("0.1.0", "0.2.0"), -1);
  assert.equal(g.surumKarsilastir("2.0.0", "1.99.99"), 1);
});

test("depoOku: repository alanından sahip ve depo adını çıkarır", () => {
  assert.deepEqual(g.depoOku(PAKET), { sahip: "0OverLord0", depo: "sanal-ofis" });
  assert.deepEqual(g.depoOku({ repository: "https://github.com/a/b" }), { sahip: "a", depo: "b" });
  assert.deepEqual(g.depoOku({ repository: "github:a/b" }), { sahip: "a", depo: "b" });
  assert.equal(g.depoOku({}), null);
  assert.equal(g.depoOku({ repository: { url: "https://gitlab.com/a/b.git" } }), null);
});

test("kök package.json repository alanını taşır ve sürümü x.y.z biçiminde", () => {
  const kok = g.kokPaketiOku();
  assert.deepEqual(g.depoOku(kok), { sahip: "0OverLord0", depo: "sanal-ofis" });
  assert.match(kok.version, /^\d+\.\d+\.\d+$/);
});

test("önbellek 24 saatten yeniyse fetch çağrılmaz ve önbellekteki sonuç döner", async (t) => {
  const yol = gecici(t);
  onbellekYaz(yol, { zaman: SIMDI - SAAT, sonuc: { surum: "0.2.0", adres: YENI_YAYIN.html_url } });
  const s = sahteGetir(yanit(200, YENI_YAYIN));
  const sonuc = await g.guncellemeKontrolEt({ ayar: { guncellemeKontrolu: true }, paket: PAKET, onbellekYolu: yol, simdi: SIMDI, getir: s.getir });
  assert.equal(s.cagri.length, 0, "taze önbellekte ağa çıkılmamalı");
  assert.deepEqual(sonuc, { surum: "0.2.0", adres: YENI_YAYIN.html_url });
});

test("önbellek 24 saatten eskiyse GitHub'a istek atılır (User-Agent ve sürüm sayfası)", async (t) => {
  const yol = gecici(t);
  onbellekYaz(yol, { zaman: SIMDI - 25 * SAAT, sonuc: null });
  const s = sahteGetir(yanit(200, YENI_YAYIN));
  const sonuc = await g.guncellemeKontrolEt({ ayar: { guncellemeKontrolu: true }, paket: PAKET, onbellekYolu: yol, simdi: SIMDI, getir: s.getir });
  assert.equal(s.cagri.length, 1);
  assert.equal(s.cagri[0].url, "https://api.github.com/repos/0OverLord0/sanal-ofis/releases/latest");
  assert.equal(s.cagri[0].secenek.headers["User-Agent"], "sanal-ofis");
  assert.deepEqual(sonuc, { surum: "0.2.0", adres: YENI_YAYIN.html_url });
  const kayit = JSON.parse(fs.readFileSync(yol, "utf-8"));
  assert.equal(kayit.zaman, SIMDI, "yeni deneme önbelleğe yazılmalı");
});

test("ağ hatası null döner ve sunucuyu düşürecek hata fırlatmaz", async (t) => {
  const yol = gecici(t);
  const s = sahteGetir(async () => { throw new TypeError("fetch failed"); });
  const sonuc = await g.guncellemeKontrolEt({ ayar: { guncellemeKontrolu: true }, paket: PAKET, onbellekYolu: yol, simdi: SIMDI, getir: s.getir });
  assert.equal(sonuc, null);
  assert.equal(s.cagri.length, 1);
});

test("404 (henüz yayın yok) null döner", async (t) => {
  const yol = gecici(t);
  const s = sahteGetir(yanit(404, { message: "Not Found" }));
  const sonuc = await g.guncellemeKontrolEt({ ayar: { guncellemeKontrolu: true }, paket: PAKET, onbellekYolu: yol, simdi: SIMDI, getir: s.getir });
  assert.equal(sonuc, null);
});

test("bozuk JSON yanıtı null döner", async (t) => {
  const yol = gecici(t);
  const s = sahteGetir({ ok: true, status: 200, json: async () => { throw new SyntaxError("bozuk"); } });
  const sonuc = await g.guncellemeKontrolEt({ ayar: { guncellemeKontrolu: true }, paket: PAKET, onbellekYolu: yol, simdi: SIMDI, getir: s.getir });
  assert.equal(sonuc, null);
});

test("yerel sürüm ile aynı ya da daha eski yayın uyarı üretmez", async (t) => {
  const yol = gecici(t);
  const esit = sahteGetir(yanit(200, { tag_name: "v0.1.0", html_url: YENI_YAYIN.html_url }));
  assert.equal(await g.guncellemeKontrolEt({ ayar: {}, paket: PAKET, onbellekYolu: yol, simdi: SIMDI, getir: esit.getir }), null);
  const eski = sahteGetir(yanit(200, { tag_name: "v0.0.9", html_url: YENI_YAYIN.html_url }));
  assert.equal(await g.guncellemeKontrolEt({ ayar: {}, paket: PAKET, onbellekYolu: gecici(t), simdi: SIMDI, getir: eski.getir }), null);
});

test("sürüm karşılaştırması sayısal yapılır: 0.1.0 yerelken 0.10.0 yeni sürümdür", async (t) => {
  const yol = gecici(t);
  const s = sahteGetir(yanit(200, { tag_name: "v0.10.0", html_url: YENI_YAYIN.html_url }));
  const sonuc = await g.guncellemeKontrolEt({ ayar: {}, paket: PAKET, onbellekYolu: yol, simdi: SIMDI, getir: s.getir });
  assert.deepEqual(sonuc, { surum: "0.10.0", adres: YENI_YAYIN.html_url });
});

test("GitHub dışı bir bağlantı gösterilmez (adres null)", async (t) => {
  const yol = gecici(t);
  const s = sahteGetir(yanit(200, { tag_name: "v0.2.0", html_url: "https://evil.example/x" }));
  const sonuc = await g.guncellemeKontrolEt({ ayar: {}, paket: PAKET, onbellekYolu: yol, simdi: SIMDI, getir: s.getir });
  assert.deepEqual(sonuc, { surum: "0.2.0", adres: null });
});

test("ayar kapalıyken (guncellemeKontrolu: false) fetch hiç çağrılmaz", async (t) => {
  const yol = gecici(t);
  const s = sahteGetir(yanit(200, YENI_YAYIN));
  const sonuc = await g.guncellemeKontrolEt({ ayar: { guncellemeKontrolu: false }, paket: PAKET, onbellekYolu: yol, simdi: SIMDI, getir: s.getir });
  assert.equal(sonuc, null);
  assert.equal(s.cagri.length, 0);
  assert.equal(fs.existsSync(yol), false, "kapalıyken önbellek de yazılmamalı");
});
