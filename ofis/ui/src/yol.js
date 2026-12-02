// Yol bulma: plandan bir doluluk ızgarası kurar, A* ile yol arar, yolu sadeleştirir.
// Saf modül: three ya da react içe aktarmaz. Koordinatlar [x, z] dizileridir (y yok).
//
// Izgara: hücre kenarı HUCRE. Duvar kutuları karakter yarıçapı kadar şişirilir; bu
// yüzden ızgarada dolu olmayan bir hücrenin merkezi her zaman duvardan YARICAP uzaktır.
// Zeminin dışındaki hücreler de dolu sayılır.

export const HUCRE = 0.25;
export const YARICAP = 0.3;
const DUVAR_KALINLIK = 0.15; // yerlesim.js'teki Duvar kalınlığıyla aynı
const SQRT2 = Math.SQRT2;
const YONLER = [
  [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
  [1, 1, SQRT2], [1, -1, SQRT2], [-1, 1, SQRT2], [-1, -1, SQRT2],
];

// plan: yerlesim() çıktısı (odalar[].duvarlar ve zemin kullanılır).
export function izgaraKur(plan, yaricap = YARICAP, hucre = HUCRE) {
  const z = plan.zemin;
  const gx0 = z.x0 - 1, gz0 = z.z0 - 1; // zeminin 1 birim dışından başla
  const nx = Math.ceil((z.x1 - z.x0 + 2) / hucre);
  const nz = Math.ceil((z.z1 - z.z0 + 2) / hucre);
  const dolu = new Uint8Array(nx * nz);
  const izgara = { gx0, gz0, hucre, nx, nz, dolu };

  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      const [cx, cz] = merkez(izgara, i, j);
      if (cx < z.x0 || cx > z.x1 || cz < z.z0 || cz > z.z1) dolu[j * nx + i] = 1;
    }
  }

  for (const o of plan.odalar) {
    for (const d of o.duvarlar) {
      // Duvar kutusunun yarı boyutları, karakter yarıçapı kadar şişirilmiş.
      const hx = (d.dik ? DUVAR_KALINLIK / 2 : d.uzunluk / 2) + yaricap;
      const hz = (d.dik ? d.uzunluk / 2 : DUVAR_KALINLIK / 2) + yaricap;
      const i0 = Math.max(0, Math.floor((d.x - hx - gx0) / hucre));
      const i1 = Math.min(nx - 1, Math.floor((d.x + hx - gx0) / hucre));
      const j0 = Math.max(0, Math.floor((d.z - hz - gz0) / hucre));
      const j1 = Math.min(nz - 1, Math.floor((d.z + hz - gz0) / hucre));
      for (let j = j0; j <= j1; j++) {
        for (let i = i0; i <= i1; i++) {
          const [cx, cz] = merkez(izgara, i, j);
          if (Math.abs(cx - d.x) <= hx && Math.abs(cz - d.z) <= hz) dolu[j * nx + i] = 1;
        }
      }
    }
  }
  return izgara;
}

// Dünya noktası dolu hücrede mi? Izgara dışı da dolu sayılır.
export function doluMu(izgara, x, z) {
  const [i, j] = indeks(izgara, x, z);
  if (i < 0 || j < 0 || i >= izgara.nx || j >= izgara.nz) return true;
  return izgara.dolu[j * izgara.nx + i] === 1;
}

