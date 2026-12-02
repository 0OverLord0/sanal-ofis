// Ofis sunucusu güvenlik ve dayanıklılık testleri.
// Sunucu ayrı bir süreç olarak OFIS_PORT ile (4848 dışında) açılır; test sonunda yalnız o süreç kapatılır.
// Çalıştırma: node --test test/sunucu.test.js
"use strict";

const { describe, it, before, after } = require("node:test");
const assert = require("node:assert");
const http = require("node:http");
const net = require("node:net");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawn } = require("node:child_process");

const KOK = path.resolve(__dirname, "..");
const SUNUCU = path.join(KOK, "ofis", "sunucu.js");
const AYAR_DOSYASI = path.join(KOK, "kurallar", "ayarlar.json");
const YASAK_PORT = 4848;

let PORT = 0;
let surec = null;
let ayarYedegi = null;
// Sunucu kendi geçici veri klasörü ve ayar dosyasıyla açılır; açılışta GitHub'a istek atılmaz.
let GECICI = null;

// Boş bir port bulur (4848 hariç).
function bosPort() {
  return new Promise((ok, hata) => {
    const s = net.createServer();
    s.on("error", hata);
    s.listen(0, "127.0.0.1", () => {
      const p = s.address().port;
      s.close(() => (p === YASAK_PORT ? bosPort().then(ok, hata) : ok(p)));
    });
  });
}

function sunucuyuBaslat() {
  return new Promise((ok, hata) => {
    const s = spawn(process.execPath, [SUNUCU], {
      cwd: KOK,
      env: {
        ...process.env,
        OFIS_PORT: String(PORT),
        OFIS_VERI: path.join(GECICI, "veri"),
        OFIS_AYARLAR: path.join(GECICI, "ayarlar.json"),
      },
      stdio: ["ignore", "pipe", "pipe"],
      windowsHide: true,
    });
    let cikti = "";
    const zaman = setTimeout(() => hata(new Error("sunucu zamanında açılmadı: " + cikti)), 10000);
    s.stdout.on("data", (p) => {
      cikti += p;
      if (cikti.includes("Sanal Ofis")) { clearTimeout(zaman); ok(s); }
    });
    s.stderr.on("data", (p) => { cikti += p; });
    s.on("exit", (kod) => { clearTimeout(zaman); hata(new Error(`sunucu kapandı (kod ${kod}): ${cikti}`)); });
    surec = s;
  });
}

// Yalnız bu testin başlattığı süreci kapatır.
function sunucuyuKapat(s) {
  return new Promise((ok) => {
    if (!s || s.exitCode !== null || s.signalCode !== null) return ok();
    s.once("exit", () => ok());
    s.kill();
  });
}

// Basit HTTP istemcisi. Host başlığı varsayılan olarak doğru değerdir.
function istek({ yol, metod = "GET", host = `127.0.0.1:${PORT}`, basliklar = {}, govde }) {
  return new Promise((ok, hata) => {
    const req = http.request({
      host: "127.0.0.1",
      port: PORT,
      path: yol,
      method: metod,
      headers: { Host: host, ...basliklar },
    }, (res) => {
      let veri = "";
      res.setEncoding("utf-8");
      res.on("data", (p) => { veri += p; });
      res.on("end", () => ok({ kod: res.statusCode, tip: res.headers["content-type"] || "", govde: veri }));
      res.on("error", hata);
    });
    req.on("error", hata);
    if (govde !== undefined) req.write(govde);
    req.end();
  });
}

const JSON_BASLIK = { "Content-Type": "application/json" };
const bekle = (ms) => new Promise((ok) => setTimeout(ok, ms));

