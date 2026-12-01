// Renkler tek yerde. Durum renkleri her ekranda aynı anlamı taşır.
export const DURUM_RENK = {
  calisiyor: "#3ddc84", // yeşil: çalışıyor
  bekliyor: "#f5c542", // sarı: seni bekliyor
  basarisiz: "#ff5a5a", // kırmızı: başarısız
  bitti: "#8a93a6", // soluk: bitti
  kayip: "#5b6272", // gri: ses vermiyor
  kapandi: "#8a93a6", // oturumu kapandı
  bosta: "#5b6272",
};

export const DURUM_AD = {
  calisiyor: "çalışıyor",
  bekliyor: "seni bekliyor",
  basarisiz: "başarısız",
  bitti: "bitti",
  kayip: "ses vermiyor",
  kapandi: "oturumu kapandı",
  bosta: "boşta",
};

export const MODEL_RENK = {
  haiku: "#2fb5a8",
  sonnet: "#8b6cf6",
  sef: "#e0a43a",
};

export const KARAR_RENK = {
  NORMAL: "#3ddc84",
  DIKKAT: "#f5c542",
  DUR: "#ff5a5a",
  BILINMIYOR: "#8a93a6",
};

export function modelRengi(ajan, departmanlar) {
  const t = ajan.tip || "";
  if (t.includes("sonnet") || t === "ara-sef") return MODEL_RENK.sonnet;
  if (t.includes("haiku")) return MODEL_RENK.haiku;
  const d = departmanlar.find((x) => x.id === ajan.departman);
  return d && d.model === "sonnet" ? MODEL_RENK.sonnet : MODEL_RENK.haiku;
}
