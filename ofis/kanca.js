#!/usr/bin/env node
// Claude Code olay kancası. Her olayı ofis/veri/olaylar.jsonl dosyasına yazar;
// ofis ekranı karakterleri buradan yürütür.
// Ayrıca yeni ajan başlatma isteğini sınırlara göre denetler:
//   - ekrandan DUR basılıysa ya da limit DUR eşiğindeyse reddeder,
//   - aynı anda çalışan ajan sayısı sınıra ulaştıysa reddeder (ayrılmış yerler dahil),
// Claude'un sınır dosyasına ve ofis adresine komutla ya da WebFetch ile erişmesini engeller,
// departman ajanlarının başka departmanın dolabına erişmesini engeller.
// Limit yeni bir basamağa çıkınca (%50, dikkat, dur) kullanıcıyı sohbette uyarır,
// oturum başında i-have-adhd yazım düzenini genel şefe verir.
// Hata olursa sessizce çıkar; Claude Code'un işini asla bozmaz.
"use strict";

const fs = require("fs");
const path = require("path");

// Sınır anahtarları: Bash/PowerShell komutunda bunlardan biri geçerse istek reddedilir.
// Bu derinlemesine savunmadır, kusursuz değildir: komut kabuk değişkenleriyle ya da
// başka bir adresle (ör. 0.0.0.0:4848, [::1]) yazılarak bu liste aşılabilir. Asıl güvence,
// kurallar/ayarlar.json dosyasının yalnız kullanıcının ofis ekranından yazılmasıdır.
const SINIR_ANAHTARLARI = ["ayarlar.json", "/api/ayarlar", "/api/not", "127.0.0.1:4848", "localhost:4848", "ofis/veri", "ofis\\veri"];
const SINIR_MESAJI = "Sınırları yalnız kullanıcı ofis ekranından değiştirir; bu dosya ya da adrese Claude erişemez.";
const DOLAP_ARACLARI = ["Read", "Glob", "Grep", "Edit", "Write", "NotebookEdit"];
const KILIT_MESAJI = "Ofis sınır kilidi alınamadı; birkaç saniye sonra tekrar dene.";

function girdiOku() {
  try { return JSON.parse(fs.readFileSync(0, "utf-8") || "{}"); } catch { return {}; }
}

function kisalt(s, n = 80) {
  s = String(s || "").replace(/\s+/g, " ").trim();
  return s.length > n ? s.slice(0, n - 1) + "…" : s;
}

function main() {
  const c = require(path.join(__dirname, "cekirdek.js"));
  const g = girdiOku();
  const olayAdi = g.hook_event_name || process.argv[2] || "bilinmiyor";
  const ti = g.tool_input || {};
  const kok = c.YOL.kok;
  const goreli = (p) => (p ? path.relative(kok, path.resolve(g.cwd || kok, p)) : "");

  const olay = {
    ts: Date.now(),
    olay: olayAdi,
    session_id: g.session_id,
    cwd: g.cwd,
    agent_id: g.agent_id,
    agent_type: g.agent_type,
    tool_name: g.tool_name,
  };

  if (olayAdi === "PreToolUse") {
    const dosya = ti.file_path || ti.path || ti.notebook_path;
    if (dosya) olay.girdi = kisalt(goreli(dosya), 60);
    else if (ti.query) olay.girdi = kisalt(ti.query, 60);
    else if (ti.url) olay.girdi = kisalt(ti.url, 60);
    else if (ti.pattern) olay.girdi = kisalt(ti.pattern, 60);
    else if (ti.description) olay.girdi = kisalt(ti.description, 60);
    else if (ti.command) olay.girdi = kisalt(ti.command, 40);
    if (dosya && goreli(dosya).split(path.sep)[0] === "arsiv") olay.arsiv = true;

    const red = preToolUseKarari(c, g, ti, olay);
    // Uyarı yalnız genel şefe gider; alt ajanın çağrısında kullanıcıya ulaşmadan harcanmasın.
    const uyari = g.agent_id ? null : uyariAl(c, g);
    yanitYaz("PreToolUse", uyari, red ? { permissionDecision: "deny", permissionDecisionReason: red } : {});
    return;
  } else if (olayAdi === "UserPromptSubmit") {
    yanitYaz(olayAdi, uyariAl(c, g));
  } else if (olayAdi === "SessionStart") {
    yanitYaz(olayAdi, null, { additionalContext: adhdMetni(c) });
  } else if (olayAdi === "SubagentStop") {
    const son = String(g.last_assistant_message || "");
    const sonuc = /SONUÇ:\s*(başarılı|başarısız)/i.exec(son);
    if (sonuc) olay.basarisiz = /başarısız/i.test(sonuc[1]);
    const oz = /ÖZET:\s*([^\n]+)/i.exec(son);
    if (oz) olay.rapor = kisalt(oz[1], 120);
  } else if (olayAdi === "Notification") {
    olay.girdi = kisalt(g.message || g.notification_type, 80);
  }

  c.olayYaz(olay);
}

function uyariAl(c, g) {
  try { return c.limitUyarisi(g.session_id || "bilinmiyor", c.limitiOku(), c.ayarlariOku()); } catch { return null; }
}

// Kanca yanıtı: uyarı hem kullanıcıya (systemMessage) hem şefe (additionalContext) gider.
// Bazı uygulamalar systemMessage göstermez; o yüzden şef de söyler. Söylenecek bir şey yoksa çıktı yok.
function yanitYaz(olayAdi, uyari, ek = {}) {
  const ozel = { ...ek };
  if (uyari) ozel.additionalContext = uyari + "\nBu uyarıyı bir sonraki mesajının ilk satırında kullanıcıya kısaca söyle (kullanıcının dilinde); kullanıcı ofis ekranına bakmıyor olabilir.";
  if (!Object.values(ozel).some(Boolean)) return;
  const yanit = { hookSpecificOutput: { hookEventName: olayAdi, ...ozel } };
  if (uyari) yanit.systemMessage = uyari;
  process.stdout.write(JSON.stringify(yanit));
}

