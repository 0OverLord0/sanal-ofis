// Ofisin ortak parçası: dosya yolları, ayarlar, departmanlar, limit ve olaylar.
// Sunucu, kanca, limit okuyucu ve departman üretici bu dosyayı kullanır.
// Dış paket yok; yalnızca Node.
"use strict";

const fs = require("fs");
const path = require("path");

const KOK = path.resolve(__dirname, "..");
// Testler gerçek veriyi kirletmesin diye veri klasörü ve ayar dosyası ortam değişkeniyle seçilebilir.
const VERI = process.env.OFIS_VERI ? path.resolve(process.env.OFIS_VERI) : path.join(KOK, "ofis", "veri");
const YOL = {
  kok: KOK,
  ayarlar: process.env.OFIS_AYARLAR ? path.resolve(process.env.OFIS_AYARLAR) : path.join(KOK, "kurallar", "ayarlar.json"),
  departmanlar: path.join(KOK, "departmanlar"),
  arsiv: path.join(KOK, "arsiv"),
  raporlar: path.join(KOK, "raporlar"),
  ajanlar: path.join(KOK, ".claude", "agents"),
  veri: VERI,
  olaylar: path.join(VERI, "olaylar.jsonl"),
  olaylarEski: path.join(VERI, "olaylar.1.jsonl"), // döndürülmüş eski olay dosyası (tek kopya)
  limit: path.join(VERI, "limit.json"),
  mesajlar: path.join(VERI, "ekran-mesajlari.jsonl"),
  kilit: path.join(VERI, ".kilit"),
  uyarilar: path.join(VERI, "limit-uyarilari.json"), // hangi oturuma hangi basamak söylendi
  adhd: path.join(KOK, ".claude", "skills", "i-have-adhd", "SKILL.md"),
};

// Sınır denetiminin zamanlama ayarları.
const REZERV_DK = 2; // izin verilen ama SubagentStart'ı gelmemiş Agent isteği bu kadar dakika yer tutar
const KILIT_BEKLE_MS = 2000; // kilit için en çok bu kadar beklenir
const KILIT_BAYAT_MS = 5000; // bu süreden eski kilit klasörü kırılır
const OLAY_ESIK_BAYT = 5 * 1024 * 1024; // olay dosyası bu boyutu geçince döndürülür

const LIMIT_YARI = 50; // ilk uyarı basamağı; dikkat ve dur eşikleri ekrandan ayarlanır
const YARIDAN_SONRA_AJAN = 3; // bu basamaktan sonra aynı anda en fazla ajan

const VARSAYILAN_AYAR = {
  limitDikkat: 70,
  limitDur: 85,
  ayniAndaEnFazla: 2,
  durduruldu: false,
  varsayilanModel: "haiku",
  gorunum: "izometrik",
  guncellemeKontrolu: true, // false ise GitHub'a hiç istek atılmaz ve güncelleme şeridi çıkmaz
};

const GENEL_AJANLAR = ["isci-haiku", "isci-haiku-dikkatli", "isci-sonnet", "ara-sef"];
const ESYALAR = ["bitki", "tahta", "kanepe", "harita", "ekran", "kahve"];
const MODELLER = ["haiku", "sonnet"];
const EFORLAR = ["low", "medium", "high"];
const AJAN_ARACLARI = ["Agent", "Task"]; // eski ve yeni ad
// Departman ajanına verilebilecek araçlar. Komut çalıştıran araçlar (Bash, PowerShell) yoktur.
const DEPARTMAN_ARACLARI = ["Read", "Write", "Edit", "Glob", "Grep", "WebSearch", "WebFetch", "NotebookEdit"];

function jsonOku(dosya, yedek) {
  try {
    return JSON.parse(fs.readFileSync(dosya, "utf-8"));
  } catch {
    return yedek;
  }
}

function veriKlasoru() {
  fs.mkdirSync(YOL.veri, { recursive: true });
}

