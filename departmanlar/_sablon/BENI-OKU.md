# Departman şablonu

Bu klasör yeni departman açarken kopyalanır. `_sablon` klasörünün kendisi
ofiste görünmez ve değiştirilmez.

## `departman.json` alanları

| Alan | Zorunlu | Anlamı |
|---|---|---|
| `ad` | evet | Ekranda görünen ad. Türkçe karakter serbest. |
| `gorev` | evet | Departmanın işi, 2-3 cümle. Ajanın talimatı buradan oluşur; açık yaz. |
| `model` | evet | `haiku` (basit, ucuz) ya da `sonnet` (muhakeme isteyen). Şüphedeysen `haiku`. |
| `efor` | hayır | `low`, `medium`, `high`. Varsayılan `medium`. |
| `calisanSayisi` | evet | Odadaki masa sayısı, 1-6. Aynı anda çalışabilecek en fazla ajanı ayrıca ekrandaki sınır belirler. |
| `araclar` | hayır | Ajanın kullanabileceği araçlar. İnternet gerekmiyorsa `WebSearch` ve `WebFetch` çıkar. `Agent` asla eklenmez. |
| `calisma` | evet | `{ "tur": "istenince" }` ya da `{ "tur": "gunluk", "saat": "09:00", "gorev": "her gün yapılacak iş" }`. Günlük iş onay ister (bkz. `kurallar/onaylar.md`). |
| `dolapAciklamasi` | hayır | Kullanıcının dolaba ne koyacağı. Ekranda dolaba tıklanınca görünür. |
| `raporBicimi` | evet | Çıktı nasıl olmalı. |
| `gorunum.renk` | hayır | Oda rengi, `#rrggbb`. |
| `gorunum.esyalar` | hayır | Odaya konacak eşyalar: `bitki`, `tahta`, `kanepe`, `harita`, `ekran`, `kahve`. |

## `dolap/`

Kullanıcının bu departmana verdiği dosyalar. Yalnızca bu departman (ve genel
şef) okur. Dosya silmek ya da üzerine yazmak onay ister.

---

English: copy this folder to create a department. Fields: `ad` name, `gorev` job,
`model` haiku|sonnet, `efor` effort, `calisanSayisi` desks (1-6), `araclar` tools
(never `Agent`), `calisma` on-demand or daily, `dolapAciklamasi` what goes in the
cabinet, `raporBicimi` output format, `gorunum` room color and furniture.
