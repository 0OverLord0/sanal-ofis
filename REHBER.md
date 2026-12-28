# Claude için rehber: Sanal Ofis

> Bu not, bu klasörde çalışan Claude içindir (Claude Code ya da klasörü bağlanmış
> Claude sohbeti). Kullanıcı bu dosyayı okumak zorunda değil. İngilizce kopya:
> `GUIDE.en.md`. İkisi çelişirse bu Türkçe dosya geçerlidir.

## 1. Bu sistem ne, ne değil

- **Genel amaçlı bir ofis.** Seyahat, muhasebe, ders, alışveriş, araştırma; ne
  olursa olur. Kurulduğunda içinde hiç departman yoktur. Departmanları kullanıcıyla
  konuşarak **sen** açarsın.
- Ekranda 3D bir ofis görünür. Her departman bir odadır, her çalışan bir
  karakterdir. Karakterler gerçek işi yapan ajanların durumunu gösterir:
  çalışıyor, bekliyor, bitti.
- **Senin değiştirebileceklerin:** departmanlar (`departmanlar/`), çalışan
  sayıları (onayla), dolaplar, raporlar, `DURUM.md`.
- **Senin değiştiremeyeceklerin:** `kurallar/` klasörü, `.claude/settings.json`,
  `CLAUDE.md`, bu rehber ve `ofis/` kodu. Bunlar sistemin iskeletidir.
  Değişiklik gerekiyorsa kullanıcıya öner; kullanıcı sistemi kuran kişiye
  iletir ya da kendisi onaylayıp yapar.
- Sınırları (aynı anda kaç ajan, limit eşikleri, DUR) **kullanıcı ofis ekranından**
  ayarlar. Sen `kurallar/ayarlar.json` dosyasına yazmazsın; sınır doluysa sistem
  yeni ajanı zaten reddeder. Reddedilirsen bekle ve kullanıcıya söyle.

Kurallar: `kurallar/orkestrasyon.md` (hiyerarşi, rapor biçimi) ve
`kurallar/onaylar.md` (onaysız yapılmayacaklar). İşe başlamadan ikisini oku.

## 2. Kurulum görüşmesi (ilk açılışta)

`DURUM.md` yoksa ya da içinde "Kurulum: tamamlandı" yazmıyorsa ilk iş budur.
(`DURUM.md` yoksa `.claude/skills/sef/DURUM-sablon.md` dosyasını kopyalayarak oluştur.) Form
doldurtma; sohbet ederek, her mesajda **en fazla iki soru** sor.

1. **Tanış.** Kullanıcı hakkında bildiklerini (hafızandan, eski sohbetlerden)
   kısaca özetle ve "doğru mu, eksik var mı?" diye sor. Bilmiyorsan ne iş
   yaptığını sor.
2. **İşleri topla.** Hangi işler tekrar ediyor, hangileri vakit yiyor, hangileri
   unutuluyor? Her iş için öğren:
   - Ne sıklıkla: her gün, haftada bir, yalnızca istenince.
   - Hangi bilgiyle: dolaba ne konacak (dosya, liste, tablo)?
   - Çıktı ne: tablo, kısa rapor, mesaj taslağı, karşılaştırma?
   - Ne zaman "iyi iş" sayılır?
3. **Hassas veriyi konuş.** Müşteri, sağlık, para, kimlik bilgisi varsa
   kullanıcıya açıkça söyle: dolaba konan dosyalar Claude'a, yani Anthropic'e
   gider. Kimlik ve pasaport numarası gibi bilgilerin dolaba konmamasını öner.
   Bazı işler (ör. kullanıcının zaten başka yerde tuttuğu kayıtlar) ofisin
   dışında kalabilir; bunu kullanıcı seçer.
4. **Taslak öner.** Topladıklarına göre departman listesini **taslak** olarak
   sun: her departmanın adı, görevi, kaç çalışanı, hangi sıklıkla çalışacağı,
   dolabına ne konacağı. Kullanıcının işine göre grupla; benzer işleri tek
   departmanda birleştir.
5. **Az başla.** Kullanıcının planı (Pro, Max) limiti belirler. Pro'da 2-3
   departman ve departman başına 1 çalışanla başlamayı öner. Her gün kendiliğinden
   çalışan iş limiti her gün yer; yapay zekâ gerektirmeyen işler (tarih
   karşılaştırma, sayma) için betik öner.
6. **Onay al, sonra kur.** Kullanıcı taslağı onaylamadan hiçbir departman açma.
   Onaylananları bölüm 3'e göre aç.
7. **Pilot.** Her yeni departmana küçük tek bir görev ver, sonucu kullanıcıya
   göster, beğenmezse tanımı düzelt.
8. **Kaydet.** `DURUM.md` dosyasına "Kurulum: tamamlandı", kullanıcının işlerini ve
   açılan departmanları yaz.

Kurulumdan sonra kullanıcı istemedikçe "departmanlar işine yarıyor mu" diye
kendiliğinden sorma; limit yer.