// ---------- Ayarlar ----------

function ayarlariOku() {
  return { ...VARSAYILAN_AYAR, ...jsonOku(YOL.ayarlar, {}) };
}

// Ekrandan gelen ayarı denetler; hatalı alanı reddeder.
function ayarDenetle(gelen) {
  const a = ayarlariOku();
  const hatalar = [];
  const sayi = (ad, min, max) => {
    if (gelen[ad] === undefined) return;
    const v = Number(gelen[ad]);
    if (!Number.isInteger(v) || v < min || v > max) hatalar.push(`${ad} ${min}-${max} arası tam sayı olmalı`);
    else a[ad] = v;
  };
  sayi("limitDikkat", 10, 99);
  sayi("limitDur", 10, 100);
  sayi("ayniAndaEnFazla", 1, 10);
  if (gelen.durduruldu !== undefined) a.durduruldu = !!gelen.durduruldu;
  if (gelen.varsayilanModel !== undefined) {
    if (MODELLER.includes(gelen.varsayilanModel)) a.varsayilanModel = gelen.varsayilanModel;
    else hatalar.push("varsayilanModel haiku ya da sonnet olmalı");
  }
  if (gelen.gorunum !== undefined) {
    if (["3d", "izometrik", "tepeden"].includes(gelen.gorunum)) a.gorunum = gelen.gorunum;
    else hatalar.push("gorunum 3d, izometrik ya da tepeden olmalı");
  }
  if (gelen.guncellemeKontrolu !== undefined) {
    if (typeof gelen.guncellemeKontrolu === "boolean") a.guncellemeKontrolu = gelen.guncellemeKontrolu;
    else hatalar.push("guncellemeKontrolu true ya da false olmalı");
  }
  if (a.limitDikkat >= a.limitDur) hatalar.push("dikkat eşiği dur eşiğinden küçük olmalı");
  return { ayar: a, hatalar };
}

function ayarlariYaz(a) {
  fs.writeFileSync(YOL.ayarlar, JSON.stringify(a, null, 2) + "\n");
}

// ---------- Departmanlar ----------

function departmanDenetle(id, d) {
  const h = [];
  if (!/^[a-z0-9][a-z0-9-]{0,30}$/.test(id)) h.push("klasör adı küçük harf, rakam ve tire olmalı (Türkçe harf ve boşluk yok)");
  if (!d || typeof d !== "object") return ["departman.json okunamadı ya da geçersiz JSON"];
  if (!d.ad || typeof d.ad !== "string") h.push("ad eksik");
  if (!d.gorev || typeof d.gorev !== "string" || d.gorev.length < 20) h.push("gorev eksik ya da çok kısa");
  if (!MODELLER.includes(d.model)) h.push("model haiku ya da sonnet olmalı");
  if (d.efor !== undefined && !EFORLAR.includes(d.efor)) h.push("efor low, medium ya da high olmalı");
  if (!Number.isInteger(d.calisanSayisi) || d.calisanSayisi < 1 || d.calisanSayisi > 6) h.push("calisanSayisi 1-6 arası olmalı");
  if (d.araclar !== undefined) {
    if (!Array.isArray(d.araclar)) h.push("araclar liste olmalı");
    else if (d.araclar.some((x) => AJAN_ARACLARI.includes(x))) h.push("araclar içinde Agent/Task olamaz (departman ajan başlatamaz)");
    else if (d.araclar.some((x) => !DEPARTMAN_ARACLARI.includes(x)))
      h.push("araclar yalnız şunlardan olabilir: " + DEPARTMAN_ARACLARI.join(", ") + " (Bash ve PowerShell departman ajanına verilemez)");
  }
  const c = d.calisma || {};
  if (!["istenince", "gunluk"].includes(c.tur)) h.push("calisma.tur istenince ya da gunluk olmalı");
  if (c.tur === "gunluk") {
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(c.saat || "")) h.push("calisma.saat SS:DD olmalı (ör. 09:00)");
    if (!c.gorev) h.push("günlük çalışmada calisma.gorev gerekli");
  }
  if (!d.raporBicimi) h.push("raporBicimi eksik");
  const g = d.gorunum || {};
  if (g.renk !== undefined && !/^#[0-9a-fA-F]{6}$/.test(g.renk)) h.push("gorunum.renk #rrggbb olmalı");
  if (g.esyalar !== undefined && (!Array.isArray(g.esyalar) || g.esyalar.some((e) => !ESYALAR.includes(e))))
    h.push("gorunum.esyalar yalnızca: " + ESYALAR.join(", "));
  return h;
}

