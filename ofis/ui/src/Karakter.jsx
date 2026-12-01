import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { Html } from "@react-three/drei";
import * as THREE from "three";
import { DURUM_RENK } from "./renkler.js";

// Blok insan karakter: kafa, gövde, iki kol, iki bacak; hepsi kutu.
// Görünüş (ten, saç, gömlek) karakterin kimliğinden türetilir; aynı kişi hep aynı görünür.
// Pozlar: yuru (kendiliğinden), yaz (masada çalışıyor), bekle (masada el kaldırmış),
// otur, pinpon, kahve, sohbet, ayakta.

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

export default function Karakter({ hedef, yon = Math.PI, poz = "ayakta", gorunus, durum, etiket, buyuk, soluk, sinir = 30 }) {
  const { controls, gl } = useThree();
  const fiz = useRef({ mod: "normal", hiz: new THREE.Vector3(), son: new THREE.Vector3(), yatBitis: 0, donus: 0 });
  const [anlik, setAnlik] = useState(null); // etikette kısa tepki: "Bırak beni!", "Ay!"
  const duzlem = useMemo(() => new THREE.Plane(new THREE.Vector3(0, 1, 0), -TUT_Y), []);
  const kesisme = useMemo(() => new THREE.Vector3(), []);

  const birak = () => {
    const f = fiz.current;
    if (f.mod !== "tut") return;
    f.mod = "uc";
    f.hiz.clampLength(0, 25);
    f.hiz.y = Math.max(f.hiz.y, 3 + f.hiz.length() * 0.25);
    if (controls) controls.enabled = true;
    gl.domElement.style.cursor = "";
    setAnlik("Wooo!");
  };
  useEffect(() => {
    window.addEventListener("pointerup", birak);
    return () => window.removeEventListener("pointerup", birak);
  });

  const tut = (e) => {
    e.stopPropagation();
    const f = fiz.current;
    f.mod = "tut";
    f.hiz.set(0, 0, 0);
    f.son.copy(kok.current.position);
    if (controls) controls.enabled = false;
    gl.domElement.style.cursor = "grabbing";
    setAnlik("Bırak beni!");
  };

  const kok = useRef();
  const govde = useRef();
  const solB = useRef(), sagB = useRef(), solK = useRef(), sagK = useRef();
  const kafa = useRef();
  const isik = useRef();
  const hedefV = useMemo(() => new THREE.Vector3(), []);
  const ilk = useRef(true);
  const isikRengi = DURUM_RENK[durum] || DURUM_RENK.bosta;
  const g = gorunus;
  const olcek = buyuk ? 1.12 : 1;
  const opak = soluk ? 0.55 : 1;

  useFrame((st, dt) => {
    const k = kok.current;
    if (!k) return;
    dt = Math.min(dt, 0.1);
    hedefV.set(hedef[0], 0, hedef[2]);
    if (ilk.current) { k.position.copy(hedefV); k.rotation.y = yon; ilk.current = false; }
    const t = st.clock.elapsedTime + g.faz;
    const f = fiz.current;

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
      k.position.addScaledVector(f.hiz, dt);
      f.donus += dt * (4 + f.hiz.length() * 0.4);
      k.rotation.x = f.donus;
      // odanın dışına uçmasın: kenardan sek
      for (const ek of ["x", "z"]) {
        if (Math.abs(k.position[ek]) > sinir) { k.position[ek] = Math.sign(k.position[ek]) * sinir; f.hiz[ek] *= -0.5; }
      }
      if (k.position.y <= 0 && f.hiz.y < 0) {
        k.position.y = 0;
        f.hiz.y *= -0.38;
        f.hiz.x *= 0.55; f.hiz.z *= 0.55;
        if (Math.abs(f.hiz.y) < 1.4) {
          f.mod = "yat";
          f.yatBitis = st.clock.elapsedTime + 1.6;
          f.donus = 0;
          setAnlik("Ay!");
        }
      }
      cirpin(t, govde, solB, sagB, solK, sagK, dt);
      return;
    }
    if (f.mod === "yat") {
      k.rotation.x += (-Math.PI / 2 - k.rotation.x) * Math.min(1, dt * 10);
      k.position.y = 0.15;
      if (st.clock.elapsedTime > f.yatBitis) { f.mod = "kalk"; setAnlik(null); }
      return;
    }
    if (f.mod === "kalk") {
      k.rotation.x += (0 - k.rotation.x) * Math.min(1, dt * 6);
      k.rotation.z += (0 - k.rotation.z) * Math.min(1, dt * 6);
      k.position.y += (0 - k.position.y) * Math.min(1, dt * 6);
      if (Math.abs(k.rotation.x) < 0.02) { k.rotation.x = 0; k.rotation.z = 0; k.position.y = 0; f.mod = "normal"; }
      return;
    }
    const fark = hedefV.clone().sub(k.position);
    fark.y = 0;
    const mesafe = fark.length();
    const yuruyor = mesafe > 0.06;
    const etkin = yuruyor ? "yuru" : poz;

    if (yuruyor) {
      k.position.add(fark.normalize().multiplyScalar(Math.min(mesafe, dt * 2.6)));
      donmeyeYaklas(k, Math.atan2(fark.x, fark.z), dt * 10);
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
      case "yaz":
        kolS = -1.15 + Math.sin(t * 14) * 0.08;
        kolG = -1.15 + Math.sin(t * 14 + 1.7) * 0.08;
        egil = 0.12; kafaY = Math.sin(t * 0.7) * 0.15;
        break;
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

    if (isik.current) {
      isik.current.emissiveIntensity = durum === "calisiyor" ? 0.9 + Math.sin(t * 2.2) * 0.6 : durum === "bekliyor" ? 1.4 : 0.5;
    }
  });

  const gosterilen = anlik || etiket;
  return (
    <group
      ref={kok}
      scale={olcek}
      onPointerDown={tut}
      onPointerOver={(e) => { e.stopPropagation(); if (fiz.current.mod !== "tut") gl.domElement.style.cursor = "grab"; }}
      onPointerOut={() => { if (fiz.current.mod !== "tut") gl.domElement.style.cursor = ""; }}
      onClick={(e) => e.stopPropagation()}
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
  );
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
