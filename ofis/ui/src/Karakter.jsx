import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { Html } from "@react-three/drei";
import * as THREE from "three";
import { DURUM_RENK } from "./renkler.js";
import { bosNoktaBul, doluMu, yolBul } from "./yol.js";
import { ay, firlatma, kahve, kutlama, pof, tokat } from "./ses.js";

// Blok insan karakter: kafa, gövde, iki kol, iki bacak; hepsi kutu.
// Görünüş (ten, saç, gömlek) karakterin kimliğinden türetilir; aynı kişi hep aynı görünür.
// Pozlar: yuru (kendiliğinden), yaz (masada çalışıyor), bekle (masada el kaldırmış),
// otur, pinpon, kahve, sohbet, ayakta.
//
// Etkileşimler (yalnız görsel, ajanları etkilemez):
//  - Çift tıklama vuruştur. 1. vuruş sarsar, 2. vuruş başını eğdirir ve terletir (15 sn yazma
//    hızı 2 kat), 3. vuruş bayıltır (4 sn yatar, yıldızlar döner, sayaç sıfırlanır).
//  - Sağ tık kahve ikramıdır: 4 sn elde bardak, sevinçle zıplama, kalp; öfke ve sayaç silinir.
//  - Durum çalışıyor/bekliyor'dan bitti'ye geçince kutlama (zıplar, konfeti); başarısız'a
//    geçince başı eğik, omzu düşük.

// Malzeme bileşeni dosya düzeyinde: her yenilemede yeniden tanımlanmaz.
const M = ({ renk, opak }) => <meshStandardMaterial color={renk} transparent={opak < 1} opacity={opak} />;

const TENLER = ["#f1c9a5", "#e0ac84", "#c68e63", "#a0694a", "#7a4e35", "#f5d7bd"];
const SACLAR = ["#2b1d14", "#4a3020", "#8a5a2b", "#c9a15a", "#1a1a1a", "#b5462e", "#d9d2c5", "#5a3d2b"];
const PANTOLON = ["#2c3550", "#3a3a3a", "#4a3b2f", "#28323a"];