function departmanlariOku() {
  let klasorler = [];
  try {
    klasorler = fs.readdirSync(YOL.departmanlar, { withFileTypes: true })
      .filter((e) => e.isDirectory() && !e.name.startsWith("_") && !e.name.startsWith("."))
      .map((e) => e.name)
      .sort();
  } catch {}
  return klasorler.map((id) => {
    const d = jsonOku(path.join(YOL.departmanlar, id, "departman.json"), null);
    const hatalar = departmanDenetle(id, d);
    return { id, ...(d || {}), hatalar, dolap: dolapListesi(path.join(YOL.departmanlar, id, "dolap")) };
  });
}

function dolapListesi(klasor) {
  const sonuc = [];
  const gez = (k, on) => {
    let ic = [];
    try { ic = fs.readdirSync(k, { withFileTypes: true }); } catch { return; }
    for (const e of ic) {
      if (e.name.startsWith(".")) continue;
      const tam = path.join(k, e.name);
      if (e.isDirectory()) gez(tam, on + e.name + "/");
      else {
        let boyut = 0;
        try { boyut = fs.statSync(tam).size; } catch {}
        sonuc.push({ ad: on + e.name, boyut });
      }
      if (sonuc.length > 200) return;
    }
  };
  gez(klasor, "");
  return sonuc;
}

// ---------- Limit ----------

// Durum çubuğu betiğinin yazdığı limit verisini okur.
function limitiOku(simdi = Date.now()) {
  let j, stat;
  try {
    stat = fs.statSync(YOL.limit);
    j = JSON.parse(fs.readFileSync(YOL.limit, "utf-8"));
  } catch {
    return { var: false };
  }
  const oku = (o) => {
    if (!o || typeof o.used_percentage !== "number") return null;
    const reset = typeof o.resets_at === "number" ? o.resets_at : null;
    return { yuzde: Math.round(o.used_percentage), sifirlanma: reset, gecmis: reset !== null && reset * 1000 <= simdi };
  };
  const rl = j.rate_limits || {};
  return {
    var: true,
    yasDakika: Math.round((simdi - stat.mtimeMs) / 60000),
    besSaat: oku(rl.five_hour),
    hafta: oku(rl.seven_day),
  };
}

// Limit ve ayarlara göre karar: NORMAL / DIKKAT / DUR / BILINMIYOR.
function kararVer(limit, ayar, eskiDakika = 15) {
  if (ayar.durduruldu) return { karar: "DUR", neden: "ekrandan DUR basıldı" };
  if (!limit.var) return { karar: "BILINMIYOR", neden: "limit verisi yok" };
  const gecerli = [limit.besSaat, limit.hafta].filter((v) => v && !v.gecmis).map((v) => v.yuzde);
  if (!gecerli.length) return { karar: "BILINMIYOR", neden: "limit verisi yok ya da sıfırlanmış" };
  const enYuksek = Math.max(...gecerli);
  if (enYuksek >= ayar.limitDur) return { karar: "DUR", neden: `limit %${enYuksek}` };
  if (enYuksek >= ayar.limitDikkat) return { karar: "DIKKAT", neden: `limit %${enYuksek}` };
  if (limit.yasDakika > eskiDakika) return { karar: "DIKKAT", neden: `veri ${limit.yasDakika} dk eski` };
  return { karar: "NORMAL", neden: `limit %${enYuksek}` };
}

