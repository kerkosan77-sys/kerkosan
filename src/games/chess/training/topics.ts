import type { Topic, TopicStat } from '../../../core/training/types'

/**
 * The skills a chess player's games are measured in, and what is taught at each stop of the road
 * map. The habits (see signals.ts) are told apart so that two players who both leave pieces get
 * different lessons: one overlooks bishops from afar, the other puts pieces where a pawn takes them.
 */

const oneDecimal = (value: number) => value.toLocaleString('tr-TR', { maximumFractionDigits: 1 })

/** "oyun başına 1,8 taş" (how often it goes wrong per game). */
const perGame = (what: string) => (stat: TopicStat) => `oyun başına ${oneDecimal(stat.perGame)} ${what}`
/** "5 / 9 fırsat" (how many of the chances were used). */
const used = (what: string) => (stat: TopicStat) => `${stat.chances - stat.missed} / ${stat.chances} ${what}`

const LINE_RULE = 'Fil, kale ve vezir uzaktan vurur: uzun çizgileri tahtanın sonuna kadar izle.'

export const CHESS_TOPICS: Topic[] = [
  {
    id: 'guard',
    icon: '🛡️',
    title: 'Taşını koru',
    weight: 1,
    measure: { kind: 'rate', per: 30, scale: 1.5, enough: 50 },
    figure: perGame('taş'),
    mission: 'Taş bırakma!',
    slip: (count) => `${count} taş bıraktın`,
    lesson: 'hanging',
    rule: 'Her hamleden önce bak: rakip hangi taşına vuruyor?',
    habits: {
      koydu: { label: 'Taşı saldırılan kareye koymak', rule: 'Taşını koymadan önce sor: bu kareye kim vuruyor?' },
      gormedi: { label: 'Rakibin tehdidini görmemek', rule: 'Rakip oynayınca önce sor: şimdi neyime saldırıyor?' },
      acti: { label: 'Koruyan taşı çekmek', rule: 'Oynatacağın taş başka bir taşını koruyor olabilir: önce ona bak.' },
      acildi: { label: 'Rakibe yol açmak', rule: 'Taşın çekilince arkasındaki çizgi açılır: o çizgide kim var?' },
      uzak: { label: 'Uzaktan gelen fil, kale, vezir', rule: LINE_RULE },
      at: { label: 'Atın sıçraması', rule: 'Rakip atın sıçrayabileceği karelere bak: orada taşın var mı?' },
      piyon: { label: 'Piyonun çaprazı', rule: 'Piyon çapraz alır: taşını piyonun çaprazına koyma.' },
      yakin: { label: 'Yandaki saldırıyı görmemek', rule: 'Hamleden sonra taşının çevresindeki karelere bak: yanında kim var?' },
      ucuz: { label: 'Ucuz taşa pahalı taş vermek', rule: 'Koruma yetmez: ucuz bir taş pahalı taşını alırsa kaybedersin.' },
    },
  },
  {
    id: 'take',
    icon: '🎁',
    title: 'Bedava taşı al',
    weight: 0.95,
    measure: { kind: 'ratio', enough: 4, strict: 1.6 },
    figure: used('fırsat'),
    mission: 'Bedava taşları al!',
    slip: (count) => `${count} bedava taş kaldı`,
    lesson: 'hanging',
    rule: 'Hamleni seçmeden önce bak: rakibin hangi taşı korumasız?',
    habits: {
      uzak: { label: 'Uzaktaki bedava taş', rule: 'Filinin, kalenin ve vezirinin yolunu tahtanın sonuna kadar izle.' },
      at: { label: 'Atla alınacak taş', rule: 'Atının sıçrayabileceği her kareye bak: orada rakip taş var mı?' },
      piyon: { label: 'Piyonla alınacak taş', rule: 'Piyonlarının çaprazına bak: orada alınacak taş var mı?' },
      yakin: { label: 'Yandaki bedava taş', rule: 'Önce taşlarının hemen yanındaki rakip taşlara bak: korunuyorlar mı?' },
    },
  },
  {
    id: 'mate',
    icon: '👑',
    title: 'Matı bul',
    weight: 0.9,
    measure: { kind: 'ratio', enough: 3 },
    figure: used('mat'),
    mission: 'Matı kaçırma!',
    slip: (count) => `${count} mat kaçtı`,
    lesson: 'mate',
    rule: 'Önce şah çeken hamlelere bak: rakibin şahı kaçabiliyor mu?',
    habits: {
      arka: { label: 'Son sıra matı', rule: 'Şah son sırada ve önü kapalıysa kale ya da vezirle o sıraya in.' },
      vezir: { label: 'Vezirle mat', rule: 'Vezirini şahın yanına, başka bir taşının koruduğu kareye koy.' },
      kale: { label: 'Kaleyle mat', rule: 'Kale bir sırayı keser: şahın öteki kareleri de kapalı mı, bak.' },
      at: { label: 'Atla mat', rule: 'Şah kendi taşlarının arasında sıkışmışsa at hamlelerine bak.' },
      fil: { label: 'Fille mat', rule: 'Fil uzaktan şah çeker: şahın kaçacağı kareleri başka taşların tutuyor mu?' },
      piyon: { label: 'Piyonla mat', rule: 'Piyon da şah çeker: çaprazındaki şahın kaçacak yeri var mı?' },
    },
  },
  {
    id: 'mateguard',
    icon: '🏰',
    title: 'Mattan korun',
    weight: 0.95,
    measure: { kind: 'ratio', enough: 3 },
    figure: used('tehdit'),
    mission: 'Mat tehdidini gör!',
    slip: (count) => `${count} mat tehdidini görmedin`,
    lesson: 'defend-mate',
    rule: 'Rakibin veziri şahına yaklaşınca dur: tek hamlede mat var mı?',
    habits: {
      arka: { label: 'Son sıra matı', rule: 'Şahına hava deliği aç: önündeki bir piyonu bir kare ilerlet.' },
      vezir: { label: 'Vezirle mat', rule: 'Vezir ile başka bir taş aynı kareye bakıyorsa o kareyi hemen koru.' },
      kale: { label: 'Kaleyle mat', rule: 'Rakip kaleler şahının sırasına ya da sütununa gelebiliyor mu, bak.' },
      at: { label: 'Atla mat', rule: 'Şahını kendi taşlarının arasına sıkıştırma: bir kaçış karesi bırak.' },
      fil: { label: 'Fille mat', rule: 'Şahına bakan çaprazları boş bırakma.' },
      piyon: { label: 'Piyonla mat', rule: 'Şahının yanına gelen piyonu ilk fırsatta al.' },
    },
  },
  {
    id: 'fork',
    icon: '🍴',
    title: 'Çatalı gör',
    weight: 0.75,
    measure: { kind: 'rate', per: 30, scale: 0.8, enough: 80 },
    figure: perGame('çatal'),
    mission: 'Çatala düşme!',
    slip: (count) => `${count} çatal kaçtı`,
    lesson: 'fork',
    rule: 'İki taş birden saldırıya uğrayabilir: hangi kareden ikisine birden vurulur?',
    habits: {
      yedi: { label: 'Rakibin çatalı', rule: 'Rakip taş nereye giderse iki taşına birden vurur? O kareyi koru.' },
      kacti: { label: 'Yapılmayan çatal', rule: 'Hangi hamlen iki taşa birden saldırır? Şah çekeni ilk sırada dene.' },
      at: { label: 'At çatalı', rule: 'At çatal ustasıdır: sıçrayacağı kareden nelere vurduğuna bak.' },
      piyon: { label: 'Piyon çatalı', rule: 'Bir piyon iki taşın arasına girerse ikisine birden vurur.' },
      vezir: { label: 'Vezir çatalı', rule: 'Vezir şah çekerken korumasız bir taşa da vurabilir.' },
      fil: { label: 'Fil çatalı', rule: 'Fil iki çaprazda birden vurur: ikisinin ucunda da taş var mı?' },
      kale: { label: 'Kale çatalı', rule: 'Kale hem sırada hem sütunda vurur: ikisinde de taş var mı?' },
    },
  },
  {
    id: 'tactic',
    icon: '🎯',
    title: 'Taktik bul',
    weight: 0.6,
    measure: { kind: 'rate', per: 30, scale: 1.2, enough: 80 },
    figure: perGame('taktik'),
    mission: 'Taktiği kaçırma!',
    slip: (count) => `${count} taktik kaçtı`,
    lesson: 'pin',
    rule: 'Her hamlede sırayla bak: önce şahlar, sonra alışlar, sonra tehditler.',
    habits: {
      kacti: { label: 'Kaçan fırsat', rule: 'Her hamlede sırayla bak: önce şahlar, sonra alışlar, sonra tehditler.' },
      yedi: { label: 'Rakibin taktiği', rule: 'Hamleni oynamadan önce rakibin en can sıkıcı cevabını ara.' },
    },
  },
  {
    id: 'opening',
    icon: '🌱',
    title: 'Oyuna iyi başla',
    weight: 0.6,
    measure: { kind: 'ratio', enough: 10 },
    figure: (stat) => `${oneDecimal(stat.chances > 0 ? ((stat.chances - stat.missed) / stat.chances) * 5 : 0)} / 5 iş`,
    mission: 'Taş çıkar, rok yap!',
    slip: (count) => `5 işten ${count} tanesi kaldı`,
    lesson: 'opening',
    rule: 'Önce atlarını ve fillerini çıkar, sonra rok yap.',
    habits: {
      rok: { label: 'Geç rok', rule: 'Şah ile kalenin arasını erken boşalt ve ilk 10 hamlede rok yap.' },
      vezir: { label: 'Erken vezir', rule: 'Vezirini hemen çıkarma: rakip ona saldırarak taşlarını çıkarır.' },
      ayni: { label: 'Aynı taşı oynatmak', rule: 'Her hamlede yeni bir taş çıkar: aynı taşı tekrar tekrar oynatma.' },
      piyon: { label: 'Çok piyon hamlesi', rule: 'Başta iki üç piyon yeter: sonra taşlarını çıkar.' },
    },
  },
  {
    id: 'convert',
    icon: '🏆',
    title: 'Öndeyken kazan',
    weight: 0.45,
    measure: { kind: 'ratio', enough: 3 },
    figure: used('oyun'),
    mission: 'Öndesin: kazan!',
    slip: () => 'kazanamadın',
    replay: true,
    rule: 'Öndeyken acele etme: önce rakibin tehdidini durdur, sonra taşları değiştir.',
    habits: {},
  },
  {
    id: 'endgame',
    icon: '🏁',
    title: 'Oyun sonunu oyna',
    weight: 0.45,
    measure: { kind: 'rate', per: 10, scale: 1.5, enough: 25 },
    figure: (stat) => `10 hamlede ${oneDecimal(stat.chances > 0 ? (stat.missed / stat.chances) * 10 : 0)} hata`,
    mission: 'Oyun sonunu kazan!',
    slip: (count) => `${count} hata yaptın`,
    lesson: 'promotion',
    phase: 'endgame',
    rule: 'Oyun sonunda şahını ortaya getir ve önü boş piyonunu ilerlet.',
    habits: {},
  },
]

export const chessTopic = (id: string): Topic => CHESS_TOPICS.find((topic) => topic.id === id)!
