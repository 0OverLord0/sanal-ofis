# Kurulum (Mac)

> **Bu dosyayı okuyan Claude için:** Kullanıcı kod bilmiyor. Adımları sen
> uygula; kullanıcıdan yalnızca senin yapamadığın şeyleri iste (şifre girmek,
> bir pencerede "Aç"a basmak, Claude hesabıyla giriş yapmak). Her adımdan sonra
> kontrol komutunu çalıştır; geçmeden sonraki adıma geçme. Bir adım başarısız
> olursa kullanıcıya sade dille ne olduğunu söyle. English summary at the end.

## Gerekenler

- macOS, Apple Silicon (M1 ve sonrası) önerilir. Intel Mac'te 3D görünüm
  yavaş olabilir; o zaman "İzometrik" ya da "Tepeden" görünümü kullanılır.
- Ücretli Claude planı (Pro ya da Max).
- Node.js 20 veya üstü.
- Claude Code.

## 1. Node.js

Kontrol: `node -v` → `v20` ya da üstü yazmalı.

Yoksa: Homebrew kuruluysa (`brew -v`) `brew install node`. Homebrew yoksa
kullanıcıdan https://nodejs.org adresinden "LTS" sürümünün Mac kurulum dosyasını
(.pkg) indirip çift tıklayarak kurmasını iste. Sonra terminali kapatıp açtır ve
tekrar kontrol et.

## 2. Claude Code

Kontrol: `claude --version`

Yoksa resmi kurulum sayfasındaki Mac komutunu kullan:
https://code.claude.com/docs/en/setup
Kurulumdan sonra kullanıcıdan bir kez `claude` yazıp Claude hesabıyla giriş
yapmasını iste (Pro/Max aboneliği; API anahtarı gerekmez).

## 3. Ofis klasörü

Klasör zaten indirildiyse bu adımı atla. İndirilmediyse:

```
git clone https://github.com/0OverLord0/sanal-ofis ~/SanalOfis
```

Depo özelse kullanıcının GitHub hesabına erişim verilmiş olmalı; yoksa sistemi
kuran kişiden klasörü zip olarak isteyin ve `~/SanalOfis` olarak açın.

## 4. Ekranı derle

```
cd ~/SanalOfis
npm run kur
```

Kontrol: `ls ofis/ui/dist/index.html` dosyayı göstermeli.

## 5. Claude Code'u bu klasörde ilk kez aç

```
cd ~/SanalOfis
claude
```

Claude Code klasöre güvenip güvenmediğini sorar: **evet**. Bu klasörün olay
kancaları (`.claude/settings.json`) ofis ekranını besler ve sınırları uygular;
güvenilmezse çalışmaz.

Kontrol: Claude'a herhangi bir kısa mesaj yazdırın, sonra:

```
node .claude/skills/sef/limit.js
```

- `KARAR: NORMAL` ya da `DIKKAT` ve yüzdeler görünüyorsa limit okuma çalışıyor.
- `KARAR: BILINMIYOR` görünüyorsa durum çubuğu limit verisi yazmamış demektir.
  `ls ofis/veri/limit.json` ile bak. Dosya yoksa: Claude Code bu planda durum
  çubuğuna limit bilgisi göndermiyor olabilir. Ofis yine çalışır; yalnızca
  limit çubukları boş kalır ve şef "BILINMIYOR" görür (DIKKAT gibi davranır).
  Bu durumu sistemi kuran kişiye bildirin.

## 6. Ofisi aç

Finder'da `~/SanalOfis` klasöründeki **`Ofisi-Ac.command`** dosyasına çift
tıklayın. İlk seferde macOS "geliştirici doğrulanamadı" diyebilir: dosyaya sağ
tıklayıp **Aç** deyin, çıkan pencerede yine **Aç**. Tarayıcıda ofis açılır:
http://127.0.0.1:4848

Kolaylık için: bu dosyayı sağ tık → "Takma Ad Yarat" → oluşan takma adı
Masaüstü'ne sürükleyin.

Terminalden açmak isteyen için: `npm start`

Kontrol: tarayıcıda "Sanal Ofis" başlığı ve boş bir ofis (Genel Müdürlük ve
Arşiv) görünmeli. Altta "Ofiste henüz departman yok" yazar.

## 7. Kurulum görüşmesi

Claude Code'da (bu klasörde) "ofisi kuralım" yazın. Claude `REHBER.md`
dosyasındaki kurulum görüşmesini başlatır: işlerinizi sorar, departman taslağı
önerir, onayınızla kurar.

## Claude uygulaması mı, terminal mi?

- Departmanların gerçekten çalışması (ajanların başlaması, ofiste görünmesi,
  sınırların uygulanması) **Claude Code** ile olur. Terminal istemeyen kullanıcı
  Mac'teki Claude masaüstü uygulamasının Code bölümünü kullanabilir; klasör
  olarak `~/SanalOfis` seçilir.
- Normal Claude sohbeti bu klasörü okuyup sistemi anlayabilir, departman
  tanımlarını konuşabilir; ama ajanları başlatamaz.

## Güncelleme

Sistemi kuran kişi yeni sürüm yayınladığında:

```
cd ~/SanalOfis && git pull && npm run kur
```

Kullanıcının kendi verisi (departmanlar, dolaplar, arşiv, raporlar, ayarlar,
`DURUM.md`) Git'e dahil değildir; güncelleme bunlara dokunmaz.

---

## English summary

Mac, Node 20+, Claude Code logged in with a Pro/Max plan. Clone to
`~/SanalOfis`, run `npm run kur`, open `claude` in the folder once and trust it
(hooks feed the office and enforce limits), check `node .claude/skills/sef/limit.js`,
then double-click `Ofisi-Ac.command` (right-click → Open the first time) to open
http://127.0.0.1:4848. Say "ofisi kuralım" to Claude to start the setup interview.
Agents only run in Claude Code (terminal or the Code section of the Claude Mac app).
Update with `git pull && npm run kur`; user data is git-ignored.
