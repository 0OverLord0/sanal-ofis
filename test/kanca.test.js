// Kanca ve sınır denetimi testleri. Dış paket yok: node:test ve node:assert.
// Çalıştırma: proje kökünde `node --test test/kanca.test.js`.
// Her test os.tmpdir() altında kendi veri klasörünü kullanır; gerçek ofis/veri'ye dokunmaz.
"use strict";

const { test, after } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawn } = require("child_process");

const KOK = path.resolve(__dirname, "..");
const KANCA = path.join(KOK, "ofis", "kanca.js");
const SID = "oturum-1";

// Bu süreç için ortak veri klasörü. cekirdek.js yüklenmeden önce ayarlanır.
const ORTAK = fs.mkdtempSync(path.join(os.tmpdir(), "ofis-test-ortak-"));
process.env.OFIS_VERI = path.join(ORTAK, "veri");
process.env.OFIS_AYARLAR = path.join(ORTAK, "ayarlar.json");
const c = require(path.join(KOK, "ofis", "cekirdek.js"));

after(() => fs.rmSync(ORTAK, { recursive: true, force: true }));

// Her test için ayrı veri klasörü ve (varsa) ayar dosyası.
function sandbox(t, ayar) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ofis-test-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const veri = path.join(dir, "veri");
  fs.mkdirSync(veri);
  const ayarYolu = path.join(dir, "ayarlar.json");
  if (ayar) fs.writeFileSync(ayarYolu, JSON.stringify(ayar));
  return { dir, veri, env: { ...process.env, OFIS_VERI: veri, OFIS_AYARLAR: ayarYolu } };
}

// Kancayı ayrı bir süreç olarak çalıştırır; girdi JSON olarak stdin'e gider.
function kancaCalistir(sb, girdi, ham) {
  return new Promise((resolve, reject) => {
    const bas = Date.now();
    const surec = spawn(process.execPath, [KANCA], { env: sb.env, stdio: ["pipe", "pipe", "pipe"] });
    let cikti = "";
    surec.stdout.on("data", (d) => { cikti += d; });
    surec.stderr.on("data", () => {});
    surec.on("error", reject);
    surec.on("close", (kod) => {
      const sure = Date.now() - bas;
      const neden = cikti.trim() ? JSON.parse(cikti).hookSpecificOutput.permissionDecisionReason : null;
      resolve({ kod, cikti: cikti.trim(), izin: cikti.trim() === "", neden, sure });
    });
    surec.stdin.end(ham !== undefined ? ham : JSON.stringify(girdi));
  });
}

function ajanIstegi(sid = SID, tip = "isci-haiku", departman = "a") {
  return {
    hook_event_name: "PreToolUse", session_id: sid, cwd: KOK, tool_name: "Agent",
    tool_input: { description: "Test görevi", subagent_type: tip, prompt: `DEPARTMAN: ${departman}\nTest için kısa bir görev metni.` },
  };
}

function ajanBaslar(agentId, sid = SID, tip = "isci-haiku") {
  return { hook_event_name: "SubagentStart", session_id: sid, agent_id: agentId, agent_type: tip, cwd: KOK };
}

function aracIstegi(tool, input, sid = SID, extra = {}) {
  return { hook_event_name: "PreToolUse", session_id: sid, cwd: KOK, tool_name: tool, tool_input: input, ...extra };
}

function olaylariOku(sb) {
  try {
    return fs.readFileSync(path.join(sb.veri, "olaylar.jsonl"), "utf-8").split("\n").filter(Boolean).map((s) => JSON.parse(s));
  } catch {
    return [];
  }
}

test("ortak veri klasörü gerçek ofis/veri değil", () => {
  assert.notEqual(c.YOL.veri, path.join(KOK, "ofis", "veri"));
  assert.notEqual(c.YOL.ayarlar, path.join(KOK, "kurallar", "ayarlar.json"));
});

test("sıralı istekler: izin, izin, red (SubagentStart arada)", async (t) => {
  const sb = sandbox(t);
  const s1 = await kancaCalistir(sb, ajanIstegi());
  assert.equal(s1.izin, true);
  await kancaCalistir(sb, ajanBaslar("ajan-1"));
  const s2 = await kancaCalistir(sb, ajanIstegi());
  assert.equal(s2.izin, true);
  await kancaCalistir(sb, ajanBaslar("ajan-2"));
  const s3 = await kancaCalistir(sb, ajanIstegi());
  assert.equal(s3.izin, false);
  assert.match(s3.neden, /en fazla 2/);
  // Kilit her çalıştırmadan sonra bırakılmış olmalı.
  assert.equal(fs.existsSync(path.join(sb.veri, ".kilit")), false);
});

