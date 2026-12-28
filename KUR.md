# Kurulum (Mac ve Windows)

> **Bu dosyayı okuyan Claude için:** Kullanıcı kod bilmiyor. Adımları sen
> uygula; kullanıcıdan yalnızca senin yapamadığın şeyleri iste (şifre girmek,
> bir pencerede "Aç"a ya da "Yine de çalıştır"a basmak, Claude hesabıyla giriş
> yapmak). Her adımda önce kullanıcının işletim sistemini öğren (Mac ya da
> Windows) ve yalnızca o sistemin satırlarını uygula. Her adımdan sonra kontrol
> komutunu çalıştır; geçmeden sonraki adıma geçme. Bir adım başarısız olursa
> kullanıcıya sade dille ne olduğunu söyle. English summary at the end.

## Gerekenler

- **Mac:** macOS, Apple Silicon (M1 ve sonrası) önerilir. Intel Mac'te 3D
  görünüm yavaş olabilir; o zaman "İzometrik" ya da "Tepeden" görünümü kullanılır.
- **Windows:** Windows 10 ya da 11. Ekran aynı şekilde çalışır; ayrıca
  Windows'un "Windows korumasıyla..." uyarısı çıkabilir (adım 6).
- Ücretli Claude planı (Pro ya da Max).
- Node.js 20 veya üstü.
- Claude Code.

Komutlar: **Mac** için Terminal, **Windows** için PowerShell (Başlat'a
"PowerShell" yazın) kullanılır. Aşağıda her adımda iki sistemin komutu ayrı
verilmiştir.

## 1. Node.js

Kontrol (ikisinde de): `node -v` → `v20` ya da üstü yazmalı.

- **Mac:** Homebrew kuruluysa (`brew -v`) `brew install node`. Homebrew yoksa
  kullanıcıdan https://nodejs.org adresinden "LTS" sürümünün Mac kurulum dosyasını
  (.pkg) indirip çift tıklayarak kurmasını iste. Sonra terminali kapatıp açtır ve
  tekrar kontrol et.
- **Windows:** `winget install OpenJS.NodeJS.LTS` (winget varsa). Yoksa
  kullanıcıdan https://nodejs.org adresinden "LTS" sürümünün Windows kurulum
  dosyasını (.msi) indirip çalıştırmasını iste. Kurulumdan sonra PowerShell'i
  kapatıp açtır ve kontrol et.

## 2. Claude Code

Kontrol (ikisinde de): `claude --version`

- **Mac:** Resmi kurulum sayfasındaki Mac komutunu kullan:
  https://code.claude.com/docs/en/setup
- **Windows:** Aynı sayfadaki Windows kurulumunu kullan. Kurulumdan sonra
  `where claude` yazın; çıkan yol **.exe** ile bitmeli. Yalnızca `.cmd` ile biten
  bir yol çıkıyorsa zamanlı görevler çalışmaz; resmi sayfadaki yerel kurulumu
  yapın.
- Kurulumdan sonra (ikisinde de) kullanıcıdan bir kez `claude` yazıp Claude
  hesabıyla giriş yapmasını iste (Pro/Max aboneliği; API anahtarı gerekmez).

## 3. Ofis klasörü

Klasör zaten indirildiyse bu adımı atla. İndirilmediyse:

- **Mac:**
  ```
  git clone https://github.com/0OverLord0/sanal-ofis ~/SanalOfis
  ```
- **Windows** (Git for Windows kuruluysa; yoksa `winget install Git.Git`):
  ```
  git clone https://github.com/0OverLord0/sanal-ofis %USERPROFILE%\SanalOfis
  ```
  Git istemiyorsanız klasörü zip olarak alıp `%USERPROFILE%\SanalOfis` olarak açın.

## 4. Ekranı derle

- **Mac:**
  ```
  cd ~/SanalOfis
  npm run kur
  ```
  Kontrol: `ls ofis/ui/dist/index.html` dosyayı göstermeli.
- **Windows:**
  ```
  cd %USERPROFILE%\SanalOfis
  npm run kur
  ```
  Kontrol: `dir ofis\ui\dist\index.html` dosyayı göstermeli.

`npm run kur` paketleri kilit dosyasındaki sürümlerle kurar ve ekranı derler;
hiçbir proje dosyasını değiştirmez.

## 5. Claude Code'u bu klasörde ilk kez aç

- **Mac:**
  ```
  cd ~/SanalOfis
  claude
  ```
- **Windows:**
  ```
  cd %USERPROFILE%\SanalOfis
  claude
  ```

Claude Code klasöre güvenip güvenmediğini sorar: **evet**. Bu klasörün olay
kancaları (`.claude/settings.json`) ofis ekranını besler ve sınırları uygular;
güvenilmezse çalışmaz.

Kontrol: Claude'a herhangi bir kısa mesaj yazdırın, sonra (ikisinde de):

```
node .claude/skills/sef/limit.js
```

- `KARAR: NORMAL` ya da `DIKKAT` ve yüzdeler görünüyorsa limit okuma çalışıyor.
- `KARAR: BILINMIYOR` görünüyorsa durum çubuğu limit verisi yazmamış demektir.
  Mac'te `ls ofis/veri/limit.json`, Windows'ta `dir ofis\veri\limit.json` ile
  bak. Dosya yoksa: Claude Code bu planda durum çubuğuna limit bilgisi
  göndermiyor olabilir. Ofis yine çalışır; yalnızca limit çubukları boş kalır ve
  şef "BILINMIYOR" görür (DIKKAT gibi davranır). Bu durumu sistemi kuran kişiye
  bildirin.

## 6. Ofisi aç

