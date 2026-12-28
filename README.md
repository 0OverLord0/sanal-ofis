# Sanal Ofis

Claude ajanlarının departman departman çalıştığı, 3D bir ofiste
görselleştirildiği ve sınırlarının ekrandan ayarlandığı sistem.
*(English below.)*

- **Genel amaçlı.** Hazır departman gelmez. Kurulumda Claude size işlerinizi
  sorar ve departmanları sizinle birlikte açar.
- **Departman = oda.** Her departmanın görevi, çalışanları ve bir **dolabı**
  vardır; dolaba koyduğunuz dosyaları yalnızca o departman okur. Herkesin
  ortak kullandığı bir **arşiv** odası da vardır.
- **Hiyerarşi.** Siz yalnızca genel şefle (Claude) konuşursunuz. Şef işi
  departmanlara dağıtır, her çalışan şefe sabit biçimde rapor verir.
- **Sınırlar ekrandan.** Aynı anda kaç ajan çalışacağı, limit eşikleri ve DUR
  düğmesi ofis ekranındadır ve sistem tarafından zorla uygulanır.
- **Üç görünüm.** 3D, izometrik (2.5D) ve tepeden; gündüz, gece ya da saate göre.
- **Canlı ofis.** Blok insan karakterler. İş gelince çalışan masasına geçip yazar,
  sizden onay beklerken elini kaldırır, arşivden dosya okurken arşive yürür.
  İş yokken dinlenme odasında pinpon oynar, kanepede oturur, kahve içer.
  Karakterleri fareyle tutup fırlatabilirsiniz; düşer, kalkar, işine döner.
- **Onay listesi.** Mesaj göndermek, ödeme, rezervasyon, dosya silmek gibi
  işler her seferinde onayınızı ister.

Kurulum: [`KUR.md`](KUR.md) · Claude için rehber: [`REHBER.md`](REHBER.md) ·
Kurallar: [`kurallar/`](kurallar/)

Gereksinimler: macOS ya da Windows 10/11, Node.js 20 veya üstü, ücretli
Claude planı (Pro ya da Max) ve Claude Code. Testler: `npm test`
(Node'un yerleşik test çalıştırıcısı; `test/` klasörünü çalıştırır).

## Klasörler

| Klasör / dosya | Ne |
|---|---|
| `REHBER.md`, `GUIDE.en.md` | Ofisteki Claude için rehber (kurulum görüşmesi, departman açma) |
| `kurallar/` | Kilitli kurallar: hiyerarşi, rapor biçimi, onay listesi; ekrandan değişen sınırlar |
| `departmanlar/` | Her departman bir klasör: `departman.json` + `dolap/` |
| `ornekler/` | Örnek departman tanımları (ofiste görünmez) |
| `arsiv/` | Ortak dolap |
| `raporlar/` | Departmanların çıktıları |
| `.claude/` | Şef skill'i, departman açma skill'i, işçi ajanlar, olay kancaları |
| `ofis/` | Ofis sunucusu, 3D ekran, kanca ve limit betikleri |

## Nasıl çalışır (kısaca)

Claude Code'un olay kancaları her olayı `ofis/veri/olaylar.jsonl` dosyasına
yazar. Ofis sunucusu bu dosyayı, departman tanımlarını ve limit bilgisini okuyup
tarayıcıya canlı gönderir. Yeni ajan başlatma isteği aynı kancada sınırlara göre
denetlenir; sınır doluysa ya da DUR basılıysa istek reddedilir. Ofis yalnızca bu
bilgisayardan açılır (127.0.0.1) ve limit harcamaz.

Limit %50'yi, dikkat eşiğini (%70) ve dur eşiğini (%85) geçince sohbette bir kez
uyarılırsınız; aynı anda çalışan ajan sayısı da sırayla en fazla 3
(ekrandaki sayı daha küçükse o), 1 ve 0 olur.

Claude'un yazım düzeni [i-have-adhd](https://github.com/ayghri/i-have-adhd)
becerisidir (Ayoub Ghriss, MIT; `.claude/skills/i-have-adhd/`): kısa, önce
yapılacak iş, numaralı adımlar. Her oturumda açıktır; o oturumda kapatmak için
"adhd düzenini kapat" yazın.

## Güncelleme

Ofis açılınca GitHub'daki son sürüme bakar; yeni sürüm varsa ekranın üstünde ince
bir şerit çıkar. Şerit yalnızca haber verir, hiçbir şeyi indirmez ya da güncellemez.
Güncellemek için ofis klasöründe Claude'a şunu yazın:

> Repoyu güncelle, sonra REHBER.md'deki Güncelleme bölümünün adımlarını uygula.

Ya da kendiniz `git pull`, `npm run kur`, `npm run departman` çalıştırın. Neler değişti:
[`YENILIKLER.md`](YENILIKLER.md). Kapatmak için şeritteki ×
düğmesine basın (o sürüm için bir daha çıkmaz) ya da Sınırlar sekmesindeki "Sürüm
güncellemelerini kontrol et" kutusunu kaldırın; isterseniz `kurallar/ayarlar.json`
içine `"guncellemeKontrolu": false` de yazabilirsiniz. Gizlilik: günde en çok bir kez
GitHub'a bağlanılır, GitHub IP adresinizi görür, başka veri gönderilmez.

---

# Virtual Office (English)

A system where Claude agents work in departments, are visualized in a 3D office,
and have their limits set from the screen.

- **General purpose:** no departments out of the box; during setup Claude asks
  about your work and creates departments with you.
- **Department = room**, with a job, workers and a **cabinet** (`dolap/`) only that
  department reads; plus a shared **archive** room.
- **Hierarchy:** you talk only to the main Claude (the chief), who delegates to
  departments; every worker reports back in a fixed format.
- **Limits on screen:** max concurrent agents, usage thresholds and a STOP button,
  enforced by a hook.
- **Three views:** 3D, isometric (2.5D), top-down; day, night or by clock.
- **Living office:** blocky people walk to their desk and type when given work, raise a
  hand when waiting for you, walk to the archive, and hang out in the lounge when idle.
  You can grab and throw them; they land, get up and go back to work.
- **Approval list:** sending messages, paying, booking, deleting files etc. always
  ask first.

Setup: `KUR.md` (Turkish, English summary at the end). Guide for Claude:
`GUIDE.en.md`. Requirements: macOS or Windows 10/11, Node 20+, Claude Code with a
Pro/Max plan. Tests: `npm test` (Node's built-in test runner on `test/`).

## Updates

When the office opens it checks GitHub for the latest release at most once a day. If a
newer version exists, a thin strip appears at the top of the screen. The strip only
tells you; it does not download, run or install anything. To update, tell Claude
in the office folder: "Update the repo, then follow the Updates section of GUIDE.en.md."
Or run `git pull`, `npm run kur` and
`npm run departman` yourself. Close the strip with the × button (it won't come back for that
version), or uncheck "Sürüm güncellemelerini kontrol et" in the Sınırlar tab, or set
`"guncellemeKontrolu": false` in `kurallar/ayarlar.json`. Privacy: the office contacts
GitHub at most once a day; GitHub sees your IP address, and no other data is sent.
