// Dinlenme odasının eşyaları: pinpon masası, kanepe, televizyon, kahve makinesi,
// şefin koltuğu, halı. Boştaki çalışanlar burada vakit geçirir.
import { useRef } from "react";
import { useFrame } from "@react-three/fiber";

function Kutu({ p, s, renk, isik, yogun = 0.6, ...r }) {
  return (
    <mesh position={p} {...r}>
      <boxGeometry args={s} />
      <meshStandardMaterial color={renk} emissive={isik || "#000"} emissiveIntensity={isik ? yogun : 0} />
    </mesh>
  );
}

export function Dinlenme({ oda, gece }) {
  const x = oda.x, z = oda.z;
  return (
    <group>
      {/* Halı */}
      <Kutu p={[x - 0.2, 0.01, z + 0.6]} s={[5.2, 0.02, 3.4]} renk="#7e5fa8" />

      {/* Pinpon masası */}
      <group position={[x, 0, z - 2.1]}>
        <Kutu p={[0, 0.74, 0]} s={[2.6, 0.06, 1.4]} renk="#1f6d4a" />
        <Kutu p={[0, 0.775, 0]} s={[2.6, 0.012, 0.03]} renk="#f2f2f2" />
        <Kutu p={[0, 0.86, 0]} s={[0.03, 0.18, 1.5]} renk="#e8e8e8" />
        {[[-1.1, -0.55], [1.1, -0.55], [-1.1, 0.55], [1.1, 0.55]].map(([a, b]) => (
          <Kutu key={a + "" + b} p={[a, 0.36, b]} s={[0.08, 0.72, 0.08]} renk="#2a2a2a" />
        ))}
        <Top />
      </group>

      {/* Kanepe (oturanlar -z yönüne, televizyona bakar) */}
      <group position={[x - 1.9, 0, z + 3.35]}>
        <Kutu p={[0, 0.25, 0]} s={[2.5, 0.42, 0.9]} renk="#c25b4a" />
        <Kutu p={[0, 0.7, 0.36]} s={[2.5, 0.55, 0.2]} renk="#a94a3b" />
        <Kutu p={[-1.3, 0.45, 0]} s={[0.2, 0.5, 0.9]} renk="#a94a3b" />
        <Kutu p={[1.3, 0.45, 0]} s={[0.2, 0.5, 0.9]} renk="#a94a3b" />
      </group>

      {/* Televizyon ve oyun konsolu */}
      <group position={[x - 1.9, 0, z + 1.35]}>
        <Kutu p={[0, 0.25, 0]} s={[1.8, 0.5, 0.45]} renk="#3b3f4a" />
        <Kutu p={[0, 1.05, -0.05]} s={[1.6, 0.95, 0.08]} renk="#0e1118" />
        <Ekran />
        <Kutu p={[0.5, 0.54, 0.05]} s={[0.35, 0.08, 0.25]} renk="#e9e9ee" />
      </group>

      {/* Kahve köşesi */}
      <group position={[x + 3.75, 0, z + 2.1]}>
        <Kutu p={[0, 0.45, 0]} s={[0.7, 0.9, 1.6]} renk="#5b4636" />
        <Kutu p={[0, 1.15, -0.3]} s={[0.45, 0.5, 0.4]} renk="#2c2f36" />
        <Kutu p={[-0.15, 1.05, -0.3]} s={[0.12, 0.1, 0.12]} renk="#f4f4f4" />
        <Kutu p={[0, 1.15, 0.4]} s={[0.4, 0.4, 0.3]} renk="#d8d8d8" isik={gece ? "#ffe9b0" : null} yogun={0.3} />
      </group>

      {/* Şefin koltuğu */}
      <group position={[x + 3.35, 0, z - 0.2]}>
        <Kutu p={[0, 0.25, 0]} s={[0.9, 0.42, 0.9]} renk="#e0a43a" />
        <Kutu p={[0.4, 0.7, 0]} s={[0.18, 0.6, 0.9]} renk="#c38a2c" />
      </group>

      {/* Saksı bitkileri */}
      {[[x - 4, z - 4], [x + 4, z - 4]].map(([a, b]) => (
        <group key={a} position={[a, 0, b]}>
          <Kutu p={[0, 0.25, 0]} s={[0.45, 0.5, 0.45]} renk="#b4643c" />
          <Kutu p={[0, 0.8, 0]} s={[0.6, 0.6, 0.6]} renk="#3f9a4b" />
          <Kutu p={[0, 1.2, 0]} s={[0.35, 0.3, 0.35]} renk="#4fb35c" />
        </group>
      ))}
    </group>
  );
}

// Masada gidip gelen pinpon topu.
function Top() {
  const r = useRef();
  useFrame((st) => {
    if (!r.current) return;
    const t = st.clock.elapsedTime * 4.2;
    const s = Math.sin(t);
    r.current.position.x = Math.cos(t) * 1.05;
    r.current.position.y = 0.82 + Math.abs(s) * 0.35;
  });
  return (
    <mesh ref={r} position={[0, 0.9, 0.15]}>
      <boxGeometry args={[0.07, 0.07, 0.07]} />
      <meshStandardMaterial color="#fff6e0" emissive="#fff6e0" emissiveIntensity={0.3} />
    </mesh>
  );
}

// Televizyonda renk değiştiren "oyun" ekranı.
function Ekran() {
  const m = useRef();
  useFrame((st) => {
    if (!m.current) return;
    const t = st.clock.elapsedTime;
    m.current.emissive.setHSL((t * 0.05) % 1, 0.6, 0.45);
  });
  return (
    <mesh position={[0, 1.05, 0.0]}>
      <boxGeometry args={[1.45, 0.8, 0.02]} />
      <meshStandardMaterial ref={m} color="#111" emissive="#3a7bd5" emissiveIntensity={0.9} />
    </mesh>
  );
}
