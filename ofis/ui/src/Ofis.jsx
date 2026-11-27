import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Html, Line, OrbitControls, OrthographicCamera, PerspectiveCamera } from "@react-three/drei";
import * as THREE from "three";
import { ODA, yerlesim } from "./yerlesim.js";
import { DURUM_RENK, MODEL_RENK, modelRengi } from "./renkler.js";

const DUVAR_Y = 0.7;
const ARSIVDE_KAL_MS = 15000;

export default function Ofis({ durum, gorunum, secili, sec }) {
  const { odalar, genislik, derinlik } = useMemo(() => yerlesim(durum.departmanlar), [durum.departmanlar]);
  const boyut = Math.max(genislik, derinlik);
  const yerler = useMemo(() => ajanYerleri(durum, odalar), [durum, odalar]);
  const mudurluk = odalar[0];
  const sefYeri = mudurluk.masalar[0];
  const sefDurum = enCanliOturum(durum.oturumlar);

  return (
    <>
      {/* drei Html: sahnedeki ilk etiket bazen boş kalıyor; boş bir yer tutucu bunu önler. */}
      <Html><span /></Html>
      <Kamera gorunum={gorunum} boyut={boyut} />
      <ambientLight intensity={0.55} />
      <directionalLight position={[boyut, boyut * 1.5, boyut * 0.6]} intensity={1.1} castShadow={false} />
      <hemisphereLight args={["#bcd3ff", "#202430", 0.35]} />

      <mesh rotation-x={-Math.PI / 2} position={[0, -0.02, 0]} onClick={() => sec(null)}>
        <planeGeometry args={[genislik + 6, derinlik + 6]} />
        <meshStandardMaterial color="#1b1f2a" />
      </mesh>

      {odalar.map((o) => (
        <Oda key={o.id} oda={o} secili={secili === o.id} sec={sec} />
      ))}

      <Karakter
        id="_sef"
        hedef={[sefYeri.x, 0, sefYeri.z + 0.9]}
        renk={MODEL_RENK.sef}
        durum={sefDurum ? sefDurum.durum : "bosta"}
        etiket={"Genel şef" + (sefDurum && sefDurum.sonIs ? " · " + sefDurum.sonIs : "")}
        buyuk
      />

      {yerler.map((y) => (
        <group key={y.ajan.id}>
          <Karakter
            id={y.ajan.id}
            hedef={y.hedef}
            renk={modelRengi(y.ajan, durum.departmanlar)}
            durum={y.ajan.durum}
            etiket={`${y.ajan.tip || "çalışan"} · ${y.ajan.sonIs || ""}`}
            yuruyor={y.arsivde}
          />
          {(y.ajan.durum === "calisiyor" || y.ajan.durum === "bekliyor") && (
            <Line
              points={[[sefYeri.x, 1.2, sefYeri.z + 0.9], [y.hedef[0], 1.2, y.hedef[2]]]}
              color={modelRengi(y.ajan, durum.departmanlar)}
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

// Her ajana bir masa ver; departman odası doluysa kalanlar oda içinde ayakta bekler.
function ajanYerleri(durum, odalar) {
  const odaBul = (id) => odalar.find((o) => o.id === id) || odalar[0];
  const arsiv = odalar[odalar.length - 1];
  const dolu = {};
  return durum.ajanlar.map((a) => {
    const oda = a.departman && a.departman !== "genel" ? odaBul(a.departman) : odalar[0];
    const masalar = oda.masalar.filter((m) => !m.sef);
    const i = (dolu[oda.id] = (dolu[oda.id] ?? -1) + 1);
    let hedef;
    if (i < masalar.length) hedef = [masalar[i].x, 0, masalar[i].z + 0.9];
    else hedef = [oda.x - ODA / 2 + 1 + (i - masalar.length) * 0.9, 0, oda.z + ODA / 2 - 1];
    const arsivde = a.arsivde && durum.simdi - a.arsivde < ARSIVDE_KAL_MS;
    if (arsivde) hedef = [arsiv.dolap[0] - 0.9, 0, arsiv.dolap[2] + 0.9];
    return { ajan: a, hedef, arsivde };
  });
}

function Kamera({ gorunum, boyut }) {
  const uzak = boyut * 1.1 + 8;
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
      <OrthographicCamera key="izo" makeDefault position={[40, 40, 40]} zoom={zoom * 0.8} near={0.1} far={300} />
      <OrbitControls makeDefault enableRotate={false} screenSpacePanning />
    </>
  );
}

function Oda({ oda, secili, sec }) {
  const yar = ODA / 2;
  const renk = oda.hatali ? "#ff5a5a" : oda.renk;
  const tikla = (e) => { e.stopPropagation(); sec(oda.id); };
  return (
    <group>
      <mesh rotation-x={-Math.PI / 2} position={[oda.x, 0, oda.z]} onClick={tikla}>
        <planeGeometry args={[ODA, ODA]} />
        <meshStandardMaterial color={renk} transparent opacity={secili ? 0.42 : 0.22} />
      </mesh>
      {/* Duvarlar: arka ve sol tam, sağ ve önde kapı boşluğu */}
      <Duvar x={oda.x} z={oda.z - yar} uzunluk={ODA} renk={renk} />
      <Duvar x={oda.x - yar} z={oda.z} uzunluk={ODA} renk={renk} dik />
      <Duvar x={oda.x + yar} z={oda.z - yar / 2 - 0.5} uzunluk={yar - 1} renk={renk} dik />
      <Duvar x={oda.x - yar / 2 - 0.6} z={oda.z + yar} uzunluk={yar - 1.2} renk={renk} />
      <Duvar x={oda.x + yar / 2 + 0.6} z={oda.z + yar} uzunluk={yar - 1.2} renk={renk} />

      {oda.masalar.map((m, i) => (
        <Masa key={i} x={m.x} z={m.z} sef={m.sef} />
      ))}

      {oda.tur !== "mudurluk" && <Dolap konum={oda.dolap} renk={renk} arsiv={oda.tur === "arsiv"} tikla={tikla} />}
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

function Masa({ x, z, sef }) {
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
        <meshStandardMaterial color="#141820" emissive="#2b5c9e" emissiveIntensity={0.35} />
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

// Karakter: gövde modelin rengini taşır; başın üstündeki ışık durumu gösterir.
// Çalışırken ışık yavaşça parlayıp kısılır ama sönmez; sarı sabit; biten soluklaşır.
function Karakter({ id, hedef, renk, durum, etiket, buyuk, yuruyor }) {
  const grup = useRef();
  const isik = useRef();
  const govdeMat = useRef();
  const hedefV = useMemo(() => new THREE.Vector3(), []);
  const ilk = useRef(true);
  const olcek = buyuk ? 1.15 : 1;
  const isikRengi = DURUM_RENK[durum] || DURUM_RENK.bosta;
  const soluk = durum === "bitti" || durum === "kayip";

  useFrame((st, dt) => {
    if (!grup.current) return;
    hedefV.set(hedef[0], hedef[1], hedef[2]);
    if (ilk.current) { grup.current.position.copy(hedefV); ilk.current = false; }
    const p = grup.current.position;
    const fark = hedefV.clone().sub(p);
    const mesafe = fark.length();
    const t = st.clock.elapsedTime;
    if (mesafe > 0.05) {
      p.add(fark.normalize().multiplyScalar(Math.min(mesafe, dt * 3.2)));
      grup.current.rotation.y = Math.atan2(fark.x, fark.z);
      p.y = Math.abs(Math.sin(t * 10)) * 0.08;
    } else {
      grup.current.rotation.y = THREE.MathUtils.lerp(grup.current.rotation.y, Math.PI, 0.1);
      p.y = durum === "calisiyor" ? Math.sin(t * 6 + id.length) * 0.025 : 0;
    }
    if (isik.current) {
      const yogun = durum === "calisiyor" ? 0.9 + Math.sin(t * 2.2) * 0.6 : durum === "bekliyor" ? 1.2 : 0.4;
      isik.current.emissiveIntensity = yogun;
    }
    if (govdeMat.current) govdeMat.current.opacity = soluk ? 0.4 : 1;
  });

  return (
    <group ref={grup} scale={olcek}>
      <mesh position={[0, 0.55, 0]}>
        <capsuleGeometry args={[0.28, 0.6, 6, 12]} />
        <meshStandardMaterial ref={govdeMat} color={renk} transparent />
      </mesh>
      <mesh position={[0, 1.25, 0]}>
        <sphereGeometry args={[0.24, 16, 16]} />
        <meshStandardMaterial color="#f0d3b4" transparent opacity={soluk ? 0.4 : 1} />
      </mesh>
      <mesh position={[0, 1.75, 0]}>
        <sphereGeometry args={[0.11, 12, 12]} />
        <meshStandardMaterial ref={isik} color={isikRengi} emissive={isikRengi} emissiveIntensity={1} />
      </mesh>
      <Html position={[0, 2.15, 0]} center zIndexRange={[20, 10]}>
        <div className={"karakter-etiket" + (soluk ? " soluk" : "")} title={etiket}>
          {yuruyor ? "arşive gidiyor…" : etiket}
        </div>
      </Html>
    </group>
  );
}