// Limit basamağı: 0 rahat, 1 yarıyı geçti, 2 dikkat, 3 dur.
function limitBasamagi(yuzde, ayar) {
  if (yuzde >= ayar.limitDur) return 3;
  if (yuzde >= ayar.limitDikkat) return 2;
  return yuzde >= LIMIT_YARI ? 1 : 0;
}

// Aynı anda en fazla ajan: ekrandaki sayı, limit basamağı yükseldikçe düşer (DUR'u kararVer uygular).
function ajanSiniri(limit, ayar) {
  const yuzdeler = [limit.besSaat, limit.hafta].filter((v) => v && !v.gecmis).map((v) => v.yuzde);
  const basamak = limitBasamagi(Math.max(0, ...yuzdeler), ayar);
  if (basamak >= 2) return 1;
  return basamak === 1 ? Math.min(YARIDAN_SONRA_AJAN, ayar.ayniAndaEnFazla) : ayar.ayniAndaEnFazla;
}

// Limit yeni bir basamağa çıktıysa sohbette gösterilecek uyarıyı döndürür, yoksa null.
// Her basamak oturum ve limit dönemi başına bir kez söylenir; limit sıfırlanınca yeniden başlar.
function limitUyarisi(oturum, limit, ayar) {
  if (!limit.var) return null;
  const kayit = jsonOku(YOL.uyarilar, {});
  const eski = kayit[oturum] || {};
  const yeni = { ...eski };
  const satirlar = [];
  for (const [alan, ad] of [["besSaat", "5 saatlik"], ["hafta", "Haftalık"]]) {
    const v = limit[alan];
    if (!v || v.gecmis) continue;
    const basamak = limitBasamagi(v.yuzde, ayar);
    const o = eski[alan];
    // Sıfırlanma zamanı birkaç saniye oynayabilir; 10 dakikaya kadar fark aynı dönem sayılır.
    const soylenen = o && Math.abs((o.sifirlanma || 0) - (v.sifirlanma || 0)) < 600 ? o.basamak : 0;
    if (basamak <= soylenen) continue;
    yeni[alan] = { sifirlanma: v.sifirlanma, basamak };
    const ne = [
      "",
      `Bundan sonra aynı anda en fazla ${ajanSiniri(limit, ayar)} ajan çalışır.`,
      `Dikkat eşiği (%${ayar.limitDikkat}) aşıldı: artık tek ajan çalışır.`,
      `Dur eşiği (%${ayar.limitDur}) aşıldı: yeni ajan başlatılmaz, iş güvenli noktada bırakılır.`,
    ][basamak];
    const zaman = v.sifirlanma
      ? ` Sıfırlanma: ${new Date(v.sifirlanma * 1000).toLocaleString("tr-TR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}.` : "";
    satirlar.push(`${ad} limit %${v.yuzde}. ${ne}${zaman}`);
  }
  if (!satirlar.length) return null;
  delete kayit[oturum];
  kayit[oturum] = yeni;
  const son = Object.fromEntries(Object.entries(kayit).slice(-20)); // eski oturumlar birikmesin
  veriKlasoru();
  fs.writeFileSync(YOL.uyarilar, JSON.stringify(son));
  return "⚠ LİMİT UYARISI: " + satirlar.join(" ");
}

// ---------- Olaylar ----------

// ---------- Kilit ----------

// Kilit bir klasördür: mkdir atomiktir, iki süreç aynı anda oluşturamaz.
// Aynı süreçte iç içe çağrılırsa kilidi yeniden almaya çalışmaz (kendini kilitlemesin).
const KILIT_ALINAMADI = Symbol("kilit-alinamadi");
let kilitTutuluyor = false;