test("art arda 5 istek (SubagentStart yok): 2 izin, 3 red", async (t) => {
  const sb = sandbox(t);
  const sonuclar = [];
  for (let i = 0; i < 5; i++) sonuclar.push(await kancaCalistir(sb, ajanIstegi()));
  assert.deepEqual(sonuclar.map((s) => s.izin), [true, true, false, false, false]);
});

test("5 kanca süreci aynı anda: en fazla 2 izin", async (t) => {
  const sb = sandbox(t);
  const sonuclar = await Promise.all([1, 2, 3, 4, 5].map(() => kancaCalistir(sb, ajanIstegi())));
  const izin = sonuclar.filter((s) => s.izin).length;
  assert.equal(izin, 2);
  assert.ok(sonuclar.every((s) => s.sure < 5000), "kanca 5 sn içinde bitmeli");
});

test("ayrılmış yer SubagentStart ile ajana dönüşür, çift sayılmaz", async (t) => {
  const sb = sandbox(t);
  assert.equal((await kancaCalistir(sb, ajanIstegi())).izin, true);
  await kancaCalistir(sb, ajanBaslar("ajan-1"));
  // ajan-1 başladığında ayrılmış yeri ona dönüşür: toplam 1 sayılır (2 değil), yeni istek izinli olmalı.
  assert.equal((await kancaCalistir(sb, ajanIstegi())).izin, true);
  await kancaCalistir(sb, ajanBaslar("ajan-2"));
  assert.equal((await kancaCalistir(sb, ajanIstegi())).izin, false);
});

test("süresi dolan ayrılmış yerler düşer", async (t) => {
  const sb = sandbox(t);
  const eski = Date.now() - 3 * 60000;
  const satirlar = [1, 2].map((i) => JSON.stringify({
    ts: eski + i, olay: "PreToolUse", session_id: SID, tool_name: "Agent", departman: "a", subagent_type: "isci-haiku",
  }));
  fs.writeFileSync(path.join(sb.veri, "olaylar.jsonl"), satirlar.join("\n") + "\n");
  assert.equal((await kancaCalistir(sb, ajanIstegi())).izin, true);
});

test("SessionEnd sonrası yeni oturum izin alır; Stop ajanları kapatmaz", async (t) => {
  const sb = sandbox(t);
  await kancaCalistir(sb, ajanIstegi());
  await kancaCalistir(sb, ajanBaslar("ajan-1"));
  await kancaCalistir(sb, ajanIstegi());
  await kancaCalistir(sb, ajanBaslar("ajan-2"));

  // Stop ajanları kapatmaz: aynı oturumdan yeni istek hâlâ reddedilir.
  await kancaCalistir(sb, { hook_event_name: "Stop", session_id: SID, cwd: KOK });
  assert.equal((await kancaCalistir(sb, ajanIstegi())).izin, false);

  // SessionEnd oturumun ajanlarını ve ayrılmış yerlerini kapatır.
  await kancaCalistir(sb, { hook_event_name: "SessionEnd", session_id: SID, cwd: KOK });
  assert.equal((await kancaCalistir(sb, ajanIstegi("oturum-2"))).izin, true);

  const olaylar = olaylariOku(sb);
  const d = c.durumuCikar(olaylar);
  assert.ok(d.ajanlar.filter((a) => a.oturum === SID).every((a) => a.durum === "kapandi"));
});

test("DUR (durduruldu:true) Agent isteğini reddeder", async (t) => {
  const sb = sandbox(t, { durduruldu: true });
  const s = await kancaCalistir(sb, ajanIstegi());
  assert.equal(s.izin, false);
  assert.match(s.neden, /DUR basılı/);
});

