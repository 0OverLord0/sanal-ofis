---
name: departman-ac
description: Sanal ofiste yeni departman açma, var olanı düzeltme ya da kaldırma. Kullanıcı yeni bir iş alanı istediğinde, kurulum görüşmesinde onaylanan departmanları kurarken ya da bir departmanın tanımını değiştirirken yükle.
---

# Departman açma

Önce `REHBER.md` bölüm 2'deki görüşmeyle kullanıcının onayını al. Onaysız
departman açma; çalışan sayısını artırmak da onay ister (`kurallar/onaylar.md`).

## Açmak

1. **Ad seç.** Kısa ad: küçük harf, rakam, tire; Türkçe harf ve boşluk yok
   (`ucak-bileti`, `otel`, `muhasebe`). Ekranda görünen ad `ad` alanındadır,
   orada Türkçe serbest.
2. **Kopyala.** `departmanlar/_sablon` → `departmanlar/<kisa-ad>`. İçindeki
   `BENI-OKU.md` dosyasını yeni klasörde bırakabilir ya da silebilirsin.
3. **Doldur.** `departman.json`. İyi bir `gorev` şunları söyler:
   - Girdi: ne verilir (dolaptaki hangi dosya, tarih aralığı, bölge).
   - İş: ne araştırılır ya da hesaplanır, hangi kaynaklara bakılır.
   - Çıktı: tablo mu, liste mi, taslak mı; ne işaretlenir.
   - Sınır: ne yapılmaz (ör. "rezervasyon yapma, yalnızca karşılaştır").
   Model seçimi: liste, tablo, toplama → `haiku`. Karşılaştırma, yorum, zor
   araştırma → `sonnet`. Şüphedeysen `haiku` ile başla, beğenilmezse yükselt.
   İnternet gerekmiyorsa `araclar` listesinden `WebSearch` ve `WebFetch`'i çıkar.
4. **Üret.** `node ofis/departman-uret.js`. "HATA" satırı çıkarsa yazanı düzelt,
   tekrar çalıştır. "TAMAM" görmeden devam etme.
5. **Göster.** Kullanıcıdan ofis ekranını yenilemesini iste; yeni oda görünür.
   Dolabına ne koyacağını söyle (`dolapAciklamasi`) ve klasörün yerini ver:
   `departmanlar/<kisa-ad>/dolap/`.
6. **Pilot.** `sef` skill'indeki kalıpla tek küçük görev ver
   (`DEPARTMAN: <kisa-ad>`, ajan: `dep-<kisa-ad>`). Sonucu kullanıcıya göster.
7. **Günlükse.** `calisma.tur` `gunluk` ise kullanıcıya sor: "Her gün saat X'te
   kendiliğinden çalışsın mı? Limitten her gün harcar." Onaylarsa kullanıcıdan
   şu komutu çalıştırmasını iste ya da onayıyla sen çalıştır:
   `node ofis/zamanla.js --kur`. Zamanlama saatinde bilgisayar kapalıysa o günkü
   iş çalışmaz: Mac uykudan uyanınca bir kez telafi eder, tam kapalıysa atlanır;
   Windows'ta kaçırılan görev sonra çalışmaz ve Windows oturumu açık olmalıdır.
8. **Kaydet.** `DURUM.md` içindeki departman tablosuna ekle.

## Düzeltmek

`departman.json` dosyasını değiştir → `node ofis/departman-uret.js` → pilot.
Ajan dosyasını (`.claude/agents/dep-*.md`) asla elle değiştirme; her üretimde
üzerine yazılır.

## Kaldırmak (onay ister)

Kullanıcı açıkça onaylarsa: departman klasörünü silmeden önce dolabındaki
dosyaları nereye taşımak istediğini sor (arşiv ya da kullanıcının kendi
klasörü). Sonra klasörü kaldır ve `node ofis/departman-uret.js` çalıştır;
eski ajan dosyası kendiliğinden kalkar. Günlükse `node ofis/zamanla.js --kur`.

## Görünüm

`gorunum.renk` oda rengidir; `gorunum.esyalar` şunlardan seçilir: `bitki`,
`tahta`, `kanepe`, `harita`, `ekran`, `kahve`. Masa sayısı `calisanSayisi`.
Ofis yerleşimi kendiliğinden yapılır; koordinat yazma. Listede olmayan bir eşya
isterse kullanıcıya bunun sistemi kuran kişiye iletilmesi gerektiğini söyle.
