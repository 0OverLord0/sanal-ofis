// Sesler: dosya kullanılmaz, her ses Web Audio ile anında üretilir. Düzey kısık tutulur.
// AudioContext tarayıcı kısıtı yüzünden ilk kullanıcı etkileşiminde (tıklama, tuş) açılır;
// ondan önce çağrılan sesler sessizce atlanır.

const ANA_DUZEY = 0.15;
let ctx = null;
let ana = null;
let acik = true;

function baglam() {
  if (ctx) {
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
    return ana ? ctx : null;
  }
  try {
    const Sinif = window.AudioContext || window.webkitAudioContext;
    if (!Sinif) return null;
    ctx = new Sinif();
    ana = ctx.createGain();
    ana.gain.value = acik ? ANA_DUZEY : 0;
    ana.connect(ctx.destination);
  } catch {
    ctx = null;
    ana = null;
  }
  return ana ? ctx : null;
}

if (typeof window !== "undefined") {
  for (const olay of ["pointerdown", "keydown"]) window.addEventListener(olay, baglam, { passive: true });
}

// Tek bir tonun frekansı f0'dan f1'e kayar (düşen ya da yükselen ton).
function ton(f0, f1, sure, tip, hacim, gecikme = 0) {
  const c = baglam();
  if (!c) return;
  const t0 = c.currentTime + gecikme;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = tip;
  o.frequency.setValueAtTime(f0, t0);
  o.frequency.exponentialRampToValueAtTime(f1, t0 + sure);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(hacim, t0 + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + sure);
  o.connect(g).connect(ana);
  o.start(t0);
  o.stop(t0 + sure + 0.02);
}

// Kısa gürültü patlaması, filtreden geçer.
function gurultu(sure, filtreTipi, frekans, q, hacim, gecikme = 0) {
  const c = baglam();
  if (!c) return;
  const boy = Math.max(1, Math.floor(c.sampleRate * sure));
  const tampon = c.createBuffer(1, boy, c.sampleRate);
  const veri = tampon.getChannelData(0);
  for (let i = 0; i < boy; i++) veri[i] = Math.random() * 2 - 1;
  const kaynak = c.createBufferSource();
  kaynak.buffer = tampon;
  const filtre = c.createBiquadFilter();
  filtre.type = filtreTipi;
  filtre.frequency.value = frekans;
  filtre.Q.value = q;
  const g = c.createGain();
  const t0 = c.currentTime + gecikme;
  g.gain.setValueAtTime(hacim, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + sure);
  kaynak.connect(filtre).connect(g).connect(ana);
  kaynak.start(t0);
  kaynak.stop(t0 + sure);
}

// Tokat: kısa gürültü patlaması ve alçak bir darbe.
export function tokat() {
  gurultu(0.09, "bandpass", 1400, 1.2, 0.9);
  ton(180, 60, 0.12, "triangle", 0.5);
}

// Ay: düşen ton (karakter yere çarpınca).
export function ay() {
  ton(900, 300, 0.35, "sine", 0.5);
}

// Pof: alçak ton ve kısa uğultu (bayılma).
export function pof() {
  ton(160, 50, 0.3, "triangle", 0.6);
  gurultu(0.2, "lowpass", 400, 0.7, 0.4);
}

// Kutlama: üç yükselen ton.
export function kutlama() {
  [523, 659, 784].forEach((f, i) => ton(f, f * 1.01, 0.14, "sine", 0.5, i * 0.09));
}

// Kahve: iki yükselen ton.
export function kahve() {
  [660, 880].forEach((f, i) => ton(f, f * 1.02, 0.12, "sine", 0.45, i * 0.1));
}

// Fırlatma: çok kısa yumuşak tık.
export function firlatma() {
  ton(1200, 800, 0.03, "sine", 0.25);
}

// Sessize alma ya da açma. Bağlam henüz yoksa tercih sonraki açılışta uygulanır.
export function sesAyarla(yeniAcik) {
  acik = !!yeniAcik;
  if (ctx && ana) ana.gain.setTargetAtTime(acik ? ANA_DUZEY : 0, ctx.currentTime, 0.03);
}
