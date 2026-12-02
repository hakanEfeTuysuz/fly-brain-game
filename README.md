# 🪰 Sinek Beyni Oyunu

Gerçek bir meyve sineği (*Drosophila melanogaster*) beyninin bağlantı haritasından (connectome) kurulmuş bir beyin modeli, 3D bir bahçede **meyve topluyor**, **zehirli meyveden kaçınmayı öğreniyor** ve **fırlatılan terliklerden kaçıyor**. Sineği sen yönetmiyorsun: onu yöneten, **FlyWire tam beyin connectome'undan** alınmış iki yarıkürede **13.183 gerçek nöron** ve **2,8 milyon gerçek sinaps**. Her sinapsın uyarıcı mı baskılayıcı mı olduğu da nörotransmitter verisinden geliyor.

### 🎮 [Tarayıcıda oyna → hakanefetuysuz.github.io/fly-brain-game](https://hakanefetuysuz.github.io/fly-brain-game/)

![Oyun ekranı](docs/screenshot.jpg)

## Nasıl oynanır?

| | |
|---|---|
| **Zemine tıkla** | Seçili meyveyi koy. Sinek kokuyu iki anteniyle alır ve kaynağa yönelir. |
| 🍌 🍎 🍓 | Tatlı meyveler: yiyince **ödül dopamini** salınır, o koku daha da çekici olur. |
| 🫐 **Zehirli mersin** | Güzel kokar ama zehirlidir. Bir iki lokmadan sonra sinek ondan kaçınmayı **öğrenir**. |
| 🤢 **Çürük meyve** | Kokusu (geosmin + CO2) **doğuştan** iticidir; sinek hiç konmaz. |
| 🥿 **Terlik at** (Boşluk) | Yaklaşan terliği gören LC4 / LPLC2 nöronları **Giant Fiber**'ı ateşler, sinek sıçrar. |
| 🔬 **Lezyon** | Devreleri tek tek kapat: Giant Fiber, Lateral Horn, Mushroom Body öğrenmesi, görme. |

Sağdaki **beyin paneli** o an çalışan bölgeleri gerçek 3D şekilleriyle gösterir. Her meyve için sineğin **doğuştan** (Lateral Horn) ve **öğrenilmiş** (Mushroom Body) tercihini de canlı olarak çizer.

## 🗺️ Haritalar: ortam beyni nasıl etkiler?

Üç harita aynı beyni farklı koşullara sokar. Haritalar arasında geçince sineğin **hafızası korunur**; yalnızca ortam değişir. Doğrudan bağlantı: `?harita=gunduz`, `?harita=gece`, `?harita=sicak`.

| | Ortam | Beyinde ne değişir? | Davranışta sonuç (testlerle ölçüldü) |
|---|---|---|---|
| 🌞 | **Gündüz bahçe** | Görme ve koku tam | Referans |
| 🌙 | **Gece** | Az ışıkta fotoreseptör sinyali zayıf ve gürültülüdür; görsel sistem daha uzun süre biriktirir. LC4/LPLC2 girdisi %60, gürültülü ve yavaş. **Koku değişmez.** | Giant Fiber terliği gündüzün yarısı kadar mesafede fark eder (1,6 → 0,8 birim); isabetler yaklaşık 3 katına çıkar. Sinek meyveyi yine kokusuyla bulur. Gündüz hayvanı olduğu için yavaşlar. |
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

