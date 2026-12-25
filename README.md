# Akıl Oyunları Koçu

Kendi oyunlarından öğrenmek için kişisel bir akıl oyunları çalışma uygulaması; amaç her gün biraz daha iyi oynamak.

Bilgisayara karşı beş oyun var: **Satranç**, **Mangala**, **Go**, **Dama** ve **Reversi**. Bir de tek başına oynanan **Mayın Tarlası**, **Sayı Birleştir** ve **Sudoku** var (bkz. aşağıda). Ana ekranın üstündeki sekmelerden oyun seçilir; bilgisayara karşı oynanan her oyunun aynı dört bölümü vardır:

- **Yol haritası** (şimdilik yalnızca satrançta): Oyunlarını dokuz ayrı beceride inceler, hatalarının nedenini bulur, sana özel bir sıra ve sana özel dersler çıkarır, sıradaki adımı tek düğmeyle açar (bkz. "Yol haritası").
- **Dersler:** Temel bilgileri bir kurs gibi adım adım öğreten kısa dersler: kısa açıklamalar ve tahtada "sıra sende" alıştırmaları. Satranç, Go ve Reversi'de yanında bir de **Açılışlar** bölümü vardır (bkz. aşağıda).

- **Oyna:** Bilgisayara karşı, 8 zorluk seviyesinde. Koç modu her hamleden önce kısa bir hatırlatma gösterir, bir şey kaptıracak bir hamle yaparsan seni uyarır ve **↶ Geri al** ile hamleni geri alabilirsin. Satranç, Go ve Dama'da oyuncu adlarının yanında **alınan taşlar** görünür: satrançta her oyuncunun aldığı taşlar ve öndeki tarafın kaç puan önde olduğu (piyon 1, at ve fil 3, kale 5, vezir 9; ör. "♟♞ +4"), Go ve Dama'da kaç taş aldığı ("×5"). Analizde de tahtadaki hamleye göre değişir. Mangala ve Reversi'de gösterilmez.
- **Analiz:** Chess.com'un oyun incelemesi gibi: senin ve rakibinin **her hamlesine** bir etiket (Parlak, Harika, En iyi, Çok iyi, İyi, Kitap, Zorunlu, Yanlışlık, Hata, Büyük hata) ve kısa, sade Türkçe bir açıklama verir.
- **Bulmaca:** Kendi hatalarından oluşan bulmacalar, aralıklı tekrarla (1, 3, 7, 14, 30 gün) yeniden karşına çıkar.

Her şey bilgisayarında çalışır. Hesap, API anahtarı ya da ücretli bir servis gerekmez. İstersen **bilgisayarına uygulama olarak kurabilirsin**: masaüstünde simgesi olur, kendi penceresinde açılır ve internetsiz de çalışır (bkz. "Uygulama olarak kurmak").

### Ekranlar
- **Az yazı:** Ekranlarda yalnızca başlıklar, düğmeler ve sonuçlar var; altlarında açıklama yazmaz. Oyunun kuralları, **Koç ayarları** ve tek kişilik oyunlardaki **Sonuçlar** ile **Kurallar** dokununca açılır.
- **Telefonda sayfa kaymaz:** Uzun listeler kendi kutularının içinde kayar, kutunun başlığı yerinde kalır. Örneğin Analiz sayfasında **Oyunların** başlığı sabittir, yalnızca oyunlar kayar. Ders ve açılış listelerinde, bulmacada, analizde ve oyun öncesi seçimlerde de böyledir. Bilgisayarda pencere bir oyuna göre çok kısaysa sayfa biraz kayabilir.

