import { useMemo } from "react";
import { Html, Line, OrbitControls, OrthographicCamera, PerspectiveCamera } from "@react-three/drei";
import * as THREE from "three";
import { ODA, GENEL_KADRO, yerlesim, tasmaYeri } from "./yerlesim.js";
import { MODEL_RENK } from "./renkler.js";
import Karakter, { gorunusUret } from "./Karakter.jsx";
import { Dinlenme } from "./Dinlenme.jsx";

const DUVAR_Y = 0.7;
const ARSIVDE_KAL_MS = 15000;
const RAPOR_GOSTER_MS = 10 * 60000;
const AKTIF = (a) => a.durum === "calisiyor" || a.durum === "bekliyor";

export default function Ofis({ durum, gorunum, secili, sec, gece }) {
  const plan = useMemo(() => yerlesim(durum.departmanlar), [durum.departmanlar]);
  const { odalar, genislik, derinlik } = plan;
  const boyut = Math.max(genislik, derinlik);
  const sefDurum = enCanliOturum(durum.oturumlar);
  const { kisiler, sef } = useMemo(() => kadroKur(durum, plan, sefDurum), [durum, plan, sefDurum]);

  return (
    <>
      {/* drei Html: sahnedeki ilk etiket bazen boş kalıyor; boş bir yer tutucu bunu önler. */}
      <Html><span /></Html>
      <Kamera gorunum={gorunum} boyut={boyut} />
      <Isiklar gece={gece} boyut={boyut} odalar={odalar} />

      <mesh rotation-x={-Math.PI / 2} position={[0, -0.02, 0]} onClick={() => sec(null)}>
        <planeGeometry args={[genislik + 6, derinlik + 6]} />
        <meshStandardMaterial color={gece ? "#141823" : "#cfd6e0"} />
      </mesh>

      {odalar.map((o) => (
        <Oda key={o.id} oda={o} secili={secili === o.id} sec={sec} gece={gece} />
      ))}
      <Dinlenme oda={plan.dinlenme} gece={gece} />

      <Karakter {...sef} buyuk sinir={Math.max(genislik, derinlik) / 2 + 2} />
      {kisiler.map((k) => (
        <group key={k.id}>
          <Karakter {...k} sinir={Math.max(genislik, derinlik) / 2 + 2} />
          {k.baglanti && (
            <Line
              points={[[sef.hedef[0], 1.3, sef.hedef[2]], [k.hedef[0], 1.3, k.hedef[2]]]}
              color={k.baglanti}
              lineWidth={1.5}
              dashed
              dashSize={0.4}
              gapSize={0.25}
              transparent
              opacity={0.55}
            />
          )}
        </group>
      ))}
    </>
  );
}

function enCanliOturum(oturumlar) {
  if (!oturumlar || !oturumlar.length) return null;
  const sira = { bekliyor: 0, calisiyor: 1, bosta: 2 };
  return [...oturumlar].sort((a, b) => (sira[a.durum] ?? 3) - (sira[b.durum] ?? 3) || b.son - a.son)[0];
}