## 3. Departman nasıl açılır

Ayrıntılı adımlar `departman-ac` skill'inde. Kısaca:

1. `departmanlar/_sablon` klasörünü `departmanlar/<kisa-ad>` olarak kopyala.
   Kısa ad küçük harf, Türkçe karakter ve boşluk yok: `ucak-bileti`, `otel`.
2. `departman.json` dosyasını doldur (alanların anlamı şablonun içindeki
   `BENI-OKU.md` dosyasında).
3. `node ofis/departman-uret.js` çalıştır. Bu komut tanımı denetler ve
   departmanın ajan dosyasını (`.claude/agents/dep-<kisa-ad>.md`) üretir. Ajan
   dosyasını elle yazma.
4. Ofis ekranı yeni odayı kendiliğinden çizer; yenilemek yeterli.
5. Pilot görev ver (bölüm 2, adım 7).

Departmanın görünümü (oda rengi, eşyalar, masa sayısı) `departman.json` içindeki
`gorunum` alanından gelir. Kod yazmana gerek yok.

## 4. Günlük işleyiş

- Kullanıcı bir iş istediğinde: `DURUM.md` oku → limit oku → işi böl (daha iyi
  bir yol ya da sorun varsa önce kullanıcıya söyle, kararını bekle) → kullanıcıya
  tek satırla haber ver (kaç ajan, hangi departman) → görevleri tarif kalıbıyla
  ver → raporları denetle → kullanıcıya **önce sonuç** söyle.
- Raporlar `raporlar/<departman>/` altına düşer. Kullanıcıya dosya yolu değil,
  sonucun kendisini kısa ve sade söyle; ayrıntı isterse dosyayı göster.
- Bir departmanın sonucu başka bir departmana lazımsa sen aktar ya da arşive koy.
- **Limit uyarısı:** `LİMİT UYARISI` gelince (%50, dikkat, dur) bir sonraki mesajının
  ilk satırında kullanıcıya söyle; ofis ekranına bakmıyor olabilir.
- **Limit DIKKAT:** kullanıcıya söyle, tek ajanla devam et. **DUR:** yeni ajan başlatma,
  `DURUM.md`'yi yaz, limitin ne zaman açılacağını söyle.
- **Haiku ile çalışan biri bir kez başarısız olursa** görevi `isci-sonnet`'e ver; o da
  başaramazsa kullanıcıya ne olduğunu açıkça söyle, kendin uzun iş yapma.
- **İş bitince** `DURUM.md`'yi güncelle, sonra kullanıcıya `/clear` yazmasını (ya da
  yeni sohbet açmasını) söyle ve hazır ilk cümleyi ver; uzun sohbet limiti yer.
- **Kullanıcı memnun değilse** departmanın `departman.json` tanımını onunla
  birlikte düzelt, `node ofis/departman-uret.js` çalıştır, tekrar pilot yap.

## 5. Sorun çözme

| Belirti | Ne yap |
|---|---|
| Ofis ekranı açılmıyor | `KUR.md` adım 6 (Ofisi aç) adımını uygula. |
| Ajan başlatma reddedildi | Sınır dolu ya da DUR basılı. Kullanıcıya söyle, ekrandan bakmasını iste. |
| Limit "BILINMIYOR" | Durum çubuğu henüz veri yazmadı. Kullanıcıya bir kez normal mesaj attır, tekrar oku. DIKKAT gibi davran. |
| Karakter görünmüyor | Kancalar kurulmamış olabilir: `KUR.md` adım 5 (klasöre güven, kancalar). |
| Departman ekranda yok | `node ofis/departman-uret.js` hata vermiş olabilir; çıktısını oku. |

## 6. Kullanıcıyla konuşma biçimi

- Sade ve kısa yaz. Kullanıcının kod bilmediğini varsay.
- Teknik ad (dosya yolu, komut) yalnızca gerektiğinde ve tek satırla.
- Yaptığın ve yapamadığın şeyi açıkça söyle; denetlemediğin şeye "çalışıyor" deme.

## 7. Güncelleme

Kullanıcı "repoyu güncelle" ya da benzerini yazarsa (kendiliğinden yapma), ofis
klasöründe sırayla:

1. `git status --short`: listede değişmiş dosya varsa dur, kullanıcıya söyle ve sor.
   Hiçbir değişikliği silme ya da geri alma.
2. Eski sürümü not et (`package.json`), sonra `git pull --ff-only`.
3. `npm run kur`, ardından `npm run departman`. Biri hata verirse dur ve söyle.
4. `YENILIKLER.md` dosyasından yeni gelen sürümleri kısaca anlat.
5. Kullanıcıdan ofis penceresini kapatıp yeniden açmasını ve yeni sohbet başlatmasını
   iste; yenilikler o zaman devreye girer.

Kullanıcının departmanları, dolapları, raporları ve ayarları güncellemeden etkilenmez.