- **Mac:** Finder'da `~/SanalOfis` klasöründeki **`Ofisi-Ac.command`** dosyasına
  çift tıklayın. İlk seferde macOS "geliştirici doğrulanamadı" diyebilir: dosyaya
  sağ tıklayıp **Aç** deyin, çıkan pencerede yine **Aç**.
  Kolaylık için: bu dosyayı sağ tık → "Takma Ad Yarat" → oluşan takma adı
  Masaüstü'ne sürükleyin.
- **Windows:** Explorer'da `%USERPROFILE%\SanalOfis` klasöründeki
  **`Ofisi-Ac.cmd`** dosyasına çift tıklayın. "Windows, uygulamayı korumak için
  ... engelledi" (SmartScreen) uyarısı çıkarsa **Ek bilgi**'ye, sonra
  **Yine de çalıştır**'a basın. İlk açılışta ekran hazır değilse betik kendisi
  `npm run kur` çalıştırır; birkaç dakika sürebilir. Komut penceresi açık
  kalmalıdır; kapatınca ofis durur.

Her iki sistemde de tarayıcıda ofis açılır: http://127.0.0.1:4848

Terminalden açmak isteyen için (ikisinde de): `npm start`

Kontrol: tarayıcıda "Sanal Ofis" başlığı ve boş bir ofis (Genel Müdürlük ve
Arşiv) görünmeli. Altta "Ofiste henüz departman yok" yazar.

## 7. Kurulum görüşmesi

Claude Code'da (bu klasörde) "ofisi kuralım" yazın. Claude `REHBER.md`
dosyasındaki kurulum görüşmesini başlatır: işlerinizi sorar, departman taslağı
önerir, onayınızla kurar.

## Günlük zamanlama (isteğe bağlı)

Bir departman her gün kendiliğinden çalışacaksa (`calisma.tur` `gunluk`), bu
kullanıcının onayıyla kurulur. Her gün limitten harcar. Komut iki sistemde de
aynıdır:

```
node ofis/zamanla.js          (listele)
node ofis/zamanla.js --kur    (kur ya da güncelle)
node ofis/zamanla.js --kaldir (hepsini kaldır)
```

- **Mac:** launchd kullanılır; `~/Library/LaunchAgents/com.sanalofis.<departman>.plist`
  yazılır. Mac uykudayken saat gelirse uyanınca iş bir kez çalışır. Mac tamamen
  kapalıysa o günkü iş atlanır.
- **Windows:** Görev Zamanlayıcı kullanılır; görev adı `SanalOfis-<departman>`.
  Görev yalnızca Windows oturumu açıkken çalışır. Bilgisayar o saatte kapalıysa
  o günkü iş atlanır; bu betik "kaçırılan görevi sonra çalıştır" ayarını açmaz.
- Node.js ya da Claude Code'un yeri değişirse (yeniden kurulumda) `node
  ofis/zamanla.js --kur` komutunu yeniden çalıştırın; yollar görevlere yeniden
  yazılır.

## Güncelleme

Ofis açılınca GitHub'daki son sürüme bakar. Yeni sürüm varsa ekranın üstünde ince
bir şerit çıkar. Şerit yalnızca haber verir; hiçbir şeyi indirmez, çalıştırmaz ya da
güncellemez.

En kolayı, ofis klasöründe Claude'a şunu yazmak:

> Repoyu güncelle, sonra REHBER.md'deki Güncelleme bölümünün adımlarını uygula.

Kendiniz yapmak isterseniz klasörde sırayla çalıştırın:

- **Mac:** `cd ~/SanalOfis && git pull && npm run kur && npm run departman`
- **Windows:** `cd %USERPROFILE%\SanalOfis` ve sonra `git pull`, `npm run kur`, `npm run departman`

Uyarıyı kapatmak için şeridin sağındaki × düğmesine basın; o sürüm için bir daha
çıkmaz. Tamamen kapatmak için ekranda **Sınırlar** sekmesindeki "Sürüm
güncellemelerini kontrol et" kutusunu kaldırın ya da `kurallar/ayarlar.json`
dosyasına `"guncellemeKontrolu": false` yazın.

Gizlilik: ofis günde en çok bir kez GitHub'a bağlanır. GitHub bu bağlantıda
bilgisayarınızın IP adresini görür; başka hiçbir veri gönderilmez.

Kullanıcının kendi verisi (departmanlar, dolaplar, arşiv, raporlar, ayarlar,
`DURUM.md`) Git'e dahil değildir; güncelleme bunlara dokunmaz.

---

## English summary

Mac or Windows 10/11, Node 20+, Claude Code logged in with a Pro/Max plan. Clone to
`~/SanalOfis` (Mac) or `%USERPROFILE%\SanalOfis` (Windows), run `npm run kur`, open
`claude` in the folder once and trust it (hooks feed the office and enforce limits),
check `node .claude/skills/sef/limit.js`, then open the office: double-click
`Ofisi-Ac.command` on Mac (right-click → Open the first time), or `Ofisi-Ac.cmd` on
Windows (SmartScreen: More info → Run anyway). Both open http://127.0.0.1:4848. Say
"ofisi kuralım" to Claude to start the setup interview. Agents only run in Claude
Code. Daily scheduling: `node ofis/zamanla.js --kur` (launchd on Mac, Task Scheduler
on Windows; a missed run while the computer is off is skipped). Update with
`git pull && npm run kur && npm run departman`, or tell Claude: "Update the repo, then follow the Updates section of GUIDE.en.md."; user data is git-ignored. The office checks GitHub for a
newer release at most once a day and only shows a notice (see "Güncelleme" above).
