// Limit basamakları, sohbet uyarısı ve ADHD düzeni testleri. Kanca ayrı süreçte, geçici veri klasörüyle çalışır.
"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawnSync } = require("child_process");

const KOK = path.resolve(__dirname, "..");
const SIFIRLANMA = Math.floor(Date.now() / 1000) + 3600;

function ofis(t, ayar = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ofis-uyari-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const ayarYolu = path.join(dir, "ayarlar.json");
  fs.writeFileSync(ayarYolu, JSON.stringify(ayar));
  const env = { ...process.env, OFIS_VERI: dir, OFIS_AYARLAR: ayarYolu };
  return {
    limit: (yuzde, sifirlanma = SIFIRLANMA) => fs.writeFileSync(path.join(dir, "limit.json"),
      JSON.stringify({ rate_limits: { five_hour: { used_percentage: yuzde, resets_at: sifirlanma } } })),
    kanca: (olay, ek = {}) => {
      const r = spawnSync(process.execPath, [path.join(KOK, "ofis", "kanca.js")], {
        env, encoding: "utf-8", input: JSON.stringify({ hook_event_name: olay, session_id: "s1", cwd: KOK, ...ek }),
      });
      return r.stdout ? JSON.parse(r.stdout) : null;
    },
  };
}
const AJAN = { tool_name: "Agent", tool_input: { subagent_type: "isci-haiku", prompt: "DEPARTMAN: a" } };
const red = (y) => y?.hookSpecificOutput.permissionDecision === "deny";

test("her basamak bir kez söylenir: 50, dikkat, dur; sıfırlanınca yeniden başlar", (t) => {
  const o = ofis(t);
  const sor = (yuzde, sifirlanma) => { o.limit(yuzde, sifirlanma); return o.kanca("UserPromptSubmit")?.systemMessage ?? null; };
  assert.equal(sor(49), null);
  assert.match(sor(50), /%50.*en fazla 2 ajan/);
  assert.equal(sor(60, SIFIRLANMA + 5), null);
  assert.match(sor(70), /tek ajan/);
  assert.match(sor(85), /yeni ajan başlatılmaz/);
  assert.equal(sor(90), null);
  assert.match(sor(55, SIFIRLANMA + 5 * 3600), /%55/);
});

test("uyarı şefe de gider ve araç çağrısını engellemez; alt ajan uyarıyı harcamaz", (t) => {
  const o = ofis(t);
  o.limit(72);
  const oku = { tool_name: "Read", tool_input: { file_path: "README.md" } };
  assert.equal(o.kanca("PreToolUse", { ...oku, agent_id: "x", agent_type: "isci-haiku" }), null);
  const y = o.kanca("PreToolUse", oku);
  assert.match(y.systemMessage, /%72/);
  assert.match(y.hookSpecificOutput.additionalContext, /ilk satırında/);
  assert.equal(y.hookSpecificOutput.permissionDecision, undefined);
});

test("ajan sınırı basamakla düşer: 49'da ekrandaki sayı, 50'de 3, dikkatte 1, durda 0", (t) => {
  for (const [yuzde, beklenen] of [[49, 5], [50, 3], [70, 1], [85, 0]]) {
    const o = ofis(t, { ayniAndaEnFazla: 5 });
    o.limit(yuzde);
    let izin = 0;
    for (let i = 0; i < 6; i++) if (!red(o.kanca("PreToolUse", AJAN))) izin++;
    assert.equal(izin, beklenen, `%${yuzde}`);
  }
});

test("oturum başında ADHD düzeni eksiksiz verilir ve kanca sınırına sığar", (t) => {
  const metin = ofis(t).kanca("SessionStart").hookSpecificOutput.additionalContext;
  assert.match(metin, /^ADHD DÜZENİ AÇIK/);
  assert.match(metin, /## Pre-send check/);
  assert.doesNotMatch(metin, /disable-model-invocation/);
  assert.ok(metin.length < 10000, "Claude Code 10.000 karakterden uzununu kesiyor");
});