describe("ofis sunucusu", { concurrency: false }, () => {
  before(async () => {
    // Gerçek ayar dosyasını koru; test sonunda aynen geri koyulacak.
    try { ayarYedegi = fs.readFileSync(AYAR_DOSYASI); } catch { ayarYedegi = null; }
    GECICI = fs.mkdtempSync(path.join(os.tmpdir(), "ofis-sunucu-test-"));
    fs.writeFileSync(path.join(GECICI, "ayarlar.json"), JSON.stringify({ guncellemeKontrolu: false }));
    PORT = await bosPort();
    await sunucuyuBaslat();
  });

  after(async () => {
    await sunucuyuKapat(surec);
    surec = null;
    if (ayarYedegi !== null) fs.writeFileSync(AYAR_DOSYASI, ayarYedegi);
    else { try { fs.unlinkSync(AYAR_DOSYASI); } catch {} }
    fs.rmSync(GECICI, { recursive: true, force: true });
  });

  it("GET // istemciyi 400 ile yanıtlar ve sunucu ayakta kalır", async () => {
    const r = await istek({ yol: "//" });
    assert.strictEqual(r.kod, 400);
    const canli = await istek({ yol: "/api/durum" });
    assert.strictEqual(canli.kod, 200);
  });

  it("bozuk yüzde kodlaması 400 döner ve sunucu ayakta kalır", async () => {
    const r = await istek({ yol: "/%E0%A4%A" });
    assert.strictEqual(r.kod, 400);
    const canli = await istek({ yol: "/api/durum" });
    assert.strictEqual(canli.kod, 200);
  });

  it("yabancı Host başlığı 403 alır (JSON ve SSE)", async () => {
    const d = await istek({ yol: "/api/durum", host: "evil.example" });
    assert.strictEqual(d.kod, 403);
    const a = await istek({ yol: "/api/akis", host: "evil.example" });
    assert.strictEqual(a.kod, 403);
  });

  it("localhost Host'u kabul edilir, doğru Host ile /api/durum JSON döner", async () => {
    const yerel = await istek({ yol: "/api/durum", host: `localhost:${PORT}` });
    assert.strictEqual(yerel.kod, 200);
    const r = await istek({ yol: "/api/durum" });
    assert.strictEqual(r.kod, 200);
    assert.match(r.tip, /^application\/json/);
    const veri = JSON.parse(r.govde);
    assert.ok("ayar" in veri && "limit" in veri && "karar" in veri);
  });

  it("yabancı Origin ile POST 403 alır", async () => {
    const r = await istek({
      yol: "/api/not",
      metod: "POST",
      basliklar: { ...JSON_BASLIK, Origin: "http://evil.example" },
      govde: JSON.stringify({ metin: "deneme" }),
    });
    assert.strictEqual(r.kod, 403);
  });

  it("/..%2f..%2fpackage.json proje dosyasını vermez", async () => {
    const r = await istek({ yol: "/..%2f..%2fpackage.json" });
    if (r.kod === 403) return;
    // Ekran derlenmemişse 503, derlenmişse index.html dönmeli; package.json asla dönmemeli.
    assert.ok(r.kod === 200 || r.kod === 503, `beklenmeyen kod ${r.kod}`);
    assert.ok(!r.govde.includes('"sanal-ofis"'), "package.json içeriği sızdı");
    if (r.kod === 200) assert.match(r.tip, /^text\/html/);
  });

  it("ayniAndaEnFazla: 99 için POST 400 döner ve ayar dosyası değişmez", async () => {
    const once = (() => { try { return fs.readFileSync(AYAR_DOSYASI, "utf-8"); } catch { return null; } })();
    const r = await istek({
      yol: "/api/ayarlar",
      metod: "POST",
      basliklar: JSON_BASLIK,
      govde: JSON.stringify({ ayniAndaEnFazla: 99 }),
    });
    assert.strictEqual(r.kod, 400);
    const sonra = (() => { try { return fs.readFileSync(AYAR_DOSYASI, "utf-8"); } catch { return null; } })();
    assert.strictEqual(sonra, once);
  });

  it("bozuk JSON gövdesi 400 döner", async () => {
    const r = await istek({
      yol: "/api/ayarlar",
      metod: "POST",
      basliklar: JSON_BASLIK,
      govde: "{bozuk",
    });
    assert.strictEqual(r.kod, 400);
  });

  it("çok büyük gövde sunucuyu düşürmez", async () => {
    let kod = null;
    try {
      const r = await istek({
        yol: "/api/not",
        metod: "POST",
        basliklar: JSON_BASLIK,
        govde: JSON.stringify({ metin: "x".repeat(150000) }),
      });
      kod = r.kod;
    } catch {
      // Sunucu bağlantıyı yanıttan önce kapatabilir; önemli olan sunucunun ayakta kalması.
    }
    assert.ok(kod === null || kod === 413, `beklenmeyen kod ${kod}`);
    const canli = await istek({ yol: "/api/durum" });
    assert.strictEqual(canli.kod, 200);
  });

  it("SSE akışı açılır; istemci koptuktan sonra sunucu ayakta kalır", async () => {
    await new Promise((ok, hata) => {
      const req = http.get({
        host: "127.0.0.1",
        port: PORT,
        path: "/api/akis",
        headers: { Host: `127.0.0.1:${PORT}` },
      }, (res) => {
        assert.strictEqual(res.statusCode, 200);
        assert.match(res.headers["content-type"] || "", /^text\/event-stream/);
        res.once("data", () => {
          res.destroy();
          ok();
        });
      });
      req.on("error", (e) => {
        if (e.code === "ECONNRESET" || e.code === "ECONNABORTED") return;
        hata(e);
      });
    });
    // Sunucu birkaç yayın döngüsünü (2 sn aralıklı) kopmuş bağlantıya yazmaya çalışır.
    await bekle(2500);
    const canli = await istek({ yol: "/api/durum" });
    assert.strictEqual(canli.kod, 200);
  });
});
