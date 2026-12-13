# Parametre envanteri ve duyarlılık

`node validation/sensitivity.mjs` ile üretilir. Beyin modelinin her parametresi için değerin nereden geldiği ve
%25 küçültülüp büyütüldüğünde aşağıdaki temel bulgulardan hangilerinin bozulduğu.

Kaynak türleri: davranış 27, yöntem 6, literatür 2, hedef 2, deney 6 (toplam 43).

* **literatür:** değer bir ölçümden gelir
* **hedef:** değer, ölçülmüş bir hedefi tutturmak için ayarlandı
* **davranış:** değer, oyunda belirtilen davranış görülsün diye ayarlandı (ölçülmüş hedef yok)
* **yöntem:** sayısal yöntemin ayarı; biyolojik anlamı yok
* **deney:** deney ya da ortam anahtarı; ±%25 denenmedi

Temel bulgular:

* `dogustan`: meyveler çekici, çürük meyve itici
* `seyreklik`: meyve kokularında KC'lerin %2–15'i aktif (tests/brain.test.mjs ile aynı aralık)
* `ogrenme`: iki cezadan sonra mersinden kaçar, muzu hâlâ sever
* `koku_donus`: koku soldan gelince sola döner
* `sicak`: sıcak (VP2) itici
* `kacis`: yaklaşan terliğe 0,8–2,5 birimde sıçrar (şimdiki: 1,4)

Sonuç: denenen 37 parametreden 30 tanesinde ±%25 hiçbir bulguyu bozmuyor; 7 tanesi en az birini bozuyor (`gLPi`, `gPP`, `kcTheta`, `aplIters`, `mbGain`, `learnRate`, `eligThreshold`).

| Parametre | Değer | Kaynak | Açıklama | −%25 ile bozulan | +%25 ile bozulan |
|---|---|---|---|---|---|
| `ornFloor` | 0.001 | davranış | log kodlamanın alt ucu; meyvenin uzaktan kokusu hissedilsin | yok | yok |
| `ornRef` | 1.5 | davranış | log kodlamanın üst ucu | yok | yok |
| `gOP` | 1 | yöntem | referans kazanç (diğer kazançlar buna göre) | yok | yok |
| `ipsiRelease` | 1.4 | literatür | aynı taraf ORN→PN salım üstünlüğü ×1,4 (Gaudry ve ark. 2013) | yok | yok |
| `gLPe` | 0.3 | davranış | LN→PN uyarıcı; baskılayıcıdan zayıf (nitel: Olsen & Wilson 2008) | yok | yok |
| `gLPi` | 2 | davranış | LN→PN baskılayıcı; yanal inhibisyon baskın (nitel: Olsen & Wilson 2008) | seyreklik | ogrenme |
| `gPP` | 0.2 | davranış | PN→PN bağlantı kazancı | ogrenme | yok |
| `gOL` | 2 | davranış | ORN→LN bağlantı kazancı | yok | yok |
| `gPL` | 0.8 | davranış | PN→LN bağlantı kazancı | yok | yok |
| `gLLe` | 0.3 | davranış | LN→LN uyarıcı bağlantı kazancı | yok | yok |
| `gLLi` | 1 | davranış | LN→LN baskılayıcı bağlantı kazancı | yok | yok |
| `gLOe` | 0.2 | davranış | LN→ORN presinaptik uyarıcı kazanç | yok | yok |
| `gLOi` | 0.6 | davranış | LN→ORN presinaptik baskılayıcı (nitel: Olsen & Wilson 2008) | yok | yok |
| `pnTheta` | 0.05 | davranış | PN ateşleme eşiği | yok | yok |
| `alAlpha` | 0.5 | yöntem | her yinelemede dengeye yaklaşma oranı | yok | yok |
| `alIters` | 3 | yöntem | oyun adımı başına yineleme | yok | yok |
| `settleIters` | 14 | yöntem | tek seferlik değerlendirmede yineleme | yok | yok |
| `latGain` | 600 | davranış | iki anten farkı → dönüş; sinek koku izini takip edebilsin | yok | yok |
| `valGate` | 3 | davranış | zayıf kokuda hafif dönüş | yok | yok |
| `kcTheta` | 0.15 | hedef | meyve kokularında KC'lerin ~%5–10'u aktif (Honegger ve ark. 2011; Lin ve ark. 2014) | seyreklik | yok |
| `aplGain` | 40 | hedef | KC seyrekliği ile birlikte (Lin ve ark. 2014) | yok | yok |
| `aplIters` | 8 | yöntem | APL ⇄ KC döngüsünün yineleme sayısı | ogrenme | yok |
| `mbGain` | 350 | davranış | iki ceza doğuştan çekimi yenebilsin | ogrenme | yok |
| `mbMax` | 3.5 | davranış | öğrenilmiş değerliğin üst sınırı | yok | yok |
| `learnRate` | 0.5 | davranış | tek denemede belirgin öğrenme | ogrenme | yok |
| `rewardScale` | 1 | davranış | ödül ve ceza eşit güçte | yok | yok |
| `eligThreshold` | 0.75 | davranış | yalnızca en güçlü uyarılan KC'ler öğrenir (özgüllük) | ogrenme | ogrenme |
| `minWeight` | 0.1 | davranış | sinaps en fazla %90 zayıflar | yok | yok |
| `recovery` | 0.00002 | davranış | öğrenilenin dakikalar içinde yavaş unutulması | yok | yok |
| `traceTau` | 1.5 | davranış | koku izinin süresi (s) | yok | yok |
| `lhTheta` | 0.03 | davranış | Lateral Horn nöron eşiği | yok | yok |
| `lhGain` | 1 | yöntem | doğuştan değerlik ölçeği (okuma katmanı zaten etiketlere uydurulur) | yok | yok |
| `thermoGain` | 1 | deney | VP2 lezyonu için (oyunda 1) | — | — |
| `rfWidth` | 50 | davranış | LC4 alıcı alanı; ölçülmüş değer bulunamadı | yok | yok |
| `rfWidthLPLC2` | 25.5 | literatür | LPLC2 alıcı alanı en çok ~60° (Klapoetke ve ark. 2017) | yok | yok |
| `lcScale` | 2.5 | davranış | genişleme hızının LC girdisine ölçeği | yok | yok |
| `gfTheta` | 0.38 | davranış | Giant Fiber eşiği; terlik makul uzaklıkta fark edilsin | yok | yok |
| `gfRefractory` | 1.2 | davranış | iki kaçış arasındaki en kısa süre (s) | yok | yok |
| `lcGain` | 1 | deney | ortam ayarı (gece 0,6; ENVIRONMENTS) | — | — |
| `lcNoise` | 0 | deney | ortam ayarı (gece 0,1; ENVIRONMENTS) | — | — |
| `lcTau` | 0 | deney | ortam ayarı (gece 0,065 s; ENVIRONMENTS) | — | — |
| `lc4Gain` | 1 | deney | LC4 susturma (oyunda 1) | — | — |
| `lplc2Gain` | 1 | deney | LPLC2 susturma (oyunda 1) | — | — |