function bekle(ms) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

// Bayat (KILIT_BAYAT_MS'den eski) kilidi kırar. Kilit kalktıysa da true döner ki hemen yeniden denensin.
function bayatKilidiKir() {
  try {
    if (Date.now() - fs.statSync(YOL.kilit).mtimeMs <= KILIT_BAYAT_MS) return false;
  } catch {
    return true;
  }
  try { fs.rmdirSync(YOL.kilit); } catch {}
  return true;
}

// `is` işlevini kilit altında çalıştırır ve sonucunu döndürür.
// En çok KILIT_BEKLE_MS bekler; alınamazsa KILIT_ALINAMADI döner ve `is` çalışmaz.
function kilitliCalistir(is) {
  if (kilitTutuluyor) return is();
  veriKlasoru();
  const bitis = Date.now() + KILIT_BEKLE_MS;
  for (;;) {
    try {
      fs.mkdirSync(YOL.kilit);
      break;
    } catch (e) {
      if (e.code !== "EEXIST") throw e;
      if (bayatKilidiKir()) continue;
      if (Date.now() >= bitis) return KILIT_ALINAMADI;
      bekle(15 + Math.floor(Math.random() * 25));
    }
  }
  kilitTutuluyor = true;
  try {
    return is();
  } finally {
    kilitTutuluyor = false;
    try { fs.rmdirSync(YOL.kilit); } catch {}
  }
}

// ---------- Olaylar ----------

// Olay dosyası eşiği aşmışsa tek eski kopya olarak döndürür (önceki kopya yerine geçer).
function olayDosyasiniDondur() {
  try {
    if (fs.statSync(YOL.olaylar).size > OLAY_ESIK_BAYT) fs.renameSync(YOL.olaylar, YOL.olaylarEski);
  } catch {}
}

function olayEkle(satir) {
  olayDosyasiniDondur();
  fs.appendFileSync(YOL.olaylar, satir);
}

function olayYaz(olay) {
  veriKlasoru();
  const satir = JSON.stringify(olay) + "\n";
  // Kilit alınamazsa olay yine de yazılır (ikinci kez beklemeden); olay günlüğü tek başına karar vermez.
  if (kilitliCalistir(() => olayEkle(satir)) === KILIT_ALINAMADI) olayEkle(satir);
}

// Kilidi beklemeden yazar. Kilit alınamadığında, kararın kendisi zaten reddedildiğinde kullanılır.
function olayYazKilitsiz(olay) {
  veriKlasoru();
  olayEkle(JSON.stringify(olay) + "\n");
}

// Dosyanın sonundan en fazla `bayt` kadarını metin olarak okur. Kırpıldıysa ilk yarım satırı atar.
function dosyaSonu(dosya, bayt) {
  let fd;
  try {
    fd = fs.openSync(dosya, "r");
    const boyut = fs.fstatSync(fd).size;
    const bas = Math.max(0, boyut - bayt);
    const tampon = Buffer.alloc(boyut - bas);
    fs.readSync(fd, tampon, 0, tampon.length, bas);
    let metin = tampon.toString("utf-8");
    if (bas > 0) metin = metin.slice(metin.indexOf("\n") + 1);
    return metin;
  } catch {
    return "";
  } finally {
    if (fd !== undefined) try { fs.closeSync(fd); } catch {}
  }
}

// Dosyanın sonundan en fazla `bayt` kadarını okur (dosya büyüse de hızlı kalır).
// Güncel dosya kısaysa eski (döndürülmüş) dosyanın sonundan kalanı tamamlar; aktif ajan bilgisi kaybolmaz.
function sonOlaylar(bayt = 512 * 1024) {
  const yeni = dosyaSonu(YOL.olaylar, bayt);
  const kalan = bayt - Buffer.byteLength(yeni);
  const eski = kalan > 0 ? dosyaSonu(YOL.olaylarEski, kalan) : "";
  const metin = eski && !eski.endsWith("\n") ? eski + "\n" + yeni : eski + yeni;
  return metin.split("\n").filter(Boolean).map((s) => { try { return JSON.parse(s); } catch { return null; } }).filter(Boolean);
}

