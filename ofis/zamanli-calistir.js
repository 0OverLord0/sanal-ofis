#!/usr/bin/env node
// Günlük departman işini bir kez çalıştırır. Mac'te launchd, Windows'ta Görev
// Zamanlayıcı bunu çağırır:  node <kök>/ofis/zamanli-calistir.js <departman-id>
//
// Görev metni departman.json'dan bu betik tarafından okunur; zamanlayıcının
// komut satırına ya da bir kabuğa girmez. Sıra:
//   1. id denetlenir, departman ve günlük iş var mı bakılır.
//   2. Limit okunur (node .claude/skills/sef/limit.js). KARAR: DUR ise hiçbir
//      şey başlatılmaz. Limit okunamazsa da başlatılmaz (güvenli taraf).
//   3. claude yolu bulunur, claude -p <istem> çağrılır (shell kullanılmaz).
//
// Kullanım: node ofis/zamanli-calistir.js <id>
//           node ofis/zamanli-calistir.js <id> --kuru   (claude'u çalıştırmadan yolu göster)
"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawn, execFileSync } = require("child_process");
const c = require(path.join(__dirname, "cekirdek.js"));

const KOK = c.YOL.kok;
const LIMIT = path.join(KOK, ".claude", "skills", "sef", "limit.js");
const ARACLAR = "Read,Write,Edit,Glob,Grep,WebSearch,WebFetch,Agent,Bash(node .claude/skills/sef/limit.js)";
const id = process.argv[2];
const kuru = process.argv.includes("--kuru");

function dur(mesaj, kod) {
  console.error(mesaj);
  process.exit(kod);
}

// Görev metni yalnızca burada, departman.json'dan üretilir.
function istemYaz(d) {
  return (
    `DURUM.md ve kurallar/orkestrasyon.md dosyalarını oku. Bu zamanlanmış günlük iştir. ` +
    `Limit oku (node .claude/skills/sef/limit.js); DUR ise hiçbir şey başlatma, DURUM.md'ye not düş ve bitir. ` +
    `Değilse dep-${d.id} ajanına şu görevi DEPARTMAN: ${d.id} başlıklı tarifle ver, tarife "zamanlanmış" yaz: ${d.calisma.gorev} ` +
    `Sonucu raporlar/${d.id}/ altına yazdır, DURUM.md'yi güncelle. Onay gerektiren hiçbir iş yapma.`
  );
}

// claude yolunu bulur. Windows'ta yalnızca claude.exe kabul edilir: .cmd dosyasını
// shell olmadan başlatmak mümkün değildir, shell ise argümanları yorumlar.
function claudeBul() {
  if (process.platform === "win32") {
    let cikti = "";
    try { cikti = execFileSync("where.exe", ["claude"], { encoding: "utf-8" }); } catch { cikti = ""; }
    const satirlar = cikti.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
    const exe = satirlar.find((s) => s.toLowerCase().endsWith(".exe") && fs.existsSync(s));
    if (exe) return exe;
    throw new Error(
      "claude.exe bulunamadı (yalnızca .cmd sürümü var ya da hiç yok). KUR.md adım 2'deki resmi kurulumu yapın."
    );
  }
  const adaylar = [
    path.join(os.homedir(), ".local", "bin", "claude"),
    "/opt/homebrew/bin/claude",
    "/usr/local/bin/claude",
  ];
  const bulunan = adaylar.find((p) => fs.existsSync(p));
  if (bulunan) return bulunan;
  try {
    const y = execFileSync("/bin/zsh", ["-lc", "command -v claude"], { encoding: "utf-8" }).trim();
    if (y) return y;
  } catch {}
  throw new Error("claude bulunamadı. KUR.md adım 2'deki kurulumu yapın.");
}

if (!id || !/^[a-z0-9-]+$/.test(id)) dur("Kullanım: node ofis/zamanli-calistir.js <departman-id>", 2);

const d = c.departmanlariOku().find((x) => x.id === id);
if (!d) dur(`Departman bulunamadı: ${id}`, 2);
if (d.hatalar.length) dur(`Departman tanımı hatalı (${id}): ${d.hatalar.join("; ")}`, 2);
if (!d.calisma || d.calisma.tur !== "gunluk") dur(`${id} günlük çalışan bir departman değil.`, 2);

const logYolu = path.join(c.YOL.veri, `zamanli-${id}.log`);
const zaman = () => new Date().toISOString();

// 2. Limit
let limitSatiri = "";
try {
  limitSatiri = execFileSync(process.execPath, [LIMIT], { cwd: KOK, encoding: "utf-8" }).split(/\r?\n/)[0];
} catch (e) {
  dur(`${zaman()} ${id}: limit okunamadı, iş başlatılmadı (${e.message})`, 1);
}
if (/KARAR: DUR/.test(limitSatiri)) {
  console.log(`${zaman()} ${id}: limit DUR, iş başlatılmadı. ${limitSatiri}`);
  process.exit(0);
}

// 3. claude
let claude;
try { claude = claudeBul(); } catch (e) { dur(`${zaman()} ${id}: ${e.message}`, 1); }

const istem = istemYaz(d);
if (kuru) {
  console.log(`KURU: claude yolu: ${claude}`);
  console.log(`KURU: argümanlar: -p <istem, ${istem.length} karakter> --allowedTools "${ARACLAR}"`);
  console.log(`KURU: çalışma klasörü: ${KOK}`);
  console.log(`KURU: limit satırı: ${limitSatiri}`);
  process.exit(0);
}

fs.mkdirSync(c.YOL.veri, { recursive: true });
const fd = fs.openSync(logYolu, "a");
fs.writeSync(fd, `\n${zaman()} başladı: ${id}\n`);
const surec = spawn(claude, ["-p", istem, "--allowedTools", ARACLAR], {
  cwd: KOK,
  shell: false,
  stdio: ["ignore", fd, fd],
  windowsHide: true,
});
surec.on("error", (e) => {
  fs.writeSync(fd, `${zaman()} claude başlatılamadı: ${e.message}\n`);
  process.exitCode = 1;
});
surec.on("close", (kod) => {
  fs.writeSync(fd, `${zaman()} bitti (çıkış kodu ${kod})\n`);
  fs.closeSync(fd);
  process.exitCode = kod || 0;
});