// Her odanın sabit kadrosu var (departmanda masa sayısı kadar, müdürlükte genel işçiler).
// İş gelince kadrodan biri masasına geçer ve yazar; iş yokken dinlenme odasında
// pinpon oynar, kanepede oturur, kahve içer. Kadrodan fazla ajan çalışırsa
// fazlası odada ayakta çalışır. Arşivden dosya okuyan arşive yürür.
function kadroKur(durum, plan, sefDurum) {
  const { odalar, dinlenme, arsiv } = plan;
  const mudurluk = odalar[0];
  const kisiler = [];
  let bostaSira = 0;
  const bostaYer = () => {
    const i = bostaSira++;
    return dinlenme.yerler.liste[i] || tasmaYeri(dinlenme, i - dinlenme.yerler.liste.length);
  };

  for (const oda of odalar) {
    if (oda.tur !== "mudurluk" && oda.tur !== "departman") continue;
    const dep = durum.departmanlar.find((d) => d.id === oda.id);
    const gomlek = oda.tur === "mudurluk" ? "#6b7a90" : oda.renk;
    const buOda = (a) => (oda.tur === "mudurluk" ? !a.departman || a.departman === "genel" || !odalar.some((o) => o.id === a.departman) : a.departman === oda.id);
    const ajanlar = durum.ajanlar.filter(buOda);
    const aktif = ajanlar.filter(AKTIF);
    const biten = ajanlar.filter((a) => !AKTIF(a) && durum.simdi - (a.bitti || a.son) < RAPOR_GOSTER_MS)
      .sort((a, b) => (b.bitti || b.son) - (a.bitti || a.son));
    const masalar = oda.masalar.filter((m) => !m.sef);
    const kadro = oda.tur === "mudurluk" ? GENEL_KADRO : masalar.length;
    const n = Math.max(kadro, aktif.length);

    for (let i = 0; i < n; i++) {
      const id = `${oda.id}#${i}`;
      const g = gorunusUret(id, gomlek);
      const a = aktif[i];
      const model = a ? modelAdi(a, dep) : null;
      if (a) {
        const masa = masalar[i];
        let yer = masa ? { konum: [masa.x, 0, masa.z + 0.9], yon: Math.PI, poz: a.durum === "bekliyor" ? "bekle" : "yaz" }
          : { konum: [oda.x - ODA / 2 + 1 + (i - masalar.length) * 0.9, 0, oda.z + ODA / 2 - 1.2], yon: Math.PI, poz: "ayakta" };
        if (a.arsivde && durum.simdi - a.arsivde < ARSIVDE_KAL_MS) {
          yer = { konum: [arsiv.dolap[0] - 0.4 - (i % 3) * 0.7, 0, arsiv.dolap[2] + 1.0], yon: Math.PI, poz: "ayakta" };
        }
        kisiler.push({
          id, gorunus: g, hedef: yer.konum, yon: yer.yon, poz: yer.poz, durum: a.durum,
          etiket: (a.arsivde && durum.simdi - a.arsivde < ARSIVDE_KAL_MS ? "arşivde · " : "") + `${a.tip || "çalışan"} · ${a.sonIs || ""}`,
          baglanti: model === "sonnet" ? MODEL_RENK.sonnet : MODEL_RENK.haiku,
        });
      } else {
        const b = biten[i - aktif.length];
        const yer = bostaYer();
        kisiler.push({
          id, gorunus: g, hedef: yer.konum, yon: yer.yon, poz: yer.poz,
          durum: b ? b.durum : "bosta",
          etiket: b ? `${oda.ad} · ${b.durum === "basarisiz" ? "başarısız" : "bitti"}: ${b.sonIs || ""}` : null,
          soluk: false,
        });
      }
    }
  }

  const sefMasa = mudurluk.masalar[0];
  const sefCalisiyor = sefDurum && (sefDurum.durum === "calisiyor" || sefDurum.durum === "bekliyor");
  const sefYer = sefCalisiyor
    ? { konum: [sefMasa.x, 0, sefMasa.z + 0.9], yon: Math.PI, poz: sefDurum.durum === "bekliyor" ? "bekle" : "yaz" }
    : dinlenme.yerler.sef;
  const sef = {
    id: "_sef", gorunus: { ...gorunusUret("genel-sef", MODEL_RENK.sef), sacTipi: 0 },
    hedef: sefYer.konum, yon: sefYer.yon, poz: sefYer.poz,
    durum: sefDurum ? sefDurum.durum : "bosta",
    etiket: "Genel şef" + (sefDurum && sefDurum.sonIs ? " · " + sefDurum.sonIs : sefCalisiyor ? "" : " · dinleniyor"),
  };
  return { kisiler, sef };
}

function modelAdi(a, dep) {
  const t = a.tip || "";
  if (t.includes("sonnet") || t === "ara-sef") return "sonnet";
  if (t.includes("haiku")) return "haiku";
  return dep && dep.model === "sonnet" ? "sonnet" : "haiku";
}

// Işıklar hep aynı nesneler; gündüz/gece yalnızca güçleri ve renkleri değişir
// (ışık sayısı değişince malzemelerin yeniden derlenmesi gerekmesin diye).
function Isiklar({ gece, boyut, odalar }) {
  return (
    <>
      <ambientLight intensity={gece ? 0.4 : 0.6} color={gece ? "#9fb2e6" : "#ffffff"} />
      <directionalLight position={gece ? [-boyut, boyut * 1.2, -boyut * 0.4] : [boyut, boyut * 1.5, boyut * 0.6]} intensity={gece ? 0.35 : 1.2} color={gece ? "#a9bcff" : "#ffffff"} />
      <hemisphereLight args={[gece ? "#33477a" : "#cfe3ff", gece ? "#0b0d14" : "#3a4152", gece ? 0.4 : 0.4]} />
      {odalar.map((o) => (
        <pointLight key={o.id} position={[o.x, 3.4, o.z]} intensity={gece ? 22 : 0} distance={12} decay={1.5} color="#ffd9a0" />
      ))}
    </>
  );
}