function ozet(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

export function gorunusUret(kimlik, gomlek) {
  const h = ozet(kimlik);
  return {
    ten: TENLER[h % TENLER.length],
    sac: SACLAR[(h >>> 3) % SACLAR.length],
    sacTipi: (h >>> 7) % 3, // 0 kısa, 1 uzun, 2 kel/çok kısa
    pantolon: PANTOLON[(h >>> 11) % PANTOLON.length],
    gomlek,
    faz: (h % 1000) / 160,
  };
}

const KALCA = 0.66; // kalça ekseni yüksekliği (ayakta)
const OTURMA = 0.48; // kalça yüksekliği (oturunca)

// Tutup fırlatma: karaktere basılı tutup sürükle, bırakınca hızıyla uçar,
// yere düşüp seker, biraz yatar, sonra kalkıp yerine yürür.
const TUT_Y = 1.6; // tutulan karakterin yerden yüksekliği
const YERCEKIMI = 22;

// Tıklama ve vuruş eşikleri
const DOKUNMA_PX = 6; // bu kadar oynayan basış sürükleme sayılır
const BASILI_MS = 200; // bu süre basılı kalan da tutuş sayılır
const CIFT_SN = 0.3; // iki tık arası en fazla bu kadar
const VURUS_PENCERE_SN = 8; // vuruş sayacı bu süreyi sayar
const KONFETI_SAYI = 10;
const KONFETI_RENK = ["#ff5a5a", "#f5c542", "#3ddc84", "#4f8cff", "#b56cf6", "#ff8ad8", "#ffffff", "#2fb5a8", "#ff9f43", "#7bd3ea"];

// Efekt nesneleri paylaşılan geometri ve malzemelerle kurulur: karakter başına yeni GPU kaynağı açılmaz.
const KUTU = new THREE.BoxGeometry(1, 1, 1);
const SILINDIR = new THREE.CylinderGeometry(0.09, 0.08, 0.14, 10);
const EFEKT = {
  kirmizi: new THREE.MeshStandardMaterial({ color: "#ff3b3b", emissive: "#ff1a1a", emissiveIntensity: 0.4 }),
  mavi: new THREE.MeshStandardMaterial({ color: "#4fb3ff" }),
  sari: new THREE.MeshStandardMaterial({ color: "#ffd34d", emissive: "#ffb300", emissiveIntensity: 0.5 }),
  pembe: new THREE.MeshStandardMaterial({ color: "#ff6fa8" }),
  beyaz: new THREE.MeshStandardMaterial({ color: "#f4f4f4" }),
};
const KONFETI_MAT = KONFETI_RENK.map((c) => new THREE.MeshStandardMaterial({ color: c }));

const zaman = () => performance.now() / 1000; // olay ve efekt zamanları (sn)
const rastgele = (a, b) => a + Math.random() * (b - a);
const secim = (liste) => liste[Math.floor(Math.random() * liste.length)];
const yokSay = () => null; // efekt nesneleri tıklamaya cevap vermesin

// izgara: yol.js'in doluluk ızgarası (ofis düzeyinde bir kez kurulur). Yoksa düz çizgi yürünür.
export default function Karakter({ hedef, yon = Math.PI, poz = "ayakta", gorunus, durum, etiket, buyuk, soluk, sinir = 30, izgara }) {
  const { controls, gl } = useThree();
  // yol: izlenecek ara noktalar (son eleman hedef). hx/hz: yolun hesaplandığı hedef.
  // yolGerek: normal moda dönüldüğünde (fırlatmadan sonra) yol yeniden hesaplanır.
  // basili: basış kaydı (tık mı sürükleme mi henüz belli değil). sonTik: önceki tıkın zamanı.
  // Diğer alanlar olay zamanları (sn): vuruş, kahve, kutlama, düşük moral.
  const fiz = useRef({
    mod: "normal", hiz: new THREE.Vector3(), son: new THREE.Vector3(), yatBitis: 0, donus: 0,
    yol: [], hx: NaN, hz: NaN, yolGerek: true,
    basili: null, sonTik: 0, vuruslar: [],
    ofkeBit: 0, terBit: 0, egilBit: 0, sarsBit: 0,
    kahveBas: 0, kahveBit: 0, kutlamaBas: 0, kutlamaBit: 0, dusukBit: 0,
    bayildi: false, tepkiNo: 0, tepkiZ: 0,
  });
  const [anlik, setAnlik] = useState(null); // etikette kısa tepki: "Bırak beni!", "Ay!", "Hey!"
  const duzlem = useMemo(() => new THREE.Plane(new THREE.Vector3(0, 1, 0), -TUT_Y), []);
  const kesisme = useMemo(() => new THREE.Vector3(), []);
  const konfeti = useMemo(() => Array.from({ length: KONFETI_SAYI }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), bit: 0 })), []);

  const kok = useRef();
  const efekt = useRef();
  const govde = useRef();
  const solB = useRef(), sagB = useRef(), solK = useRef(), sagK = useRef();
  const kafa = useRef();
  const isik = useRef();
  const kupa = useRef(), ofke = useRef(), ter = useRef(), kalp = useRef(), yildizGrup = useRef();
  const konfetiRef = useRef([]), yildizRef = useRef([]);
  const hedefV = useMemo(() => new THREE.Vector3(), []);
  const ilk = useRef(true);
  const onceki = useRef(durum);
  const isikRengi = DURUM_RENK[durum] || DURUM_RENK.bosta;
  const g = gorunus;
  const olcek = buyuk ? 1.12 : 1;
  const opak = soluk ? 0.55 : 1;

  // Etikette kısa tepki. Her tepkinin numarası var: eski zamanlayıcı yenisini silmesin.
  const tepkiGoster = (metin, sn) => {
    const f = fiz.current;
    const no = ++f.tepkiNo;
    clearTimeout(f.tepkiZ);
    setAnlik(metin);
    if (sn) f.tepkiZ = setTimeout(() => { if (fiz.current.tepkiNo === no) setAnlik(null); }, sn * 1000);
  };

  const birak = () => {
    const f = fiz.current;
    if (f.mod !== "tut") return;
    f.mod = "uc";
    f.hiz.clampLength(0, 25);
    f.hiz.y = Math.max(f.hiz.y, 3 + f.hiz.length() * 0.25);
    if (controls) controls.enabled = true;
    gl.domElement.style.cursor = "";
    tepkiGoster("Wooo!");
    firlatma();
  };

  // Basış sürükleme eşiğini aşınca ya da BASILI_MS dolunca karakter tutulur.
  const tutmayaBasla = () => {
    const f = fiz.current;
    const b = f.basili;
    if (!b || b.tutuldu) return;
    b.tutuldu = true;
    clearTimeout(b.zamanlayici);
    f.mod = "tut";
    f.hiz.set(0, 0, 0);
    f.son.copy(kok.current.position);
    if (controls) controls.enabled = false;
    gl.domElement.style.cursor = "grabbing";
    tepkiGoster("Bırak beni!");
  };

  // Sol tuş basışı: tık mı tutuş mu olduğu henüz belli değil; kayıt tutulur.
  const basla = (e) => {
    e.stopPropagation();
    if (e.nativeEvent.button !== 0) return; // sağ tuş kahve ikramıdır (onContextMenu)
    const f = fiz.current;
    if (f.basili) clearTimeout(f.basili.zamanlayici);
    f.basili = { x: e.nativeEvent.clientX, y: e.nativeEvent.clientY, tutuldu: false, zamanlayici: setTimeout(tutmayaBasla, BASILI_MS) };
  };

  // Bırakılan tık: ikinci tık yakın zamanda geldiyse vuruş.
  const tiklandi = (t) => {
    const f = fiz.current;
    if (f.sonTik && t - f.sonTik <= CIFT_SN) {
      f.sonTik = 0;
      vurus();
    } else {
      f.sonTik = t;
    }
  };

  const vurus = () => {
    const f = fiz.current;
    if (f.mod !== "normal") return;
    const s = zaman();
    f.vuruslar = f.vuruslar.filter((x) => s - x < VURUS_PENCERE_SN);
    f.vuruslar.push(s);
    const n = f.vuruslar.length;
    tokat();
    f.sarsBit = s + 0.35;
    if (n === 1) {
      f.ofkeBit = s + 4;
      tepkiGoster(secim(["Hey!", "Ne oluyor?!"]), 2);
    } else if (n === 2) {
      f.ofkeBit = s + 4;
      f.terBit = s + 15;
      f.egilBit = s + 2.2;
      tepkiGoster(secim(["Pardon, hızlanıyorum!", "Tamam tamam!"]), 2.2);
    } else {
      f.vuruslar = [];
      bayil();
    }
  };

  // Üçüncü vuruş: karakter yere yatar, 4 sn sonra kalkar ve yolunu yeniden arar.
  const bayil = () => {
    const f = fiz.current;
    f.mod = "yat";
    f.bayildi = true;
    f.yatBitis = zaman() + 4;
    f.donus = 0;
    f.ofkeBit = 0;
    f.terBit = 0;
    f.egilBit = 0;
    f.sarsBit = 0;
    pof();
    tepkiGoster("@_@");
  };

  // Sağ tık: kahve ikramı. Öfkeyi ve vuruş sayacını siler.
  const kahveIkram = () => {
    const f = fiz.current;
    if (f.mod !== "normal") return;
    const s = zaman();
    f.kahveBas = s;
    f.kahveBit = s + 4;
    f.vuruslar = [];
    f.ofkeBit = 0;
    kahve();
    tepkiGoster(secim(["Teşekkürler!", "Kahve!"]), 2.5);
  };

  // Kutlama (bitti) ya da üzüntü (başarısız). Yalnız çalışırken biten işte tetiklenir.
  const kutla = (basarili) => {
    const f = fiz.current;
    const s = zaman();
    if (basarili) {
      f.kutlamaBas = s;
      f.kutlamaBit = s + 1.8;
      for (const c of konfeti) {
        c.p.set(rastgele(-0.25, 0.25), 2.05, rastgele(-0.15, 0.15));
        c.v.set(rastgele(-1.4, 1.4), rastgele(2.5, 4.5), rastgele(-1.4, 1.4));
        c.bit = s + rastgele(2.2, 3.4);
      }
      kutlama();
      tepkiGoster("Bitti!", 2.5);
    } else {
      f.dusukBit = s + 3;
      ay();
      tepkiGoster("Olmadı...", 3);
    }
  };

  // Basış ve sürükleme takibi: pencere düzeyinde, her karakter kendi basışını izler.
  useEffect(() => {
    const hareket = (e) => {
      const b = fiz.current.basili;
      if (b && !b.tutuldu && Math.hypot(e.clientX - b.x, e.clientY - b.y) > DOKUNMA_PX) tutmayaBasla();
    };
    const bitis = () => {
      const f = fiz.current;
      const b = f.basili;
      if (!b) return;
      f.basili = null;
      clearTimeout(b.zamanlayici);
      if (b.tutuldu) birak();
      else tiklandi(zaman());
    };
    window.addEventListener("pointermove", hareket);
    window.addEventListener("pointerup", bitis);
    window.addEventListener("pointercancel", bitis);
    return () => {
      window.removeEventListener("pointermove", hareket);
      window.removeEventListener("pointerup", bitis);
      window.removeEventListener("pointercancel", bitis);
    };
  });

  // Durum değişimi: yalnız çalışırken biten işte tepki verir. İlk yüklemede tetiklenmez.
  useEffect(() => {
    const eski = onceki.current;
    onceki.current = durum;
    if (eski === durum || (eski !== "calisiyor" && eski !== "bekliyor")) return;
    if (durum === "bitti") kutla(true);
    else if (durum === "basarisiz") kutla(false);
  }, [durum]); // eslint-disable-line react-hooks/exhaustive-deps

  // Bileşen kalkınca bekleyen zamanlayıcılar temizlenir.
  useEffect(() => () => {
    clearTimeout(fiz.current.tepkiZ);
    if (fiz.current.basili) clearTimeout(fiz.current.basili.zamanlayici);
  }, []);

  // Efektlerin görünürlüğü ve konumu her karede; setState yok.
  const efektGuncelle = (f, simdi, dt, k) => {
    const bayilmis = f.bayildi && f.mod === "yat";
    efekt.current.position.copy(k.position);
    efekt.current.scale.setScalar(olcek);

    ofke.current.visible = simdi < f.ofkeBit;
    ofke.current.scale.setScalar(1 + Math.sin(simdi * 14) * 0.12);

    ter.current.visible = simdi < f.terBit;
    ter.current.position.y = 2.1 + Math.sin(simdi * 3) * 0.05;

    kalp.current.visible = simdi < f.kahveBit;
    kalp.current.position.set(-0.3, 1.9 + (((simdi - f.kahveBas) % 1.6) / 1.6) * 0.5, 0);

    if (kupa.current) kupa.current.visible = simdi < f.kahveBit;

    // Bayılınca yıldızlar başın etrafında döner. Baş, yatan gövdenin kok yönündeki ucudur.
    yildizGrup.current.visible = bayilmis;
    if (bayilmis) {
      yildizGrup.current.position.set(-1.2 * Math.sin(k.rotation.y), 0.35, -1.2 * Math.cos(k.rotation.y));
      yildizRef.current.forEach((m, i) => {
        if (!m) return;
        const a = simdi * 4 + (i * Math.PI * 2) / 3;
        m.position.set(Math.cos(a) * 0.35, Math.sin(simdi * 5) * 0.05, Math.sin(a) * 0.35);
        m.rotation.y = simdi * 6;
      });
    }

    // Konfeti: düşer, yere değince ya da süresi dolunca kaybolur.
    konfeti.forEach((c, i) => {
      const m = konfetiRef.current[i];
      if (!m) return;
      const canli = simdi < c.bit && c.p.y > -0.1;
      if (canli) {
        c.v.y -= 7 * dt;
        c.p.addScaledVector(c.v, dt);
        m.position.copy(c.p);
        m.rotation.x += dt * 6;
        m.rotation.z += dt * 4;
      }
      m.visible = canli;
    });

    // Sarsılma: vuruş sırasında gövde kısa titrer; sarsıntı bitince sıfırlanır.
    govde.current.rotation.z = simdi < f.sarsBit ? Math.sin(simdi * 70) * 0.09 * ((f.sarsBit - simdi) / 0.35) : 0;
  };

  useFrame((st, dt) => {
    const k = kok.current;
    if (!k) return;
    dt = Math.min(dt, 0.1);
    hedefV.set(hedef[0], 0, hedef[2]);
    if (ilk.current) { k.position.copy(hedefV); k.rotation.y = yon; ilk.current = false; }
    const t = st.clock.elapsedTime + g.faz;
    const simdi = zaman();
    const f = fiz.current;
    efektGuncelle(f, simdi, dt, k);

    if (f.mod === "tut") {
      st.raycaster.setFromCamera(st.pointer, st.camera);
      if (st.raycaster.ray.intersectPlane(duzlem, kesisme)) {
        f.son.copy(k.position);
        k.position.set(kesisme.x, TUT_Y - 1.1, kesisme.z);
        // hızı yumuşatarak izle (bırakınca bu hızla uçar)
        const anlikHiz = k.position.clone().sub(f.son).divideScalar(Math.max(dt, 0.008));
        f.hiz.lerp(anlikHiz, 0.35);
      }
      k.rotation.x = Math.sin(t * 7) * 0.15;
      k.rotation.z = Math.sin(t * 5) * 0.12;
      cirpin(t, govde, solB, sagB, solK, sagK, dt);
      return;
    }
    if (f.mod === "uc") {
      f.hiz.y -= YERCEKIMI * dt;
      // Duvara giriyorsa o eksende hızı ters çevirip yarıya indir. Zaten duvar içindeyse
      // (tutulurken oraya sürüklenmiş olabilir) engel koymaz, çıkmasına izin verir.
      const x0 = k.position.x, z0 = k.position.z;
      k.position.x = x0 + f.hiz.x * dt;
      if (izgara && !doluMu(izgara, x0, z0) && doluMu(izgara, k.position.x, z0)) {
        k.position.x = x0; f.hiz.x *= -0.5;
      }
      k.position.z = z0 + f.hiz.z * dt;
      if (izgara && !doluMu(izgara, x0, z0) && doluMu(izgara, k.position.x, k.position.z)) {
        k.position.z = z0; f.hiz.z *= -0.5;
      }
      k.position.y += f.hiz.y * dt;
      f.donus += dt * (4 + f.hiz.length() * 0.4);
      k.rotation.x = f.donus;
      // odanın dışına uçmasın: kenardan sek
      for (const ek of ["x", "z"]) {
        if (Math.abs(k.position[ek]) > sinir) { k.position[ek] = Math.sign(k.position[ek]) * sinir; f.hiz[ek] *= -0.5; }
      }
      // Karakter ayaklarından döner: ters ya da yan dururken başı ayaklarının altına iner.
      // Yere değme, ayak değil vücudun en alçak noktasına göre denetlenir.
      const taban = zemineGomulme(k.rotation.x);
      if (k.position.y < taban) k.position.y = taban;
      if (k.position.y <= taban && f.hiz.y < 0) {
        // yere düştüğü nokta duvarın içindeyse en yakın boş hücreye kaydır
        if (izgara) {
          const [px, pz] = bosNoktaBul(izgara, k.position.x, k.position.z);
          k.position.x = px; k.position.z = pz;
        }
        f.hiz.y *= -0.38;
        f.hiz.x *= 0.55; f.hiz.z *= 0.55;
        if (Math.abs(f.hiz.y) < 1.4) {
          f.mod = "yat";
          f.yatBitis = simdi + 1.6;
          f.donus = 0;
          // Havada birikmiş taklaları at (-PI..PI), yoksa yatarken hepsini geri sarar.
          k.rotation.x = Math.atan2(Math.sin(k.rotation.x), Math.cos(k.rotation.x));
          tepkiGoster("Ay!");
          ay();
        }
      }
      cirpin(t, govde, solB, sagB, solK, sagK, dt);
      return;
    }
    if (f.mod === "yat") {
      k.rotation.x += (-Math.PI / 2 - k.rotation.x) * Math.min(1, dt * 10);
      k.position.y = Math.max(0.15, zemineGomulme(k.rotation.x));
      if (simdi > f.yatBitis) { f.mod = "kalk"; f.bayildi = false; setAnlik(null); }
      return;
    }
    if (f.mod === "kalk") {
      k.rotation.x += (0 - k.rotation.x) * Math.min(1, dt * 6);
      k.rotation.z += (0 - k.rotation.z) * Math.min(1, dt * 6);
      k.position.y += (0 - k.position.y) * Math.min(1, dt * 6);
      k.position.y = Math.max(k.position.y, zemineGomulme(k.rotation.x));
      if (Math.abs(k.rotation.x) < 0.02) { k.rotation.x = 0; k.rotation.z = 0; k.position.y = 0; f.mod = "normal"; f.yolGerek = true; }
      return;
    }
    // Hedef değişti ya da normal moda dönüldü: yolu bir kez yeniden hesapla.
    // A* yalnız bu iki durumda çalışır, her karede değil.
    if (hedef[0] !== f.hx || hedef[2] !== f.hz || f.yolGerek) {
      f.hx = hedef[0]; f.hz = hedef[2]; f.yolGerek = false;
      f.yol = izgara
        ? yolBul(izgara, [k.position.x, k.position.z], [hedef[0], hedef[2]])
        : [[hedef[0], hedef[2]]];
    }
    // Ulaşılan ara noktayı listeden çıkar.
    while (f.yol.length && Math.hypot(f.yol[0][0] - k.position.x, f.yol[0][1] - k.position.z) < 0.06) f.yol.shift();

    const yuruyor = f.yol.length > 0;
    const etkin = yuruyor ? "yuru" : poz;

    if (yuruyor) {
      const dx = f.yol[0][0] - k.position.x, dz = f.yol[0][1] - k.position.z;
      const mesafe = Math.hypot(dx, dz);
      const adim = Math.min(mesafe, dt * 2.6);
      k.position.x += (dx / mesafe) * adim;
      k.position.z += (dz / mesafe) * adim;
      donmeyeYaklas(k, Math.atan2(dx, dz), dt * 10);
    } else {
      donmeyeYaklas(k, yon, dt * 6);
    }

    // Varsayılan duruş
    let kalca = KALCA, bacakS = 0, bacakG = 0, kolS = 0, kolG = 0, kolSy = 0, kolGy = 0, egil = 0, kafaY = 0, zipla = 0;
    const otur = etkin === "otur" || etkin === "yaz" || etkin === "bekle";
    if (otur) { kalca = OTURMA; bacakS = bacakG = -Math.PI / 2; }

    switch (etkin) {
      case "yuru": {
        const s = Math.sin(t * 9);
        bacakS = s * 0.6; bacakG = -s * 0.6; kolS = -s * 0.5; kolG = s * 0.5;
        zipla = Math.abs(Math.cos(t * 9)) * 0.04;
        break;
      }
      case "yaz": {
        const h = simdi < f.terBit ? 2 : 1; // terliyken yazma hızı 2 kat
        kolS = -1.15 + Math.sin(t * 14 * h) * 0.08;
        kolG = -1.15 + Math.sin(t * 14 * h + 1.7) * 0.08;
        egil = 0.12; kafaY = Math.sin(t * 0.7) * 0.15;
        break;
      }
      case "bekle":
        kolS = -1.1; kolG = -Math.PI + 0.25 + Math.sin(t * 5) * 0.15; // sağ el havada: "seni bekliyorum"
        break;
      case "otur":
        kolS = kolG = -0.5; kafaY = Math.sin(t * 0.5) * 0.25;
        break;
      case "pinpon": {
        const s = Math.sin(t * 4.2);
        kolG = -0.9 + s * 0.5; kolGy = s * 0.6; kolS = -0.3;
        zipla = Math.abs(Math.sin(t * 4.2)) * 0.05;
        bacakS = 0.15; bacakG = -0.15;
        break;
      }
      case "kahve": {
        const ic = (Math.sin(t * 0.8) + 1) / 2; // ara sıra kahveyi ağzına götürür
        kolG = -0.6 - ic * 1.4; kolS = 0.05;
        kafaY = Math.sin(t * 0.4) * 0.2;
        break;
      }
      case "sohbet":
        kolS = -0.25 + Math.sin(t * 2.3) * 0.25; kolG = -0.15 + Math.sin(t * 1.7 + 1) * 0.3;
        kafaY = Math.sin(t * 1.1) * 0.18;
        break;
      default: // ayakta
        kolS = Math.sin(t * 0.9) * 0.05; kolG = -Math.sin(t * 0.9) * 0.05;
        kafaY = Math.sin(t * 0.35) * 0.3;
    }

    // Olay pozları: varsayılan pozun üstüne biner.
    let basilan = simdi < f.egilBit; // başı eğik
    if (simdi < f.sarsBit) egil -= 0.3 * ((f.sarsBit - simdi) / 0.35); // vuruşta geri tepme
    if (simdi < f.dusukBit) { kalca -= 0.08; egil += 0.15; kolS = kolG = 0.05; basilan = true; } // omuz düşer
    if (simdi < f.kutlamaBit) {
      kolS = kolG = -2.9 + Math.sin(simdi * 10) * 0.08; // iki kol yukarıda
      if (!otur) zipla += Math.abs(Math.sin(((simdi - f.kutlamaBas) * Math.PI) / 0.6)) * 0.3;
    }
    if (simdi < f.kahveBit) {
      kolG = -2.2 + Math.sin(simdi * 6) * 0.06; // sağ kolda bardak
      if (!otur && simdi - f.kahveBas < 1.2) zipla += Math.abs(Math.sin(((simdi - f.kahveBas) * Math.PI) / 0.4)) * 0.18;
    }

    const yumusat = (o, v, h = 12) => o + (v - o) * Math.min(1, dt * h);
    govde.current.position.y = yumusat(govde.current.position.y, kalca + zipla);
    govde.current.rotation.x = yumusat(govde.current.rotation.x, egil);
    solB.current.rotation.x = yumusat(solB.current.rotation.x, bacakS, 14);
    sagB.current.rotation.x = yumusat(sagB.current.rotation.x, bacakG, 14);
    solK.current.rotation.x = yumusat(solK.current.rotation.x, kolS, 14);
    sagK.current.rotation.x = yumusat(sagK.current.rotation.x, kolG, 14);
    solK.current.rotation.z = yumusat(solK.current.rotation.z, kolSy * 0.2, 14);
    sagK.current.rotation.z = yumusat(sagK.current.rotation.z, -kolGy * 0.4, 14);
    kafa.current.rotation.y = yumusat(kafa.current.rotation.y, kafaY, 4);
    kafa.current.rotation.x = yumusat(kafa.current.rotation.x, basilan ? 0.5 : 0, 8);

    if (isik.current) {
      isik.current.emissiveIntensity = durum === "calisiyor" ? 0.9 + Math.sin(t * 2.2) * 0.6 : durum === "bekliyor" ? 1.4 : 0.5;
    }
  });

  const gosterilen = anlik || etiket;
  return (
    <>
      <group
        ref={kok}
        scale={olcek}
        onPointerDown={basla}
        onPointerOver={(e) => { e.stopPropagation(); if (fiz.current.mod !== "tut") gl.domElement.style.cursor = "grab"; }}
        onPointerOut={() => { if (fiz.current.mod !== "tut") gl.domElement.style.cursor = ""; }}
        onClick={(e) => e.stopPropagation()}
        onContextMenu={(e) => { e.stopPropagation(); e.nativeEvent.preventDefault(); kahveIkram(); }}
      >
        {/* Bacaklar ve gövde kalça ekseninden döner */}
        <group ref={govde} position={[0, KALCA, 0]}>
          <group ref={solB} position={[-0.11, 0, 0]}>
            <mesh position={[0, -0.33, 0]}><boxGeometry args={[0.2, 0.66, 0.24]} /><M renk={g.pantolon} opak={opak} /></mesh>
            <mesh position={[0, -0.63, 0.04]}><boxGeometry args={[0.21, 0.07, 0.3]} /><M renk="#22252b" opak={opak} /></mesh>
          </group>
          <group ref={sagB} position={[0.11, 0, 0]}>
            <mesh position={[0, -0.33, 0]}><boxGeometry args={[0.2, 0.66, 0.24]} /><M renk={g.pantolon} opak={opak} /></mesh>
            <mesh position={[0, -0.63, 0.04]}><boxGeometry args={[0.21, 0.07, 0.3]} /><M renk="#22252b" opak={opak} /></mesh>
          </group>
          {/* Gövde */}
          <mesh position={[0, 0.3, 0]}><boxGeometry args={[0.46, 0.6, 0.26]} /><M renk={g.gomlek} opak={opak} /></mesh>
          {/* Kollar omuzdan döner */}
          <group ref={solK} position={[-0.31, 0.56, 0]}>
            <mesh position={[0, -0.27, 0]}><boxGeometry args={[0.15, 0.56, 0.18]} /><M renk={g.gomlek} opak={opak} /></mesh>
            <mesh position={[0, -0.58, 0]}><boxGeometry args={[0.14, 0.1, 0.16]} /><M renk={g.ten} opak={opak} /></mesh>
          </group>
          <group ref={sagK} position={[0.31, 0.56, 0]}>
            <mesh position={[0, -0.27, 0]}><boxGeometry args={[0.15, 0.56, 0.18]} /><M renk={g.gomlek} opak={opak} /></mesh>
            <mesh position={[0, -0.58, 0]}><boxGeometry args={[0.14, 0.1, 0.16]} /><M renk={g.ten} opak={opak} /></mesh>
            {/* Kahve bardağı: sağ elde, yalnız ikramda görünür */}
            <mesh ref={kupa} geometry={SILINDIR} material={EFEKT.beyaz} position={[0, -0.7, 0.06]} visible={false} />
          </group>
          {/* Kafa */}
          <group ref={kafa} position={[0, 0.62, 0]}>
            <mesh position={[0, 0.21, 0]}><boxGeometry args={[0.4, 0.4, 0.38]} /><M renk={g.ten} opak={opak} /></mesh>
            {/* gözler (önü +z) */}
            <mesh position={[-0.09, 0.24, 0.195]}><boxGeometry args={[0.06, 0.07, 0.01]} /><M renk="#1b1b1f" opak={opak} /></mesh>
            <mesh position={[0.09, 0.24, 0.195]}><boxGeometry args={[0.06, 0.07, 0.01]} /><M renk="#1b1b1f" opak={opak} /></mesh>
            {/* saç */}
            {g.sacTipi !== 2 && <mesh position={[0, 0.43, -0.01]}><boxGeometry args={[0.43, 0.08, 0.41]} /><M renk={g.sac} opak={opak} /></mesh>}
            {g.sacTipi !== 2 && <mesh position={[0, 0.27, -0.17]}><boxGeometry args={[0.43, g.sacTipi === 1 ? 0.5 : 0.3, 0.08]} /><M renk={g.sac} opak={opak} /></mesh>}
            {g.sacTipi === 2 && <mesh position={[0, 0.415, 0]}><boxGeometry args={[0.41, 0.03, 0.39]} /><M renk={g.sac} opak={opak} /></mesh>}
          </group>
        </group>

        {/* Başın üstündeki durum ışığı */}
        <mesh position={[0, 2.0, 0]}>
          <boxGeometry args={[0.16, 0.16, 0.16]} />
          <meshStandardMaterial ref={isik} color={isikRengi} emissive={isikRengi} emissiveIntensity={1} />
        </mesh>
        {gosterilen && (
          <Html position={[0, 2.35, 0]} center zIndexRange={[20, 10]}>
            <div className={"karakter-etiket" + (soluk ? " soluk" : "") + (anlik ? " tepki" : "")} title={gosterilen}>{gosterilen}</div>
          </Html>
        )}
      </group>

      {/* Efektler: kok'un kardeşi, konumu her karede kok'tan alınır. Görünmezken çizilmez. */}
      <group ref={efekt}>
        {/* Öfke: iki yanda çapraz kırmızı işaret */}
        <group ref={ofke}>
          {[-0.34, 0.34].map((x) => (
            <group key={x} position={[x, 1.9, 0]}>
              <mesh geometry={KUTU} material={EFEKT.kirmizi} scale={[0.07, 0.24, 0.05]} rotation={[0, 0, 0.78]} raycast={yokSay} />
              <mesh geometry={KUTU} material={EFEKT.kirmizi} scale={[0.07, 0.24, 0.05]} rotation={[0, 0, -0.78]} raycast={yokSay} />
            </group>
          ))}
        </group>
        {/* Ter damlası */}
        <group ref={ter} position={[0.2, 2.1, 0]}>
          <mesh geometry={KUTU} material={EFEKT.mavi} scale={[0.08, 0.14, 0.05]} raycast={yokSay} />
        </group>
        {/* Kahve ikramında yükselen kalp */}
        <group ref={kalp}>
          <mesh geometry={KUTU} material={EFEKT.pembe} position={[-0.05, 0.05, 0]} rotation={[0, 0, Math.PI / 4]} scale={[0.1, 0.1, 0.05]} raycast={yokSay} />
          <mesh geometry={KUTU} material={EFEKT.pembe} position={[0.05, 0.05, 0]} rotation={[0, 0, Math.PI / 4]} scale={[0.1, 0.1, 0.05]} raycast={yokSay} />
          <mesh geometry={KUTU} material={EFEKT.pembe} position={[0, -0.02, 0]} rotation={[0, 0, Math.PI / 4]} scale={[0.1, 0.1, 0.05]} raycast={yokSay} />
        </group>
        {/* Bayılınca dönen üç yıldız */}
        <group ref={yildizGrup}>
          {[0, 1, 2].map((i) => (
            <mesh key={i} ref={(m) => { yildizRef.current[i] = m; }} geometry={KUTU} material={EFEKT.sari} scale={0.1} raycast={yokSay} />
          ))}
        </group>
        {/* Konfeti havuzu: kutlamada kullanılır */}
        {konfeti.map((c, i) => (
          <mesh key={i} ref={(m) => { konfetiRef.current[i] = m; }} geometry={KUTU} material={KONFETI_MAT[i % KONFETI_MAT.length]} scale={0.08} visible={false} raycast={yokSay} />
        ))}
      </group>
    </>
  );
}