// Olaylardan ofisin anlık durumunu çıkarır: oturumlar (şefler) ve çalışanlar.
const UNUTMA_DK = 60; // bu kadar sessiz kalan ajan "kayıp" sayılır

// Olaylardan ofisin anlık durumunu çıkarır: oturumlar (şefler), çalışanlar ve ayrılmış yerler.
// Ayrılmış yer: izin verilmiş ama SubagentStart'ı henüz gelmemiş Agent isteği (REZERV_DK dakika geçerli).
// SubagentStart gelince ayrılmış yer o ajana dönüşür; böylece aynı istek iki kez sayılmaz.
function durumuCikar(olaylar, simdi = Date.now()) {
  const oturumlar = {};
  const ajanlar = {};
  const rezervler = {}; // oturum → ayrılmış yerler (kendi kuyruğu)
  const rezervSuresi = REZERV_DK * 60000;
  for (const o of olaylar) {
    const sid = o.session_id || "bilinmiyor";
    const ot = (oturumlar[sid] = oturumlar[sid] || { id: sid, durum: "bosta", sonIs: "", son: o.ts, cwd: o.cwd });
    ot.son = o.ts;
    if (o.agent_id) {
      const a = ajanlar[o.agent_id];
      if (a) {
        a.son = o.ts;
        if (o.olay === "PreToolUse") { a.sonIs = ozet(o); a.durum = "calisiyor"; if (o.arsiv) a.arsivde = o.ts; }
        if (o.olay === "PermissionRequest" || o.olay === "Notification") a.durum = "bekliyor";
      }
    }
    switch (o.olay) {
      case "SessionStart": ot.durum = "bosta"; break;
      case "UserPromptSubmit": ot.durum = "calisiyor"; ot.sonIs = "kullanıcının isteği üzerinde"; break;
      case "PreToolUse":
        if (!o.agent_id) {
          ot.durum = "calisiyor"; ot.sonIs = ozet(o);
          // Reddedilen istek yer ayırmaz; yalnız izin verilen Agent isteği ayrılmış yer olur.
          if (AJAN_ARACLARI.includes(o.tool_name) && !o.reddedildi) {
            (rezervler[sid] = rezervler[sid] || []).push({ ts: o.ts, departman: o.departman, tip: o.subagent_type });
          }
        }
        break;
      case "PermissionRequest": case "Notification":
        if (!o.agent_id) ot.durum = "bekliyor";
        break;
      case "Stop": ot.durum = "bosta"; ot.sonIs = "işi bitirdi"; break;
      case "SessionEnd": {
        // Oturum kapandıysa onun ajanları ve ayrılmış yerleri de kapanır (hayalet ajan kalmaz).
        ot.durum = "kapandi";
        delete rezervler[sid];
        for (const a of Object.values(ajanlar)) {
          if (a.oturum === sid && (a.durum === "calisiyor" || a.durum === "bekliyor")) a.durum = "kapandi";
        }
        break;
      }
      case "SubagentStart": {
        const tip = o.agent_type || "";
        const kuyruk = (rezervler[sid] || []).filter((r) => o.ts - r.ts <= rezervSuresi);
        // Önce tipi tutan yer aranır; tip eşleşmezse en eski yer bu ajana aittir.
        let i = kuyruk.findIndex((k) => !k.tip || k.tip === tip);
        if (i < 0 && kuyruk.length) i = 0;
        const es = i >= 0 ? kuyruk.splice(i, 1)[0] : null;
        rezervler[sid] = kuyruk;
        let departman = tip.startsWith("dep-") ? tip.slice(4) : (es && es.departman) || "genel";
        ajanlar[o.agent_id] = { id: o.agent_id, oturum: sid, tip, departman, durum: "calisiyor", sonIs: "göreve başladı", basladi: o.ts, son: o.ts };
        break;
      }
      case "SubagentStop": {
        const a = ajanlar[o.agent_id];
        if (a) { a.durum = o.basarisiz ? "basarisiz" : "bitti"; a.bitti = o.ts; a.sonIs = o.rapor ? o.rapor : "işi bitirdi"; }
        break;
      }
    }
  }
  // Çok uzun süre ses vermeyen ajanı çalışıyor sayma.
  for (const a of Object.values(ajanlar)) {
    if ((a.durum === "calisiyor" || a.durum === "bekliyor") && simdi - a.son > UNUTMA_DK * 60000) a.durum = "kayip";
  }
  // Hâlâ geçerli (süresi dolmamış) ayrılmış yerler.
  let ayrilmisYer = 0;
  for (const kuyruk of Object.values(rezervler)) {
    ayrilmisYer += kuyruk.filter((r) => simdi - r.ts <= rezervSuresi).length;
  }
  return { oturumlar: Object.values(oturumlar), ajanlar: Object.values(ajanlar), ayrilmisYer };
}