// Dolu bir nokta, en yakın boş hücrenin merkezine kaydırılır; boşsa aynen döner.
export function bosNoktaBul(izgara, x, z) {
  if (!doluMu(izgara, x, z)) return [x, z];
  const { nx, nz, hucre, dolu } = izgara;
  const [ham_i, ham_j] = indeks(izgara, x, z);
  const i0 = Math.min(nx - 1, Math.max(0, ham_i));
  const j0 = Math.min(nz - 1, Math.max(0, ham_j));
  let en = null, enUzak = Infinity;
  const rMax = Math.max(nx, nz);
  for (let r = 0; r <= rMax; r++) {
    // Bu halka ve sonrası bundan yakın olamaz: daha fazla aramaya gerek yok.
    if (en && (r - 1) * hucre >= enUzak) break;
    for (let j = j0 - r; j <= j0 + r; j++) {
      for (let i = i0 - r; i <= i0 + r; i++) {
        if (Math.max(Math.abs(i - i0), Math.abs(j - j0)) !== r) continue;
        if (i < 0 || j < 0 || i >= nx || j >= nz || dolu[j * nx + i]) continue;
        const [cx, cz] = merkez(izgara, i, j);
        const d = Math.hypot(cx - x, cz - z);
        if (d < enUzak) { enUzak = d; en = [cx, cz]; }
      }
    }
  }
  return en || [x, z];
}

// Başlangıçtan hedefe yürünecek noktalar (sırayla; son eleman hedef).
// Başlangıç dolu hücredeyse, önce en yakın boş hücreye çıkan nokta listenin başına eklenir.
// Hedef dolu hücredeyse en yakın boş hücrenin merkezine gidilir.
// Yol bulunamazsa eski davranış: [hedef].
export function yolBul(izgara, baslangic, hedef) {
  const bas = [baslangic[0], baslangic[1]];
  const son = bosNoktaBul(izgara, hedef[0], hedef[1]);
  const ilk = bosNoktaBul(izgara, bas[0], bas[1]);
  const [si, sj] = indeks(izgara, ilk[0], ilk[1]);
  const [ti, tj] = indeks(izgara, son[0], son[1]);
  const hucreler = aramaYap(izgara, sj * izgara.nx + si, tj * izgara.nx + ti);
  if (!hucreler) return [[hedef[0], hedef[1]]];

  // Ham nokta dizisi: başlangıç, (gerekirse) boş hücreye çıkış, ara hücre merkezleri, hedef.
  const ham = [bas];
  if (ilk[0] !== bas[0] || ilk[1] !== bas[1]) ham.push(ilk);
  for (let k = 1; k < hucreler.length - 1; k++) {
    const c = hucreler[k];
    ham.push(merkez(izgara, c % izgara.nx, Math.floor(c / izgara.nx)));
  }
  ham.push(son);
  return sadelestir(izgara, ham);
}

// Görüş hattı açık ara noktaları atar: karakter zikzak yapmaz.
function sadelestir(izgara, ham) {
  const cikis = [];
  let a = 0;
  while (a < ham.length - 1) {
    let k = ham.length - 1;
    while (k > a + 1 && !gorusHatti(izgara, ham[a], ham[k])) k--;
    cikis.push(ham[k]);
    a = k;
  }
  return cikis;
}

// İki nokta arası doğru parçası geçtiği her hücrede boş mu? Parça, hücre çizgilerinin
// kestiği noktalarla parçalara bölünür; her parça tek bir hücre içindedir, ortasına bakılır.
// Böylece köşeden kısa bir kesişim de kaçmaz.
function gorusHatti(izgara, p, q) {
  if (doluMu(izgara, p[0], p[1]) || doluMu(izgara, q[0], q[1])) return false;
  const { gx0, gz0, hucre } = izgara;
  const dx = q[0] - p[0], dz = q[1] - p[1];
  const kesimler = [0, 1];
  if (dx !== 0) {
    const a = Math.min(p[0], q[0]), b = Math.max(p[0], q[0]);
    for (let k = Math.ceil((a - gx0) / hucre); gx0 + k * hucre < b; k++) kesimler.push((gx0 + k * hucre - p[0]) / dx);
  }
  if (dz !== 0) {
    const a = Math.min(p[1], q[1]), b = Math.max(p[1], q[1]);
    for (let k = Math.ceil((a - gz0) / hucre); gz0 + k * hucre < b; k++) kesimler.push((gz0 + k * hucre - p[1]) / dz);
  }
  kesimler.sort((u, v) => u - v);
  for (let s = 0; s < kesimler.length - 1; s++) {
    const t0 = kesimler[s], t1 = kesimler[s + 1];
    if (t1 - t0 <= 0) continue;
    const t = (t0 + t1) / 2;
    if (doluMu(izgara, p[0] + dx * t, p[1] + dz * t)) return false;
  }
  return true;
}