// i-have-adhd becerisinin kuralları (baştaki YAML bölümü olmadan). Dosya yoksa null.
function adhdMetni(c) {
  let govde;
  try { govde = fs.readFileSync(c.YOL.adhd, "utf-8").replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, "").trim(); } catch { return null; }
  return "ADHD DÜZENİ AÇIK. Aşağıdaki yazım kuralları kullanıcıya yazdığın her mesajda geçerlidir. " +
    "Kullanıcının dilinde yaz. Ofisin kendi kuralları (onaylar, rapor biçimi) önceliklidir. " +
    'Kullanıcı "adhd düzenini kapat" ya da "normal mode" derse bu oturumda bırak.\n\n' + govde;
}

// PreToolUse kararını verir ve olayı yazar. Dönüş: reddetme gerekçesi ya da null (izin).
function preToolUseKarari(c, g, ti, olay) {
  const red = aracRedDenetle(c, g, ti);
  if (red || !c.AJAN_ARACLARI.includes(g.tool_name)) {
    if (red) olay.reddedildi = red;
    c.olayYaz(olay);
    return red;
  }

  const m = /DEPARTMAN:\s*([a-z0-9-]+)/i.exec(ti.prompt || "");
  olay.departman = m ? m[1].toLowerCase() : null;
  olay.subagent_type = ti.subagent_type || null;
  // Denetim ve yazma tek kilit altında: eşzamanlı istekler birbirinin yerini görmeden geçmez.
  // İzin verilen istek burada ayrılmış yer olarak yazılır; reddedilen istek yer ayırmaz.
  const sonuc = c.kilitliCalistir(() => {
    const r = sinirDenetle(c);
    if (r) olay.reddedildi = r;
    c.olayYaz(olay);
    return r;
  });
  if (sonuc !== c.KILIT_ALINAMADI) return sonuc;
  olay.reddedildi = KILIT_MESAJI;
  c.olayYazKilitsiz(olay); // kilit zaten alınamadı; yeniden beklemeden yaz
  return KILIT_MESAJI;
}

function sinirDenetle(c) {
  const ayar = c.ayarlariOku();
  const limit = c.limitiOku();
  const { karar, neden } = c.kararVer(limit, ayar);
  if (ayar.durduruldu) return "Ofis ekranından DUR basılı. Yeni ajan başlatılamaz; kullanıcıya söyle ve bekle.";
  if (karar === "DUR") return `Limit dur eşiğinde (${neden}). Yeni ajan başlatma; DURUM.md'yi güncelle ve kullanıcıya söyle.`;
  const aktif = c.aktifAjanSayisi();
  const sinir = c.ajanSiniri(limit, ayar);
  if (aktif >= sinir)
    return `Aynı anda en fazla ${sinir} ajan çalışabilir (şu an ${aktif}${sinir < ayar.ayniAndaEnFazla ? `, ${neden} olduğu için azaltıldı` : ""}). Çalışanlardan birinin bitmesini bekle, sonra tekrar dene.`;
  return null;
}

// Araç çağrısı sınır ihlali mi? Dönüş: reddetme gerekçesi ya da null.
function aracRedDenetle(c, g, ti) {
  const ad = g.tool_name || "";
  if (ad === "Bash" || ad === "PowerShell") {
    const komut = String(ti.command || "").toLowerCase();
    if (SINIR_ANAHTARLARI.some((k) => komut.includes(k))) return SINIR_MESAJI;
  }
  if (ad === "WebFetch" && sinirAdresiMi(ti.url)) return SINIR_MESAJI;
  if (/^dep-/.test(g.agent_type || "") && DOLAP_ARACLARI.includes(ad)) return dolapRedDenetle(c, g, ti);
  return null;
}

// Ofisin kendi sınır adresi (127.0.0.1 ya da localhost, port 4848) mi?
function sinirAdresiMi(url) {
  const metin = String(url || "");
  try {
    const u = new URL(metin);
    return ["127.0.0.1", "localhost"].includes(u.hostname) && u.port === "4848";
  } catch {
    return /(127\.0\.0\.1|localhost):4848/i.test(metin);
  }
}

// Departman ajanı yalnız proje içinde ve kendi klasöründe (departmanlar/<id>/) çalışır.
// arsiv/, raporlar/, kurallar/ ve proje kökü serbesttir. Windows'ta yollar küçük harfe çevrilip karşılaştırılır.
function dolapRedDenetle(c, g, ti) {
  const kok = c.YOL.kok;
  const kendi = (g.agent_type || "").slice(4).toLowerCase();
  const normal = (p) => (process.platform === "win32" ? p.toLowerCase() : p);
  const hedef = ti.file_path || ti.path || ti.notebook_path || g.cwd || kok;
  const rel = path.relative(normal(kok), normal(path.resolve(g.cwd || kok, String(hedef))));
  const parcalar = rel.split(path.sep);
  if (path.isAbsolute(rel) || parcalar[0] === "..") return "Departman ajanı yalnız proje klasöründe çalışabilir.";
  if (parcalar[0] === "departmanlar" && parcalar[1] !== kendi)
    return `Departman ajanı yalnız kendi klasörüne (departmanlar/${kendi}/) erişebilir.`;
  return null;
}

try { main(); } catch { /* ofisin hatası Claude Code'u durdurmaz */ }
process.exitCode = 0;