// Ayaklarından x ekseninde `aci` kadar dönmüş karakterin zeminin altına inmemesi için
// kökün en az ne kadar yüksekte olması gerektiği (boy ~1.9, gövde kalınlığı ~0.4).
function zemineGomulme(aci) {
  return Math.max(0, -1.9 * Math.cos(aci)) + 0.2 * Math.abs(Math.sin(aci));
}

function donmeyeYaklas(nesne, hedefAci, oran) {
  let d = hedefAci - nesne.rotation.y;
  d = Math.atan2(Math.sin(d), Math.cos(d));
  nesne.rotation.y += d * Math.min(1, oran);
}

// Havadayken kollar ve bacaklar çırpınır.
function cirpin(t, govde, solB, sagB, solK, sagK, dt) {
  const y = (o, v) => o + (v - o) * Math.min(1, dt * 16);
  govde.current.position.y = y(govde.current.position.y, KALCA);
  govde.current.rotation.x = y(govde.current.rotation.x, 0);
  solB.current.rotation.x = y(solB.current.rotation.x, Math.sin(t * 16) * 0.7);
  sagB.current.rotation.x = y(sagB.current.rotation.x, -Math.sin(t * 16) * 0.7);
  solK.current.rotation.x = y(solK.current.rotation.x, -Math.PI + Math.sin(t * 13) * 0.6);
  sagK.current.rotation.x = y(sagK.current.rotation.x, -Math.PI - Math.sin(t * 13) * 0.6);
}