function Kamera({ gorunum, boyut }) {
  const uzak = boyut * 0.8 + 6;
  if (gorunum === "3d") {
    return (
      <>
        <PerspectiveCamera makeDefault position={[uzak * 0.55, uzak * 0.6, uzak * 0.85]} fov={45} />
        <OrbitControls makeDefault maxPolarAngle={Math.PI / 2.15} minDistance={5} maxDistance={uzak * 2.5} />
      </>
    );
  }
  const zoom = 900 / (boyut + 6);
  if (gorunum === "tepeden") {
    return (
      <>
        <OrthographicCamera makeDefault position={[0, 60, 0.001]} zoom={zoom} near={0.1} far={200} />
        <OrbitControls makeDefault enableRotate={false} screenSpacePanning />
      </>
    );
  }
  return (
    <>
      <OrthographicCamera key="izo" makeDefault position={[40, 40, 40]} zoom={zoom * 1.05} near={0.1} far={300} />
      <OrbitControls makeDefault enableRotate={false} screenSpacePanning />
    </>
  );
}

function Oda({ oda, secili, sec, gece }) {
  const yar = ODA / 2;
  const renk = oda.hatali ? "#ff5a5a" : oda.renk;
  const tikla = (e) => { e.stopPropagation(); sec(oda.id); };
  return (
    <group>
      <mesh rotation-x={-Math.PI / 2} position={[oda.x, 0, oda.z]} onClick={tikla}>
        <planeGeometry args={[ODA, ODA]} />
        <meshStandardMaterial color={renk} transparent opacity={secili ? 0.5 : gece ? 0.3 : 0.32} />
      </mesh>
      {/* Duvarlar: arka ve sol tam, sağ ve önde kapı boşluğu */}
      <Duvar x={oda.x} z={oda.z - yar} uzunluk={ODA} renk={renk} />
      <Duvar x={oda.x - yar} z={oda.z} uzunluk={ODA} renk={renk} dik />
      <Duvar x={oda.x + yar} z={oda.z - yar / 2 - 0.5} uzunluk={yar - 1} renk={renk} dik />
      <Duvar x={oda.x - yar / 2 - 0.6} z={oda.z + yar} uzunluk={yar - 1.2} renk={renk} />
      <Duvar x={oda.x + yar / 2 + 0.6} z={oda.z + yar} uzunluk={yar - 1.2} renk={renk} />

      {oda.masalar.map((m, i) => (
        <Masa key={i} x={m.x} z={m.z} sef={m.sef} gece={gece} />
      ))}

      {oda.tur !== "mudurluk" && oda.tur !== "dinlenme" && <Dolap konum={oda.dolap} renk={renk} arsiv={oda.tur === "arsiv"} tikla={tikla} />}
      {oda.tur === "arsiv" && (
        <>
          <Dolap konum={[oda.dolap[0] - 1.4, 0, oda.dolap[2]]} renk={renk} arsiv tikla={tikla} />
          <Dolap konum={[oda.dolap[0] - 2.8, 0, oda.dolap[2]]} renk={renk} arsiv tikla={tikla} />
        </>
      )}
      {oda.esyalar.map((e, i) => (
        <Esya key={e + i} tur={e} oda={oda} sira={i} />
      ))}

      <Html position={[oda.x - yar + 1.6, DUVAR_Y + 0.9, oda.z - yar]} center distanceFactor={undefined} zIndexRange={[10, 0]}>
        <div className={"oda-etiket" + (secili ? " secili" : "")} onClick={() => sec(oda.id)} style={{ borderColor: renk }}>
          {oda.ad}
          {oda.hatali && <span className="uyari"> ⚠</span>}
        </div>
      </Html>
    </group>
  );
}

function Duvar({ x, z, uzunluk, renk, dik }) {
  return (
    <mesh position={[x, DUVAR_Y / 2, z]} rotation-y={dik ? Math.PI / 2 : 0}>
      <boxGeometry args={[uzunluk, DUVAR_Y, 0.15]} />
      <meshStandardMaterial color={new THREE.Color(renk).lerp(new THREE.Color("#2a2f3c"), 0.55)} />
    </mesh>
  );
}