// Aynı anda çalışan sayısı: çalışan + bekleyen ajanlar + ayrılmış yerler (tüm oturumlar).
function aktifAjanSayisi(simdi = Date.now()) {
  const d = durumuCikar(sonOlaylar(), simdi);
  return d.ajanlar.filter((a) => a.durum === "calisiyor" || a.durum === "bekliyor").length + d.ayrilmisYer;
}

function ozet(o) {
  const t = o.tool_name || "";
  const g = o.girdi || "";
  const ad = {
    Read: "okuyor", Write: "yazıyor", Edit: "düzenliyor", Glob: "dosya arıyor", Grep: "içerik arıyor",
    WebSearch: "internette arıyor", WebFetch: "sayfa okuyor", Bash: "komut çalıştırıyor",
    Agent: "görev veriyor", Task: "görev veriyor",
  }[t] || t;
  return g ? `${ad}: ${g}` : ad;
}

// ---------- Ekran mesajları (ekran → şef) ----------

function ekranMesajiYaz(tur, metin) {
  veriKlasoru();
  fs.appendFileSync(YOL.mesajlar, JSON.stringify({ ts: Date.now(), tur, metin: String(metin || "").slice(0, 2000) }) + "\n");
}

// Okunmamış mesajları döndürür ve okundu işaretler.
function ekranMesajlariniAl() {
  const imlec = path.join(YOL.veri, "ekran-mesajlari.okundu");
  let son = 0;
  try { son = Number(fs.readFileSync(imlec, "utf-8")) || 0; } catch {}
  let satirlar = [];
  try { satirlar = fs.readFileSync(YOL.mesajlar, "utf-8").split("\n").filter(Boolean); } catch { return []; }
  const yeni = satirlar.map((s) => { try { return JSON.parse(s); } catch { return null; } }).filter((m) => m && m.ts > son);
  if (yeni.length) {
    veriKlasoru();
    fs.writeFileSync(imlec, String(Math.max(...yeni.map((m) => m.ts))));
  }
  return yeni;
}

module.exports = {
  YOL, GENEL_AJANLAR, ESYALAR, AJAN_ARACLARI, DEPARTMAN_ARACLARI,
  jsonOku, ayarlariOku, ayarDenetle, ayarlariYaz,
  departmanlariOku, departmanDenetle, dolapListesi,
  limitiOku, kararVer, ajanSiniri, limitUyarisi,
  kilitliCalistir, KILIT_ALINAMADI,
  olayYaz, olayYazKilitsiz, sonOlaylar, durumuCikar, aktifAjanSayisi,
  ekranMesajiYaz, ekranMesajlariniAl,
};