### Öğrenme modu ve oynama modu
Her oyundan önce **"Nasıl oynamak istersin?"** diye sorulur (son seçimin işaretli gelir):
- **🎓 Öğrenme modu:** Bir kurs gibi. Koç her hamlede şunları yapar:
  - **Koçun notu:** Her hamleden önce büyük harflerle tek, kısa bir not çıkar. Örnekler: "Bir taşın tehlikede. Önce onu kurtar ya da koru.", "Alabileceğin bir köşe var. Bulabilir misin?" Koç **hangi hamleyi oynaman gerektiğini asla söylemez**; neye bakman gerektiğini söyler. Rakip hata yaptıysa "Rakip hata yaptı! Bunu cezalandıracak hamleyi bul." der.
  - **Hamle analizi:** Notun altında son hamlen ve bilgisayarın cevabı, analiz ekranındaki etiketlerle (En iyi, Çok iyi, Hata…) ve kısa bir açıklamayla görünür.
  - **Üstünlük çubuğu:** Tahtanın solundaki dikey çubuk kimin önde olduğunu gösterir. Alttaki senin rengin. Satrançta üstünde Chess.com'daki gibi **puan** yazar (1.2: önde olan taraf yaklaşık 1 piyon önde, M3: 3 hamlede mat); diğer oyunlarda senin kazanma şansın (yüzde).
  - **Geri al:** **↶ Geri al** düğmesi son hamleni (ve bilgisayarın cevabını) geri alır; bilgisayar düşünürken de çalışır. Hamleler bekletilmez: bir şey kaptıracak bir hamle yaparsan hamle oynanır, koç altında kısa bir uyarı gösterir ve Geri al düğmesi öne çıkar. (Go'da erken pas uyarısı, pas onayının içinde gösterilir.)

  Bu yardımları "Koç ayarları"ndan ayrı ayrı kapatabilirsin. Koç kendi motorunu kullanır, bilgisayarın hamlelerini yavaşlatmaz.
- **♟ Oynama modu:** Hiç yardım yok, gerçek bir oyun gibi.

İki modda da oyun kaydedilir, analiz edilir ve bulmacalar üretilir. Bir oyunun modu başladıktan sonra değişmez.

### İki kişi (aynı cihazda)
Satranç, Mangala, Go, Dama ve Reversi'de oyundan önce **"Kiminle oynayacaksın?"** sorusunda **👥 İki kişi** seçilirse iki kişi aynı telefonda ya da bilgisayarda sırayla oynar (Mayın Tarlası, Sayı Birleştir ve Sudoku tek kişiliktir).
- **Oyuncular:** İki oyuncunun ismi yazılabilir; boş bırakılırsa "Beyaz/Siyah" (Mangala'da "Birinci/İkinci oyuncu") yazılır. Durum kutusu sıranın kimde olduğunu söyler ("Sıra: Ayşe").
- **Tahta dönmez:** İlk başlayan oyuncu (Beyaz; Mangala'da birinci oyuncu) hep alttadır, rakibi üstte.
- **Öğrenme modu iki oyuncu için de çalışır:** koçun notu sırası gelen oyuncuya, hamle analizi iki oyuncunun hamlelerine (isimleriyle), üstünlük çubuğu alttaki oyuncuya göre. Son hamlenin açıklaması, rakip cevap verene kadar onu cezalandıracak hamleyi söylemez. Taş kaptırma uyarısı çıkarsa hamleyi yapan **Geri al** ile hamlesini geri alabilir ya da **Devam et** ile uyarıyı kapatır. **Geri al** son hamleyi (kim yaptıysa) geri alır.
- **Bitir:** Üstteki **🏳 Bitir** düğmesiyle sırası gelen oyuncu teslim olur ya da oyun berabere bitirilir.
- **Analiz:** Oyun kaydedilir ve iki oyuncunun hamleleri de, bilgisayara karşı oyundaki senin hamlelerin gibi açıklanır (ne ters gitti, daha iyisi neydi). Özet, Chess.com'daki gibi iki oyuncunun doğruluğunu ve hamle türlerini yan yana gösterir; hamle sayısına dokununca o oyuncunun o türdeki hamlesine gidilir. Tahtada denenen hamleler de oynayan tarafa göre değerlendirilir.
- İki kişilik oyunlar **puana, düzeye, oyuncu özetine ve bulmaca bankasına sayılmaz**; oyun listesinde iki oyuncunun adıyla görünür ("Ayşe – Ali").

### Tahtaya daire çizmek (sağ tık)
Satranç, Mangala, Go, Dama ve Reversi'de tahta nerede görünürse görünsün (oyun, analiz, bulmaca, dersler, açılışlar) fareyle daire çizilebilir:
- Bir kareye, noktaya ya da kuyuya (Mangala'da hazineye de) **sağ tıkla**: yeşil bir daire çıkar. Aynı yere tekrar sağ tıklarsan sırayla **kırmızı, mavi, sarı, mor** olur; mordan sonraki sağ tık daireyi kaldırır.
- Tahtanın **boş bir yerine** (karelerin dışına, kenara) sağ tıklarsan ya da tahtada herhangi bir yere **sol tıklarsan** bütün daireler silinir.
- Satrançta sağ tuşa basılı tutup başka bir kareye sürüklersen **ok** çizilir; oklar da aynı şekilde silinir.
- Mayın Tarlası'nda sağ tık bayrak koyduğu için orada daire yoktur. Telefonda sağ tık olmadığı için bu özellik fareyle kullanılır.

---

## 1. Gerekenler

- **Node.js 20 veya daha yeni** (https://nodejs.org adresinden "LTS" sürümünü indir).
  Kurulu olup olmadığını görmek için bir terminal açıp şunu yaz:

  ```bash
  node -v
  ```

  `v20.x.x` ya da daha büyük bir sayı görmelisin.

## 2. Kurulum (bir kez)

Terminalde proje klasörüne gir ve bağımlılıkları kur:

```bash
npm install
```

Bu komut kütüphaneleri indirir ve Stockfish (satranç motoru) dosyalarını otomatik olarak `public/stockfish/` klasörüne kopyalar.
Sonunda "Stockfish motoru public/stockfish/ klasörüne kopyalandı." yazısını görmelisin. Mangala, Go, Dama ve Reversi motorları uygulamanın içindedir, ayrıca bir şey gerekmez.

## 3. Çalıştırma

```bash
npm run dev
```

Terminalde çıkan adresi tarayıcıda aç: **http://localhost:5173**

Durdurmak için terminalde `Ctrl + C`.

### Telefonda kullanmak (önerilen: uygulama olarak kur)

Uygulama internette: **https://kerkosan77-sys.github.io/kerkosan/**. Bir kez kurunca telefonda gerçek bir uygulama gibi durur ve **internet olmadan da çalışır**; bütün oyunlar ve satranç motoru ilk açılışta telefona kaydedilir. İnternet yalnızca Google ile eşitleme ve güncellemeler için gerekir (güncellemeler internet varken kendiliğinden gelir).

- **Android:** Adresi **Chrome**'da aç → ana ekrandaki **⬇ Kur** düğmesine bas; tarayıcı izin veriyorsa kurulum hemen başlar. Başlamazsa açılan pencere adımları gösterir (Chrome menüsü **⋮ → Uygulamayı yükle** ya da **Ana ekrana ekle → Yükle**; **Kısayol** uygulamayı kurmaz). Sayfa Google uygulaması ya da WhatsApp gibi başka bir uygulamanın içinde açıldıysa oradan yalnızca simgesiz bir kısayol eklenebilir; Kur penceresinde bu yüzden **Chrome'da aç** düğmesi çıkar.
- **iPhone / iPad:** Adresi **Safari**'de aç → **Paylaş** (kare ve yukarı ok) → **Ana Ekrana Ekle**.
- Link WhatsApp gibi bir uygulamanın içinde açıldıysa önce "Chrome'da aç" / "Safari'de aç" de.

**Geliştirme sırasında** bilgisayardaki sürümü telefonda denemek için: bilgisayar ve telefon aynı Wi-Fi'de olsun, `npm run dev` çalışırken terminaldeki `Network:` adresini (örneğin `http://192.168.1.20:5173`) telefonun tarayıcısına yaz. Telefondaki veriler telefonda, bilgisayardakiler bilgisayarda ayrı saklanır (Google ile eşitleme bunları birleştirir).

## En kolay yol: çift tıkla

Proje klasöründeki **Uygulamayı Başlat.cmd** dosyasına çift tıkla. Başlatıcı:
- İlk açılışta gerekli kütüphaneleri kurar (bir kez, internet gerekir).
- Kod değiştiyse uygulamayı yeniden hazırlar.
- Uygulamayı **http://localhost:4173** adresinde başlatır ve Edge'de adres çubuğu olmayan kendi penceresinde açar.

Açılan siyah pencere açık kaldığı sürece uygulama çalışır ve güncel kalır; kapatmak için o pencereyi kapat. Uygulama zaten çalışıyorsa başlatıcı yalnızca pencereyi açar. Kısayolunu masaüstüne koymak için dosyaya sağ tıkla → **Kısayol oluştur**, oluşan kısayolu masaüstüne sürükle. Terminalden aynı işi `npm.cmd start` yapar.

## Uygulama olarak kurmak (önerilen)

Uygulamayı Edge ya da Chrome ile bilgisayarına kurabilirsin. Kurduktan sonra Başlat menüsünde ve masaüstünde simgesi olur, tarayıcı çubukları olmadan kendi penceresinde açılır ve **sunucu çalışmıyorken, internet yokken de açılır**.

1. Proje klasöründe şu komutu çalıştır. Uygulamayı hazırlar ve tarayıcında **http://localhost:4173** adresini açar:

   ```powershell
   npm.cmd run app
   ```

2. Adres çubuğunun sağındaki **"Uygulamayı yükle"** simgesine (ekran ve aşağı ok) tıkla. Simgeyi göremezsen: Edge'de **⋯ → Uygulamalar → Bu siteyi uygulama olarak yükle**, Chrome'da **⋮ → Yayınla, kaydet ve paylaş → Sayfayı uygulama olarak yükle**.
3. "Yükle" de. Uygulama kendi penceresinde açılır. Artık terminali `Ctrl + C` ile kapatabilirsin.

Ana ekranın altındaki **⬇ Uygulamayı kur** düğmesi de aynı işi yapar: tarayıcı izin veriyorsa kurulum hemen başlar, vermiyorsa adımlar açılır. Kurulu uygulamada bu düğme görünmez.

Bundan sonra uygulamayı masaüstündeki ya da Başlat menüsündeki **Akıl Oyunları Koçu** simgesinden aç.

**Güncellemek:** Kodda değişiklik olduğunda `npm.cmd run app` komutunu bir kez daha çalıştır ve uygulamayı aç. Yeni sürüm kendiliğinden alınır; bir sonraki açılışta görünür. Kayıtların silinmez.

**Kayıtlarını taşımak:** Uygulama verilerini kendi içinde saklar. Bu veriler tarayıcıda (`localhost:5173`) oynadığın oyunlardan ayrıdır. Eski oyunlarını uygulamaya almak için tarayıcıdaki ana ekranda **💾 Verilerin → Yedekle**'ye bas, sonra uygulamada **💾 Verilerin → Yedeği yükle** ile indirilen `akil-oyunlari-yedek-….json` dosyasını seç. Yedek yüklemek hiçbir şeyi silmez; aynı oyun iki kez eklenmez.

> PowerShell'de `npm` yazınca "running scripts is disabled" hatası alırsan, `npm` yerine `npm.cmd` yaz. Bu, aynı programın betik olmayan hâlidir; bilgisayarının güvenlik ayarını değiştirmen gerekmez.

## 4. Testler

```bash
npm test
```

Kurallar (satranç, Mangala, Go, Dama ve Reversi), hamle sınıflandırması, taş bırakma, taş kaptırma ve atari tespitleri, açıklamalar, koç uyarıları, Mangala, Go, Dama ve Reversi motorları, Go sayımı ve SGF okuma/yazma, aralıklı tekrar, cevap kontrolü, oyuncu profili, yol haritası ve ders kurma, hazır alıştırmaların hepsi, Chess.com içe aktarma, eski verilerin taşınması ve ilerleme özeti için birim testleri çalışır. Go, Dama ve Reversi testlerinin bir kısmı gerçek motorla bütün analizi baştan sona çalıştırır.

## 5. Kalıcı bir sürüm oluşturmak (isteğe bağlı)

```bash
npm run build
npm run preview
```

`build` komutu `dist/` klasörüne hazır bir site üretir. Bu klasör herhangi bir statik barındırmaya (GitHub Pages, Netlify, Cloudflare Pages vb.) olduğu gibi yüklenebilir; özel sunucu ayarı gerekmez.

> `dist/index.html` dosyasına çift tıklayarak açmak **çalışmaz**: tarayıcılar motorların (Web Worker) dosyadan yüklenmesine izin vermez. `npm run preview` ya da bir barındırma kullan.

---

## Satranç

### Oyna
1. Zorluk seç: 8 eğitilmiş bot (bkz. **Botlar ve eğitimleri**). Alt seviyeler insan gibi hata yapar; yeni başlıyorsan 1-2 ile başla, uygulama sonuçlarına göre **sana uygun botu** ★ ile işaretler.
2. Rengini seç (Beyaz / Siyah / Rastgele).
3. **Öğrenme modu** ya da **oynama modu** seç. Öğrenme modunda hatırlatmaları ve taş bırakma uyarısını ayrı ayrı açıp kapatabilirsin (oyun sırasında da "Koç ayarları"ndan).
4. Taşları sürükleyerek ya da önce taşa, sonra gideceği kareye tıklayarak oyna.
5. Oyun bitince **Analiz et**'e bas; analiz kendiliğinden başlar.

### Oyun ortasından ya da oyun sonundan başlamak
**"Nereden başlansın?"** sorusunda **Oyun ortası** ya da **Oyun sonu** seçilirse oyun baştan başlamaz:
- İki bilgisayar oyunu baştan oynar. İkisi de en iyi hamlelere yakın oynar, her seferinde biraz farklı. Bunu tahtada izlersin; oyun ortası hemen, oyun sonu birkaç saniyede hazır olur.
- Seçilen bölüme gelinince (oyun ortası: yaklaşık 11.–14. hamle; oyun sonu: iki tarafın vezir, kale, fil ve atları toplam 6 ya da daha az), **denk bir pozisyonda** sıra sana geçer. Pozisyon bir tarafa fazla kayarsa bilgisayarlar birkaç hamle geri gidip başka türlü oynar.
- Oyunu seçtiğin seviyedeki botla (ya da iki kişilik modda arkadaşınla) sürdürürsün.
- Bilgisayarların hamleleri hamle listesinde ve analizde **gri** görünür. Değerlendirilmez; doğruluğa, puana ve bulmacalara sayılmaz. Analizde **İncele** oyunun sana geçtiği pozisyondan başlar, grafikte de o kısım koyu görünür.
- "Geri al" oyunun sana geçtiği yerden öteye gitmez.

### Analiz
- **Oyun ekle** kutusunda iki yol var:
  - **PGN:** Chess.com'da oyunu aç → Paylaş → PGN → Kopyala, kutuya yapıştır ve **Analiz et**'e bas.
  - **Chess.com:** Kullanıcı adını yaz, **Oyunları getir**'e bas, çıkan listeden bir oyuna dokun. Chess.com'a bağlanılamazsa (internet ya da tarayıcı kısıtlaması) PGN yolunu kullan.
- **Oyunların** kutusunda oynadığın ve eklediğin bütün oyunlar durur; bir oyuna dokununca analizi açılır.
- **Sonraki hata** butonu seni doğrudan hatalarına götürür. Kırmızı ok senin hamleni, yeşil ok daha iyisini gösterir.
- Açıklamalar şunları tanır: korumasız taş, korumayı kaldırma, gözden kaçan saldırı, çatal, bedava taş, mat tehdidi, kaçırılan mat.

### Bulmaca
Yanlış cevapta ipucu olarak hangi taşla oynaman gerektiği (yeşil çerçeveli kare) gösterilir.

---

## Mangala

### Kurallar (uygulamanın kullandığı)
- 2 × 6 kuyu, her kuyuda 4 taş (toplam 48); iki tarafta birer hazine.
- Kendi kuyundaki bütün taşları alırsın; **ilk taşı aldığın kuyuya** bırakır, kalanları saat yönünün tersine birer birer dağıtırsın. **Kuyuda tek taş varsa** o taş bir sonraki kuyuya geçer.
- Kendi hazinene taş bırakılır, rakibin hazinesi atlanır.
- **Son taş kendi hazinene düşerse** bir kez daha oynarsın.
- **Çift kuralı:** Son taş rakibin bir kuyusundaki taş sayısını çift yaparsa o kuyudaki bütün taşları alırsın.
- **Boş kuyu kuralı:** Son taş kendi boş kuyuna düşer ve karşısında rakibin taşı varsa, hem o taşları hem kendi taşını alırsın. Karşı kuyu boşsa taş yerinde kalır.
- **Oyun sonu:** Bir oyuncunun kuyuları boşalınca oyun biter; kuyuları önce boşalan oyuncu rakibinin kuyularındaki bütün taşları alır. En çok taşı olan kazanır, 24-24 berabere.

### Oyna
1. Zorluk seç: 8 eğitilmiş bot. 1. seviye sık sık rastgele oynar (kuralları öğrenmek için); 3-4 iyi bir başlangıç, 8 tam güçtür.
2. **Kim başlasın?** Ben / Bilgisayar / Rastgele.
3. Oynamak için kendi kuyuna (alttaki sıra) tıkla. Dağıtım taş taş gösterilir; yakalanan taşlar son taş düşünce hazineye gider.
4. Kuyu numaraları sahibinin bakış açısındandır: senin kuyuların soldan sağa 1-6. Hamleler "4. kuyu (tekrar)", "6. kuyu (+4 taş)" gibi yazılır.

**Öğrenme modunda** koç her hamleden önce o anki pozisyona göre iki soru sorar (cevabı söylemeden): kuyularından biri tehlikede mi, taş alabileceğin ya da tekrar oynayabileceğin bir hamle var mı? **Taş kaptırma uyarısı**, rakibe bir sonraki sırasında 3 ya da daha fazla taş kazandıracak bir hamle yaptığında (ve daha güvenli bir hamle varsa) çıkar; **Geri al** ile hamleni geri alabilirsin. Tekrar oynama hakkı veren hamlelerde uyarı çıkmaz, çünkü sıra hâlâ sendedir.

### Analiz
Mangala oyunları uygulamada oynadığın oyunlardır (Chess.com benzeri açık bir kaynak yok). Açıklamalar şunları tanır:
- rakibe çift ya da boş kuyu kuralıyla taş kaptırma (tekrar oynayarak yapılan yakalamalar dahil),
- kaçırılan yakalama ve kaçırılan tekrar oynama fırsatı,
- rakibe art arda oynama fırsatı verme,
- rakibin kuyularını boşaltıp senin taşlarını alması, oyunu kaybettiren ya da zorla kazanılabilecekken kaçırılan oyun sonu,
- "Taş aldın ama…" / "Tekrar oynama hakkı kazandın ama…" gibi iyi görünen ama kötü olan hamleler.

### Bulmaca
Sadece 6 kuyu olduğu için ipucu doğru kuyuyu göstermez, **fikri** söyler: "Son taşın hazinene düşeceği kuyuyu bul", "Rakibin bir kuyusunu çift yapabilir misin?", "Son taşını kendi boş kuyuna düşür" ya da tehlikedeki kuyunu kırmızıyla işaretler. Fikir yoksa doğru kuyunun hangi yarıda (1-3 / 4-6) olduğunu söyler.

## Go

### Kurallar (uygulamanın kullandığı)
- **9 × 9**, **13 × 13** ya da **19 × 19** tahta (oyna ekranında seçilir). Siyah başlar; sırayla çizgilerin kesiştiği boş noktalara taş konur, taşlar yer değiştirmez.
- Bir taşın hemen yanındaki (sağ, sol, üst, alt) boş noktalar onun **nefesidir**. Yan yana duran aynı renk taşlar bir grup olur ve nefeslerini paylaşır. Tek nefesi kalan gruba **atari** denir.
- Bir grubun bütün nefeslerini kapatan, o taşları yakalayıp tahtadan alır.
- **İntihar yasak:** Rakibi yakalamıyorsan taşını nefessiz bırakacağın yere oynayamazsın.
- **Ko:** Az önce tek taş yakalayan taşı hemen geri yakalamak yasaktır; önce başka bir yere oynanır.
- **Sayım (Çin usulü alan sayımı):** Tahtadaki canlı taşlar ve çevirdiğin boş noktalar sayılır. Beyaz ikinci başladığı için **7,5 komi** alır (bu yüzden berabere olamaz).
- İki oyuncu üst üste **pas geçince** oyun biter.

### Oyna
1. Kuralları bilmiyorsan en üstteki **"Go nasıl oynanır?"** başlığına dokun; kurallar açılır. (Dama ve Reversi'de de var.)
2. Zorluk seç: 8 eğitilmiş bot. Alt seviyeler bilerek hata yapar (1 en çok); **2 (Kolay)** yeni başlayanlar için iyi bir başlangıç, 8 (Usta) en güçlüsüdür.
3. **Tahta boyutunu** seç:
   - **9×9:** Kısa oyunlar; hamle analizi, üstünlük çubuğu ve bulmacalar yalnızca bu tahtada var. Öğrenirken bununla başla.
   - **13×13** ve **19×19:** Daha uzun oyunlar. Koçun notu, taş kaptırma uyarısı ve **Alanı göster** burada da var, ama hamleler analiz edilmez ve bulmaca çıkmaz; oyundan yalnızca sonuç puanı gelir. Sebebi: uygulamanın Go motoru hamleleri rastgele oyunlar oynatarak değerlendirir. Bu 9×9'da iyi çalışır, ama büyük tahtalarda açılış hamlelerini çok yanlış ölçer (ölçümde sıradan ilk hamleler 3 ile 23 alan arası "kaybettiriyor" görünüyordu). Yanlış şey öğretmemesi ve haksız puan kırmaması için bu tahtalarda analiz kapalı. Bilgisayar bu tahtalarda da hızlı cevap verir ama 9×9'daki kadar güçlü oynamaz.
4. Rengini seç: **Siyah** / Beyaz / Rastgele (Siyah ilk başlar).
5. Taş koymak için bir kesişim noktasına dokun. Hamleler "D4", "E5 (+2 taş)", "Pas" diye yazılır; koordinatlarda I harfi yoktur (A-H, J).
6. Oynayacak işe yarar yer kalmayınca **Pas geç**e bas (her seferinde onay ister). Bilgisayar da bütün alanlar kapanınca pas geçer.
7. Oyun bitince alanlar küçük karelerle, ölü sayılan taşlar soluk ve ✕ işaretli gösterilir. Ölü taş tahmini yanlışsa **taşa dokunarak** o grubu ölü ya da canlı yap; sonuç ve kayıtlı oyun hemen güncellenir.

**Öğrenme modunda** koç her hamleden önce o anki pozisyona göre üç soru sorar (cevabı söylemeden): tek ya da iki nefesi kalan taşın var mı, rakibin yakalanabilecek ya da sıkıştırılabilecek taşları var mı, bütün alanlar kapandı mı? **Taş kaptırma uyarısı** şu durumlarda çıkar; **Geri al** ile hamleni geri alabilirsin:
- Taşlarını **atariye sokan** bir hamle (rakip hemen yakalayabilecekse; ko almak hariç).
- Atarideki 2 ya da daha fazla taşını **kurtarabilecekken** başka yere oynamak.
- Sahibi belli olmayan yerler varken **erken pas** geçmek: bu uyarı pas onayının içinde, pas geçmeden önce çıkar. Az sayıda kaldıysa bu noktalar yeşil karelerle gösterilir. Rakip pas geçtikten sonra senin pasın oyunu kaybettirecekse bunu da söyler; kazandığın bir oyunu bitirmene karışmaz.

**Alanı göster (öğrenme modunda):** Pas geç düğmesinin yanındaki **Alanı göster** düğmesi, oyunun o anında muhtemel alanları tahtada küçük karelerle işaretler ve tahmini alanı yazar ("Tahmini alan: Siyah 39,5, Beyaz 41,5 + 7,5 komi. Beyaz yaklaşık 9,5 önde."). Tahmin, pozisyondan yüzlerce rastgele oyun oynanıp her noktanın sonunda kime kaldığına bakılarak yapılır; muhtemelen ölecek taşlar çarpıyla gösterilir. Oynama modunda bu yardım yoktur.

### Analiz
- Uygulamada oynadığın oyunlar kendiliğinden listelenir.
- **Oyun ekle:** Başka bir yerde (örneğin OGS'de) oynadığın **9×9** bir oyunun **SGF** dosyasını seç ya da metnini yapıştır. Oyuncu adından rengini anlayamazsa hangi renkle oynadığını sorar. Başka boyuttaki tahtalar şimdilik desteklenmiyor.
- Açıklamalar şunları tanır:
  - taşlarını atariye sokma ("kendi 2 taşını atariye soktu: tek nefesleri D4 kaldı"),
  - atarideki taşlarını kurtarmama ve birkaç hamle içinde taş kaptırma,
  - kaçırılan yakalama (hemen ya da birkaç hamlede),
  - zayıflayan, kurtarılması zorlaşan gruplar ve rakibin taşlarının kurtulmasına izin verme,
  - erken pas,
  - küçük hamleler: oyun başında kenara oynamak, zaten senin olan alanın ya da rakibin sağlam alanının içine oynamak, daha büyük yeri kaçırmak.
- Kaybedilen alan "Yaklaşık 4 alan kaybettirdi" diye yazılır.

### Bulmaca
İpucu önce **fikri** gösterir: yakalanabilecek rakip taşlarını turuncu, kurtarılması gereken taşlarını kırmızı halkayla işaretler ya da atariye sokulabilecek bir grubu gösterir. Böyle bir fikir yoksa doğru hamlenin tahtanın hangi bölgesinde olduğunu ("sol üst köşesinde", "ortasında" gibi) söyler ve o bölgeyi işaretler.

---

## Dama

### Kurallar (uygulamanın kullandığı Türk daması)
- 8 × 8 tahta, her oyuncunun 16 taşı (2. ve 3. sıralarda). Beyaz başlar.
- Taşlar bir kare **ileri ya da yana** gider; geri ve çapraz gitmez.
- **Alma:** Rakip taşın hemen önündeki ya da yanındaki karenin arkası boşsa üstünden atlayıp alırsın. Alabildiğin sürece aynı hamlede almaya devam edersin; alınan taş hemen tahtadan kalkar.
- **Alma zorunludur** ve birden fazla yol varsa **en çok taş alan yol** seçilmelidir. Alman gereken taşlar turuncu halkayla gösterilir.
- Son sıraya ulaşan taş **dama** olur (üstünde taç). Dama düz çizgide istediği kadar ileri, geri ve yana gider, uzaktaki taşı da alır ve arkasındaki herhangi bir boş kareye konabilir; aynı hamlede geri dönüp ters yöne alamaz. Alırken son sıraya ulaşan taş dama olur ve dama olarak almaya devam eder.
- Rakibin bütün taşlarını alan ya da rakibini hamlesiz bırakan kazanır. **Berabere:** ikinizin de birer taşı kalırsa, aynı pozisyon üç kez tekrarlanırsa ya da 32 hamle boyunca taş alınmazsa.

### Oyna
1. Zorluk seç: 8 eğitilmiş bot. Alt seviyeler bilerek hata yapar; **3 (Kolay+)** iyi bir başlangıç, 8 (Usta) hamle başına en fazla 3,5 saniye düşünür.
2. Rengini seç: **Beyaz** / Siyah / Rastgele.
3. Önce taşına, sonra gideceği kareye dokun. Gidebileceği kareler yeşil noktayla gösterilir. Birden fazla durağı olan bir almada son kareye dokunman yeterli; aynı kareye iki farklı yoldan gidilebiliyorsa ara durağa da dokunursun.
4. Hamleler "c3-c4", alma "d4×d6×f6", dama olma "d7-d8 (dama)" diye yazılır.

**Öğrenme modunda** koç o anki pozisyona göre üç soru sorar: alma zorunlu mu ya da tehlikede taşın var mı, dama yapmaya yakın taş (seninki ya da rakibinki) var mı, taş verip rakibi zorunlu almaya sokabileceğin bir fırsat var mı? **Taş kaptırma uyarısı** kısa bir hesapla (3 yarım hamle ve ardından gelen bütün almalar) bir taş ya da daha fazla kaybettirecek, rakibe dama yaptıracak ya da **zorunlu alma tuzağına** düşürecek bir hamlede çıkar; tehlikedeki taşlar kırmızı, rakibin oynayacağı taş turuncu halkayla gösterilir.

### Analiz
Dama oyunları uygulamada oynadığın oyunlardır. Açıklamalar şunları tanır:
- rakibe taş kaptırma ("Bu hamleden sonra rakip e4×c4 ile 1 taşını alabiliyor"),
- **zorunlu alma tuzağı**: rakip bir taş verir, almak zorunda kalırsın, ardından daha çok taş alır,
- kaçırılan kombinasyon: taş verip rakibi almaya zorlayarak daha çok taş alma fırsatı,
- rakibe dama yaptırma ve dama yapma fırsatını kaçırma,
- zorunlu almada yanlış yolu seçme, zorla kazanılan/kaybedilen oyun sonları.

### Bulmaca
İpucu önce fikri söyler: "Yeşil işaretli taşın dama olabilir", "Bir taşını vermek rakibi zorunlu almaya sokar", "Almak zorundasın ama hangi yoldan?" ya da oyundaki hamlenden sonra alınan taşı kırmızıyla gösterir. Fikir yoksa hangi taşla oynaman gerektiğini işaretler.

---

## Reversi

### Kurallar
- 8 × 8 tahta, ortada çapraz duran dört taşla başlar. **Siyah başlar.**
- Taşını öyle bir kareye koyarsın ki rakibin taşları, yeni taşınla eski bir taşının arasında düz bir çizgide (yatay, dikey ya da çapraz) kalsın. Arada kalan bütün taşlar senin rengine döner.
- Oynayacak yerin yoksa sıra kendiliğinden rakibe geçer. İkiniz de oynayamazsanız oyun biter; tahtada daha çok taşı olan kazanır.
- Kareler Reversi'deki alışılmış biçimde yazılır: sütunlar soldan a-h, satırlar **yukarıdan** 1-8.

### Oyna
1. Zorluk seç: 8 eğitilmiş bot. Alt seviyeler bilerek hata yapar; **3 (Kolay+)** iyi bir başlangıç. Güçlü seviyeler oyunun son hamlelerini sonuna kadar tam hesaplar (8. seviye son 14 hamleyi).
2. Rengini seç: **Siyah** / Beyaz / Rastgele.
3. Oynayabileceğin kareler küçük noktalarla gösterilir. Farenin altındaki kareye oynarsan çevrilecek taşlar soluklaşır. Hamleler "d3 (+2)" diye yazılır (parantezdeki sayı çevrilen taş sayısıdır).
4. Rakibin oynayamazsa "tekrar sen oynuyorsun" yazısı çıkar.

**Öğrenme modunda** koç köşeleri, rakibin kaç oynayacak yeri kaldığını ve oyun sonunda taş sayısını hatırlatır. **Köşe uyarısı**, başka bir hamle köşeyi vermezken rakibe köşe açacak bir hamlede ya da boş bir köşenin çaprazındaki kareye oynadığında çıkar; tehlikedeki köşe turuncu halkayla gösterilir.

### Analiz
Açıklamalar şunları tanır:
- rakibe köşe verme (özellikle köşenin çaprazındaki ya da yanındaki kareye oynayarak),
- köşe alma fırsatını kaçırma,
- rakibe çok oynayacak yer bırakma ("Bu hamleden sonra rakibinin 9 oynayacak yeri var, c4 ile 4 olurdu"),
- oyunun başında gereğinden çok taş çevirme,
- son hamlelerde bilgisayarın sonuna kadar hesapladığı kesin kazanç/kayıplar.

### Bulmaca
İpucu önce köşeleri gösterir ya da oyundaki hamlenin rakibe açtığı köşeyi kırmızıyla işaretler; yoksa doğru hamlenin tahtanın hangi çeyreğinde olduğunu söyleyip oradaki oynanabilir kareleri işaretler.

## Mayın Tarlası

Tek başına oynanır; bilgisayar rakibi, analizi ve bulmacası yoktur.

- Amaç: mayın olmayan bütün kareleri açmak. Açılan sayı, çevresindeki 8 karede kaç mayın olduğunu söyler.
- Dört zorluk: **Çok kolay** (8×8, 6 mayın), **Kolay** (9×9, 10), **Orta** (16×16, 40), **Zor** (16×30, 99; telefonda dik, bilgisayarda yatay durur).
- Kareye dokun: açılır. **Basılı tut** (bilgisayarda sağ tık): bayrak. İstersen **🚩 Bayrak** düğmesiyle dokunuşlar bayrak koyar. Çevresinde sayısı kadar bayrak olan bir sayıya dokununca kalan kareler birden açılır.
- İlk açtığın kare hep güvenlidir, çevresi de.
- **💡 İpucu:** Koç yalnızca tahtada görünen sayılara bakar (bayraklara güvenmez) ve sıradaki adımı nedeniyle söyler: "Bu 1 sayısının çevresinde tek kapalı kare kalmış, demek ki mayın orada", "Bu 2 sayısının çevresindeki 2 mayın belli, diğer kareler güvenli" ya da iki sayıyı birlikte düşünmeyi gerektiren durumlarda "A ve B sayılarına birlikte bak…". Yanlış yere konmuş bir bayrağı fark ederse söyler. Kesin bilinen bir kare yoksa mayın olma ihtimali en düşük görünen kareyi önerir.
- **Mayına basınca** koç ne olduğunu söyler: o karenin mayın olduğu belli miydi, açılabilecek kesin güvenli kareler var mıydı (yeşil çerçeveyle gösterir), yoksa kaçınılmaz bir tahmin miydi.
- Her zorluk için kazandığın oyunlar, üst üste galibiyetler ve **ipucusuz** en iyi süren saklanır ve **🏆 Sonuçlar** penceresinde görünür; en iyi sürelerin ana ekranda da yazar. İpucu kullanılan oyunlar en iyi süreye sayılmaz. Kurallar **📖 Kurallar** düğmesindedir.

## Sayı Birleştir

Tek başına oynanan sayı kaydırma oyunu (bilinen 2048 oyununun kurallarıyla, kendi görünüşüyle).

- Her hamlede bütün taşlar aynı yöne kayar: bilgisayarda **ok tuşları** (ya da W A S D), telefonda tahtada **parmağını kaydır** (fareyle sürüklemek de olur).
- Aynı sayılı iki taş çarpışınca tek taş olur (2+2 → 4, 4+4 → 8); yeni sayı puana eklenir. Bir hamlede bir taş yalnızca bir kez birleşir. Her hamleden sonra boş bir kareye 2 (onda bir 4) gelir.
- Üç zorluk: **Kolay** (5×5, hedef 2048), **Normal** (4×4, hedef 2048), **Zor** (3×3, hedef 256). Hedefe ulaşınca oyun bitmez, istersen devam edersin. Hiçbir yöne kayamazsan oyun biter.
- **💡 İpucu:** Koç iki hamle ileriye bakar (aradaki yeni taşın gelebileceği her yeri hesaba katarak) ve hangi yöne kaydırmanın iyi olduğunu nedeniyle söyler: kaç birleşme yaptığı, en büyük taşın köşede kalıp kalmadığı, kaç karenin boşaldığı. Önerilen yön tahtanın üstünde büyük bir okla da görünür. Tahta neredeyse doluysa üç hamle ileriye bakar.
- **↶ Geri al** son hamleleri geri alır. İpucu ya da Geri al kullanılan oyunlar en iyi puana sayılmaz.
- Yarım kalan oyun her hamleden sonra saklanır; sayfa kapansa da kaldığın yerden devam edersin. Yarım bir oyunu bırakıp yenisine başlamadan önce sorar.
- Her zorluk için ipucusuz en iyi puanın, en büyük taşın ve hedefe kaç kez ulaştığın saklanır ve **🏆 Sonuçlar** penceresinde görünür; en iyi puanların ana ekranda da yazar. Kurallar **📖 Kurallar** düğmesindedir.

## Sudoku

Tek başına oynanır. Her bulmaca uygulamanın içinde yeni üretilir.

- Amaç: her satırda, her sütunda ve kalın çizgili her 3×3 kutuda 1-9 arası sayıların her biri bir kez olacak şekilde boş kareleri doldurmak.
- Kareye dokun, alttan sayıyı seç (bilgisayarda klavyeden yazabilir, oklarla kare değiştirebilirsin; Backspace siler, N notları açıp kapatır). Aynı sayıya tekrar basmak siler. Dokuzu da yerine konan sayının tuşu soluklaşır.
- **✏️ Not:** açıkken seçilen sayılar karenin köşesine küçük not olarak yazılır. Bir sayı yazınca aynı satır, sütun ve kutudaki o sayının notları kendiliğinden silinir.
- Seçilen karenin satırı, sütunu ve kutusu hafifçe, aynı sayılar daha belirgin boyanır. Kurala uymayan sayılar hep kırmızıdır; **⚙** ayarlarındaki **Yanlışları hemen göster** açıksa (varsayılan) çözüme uymayan sayılar da hemen kırmızı olur ve yanlış sayısı sayılır.
- Dört zorluk: **Çok kolay** (46 sayı verili), **Kolay** (38), **Orta** (32), **Zor** (verilebilecek en az sayı, genelde 26-30).
- Bulmacalar şöyle üretilir: rastgele dolu bir tablo kurulur, sonra sayılar merkeze göre simetrik çiftler halinde silinir. Bir sayı ancak bulmacanın **tek çözümü** kalıyorsa ve bulmaca **tahmin etmeden**, aşağıdaki iki adımla hâlâ çözülebiliyorsa silinir.
- **💡 İpucu:** Önce yanlış bir sayı varsa onu gösterir (aynı satırda/sütunda/kutuda ikinci kez mi, yoksa çözüme mi uymuyor). Yoksa sıradaki kolay adımı nedeniyle gösterir: "Bu kutuda 5 yalnızca buraya gelebilir: kutunun diğer boş karelerinin her birinin satırında ya da sütununda zaten bir 5 var" ya da "Bu kareye yalnızca 7 gelebilir: satırında, sütununda ve kutusunda diğer bütün sayılar var". İlgili satır/sütun/kutu ve nedeni olan sayılar tahtada işaretlenir; **"7 yaz"** düğmesi sayıyı yerine koyar.
- **↶ Geri al**, süre ve yarım kalan bulmaca: Bulmaca her değişiklikte saklanır, sayfa kapansa da devam edersin; süre yalnızca sayfa açıkken işler. Yarım bir bulmacayı bırakmadan önce sorar.
- Her zorluk için çözdüğün bulmacalar, hatasız-ipucusuz çözdüklerin ve **ipucusuz** en iyi süren saklanır ve **🏆 Sonuçlar** penceresinde görünür; en iyi sürelerin ana ekranda da yazar. Kurallar **📖 Kurallar** düğmesindedir.

---

## Analiz ekranı (bütün oyunlarda aynı)

**Hızlı analiz, sonra ayrıntılı analiz.** Bir oyunu açınca birkaç saniye içinde **hızlı analiz** gelir: daha kısa bir arama, ve cihazın birden fazla işlemci çekirdeği varsa üç motor aynı anda çalışır. Bilgisayarda 45 hamlelik bir satranç oyunu yaklaşık 1 saniyede çıkıyor; ayrıntılı analiz yaklaşık 20 saniye sürüyor. **Ayrıntılı analiz** arka planda sürer. Açtığın oyun sıranın başına geçer, sayfadan çıksan da analiz devam edip kaydedilir. Bitince ekran kendiliğinden güncellenir ("✓ Ayrıntılı analiz bitti"). Hızlı analiz yalnızca bakmak içindir: bulmacalar, puanlar ve oyuncu özeti ayrıntılı analizden gelir.

Ekran, sade ve koyu renkli bir oyun incelemesi düzenindedir ve **tek ekrana sığar** (sayfa kaymaz, yalnızca listeler kendi içinde kayar):

- **Bilgisayarda** solda tahta (pencere yüksekliğine göre boyutlanır), sağda tek bir panel: hamlenin açıklaması, motor, grafik, düğmeler ve altta **Hamleler / Özet** sekmeleri.
- **Telefonda** tahtanın altında sekmeler: **Hamle** (açıklama ya da kendi denemen), **Motor**, **Grafik**, **Liste**, **Özet**; düğmeler hep en altta. Tahta, sekmelere yer kalacak kadar küçülür.
- **Özet** sekmesi doğruluk kartını tahtanın üstüne koyar ve oyunun puanını, hata türlerini gösterir.

- **Üstte** rakibin adı ("Kolay+ bot") ve sonuç (yeşil **Kazandın**, kırmızı **Kaybettin**); iki kişilik oyunda kimin kazandığı ("Ayşe kazandı").
- **Tahtanın üstünde özet kartı:** büyük harflerle **doğruluğun** (ör. %82,7; yanında rakibinki) ve her türden kaç hamle yaptığın; her türün renkli yuvarlak bir simgesi var. Bir satıra dokununca o türdeki hamlene gider. Doğruluk, Lichess'in hesapladığı yolla bulunur: her hamle kaybettirdiği kazanma şansına göre 0-100 arası puan alır.
- **Tahtanın solunda üstünlük çubuğu:** tahtadaki pozisyonda kimin önde olduğu (alttaki senin rengin). Kendi denemende motorun o pozisyon için bulduğu değeri gösterir.
- **Satrançta puan, Chess.com'daki gibi:** Satrançta yüzde yerine motorun puanı yazar: **+1.20** beyaz yaklaşık 1 piyon önde, **−0.50** siyah yarım piyon önde, **M3** 3 hamlede mat, **1-0 / 0-1** oyun bitti. Puan hep beyazın gözünden yazılır (artı beyaz, eksi siyah önde). Çubukta, açıklama şeridinde, motor satırlarında, öğrenme modundaki koçta ve bulmaca açıklamalarında böyle. Diğer oyunlarda senin kazanma şansın (yüzde) yazar.
- **Tahtanın altında açıklama şeridi:** tahtadaki hamle, türü ve ne yaptığı; senin hatalarında puanın (diğer oyunlarda kazanma şansının) ne kadar düştüğü ve daha iyisi.
- **Oyun grafiği:** oyun boyunca kazanma şansın. Orta çizginin üstü senin üstün olduğun anlar. Oyun ortasının ve oyun sonunun başladığı yerler ince çizgilerle ayrılır, senin hataların renkli noktalarla gösterilir. Grafikte bir yere dokunup parmağını kaydırarak o ana gidersin.
- **Düğmeler:** ⏮ ◀ ▶ ⏭ ve turuncu düğme: önce **İncele**, sonra **Sonraki hata** (kendi denemendeyken **Oyuna dön**).
- **Tahtada hamle yap:** Analizde tahtada istediğin hamleyi yapabilirsin (iki taraf için de). Oyundaki hamleyi yaparsan oyunda bir hamle ilerlersin; başka bir hamle yaparsan **Kendi denemen** başlar: denediğin hamleler sırayla yazılır, birine dokununca tahta o ana döner, ◀ ▶ ile aralarında gezinirsin. **Denediğin her hamle oyundaki hamleler gibi değerlendirilir:** türü (En iyi, Yanlışlık, Hata…, hamlenin yanında renkli simgesiyle), kısa açıklaması ve puanı (satrançta "Puan: +1.10 → +0.43"). Motor kapalıyken de değerlendirilir; o zaman yalnızca motorun satırları ve oku gizli kalır. Oyundaki hamleler değişmez; **Oyuna dön** ile oyuna geri dönersin.
- **Motor:** Tahtadaki pozisyonu (oyunun bir anı ya da kendi denemen) inceler ve en iyi üç yolu gösterir: o yoldan gidilirse durum (satrançta puan, diğer oyunlarda senin kazanma şansın) ve ilk hamleleri. Önce hızlıca, sonra daha derine bakar. Sıranın kimde olduğu yazar; satırlar, sırası gelen taraf için en iyiden başlar. Bir satıra dokununca ilk hamlesi tahtada oynanır; en iyi hamle tahtada yeşil okla da gösterilir. **Açık/Kapalı** düğmesiyle kapatabilirsin; seçimin hatırlanır.
- Hamle listesi (her hamlenin simgesiyle) ve oyun özeti (puan, hata türleri) sekmelerdedir.
- Mangala gibi geniş tahtalarda özet kartı tahtanın üstüne değil altına gelir.

| Simge | Etiket | Anlamı |
| --- | --- | --- |
| !! | **Parlak** | Taş veren ama doğru olan, en iyi ya da ona çok yakın bir hamle (satranç ve Dama). Satrançta hamle yapılan taşın alınabilmesi de, hamlenin başka bir taşı korumasız bırakması da (koruyan taş gidince ya da bir hat açılınca) sayılır. |
| ! | **Harika** | Tek iyi hamle: ikinci en iyi hamle durumu belirgin şekilde kötüleştirirdi. Taş geri almak ya da şahtan kaçmak gibi doğal hamleler sayılmaz. |
| ★ | **En iyi** | Bilgisayarın da seçeceği hamle. |
| ✓ | **Çok iyi** | En iyisine çok yakın (kazanma şansı 2 puandan az düştü). |
| ✓ | **İyi** | Fena değil (5 puandan az düştü); açıklama daha iyisini söyler. |
| 📖 | **Kitap** | Bilinen bir açılış hamlesi (yalnızca satrançta): oyun Açılışlar bölümündeki hatlardan birinin pozisyonuna geliyor, başka bir hamle sırasıyla gelse bile. Çok kaybettiren bir kitap hamlesi (kötü bir gambit) yine hata sayılır. Açıklamada, hamle bir açılışın son hamlesiyse adı da yazar ("Kitap hamlesi: Philidor Savunması."). |
| □ | **Zorunlu** | Başka yasal hamle yoktu. |
| ? | **Yanlışlık** | 5-10 puan kaybettirdi. |
| ✕ | **Hata** | 10-20 puan kaybettirdi. |
| ?? | **Büyük hata** | 20 puan ya da daha fazla kaybettirdi. |

- **İyi hamlelerin açıklaması** hamlenin ne yaptığını söyler: "En iyi hamle. Atı alıyor ve şah çekiyor.", "Son taş hazineye düşüyor, bir daha oynuyor.", "Atari yapıyor: karşıdaki 2 taş bir hamle sonra alınabilir.", "Dama oluyor.", "Köşeyi alıyor, bu taş bir daha çevrilemez."
- **Senin hatalarının açıklaması** neyin ters gittiğini anlatır (aşağıda her oyunun bölümünde). Tahtada kırmızı ok senin hamleni, yeşil ok daha iyisini gösterir.
- **Rakibin hatalarında** bunu nasıl cezalandıracağın yazar: "Rakip hata yaptı. Şimdi en iyi cevap ♘xe5: piyonu alıyor." Tahtadaki yeşil işaret o cevabı gösterir; bulduysan "Sen de bunu buldun!" der.
- Satranç, Go ve Reversi'de oyun özetinin üstünde oyunun **açılışı** yazar ("📖 İtalyan Oyunu"); dokununca o açılışın sayfası açılır. Oyunun geldiği, bilinen bir açılışın son pozisyonu olan en son pozisyon seçilir.
- Bu sürümden önce analiz edilmiş oyunlar açıldıklarında kendiliğinden yeniden analiz edilir.

## Açılışlar (satranç, Go, Reversi)

Dersler sayfasının üstünde **Dersler / Açılışlar** sekmeleri var. Açılışlar bölümünde ünlü açılışlar gruplar halinde listelenir; en üstte yeni başlayanlar için "Önce bunları öğren" seçkisi, satrançta bir de arama kutusu vardır.

- **İzle:** Bir açılışa dokununca tahtada son pozisyonu, hamleleri, açılışın fikri ve bazı hamlelerin notları görünür. Hamlelere dokunarak ya da ⏮ ◀ ▶ ⏭ ve **▶ Oynat** ile hamle hamle gezilir.
- **Kendin oyna:** **Beyaz ile oyna** ya da **Siyah ile oyna**'ya bas. Açılışı ezberden oynarsın; rakibin hamlelerini uygulama yapar. Sıradaki hamleler gizlenir. Yanlış hamlede uyarı çıkar, iki yanlıştan sonra doğru hamle okla gösterilir. Açılışı oksuz baştan sona oynarsan listede ✓ ile işaretlenir (ilerleme yedeğe ve Google eşitlemesine girer).
- **Devamları:** Her açılışın sayfasında hangi açılışın devamı olduğu ve kendi devamları (ör. Sicilya → Açık Sicilya → Najdorf) bağlantı olarak yazar.

| Oyun | Açılışlar |
| --- | --- |
| Satranç | 1.e4 e5 açık oyunlar (İtalyan, İspanyol, İskoç, Şah Gambiti, Petrov, Viyana…), 1.e4 yarı açık oyunlar (Sicilya ve varyantları, Fransız, Caro-Kann, İskandinav, Pirc, Alekhine…), 1.d4 d5 (Vezir Gambiti, Slav, Londra Sistemi…), Hint savunmaları (Şah Hint, Nimzo-Hint, Grünfeld, Katalan, Benoni…), Hollanda, kanat açılışları (İngiliz, Réti, Bird…) ve bilinen tuzaklar (Çoban Matı, Aptal Matı, Legal Tuzağı, Blackburne-Shilling, Englund ve Lasker tuzakları, Fil Tuzağı). |
| Go | 19×19 fuseki (Nirensei, Sanrensei, alçak ve yüksek Çin açılışı, Mini Çin, Kobayashi, Shusaku, Tasuki, Tengen), temel joseki (3-3 girişi, çapraz yapışma, kıskaç) ve 9×9 ilk hamle seçenekleri. |
| Reversi | Bilinen adlı açılışlar listesinden f5 ile başlayan dik, çapraz ve paralel açılışlar: Kaplan, Gül, Bufalo, İnek, Heath, Kedi, At, Yarasa, Baca, Yılan, Stephenson, No-Kung… |

Açılışların adları oyunun döndürülmüş ya da aynalanmış halinde de tanınır: Reversi'de siyahın dört ilk hamlesi (f5, d3, c4, e6) aynı oyunun döndürülmüş halidir, Go'da açılış hangi köşede oynanırsa oynansın aynı addır. Satrançta aynı pozisyona başka bir hamle sırasıyla gelmek de sayılır. Mangala ve Dama'da yaygın olarak bilinen adlı açılışlar olmadığı için bu bölüm yok. Açılışlar her oyunun `openings.ts` dosyasındadır; testler her hattın kurallara uygun oynandığını ve adının bulunduğunu denetler.

## Dersler (bütün oyunlarda aynı)

Ana ekranda her oyunun ilk düğmesi **Dersler**. Her ders birkaç dakika sürer:
- **Adımlar:** Kısa, büyük harfli açıklamalar ve tahtada örnekler. Önemli kareler işaretlidir.
- **"Sıra sende" alıştırmaları:** Dersin istediği hamleyi tahtada oynarsın. Yanlış hamlede tahta geri döner ve bir ipucu çıkar. İki yanlıştan sonra **Çözümü göster** düğmesi belirir.
- **Ders sonu:** "Unutma" maddeleri çıkar ve ders bitti olarak kaydedilir. Ders listesinin başında kaç ders bitirdiğin görünür; ilerleme yedeğe de girer.

| Oyun | Dersler |
| --- | --- |
| Satranç | Taşların değeri · Korumasız taşlar · Çatal · Açmaz · Açılışın üç kuralı · Tek hamlede mat |
| Mangala | Taşları dağıtmak · Tekrar oynama hakkı · Çift kuralı · Boş kuyu kuralı · Taşlarını korumak · Oyunun sonu |
| Go | Nefes · Taş yakalamak · Atariden kaçmak · İki göz · Ko kuralı · Alan ve oyunun sonu |
| Dama | Taşların hareketi · Taş almak · Art arda almak · Dama olmak · Taş verip kazanmak · Birlikte durmak |
| Reversi | Taş çevirmek · Köşeler · Köşe yanındaki tehlike · Rakibe az hamle bırak · Oyun sonu |

**Seviye 2 · Taktik ve strateji** (ders listesinde 1. seviyenin altında; önce 1. seviyeyi bitirmen önerilir ama kilitli değildir):

| Oyun | Dersler |
| --- | --- |
| Satranç | Şiş · Açarak saldırı · Mat tehdidini savmak · İki kaleyle mat · Piyonu vezire çıkarmak |
| Mangala | Zincirleme tekrar oynama · Rakibe fırsat verme · Hamleleri saymak · Boş kuyu tehlikesi |
| Go | Kesmek ve bağlamak · Doğru taraftan atari · Çifte atari · Hayati nokta |
| Dama | Dama olmayı engellemek · Damayla art arda almak · Doğru alma yolu |
| Reversi | Rakibi pas geçirmek · Sessiz hamle · Sona kadar hesap |

İkinci seviyenin bazı pozisyonları bilgisayara oynatılan oyunlardan seçildi. Örneğin Reversi'deki oyun sonu dersinde en çok taş çeviren hamle kaybettirir, doğru hamle kazandırır; bunu bilgisayar sona kadar hesaplayarak doğrular.

Alıştırmaların doğru cevapları elle yazılmak yerine çoğu zaman oyunun kurallarından hesaplanır (örneğin "son taşı hazineye düşüren kuyular"). Birden fazla doğru hamle varsa hepsi kabul edilir. Dersler her oyunun `lessons.ts` dosyasındadır; testler her alıştırmanın geçerli bir doğru cevabı olduğunu denetler.

## Yol haritası (satranç)

Herkese aynı program yerine, **senin oyunlarının ayrıntılı analizinden** çıkan kişisel bir yol. Ana ekrandaki **Yol haritan** kartında sıradaki adım tek bir büyük düğmedir; kartın üstüne dokununca harita açılır. Şimdilik yalnızca satrançta var.

### Analizim
Son 20 analiz edilmiş oyunun dokuz beceride ölçülür; her birinin 0–100 arası bir puanı olur (75 ve üstü iyi, 50'nin altı zayıf). En zayıf olan en üstte durur.

| Beceri | Ne ölçülür |
| --- | --- |
| 🛡️ Taşını koru | Rakibin kazanabileceği yerde taş bıraktığın hamleler. Öğrenme modunda koç uyarınca geri aldıkların da sayılır. |
| 🎁 Bedava taşı al | Rakibin bıraktığı taşların kaçını aldığın |
| 👑 Matı bul | Bir ya da iki hamlelik matların kaçını oynadığın |
| 🏰 Mattan korun | Rakibin tek hamlelik mat tehditlerinin kaçını gördüğün |
| 🍴 Çatalı gör | Düştüğün ve yapmadığın çatallar |
| 🎯 Taktik bul | Öteki kaçan ve yenen taktikler |
| 🌱 Oyuna iyi başla | İlk 10 hamlede atları ve filleri çıkarmak, rok yapmak (5 iş) |
| 🏆 Öndeyken kazan | Kazanılmış oyunların kaçının gerçekten kazanıldığı |
| 🏁 Oyun sonunu oyna | Oyun sonunda 10 hamledeki hata |

Bir beceriye dokununca **neden olduğu** açılır: hataların arkasındaki alışkanlıklar ve sayıları ("Uzaktan gelen fil, kale, vezir", "Atın sıçraması", "Taşı saldırılan kareye koymak"…) ile kendi oyunlarından örnek pozisyonlar. İki kişi aynı puanı alsa da nedenleri farklıysa dersleri de farklı olur. ▲ ve ▼, son oyunlarının öncekilere göre nasıl değiştiğini gösterir.

### Harita
- **Sıra sana göre:** Seni en çok geri çeken beceri ilk duraktır (ne kadar zayıf, ne kadar temel, oyun başına neye mal oluyor). Harita her oyundan ve dersten sonra yeniden çizilir; çalıştığın durak bitene kadar yerinde kalır. İyi olduğun beceriler "Bunlar tamam" altındadır. Bir durağa dokunup **Buna çalış** ile sırayı kendin de değiştirebilirsin.
- **Durağın üç parçası:** **Öğren** (ders: ilk denemede en az yarısı doğru), **Pekiştir** (daha zor alıştırmalar: en az %65'i doğru), **Oyunda göster** (durağa başladıktan sonraki son 3 oyunun 2'si iyi gitmeli). Üçü de dolunca durak biter; sonraki oyunlarında yine zayıflarsan kendiliğinden geri gelir.
- **Sıradaki adım** dönüşümlüdür: ders → gerçek oyunda dene → o oyundaki hatalarını düzelt (en ağır 5 tanesi) → pekiştir → yine oyun.
- **Hiç oyunun yoksa** 10 soruluk kısa bir testle başlar; istersen testi atlayıp haritadan bir durağı seçebilirsin.

### Dersler ve görev oyunları
- **Ders:** Kendi oyunundan bir hatan soru olarak gelir; o hatanın arkasındaki alışkanlığa karşı bir kural; "hangi taş?" soruları (kareye dokunursun) ve hamle alıştırmaları; sonunda yine kendi pozisyonun. Yanlışta neden olmadığı yazar, iki yanlıştan sonra **Çözümü göster** çıkar, yanlış yaptığın alıştırma sonda bir kez daha gelir. Zorluk son dersin nasıl geçtiğine göre değişir. Yarım bırakılan ders ya da test 3 gün içinde kaldığı sorudan devam eder; çok hatalı biten ders yeni sorularla tekrarlanır.
- **Görev oyunu:** Sana uygun botla, tek bir şeye dikkat ederek oynarsın ("Taş bırakma!"). **Öndeyken kazan** görevi kendi oyunundan, kazancın kaçtığı yerden birkaç hamle önce başlar; **Oyun sonunu oyna** görevi hazır bir oyun sonundan. Oyun bitince görevin olup olmadığı yazar.

### Sana özel bulmacalar: iki botun oyunu
- **Nasıl bulunur:** Senin oyunlarından alınan pozisyonlardan iki bot birbirine karşı oynar. Her pozisyona bakılır; sıradaki üç durağında işe yarayacak olanlar seçilir ve motorla doğrulanır. Açık ve tek bir cevabı olmayan soru atılır. Derslerde önce bunlar, özellikle senin alışkanlığını gösterenler kullanılır.
- **Kendiliğinden:** Uygulama açıkken, motor boşta kaldıkça. Bilgisayarda yol haritasının yanında botların oyunu canlı görünür. Telefonda ekrana 6 saniye dokunmayınca başlar, dokununca durur. Oyunun, analizin ve bulmaca kontrolün hep önce gelir; pil %20'nin altındaysa ve şarjda değilse beklenir.
- **Uygulama kapalıyken hazırlanamaz:** Tarayıcılar kapalı bir web uygulamasının motor çalıştırmasına izin vermez; başka bir uygulamaya geçince de telefon bir süre sonra durdurur. O yüzden uygulama denetlenmiş yaklaşık 700 hazır alıştırmayla gelir ve ders her zaman açılır.
- **Hazır alıştırmalar** da aynı yolla üretildi (bkz. `scripts/make-exercises/run.mjs`): `collect` iki botu oynatıp toplar, `write` hepsini daha derin bir aramayla denetleyip `src/games/chess/training/pool.ts` dosyasına yazar.

Derslerin, biten durakların ve testin sonucu yedeğe ve Google eşitlemesine girer; hazırlanan alıştırmalar her cihazda ayrıdır.

## Bulmacalar (bütün oyunlarda aynı)

- **Kendiliğinden oluşur ve kaydolur:** Bir oyun bittiği anda analizi arka planda başlar. Oyun bitti ekranında ilerleme görünür, sonunda kısaca ne çıktığı yazar ("✓ Analiz hazır · +12 puan · 2 yeni bulmaca"). Sayfadan çıksan da analiz sürer. Uygulama kapalıyken biten ya da hiç analiz edilmemiş oyunlar, ana ekran açılınca sırayla analiz edilir.
- **Üç bölüm:** Bulmacalar hatanın yapıldığı yere göre **Oyun başı**, **Oyun ortası** ve **Oyun sonu** diye ayrılır. Bölümler her oyunda o oyuna uygun şekilde belirlenir:

  | Oyun | Oyun başı | Oyun sonu |
  | --- | --- | --- |
  | Satranç | İlk 10 hamle | Piyonlar ve şahlar dışında 6 taş ya da daha az kaldığında |
  | Mangala | İlk hamleler | Kuyularda 16 taş ya da daha az kaldığında |
  | Go | 14 taşa kadar | 44 taş olunca ya da boş alan kalmayınca |
  | Dama | 28 taş ve üstü | 12 taş ve altı |
  | Reversi | 20 taşa kadar | 16 boş kare ve altı |

- **Bulmaca sayfası:** **Başla** ile bugünün bulmacalarını karışık sırayla çözersin; tekrar zamanı gelenler 10 taneden azsa bankandan seçilen bulmacalarla 10'a tamamlanır. İstersen bir bölüm seçip yalnızca onu çözebilirsin. Alttaki **Kutu 1-5** sayıları tekrar kutularında kaç bulmacan olduğunu gösterir. Bugün tekrarı olmayan bir bölümü seçersen, en yakında tekrarı gelecek bulmacalardan başlanır.
- **Çözerken:** Bulmaca yalnızca pozisyonu gösterir ("Beyaz oynar: en iyi hamleyi bul"); oyunda ne oynadığın söylenmez. İstediğin kadar deneyebilirsin: yanlışta tahta geri gelir, **3. yanlıştan sonra ipucu** çıkar. **Çözümü göster** her zaman var.
- **Hangi cevaplar kabul edilir:** Yalnızca motorun önerisi değil, **aynı işi gören her iyi hamle**. Senin hamlen ile en iyi hamle motor tarafından aynı şekilde incelenir ve kazanma şansı en iyi hamleden 5 puandan az düşükse (analizin "İyi" dediği hamleler) kabul edilir. Neredeyse aynıysa "en iyisi kadar iyi", biraz gerideyse "iyi; motorun önerisi biraz daha iyiydi" yazar.
- **Yanlış denemede neden olmadığı yazar** (cevabı söylemeden): oyundaki hatanı tekrar oynadıysan bunu söyler; hamlen fena değilse "fena değil ama daha iyisi var" der; değilse analizdeki gibi açıklar, örneğin "filini korumasız bıraktın, rakip onu bedavaya alabilir (♔xf7)" ya da "rakip şimdi ♘xf3+ oynayabilir: atı alıyor ve şah çekiyor".
- **Bitince:** Üç şey yazar: oyundaki hamlenin neden kötü olduğu, doğru hamlenin ne işe yaradığı (göze çarpan bir şey yapmıyorsa neyi engellediği: "Oyundaki hamlenden sonra rakip ♕g5 oynayabiliyordu: … ♘xd4 buna izin vermiyor.") ve doğru hamleyle kazanma şansının ne kadar korunduğu ("%88 kalıyordu; oyundaki hamlenle %41'e düştü"; satrançta puanla: "puan +1.20 olacaktı; oyundaki hamlenle −0.80 oldu").
- Tekrar düzeni aynı: ilk denemede doğru çözdükçe bulmaca üst kutuya çıkar (1, 3, 7, 14, 30 gün); yanlış denemeyle çözülen ya da çözümü gösterilen bulmaca ertesi gün döner.
- Kayıtların **kalıcı olması için uygulamayı kur** ve oyunlarını orada oyna (bkz. "Uygulama olarak kurmak"). Arada bir **💾 Verilerin → Yedekle** ile yedek almayı da unutma.

## Ana ekran
Ana ekran her pencere boyutunda (telefon dahil) tek ekrana sığar, aşağı yukarı kaydırma gerekmez. Çok küçük ekranda ya da telefon yan tutulunca yalnızca oyuncu özeti kendi kutusunda kayar. Diğer sayfalar da büyütülmüş ekranda yana taşmaz: dar ekranda geri düğmesi yalnızca ← olur, uzun başlıklar "…" ile kısalır. Üstte oyun sekmeleri, solda büyük yeşil **Oyna** düğmesi ve altında **Dersler**, **Analiz**, **Bulmaca** düğmeleri, sağda **oyuncu özeti** vardır (telefonda özet düğmelerin altındadır ve kısadır). Satrançta bunların üstünde **Yol haritan** kartı vardır: durakların ve sıradaki adım.

**Oyuncu özeti** (seçili oyun için):
- **Düzeyin:** Düzenli olarak yenebildiğin en güçlü bot (bkz. "Düzeyler") ve bir sonrakine doğru dolan çubuk. Dokununca bütün düzeyler, senin yerin ve bir sonraki düzey için kaç galibiyet gerektiği açılır.
- **Sana uygun bot:** Aynı seviyede son 3 oyunun 2'sini kazandıysan bir üst seviye, 2'sini kaybettiysen bir alt seviye, yoksa aynı seviye önerilir. Oyna ekranında bu seviyenin yanında ★ görünür.
- **10 hamlede hata:** Son 10 analiz edilmiş oyunda oyun başı, ortası ve sonunda 10 hamlede kaç hata ve büyük hata yaptığın; en zor aşama turuncu gösterilir. Satrançta telefonda yer kalmadığı için **Yol haritan → Analizim** sayfasındadır.
- Her oyunun ayrıntısı **Analiz**'dedir. **Verilerin** (yedekleme) ve **Uygulamayı kur** alttaki küçük düğmelerle açılan pencerelerdedir.

**Hız:** Özet, bütün oyunların analizinden hesaplanır; bu, bir oyunun analizi bitince bir kez yapılır ve saklanır. Ana ekran açılırken saklanan özet kullanılır, yeni bir oyun gelmedikçe baştan hesaplanmaz. Google eşitlemesi de yalnızca uygulama açılınca ve her kayıttan sonra yapılır, ana ekrana her dönüşte yapılmaz.

**Oyunlar arasında geçiş:** Bilgisayarda **← →** ok tuşları oyunu değiştirir (sondan başa döner), **Enter** seçili oyunu açar; telefonda ekranı sağa ya da sola kaydırmak yeter. İçerik yerinde kalır, yalnızca renkler yumuşakça değişir.

**Her oyunun rengi:** Satranç yeşil, Mangala toprak sarısı, Go çelik mavisi, Dama sakin mor, Reversi koyu turkuaz; hepsi göz yormayan koyu tonlardır. Oyun değişince düğmeler, kartlar ve arkadaki hafif ışık yumuşakça o oyunun rengine geçer; oyunun Oyna, Analiz, Ders ve Bulmaca sayfaları da aynı renktedir. Doğru/yanlış renkleri (yeşil iyi, sarı-turuncu-kırmızı hata) her oyunda aynıdır.

## Puanlar

Asıl puan oyunu kazanmaktan ya da kaybetmekten gelir. Hamlelerden yalnızca en iyi ve özel hamleler puan getirir, hatalar puan götürür; sıradan iyi hamleler (✓, ✓✓) puan getirmez, böylece kolay bir oyun sonunu uzatarak puan toplanamaz. Puan her oyun için ayrıdır, sıfırın altına düşmez ve kayıtlı oyunlardan her seferinde yeniden hesaplanır (yedekten geri yüklenince de aynı çıkar).

| Hamle | Puan |
| --- | --- |
| !! Parlak | +5 |
| ! Harika | +3 |
| ★ En iyi, 📖 Kitap | +1 |
| ✓✓ Çok iyi, ✓ İyi, □ Zorunlu | 0 |
| ?! Yanlışlık | −1 |
| ? Hata | −3 |
| ?? Büyük hata | −5 |

Bilgisayara karşı sonuç: kazanmak **seviye × 10**, berabere **seviye × 4**, kaybetmek **−(9 − seviye) × 6** puan. Güçlü bota kaybetmek az, zayıf bota kaybetmek çok götürür; güçlü botu yenmek çok getirir. Dışarıdan eklenen oyunlarda yalnızca hamle puanı sayılır. Hamle puanı oyun analiz edilince eklenir.

### Düzeyler

Düzeyin, puana göre değil **hangi botları yenebildiğine** göre belirlenir (puan çok oynadıkça birikir; o yüzden düzeyi ölçmez):

- **Çıkmak:** Bir düzeye çıkmak için o düzeyin botunu **son 5 oyunun en az 3'ünde** yenmelisin. Daha güçlü bir botu böyle yenersen doğrudan onun düzeyine çıkarsın.
- **İnmek:** Kendi düzeyindeki ya da daha kolay botlara **art arda 3 kez** kaybedersen bir düzey inersin. Daha güçlü botlara kaybetmek düzeyini düşürmez; beraberlik ya da galibiyet kayıp serisini bozar.
- Başta bir düzeyin yoktur; ilk düzeyin, bir botu son 5 oyunun 3'ünde yendiğinde gelir. Yalnızca bilgisayara karşı oynadığın oyunlar sayılır; eski oyunların da hesaba katılır.

Ana ekrandaki **Düzeyin** kutusu düzeyini gösterir; kutuya ya da ⭐ puana dokununca bütün düzeyler açılır, sıradaki düzeyin yanında kaç galibiyetin olduğu yazar ("2 / 3 galibiyet"). Oyun bitince bir üst düzeye çıktıysan ya da indiysen bunu oyun ekranı söyler.

**Puan** ise ne kadar oynadığını ve iyi hamlelerini gösterir; düzeyi belirlemez. **Sana uygun bot** son sonuçlarına bakar (aynı seviyede 3 oyunun 2'sini kazanınca bir üst seviye önerilir), yani hangi botla oynaman gerektiğini söyler.

Puan ana ekrandaki özette, oyun bitti ekranında ve analizin Özet bölümünde görünür.

## Botlar ve eğitimleri

Her oyunda 8 ayrı bot vardır: Çok kolay, Kolay, Kolay+, Orta, Orta+, Zor, Çok zor, Usta. Her bot üç ayarla tanımlanır: **ne kadar ileriyi düşündüğü** (arama derinliği; Go'da oynattığı rastgele oyun sayısı), **iyi hamleler arasından ne kadar gevşek seçtiği** (biraz daha zayıf bir hamleyi de seçebilmesi) ve **dikkatsizlik payı** (arada bir rastgele hamle). Zayıf botlar insan gibi hata yapar; düzey yükseldikçe hataları azalır. Usta hep en iyi bulduğu hamleyi oynar.

Bu ayarlar elle tahmin edilmedi, **eğitimle bulundu**:

1. Her oyun için çok zayıftan tam güce 11 botluk bir **eğitim merdiveni** kuruldu.
2. Merdivendeki botlar birbirleriyle binlerce maç oynadı (her açılış iki renkle de oynanır, ilk hamleler rastgele seçilir ki maçlar birbirini tekrar etmesin). Sonuçlardan her botun gücü Elo puanıyla ölçüldü.
3. 8 düzey merdivene yerleştirildi: 1. düzey en zayıf bot, 8. düzey en güçlüsü (Usta). Aradakiler, düzeyler arası fark yukarı çıktıkça biraz büyüyecek şekilde (her adım bir öncekinden %15 büyük) yerleşti. İki bot arasına düşen bir düzeyin ayarları ikisinin arasındadır (örneğin "hamlelerin %40'ında bir adım daha derin düşün").
4. Sonra komşu düzeyler birbirleriyle oynatıldı ve farklar plana uyana kadar ayarlar birkaç tur kaydırıldı. Bir tur farkları plandan uzaklaştırırsa eski ayarlar kalır.

**Sonuçlar** (28 Kasım 2026 eğitimi). Her hücre, bir düzeyin bir alttaki düzeye karşı aldığı puandır (galibiyet 1, beraberlik yarım puan): %50 eşit güç demek, %75 dört oyundan aşağı yukarı üçünü kazanmak.

| Oyun | 2. – 1. | 3. – 2. | 4. – 3. | 5. – 4. | 6. – 5. | 7. – 6. | 8. – 7. | Eşleşme başına oyun |
|---|---|---|---|---|---|---|---|---|
| Satranç | %74 | %79 | %85 | %92 | %92 | %92 | %92 | 120 |
| Mangala | %60 | %62 | %64 | %64 | %68 | %70 | %75 | 400 |
| Go (9×9) | %60 | %90 | %85 | %80 | %80 | %90 | %95 | 20 |
| Reversi | %81 | %80 | %78 | %88 | %83 | %81 | %81 | 40 |
| Dama | %73 | %73 | %85 | %89 | %80 | %84 | %91 | 40 |

Mangala'nın düzeyleri en düzgün aralıklı olanlar. Satrançta 4. düzeyden sonra her düzey bir alttakini neredeyse hep yener: satranç motoru çok güçlü olduğu için 8 düzey çok geniş bir aralığı kaplar. Go'nun oyunları yavaş olduğu için eşleşme başına yalnızca 20 oyun oynandı; Go'nun sayıları kabadır.

Eğitilen ayarlar her oyunun `bots.trained.ts` dosyasındadır; ölçüm sonuçları `scripts/train-bots/results/` klasöründe. Telefonlar bu bilgisayardan yaklaşık 3 kat yavaş olduğu için, süre sınırı olan botlar eğitimde telefondaki kadar derin düşünecek şekilde ölçüldü.

Botları yeniden eğitmek için (oyun: `mangala`, `reversi`, `dama`, `go`, `chess`):

```powershell
node scripts/train-bots/run.mjs mangala train 400
```

```powershell
node scripts/train-bots/run.mjs mangala verify 400
```

```powershell
node scripts/train-bots/run.mjs mangala refine 400
```

Sondaki sayı, eşleşme başına oyun sayısıdır. Mangala birkaç dakikada biter; satranç, Reversi ve Dama bir iki saat sürer, Go birkaç saat.

## Sesler

Taş oynarken kısa bir tok ses, taş alınca çift ses, düğmelerde hafif bir tık, doğru cevapta ve kazanınca yumuşak bir zil, yanlışta ve kaybedince alçak bir ses çalar. Sesler cihazda üretilir (ses dosyası yoktur). Sağ üstteki **🔊** düğmesi sesi açıp kapatır; seçim hatırlanır.

**Tam ekran:** Ana ekranın ve her sayfanın sağ üstündeki ⛶ düğmesi uygulamayı tam ekran yapar; aynı düğme ya da Esc tuşu tam ekrandan çıkarır. Uygulamayı tam ekranda bırakıp kapattıysan, bir sonraki açılışta ilk dokunuşta ya da tuşa basışta yine tam ekrana geçer (tarayıcılar tam ekrana ancak bir dokunuştan sonra izin verir). Edge'in kendi tam ekranı için F11 de kullanılabilir.

Bulmaca düğmesinde o gün seni bekleyen bulmaca sayısı görünür.

## Nasıl çalışır (kısaca)

- **Sınıflandırma** ham puan farkına değil, **kazanma şansındaki düşüşe** göre yapılır. Düşüş 5 puan ve üstü **Yanlışlık**, 10 ve üstü **Hata**, 20 ve üstü **Büyük hata** sayılır; 0,5 puanın altı **En iyi**, 2 puanın altı **Çok iyi**, geri kalanı **İyi**. **Harika** için en iyi hamle ile ikinci en iyi hamle arasında en az 15 puan olmalı; **Parlak** için hamle taş vermeli (satrançta karşı tarafın alıp en az 2 piyon değerinde kazanabileceği bir taş: hamle yapılan taş ya da hamlenin korumasız bıraktığı başka bir taş) ve oyun zaten tamamen kazanılmış olmamalı. Böylece zaten kazandığın bir oyunda "daha hızlı kazanabilirdin" diye ceza yemezsin. Zorla kazanılan/kaybedilen durumlar %100 / %0 sayılır. Eşikler `src/core/classify.ts` dosyasında, bütün oyunlar için ortaktır. Hamlelerin ne yaptığını her oyunun `describe.ts` dosyası söyler. Satrançta bu, alışlar ve şahlar dışında **tehditleri** de kapsar ("♕xf7# ile mat tehdit ediyor", "atı almakla tehdit ediyor", açarak saldırılar) ve taş verilen hamlede neyin verildiğini söyler ("Fili feda ediyor: …"). Hatalarda rakibin cevabının ne yaptığı ("Rakip şimdi ♘g5 oynayabilir: piyonu almakla tehdit ediyor") ve daha iyi hamlenin ne işe yaradığı ("Daha iyisi ♘xd4 idi: atı alıyor") da yazılır. Özette **Parlak** ve **Harika** satırları her zaman görünür.
- **Kazanma şansı:** Sınıflandırma ve doğruluk her oyunda kazanma şansıyla hesaplanır; satrançta ekranda yine de motorun puanı gösterilir. Satrançta motor puanından (Lichess'in eğrisi), Mangala'da hazineler arasındaki taş farkından (5 taş önde ≈ %73), Go'da beklenen alan farkından (8 alan önde ≈ %73), Dama'da taş farkından (1 taş önde ≈ %65, bir dama önde ≈ %86), Reversi'de pozisyon değerlendirmesinden (bir köşe önde ≈ %62) hesaplanır.
- **Satranç motoru:** Stockfish 19'un tek çekirdekli "lite" WASM sürümü, Web Worker içinde.
- **Mangala motoru:** Uygulamaya özel yazıldı: alfa-beta araması, derinleşen arama ve daha önce hesaplanan pozisyonları hatırlama. Tekrar oynama kuralını hesaba katar (aynı oyuncu tekrar oynadığında puanı ters çevirmez). 14 hamle derinliğe bir saniyenin altında iner ve Web Worker içinde çalışır.
- **Go motoru:** Uygulamaya özel yazıldı: Monte Carlo ağaç araması (RAVE ile). Her pozisyondan binlerce rastgele oyunu sonuna kadar oynayıp en çok kazandıran hamleyi seçer; rastgele oyunlar bile basit kurallara uyar (atarideki grubu kurtar, yakalanabilecek taşı al, kendi gözünü doldurma). Seviyeler düşünülen oyun sayısıyla ayrılır (1. seviye 150, 8. seviye 30.000 oyun); 8. seviye bilgisayarda hamle başına 1,5-2 saniye düşünür. Analizde pozisyon başına 10.000 oyun oynanır ve aynı pozisyon hep aynı sonucu verir.
- **Go'da adil karşılaştırma:** Bu tür arama, sırası gelen taraf için biraz iyimserdir (9×9'da 2-4 alan). Bu yüzden Go analizinde senin hamlen motorun önerisiyle aynı şekilde ölçülür: en iyi hamleden sonraki pozisyon da ayrıca incelenir. Böylece iyi hamleler yanlışlıkla "hata" sayılmaz. Bulmaca cevapları da aynı yolla kontrol edilir.
- **Go'da ölü taş ve sayım:** Ölü taşlar, tahtanın şekli (iki göz için yeri olmayan ve rakip tarafından çevrilmiş gruplar) ile rastgele oyunların sonunda taşın kime kaldığı birlikte değerlendirilerek tahmin edilir. Karışık pozisyonlarda yanılabilir; bu yüzden oyun sonunda dokunarak düzeltilebilir.
- **Dama ve Reversi motorları:** İkisi de uygulamaya özel yazılmış ortak bir alfa-beta aramasını kullanır (derinleşen arama, daha önce hesaplanan pozisyonları hatırlama, PVS). Dama'da alma zorunlu olduğu için alma sürerken arama derinlik sınırında durmaz; Reversi'de oyun sonu yaklaşınca arama son hamleye kadar iner ve sonuç kesinleşir. En güçlü seviyelerde düşünme süresi sınırlıdır (Dama 3,5 sn, Reversi 3 sn).
- **Yol haritası:** Her oyunun analizinden dokuz becerinin sinyalleri (fırsat, kaçırma, alışkanlık, bedel) bir kez hesaplanıp saklanır (`games/chess/training/signals.ts`); profil ve harita bunlardan her seferinde yeniden kurulur (`core/training/profile.ts`, `roadmap.ts`). Botların oyunu ayrı bir Web Worker'da yürür, aramaları analiz motoruna sayfa üzerinden sorar; böylece sen oynarken ya da analiz sürerken bekletilir.
- **Taş bırakma / kaptırma tespitleri** gerçek kurallarla hesaplanır. Koç uyarıları yalnızca daha güvenli bir hamle varsa çıkar; kurtarılamayan bir durum için her hamlede seni rahatsız etmez.

## Google ile eşitleme (farklı cihazlar)

Ana ekranın altındaki **☁️ Eşitle** düğmesi oyunlarını, bulmacalarını ve derslerini Google hesabınla eşitler. Kayıtlar senin Google Drive'ında, yalnızca bu uygulamanın görebildiği gizli bir klasörde tek bir dosya olarak durur; başka hiçbir yere gitmez ve Drive'ındaki diğer dosyalarına dokunulmaz.

- **Eşitle:** Önce Drive'daki kayıtlar bu cihaza eklenir, sonra bu cihazın kayıtları Drive'a yazılır. Hiçbir şey silinmez; aynı oyun iki kez eklenmez, bir oyunun hangi cihazdaki analizi daha yeniyse o kalır, bitirilen dersler birleşir.
- **Otomatik kayıt:** Bir kez bağlandıktan sonra her oyun (analiziyle birlikte), her bulmaca ve her ders bitince kayıtlar birkaç saniye içinde kendiliğinden Drive'a yazılır; arka arkaya çözülen bulmacalar tek seferde kaydedilir. Son kaydın ne zaman yapıldığı **☁️ Eşitle** penceresinde yazar.
- **Uygulama açılınca:** Diğer cihazlarda kaydedilenler kendiliğinden gelir. Google bağlantısı yaklaşık bir saat geçerlidir; süresi dolmuşsa uygulama açılırken bir anlığına Google'ın sayfasına uğrar, hiçbir şey sormadan yeni bağlantıyı alıp geri döner. Google bunu kendisi yapamazsa (örneğin Google hesabından çıkış yapılmışsa) **☁️ Eşitle** düğmesinde kırmızı **!** çıkar: bir kez **Şimdi eşitle**'ye basman yeter.
- **Bağlantıyı kes:** Bu cihazda hesabı unutur; Drive'daki kayıtlar durur.

Telefondan da kullanabilmek için uygulamanın internette olması gerekir (bilgisayardaki `localhost` adresine telefon ulaşamaz). Bunun için ücretsiz GitHub Pages kullanılır. Kurulum bir kez yapılır:

### 1. Uygulamayı internete koymak (GitHub Pages)
1. https://github.com adresinde bir hesap aç (varsa gerek yok).
2. **New repository** ile `akil-oyunlari` adında, **Public** ve boş (README eklemeden) bir depo oluştur. (Ücretsiz hesaplarda Pages yalnızca herkese açık depolarda çalışır: kod herkese açık olur, ama oyunların ve kayıtların kodda değil, cihazında ve Drive'ındadır.)
3. Deponun **Settings → Pages** bölümünde **Source** olarak **GitHub Actions**'ı seç.
4. Kodu depoya gönder (git ilk seferde tarayıcıda GitHub girişi ister). Her gönderimde `.github/workflows/yayinla.yml` testleri çalıştırır, uygulamayı hazırlar ve yayınlar. Adres: `https://KULLANICI-ADIN.github.io/akil-oyunlari/`.

### 2. Google girişini açmak (Google Cloud)
1. https://console.cloud.google.com adresine Gmail hesabınla gir ve yeni bir proje oluştur (örneğin "Akil Oyunlari").
2. **APIs & Services → Library** bölümünde **Google Drive API**'yi bul ve **Enable** de.
3. **Google Auth Platform** (ya da **OAuth consent screen**) bölümünde: uygulama adı "Akıl Oyunları Koçu", destek e-postası olarak kendi adresin, **Audience: External**, yayın durumu **Testing**. **Test users** listesine uygulamayı kullanacağın Gmail adreslerini ekle.
4. **Clients → Create client → Web application** seç. **Authorized JavaScript origins** kısmına şunları ekle: `https://KULLANICI-ADIN.github.io`, `http://localhost:4173`, `http://localhost:5173`. **Authorized redirect URIs** kısmına da uygulamanın adreslerini sonlarındaki `/` ile ekle: `https://KULLANICI-ADIN.github.io/akil-oyunlari/`, `http://localhost:4173/`, `http://localhost:5173/` (Google girişten sonra seni bu adreslere geri gönderir). Oluştur ve **Client ID**'yi kopyala (`….apps.googleusercontent.com` ile biter; gizli değildir).
5. Client ID'yi `src/config.ts` dosyasındaki `GOOGLE_CLIENT_ID` değerine yaz ve kodu tekrar gönder.

Giriş ayrı bir pencerede değil, uygulamanın kendi sayfasında yapılır: **Google ile bağlan**'a basınca Google'ın sayfası açılır, hesabını seçip izin verince uygulamaya geri dönülür ve eşitleme kendiliğinden yapılır. (Ayrı pencereli giriş telefonlarda ve kurulu uygulamada siyah ekranda kalabiliyordu.) Google'ın izin sayfasında Drive için bir kutu çıkarsa işaretle; işaretlenmezse uygulama bunu söyler.

İlk bağlanışta Google "Bu uygulama doğrulanmadı" diyebilir: uygulama senin kendi test uygulaman olduğu için **Devam**'a basman yeterli. Google, uygulamadan yalnızca Drive'daki kendi gizli klasörünü ve e-posta adresini görme izni ister.

## Verilerin nerede?

Oyunlar, analizler, bulmacalar ve ayarlar tarayıcının **IndexedDB** deposunda, senin cihazında saklanır; Google ile eşitlemeyi açarsan bir kopyası da kendi Drive'ında durur. Tarayıcı verilerini (site verilerini) silersen bunlar da silinir. Farklı tarayıcı ya da cihazların verileri birbirinden ayrıdır; kurulan uygulamanın verileri de tarayıcıdakinden ayrıdır.

**Yedek:** Ana ekrandaki **💾 Verilerin** penceresinde **Yedekle** düğmesi her şeyi tek bir `.json` dosyasına indirir; **Yedeği yükle** bu dosyayı başka bir tarayıcıya, cihaza ya da kurulan uygulamaya ekler. Yükleme buradaki hiçbir şeyi silmez: aynı oyunlar iki kez eklenmez, bir bulmaca iki yerde de varsa en son çalışılan hâli kalır, burada zaten olan ayarlar değişmez. Arada bir yedek almak, tarayıcı verileri silinirse her şeyi geri getirmenin tek yoludur. Uygulamanın satranç-only eski sürümünden kalan veriler ilk açılışta otomatik olarak yeni biçime taşınır.

## Sorun giderme

| Sorun | Çözüm |
| --- | --- |
| "Uygulamayı Başlat" açılıp hemen kapanıyor ya da "Node.js bulunamadı" diyor | https://nodejs.org adresinden Node.js LTS sürümünü kur, sonra tekrar çift tıkla. |
| Başlatıcı "4173 numaralı port kullanımda" diyor | Başka bir pencerede uygulama zaten çalışıyor olabilir: o pencereyi kapatıp tekrar dene. |
| PowerShell'de `npm` "running scripts is disabled" hatası veriyor | `npm` yerine `npm.cmd` yaz (örneğin `npm.cmd run app`). |
| "Uygulamayı yükle" simgesi çıkmıyor | Adresin **http://localhost:4173** olduğundan emin ol (`npm.cmd run app` ile açılan). Geliştirme adresi 5173 kurulmaz. Menüden yüklemeyi dene: Edge'de ⋯ → Uygulamalar. |
| Kurulan uygulama eski görünüyor | `npm.cmd run app` çalıştır, uygulamayı aç, kapatıp bir kez daha aç. |
| "Satranç motoru yüklenemedi" | `npm install` komutunu tekrar çalıştır (motor dosyaları yeniden kopyalanır), sonra sayfayı yenile. |
| Chess.com oyunları gelmiyor | Kullanıcı adını kontrol et. Bağlantı hatası alırsan oyunu PGN olarak yapıştır. |
| Kodu değiştirdikten sonra sayfa boş ya da eski görünüyor | `npm run dev`'i `Ctrl + C` ile durdurup yeniden başlat ve sayfayı yenile. |
| Analiz telefonda yavaş | Normal; telefonlar bilgisayardan birkaç kat yavaştır. Analiz sırasında sayfada kal. Uzun bir 9×9 Go oyununun analizi bilgisayarda yaklaşık 40 saniye sürer. |
| SGF dosyası eklenmiyor | Şimdilik yalnızca 9×9 Go oyunları desteklenir. Hata mesajı hangi hamlenin okunamadığını söyler. |

## Proje yapısı

```
src/
  core/               oyundan bağımsız kısımlar
    types.ts          her oyunun uyguladığı ortak "oyun modülü" arayüzü
    classify.ts       İyi / Yanlışlık / Hata / Büyük hata eşikleri
    humanize.ts       kolay seviyelerin "insan gibi" hamle seçimi
    alphabeta.ts      Dama ve Reversi'nin ortak alfa-beta araması
    workerEngine.ts   aramayı Web Worker'da çalıştıran ortak motor sarmalayıcısı
    analysis/         genel analiz döngüsü ve oyun özeti
    puzzles/          bulmaca üretimi, Leitner tekrarı, cevap kontrolü
    stats/            ana ekrandaki ilerleme özeti
    training/         yol haritası: oyuncu profili, durakların sırası, ders kurma, botların
                      oyunundan alıştırma çıkarma ve boş zamanda hazırlama
  games/
    registry.ts       oyun listesi (ana ekran sekmeleri)
    chess/            satranç modülü: Stockfish, taş bırakma ve taktik tespitleri,
                      açıklamalar, PGN ve Chess.com içe aktarma, tahta;
                      training/: dokuz beceri, alışkanlıklar, alıştırma bulma ve hazır alıştırmalar
    mangala/          Mangala modülü: kurallar, arama motoru ve Web Worker'ı, seviyeler,
                      açıklamalar, bulmaca ipuçları, koç, tahta
    go/               Go modülü: kurallar ve sayım, hızlı tahta ve Monte Carlo araması,
                      Web Worker, seviyeler, SGF okuma/yazma ve içe aktarma, açıklamalar,
                      bulmaca ipuçları, koç, SVG tahta
    dama/             Dama modülü: kurallar (uçan dama, en çok alma), motor ve Web Worker,
                      seviyeler, açıklamalar, bulmaca ipuçları, koç, SVG tahta
    reversi/          Reversi modülü: kurallar, motor ve Web Worker, seviyeler,
                      açıklamalar, koç ve bulmaca ipuçları, SVG tahta
  db/                 IndexedDB katmanı, eski verilerin otomatik taşınması, yedekleme
  pages/              Ana ekran, Yol haritası, Çalışma, Oyna, Analiz, Bulmaca (seçili oyunun modülünü kullanır)
  components/         hamle listesi, analiz ekranı, oyun listesi gibi ortak parçalar
scripts/copy-stockfish.mjs   Stockfish dosyalarını public/ klasörüne kopyalar
src/games/<oyun>/lessons.ts  o oyunun 1. seviye dersleri, lessons2.ts 2. seviye dersleri
                             (src/pages/Lessons.tsx dersleri oynatır)
scripts/start-app.mjs        çift tıklanan başlatıcının işi: kurar, gerekirse hazırlar, başlatır, açar
Uygulamayı Başlat.cmd        çift tıklanınca uygulamayı başlatır
scripts/offline-app.ts       build sırasında uygulamanın internetsiz çalışmasını sağlayan sw.js dosyasını yazar
scripts/make-exercises/      iki botu oynatıp uygulamayla gelen hazır alıştırmaları üretir ve denetler
scripts/make-icons.mjs       uygulama simgelerini çizer (public/icons/)
public/manifest.webmanifest  uygulamanın adı, simgeleri ve renkleri (kurulum için)
```

Yeni bir oyun eklemek için `games/<oyun>/` altında `GameModule` arayüzünü (kurallar, motor, açıklamalar, koç, tahta) uygulayıp `games/registry.ts` listesine eklemek yeterli; Oyna, Analiz, Bulmaca ve ilerleme ekranları hazır gelir. Oyuna yol haritası da eklemek için modülün `training` alanına bir `TrainingKit` (beceriler, sinyaller, alıştırma bulma) vermek yeterlidir.

## Lisans notu

Satranç motoru [Stockfish.js](https://github.com/nmrugg/stockfish.js) GPL-3.0 lisanslıdır.
