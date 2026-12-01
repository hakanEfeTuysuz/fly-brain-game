# 🪰 Sinek Beyni Oyunu

Gerçek bir meyve sineği (*Drosophila melanogaster*) beyninin bağlantı haritasından (connectome) kurulmuş bir beyin modeli, 3D bir bahçede **meyve topluyor**, **zehirli meyveden kaçınmayı öğreniyor** ve **fırlatılan terliklerden kaçıyor**. Sineği sen yönetmiyorsun: onu yöneten, Janelia FlyEM **hemibrain** veri setindeki 3.500'ü aşkın nöron ve 64 bin gerçek nöron-nöron bağlantısı.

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
| 🔥 | **Sıcak yaz öğlesi** | Güneşte kızmış taşlar antendeki sıcak algılayıcıların **VP2** glomerülünü uyarır (5 PN → Lateral Horn'a 2.921 sinaps) ve bu doğuştan iticidir. Meyveler ~40 saniyede çürür: koku esterlerden **geosmine** döner. | Sinek kızgın taşlardan uzak durur; VP2 girdisi kesilince taşın üstüne uçar. Taşın yanındaki meyve daha az çekici olur (beyin iki sinyali birleştirir). Çürüyen meyveyi bırakır, sıcakta enerjisi daha hızlı biter. |

<p>
  <img src="docs/screenshot-gece.jpg" alt="Gece haritası" width="49%">
  <img src="docs/screenshot-sicak.jpg" alt="Sıcak harita" width="49%">
</p>

## Beyin modeli

Bütün bağlantı ağırlıkları neuPrint'ten çekilen **gerçek sinaps sayılarıdır** (`docs/data/brain.json`).

```
Koku ─► glomerül ─► projeksiyon nöronu (175 PN) ─┬─► Lateral Horn (1186 nöron) ─► doğuştan değerlik ─┐
                                                 └─► Kenyon hücreleri (1927 KC, APL inhibisyonu)      ├─► dön / hızlan / kon
                                                       └─► MBON'lar (71) ─► öğrenilmiş değerlik ──────┘
                                                             ▲
                                     dopamin: ödül (PAM) / ceza (PPL1)

Görme ─► LC4 (71) + LPLC2 (85) ─► Giant Fiber + DNp02/04/11… ─► sıçrayarak kaçış / kaçınma dönüşü
```

**Veriden çıkan sonuçlar:**
* Her Mushroom Body bölmesine dopamin veren sınıf doğrudan bağlantılardan hesaplanır. Sonuç Aso ve ark. (2014) haritasıyla birebir aynıdır: γ3-5, β, β' ve α1 bölmeleri ödül (PAM), γ1-2, α2-3 ve α' bölmeleri ceza (PPL1) nöronlarından beslenir. Bu sayede her MBON'un "yaklaş" ya da "kaç" yönü veriden çıkar.
* LC4 / LPLC2 nöronlarının en güçlü hedefleri Giant Fiber (3754 sinaps), DNp04, DNp02 ve DNp11'dir. Bunlar literatürde kaçış davranışıyla bilinen inen nöronlardır.
* Çürük meyve kokusunu taşıyan DA2 (geosmin) ve V (CO2) glomerüllerinin PN'leri Mushroom Body'ye çok az bağlanır. Bu kokular ağırlıklı olarak Lateral Horn'a giden doğuştan bir "tehlike hattı" oluşturur.

**Modelin varsayımları** (connectome'da olmayan kısımlar):
* **Nöron dinamikleri:** Basit ateşleme oranı modeli kullanılır. PN'ler kokuyu logaritmik kodlar (Weber yasası). KC'lerde ~%5-8 seyreklik APL geri beslemesiyle sağlanır.
* **Koku profilleri:** Hangi kokunun hangi glomerülü uyardığı literatürden basitleştirilerek tanımlanmıştır.
* **Lateral Horn okuma katmanı:** Doğuştan çekici (DM1, DM2, DM4, VA2, DP1m) ve itici (DA2, V, VP2-sıcak) glomerül etiketleriyle kalibre edilir. Davranışı belirleyen temsil ise PN→LH bağlantılarından gelir.
* **Öğrenme kuralı:** Dopamin, aktif KC→MBON sinapslarını zayıflatır (Hige ve ark. 2015). Ödül öğrenmesi cezadan daha zayıf tutulmuştur.
* **Görme:** Hemibrain'de retinotopi bilgisi olmadığı için LC alıcı alanları gözün görüş alanına eşit dağıtılmıştır. Sol göz ve sol anten, sağ yarıküre devresinin ayna kopyasıdır.
* **Beden:** Hemibrain'de bacak ve kanat kontrolü (VNC) yoktur. Beyinden çıkan "dön / hızlan / kaç" sinyalleri basit bir uçuş modeline çevrilir. Sinek bir meyveye ancak o meyvenin kendi kokusu çekiciyse konar (temasla koklama ve tatma).
* **Ortamlar:** Gecenin görme üzerindeki etkisi (kazanç, gürültü, zaman sabiti) ve sıcaktaki hız/enerji farkları niteliksel olarak literatüre dayanır; sayısal değerler oyun için ayarlanmıştır.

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
echo "NEUPRINT_APPLICATION_CREDENTIALS=token_buraya" > .env   # neuprint.janelia.org → Account → Auth Token
python prepare/fetch_circuits.py                              # → docs/data/brain.json, regions.json (~5 dk)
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
| `prepare/fetch_circuits.py` | neuPrint'ten devreleri ve bölge yüzeylerini çeker |
| `tests/` | Devre ve davranış testleri |

## İlgili proje

[**fly-connectome-viz**](https://github.com/hakanEfeTuysuz/fly-connectome-viz): Aynı veri setinden 8 beyin bölgesinin interaktif 3D atlası ([canlı](https://hakanefetuysuz.github.io/fly-connectome-viz/)).

## Veri kaynağı ve kaynaklar

Connectome verisi [Janelia Research Campus – FlyEM Hemibrain](https://www.janelia.org/project-team/flyem/hemibrain) projesinden alınmıştır (**CC-BY**).

* Scheffer ve ark. (2020). *A connectome and analysis of the adult Drosophila central brain.* eLife 9:e57443.
* Li ve ark. (2020). *The connectome of the adult Drosophila mushroom body provides insights into function.* eLife 9:e62576.
* Aso ve ark. (2014). *The neuronal architecture of the mushroom body provides a logic for associative learning.* eLife 3:e04577.
* Hige ve ark. (2015). *Heterosynaptic plasticity underlies aversive olfactory learning in Drosophila.* Neuron 88(5).
* von Reyn ve ark. (2014). *A spike-timing mechanism for action selection.* Nature Neuroscience 17.
* Gallio ve ark. (2011). *The coding of temperature in the Drosophila brain.* Cell 144(4).
* Frank ve ark. (2017). *Early integration of temperature and humidity stimuli in the Drosophila brain.* Current Biology 27(15).
* Juusola & Hardie (2001). *Light adaptation in Drosophila photoreceptors.* Journal of General Physiology 117(1).
