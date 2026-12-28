import { useEffect, useState } from "react";
import { Canvas } from "@react-three/fiber";
import Ofis from "./Ofis.jsx";
import { DURUM_AD, DURUM_RENK, KARAR_RENK } from "./renkler.js";
import { sesAyarla } from "./ses.js";

const GORUNUMLER = [
  ["3d", "3D"],
  ["izometrik", "İzometrik"],
  ["tepeden", "Tepeden"],
];

function bellek(anahtar, varsayilan) {
  try { const v = localStorage.getItem(anahtar); return v === null ? varsayilan : JSON.parse(v); } catch { return varsayilan; }
}
function hatirla(anahtar, deger) {
  try { localStorage.setItem(anahtar, JSON.stringify(deger)); } catch {}
}

export default function App() {
  const [durum, setDurum] = useState(null);
  const [bagli, setBagli] = useState(false);
  const [secili, setSecili] = useState(null);
  const [panel, setPanel] = useState(() => bellek("panel", "sinirlar"));
  const [panelAcik, setPanelAcik] = useState(() => bellek("panelAcik", true));
  const [kapatilanSurum, setKapatilanSurum] = useState(null); // bu oturumda kapatılan güncelleme sürümü
  const [gorunum, setGorunum] = useState(null);
  const [tema, setTema] = useState(() => bellek("tema", "oto"));
  const [saat, setSaat] = useState(() => new Date().getHours());
  const [sesAcik, setSesAcik] = useState(() => bellek("ses", true));
  useEffect(() => { hatirla("ses", sesAcik); sesAyarla(sesAcik); }, [sesAcik]);
  useEffect(() => { const z = setInterval(() => setSaat(new Date().getHours()), 60000); return () => clearInterval(z); }, []);
  useEffect(() => hatirla("tema", tema), [tema]);
  const gece = tema === "gece" || (tema === "oto" && (saat < 7 || saat >= 19));

  useEffect(() => {
    let es;
    let zaman;
    const baglan = () => {
      es = new EventSource("/api/akis");
      es.onmessage = (m) => { setDurum(JSON.parse(m.data)); setBagli(true); };
      es.onerror = () => { setBagli(false); es.close(); zaman = setTimeout(baglan, 2000); };
    };
    baglan();
    return () => { es && es.close(); clearTimeout(zaman); };
  }, []);

  useEffect(() => hatirla("panel", panel), [panel]);
  useEffect(() => hatirla("panelAcik", panelAcik), [panelAcik]);

  if (!durum) return <div className="yukleniyor">Ofis açılıyor…</div>;
  const aktifGorunum = gorunum || durum.ayar.gorunum || "izometrik";
  // Güncelleme şeridi: yeni sürüm varsa ve bu sürüm kapatılmamışsa gösterilir.
  const guncelleme = durum.guncelleme && durum.guncelleme.surum !== kapatilanSurum && !guncellemeKapatildi(durum.guncelleme.surum)
    ? durum.guncelleme : null;

  const guncellemeKapat = () => {
    setKapatilanSurum(guncelleme.surum);
    try { localStorage.setItem("guncelleme-" + guncelleme.surum, "kapatildi"); } catch {}
  };

  const gorunumSec = (g) => {
    setGorunum(g);
    ayarGonder({ gorunum: g });
  };

  const sec = (id) => {
    setSecili(id);
    if (id) { setPanel("oda"); setPanelAcik(true); }
  };

  return (
    <div className={"ekran" + (gece ? " gece" : " gunduz") + (guncelleme ? " guncelleme-var" : "")}>
      <Canvas dpr={[1, 1.5]} className="tuval" gl={{ antialias: true }}>
        <color attach="background" args={[gece ? "#0b0e16" : "#e9eef5"]} />
        <Ofis durum={durum} gorunum={aktifGorunum} secili={secili} sec={sec} gece={gece} />
      </Canvas>

      {guncelleme && <GuncellemeSeridi guncelleme={guncelleme} kapat={guncellemeKapat} />}
      <UstSerit durum={durum} bagli={bagli} gorunum={aktifGorunum} gorunumSec={gorunumSec} tema={tema} setTema={setTema} sesAcik={sesAcik} setSesAcik={setSesAcik} />

      {durum.departmanlar.length === 0 && (
        <div className="bos-ofis">
          <b>Ofiste henüz departman yok.</b>
          <span>Claude'a bu klasörde "ofisi kuralım" yazın; size işlerinizi sorup departmanları birlikte açacak.</span>
        </div>
      )}

      <div className={"yan-panel" + (panelAcik ? "" : " kapali")}>
        <button className="panel-dugme" onClick={() => setPanelAcik(!panelAcik)} title="Paneli aç / kapat">
          {panelAcik ? "›" : "‹"}
        </button>
        {panelAcik && (
          <>
            <div className="sekmeler">
              {[["sinirlar", "Sınırlar"], ["oda", "Oda"], ["akis", "Akış"]].map(([k, ad]) => (
                <button key={k} className={panel === k ? "secili" : ""} onClick={() => setPanel(k)}>{ad}</button>
              ))}
            </div>
            <div className="panel-ic">
              {panel === "sinirlar" && <Sinirlar durum={durum} />}
              {panel === "oda" && <OdaBilgi durum={durum} secili={secili} sec={sec} />}
              {panel === "akis" && <Akis durum={durum} />}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function guncellemeKapatildi(surum) {
  try { return localStorage.getItem("guncelleme-" + surum) === "kapatildi"; } catch { return false; }
}

// Üstteki ince şerit. Yalnızca haber verir; güncellemeyi kendisi yapmaz.
function GuncellemeSeridi({ guncelleme, kapat }) {
  return (
    <div className="guncelleme-serit" role="status">
      <span>Yeni sürüm var (v{guncelleme.surum}). Güncellemek için Claude'a yaz: <code>Repoyu güncelle, sonra REHBER.md'deki Güncelleme bölümünün adımlarını uygula.</code></span>
      {guncelleme.adres && <a href={guncelleme.adres} target="_blank" rel="noopener noreferrer">Neler değişti</a>}
      <button className="guncelleme-kapat" title="Kapat" aria-label="Kapat" onClick={kapat}>×</button>
    </div>
  );
}

async function ayarGonder(degisiklik) {
  const r = await fetch("/api/ayarlar", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(degisiklik) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error((j.hatalar || [j.hata || "kaydedilemedi"]).join(", "));
  return j;
}

const TEMALAR = [["gunduz", "☀", "Gündüz"], ["gece", "☾", "Gece"], ["oto", "Oto", "Saate göre: 07-19 gündüz"]];

function UstSerit({ durum, bagli, gorunum, gorunumSec, tema, setTema, sesAcik, setSesAcik }) {
  const { karar, limit } = durum;
  const calisan = durum.ajanlar.filter((a) => a.durum === "calisiyor" || a.durum === "bekliyor").length;
  return (
    <div className="ust-serit">
      <div className="baslik">Sanal Ofis</div>
      <div className="karar" style={{ background: KARAR_RENK[karar.karar] }} title={karar.neden}>
        {{ NORMAL: "Normal", DIKKAT: "Dikkat", DUR: "Durdu", BILINMIYOR: "Limit bilinmiyor" }[karar.karar]}
      </div>
      <Cubuk ad="5 saat" v={limit.besSaat} ayar={durum.ayar} />
      <Cubuk ad="Hafta" v={limit.hafta} ayar={durum.ayar} />
      <div className="sayac">Çalışan: <b>{calisan}</b> / {durum.ayar.ayniAndaEnFazla}</div>
      {!bagli && <div className="kopuk">bağlantı koptu, yeniden deneniyor…</div>}
      <div className="gorunum-sec tema-sec">
        {TEMALAR.map(([k, ad, ipucu]) => (
          <button key={k} title={ipucu} className={tema === k ? "secili" : ""} onClick={() => setTema(k)}>{ad}</button>
        ))}
        <button title={sesAcik ? "Sesi kapat" : "Sesi aç"} onClick={() => setSesAcik(!sesAcik)}>{sesAcik ? "🔊" : "🔇"}</button>
      </div>
      <div className="gorunum-sec">
        {GORUNUMLER.map(([k, ad]) => (
          <button key={k} className={gorunum === k ? "secili" : ""} onClick={() => gorunumSec(k)}>{ad}</button>
        ))}
      </div>
    </div>
  );
}

function Cubuk({ ad, v, ayar }) {
  const yuzde = v && !v.gecmis ? v.yuzde : null;
  const renk = yuzde === null ? "#5b6272" : yuzde >= ayar.limitDur ? KARAR_RENK.DUR : yuzde >= ayar.limitDikkat ? KARAR_RENK.DIKKAT : KARAR_RENK.NORMAL;
  return (
    <div className="cubuk" title={v && v.sifirlanma ? "Sıfırlanma: " + new Date(v.sifirlanma * 1000).toLocaleString("tr-TR") : "Veri yok"}>
      <span>{ad}</span>
      <div className="cubuk-zemin">
        <div className="cubuk-dolu" style={{ width: (yuzde ?? 0) + "%", background: renk }} />
        <div className="cubuk-esik" style={{ left: ayar.limitDikkat + "%" }} />
        <div className="cubuk-esik dur" style={{ left: ayar.limitDur + "%" }} />
      </div>
      <b>{yuzde === null ? "—" : "%" + yuzde}</b>
    </div>
  );
}

function Sinirlar({ durum }) {
  const [taslak, setTaslak] = useState(durum.ayar);
  const [mesaj, setMesaj] = useState("");
  const [not, setNot] = useState("");
  const degisti = ["ayniAndaEnFazla", "limitDikkat", "limitDur"].some((k) => taslak[k] !== durum.ayar[k]);

  useEffect(() => { if (!degisti) setTaslak(durum.ayar); }, [durum.ayar]); // eslint-disable-line

  const kaydet = async () => {
    try {
      await ayarGonder({ ayniAndaEnFazla: taslak.ayniAndaEnFazla, limitDikkat: taslak.limitDikkat, limitDur: taslak.limitDur });
      setMesaj("Kaydedildi. Şef bir sonraki dalgada görecek.");
    } catch (e) { setMesaj("Kaydedilemedi: " + e.message); }
  };
  const durToggle = async () => {
    try { await ayarGonder({ durduruldu: !durum.ayar.durduruldu }); setMesaj(""); } catch (e) { setMesaj(e.message); }
  };
  const guncellemeToggle = async (e) => {
    try { await ayarGonder({ guncellemeKontrolu: e.target.checked }); setMesaj(""); } catch (err) { setMesaj(err.message); }
  };
  const notGonder = async () => {
    if (!not.trim()) return;
    await fetch("/api/not", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ metin: not }) });
    setNot(""); setMesaj("Not şefe bırakıldı.");
  };

  return (
    <div className="sinirlar">
      <button className={"dur-dugme" + (durum.ayar.durduruldu ? " basili" : "")} onClick={durToggle}>
        {durum.ayar.durduruldu ? "▶ Devam ettir" : "■ DUR"}
      </button>
      <p className="ipucu">
        {durum.ayar.durduruldu
          ? "Ofis durdu: yeni ajan başlatılamaz. Çalışanlar ellerindeki işi bitirir."
          : "Basınca yeni ajan başlatılamaz; şef işi güvenli bir noktada bırakır."}
      </p>

      <Kaydirici ad="Aynı anda en fazla çalışan" min={1} max={10} deger={taslak.ayniAndaEnFazla}
        degis={(v) => setTaslak({ ...taslak, ayniAndaEnFazla: v })}
        aciklama="Bu sayıya ulaşınca şef yeni ajan başlatamaz. Pro planda 1-2 önerilir. Limit %50'yi geçince en fazla 3 olur." />
      <Kaydirici ad="Dikkat eşiği (limit %)" min={10} max={99} deger={taslak.limitDikkat}
        degis={(v) => setTaslak({ ...taslak, limitDikkat: Math.min(v, taslak.limitDur - 1) })}
        aciklama="Aşılınca sohbette uyarılırsın ve tek ajan çalışır." />
      <Kaydirici ad="Dur eşiği (limit %)" min={11} max={100} deger={taslak.limitDur}
        degis={(v) => setTaslak({ ...taslak, limitDur: Math.max(v, taslak.limitDikkat + 1) })}
        aciklama="Aşılınca sohbette uyarılırsın ve yeni ajan başlatılamaz." />

      <button className="kaydet" disabled={!degisti} onClick={kaydet}>Sınırları kaydet</button>

      <label className="onay-kutusu">
        <input type="checkbox" checked={durum.ayar.guncellemeKontrolu !== false} onChange={guncellemeToggle} />
        Sürüm güncellemelerini kontrol et
      </label>
      <p className="ipucu">Açıksa ofis açılınca GitHub'a günde en çok bir kez bakar ve yeni sürüm varsa üstte haber verir. Hiçbir şey indirmez.</p>

      <div className="not-kutu">
        <label>Şefe not bırak</label>
        <textarea value={not} onChange={(e) => setNot(e.target.value)} placeholder="Ör. otel araştırmasını yarına bırak" rows={3} />
        <button onClick={notGonder} disabled={!not.trim()}>Gönder</button>
        <p className="ipucu">Not bilgidir; şef bir sonraki limit okumasında görür. Onay yerine geçmez.</p>
      </div>
      {mesaj && <p className="mesaj">{mesaj}</p>}
    </div>
  );
}

function Kaydirici({ ad, min, max, deger, degis, aciklama }) {
  return (
    <div className="kaydirici">
      <div className="kaydirici-ust"><label>{ad}</label><b>{deger}</b></div>
      <input type="range" min={min} max={max} value={deger} onChange={(e) => degis(Number(e.target.value))} />
      <p className="ipucu">{aciklama}</p>
    </div>
  );
}

function boyutYaz(b) {
  return b > 1e6 ? (b / 1e6).toFixed(1) + " MB" : b > 1e3 ? Math.round(b / 1e3) + " KB" : b + " B";
}

function OdaBilgi({ durum, secili, sec }) {
  if (!secili) {
    return (
      <div>
        <p className="ipucu">Ofiste bir odaya ya da dolaba tıklayın.</p>
        <ul className="oda-liste">
          <li onClick={() => sec("_mudurluk")}><span className="nokta" style={{ background: "#e0a43a" }} />Genel Müdürlük</li>
          {durum.departmanlar.map((d) => (
            <li key={d.id} onClick={() => sec(d.id)}><span className="nokta" style={{ background: d.gorunum?.renk || "#4f8cff" }} />{d.ad || d.id}</li>
          ))}
          <li onClick={() => sec("_arsiv")}><span className="nokta" style={{ background: "#9aa3b5" }} />Arşiv</li>
        </ul>
      </div>
    );
  }
  if (secili === "_mudurluk") {
    return (
      <div>
        <h3>Genel Müdürlük</h3>
        <p>Genel şef burada oturur: senin konuştuğun Claude. İşi departmanlara dağıtır, raporları denetler.</p>
        <p className="ipucu">Departmana girmeyen işler buradaki genel işçilere gider.</p>
        <Calisanlar durum={durum} filtre={(a) => !a.departman || a.departman === "genel"} />
      </div>
    );
  }
  if (secili === "_arsiv") {
    return (
      <div>
        <h3>Arşiv</h3>
        <p>Herkesin ortak dolabı. Her departman okuyabilir; yalnızca şef dosya koyar.</p>
        <Dosyalar liste={durum.arsiv} bos="Arşiv boş." yer="arsiv/" />
      </div>
    );
  }
  const d = durum.departmanlar.find((x) => x.id === secili);
  if (!d) return <p className="ipucu">Bu oda artık yok.</p>;
  return (
    <div>
      <h3 style={{ borderColor: d.gorunum?.renk }}>{d.ad || d.id}</h3>
      {d.hatalar?.length > 0 && (
        <div className="hata-kutu">
          <b>Tanımda hata var:</b>
          <ul>{d.hatalar.map((h) => <li key={h}>{h}</li>)}</ul>
          <span>Claude'a "{d.id} departmanını düzelt" deyin.</span>
        </div>
      )}
      <p>{d.gorev}</p>
      <dl className="bilgi">
        <dt>Model</dt><dd>{d.model}</dd>
        <dt>Masa</dt><dd>{d.calisanSayisi}</dd>
        <dt>Çalışma</dt><dd>{d.calisma?.tur === "gunluk" ? `her gün ${d.calisma.saat}` : "istenince"}</dd>
      </dl>
      <h4>Dolap</h4>
      {d.dolapAciklamasi && <p className="ipucu">{d.dolapAciklamasi}</p>}
      <Dosyalar liste={d.dolap} bos="Dolap boş." yer={`departmanlar/${d.id}/dolap/`} />
      <h4>Çalışanlar</h4>
      <Calisanlar durum={durum} filtre={(a) => a.departman === d.id} />
    </div>
  );
}

function Dosyalar({ liste, bos, yer }) {
  return (
    <>
      {liste.length === 0 ? <p className="ipucu">{bos}</p> : (
        <ul className="dosyalar">{liste.map((f) => <li key={f.ad}><span>{f.ad}</span><small>{boyutYaz(f.boyut)}</small></li>)}</ul>
      )}
      <p className="ipucu">Dosya eklemek için: <code>{yer}</code> klasörüne koyun.</p>
    </>
  );
}

function Calisanlar({ durum, filtre }) {
  const liste = durum.ajanlar.filter(filtre);
  if (!liste.length) return <p className="ipucu">Şu an kimse çalışmıyor.</p>;
  return (
    <ul className="calisanlar">
      {liste.map((a) => (
        <li key={a.id}>
          <span className="nokta" style={{ background: DURUM_RENK[a.durum] }} />
          <div><b>{a.tip || "çalışan"}</b> · {DURUM_AD[a.durum]}<br /><small>{a.sonIs}</small></div>
        </li>
      ))}
    </ul>
  );
}

const OLAY_AD = {
  SessionStart: "oturum açıldı", SessionEnd: "oturum kapandı", UserPromptSubmit: "kullanıcı yazdı", PreToolUse: "",
  PermissionRequest: "izin bekliyor", Notification: "bildirim", Stop: "işi bitirdi", SubagentStart: "göreve başladı", SubagentStop: "raporu verdi",
};

function Akis({ durum }) {
  if (!durum.akis.length) return <p className="ipucu">Henüz olay yok. Claude bu klasörde çalışınca burada görünür.</p>;
  return (
    <ul className="akis">
      {durum.akis.map((o, i) => (
        <li key={i} className={o.reddedildi ? "red" : ""}>
          <small>{new Date(o.ts).toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}</small>
          <b>{o.ajan}</b>{" "}
          {o.reddedildi ? "ajan başlatma reddedildi: " + o.reddedildi
            : OLAY_AD[o.olay] || ""}{o.olay === "PreToolUse" && !o.reddedildi ? `${o.arac}${o.girdi ? ": " + o.girdi : ""}` : ""}
          {o.departman ? ` → ${o.departman}` : ""}{o.rapor ? ` — ${o.rapor}` : ""}
        </li>
      ))}
    </ul>
  );
}
