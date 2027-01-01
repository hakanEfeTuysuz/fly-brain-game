# 🪰 Sinek Beyni Oyunu

[![Testler](https://github.com/hakanEfeTuysuz/fly-brain-game/actions/workflows/test.yml/badge.svg)](https://github.com/hakanEfeTuysuz/fly-brain-game/actions/workflows/test.yml)

Gerçek bir meyve sineği (*Drosophila melanogaster*) beyninin bağlantı haritasından (connectome) kurulmuş bir beyin modeli, 3D bir bahçede **meyve topluyor**, **zehirli meyveden kaçınmayı öğreniyor** ve **fırlatılan terliklerden kaçıyor**. Sineği sen yönetmiyorsun: onu yöneten, **FlyWire tam beyin connectome'undan** alınmış iki yarıkürede **13.183 gerçek nöron** ve **2,8 milyon gerçek sinaps**. Her sinapsın uyarıcı mı baskılayıcı mı olduğu da nörotransmitter verisinden geliyor. Meyvelerin kokuları da gerçek: her biri gerçek uçucu bileşiklerin karışımı ve bu bileşiklerin koku reseptörlerine etkisi **DoOR** veritabanındaki ölçümlerden geliyor.

### 🎮 [Tarayıcıda oyna → hakanefetuysuz.github.io/fly-brain-game](https://hakanefetuysuz.github.io/fly-brain-game/)

![Oyun ekranı](docs/screenshot.jpg)

## Nasıl oynanır?

| | |
|---|---|
| **Zemine tıkla** | Seçili meyveyi koy (**1–5** tuşlarıyla meyve seç). Sinek kokuyu iki anteniyle alır ve kaynağa yönelir. |
| 🍌 🍎 🍓 | Tatlı meyveler: yiyince **ödül dopamini** salınır, o koku daha da çekici olur. |
| 🫐 **Zehirli mersin** | Güzel kokar ama zehirlidir. Bir iki lokmadan sonra sinek ondan kaçınmayı **öğrenir**. |
| 🤢 **Çürük meyve** | Kokusu (geosmin + CO2) **doğuştan** iticidir; sinek hiç konmaz. |
| 🥿 **Terlik at** (Boşluk) | Yaklaşan terliği gören LC4 / LPLC2 nöronları **Giant Fiber**'ı ateşler, sinek sıçrar. |
| 🔬 **Lezyon** | Devreleri tek tek kapat: Giant Fiber, Lateral Horn, Mushroom Body öğrenmesi, görme, sıcaklık algısı. |
| 🎯 **Deneyler** | Oyunun hedefi: sol üstteki 7 görevi sırayla tamamla, her biri bir ★ (aşağıya bak). |
| 📊 **Özet** | Oyunu duraklatır: süre, yenen meyveler, kaçışlar ve sineğin **ne öğrendiği** (her kokuya tercihinin başlangıçtan bu yana değişimi). Enerji bitince kendiliğinden açılır. |
| ↺ | Yeni sinek: hafıza sıfırlanır, doğuştan tercihler aynı kalır. |
| 🔊 **Ses** (M) | Kanat vızıltısı, gerçek bir meyve sineğinin kanat çırpma frekansında (~210 Hz) çalar. Sıcakta tizleşir, gece serinde pesleşir; sinek yerken kanatlarını kapattığı için susar. Giant Fiber sıçraması, terlik, ödül ve ceza dopamini, gece cırcır böcekleri ve sıcakta ağustos böceği sesleri de var. Hepsi Web Audio ile anında üretilir; ses dosyası yoktur. |

### 🎯 Deneyler (görevler)

Oyunun hedefi, sinek beyninin temel devrelerini sinirbilimcilerin yaptığı türden deneylerle kendin görmek. Sinek yine kendi beyniyle karar verir; senin işin ortamı doğru kurmak. Görevler sırayla açılır, tamamlanan her görev bir ★ ve o devrenin nasıl çalıştığını anlatan kısa bir açıklama verir. Görevler yalnızca **🔁 Otomatik kapalıyken**, yani sen oynarken ilerler. İlerleme tarayıcıda saklanır (`localStorage`); ↺ Yeni sinek onu silmez.

| # | Deney | Ne yapmalı? | Ne gösterir? |
|---|---|---|---|
| 1 | 🥿 Kaçış refleksi | Terlik at, sinek 3 kez kaçsın | Görme (LC4/LPLC2) → Giant Fiber → sıçrama |
| 2 | 🍌 Koku izi | İyi meyve koy, sinek 3 meyve yesin | İki antenle koku yönü bulma |
| 3 | 🫐 Kaçınmayı öğret | Zehirli mersin koy; mersin tercihi eksiye düşsün | Ceza dopamini (PPL1) ile Mushroom Body öğrenmesi |
| 4 | 🔬 Gerçekten gerekli mi? | Giant Fiber'ı kes, terlik isabet etsin | Lezyon deneyi: bir devrenin gerekliliği |
| 5 | 🧠 Öğrenmeyen sinek | Mushroom Body öğrenmesini kapat, sinek zehir yesin | Öğrenme MB'de, doğuştan tercih LH'de |
| 6 | 🌙 Karanlıkta koku | Gece haritasında 2 meyve yesin | Görme zayıflayınca koku |
| 7 | 🔥 Sıcakta hayatta kal | Sıcak haritada 2 meyve, çürümeden | Sıcakta çürüme, geosmin, VP2 |

Görev eşikleri modelin gerçek davranışına göre seçildi ve testlenir (`tests/missions.test.mjs`). Örneğin "Kaçınmayı öğret" tek lokmada bitmez: bir lokmadan sonra mersin tercihi hâlâ artıdır, ikinci lokmadan sonra eksiye döner.

Sağdaki **beyin paneli** o an çalışan bölgeleri gerçek 3D şekilleriyle, **iki yarıküre ayrı ayrı** gösterir. Panel önden görünümdür: sineğin sağı ekranın solundadır. Sinek sol anteniyle daha güçlü koku alınca sol Antennal Lobe, sağdan gelen terliği görünce sağ lobula ve sağ Giant Fiber parlar. Bu sol/sağ ayrımı beyin modelinin kendisinden gelir. Bölge şekilleri Janelia FlyEM **male CNS** connectome'undan alınır. Bu veri setinde tüm beyin görüntülendiği için her bölgenin sol ve sağ yarıküresi **ayrı ayrı, aynı sinekten** ölçülmüştür; aynalama yoktur (önceki sürüm hemibrain'in sağ yarıküresini aynalıyordu). İki yan arasında 9–15 µm fark vardır. Bunun bir kısmı gerçek bireysel asimetri, bir kısmı numunenin taranırken hafif eğik durmasından olabilir. Not: devreler FlyWire'dan (dişi), bölge şekilleri male CNS'ten (erkek) gelir; panel bölgelerin yerini ve biçimini göstermek içindir. Her meyve için sineğin **doğuştan** (Lateral Horn) ve **öğrenilmiş** (Mushroom Body) tercihini de canlı olarak çizer.

<img src="docs/screenshot-ozet.jpg" alt="Oyun sonu özeti: sinek zehirli mersinden kaçınmayı öğrenmiş, öğrenme diğer meyvelere kısmen genellemiş" width="520">

*Özet ekranı: bu sinek zehirli mersini yiyince ceza dopamini mersini itici yaptı (+1,8 → −0,3). Benzer kokulu meyvelere de kısmen genelleşti.*

## 🗺️ Haritalar: ortam beyni nasıl etkiler?

Üç harita aynı beyni farklı koşullara sokar. Haritalar arasında geçince sineğin **hafızası korunur**; yalnızca ortam değişir. Doğrudan bağlantı: `?harita=gunduz`, `?harita=gece`, `?harita=sicak`.

| | Ortam | Beyinde ne değişir? | Davranışta sonuç (testlerle ölçüldü) |
|---|---|---|---|
| 🌞 | **Gündüz bahçe** | Görme ve koku tam | Referans |
| 🌙 | **Gece** | Az ışıkta fotoreseptör sinyali zayıf ve gürültülüdür; görsel sistem daha uzun süre biriktirir. LC4/LPLC2 girdisi %60, gürültülü ve yavaş (yanıt süresi ~65 ms: loş ışık ve 18 °C, Juusola & Hardie 2001). Enerji harcaması metabolizmanın sıcaklık bağımlılığıyla düşer. **Koku değişmez.** | Giant Fiber terliği daha yakında fark eder (1,4 → 1,0 birim); isabetler yaklaşık 3 katına çıkar. Sinek meyveyi yine kokusuyla bulur. Gündüz hayvanı olduğu için yavaşlar. |
| 🔥 | **Sıcak yaz öğlesi** | Güneşte kızmış taşlar antendeki sıcak reseptörlerini (**TRN_VP2**) uyarır; VP2 projeksiyon nöronları Lateral Horn'a 8.058 sinapsla bağlanır ve bu doğuştan iticidir. Meyveler ~40 saniyede çürür: koku esterlerden **geosmine** döner. | Sinek kızgın taşlardan uzak durur; VP2 girdisi kesilince taşın üstüne uçar. Taşın yanındaki meyve daha az çekici olur (beyin iki sinyali birleştirir). Çürüyen meyveyi bırakır, sıcakta enerjisi daha hızlı biter. |

<p>
  <img src="docs/screenshot-gece.jpg" alt="Gece haritası" width="49%">
  <img src="docs/screenshot-sicak.jpg" alt="Sıcak harita" width="49%">
</p>

## Beyin modeli

Devreler **FlyWire v783** tam beyin connectome'undan çıkarılır (`prepare/fetch_flywire.py` → `docs/data/brain.json`). İki yarıküre vardır. Bağlantı ağırlıkları gerçek sinaps sayılarıdır; işaretleri nörotransmitter tahminlerinden gelir (+ asetilkolin, − GABA/glutamat).

```
Sol/sağ anten ─► koku + sıcak reseptörleri (2.351 ORN/TRN) ⇄ yerel nöronlar (427 LN) ⇄ projeksiyon nöronları (685 PN)
                                                                                        │   (tekrarlayan Antennal Lobe)
                    ┌───────────────────────────────────────────────────────────────────┤
                    ▼                                                                   ▼
   üçüncü düzey nöronlar (4.103, Lateral Horn ağırlıklı)        Kenyon hücreleri (5.177) ⇄ APL (2)
              │ doğuştan değerlik                                        ▼
              │                                                   MBON (96) ─► öğrenilmiş değerlik
              │                                                        ▲ dopamin: ödül (PAM) / ceza (PPL1)
              └──────────────► değerlik × sol/sağ Antennal Lobe farkı ─► dön / hızlan / kon

Sol/sağ göz ─► LC4 (104) + LPLC2 (210) ─► Giant Fiber (DNp01) + 26 inen nöron ─► sıçrayarak kaçış / kaçınma dönüşü
```

**Veriden çıkan sonuçlar:**
* **MBON yönü, iki bağımsız yöntemle aynı çıkıyor.** Her MBON'un "yaklaş" ya da "kaç" yönü, ona sinaps yapan dopamin nöronlarının sınıfından hesaplanır (PAM → kaç, PPL1 → yaklaş; Aso ve ark. 2014). FlyWire'da bu yöntemle bulunan yönler, hemibrain'de MB bölmelerinden bulunanlarla **86 tipin 82'sinde aynı**.
* **Tehlike kokuları öğrenme merkezini büyük ölçüde atlıyor.** Geosmin (DA2), CO2 (V) ve sıcak (VP2) glomerüllerinin PN'leri çıktılarının yalnızca **%17-26**'sını Mushroom Body'ye gönderir; meyve glomerüllerinde bu oran **%47-62**'dir. Bu "doğuştan tehlike hattı" hem hemibrain'de hem FlyWire'da görülür.
* **Sol/sağ koku farkı bağlantı haritasında görünmüyor.** Her glomerülde reseptörlerin PN'lere yaptığı sinapslar neredeyse simetrik: kendi tarafın payı %31-58 arasında. Bu, Gaudry ve ark.'nın (2013) bulgusuyla örtüşür: sineklerde yön bilgisi sinaps **sayısından** değil, kendi taraftaki sinapsların sinaps başına **daha fazla nörotransmitter salmasından** gelir. Model bu ölçülmüş farkı (×1,4) ekleyene kadar karışık kokularda sinek çoğu zaman ters yöne dönüyordu.
* **Kaçış devresi.** LC4 / LPLC2'nin en güçlü hedefleri DNp04, DNp103 ve **Giant Fiber (DNp01)**; bunlar kaçış davranışıyla bilinen inen nöronlardır.

### 👃 Gerçek koku verisi (DoOR)

Meyvelerin kokuları gerçek uçucu bileşiklerin karışımıdır. Her bileşiğin koku reseptörlerine etkisi, onlarca çalışmanın ölçümlerini birleştiren **DoOR 2.0** veritabanından gelir (Münch & Galizia 2016). Hesaplama `prepare/fetch_door.py` ile yapılır, sonuç `docs/data/odors.json` dosyasındadır.

| Meyve | Bileşikler (göreli ağırlık) | En güçlü uyarılan glomerüller |
|---|---|---|
| 🍌 Muz | izoamil asetat 1,0 · izobütil asetat 0,5 · bütil asetat 0,4 · izoamil bütirat 0,3 · pentil asetat 0,3 | DM3, VM5v, VM2, DM2 |
| 🍎 Elma | heksil asetat 1,0 · bütil asetat 0,7 · etil 2-metilbütanoat 0,6 · heksanal 0,3 · (E)-2-heksenal 0,3 | VC3, DM3, DM2, VM5d |
| 🍓 Çilek | metil bütirat 1,0 · etil hekzanoat 0,8 · metil hekzanoat 0,7 · etil bütirat 0,6 · linalol 0,3 · γ-dekalakton 0,3 | DM2, DM3, VM2, VM5v |
| 🫐 Zehirli mersin | yaban mersini uçucuları: etil izovalerat · etil 2-metilbütanoat · etil bütirat · 1,8-sineol · (E)-2-heksenal · linalol | VC3, VM7d, DM5, VM2 |
| 🤢 Çürük meyve | geosmin 1,0 · CO2 0,6 | V, DA2 |

**Gerçek veriden çıkan sonuçlar:**
* **Bir veri artefaktı bulundu.** Geosmine özgü DA2 glomerülü (Or56a), ham DoOR değerlerinde birçok meyve bileşiğine de yanıt veriyor gibi görünüyordu. Oysa yanıt vermeyen kokular da ~0,30 alıyordu; bu, çalışmalar birleştirilirken oluşan bir taban kaymasıydı. Her reseptörün medyan yanıtı taban kabul edilince DA2 yalnızca geosmine yanıt verir hale geldi. Bu, Stensmyr ve ark.'nın (2012) "özel tehlike kanalı" bulgusuyla uyumlu.
* **Gerçek meyve kokuları birbirine çok benzer.** Kenyon hücresi kodlarının örtüşmesi elle yazılmış profillerdekinden fazla. Bu yüzden zehirli mersinden öğrenilen kaçınma muza ve elmaya **kısmen genelleşir**; sineklerde de benzer kokular arasında genelleme bilinen bir olgudur. Sinek muz yedikçe ödül aldığı için oyunda ayırt etme zamanla güçlenir (diferansiyel şartlandırma).

**Modelin varsayımları** (connectome'da olmayan kısımlar):
* **Nöron dinamikleri:** Spike yerine basit ateşleme oranı modeli kullanılır ([neden ve neyi etkiler?](#neden-spike-yok)). Koku reseptörleri uyarıyı logaritmik kodlar (Weber yasası).
* **Kazançlar:** İşaretler veriden gelir, ama yolak başına kazançlar elle ayarlanmıştır. Yerel nöronların baskılayıcı sinapsları, uyarıcı sinapslarından daha etkili kabul edilir (Olsen & Wilson 2008). Not: FlyWire'ın nörotransmitter tahmini yerel nöronlarda düşük güvenlidir (medyan 0,44).
* **Yön bulma:** Hangi antenin daha güçlü uyarıldığı, iki Antennal Lobe'daki PN farkından okunur. Üç varsayım vardır:
  * Aynı taraftaki ORN→PN sinapsları 1,4 kat daha etkilidir. Bu connectome'da yoktur; ölçülmüş fizyolojik değerdir (Gaudry ve ark. 2013).
  * PN yanıtları homeostatik olarak eşitlenir (Kazama & Wilson 2008); FlyWire bireyindeki sabit sol/sağ anatomik farka da tam uyum sağlandığı varsayılır.
  * Bu farkın beyinde nasıl hareket komutuna dönüştüğünü gösteren devre (LAL, inen nöronlar) modelde yoktur; dönüş elle yazılmış bir kuraldır ([bağlantılar bunu ne kadar destekliyor?](#dönüş-gerçek-bağlantılardan-çıkar-mı)).
* **Koku profilleri:** Reseptör yanıtları DoOR'un ölçülmüş verilerinden gelir. Varsayım olan kısımlar şunlar:
  * Her meyvenin hangi bileşiklerden oluştuğu ve bunların göreli oranları literatürden basitleştirilmiştir.
  * Karışımın etkisi, bileşik yanıtlarının toplamı olarak alınır.
  * Ölçümlerdeki inhibitör (negatif) yanıtlar kullanılmaz.
* **Doğuştan değerlik okuma katmanı:** Çekici (DM1, DM2, DM4, VA2, DP1m) ve itici (DA2, V, VP2) glomerül etiketleriyle kalibre edilir. Temsil PN→üçüncü düzey bağlantılarından gelir.
* **Öğrenme kuralı:** Dopamin, aktif KC→MBON sinapslarını zayıflatır (Hige ve ark. 2015). Yalnızca kokunun en güçlü uyardığı KC'ler öğrenir. Ödül ve ceza eşit güçtedir.
* **APL:** KC'lerle APL arasındaki geri besleme döngüsü birkaç yinelemede dengeye oturur (Lin ve ark. 2014). Kenyon hücrelerinin orta ve yüksek yoğunlukta ~%7-11'i aktiftir.
* **Görme:** LC nöronlarının retinotopik konumu bu veride yoktur; her gözün LC'lerinin alıcı alanları o gözün görüş alanına eşit dağıtılır. Yaklaşan nesne bir disk olarak görülür: büyüdükçe daha çok hücreyi kaplar. LPLC2 alıcı alanı ölçülmüş boydadır (~60°, Klapoetke ve ark. 2017); LC4 için ölçülmüş değer bulunamadı, daha geniş (oyun seçimi). Görme hâlâ kabadır: fotoreseptör, hareket algılayıcılar (T4/T5) ve renk yoktur; yalnız yaklaşan nesnelerin açısal boyu ve büyüme hızı verilir.
* **Beden:** Bacak ve kanat kontrolü (VNC) modelde yoktur. Beyinden çıkan sinyaller basit bir uçuş modeline çevrilir. Görme ile yönlendirilen iki davranış da modelde olmadığı için bedenin kuralı olarak eklenmiştir:
  * **Son yaklaşma:** Beyin bir meyvenin kokusunu çekici buluyorsa, sinek ona 1,8 birim yaklaşınca yavaşlar ve meyveyi görerek konar. Sinek bir meyveye ancak o meyvenin kendi kokusu çekiciyse konar.
  * **Engelden kaçınma:** Arena kenarı (çalılar) fiziksel bir sınırdır. Sinek kenara yaklaştıkça duvardan kaçınma beyin komutunun önüne geçer, sınıra değerse seker. Kaçış sıçramaları da içeri yansıtılır.
* **Ortamlar:** Her sayının kaynağı kodda yazılıdır (`brain.js` ENVIRONMENTS, `world.js` MAPS):

  | Sayı | Değer | Kaynak |
  |---|---|---|
  | Sıcaklıklar | gündüz 25 °C, gece 18 °C, sıcak 32 °C | oyun seçimi |
  | Gece görsel yanıt süresi (`lcTau`) | 65 ms | loşta fotoreseptör tepe süresi ~40 ms (parlakta ~20 ms), soğukta Q10 ≈ 2 ile uzar (Juusola & Hardie 2001a, b) |
  | Enerji harcaması (`drain`) | 0,36 / 0,6 / 1,0 | metabolizma Q10 ≈ 1,8–2,5 (Berrigan & Partridge 1997); 2,1 ile hesaplanır, testle denetlenir |
  | Gece görsel kazanç ve gürültü | %60, 0,1 | oyun seçimi (loşta fotoreseptör bilgi hızı ~200'den ~30 bit/s'ye düşer, ama LC'ye etkisi ölçülmemiş) |
  | Keşif hızı, kızgın taş sayısı, çürüme süresi | | oyun seçimi |

## 🔬 Deneylerle sayısal karşılaştırma

Model, yayınlanmış deneyleri **aynı koşullarla** tekrarlar ve sonuçları deneysel değerlerle yan yana koyar. Aynı kokular, aynı seyreltme (1:100 ≈ DoOR ölçümlerinin ölçeği), aynı karışım oranları ve aynı manipülasyonlar kullanılır. Model parametrelerinin hiçbiri bu karşılaştırmalara göre ayarlanmamıştır.

```bash
npm run karsilastir    # → validation/RESULTS.md ve validation/results.json (~1-2 dk)
```

| Deney | Deneysel sonuç | Model | Uyum |
|---|---|---|---|
| Bir kokuya yanıt veren Kenyon hücresi oranı (Honegger 2011; Turner 2008) | ortalama ~%5-6, hiçbir kokuda > %10 değil | ortalama %7,5, en yüksek %8,9 | yakın (~1,4 kat) |
| İki kokunun karışımı: 3-oktanol + 4-metilsikloheksanol (Honegger 2011) | %9 ve %9 → %11; doğrusal toplam %15 (oran 0,73) | %7,4 ve %4,6 → %8,8; doğrusal toplam %11,2 (oran **0,78**) | uyumlu |
| Yoğunluk 10 kat artınca (Honegger 2011) | büyük ölçüde değişmez, < %20 | %8,1 → %11,3 | uyumlu |
| APL susturulunca KC kodu (Lin 2014) | seyreklik düşer, kokular arası korelasyon artar | seyreklik 0,96 → 0,74; korelasyon 0,28 → 0,36 | uyumlu |
| APL susturulunca öğrenilmiş ayırt etme (Lin 2014) | **benzer** çift (izoamil asetat : etil bütirat 4:1 ↔ 1:4) bozulur; **farklı** çiftler bozulmaz | benzer çiftte ayırt etmenin %4'ü kalır; farklı çiftlerde %137-149 | uyumlu |
| Reseptör düzeyinde benzerlik (Lin 2014, Hallem verisi) | IA–EB r ≈ 0,5; δ-dekalakton ilişkisiz ve ~7 kat zayıf | r = 0,35; ilişkisiz; ama ~200 kat zayıf | kısmen |
| Giant Fiber iki görsel özelliği topluyor (von Reyn 2017; Ache 2019) | LC4 açısal hızı, LPLC2 açısal boyutu taşır; GF ikisini toplar | iki tipten biri susturulunca GF eşiği daha geç aşılıyor (r/v 40 ms: 24° → 49° / 38°) | kısmen: modelde LPLC2 saf boyut değil, hız × boyut kodluyor |
| LPLC2 susturulunca kaçış (Ache 2019) | LPLC2, GF aracılı kaçış için **gerekli** | LC4 tek başına GF eşiğini aşıyor; kaçış sürüyor | **uyumsuz** |
| Hızlı yaklaşma (von Reyn 2014, 2017) | hızlıda GF'li kısa kalkış, yavaşta paralel devrelerle uzun kalkış | GF tepe yanıtı her hızda doygun (1,00); hız farkı yalnız kaçış zamanında görünüyor; her hızda GF ile kaçıyor | **uyumsuz**: modelde uzun kalkış yolu yok |
| Doğuştan değerlik bağlantılardan genelleniyor mu? (iç test) | bağlantılar değerlik taşısaydı, gizlenen bir etiket kalanlardan tahmin edilebilirdi | gizlenen etiketin işareti 3/8 doğru; rastgele etiket kümeleri ortalama 4,1/8 (p = 0,82) | **genellenmiyor** |
| Oyunun doğuştan tercihleri tek bir etikete bağlı mı? | — | 8 etiketin hangisi çıkarılsa meyveler çekici, çürük itici kalıyor | dayanıklı |
| Duyarlılık: anahtar parametreler ±%25-30 | — | 6/6 varyantta karışım ve APL bulguları korunuyor | dayanıklı |

**Öne çıkan sonuç:**
* Lin ve ark. (2014), APL nöronu susturulunca sineklerin benzer kokuları ayırt edemediğini, farklı kokuları ise ayırt etmeye devam ettiğini göstermişti. Model bu seçici bozulmayı hiçbir ayar yapılmadan, yalnızca FlyWire bağlantıları, APL geri beslemesi ve DoOR kokularından üretiyor.
* Honegger ve ark.'nın (2011) karışım deneyindeki alt-doğrusallık oranı (0,73) modelde 0,78 çıkıyor.

**Sınırlar:**
* Kenyon hücresi oranı deneydekinden biraz yüksek.
* δ-dekalakton DoOR'da deneydekinden çok daha zayıf.
* Lin'in makalesinde kesin sayılar yalnız şekillerde olduğu için APL satırlarında yön ve seçicilik karşılaştırılıyor, mutlak değerler değil.
* **Kaçış yolu iki eksik gösterdi:** gerçek sinekte LPLC2 susturulunca Giant Fiber kaçışı kaybolur, modelde LC4 tek başına yetiyor; gerçek sineklerdeki yavaş "uzun kalkış" yolu (GF'den bağımsız paralel devreler) modelde yok. Parametreler bu bulgulara göre değiştirilmedi; düzeltme ayrı bir model adımıdır.
* Kaçış satırları yalnız makale **özetlerindeki** niteliksel bulguları karşılaştırır: kalkış açısı ve zamanının sayısal değerleri makale metinlerinde ve bu çalışmada okunamadı.
* **Doğuştan tercih bir kalibrasyondur, tahmin değil.** Lateral Horn okuması 8 glomerülün literatür etiketine (5 çekici, 3 itici) uydurulur; diğer glomerüller nötr sayılır. İç test, FlyWire'ın PN→LH bağlantılarının bu etiketlerin ötesine genellenen bir değerlik bilgisi taşımadığını gösteriyor: model, gizlenen bir etiketi rastgele etiket kümelerinden daha iyi tahmin edemiyor. Yani sineğin meyveyi sevmesi ve çürükten kaçması bağlantılardan kendiliğinden çıkmıyor; etiketlerden geliyor. Oyun açısından sonuç tek bir etikete bağlı değil (her meyve birden çok etiketli glomerülü uyarıyor).
* **Doğuştan koku tercihleri doğrulanamadı.** En uygun veri, 110 kokunun davranışsal değerliğini ölçen Knaden ve ark. (2012) tablosu; ücretli erişimde. Modelin doğuştan tercihi 8 glomerülün literatür etiketinden öğrenildiği için o etiketlerle karşılaştırmak döngüsel olurdu.
* Modele deneyden girdi olarak verilen değerler (kalibrasyonlar) karşılaştırma sayılmaz; tam liste `validation/RESULTS.md`'de.

### Parametreler: kaçı ölçülmüş, kaçı ayarlanmış?

Bağlantılar veriden gelir, ama beyin modelinin **43 sayısal parametresi** vardır (kazançlar, eşikler, öğrenme hızı...). Her birinin kaynağı `validation/sensitivity.mjs` içinde yazılıdır; yeni bir parametre belgelenmeden eklenemez (test). Dürüst döküm:

| Kaynak | Sayı | Örnek |
|---|---|---|
| Ölçümden gelen değer (literatür) | 2 | sol/sağ salım üstünlüğü ×1,4; LPLC2 alıcı alanı ~60° |
| Ölçülmüş bir hedefe ayarlı | 2 | KC eşiği ve APL kazancı → KC'lerin ~%5–10'u aktif |
| Oyunda bir davranış görülsün diye ayarlı | 27 | Antennal Lobe kazançları, öğrenme hızı, Giant Fiber eşiği |
| Sayısal yöntem ayarı | 6 | yineleme sayıları |
| Deney/ortam anahtarı | 6 | lezyonlar, gece ayarları |

Her parametre %25 küçültülüp büyütüldüğünde 6 temel bulgu (doğuştan tercih, KC seyrekliği, ceza ile öğrenme, kokuya dönme, sıcaktan kaçma, terlikten kaçma) yeniden ölçülür (`npm run duyarlilik` → `validation/SENSITIVITY.md`):

* Denenen **37 parametrenin 30'unda** ±%25 hiçbir bulguyu bozmuyor.
* Bozulanların çoğu **"iki cezadan sonra kaçar"** bulgusu (`mbGain`, `learnRate`, `eligThreshold`, `aplIters`, `gPP`, `gLPi`). Bu bulgu bir eşiktir: ceza sayısı doğuştan çekimi tam ikide yenmeli. Gerçek sineklerde bu sayı ölçülmüş değil; oyunun tasarım hedefi. Öğrenmenin kendisi (ceza → tercih düşer) bozulmuyor; yalnız kaç cezada işaret değiştirdiği kayıyor.
* `kcTheta` %25 düşünce KC'lerin %15'ten fazlası ateşliyor; `gLPi` düşünce de seyreklik bozuluyor.

### Tek bir sineğe mi özgü?

Oyunun beyni tek bir sinekten (FlyWire) gelir. Aynı devreler başka bir dişi sinekle (hemibrain, sağ yarıküre) hücre tipi düzeyinde karşılaştırıldı; ölçek olarak FlyWire'ın kendi sol ve sağ yarıküresi kullanıldı (`npm run bireyler` → `validation/INDIVIDUALS.md`). Sayılar sıra korelasyonudur (1 = aynı sıralama):

| Bağlantı | İki birey | Aynı bireyin sol/sağı |
|---|---|---|
| Glomerül → Kenyon hücreleri | 0,79 | 0,90 |
| Glomerülün Mushroom Body payı | 0,76 | 0,90 |
| Kenyon ailesi → MBON tipi | 0,80 | 0,95 |
| LC4/LPLC2 → inen nöron tipi | 0,75 (yalnız 11 çift) | 0,95 |

* **Ana düzen iki sinekte de var:** tehlike glomerüllerinin (DA2, V, VP2) her biri, meyve glomerüllerinin her birinden daha az Mushroom Body'ye gider.
* **Ayrıntı farklı olabilir:** Giant Fiber hemibrain'de LC4'ten, FlyWire'da LPLC2'den daha çok sinaps alıyor. Kaçış devresinin LC4/LPLC2 dengesi bu yüzden genellenmemeli.
* **Sınır:** iki sinek, bireyler arası değişkenliği ölçmeye yetmez; farkın bir kısmı veri setlerinin yöntem farkından gelir. Davranış ve Antennal Lobe'un iç devresi karşılaştırılmadı.

### Dönüş gerçek bağlantılardan çıkar mı?

Oyunda sineğin dönüşü bir kuraldır: (iki anten farkı) × (koku iyi mi kötü mü). Aynı işi FlyWire'ın tüm beyin bağlantılarının kendiliğinden yapıp yapmadığı sınandı: etiketli 8 glomerül tek tek uyarıldı ve etkinin dönüş nöronları DNa01 ve DNa02'ye ([Rayshubskiy ve ark.](https://elifesciences.org/articles/102230)) ulaşması 8 model varyantında izlendi (`npm run donus` → `validation/STEERING.md`).

* **Yön: kısmen destekleniyor.** Çekici glomerüller DNa02 üzerinden sineği kokunun güçlü olduğu yana döndürüyor (varyantlara göre 5 glomerülün 4–5'i). Ama bu DNa02'ye özgü değil, başka birçok inen nöronda da görülüyor; DNa01'de sonuç modele bağlı (0–5).
* **İyi/kötü ayrımı: bulunamadı.** İtici 3 glomerülün yalnız 1–2'si DNa02'yi ters yana çeviriyor. Bağlantılar tek başına "kötü kokudan kaç" demiyor; oyundaki değerlik çarpanı varsayım olarak kalıyor.
* **Sabit sol/sağ farkı** çoğu varyantta yön sinyalinden büyük.

Bu yüzden devre oyuna **eklenmedi**: eksik kısmı yine elle yazmak gerekirdi ve dönüş daha gerçekçi olmazdı. Bağlantı haritası sineğin iç durumunu ve nöromodülasyonu göstermez; ayrım bunlarla kuruluyor olabilir.

### Neden spike yok?

Gerçek nöronlar tek tek elektrik darbeleriyle (spike) haberleşir. Bu modelde her nöronun etkinliği tek bir sayıdır: ateşleme **oranı**. Bu bilinçli bir seçimdir ve şu an değiştirilmesi planlanmıyor.

**Modelin gösteremediği şeyler:**
* **Milisaniyelik zamanlama.** Gerçek sinekte kısa ya da uzun kalkışı, Giant Fiber'ın spike'ının paralel yolağa göre ne zaman geldiği belirler (von Reyn ve ark. 2014). Modelde Giant Fiber yalnızca bir eşiği aşar; bu seçim yapılamaz.
* **Spike eşzamanlılığı ve salınımlar.** Antennal Lobe'daki nöronların birlikte ateşlemesinin taşıyabileceği bilgi yoktur.
* **Rastlantısal ateşleme.** Aynı koku, aynı beyin durumunda hep aynı yanıtı verir; gerçek nöronlar denemeden denemeye değişir. (Tek istisna gece haritasındaki görme gürültüsü.)
* **Zamana bağlı sinapslar.** Kısa süreli yorulma ve alışma yoktur.

**Daha az etkilenen sonuçlar:** Hangi nöronların ne kadar etkin olduğuna dayananlar, yani Kenyon hücrelerinin seyrekliği, kokuların ayırt edilmesi ve kokunun çekici ya da itici olması. Yine de bunlar spike'lı bir modelle sınanmadı.

**Neden spike'lı modele geçilmedi:**
* Bütün devre denklemlerinin yeniden yazılması ve [ayarlı parametrelerin](#parametreler-kaçı-ölçülmüş-kaçı-ayarlanmış) baştan ayarlanması gerekir.
* Zar zaman sabiti ve sinaps başına etki gibi yeni değerler ister. Bunlar connectome'da yazmaz; ölçülmemiş varsayımların sayısı artardı.
* Spike'lar 0,1–1 ms'lik adımlarla hesaplanır. Oyunun 1/30 saniyelik her adımı için 33–333 güncelleme demektir; telefonda akıcılığı riske atar.

Spike'lı bir tam beyin modeli arayanlar için: Shiu ve ark. (2024), bu oyunun da kullandığı FlyWire bağlantılarıyla böyle bir model yayımladı ([kod](https://github.com/philshiu/Drosophila_brain_model)).

## 📏 Ne kadar gerçek?

Tek bir yüzde bilimsel olarak anlamlı değil; boyut boyut durum:

| Boyut | Durum |
|---|---|
| **Kullanılan devrelerin bağlantıları** | Gerçek veri: FlyWire'daki sinaps sayıları ve nörotransmitter işaretleri |
| **Koku girdisi** | Gerçek veri: her meyve, gerçek uçucu bileşiklerin karışımı; bileşiklerin reseptörlere etkisi DoOR'un ölçümlerinden. Karışım oranları basitleştirilmiş. |
| **Sol/sağ ayrımı** | Ölçülmüş fizyolojik veri (Gaudry ve ark. 2013) |
| **Dönüş komutu** | Elle yazılmış kural. Gerçek bağlantılar yön kısmını kısmen destekliyor, iyi/kötü ayrımını göstermiyor ([ayrıntı](#dönüş-gerçek-bağlantılardan-çıkar-mı)). |
| **Beyin kapsamı** | Tüm beynin **%9,5**'i (13.183 / 138.639 nöron), sinapslarının **%5,2**'si (2,8 / 54,5 milyon). İlk hemibrain sürümünde bu oranlar %2,5 ve %1,6 idi. |
| **Davranışlar** | Koku izleme, doğuştan kaçınma, ceza ile öğrenme, Giant Fiber kaçışı, sıcaktan kaçma, gece görmesi: **nitel olarak** literatürle uyumlu. Doğuştan tercih 8 literatür etiketinden öğrenilir; bağlantılardan kendiliğinden çıkmaz. |
| **Deneylerle uyum** | Mushroom Body'nin koku kodlaması ve APL'ye bağlı ayırt etme 6 deneysel ölçümle karşılaştırıldı: 4'ü uyumlu, 1'i yakın, 1'i kısmen uyumlu. Giant Fiber kaçış yolu 3 bulguyla: 2'si kısmen uyumlu, 1'i uyumsuz (yukarıdaki tablo). Doğuştan koku tercihleri doğrulanamadı. |
| **Parametreler** | 43 parametrenin 4'ü ölçüme dayanıyor; 27'si davranış için ayarlı. Çoğu ±%25'e dayanıklı (30/37). |
| **Birey sayısı** | Beyin tek bir sinekten. Bağlantı düzeni ikinci bir sinekte büyük ölçüde benzer (sıra korelasyonu 0,75–0,80); davranış yalnız bu beyinle test edildi. |
| **Nöron dinamiği** | Basit (ateşleme oranı); spike, nöromodülasyon ve kısa süreli sinaps plastisitesi yok ([ayrıntı](#neden-spike-yok)) |
| **Beden** | Basit uçuş modeli |

Gerçekçiliği artırmak için sıradaki adımlar:
1. Kaçış yolunu deneylerle uyumlu hâle getirmek (LPLC2'nin gerekliliği, uzun kalkış yolu); doğuştan koku tercihleri için Knaden 2012 verisiyle karşılaştırma.
2. Fizik tabanlı beden (NeuroMechFly).

## Testler: beyin gerçekten bir şey yapıyor mu?

```bash
npm install          # bir kez: geliştirme araçları (ESLint)
npm test             # 48 testin tamamı (~3-4 dk; uzun oyun simülasyonları dahil)
npm run test:hizli   # beyin modeli, özet, ses, görev, sürüm ve deney testleri (~35 sn)
npm run lint         # ESLint: tanımsız değişken, kullanılmayan kod gibi hatalar
npm run karsilastir  # deneylerle sayısal karşılaştırma raporu
npm run duyarlilik   # parametre envanteri ve ±%25 duyarlılık raporu (~2-3 dk)
npm run bireyler     # ikinci bir sinekle karşılaştırma (önce betiğin başındaki git komutuyla hemibrain verisi çıkarılır)
npm run donus        # dönüş devresi analizi (Python ve prepare/raw/ içindeki FlyWire verisi gerekir)
```

Testler her push'ta GitHub Actions ile otomatik çalışır (yukarıdaki rozet): önce lint ve sürüm etiketi kontrolü, sonra testler. 48 test hem devreleri hem davranışı doğrular. Birbirinden bağımsız simülasyonlar (farklı tohumlar ve haritalar) `tests/parallel.mjs` ile ayrı worker thread'lerde aynı anda çalışır; sonuçlar seri çalıştırmayla birebir aynıdır. Oyunun otomatik modunu birebir çalıştıran uzun testler de dahildir (`tests/game.test.mjs`). Örnekler:
* **Yiyecek arama:** Sinek 8 birim uzaktaki muzu yalnızca koku izleyerek bulur (12 denemede ≥ 11).
* **Çürük meyve:** Yakınında çürük meyve olsa da ona hiç konmaz.
* **Öğrenme:** Etrafta yalnızca zehirli mersin varken birkaç lokmadan sonra yemeyi bırakır. Ceza mersini benzer meyvelerden en az 1,5 kat fazla etkiler (kısmi genelleme); muz ödülle eşleşince yeniden çekici olur, mersin ise düşük kalır.
* **Lezyon deneyi:** Giant Fiber kesilince terlik isabetleri belirgin şekilde artar.
* **Gece:** Giant Fiber daha geç ateşler ve isabetler artar, ama koku ile yiyecek bulma bozulmaz.
* **Sıcak:** Sinek kızgın taşlara yaklaşmaz (VP2 lezyonunda yaklaşır). Meyveler çürür; sinek iyi meyvelerin arasındaki çürüğe konmaz.
* **Arena sınırı:** Üç haritada da sinek, kaçış sıçramaları dahil arenanın dışına hiç çıkmaz.
* **Uzun oyun:** 4 dakikalık otomatik oyunlarda temiz meyve yeme hızı düşmez, zehir/çürük yeme zamanla azalır.
* **Meyve akışı:** Kötü meyveler birikip iyi meyvelerin yerini almaz. Arenada her zaman en az 5 iyi meyve olur, kötü meyveler en fazla 3 taneyle sınırlıdır ve 90 saniye dokunulmayan meyve kaybolur.

## Veriyi yeniden üretmek

```bash
python -m venv venv && source venv/bin/activate
pip install -r requirements.txt

# 1) FlyWire verisi (~136 MB, prepare/raw/ — repoya eklenmez)
mkdir -p prepare/raw && cd prepare/raw
curl -LO https://raw.githubusercontent.com/philshiu/Drosophila_brain_model/main/Connectivity_783.parquet
curl -L -o neuron_annotations.tsv https://raw.githubusercontent.com/flyconnectome/flywire_annotations/main/supplemental_files/Supplemental_file1_neuron_annotations.tsv
cd ../..
python prepare/fetch_flywire.py                               # → docs/data/brain.json

# 2) DoOR koku-reseptör verisi (~465 KB, prepare/raw/door/)
mkdir -p prepare/raw/door && cd prepare/raw/door
for f in door_response_matrix.csv door_mappings.csv odor.csv; do
  curl -LO https://raw.githubusercontent.com/ropensci/DoOR.data/master/data/$f
done
cd ../../..
python prepare/fetch_door.py                                  # → docs/data/odors.json

# 3) Mini beyin panelinin bölge şekilleri (male CNS, neuPrint token gerekir)
echo "NEUPRINT_APPLICATION_CREDENTIALS=token_buraya" > .env   # neuprint.janelia.org → Account → Auth Token
python prepare/fetch_regions.py                               # → docs/data/regions.json (male CNS; dış hat için: pip install flybrains==0.6.3)
```

**Yeni sürüm yayınlarken:** `npm run surum` çalıştır. JS modülleri ve veri dosyaları `?v=` sürüm etiketiyle yüklenir, böylece tarayıcı önbelleği eski ve yeni dosyaları karıştırmaz. Etiket, `docs/js/` ve `docs/data/` içeriğinin özetidir (SHA-256): dosyalar değişince kendiliğinden değişir. Unutulursa testler ve CI hata verir.

Python paket sürümleri `requirements.txt` içinde sabitlenmiştir. Bu sürümlerle `fetch_flywire.py` ve `fetch_door.py`, repodaki veri dosyalarını (tarih alanı dışında) birebir yeniden üretir.

Yerelde çalıştırmak için:

```bash
python -m http.server 8000 --directory docs                   # → http://localhost:8000
```

## Dosyalar

| Dosya | Görev |
|---|---|
| `docs/js/brain.js` | Beyin modeli: koku, öğrenme, görme ve kaçış devreleri (DOM'suz; tarayıcı + Node) |
| `docs/js/world.js` | Dünya: sineğin bedeni, koku alanı, gözün gördükleri, meyveler, terlikler |
| `docs/js/game.js` | Giriş noktası: veriyi yükler, kullanıcı etkileşimi ve oyun döngüsü |
| `docs/js/scene.js` | Three.js sahnesi, ışıklar ve harita görselleri (gece, sıcak) |
| `docs/js/models.js` | Sinek, meyve, koku bulutu ve terlik modelleri |
| `docs/js/brainview.js` | Mini beyin: iki yarıküreli bölge yüzeyleri |
| `docs/js/panel.js` | Aktivite çubukları, koku tercihleri, olay günlüğü |
| `docs/js/summary.js` | Oyun özeti: beyin ne öğrendi? (DOM'suz hesap kısmı testlenir) |
| `docs/js/autoplay.js` | Otomatik mod; oyun ve uzun testler aynı kodu kullanır |
| `docs/js/audio.js` | Sesler (Web Audio ile üretilir; kanat çırpma frekansı haritaya ve davranışa bağlı) |
| `docs/js/missions.js` | Görevler (deneyler): oyunun hedefi ve ★ yıldızlar (DOM'suz, testlenir) |
| `prepare/fetch_flywire.py` | FlyWire tam beyin verisinden devreleri çıkarır |
| `prepare/fetch_door.py` | DoOR'dan meyve kokularının glomerül profillerini üretir |
| `prepare/fetch_regions.py` | Mini beyin paneli için male CNS bölge yüzeyleri (sol ve sağ yarıküre ayrı) |
| `tests/` | Devre, davranış ve deney karşılaştırma testleri (`sims.mjs`: ortak simülasyonlar) |
| `scripts/surum.mjs` | İçerikten sürüm etiketi üretir ve `docs/index.html`'e yazar |
| `validation/` | Yayınlanmış deneyleri modelde tekrarlayan betik ve sonuç raporu (`experiments.mjs`); parametre envanteri ve duyarlılık analizi (`sensitivity.mjs`); ikinci bir sinekle karşılaştırma (`individuals.mjs`) |

## İlgili proje

[**fly-connectome-viz**](https://github.com/hakanEfeTuysuz/fly-connectome-viz): Hemibrain veri setinden 8 beyin bölgesinin interaktif 3D atlası ([canlı](https://hakanefetuysuz.github.io/fly-connectome-viz/)).

## Lisans ve atıf

* **Kod:** [MIT](LICENSE).
* **Veri:** Kendi lisanslarıyla kullanılır.
  * FlyWire connectome'u: [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/). Ticari olmayan kullanım içindir.
  * DoOR'dan türetilen koku profilleri (`docs/data/odors.json`): [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
  * Bölge şekilleri (`docs/data/regions.json`): Janelia male CNS, CC BY 4.0. İki birey karşılaştırmasındaki hemibrain verisi: CC-BY.
* **Atıf:** Bu projeyi kullanırsan GitHub'daki **"Cite this repository"** düğmesi ([CITATION.cff](CITATION.cff)) hazır atıf metni verir; lütfen kullanılan veri setlerine de atıf yap.

## Veri kaynağı ve kaynaklar

Beyin modelinin devreleri [FlyWire](https://flywire.ai) tam beyin connectome'undan (v783) alınmıştır. FlyWire verisi [**CC BY-NC 4.0**](https://creativecommons.org/licenses/by-nc/4.0/) lisanslıdır (ticari olmayan kullanım, atıf zorunlu; [atıf kılavuzu](https://flywire.ai/guidelines)). Koku profilleri (`docs/data/odors.json`) [DoOR 2.0](https://github.com/ropensci/DoOR.data) verisinden türetilmiştir ve [**CC BY-SA 4.0**](https://creativecommons.org/licenses/by-sa/4.0/) lisanslıdır. Mini beyin panelindeki bölge şekilleri (`docs/data/regions.json`) [Janelia FlyEM Male CNS](https://male-cns.janelia.org) connectome'undan (male-cns v1.0; [bioRxiv 10.1101/2025.10.09.680999](https://doi.org/10.1101/2025.10.09.680999)) sadeleştirilerek türetilmiştir ve [**CC BY 4.0**](https://creativecommons.org/licenses/by/4.0/) lisanslıdır. Projenin ilk sürümü [Janelia FlyEM Hemibrain](https://www.janelia.org/project-team/flyem/hemibrain) verisini kullanır.

* Dorkenwald ve ark. (2024). *Neuronal wiring diagram of an adult brain.* Nature 634.
* Schlegel ve ark. (2024). *Whole-brain annotation and multi-connectome cell typing of Drosophila.* Nature 634.
* Shiu ve ark. (2024). *A Drosophila computational brain model reveals sensorimotor processing.* Nature 634.
* Eckstein ve ark. (2024). *Neurotransmitter classification from electron microscopy images at synaptic sites in Drosophila melanogaster.* Cell 187(10).
* Gaudry ve ark. (2013). *Asymmetric neurotransmitter release enables rapid odour lateralization in Drosophila.* Nature 493.
* Kazama & Wilson (2008). *Homeostatic matching and nonlinear amplification at identified central synapses.* Neuron 58(3).
* Olsen & Wilson (2008). *Lateral presynaptic inhibition mediates gain control in an olfactory circuit.* Nature 452.
* Münch & Galizia (2016). *DoOR 2.0 — Comprehensive mapping of Drosophila melanogaster odorant responses.* Scientific Reports 6:21841.
* Stensmyr ve ark. (2012). *A conserved dedicated olfactory circuit for detecting harmful microbes in Drosophila.* Cell 151(6).
* Lin ve ark. (2014). *Sparse, decorrelated odor coding in the mushroom body enhances learned odor discrimination.* Nature Neuroscience 17.
* Honegger ve ark. (2011). *Cellular-resolution population imaging reveals robust sparse coding in the Drosophila mushroom body.* Journal of Neuroscience 31(33).
* Turner ve ark. (2008). *Olfactory representations by Drosophila mushroom body neurons.* Journal of Neurophysiology 99(2).
* Hallem & Carlson (2006). *Coding of odors by a receptor repertoire.* Cell 125(1).

* Scheffer ve ark. (2020). *A connectome and analysis of the adult Drosophila central brain.* eLife 9:e57443.
* Li ve ark. (2020). *The connectome of the adult Drosophila mushroom body provides insights into function.* eLife 9:e62576.
* Aso ve ark. (2014). *The neuronal architecture of the mushroom body provides a logic for associative learning.* eLife 3:e04577.
* Hige ve ark. (2015). *Heterosynaptic plasticity underlies aversive olfactory learning in Drosophila.* Neuron 88(5).
* von Reyn ve ark. (2014). *A spike-timing mechanism for action selection.* Nature Neuroscience 17.
* von Reyn ve ark. (2017). *Feature integration drives probabilistic behavior in the Drosophila escape response.* Neuron 94(6).
* Ache ve ark. (2019). *Neural basis for looming size and velocity encoding in the Drosophila giant fiber escape pathway.* Current Biology 29(6).
* Klapoetke ve ark. (2017). *Ultra-selective looming detection from radial motion opponency.* Nature 551.
* Lehmann (1999). *Ambient temperature affects free-flight performance in the fruit fly Drosophila melanogaster.* Journal of Comparative Physiology B 169(3).
* Gallio ve ark. (2011). *The coding of temperature in the Drosophila brain.* Cell 144(4).
* Frank ve ark. (2017). *Early integration of temperature and humidity stimuli in the Drosophila brain.* Current Biology 27(15).
* Juusola & Hardie (2001a, b). *Light adaptation in Drosophila photoreceptors: I. Response dynamics and signaling efficiency at 25 °C; II. Rising temperature increases the bandwidth of reliable signaling.* Journal of General Physiology 117(1).
* Berrigan & Partridge (1997). *Influence of temperature and activity on the metabolic rate of adult Drosophila melanogaster.* Comparative Biochemistry and Physiology A 118(4).
