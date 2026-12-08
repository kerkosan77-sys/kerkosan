import type { Opening, OpeningGroup, OpeningSet } from '../../core/openings'
import type { Side } from '../../core/types'
import { COLUMNS, coordOf, encode, indexOf, initialPosition } from './rules'

/**
 * Well-known Go openings (fuseki) and corner patterns (joseki) on the full board, and the usual first
 * moves on 9×9. Lines are written as in SGF files ("pd" = column p, row d from the top) and turned
 * into points ("Q16"). A game is still named when it is played turned or mirrored.
 */

const GROUPS: OpeningGroup[] = [
  {
    id: 'fuseki',
    title: '19×19 · Ünlü açılışlar (fuseki)',
    text: 'Büyük tahtada ilk hamleler köşelere yapılır, sonra kenarlara geçilir: köşede alan kurmak en kolayıdır. Bu dizilişlerin çoğu Japonca adlarıyla bilinir.',
  },
  {
    id: 'joseki',
    title: '19×19 · Temel köşe kalıpları (joseki)',
    text: 'Bir köşede iki taraf için de adil sonuç veren, herkesin bildiği hamle dizileri. Ezberlemekten çok her hamlenin nedenini anlamaya çalış.',
  },
  {
    id: '9x9',
    title: '9×9 · İlk hamle seçenekleri',
    text: 'Küçük tahtada köşe, kenar ve merkez birbirine çok yakındır. İlk hamle genelde merkeze ya da merkeze yakın bir noktaya yapılır.',
  },
]

interface Row {
  id: string
  name: string
  aka?: string
  group: string
  size: 9 | 19
  /** SGF points, Black first: "pd dp pq". */
  sgf: string
  idea: string
  notes?: Record<number, string>
  popular?: boolean
}

const ROWS: Row[] = [
  // ---------- fuseki ----------
  {
    id: 'nirensei',
    name: 'Nirensei (iki yıldız)',
    group: 'fuseki',
    size: 19,
    sgf: 'pd dp pp dd',
    popular: true,
    idea: 'Siyah aynı kenardaki iki yıldız noktasını (4-4) alır. Hızlı ve esnek bir açılış: sonra o kenarın ortasına oynayarak büyük bir alan kurabilir.',
    notes: { 0: 'Yıldız noktası (4-4): köşeyi tek hamlede kabaca tutar.' },
  },
  {
    id: 'sanrensei',
    name: 'Sanrensei (üç yıldız)',
    group: 'fuseki',
    size: 19,
    sgf: 'pd dp pp dd pj',
    popular: true,
    idea: 'Siyah bir kenardaki üç yıldız noktasını alır ve o kenarda büyük bir çerçeve (moyo) kurar. Hemen alan için değil, merkeze doğru etki için oynanır.',
    notes: { 4: 'Üçüncü yıldız: kenar boyunca büyük bir çerçeve.' },
  },
  {
    id: 'cin-alcak',
    name: 'Çin açılışı (alçak)',
    group: 'fuseki',
    size: 19,
    sgf: 'pd dp pq dd qk',
    popular: true,
    idea: 'Siyah bir yıldız noktası, bir 3-4 noktası ve kenarda üçüncü sıradan bir taşla hızlı bir yapı kurar. Çinli oyuncuların yaygınlaştırdığı, çok sevilen bir açılış.',
    notes: { 2: '3-4 noktası (komoku): köşeyi alçaktan, daha sağlam tutar.', 4: 'Kenar taşı üçüncü sırada: alan için.' },
  },
  {
    id: 'cin-yuksek',
    name: 'Çin açılışı (yüksek)',
    group: 'fuseki',
    size: 19,
    sgf: 'pd dp pq dd pk',
    idea: 'Çin açılışının kenar taşı bir sıra yukarıda, dördüncü sırada: alandan çok merkeze doğru etki arar.',
    notes: { 4: 'Kenar taşı dördüncü sırada: merkeze etki için.' },
  },
  {
    id: 'mini-cin',
    name: 'Mini Çin açılışı',
    group: 'fuseki',
    size: 19,
    sgf: 'qd dd pp dp fc cf kc',
    idea: 'Siyah önce rakibin köşesine yaklaşır, sonra kenar boyunca kendi köşesine doğru açılır. Günümüzün turnuvalarında çok oynanan bir açılış.',
  },
  {
    id: 'kobayashi',
    name: 'Kobayashi açılışı',
    group: 'fuseki',
    size: 19,
    sgf: 'pd dp pq dd fq cn jp',
    idea: 'Siyah bir 3-4 noktası kurar, rakibin köşesine alçaktan yaklaşır ve kenar boyunca yayılır. Adını Japon usta Kobayashi Koichi\'den alır.',
  },
  {
    id: 'shusaku',
    name: 'Shusaku açılışı',
    group: 'fuseki',
    size: 19,
    sgf: 'qd dc pq oc cp qo pe',
    idea: 'Ünlü usta Honinbo Shusaku\'nun açılışı: Siyah üç köşede 3-4 noktası alır. 7. hamle, "Shusaku kosumisi", en ünlü hamlesidir: sakin ama çok sağlam.',
    notes: { 6: 'Shusaku kosumisi: köşeyi sağlamlaştırır ve beyazın kurmak istediği yapıyı bozar.' },
  },
  {
    id: 'tasuki',
    name: 'Çapraz açılış (Tasuki)',
    group: 'fuseki',
    size: 19,
    sgf: 'qd dd cp pp',
    idea: 'İki taraf da çapraz köşeleri alır. Taşlar birbirinden uzak olduğu için oyun çoğu zaman kavgacı geçer.',
  },
  {
    id: 'tengen',
    name: 'Tengen açılışı',
    group: 'fuseki',
    size: 19,
    sgf: 'pd dp pp dd jj',
    idea: 'Siyah beşinci hamlede tam merkeze (tengen) oynar. Alışılmadık bir seçim: merkezin gücüyle oynamak isteyenler tercih eder.',
    notes: { 4: 'Tengen: tahtanın tam ortası.' },
  },

  // ---------- joseki ----------
  {
    id: '33-girisi',
    name: 'Yıldız noktasına 3-3 girişi',
    group: 'joseki',
    size: 19,
    sgf: 'dd cc dc cd ce be cf bf cg',
    popular: true,
    idea: 'Beyaz, siyahın yıldız taşının köşesine (3-3 noktası) girer. Beyaz köşede yaşar, Siyah dışarıda güçlü bir duvar kurar. Yapay zekâdan sonra en çok oynanan joseki.',
    notes: { 1: '3-3 noktası: köşenin en güvenli yeri.', 2: 'Siyah, beyazın genişleyeceği taraftan kapatır.' },
  },
  {
    id: 'capraz-yapisma',
    name: 'Alçak yaklaşmaya çapraz yapışma',
    group: 'joseki',
    size: 19,
    sgf: 'dd fc ec fd df',
    idea: 'Beyaz yıldız taşına alçaktan yaklaşır. Siyah çaprazdan yapışıp köşeyi sağlamlaştırır, sonra diğer kenara açılır.',
  },
  {
    id: 'kiskac',
    name: 'Yaklaşma, kıskaç ve 3-3',
    group: 'joseki',
    size: 19,
    sgf: 'pd qf qh qc pc qd pe rf og',
    idea: 'Beyaz yıldız taşına yaklaşır, Siyah kıskaçla (taşı iki yandan sıkıştırarak) cevap verir. Beyaz köşeye, 3-3 noktasına girerek yaşar; Siyah dışarıyı alır.',
    notes: { 2: 'Kıskaç: yaklaşan taşın kenarda genişlemesini engeller.', 3: 'Beyaz köşeye girer.' },
  },

  // ---------- 9×9 ----------
  {
    id: '9-tengen',
    name: 'Merkez (tengen)',
    group: '9x9',
    size: 9,
    sgf: 'ee',
    popular: true,
    idea: 'Küçük tahtada en sık oynanan ilk hamle: merkez her köşeye ve kenara yakındır, rakibin taşlarını kolayca ayırır.',
  },
  {
    id: '9-44',
    name: '4-4 noktası',
    group: '9x9',
    size: 9,
    sgf: 'fd',
    idea: 'Hem köşeye hem merkeze yakın, dengeli bir ilk hamle.',
  },
  {
    id: '9-34',
    name: '3-4 noktası',
    group: '9x9',
    size: 9,
    sgf: 'gd',
    idea: 'Köşeyi daha sağlam tutar, merkeze biraz daha uzaktır.',
  },
  {
    id: '9-33',
    name: '3-3 noktası',
    group: '9x9',
    size: 9,
    sgf: 'gc',
    idea: 'Köşeyi en hızlı alan nokta. Küçük tahtada merkezden uzak kaldığı için biraz pasif kalabilir.',
  },
]

