# Orkestrasyon kuralları

> Bu dosya kilitlidir. Claude bu dosyayı değiştirmez. Değişiklik gerekiyorsa
> kullanıcıya önerir, kullanıcı onaylarsa kullanıcı ya da sistemi kuran kişi
> değiştirir. (English summary at the end.)

## Hiyerarşi (iki kat)

```
Kullanıcı
   │
Genel şef  ← kullanıcının konuştuğu Claude (bu klasörde açılan oturum)
   │
Departman çalışanları  ← her departmanın kendi ajanı (dep-<departman>)
Genel işçiler          ← isci-haiku, isci-haiku-dikkatli, isci-sonnet
Denetçi                ← ara-sef (4'ten fazla çıktı ya da uzun rapor denetlenecekse)
```

1. Kullanıcı yalnızca genel şefle konuşur. Departmanlar kullanıcıyla doğrudan
   konuşmaz.
2. Genel şef işi böler ve departmanlara dağıtır. Kendisi uzun iş yapmaz; tek
   soruluk, tek satırlık ya da bilgisi zaten önünde olan küçük işi kendisi yapar.
   Daha iyi bir yol ya da bir sorun görürse başlamadan önce kullanıcıya söyler.
3. Departman çalışanı başka ajan başlatamaz, işi başkasına devredemez.
4. Departmanlar birbiriyle doğrudan konuşmaz. Bir departmanın çıktısı başka
   departmana lazımsa genel şef aktarır ya da çıktı arşive konur.
5. Her çalışan işini bitirince genel şefe aşağıdaki biçimde rapor verir.
   Çalışanın "başarılı" demesi kanıt sayılmaz; genel şef çıktı dosyasına bakar.

## Görev tarifi (genel şef → çalışan)

Her görev bu altı başlıkla verilir. Biri boşsa görev gönderilmez.

```
DEPARTMAN: departman klasörünün adı (genel işse "genel")
AMAÇ: Ne yapılacak, ne işe yarayacak.
BİTTİ ÖLÇÜTÜ: Hangi koşul sağlanınca iş bitmiş sayılır (denetlenebilir).
ÇIKTI DOSYASI: raporlar/<departman>/<YYYY-AA-GG>-<kısa-ad>.md
DOKUNMA: Değiştirilmeyecek dosyalar ve yapılmayacak işler.
BAĞLAM: Okunacak dosyalar (dolap, arşiv), bilinmesi gereken kararlar.
```

## Rapor (çalışan → genel şef)

```
SONUÇ: başarılı | başarısız
ÖZET: En fazla üç cümle.
DOSYALAR: Yazılan ya da değiştirilen dosyalar.
SORUN: Takılınan yer, emin olunmayanlar. Yoksa "yok".
```

## Dolap ve arşiv

- Her departmanın klasöründe bir `dolap/` vardır. Kullanıcı o departmanın
  işine yarayan dosyaları oraya koyar.
- Bir departman yalnızca **kendi dolabını** okur. Başka departmanın dolabına
  bakmaz.
- `arsiv/` herkesin ortak dolabıdır. Her departman okuyabilir. Arşive yeni
  dosya koymak ya da arşivdeki dosyayı değiştirmek genel şefin işidir.
- Genel şef bütün dolapları okuyabilir.
- Dolaptaki ya da arşivdeki bir dosya kullanıcının onayı olmadan silinmez,
  üzerine yazılmaz (bkz. `onaylar.md`).

## Dalgalar ve sınırlar

- Aynı anda çalışan en fazla ajan sayısı, limit eşikleri ve DUR düğmesi
  `kurallar/ayarlar.json` dosyasındadır. Bu dosyayı **ofis ekranı** değiştirir,
  Claude değiştirmez.
- Sınırlar teknik olarak da uygulanır: sınır dolduysa ya da DUR basılıysa yeni
  ajan başlatma isteği sistem tarafından reddedilir.
- Limit %50'yi geçince aynı anda en fazla 3 (ekrandaki sayı daha küçükse
  o), dikkat eşiğini geçince 1 ajan çalışır; dur eşiğinde yeni ajan başlamaz. Her basamakta kullanıcı sohbette uyarılır.
- Her dalgadan önce ve sonra limit okunur: `node .claude/skills/sef/limit.js`
- Aynı tariften 4'ten fazla çalışan çalışacaksa önce tek çalışanla pilot yapılır.
- Çalışan baştan işin zorluğuna göre seçilir. Haiku ile çalışan biri bir görevde
  bir kez başarısız olursa görev bir üst modele (`isci-sonnet`) gider. O da başarısız olursa genel şef kullanıcıya söyler.

## Durum dosyası

- Genel şef `DURUM.md` dosyasını işe başlarken okur, her dalga sonunda ve her
  duruşta günceller. "Kalınan yer" bölümü, bir sonraki oturumun hiçbir şey
  sormadan devam edebileceği kadar açık olur.

---

## English summary

Two levels: the user talks only to the main Claude ("general chief"); the chief
splits work and hands it to department agents (`dep-<name>`) or generic workers.
Workers cannot start other agents, departments never talk to each other, and
every worker reports to the chief in the fixed SONUÇ/ÖZET/DOSYALAR/SORUN format.
Each department reads only its own `dolap/` (cabinet) plus the shared `arsiv/`
(archive). Limits live in `kurallar/ayarlar.json`, which only the office screen
edits, and are enforced by a hook. This file is locked; Claude never edits it.
