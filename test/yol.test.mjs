// Yol bulma testleri: duvarlar arasında geçiş yok, başlangıç/hedef dolu ise kaydırma var.
// Dış paket yok: node:test ve node:assert. Çalıştırma: proje kökünde `node --test`.
import { test } from "node:test";
import assert from "node:assert/strict";
import { yerlesim } from "../ofis/ui/src/yerlesim.js";
import { izgaraKur, doluMu, yolBul, bosNoktaBul } from "../ofis/ui/src/yol.js";

const plan = yerlesim([
  { id: "a", calisanSayisi: 2 },
  { id: "b", calisanSayisi: 1 },
]);
const izgara = izgaraKur(plan);
const oda = (id) => plan.odalar.find((o) => o.id === id);

// Bir doğru parçasını ince adımlarla örnekler; her örnek boş hücrede olmalı,
// ayrıca hiçbir duvar kutusunun (şişirilmemiş) içinde kalmamalı.
// Örnekler adım ortalarına konur: ızgara çizgilerinin köşesine denk gelen bir örnek
// sınır sayılıp yanlış hücreye düşebilir, o da bir duvar geçişi değildir.
function parcaTemiz(p, q, adim = 0.01) {
  const uzunluk = Math.hypot(q[0] - p[0], q[1] - p[1]);
  const n = Math.max(1, Math.ceil(uzunluk / adim));
  const ornekler = [0, 1];
  for (let s = 0; s < n; s++) ornekler.push((s + 0.5) / n);
  for (const t of ornekler) {
    const x = p[0] + (q[0] - p[0]) * t, z = p[1] + (q[1] - p[1]) * t;
    if (doluMu(izgara, x, z)) return { temiz: false, x, z, neden: "izgara" };
    for (const o of plan.odalar) {
      for (const d of o.duvarlar) {
        const hx = d.dik ? 0.075 : d.uzunluk / 2;
        const hz = d.dik ? d.uzunluk / 2 : 0.075;
        if (Math.abs(x - d.x) < hx && Math.abs(z - d.z) < hz) return { temiz: false, x, z, neden: "duvar" };
      }
    }
  }
  return { temiz: true };
}

function yolTemiz(baslangic, yol) {
  let onceki = baslangic;
  for (const nokta of yol) {
    const s = parcaTemiz(onceki, nokta);
    if (!s.temiz) assert.fail(`segment duvara girdi: (${s.x.toFixed(2)}, ${s.z.toFixed(2)}) [${s.neden}]`);
    onceki = nokta;
  }
}

test("ızgara: zemin dışı dolu, oda içi boş", () => {
  const a = oda("a");
  assert.equal(doluMu(izgara, a.x, a.z), false, "oda merkezi boş olmalı");
  assert.equal(doluMu(izgara, plan.zemin.x1 + 5, a.z), true, "zemin dışı dolu olmalı");
});

test("aynı oda içinde iki nokta arası yol var ve düz çizgi tek adımda", () => {
  const a = oda("a");
  const bas = [a.x - 2, a.z + 1.5];
  const hedef = [a.x + 2, a.z - 1];
  const yol = yolBul(izgara, bas, hedef);
  assert.ok(yol.length >= 1);
  const son = yol[yol.length - 1];
  assert.deepEqual(son, hedef);
  // Oda içinde açık görüş var: zikzak yok, tek nokta yeter.
  assert.equal(yol.length, 1, "açık görüşte ara nokta olmamalı");
  yolTemiz(bas, yol);
});

test("bir odadan komşu odanın içine giden yolun hiçbir parçası duvardan geçmiyor", () => {
  const a = oda("a"), b = oda("b");
  const bas = [a.x + 1, a.z];
  const hedef = [b.x - 1, b.z];
  const yol = yolBul(izgara, bas, hedef);
  assert.ok(yol.length > 1, "iki oda arası dolaylı yol gerekmeli");
  assert.deepEqual(yol[yol.length - 1], hedef);
  yolTemiz(bas, yol);
});

test("duvar içindeki başlangıç en yakın boş hücreye kaydırılır", () => {
  const a = oda("a");
  const duvarIci = [a.x, a.z - 4.5]; // arka duvarın tam üstü
  assert.equal(doluMu(izgara, duvarIci[0], duvarIci[1]), true);
  const hedef = [a.x, a.z];
  const yol = yolBul(izgara, duvarIci, hedef);
  assert.ok(yol.length >= 1);
  assert.equal(doluMu(izgara, yol[0][0], yol[0][1]), false, "ilk nokta boş hücrede olmalı");
  const kaydirilmis = bosNoktaBul(izgara, duvarIci[0], duvarIci[1]);
  assert.equal(doluMu(izgara, kaydirilmis[0], kaydirilmis[1]), false);
  assert.deepEqual(yol[0], kaydirilmis);
  // Kaydırılmış başlangıçtan hedefe giden kısım duvar geçmiyor.
  yolTemiz(kaydirilmis, yol.slice(1));
});

test("dolu hedef en yakın boş hücreye kaydırılır", () => {
  const a = oda("a");
  const hedefIci = [a.x + 4.5, a.z]; // sağ duvarın üstü
  const yol = yolBul(izgara, [a.x, a.z], hedefIci);
  const son = yol[yol.length - 1];
  assert.equal(doluMu(izgara, son[0], son[1]), false, "son nokta boş hücrede olmalı");
});

test("yol bulunamazsa eski davranış: [hedef]", () => {
  // Ortasında dolu bir sütun olan küçük ızgara: iki taraf birbirine ulaşamaz.
  const nx = 5, nz = 5;
  const dolu = new Uint8Array(nx * nz);
  for (let j = 0; j < nz; j++) dolu[j * nx + 2] = 1;
  const kucuk = { gx0: 0, gz0: 0, hucre: 1, nx, nz, dolu };
  const hedef = [4.5, 4.5];
  assert.deepEqual(yolBul(kucuk, [0.5, 0.5], hedef), [hedef]);
});
