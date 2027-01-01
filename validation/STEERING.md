# Dönüş devresi: kokunun yönü dönüş nöronlarına ulaşıyor mu?

`npm run donus` ile üretilir. Oyunda dönüş komutu bir kuraldır: (iki anten farkı) × (kokunun değerliği). Burada aynı işi
FlyWire'ın tüm beyin bağlantılarının kendiliğinden yapıp yapmadığı sınandı. Oyunun davranışı bu sonuçla **değiştirilmedi**.

Yöntem: etiketli 8 glomerülün PN'leri tek tek uyarıldı (bir yanda %10 fazla, öbür yanda %10 az); etki işaretli
sinapslar üzerinden yayıldı. DNa01 ve DNa02 sineği kendi yanlarına döndürür (Rayshubskiy ve ark.). Beklenen: çekici koku
kaynağa, itici koku ters yana. Son sütun, 460 inen nöron çiftinin yüzde kaçının en az o kadar uyumlu olduğudur
(küçük = o nörona özgü).

| Model | Kazanç | Adım | Nöron | Çekici → kaynağa | İtici → ters yana | En az bu kadar uyumlu inen nöronlar |
|---|---|---|---|---|---|---|
| doğrusal | 1 | 3 | DNa02 | 5/5 | 1/3 | %24 |
| doğrusal | 1 | 6 | DNa02 | 5/5 | 1/3 | %30 |
| doğrusal | 3 | 3 | DNa02 | 5/5 | 1/3 | %26 |
| doğrusal | 3 | 6 | DNa02 | 5/5 | 2/3 | %17 |
| eşikli | 1 | 3 | DNa02 | 4/5 | 1/3 | %37 |
| eşikli | 1 | 6 | DNa02 | 5/5 | 1/3 | %17 |
| eşikli | 3 | 3 | DNa02 | 4/5 | 1/3 | %35 |
| eşikli | 3 | 6 | DNa02 | 5/5 | 1/3 | %19 |
| doğrusal | 1 | 3 | DNa01 | 1/5 | 2/3 | %80 |
| doğrusal | 1 | 6 | DNa01 | 5/5 | 2/3 | %13 |
| doğrusal | 3 | 3 | DNa01 | 1/5 | 2/3 | %79 |
| doğrusal | 3 | 6 | DNa01 | 5/5 | 2/3 | %17 |
| eşikli | 1 | 3 | DNa01 | 3/5 | 2/3 | %37 |
| eşikli | 1 | 6 | DNa01 | 2/5 | 2/3 | %51 |
| eşikli | 3 | 3 | DNa01 | 3/5 | 2/3 | %35 |
| eşikli | 3 | 6 | DNa01 | 0/5 | 1/3 | %83 |

Sonuç:

* **Yön bilgisi DNa02'ye ulaşıyor.** Çekici glomerüller varyantlarda 4–5/5 oranında kokunun güçlü olduğu yana döndürüyor. DNa01'de sonuç modele bağlı (0–5/5).
* **Bu DNa02'ye özgü değil.** İnen nöron çiftlerinin %16–39 kadarı çekici kokularda en az o kadar uyumlu.
* **İyi/kötü ayrımı bağlantılarda bulunamadı.** İtici glomerüllerin yalnız 1–2/3'ü DNa02'yi ters yana çeviriyor. Oyundaki değerlik çarpanı bu yüzden varsayım olarak kalıyor.
* **Sabit sol/sağ farkı çoğunlukla yön sinyalinden büyük.** DNa02'de sinyal / sabit fark (ortanca) 0,08–1,16. Düzeltilmeden oyuna konsa sinek kokudan bağımsız olarak bir yana çekilebilirdi.

Olumlu kontrol (yönü bilinen doğrudan yollar, hedefin girdisindeki pay): PFL3 → DNa02 karşı yan %1,95, aynı yan %0,00;
LC4 → Giant Fiber (DNp01) aynı yan %8,51, karşı yan %0,00. İkisi de beklenen yanda.

Sınırlar:

* Bağlantı haritası hareketsizdir: sinapsların gücü, nöronların temel etkinliği, nöromodülasyon ve sineğin iç durumu yoktur. İyi/kötü ayrımı bunlarla kuruluyor olabilir; "bulunamadı", "yok" demek değildir.
* Yalnız 8 etiket ve tek bir sinek var; varyantlar birbirinden bağımsız deneyler değildir.
* Tek glomerüller denendi; öğrenme, rüzgâr ve bakış yönü (merkezî kompleks) denenmedi.