test("Bash ile sınır dosyası ve ofis adresi erişimi reddedilir", async (t) => {
  const sb = sandbox(t);
  const komutlar = [
    "curl -X POST http://127.0.0.1:4848/api/ayarlar -d '{}'",
    "curl http://localhost:4848/api/not",
    "echo {} > kurallar/ayarlar.json",
    "dir ofis\\veri",
    "cat ofis/veri/olaylar.jsonl",
  ];
  for (const command of komutlar) {
    const s = await kancaCalistir(sb, aracIstegi("Bash", { command }));
    assert.equal(s.izin, false, `reddedilmeliydi: ${command}`);
    assert.match(s.neden, /yalnız kullanıcı ofis ekranından/);
  }
});

test("PowerShell ile ofis\\veri erişimi reddedilir", async (t) => {
  const sb = sandbox(t);
  const s = await kancaCalistir(sb, aracIstegi("PowerShell", { command: "Get-Content ofis\\veri\\olaylar.jsonl" }));
  assert.equal(s.izin, false);
});

test("limit.js ve departman-uret.js komutları reddedilmez", async (t) => {
  const sb = sandbox(t);
  const izinli = ["node .claude/skills/sef/limit.js", "node ofis/departman-uret.js", "node ofis/departman-uret.js --kontrol"];
  for (const command of izinli) {
    const s = await kancaCalistir(sb, aracIstegi("Bash", { command }));
    assert.equal(s.izin, true, `izin verilmeliydi: ${command}`);
  }
});

test("WebFetch ile ofis adresine gitmek reddedilir, dış adres izinli", async (t) => {
  const sb = sandbox(t);
  for (const url of ["http://127.0.0.1:4848/api/ayarlar", "http://localhost:4848/api/not"]) {
    const s = await kancaCalistir(sb, aracIstegi("WebFetch", { url }));
    assert.equal(s.izin, false, `reddedilmeliydi: ${url}`);
  }
  const dis = await kancaCalistir(sb, aracIstegi("WebFetch", { url: "https://example.com/sayfa" }));
  assert.equal(dis.izin, true);
});

