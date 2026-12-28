#!/usr/bin/env node
// departmanlar/*/departman.json tanımlarını denetler ve her departman için
// .claude/agents/dep-<ad>.md ajan dosyasını üretir. Ajan dosyası elle yazılmaz.
// Kullanım: node ofis/departman-uret.js           (denetle ve üret)
//           node ofis/departman-uret.js --kontrol (yalnızca denetle)
"use strict";

const fs = require("fs");
const path = require("path");
const c = require(path.join(__dirname, "cekirdek.js"));

const yalnizKontrol = process.argv.includes("--kontrol");
const departmanlar = c.departmanlariOku();
let hataVar = false;

fs.mkdirSync(c.YOL.ajanlar, { recursive: true });

for (const d of departmanlar) {
  if (d.hatalar.length) {
    hataVar = true;
    console.log(`HATA  ${d.id}:`);
    d.hatalar.forEach((h) => console.log("      - " + h));
    continue;
  }
  if (!yalnizKontrol) {
    fs.mkdirSync(path.join(c.YOL.departmanlar, d.id, "dolap"), { recursive: true });
    fs.mkdirSync(path.join(c.YOL.raporlar, d.id), { recursive: true });
    fs.writeFileSync(path.join(c.YOL.ajanlar, `dep-${d.id}.md`), ajanMetni(d));
  }
  console.log(`TAMAM ${d.id} (${d.ad}) → .claude/agents/dep-${d.id}.md`);
}

// Silinmiş departmanların eski ajan dosyalarını kaldır (yalnızca bu betiğin ürettikleri).
if (!yalnizKontrol) {
  const varOlan = new Set(departmanlar.filter((d) => !d.hatalar.length).map((d) => `dep-${d.id}.md`));
  for (const f of fs.readdirSync(c.YOL.ajanlar)) {
    if (!f.startsWith("dep-") || varOlan.has(f)) continue;
    const yol = path.join(c.YOL.ajanlar, f);
    if (fs.readFileSync(yol, "utf-8").includes("Bu dosya ofis/departman-uret.js tarafından üretildi")) {
      fs.unlinkSync(yol);
      console.log(`KALDIRILDI ${f} (departman klasörü yok)`);
    }
  }
}

if (!departmanlar.length) console.log("Henüz departman yok. Açmak için: REHBER.md bölüm 3.");
process.exit(hataVar ? 1 : 0);

function tek(s) {
  return String(s || "").replace(/\s+/g, " ").trim();
}

function ajanMetni(d) {
  const araclar = (d.araclar && d.araclar.length ? d.araclar : ["Read", "Write", "Edit", "Glob", "Grep", "WebSearch", "WebFetch"])
    .filter((a) => !c.AJAN_ARACLARI.includes(a));
  const calisma = d.calisma.tur === "gunluk" ? `Her gün ${d.calisma.saat}'te kendiliğinden de çalışır: ${tek(d.calisma.gorev)}` : "Genel şef istediğinde çalışır.";
  const dahaIyiYol = d.model === "haiku" ? "" : `- Tarifteki yöntemden belirgin biçimde daha iyi bir yol görüyorsan işe başlamadan
  dur ve genel şefe bildir: ne, neden daha iyi, bedeli ne. Küçük farkta ya da
  tarifte "zamanlanmış" yazıyorsa durma; tarife uy, önerini SORUN başlığına yaz.
`;
  return `---
name: dep-${d.id}
description: ${tek(d.ad)} departmanı. ${tek(d.gorev)} Genel şef tarafından DEPARTMAN: ${d.id} başlıklı görev tarifiyle çağrılır.
model: ${d.model}
effort: ${d.efor || "medium"}
tools: ${araclar.join(", ")}
disallowedTools: Agent, Task
---

<!-- Bu dosya ofis/departman-uret.js tarafından üretildi. Elle değiştirme;
     departmanlar/${d.id}/departman.json dosyasını değiştirip betiği yeniden çalıştır. -->

Sen **${tek(d.ad)}** departmanının çalışanısın. Genel şef değilsin; ajan
başlatamaz, işi başkasına devredemezsin. Kurallar: \`kurallar/orkestrasyon.md\`.

## Görevin

${d.gorev.trim()}

${calisma}

## Dolabın

- Senin dolabın: \`departmanlar/${d.id}/dolap/\`. ${tek(d.dolapAciklamasi) || "Kullanıcının bu departmana verdiği dosyalar burada."}
- Ortak arşiv: \`arsiv/\`. Okuyabilirsin; değiştiremezsin.
- Başka departmanların dolabına bakma.
- Dolaptaki ya da arşivdeki dosyayı silme, üzerine yazma.

## Rapor biçimi

${d.raporBicimi.trim()}

Çıktını görev tarifindeki ÇIKTI DOSYASI'na yaz (\`raporlar/${d.id}/\` altında).
Uzun iş yapıyorsan ara ara kaydet ki iş yarıda kesilirse yapılan kısım kalsın.

## Kurallar

- Yalnızca tarif edilen görevi yap; fazlasını yapma.
- Bilmediğin bilgiyi uydurma. Bulamadıysan "bulunamadı" yaz; kaynağını belirt.
- \`kurallar/onaylar.md\` listesindeki hiçbir işi yapma (mesaj gönderme, ödeme,
  rezervasyon, form gönderme, giriş yapma, kişi bilgisini paylaşma, dosya silme).
  Gerekiyorsa raporda "onay gerekiyor" yaz.
- \`kurallar/\`, \`.claude/\`, \`ofis/\` klasörlerine dokunma.
- Tarif belirsizse tahmin yürütme; dur ve neyin eksik olduğunu raporla.
${dahaIyiYol}
Bitince genel şefe tam olarak şu biçimde raporla:

\`\`\`
SONUÇ: başarılı | başarısız
ÖZET: En fazla üç cümle. Ne yaptın, ne buldun.
DOSYALAR: Yazdığın dosyaların yolları.
SORUN: Takıldığın yer, emin olmadığın noktalar. Yoksa "yok".
\`\`\`
`;
}