**Modelin varsayımları** (connectome'da olmayan kısımlar):
* **Nöron dinamikleri:** Spike yerine basit ateşleme oranı modeli kullanılır. Koku reseptörleri uyarıyı logaritmik kodlar (Weber yasası).
* **Kazançlar:** İşaretler veriden gelir, ama yolak başına kazançlar elle ayarlanmıştır. Yerel nöronların baskılayıcı sinapsları, uyarıcı sinapslarından daha etkili kabul edilir (Olsen & Wilson 2008). Not: FlyWire'ın nörotransmitter tahmini yerel nöronlarda düşük güvenlidir (medyan 0,44).
* **Yön bulma:** Hangi antenin daha güçlü uyarıldığı, iki Antennal Lobe'daki PN farkından okunur. Üç varsayım vardır:
  * Aynı taraftaki ORN→PN sinapsları 1,4 kat daha etkilidir. Bu connectome'da yoktur; ölçülmüş fizyolojik değerdir (Gaudry ve ark. 2013).
  * PN yanıtları homeostatik olarak eşitlenir (Kazama & Wilson 2008); FlyWire bireyindeki sabit sol/sağ anatomik farka da tam uyum sağlandığı varsayılır.
  * Bu farkın beyinde nasıl hareket komutuna dönüştüğünü gösteren devre (LAL, inen nöronlar) modelde yoktur.
* **Koku profilleri:** Hangi kokunun hangi glomerülü uyardığı literatürden basitleştirilerek tanımlanmıştır.
* **Doğuştan değerlik okuma katmanı:** Çekici (DM1, DM2, DM4, VA2, DP1m) ve itici (DA2, V, VP2) glomerül etiketleriyle kalibre edilir. Temsil PN→üçüncü düzey bağlantılarından gelir.
* **Öğrenme kuralı:** Dopamin, aktif KC→MBON sinapslarını zayıflatır (Hige ve ark. 2015). Ödül öğrenmesi cezadan daha zayıf tutulmuştur.
* **Görme:** LC nöronlarının retinotopik konumu bu veride yoktur; her gözün LC'lerinin alıcı alanları o gözün görüş alanına eşit dağıtılır.
* **Beden:** Bacak ve kanat kontrolü (VNC) modelde yoktur. Beyinden çıkan sinyaller basit bir uçuş modeline çevrilir. Sinek bir meyveye ancak o meyvenin kendi kokusu çekiciyse konar.
* **Ortamlar:** Gece ve sıcağın etkileri niteliksel olarak literatüre dayanır; sayısal değerler oyun için ayarlanmıştır.

## 📏 Ne kadar gerçek?

Tek bir yüzde bilimsel olarak anlamlı değil; boyut boyut durum:

| Boyut | Durum |
|---|---|
| **Kullanılan devrelerin bağlantıları** | Gerçek veri: FlyWire'daki sinaps sayıları ve nörotransmitter işaretleri |
| **Beyin kapsamı** | Tüm beynin **%9,5**'i (13.183 / 138.639 nöron), sinapslarının **%5,2**'si (2,8 / 54,5 milyon). İlk hemibrain sürümünde bu oranlar %2,5 ve %1,6 idi. |
| **Davranışlar** | Koku izleme, doğuştan kaçınma, ceza ile öğrenme, Giant Fiber kaçışı, sıcaktan kaçma, gece görmesi: **nitel olarak** literatürle uyumlu. Sayısal karşılaştırma (milisaniye, öğrenme eğrisi) henüz yapılmadı. |
| **Nöron dinamiği** | Basit (ateşleme oranı); spike, nöromodülasyon ve kısa süreli sinaps plastisitesi yok |
| **Beden** | Basit uçuş modeli |

Gerçekçiliği artırmak için sıradaki adımlar:
1. Koku profillerini ölçülmüş verilerle değiştirmek (DoOR veritabanı).
2. Spike'lı model (Shiu ve ark. 2024).
3. Deneylerle sayısal karşılaştırma.
4. Fizik tabanlı beden (NeuroMechFly).

## Testler: beyin gerçekten bir şey yapıyor mu?

```bash
node --test tests/*.test.mjs
```

20 test hem devreleri hem davranışı doğrular. Örnekler:
* **Yiyecek arama:** Sinek 8 birim uzaktaki muzu yalnızca koku izleyerek bulur (12 denemede ≥ 11).
* **Çürük meyve:** Yakınında çürük meyve olsa da ona hiç konmaz.
* **Öğrenme:** Etrafta yalnızca zehirli mersin varken birkaç lokmadan sonra yemeyi bırakır. Muz ödülleri bu öğrenmeyi bozmaz.
* **Lezyon deneyi:** Giant Fiber kesilince terlik isabetleri belirgin şekilde artar.
* **Gece:** Giant Fiber daha geç ateşler ve isabetler artar, ama koku ile yiyecek bulma bozulmaz.
* **Sıcak:** Sinek kızgın taşlara yaklaşmaz (VP2 lezyonunda yaklaşır). Meyveler çürür; sinek iyi meyvelerin arasındaki çürüğe konmaz.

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

# 2) Mini beyin panelinin bölge şekilleri (hemibrain, neuPrint token gerekir)
echo "NEUPRINT_APPLICATION_CREDENTIALS=token_buraya" > .env   # neuprint.janelia.org → Account → Auth Token
python prepare/fetch_regions.py                               # → docs/data/regions.json
```

Yerelde çalıştırmak için:

```bash
python -m http.server 8000 --directory docs                   # → http://localhost:8000
```

## Dosyalar

| Dosya | Görev |
|---|---|
| `docs/js/brain.js` | Beyin modeli: koku, öğrenme, görme ve kaçış devreleri (DOM'suz; tarayıcı + Node) |
| `docs/js/world.js` | Dünya: sineğin bedeni, koku alanı, gözün gördükleri, meyveler, terlikler |
| `docs/js/game.js` | Three.js 3D sahne, beyin paneli, kullanıcı etkileşimi |
| `prepare/fetch_flywire.py` | FlyWire tam beyin verisinden devreleri çıkarır |
| `prepare/fetch_regions.py` | Mini beyin paneli için hemibrain bölge yüzeyleri |
| `tests/` | Devre ve davranış testleri |

## İlgili proje

[**fly-connectome-viz**](https://github.com/hakanEfeTuysuz/fly-connectome-viz): Hemibrain veri setinden 8 beyin bölgesinin interaktif 3D atlası ([canlı](https://hakanefetuysuz.github.io/fly-connectome-viz/)).

## Veri kaynağı ve kaynaklar

Beyin modelinin devreleri [FlyWire](https://flywire.ai) tam beyin connectome'undan (v783) alınmıştır. FlyWire verisi [**CC BY-NC 4.0**](https://creativecommons.org/licenses/by-nc/4.0/) lisanslıdır (ticari olmayan kullanım, atıf zorunlu; [atıf kılavuzu](https://flywire.ai/guidelines)). Mini beyin panelindeki bölge şekilleri ve projenin ilk sürümü [Janelia FlyEM Hemibrain](https://www.janelia.org/project-team/flyem/hemibrain) verisini kullanır.

* Dorkenwald ve ark. (2024). *Neuronal wiring diagram of an adult brain.* Nature 634.
* Schlegel ve ark. (2024). *Whole-brain annotation and multi-connectome cell typing of Drosophila.* Nature 634.
* Shiu ve ark. (2024). *A Drosophila computational brain model reveals sensorimotor processing.* Nature 634.
* Eckstein ve ark. (2024). *Neurotransmitter classification from electron microscopy images at synaptic sites in Drosophila melanogaster.* Cell 187(10).
* Gaudry ve ark. (2013). *Asymmetric neurotransmitter release enables rapid odour lateralization in Drosophila.* Nature 493.
* Kazama & Wilson (2008). *Homeostatic matching and nonlinear amplification at identified central synapses.* Neuron 58(3).
* Olsen & Wilson (2008). *Lateral presynaptic inhibition mediates gain control in an olfactory circuit.* Nature 452.

* Scheffer ve ark. (2020). *A connectome and analysis of the adult Drosophila central brain.* eLife 9:e57443.
* Li ve ark. (2020). *The connectome of the adult Drosophila mushroom body provides insights into function.* eLife 9:e62576.
* Aso ve ark. (2014). *The neuronal architecture of the mushroom body provides a logic for associative learning.* eLife 3:e04577.
* Hige ve ark. (2015). *Heterosynaptic plasticity underlies aversive olfactory learning in Drosophila.* Neuron 88(5).
* von Reyn ve ark. (2014). *A spike-timing mechanism for action selection.* Nature Neuroscience 17.
* Gallio ve ark. (2011). *The coding of temperature in the Drosophila brain.* Cell 144(4).
* Frank ve ark. (2017). *Early integration of temperature and humidity stimuli in the Drosophila brain.* Current Biology 27(15).
* Juusola & Hardie (2001). *Light adaptation in Drosophila photoreceptors.* Journal of General Physiology 117(1).