test("dep- ajanı başka departmanın dolabına erişemez", async (t) => {
  const sb = sandbox(t);
  const dep = (tool, input) => aracIstegi(tool, input, SID, { agent_id: "dep-ajan-1", agent_type: "dep-a" });

  const baska = await kancaCalistir(sb, dep("Read", { file_path: path.join(KOK, "departmanlar", "b", "dolap", "x") }));
  assert.equal(baska.izin, false);
  assert.match(baska.neden, /departmanlar\/a\//);

  const kendi = await kancaCalistir(sb, dep("Read", { file_path: path.join(KOK, "departmanlar", "a", "dolap", "x") }));
  assert.equal(kendi.izin, true);

  const disari = await kancaCalistir(sb, dep("Read", { file_path: path.join(KOK, "..", "disari.txt") }));
  assert.equal(disari.izin, false);
  assert.match(disari.neden, /proje klasöründe/);

  const arama = await kancaCalistir(sb, dep("Grep", { pattern: "x", path: "departmanlar/b" }));
  assert.equal(arama.izin, false);

  const arsiv = await kancaCalistir(sb, dep("Write", { file_path: path.join(KOK, "arsiv", "not.md") }));
  assert.equal(arsiv.izin, true);
});

test("departmanDenetle: araçlar yalnız izinli listeden", () => {
  const taban = {
    ad: "Test", gorev: "Bu departmanın görevi test amaçlıdır ve yeterince uzundur.",
    model: "haiku", calisanSayisi: 1, raporBicimi: "md", calisma: { tur: "istenince" },
  };
  const bash = c.departmanDenetle("test", { ...taban, araclar: ["Read", "Bash"] });
  assert.ok(bash.some((h) => /Bash ve PowerShell/.test(h)), "Bash reddedilmeliydi");
  assert.deepEqual(c.departmanDenetle("test", { ...taban, araclar: ["Read", "Grep", "WebSearch"] }), []);
});

test("SubagentStop: SONUÇ ve ÖZET ayrıştırması bozulmadı", async (t) => {
  const sb = sandbox(t);
  const son = "Bitti.\nSONUÇ: başarısız\nÖZET: Test hata verdi\nDETAY: satır";
  await kancaCalistir(sb, { hook_event_name: "SubagentStop", session_id: SID, agent_id: "ajan-1", last_assistant_message: son, cwd: KOK });
  const olay = olaylariOku(sb).pop();
  assert.equal(olay.olay, "SubagentStop");
  assert.equal(olay.basarisiz, true);
  assert.equal(olay.rapor, "Test hata verdi");
});

test("bayat kilit kırılır, taze kilit 2 sn sonra reddedilir", async (t) => {
  const sb = sandbox(t);
  const kilit = path.join(sb.veri, ".kilit");

  fs.mkdirSync(kilit);
  const eski = (Date.now() - 10000) / 1000;
  fs.utimesSync(kilit, eski, eski);
  const bayat = await kancaCalistir(sb, ajanIstegi());
  assert.equal(bayat.izin, true);
  assert.equal(fs.existsSync(kilit), false);

  fs.mkdirSync(kilit);
  const taze = await kancaCalistir(sb, ajanIstegi());
  assert.equal(taze.izin, false);
  assert.match(taze.neden, /kilidi alınamadı/);
  // Kilit için tek bekleme (2 sn) + süreç başlangıcı; çift bekleme olursa bu sınır aşılır.
  assert.ok(taze.sure >= 1900 && taze.sure < 3500, `süre ${taze.sure} ms`);
  fs.rmSync(kilit, { recursive: true, force: true });
});

test("hata olursa kanca sessizce çıkar", async (t) => {
  const sb = sandbox(t);
  const bozuk = await kancaCalistir(sb, null, "{{{ bozuk");
  assert.equal(bozuk.kod, 0);
  assert.equal(bozuk.izin, true);

  // Veri yolu bir dosya: veri klasörü oluşturulamaz, kanca hata vermeden çıkmalı.
  const dosya = path.join(sb.dir, "veri-degil");
  fs.writeFileSync(dosya, "x");
  const kirik = { ...sb, env: { ...sb.env, OFIS_VERI: dosya } };
  const s = await kancaCalistir(kirik, ajanIstegi());
  assert.equal(s.kod, 0);
  assert.equal(s.cikti, "");
  assert.ok(s.sure < 5000);
});

test("olay dosyası 5 MB'ı geçince tek eski kopyaya döner", () => {
  const veri = c.YOL.veri;
  fs.rmSync(veri, { recursive: true, force: true });
  fs.mkdirSync(veri, { recursive: true });
  const satir = JSON.stringify({ ts: Date.now(), olay: "Notification", session_id: "dolgu", girdi: "x".repeat(1000) }) + "\n";

  fs.writeFileSync(c.YOL.olaylar, satir.repeat(5500)); // yaklaşık 5,7 MB
  c.olayYaz({ ts: Date.now(), olay: "Stop", session_id: "yeni" });
  assert.ok(fs.statSync(c.YOL.olaylarEski).size > 5 * 1024 * 1024);
  assert.ok(fs.statSync(c.YOL.olaylar).size < 1000);

  fs.writeFileSync(c.YOL.olaylar, satir.repeat(5500));
  c.olayYaz({ ts: Date.now(), olay: "Stop", session_id: "yeni" });
  const dosyalar = fs.readdirSync(veri).filter((f) => f.startsWith("olaylar")).sort();
  assert.deepEqual(dosyalar, ["olaylar.1.jsonl", "olaylar.jsonl"]);
});

test("döndürülen eski dosyanın sonu da okunur (aktif ajan kaybolmaz)", () => {
  const veri = c.YOL.veri;
  fs.rmSync(veri, { recursive: true, force: true });
  fs.mkdirSync(veri, { recursive: true });
  const dolgu = JSON.stringify({ ts: Date.now() - 1000, olay: "Notification", session_id: "dolgu", girdi: "y".repeat(500) }) + "\n";
  const baslangic = JSON.stringify({
    ts: Date.now() - 1000, olay: "SubagentStart", session_id: "eski", agent_id: "eski-ajan", agent_type: "isci-haiku",
  }) + "\n";
  fs.writeFileSync(c.YOL.olaylarEski, dolgu.repeat(20) + baslangic);
  fs.writeFileSync(c.YOL.olaylar, JSON.stringify({ ts: Date.now(), olay: "Stop", session_id: "eski" }) + "\n");

  const olaylar = c.sonOlaylar();
  assert.ok(olaylar.some((o) => o.agent_id === "eski-ajan"));
  const ajan = c.durumuCikar(olaylar).ajanlar.find((a) => a.id === "eski-ajan");
  assert.equal(ajan.durum, "calisiyor");
  assert.equal(c.aktifAjanSayisi(), 1);
});