// A* (8 yön, köşe kesme yok). Döner: hücre indekslerinden oluşan dizi ya da null.
function aramaYap(izgara, s, t) {
  const { nx, nz, dolu } = izgara;
  const N = nx * nz;
  const g = new Float64Array(N).fill(Infinity);
  const ata = new Int32Array(N).fill(-1);
  const kapali = new Uint8Array(N);
  const ti = t % nx, tj = Math.floor(t / nx);
  const sezgi = (v) => {
    const dx = Math.abs((v % nx) - ti), dz = Math.abs(Math.floor(v / nx) - tj);
    return Math.max(dx, dz) + (SQRT2 - 1) * Math.min(dx, dz); // oktil uzaklığı
  };
  const acik = new IkiliYigin();
  g[s] = 0;
  acik.ekle(s, sezgi(s));
  while (acik.boyut > 0) {
    const u = acik.al();
    if (kapali[u]) continue;
    if (u === t) {
      const yol = [t];
      for (let c = ata[t]; c !== -1; c = ata[c]) yol.push(c);
      return yol.reverse();
    }
    kapali[u] = 1;
    const ui = u % nx, uj = Math.floor(u / nx);
    for (const [di, dj, maliyet] of YONLER) {
      const vi = ui + di, vj = uj + dj;
      if (vi < 0 || vj < 0 || vi >= nx || vj >= nz) continue;
      const v = vj * nx + vi;
      if (dolu[v] || kapali[v]) continue;
      // Köşe kesme yok: çapraz adımda iki yan hücre de boş olmalı.
      if (di && dj && (dolu[uj * nx + vi] || dolu[vj * nx + ui])) continue;
      const yeni = g[u] + maliyet;
      if (yeni < g[v]) {
        g[v] = yeni;
        ata[v] = u;
        acik.ekle(v, yeni + sezgi(v));
      }
    }
  }
  return null;
}

// Küçük ikili yığın (en küçük anahtar en üstte). A* açık listesi için.
class IkiliYigin {
  constructor() { this.deger = []; this.anahtar = []; }
  get boyut() { return this.deger.length; }
  ekle(d, a) {
    this.deger.push(d);
    this.anahtar.push(a);
    let i = this.deger.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (this.anahtar[p] <= this.anahtar[i]) break;
      this.takas(i, p);
      i = p;
    }
  }
  al() {
    const en = this.deger[0];
    const son = this.deger.length - 1;
    this.takas(0, son);
    this.deger.pop();
    this.anahtar.pop();
    let i = 0;
    for (;;) {
      const sol = 2 * i + 1, sag = sol + 1;
      let k = i;
      if (sol < this.deger.length && this.anahtar[sol] < this.anahtar[k]) k = sol;
      if (sag < this.deger.length && this.anahtar[sag] < this.anahtar[k]) k = sag;
      if (k === i) break;
      this.takas(i, k);
      i = k;
    }
    return en;
  }
  takas(i, j) {
    [this.deger[i], this.deger[j]] = [this.deger[j], this.deger[i]];
    [this.anahtar[i], this.anahtar[j]] = [this.anahtar[j], this.anahtar[i]];
  }
}

function indeks(izgara, x, z) {
  return [Math.floor((x - izgara.gx0) / izgara.hucre), Math.floor((z - izgara.gz0) / izgara.hucre)];
}

function merkez(izgara, i, j) {
  return [izgara.gx0 + (i + 0.5) * izgara.hucre, izgara.gz0 + (j + 0.5) * izgara.hucre];
}