/** "pd" on a 19×19 board -> "Q16" */
export function sgfPoint(point: string, size: number): string {
  const x = point.charCodeAt(0) - 97
  const y = point.charCodeAt(1) - 97
  return `${COLUMNS[x]}${size - y}`
}

/** Black (Side 'w') moves first, so a line of odd length ends with Black's choice. */
const choosingSide = (moves: string[]): Side => (moves.length % 2 === 1 ? 'w' : 'b')

/** The seven other ways to turn or mirror a square board. */
const SYMMETRIES: ((x: number, y: number, n: number) => [number, number])[] = [
  (x, y, n) => [n - x, y],
  (x, y, n) => [x, n - y],
  (x, y, n) => [n - x, n - y],
  (x, y) => [y, x],
  (x, y, n) => [n - y, x],
  (x, y, n) => [y, n - x],
  (x, y, n) => [n - y, n - x],
]

function transform(move: string, size: number, map: (x: number, y: number, n: number) => [number, number]): string {
  const index = indexOf(move, size)
  if (index === null) return move
  const [x, y] = map(index % size, Math.floor(index / size), size - 1)
  return coordOf(y * size + x, size)
}

const START: Record<number, string> = {}
const startFor = (size: number) => (START[size] ??= encode(initialPosition(size)))

let built: Opening[] | null = null

function buildOpenings(): Opening[] {
  return ROWS.map(({ sgf, size, ...row }) => {
    const moves = sgf.split(/\s+/).map((point) => sgfPoint(point, size))
    return { ...row, moves, labels: moves, side: choosingSide(moves), start: startFor(size) }
  })
}

/** Rows as written, for the tests. */
export const GO_OPENING_ROWS: readonly { id: string; sgf: string; size: number }[] = ROWS

export const GO_OPENINGS: OpeningSet = {
  intro:
    'Go açılışlarının çoğu Japonca adlarıyla bilinir. Büyük tahtada önce köşeler, sonra kenarlar, en son merkez alınır. 9×9 tahtada ise ilk hamle çoğu zaman merkeze yapılır. Açılışları izleyebilir, sonra kendin oynayarak ezberleyebilirsin.',
  groups: GROUPS,
  list: () => (built ??= buildOpenings()),
  variants: (moves, opening) => {
    const size = opening.start ? Number(opening.start.split(' ')[1]?.split('/').length) : 9
    return SYMMETRIES.map((map) => moves.map((move) => transform(move, size, map)))
  },
  // Side to move and stones; the ko point, passes and komi do not change the opening.
  key: (position) => position.split(' ').slice(0, 2).join(' '),
}
