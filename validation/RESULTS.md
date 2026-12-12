# Deneylerle sayısal karşılaştırma

`node validation/experiments.mjs` ile üretilir. Model parametreleri bu karşılaştırmalara göre **ayarlanmamıştır**.

| Deney | Kaynak | Koşul | Deneysel sonuç | Model | Uyum |
|---|---|---|---|---|---|
| Bir kokuya yanıt veren Kenyon hücresi oranı | Honegger ve ark. 2011 (J Neurosci); Turner ve ark. 2008 | 9 tek bileşikli koku, 1:100 seyreltme | ortalama ~%5 (Turner: %6); hiçbir kokuda ortalama %10'u geçmez | ortalama %7,5; en yüksek %8,9 (pentil asetat) | yakın (deneyin ~1,4 katı) |
| İki kokunun karışımı: yanıt veren KC oranı | Honegger ve ark. 2011, Şekil 7 | 3-oktanol ve 4-metilsikloheksanol, tek tek ve birlikte (her bileşen aynı yoğunlukta) | tek tek %9 ve %9 → karışım %11; doğrusal toplam %15 olurdu (karışım/toplam = 0,73) | tek tek %7,4 ve %4,6 → karışım %8,8; doğrusal toplam %11,2 (karışım/toplam = 0,78) | uyumlu (alt-doğrusal) |
| Yoğunluk 10 kat artınca yanıt veren KC oranı | Honegger ve ark. 2011, Şekil 6 | izoamil asetat, 0,01× → 0,1× (model: c = 1 → 10) | büyük ölçüde değişmez, hep < %20 ("mainly invariant across concentrations") | %8,1 → %11,3 (1,40×) | uyumlu |
| Kokuların reseptör düzeyinde benzerliği (girdi) | Lin ve ark. 2014 (Hallem & Carlson 2006 verisiyle) | izoamil asetat (IA), etil bütirat (EB), δ-dekalakton (δ-DL) | IA–EB benzer (r ≈ 0,5); δ-DL ile IA/EB ilişkisiz (r ≈ 0); δ-DL toplam ORN yanıtı IA'nın ~1/7'si | r(IA, EB) = 0,35; r(δ-DL, IA) = -0,13; δ-DL / IA toplam yanıt = 0,005 | kısmen: benzerlik yönleri doğru; δ-DL yanıtı DoOR'da deneydekinden çok zayıf |
| APL susturulunca KC kodu | Lin ve ark. 2014 (Nature Neuroscience), Şekil 5 | 7 kokuluk panel; APL çıkışı kapalı (model: aplGain = 0) | popülasyon seyrekliği düşer, kokular arası korelasyon artar (yön; sayılar yalnız şekilde) | seyreklik 0,96 → 0,74; korelasyon 0,28 → 0,36; aktif KC %7,2 → %42,1 | uyumlu (iki yön de doğru) |
| APL susturulunca öğrenilmiş ayırt etme | Lin ve ark. 2014, Şekil 7 ve Ek Şekil 6 | CS+ cezayla eşleşir, CS− eşleşmez; ayırt etme = CS−/CS+ tercih farkındaki öğrenilmiş değişim | benzer çift (IA:EB 4:1 ↔ 1:4): APL kapalıyken bozulur; farklı çiftler (↔ δ-DL, OCT ↔ MCH): etkilenmez | IA:EB 4:1 ↔ 1:4: APL kapalıyken %4 kalır; IA:EB 4:1 ↔ δ-DL: APL kapalıyken %137 kalır; 3-oktanol ↔ 4-metilsikloheksanol: APL kapalıyken %149 kalır | uyumlu (benzer çift seçici olarak bozuluyor) |
| Giant Fiber iki görsel özelliği topluyor | von Reyn ve ark. 2017 (Neuron); Ache ve ark. 2019 (Curr Biol) | yaklaşan disk, r/v 10–80 ms; LC4 ya da LPLC2 susturulur (model: lc4Gain / lplc2Gain = 0) | LC4 açısal hızı, LPLC2 açısal boyutu taşır; GF ikisini doğrusal toplar, biri gidince yanıt değişir | kaçış açısı (r/v 10→80 ms): tam 13°/17°/23°/33°; LC4 yok 19°/26°/38°/54°; LPLC2 yok 24°/34°/49°/71° | kısmen: iki tip de katkı veriyor; ama modelde LPLC2 saf boyut değil, hız × boyut kodluyor |
| LPLC2 susturulunca GF kaçışı | Ache ve ark. 2019 (Curr Biol) | yaklaşan disk, r/v 10–80 ms; LPLC2 sessiz (lplc2Gain = 0) | LPLC2, GF aracılı kaçış için gerekli | GF tepe yanıtı 0,45/0,45/0,45/0,44 (eşik 0,38); kaçış 4/4 hızda sürüyor | uyumsuz: modelde LC4 tek başına GF eşiğini aşıyor |
| Hızlı yaklaşma GF kaçışını öne çıkarır | von Reyn ve ark. 2017 (Neuron); von Reyn ve ark. 2014 (Nat Neurosci) | yaklaşan disk, r/v 10 → 80 ms (hızlıdan yavaşa) | hızlı yaklaşmada GF aracılı kısa kalkış ağır basar; yavaşta paralel devrelerle uzun kalkış | GF tepe yanıtı 1,00 → 0,99 → 0,97 → 0,94; kaçış her hızda GF ile | kısmen: hızlıda GF yanıtı daha güçlü; ama modelde uzun kalkış yolu yok |
| Duyarlılık: KC eşiği, APL kazancı ve MB kazancı ±%25–30 | — | 6 parametre varyantı; karışım alt-doğrusallığı ve APL seçici bozulması yeniden ölçüldü | (önceki iki satırın sonuçları korunmalı) | 6/6 varyantta iki sonuç da korunuyor | dayanıklı |

**Kalibrasyonlar** (karşılaştırma değildir; bu değerler modele deneyden girdi olarak verildi):

* Aynı taraftaki ORN→PN sinapslarının salım üstünlüğü ×1,4 (Gaudry ve ark. 2013)
* Doğuştan çekici/itici glomerül etiketleri (DM1, DM2, DM4, VA2, DP1m / DA2, V, VP2) (Semmelhack & Wang 2009; Suh 2004; Stensmyr 2012; Gallio 2011)
* KC eşiği ve APL kazancı (meyve kokularında %7–11 seyreklik) (Honegger 2011 / Lin 2014 aralığı)

**Henüz doğrulanamayanlar:**

* **Tek kokulara doğuştan tercih (çekici / itici):** Karşılaştırılacak en uygun veri, 110 kokunun davranışsal değerliğini ölçen Knaden ve ark. 2012 (Cell Reports) tablosu; makale ve ek tablosu ücretli erişimde, bu çalışmada okunamadı. Modelin doğuştan tercihi 8 glomerülün literatür etiketinden öğrenildiği için (Kalibrasyonlar), o etiketlerle yapılan bir karşılaştırma döngüsel olurdu.
* **Kaçış zamanlaması (hangi açıda / ne kadar önce sıçrıyor):** Kalkış açısı ve zamanının r/v'ye bağlı sayısal değerleri (von Reyn 2014/2017, Ache 2019) makale metinlerinde; bu çalışmada metinlere erişilemedi (yalnızca özetler okundu). Yukarıdaki kaçış satırları yalnızca özetlerdeki niteliksel bulguları karşılaştırır.
