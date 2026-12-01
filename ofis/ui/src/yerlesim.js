// Ofisin yerleşimi kendiliğinden hesaplanır: koordinat yazmaya gerek yok.
// Her oda ODA x ODA birimdir; odalar ızgaraya dizilir.
// Sıra: Genel Müdürlük, departmanlar, Dinlenme, Arşiv.
export const ODA = 9;
const ARA = 1.2;
export const GENEL_KADRO = 4; // müdürlükteki genel işçi masaları

// Yön: karakterin baktığı yön (y ekseni açısı; 0 = +z, PI = -z).
const ON = 0, ARKA = Math.PI, SAG = Math.PI / 2, SOL = -Math.PI / 2;

export function yerlesim(departmanlar) {
  const odalar = [
    { id: "_mudurluk", ad: "Genel Müdürlük", tur: "mudurluk", renk: "#e0a43a", masa: GENEL_KADRO, esyalar: ["bitki", "ekran"] },
    ...departmanlar.map((d) => ({
      id: d.id,
      ad: d.ad || d.id,
      tur: "departman",
      renk: (d.gorunum && d.gorunum.renk) || "#4f8cff",
      masa: Math.min(6, Math.max(1, d.calisanSayisi || 1)),
      esyalar: (d.gorunum && d.gorunum.esyalar) || [],
      hatali: d.hatalar && d.hatalar.length > 0,
    })),
    { id: "_dinlenme", ad: "Dinlenme", tur: "dinlenme", renk: "#c77dff", masa: 0, esyalar: [] },
    { id: "_arsiv", ad: "Arşiv", tur: "arsiv", renk: "#9aa3b5", masa: 0, esyalar: ["bitki"] },
  ];
  const sutun = Math.ceil(Math.sqrt(odalar.length));
  const satir = Math.ceil(odalar.length / sutun);
  const adim = ODA + ARA;
  const ox = ((sutun - 1) * adim) / 2;
  const oz = ((satir - 1) * adim) / 2;
  odalar.forEach((o, i) => {
    o.x = (i % sutun) * adim - ox;
    o.z = Math.floor(i / sutun) * adim - oz;
    o.masalar = masalar(o);
    o.dolap = [o.x + ODA / 2 - 0.8, 0, o.z - ODA / 2 + 0.8];
    o.duvarlar = duvarlar(o);
  });
  const dinlenme = odalar.find((o) => o.tur === "dinlenme");
  dinlenme.yerler = dinlenmeYerleri(dinlenme);
  // Ofisin dış sınırı: odaların dış kenarlarının kutusu (bu dışı yürünmez).
  const zemin = {
    x0: Math.min(...odalar.map((o) => o.x)) - ODA / 2,
    x1: Math.max(...odalar.map((o) => o.x)) + ODA / 2,
    z0: Math.min(...odalar.map((o) => o.z)) - ODA / 2,
    z1: Math.max(...odalar.map((o) => o.z)) + ODA / 2,
  };
  return { odalar, dinlenme, arsiv: odalar[odalar.length - 1], genislik: sutun * adim, derinlik: satir * adim, zemin };
}

// Bir odanın duvar parçaları (merkez x, z; uzunluk; dik = y ekseninde 90° dönük).
// Arka ve sol tam; sağda ve önde kapı boşlukları var. Çizim de bu listeden yapılır.
function duvarlar(o) {
  const yar = ODA / 2;
  return [
    { x: o.x, z: o.z - yar, uzunluk: ODA, dik: false },
    { x: o.x - yar, z: o.z, uzunluk: ODA, dik: true },
    { x: o.x + yar, z: o.z - yar / 2 - 0.5, uzunluk: yar - 1, dik: true },
    { x: o.x - yar / 2 - 0.6, z: o.z + yar, uzunluk: yar - 1.2, dik: false },
    { x: o.x + yar / 2 + 0.6, z: o.z + yar, uzunluk: yar - 1.2, dik: false },
  ];
}

// Masa yerleri: iki sıra, her masanın önünde bir sandalye (karakterin oturduğu yer).
function masalar(o) {
  const liste = [];
  if (o.tur === "mudurluk") liste.push({ x: o.x, z: o.z - 2.2, sef: true });
  const n = o.masa;
  const sira = n > 3 ? 2 : 1;
  const sirada = Math.ceil(n / sira);
  for (let i = 0; i < n; i++) {
    const s = Math.floor(i / sirada);
    const k = i % sirada;
    const x = o.x + (k - (sirada - 1) / 2) * 2.4;
    const z = o.z + (o.tur === "mudurluk" ? 1.2 : -0.6) + s * 2.6;
    liste.push({ x, z });
  }
  return liste;
}

// Dinlenme odasındaki yerler ve oradaki hareket (poz).
// İlk sıradakiler önce dolar; şef boştayken koltuğa oturur.
function dinlenmeYerleri(o) {
  const x = o.x, z = o.z;
  const y = (dx, dz, yon, poz) => ({ konum: [x + dx, 0, z + dz], yon, poz });
  return {
    sef: y(3.2, -0.2, SOL, "otur"),
    liste: [
      y(-1.75, -2.1, SAG, "pinpon"),
      y(1.75, -2.1, SOL, "pinpon"),
      y(-2.6, 3.05, ARKA, "otur"),
      y(-1.9, 3.05, ARKA, "otur"),
      y(-1.2, 3.05, ARKA, "otur"),
      y(2.6, 2.6, SAG, "kahve"),
      y(3.0, 1.6, SAG, "kahve"),
      y(1.2, 0.6, SOL, "sohbet"),
      y(0.2, 0.6, SAG, "sohbet"),
      y(-3.4, 0.2, SAG, "ayakta"),
      y(-0.6, -0.6, ON, "ayakta"),
      y(0.8, -0.4, ARKA, "ayakta"),
    ],
  };
}

// Kalabalık olursa liste dışında kalanlar için oda içinde ayakta duracak yerler.
export function tasmaYeri(o, i) {
  const k = i % 5, s = Math.floor(i / 5) % 3;
  return { konum: [o.x - 3 + k * 1.4, 0, o.z + 1.8 - s * 1.0], yon: ON, poz: "ayakta" };
}