function Masa({ x, z, sef, gece }) {
  const g = sef ? 2.4 : 1.6;
  return (
    <group position={[x, 0, z]}>
      <mesh position={[0, 0.72, 0]}>
        <boxGeometry args={[g, 0.08, 0.9]} />
        <meshStandardMaterial color={sef ? "#6b4a2b" : "#8a6a48"} />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * (g / 2 - 0.08), 0.36, 0]}>
          <boxGeometry args={[0.08, 0.72, 0.8]} />
          <meshStandardMaterial color="#4b3a2a" />
        </mesh>
      ))}
      <mesh position={[0, 1.05, -0.25]}>
        <boxGeometry args={[0.7, 0.45, 0.05]} />
        <meshStandardMaterial color="#141820" emissive="#2b5c9e" emissiveIntensity={gece ? 1.1 : 0.35} />
      </mesh>
      <mesh position={[0, 0.45, 0.85]}>
        <boxGeometry args={[0.55, 0.08, 0.55]} />
        <meshStandardMaterial color="#30364a" />
      </mesh>
    </group>
  );
}

function Dolap({ konum, renk, arsiv, tikla }) {
  return (
    <group position={konum} onClick={tikla}>
      <mesh position={[0, 0.9, 0]}>
        <boxGeometry args={[1.1, 1.8, 0.6]} />
        <meshStandardMaterial color={arsiv ? "#6f7789" : "#59606f"} />
      </mesh>
      {[0.45, 0.9, 1.35].map((y) => (
        <mesh key={y} position={[0, y, 0.31]}>
          <boxGeometry args={[0.9, 0.36, 0.02]} />
          <meshStandardMaterial color={renk} />
        </mesh>
      ))}
    </group>
  );
}

function Esya({ tur, oda, sira }) {
  const yar = ODA / 2;
  const kose = [
    [oda.x - yar + 0.7, oda.z + yar - 0.7],
    [oda.x - yar + 0.7, oda.z - yar + 0.7],
    [oda.x + yar - 0.7, oda.z + yar - 0.7],
    [oda.x - yar + 2.2, oda.z + yar - 0.7],
    [oda.x + yar - 2.2, oda.z + yar - 0.7],
    [oda.x - yar + 0.7, oda.z],
  ][sira % 6];
  const [x, z] = kose;
  switch (tur) {
    case "bitki":
      return (
        <group position={[x, 0, z]}>
          <mesh position={[0, 0.25, 0]}><cylinderGeometry args={[0.25, 0.2, 0.5, 12]} /><meshStandardMaterial color="#b4643c" /></mesh>
          <mesh position={[0, 0.85, 0]}><sphereGeometry args={[0.45, 12, 12]} /><meshStandardMaterial color="#3f9a4b" /></mesh>
        </group>
      );
    case "tahta":
      return (
        <group position={[oda.x - 2.2, 0, oda.z - yar + 0.15]}>
          <mesh position={[0, 1.5, 0]}><boxGeometry args={[2.2, 1.2, 0.06]} /><meshStandardMaterial color="#f2f4f7" /></mesh>
        </group>
      );
    case "kanepe":
      return (
        <group position={[x, 0, z]}>
          <mesh position={[0, 0.3, 0]}><boxGeometry args={[1.6, 0.4, 0.8]} /><meshStandardMaterial color="#7a4f9a" /></mesh>
          <mesh position={[0, 0.65, -0.32]}><boxGeometry args={[1.6, 0.5, 0.18]} /><meshStandardMaterial color="#6a428a" /></mesh>
        </group>
      );
    case "harita":
      return (
        <mesh position={[oda.x + 2.2, 1.5, oda.z - yar + 0.12]}>
          <boxGeometry args={[1.8, 1.1, 0.04]} />
          <meshStandardMaterial color="#5b9bd5" />
        </mesh>
      );
    case "ekran":
      return (
        <mesh position={[oda.x, 1.6, oda.z - yar + 0.12]}>
          <boxGeometry args={[2.4, 1.2, 0.06]} />
          <meshStandardMaterial color="#10141c" emissive="#3a7bd5" emissiveIntensity={0.5} />
        </mesh>
      );
    case "kahve":
      return (
        <group position={[x, 0, z]}>
          <mesh position={[0, 0.5, 0]}><boxGeometry args={[0.7, 1, 0.5]} /><meshStandardMaterial color="#2c2f36" /></mesh>
          <mesh position={[0, 1.08, 0]}><cylinderGeometry args={[0.08, 0.07, 0.15, 10]} /><meshStandardMaterial color="#f2f2f2" /></mesh>
        </group>
      );
    default:
      return null;
  }
}
