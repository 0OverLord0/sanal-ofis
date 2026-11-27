// Ofisin yerleşimi kendiliğinden hesaplanır: koordinat yazmaya gerek yok.
// Her oda ODA x ODA birimdir; odalar ızgaraya dizilir.
// İlk oda Genel Müdürlük (şef ve genel işçiler), son oda Arşiv.
export const ODA = 9;
const ARA = 1.2;

export function yerlesim(departmanlar) {
  const odalar = [
    { id: "_mudurluk", ad: "Genel Müdürlük", tur: "mudurluk", renk: "#e0a43a", masa: 4, esyalar: ["kanepe", "bitki"] },
    ...departmanlar.map((d) => ({
      id: d.id,
      ad: d.ad || d.id,
      tur: "departman",
      renk: (d.gorunum && d.gorunum.renk) || "#4f8cff",
      masa: Math.min(6, Math.max(1, d.calisanSayisi || 1)),
      esyalar: (d.gorunum && d.gorunum.esyalar) || [],
      hatali: d.hatalar && d.hatalar.length > 0,
    })),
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
  });
  const genislik = sutun * adim;
  return { odalar, genislik, derinlik: satir * adim };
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
