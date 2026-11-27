#!/usr/bin/env node
// Claude Code olay kancası. Her olayı ofis/veri/olaylar.jsonl dosyasına yazar;
// ofis ekranı karakterleri buradan yürütür.
// Ayrıca yeni ajan başlatma isteğini sınırlara göre denetler:
//   - ekrandan DUR basılıysa ya da limit DUR eşiğindeyse reddeder,
//   - aynı anda çalışan ajan sayısı sınıra ulaştıysa reddeder.
// Hata olursa sessizce çıkar; Claude Code'un işini asla bozmaz.
"use strict";

const fs = require("fs");
const path = require("path");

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

    if (c.AJAN_ARACLARI.includes(g.tool_name)) {
      const m = /DEPARTMAN:\s*([a-z0-9-]+)/i.exec(ti.prompt || "");
      olay.departman = m ? m[1].toLowerCase() : null;
      olay.subagent_type = ti.subagent_type || null;
      const red = sinirDenetle(c);
      if (red) {
        olay.reddedildi = red;
        c.olayYaz(olay);
        process.stdout.write(JSON.stringify({
          hookSpecificOutput: {
            hookEventName: "PreToolUse",
            permissionDecision: "deny",
            permissionDecisionReason: red,
          },
        }));
        return;
      }
    }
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

function sinirDenetle(c) {
  const ayar = c.ayarlariOku();
  const { karar, neden } = c.kararVer(c.limitiOku(), ayar);
  if (ayar.durduruldu) return "Ofis ekranından DUR basılı. Yeni ajan başlatılamaz; kullanıcıya söyle ve bekle.";
  if (karar === "DUR") return `Limit dur eşiğinde (${neden}). Yeni ajan başlatma; DURUM.md'yi güncelle ve kullanıcıya söyle.`;
  const aktif = c.aktifAjanSayisi();
  if (aktif >= ayar.ayniAndaEnFazla)
    return `Aynı anda en fazla ${ayar.ayniAndaEnFazla} ajan çalışabilir (şu an ${aktif}). Çalışanlardan birinin bitmesini bekle, sonra tekrar dene.`;
  return null;
}

try { main(); } catch { /* ofisin hatası Claude Code'u durdurmaz */ }
process.exit(0);
