import type { Opening, OpeningGroup, OpeningSet } from '../../core/openings'
import type { Side } from '../../core/types'

/**
 * Named Reversi (Othello) openings, after the usual list of opening names. All of them are written
 * from Black's first move f5: the other three first moves (d3, c4, e6) give the same game turned
 * around, so a game is still named when it starts with one of them.
 */

const GROUPS: OpeningGroup[] = [
  {
    id: 'dik',
    title: 'f5 d6 · Dik açılışlar',
    text: 'Beyaz, siyahın taşına dik açıyla cevap verir. Ustalar arasında en çok oynanan açılış ailesi: Kaplan, Gül, Kedi ve At buradan çıkar.',
  },
  {
    id: 'capraz',
    title: 'f5 f6 · Çapraz açılışlar',
    text: 'Beyaz çaprazdaki kareye oynar. Bufalo, İnek, Heath ve Yılan gibi pek çok ünlü açılış bu aileden çıkar.',
  },
  {
    id: 'paralel',
    title: 'f5 f4 · Paralel açılış',
    text: 'Beyaz, siyahın taşının yanına paralel oynar. Siyaha kolay bir üstünlük verdiği için en zayıf cevap sayılır.',
  },
]

interface Row {
  id: string
  name: string
  aka?: string
  group: string
  /** "F5d6C3": Black's moves in capitals, White's in small letters. */
  line: string
  idea?: string
  notes?: Record<number, string>
  popular?: boolean
}

const ROWS: Row[] = [
  // ---------- f5 d6 ----------
  {
    id: 'dik',
    name: 'Dik açılış',
    group: 'dik',
    line: 'F5d6',
    popular: true,
    idea: 'Beyazın en sık verdiği cevap. Beyaz taşını siyahın taşına dik açıyla koyar; en ünlü açılışların hepsi buradan çıkar.',
  },
  {
    id: 'kaplan',
    name: 'Kaplan',
    aka: 'Tiger',
    group: 'dik',
    line: 'F5d6C3d3C4',
    popular: true,
    idea: 'En çok oynanan ve en çok çalışılmış açılış. Aubrey, Rose-Bill, Stephenson, No-Kung ve Brightwell gibi birçok ünlü hat Kaplandan çıkar.',
  },
  { id: 'aubrey', name: 'Aubrey', aka: 'Tanaka', group: 'dik', line: 'F5d6C3d3C4b3' },
  { id: 'rose-bill', name: 'Rose-Bill', group: 'dik', line: 'F5d6C3d3C4f4C5b3C2' },
  { id: 'tamenori', name: 'Tamenori', group: 'dik', line: 'F5d6C3d3C4f4C5b3C2e6' },
  { id: 'ishii', name: 'Ishii', group: 'dik', line: 'F5d6C3d3C4f4C5b4B5c6F3e6E3' },
  {
    id: 'kaplan-ana-hat',
    name: 'Kaplan ana hattı',
    aka: 'Mainline Tiger',
    group: 'dik',
    line: 'F5d6C3d3C4f4C5b4B5c6F3e6E3g6F6g5D7g3',
    idea: 'Kaplanın en uzun bilinen ana hattı: ustalar bu 18 hamleyi ezbere oynar.',
  },
  { id: 'brightwell', name: 'Brightwell', group: 'dik', line: 'F5d6C3d3C4f4E3' },
  { id: 'lider-kaplan', name: 'Liderin Kaplanı', aka: "Leader's Tiger", group: 'dik', line: 'F5d6C3d3C4f4E6' },
  { id: 'stephenson', name: 'Stephenson', group: 'dik', line: 'F5d6C3d3C4f4F6' },
  { id: 'kung', name: 'Kung', group: 'dik', line: 'F5d6C3d3C4f4F6b4' },
  { id: 'compoth', name: "COMP'OTH", group: 'dik', line: 'F5d6C3d3C4f4F6f3' },
  { id: 'no-kung', name: 'No-Kung', group: 'dik', line: 'F5d6C3d3C4f4F6g5' },
  { id: 'no-kung-devam', name: 'No-Kung devamı', group: 'dik', line: 'F5d6C3d3C4f4F6g5E3f3G4h3G3f2' },
  { id: 'ganglion', name: 'Ganglion', group: 'dik', line: 'F5d6C3g5' },
  {
    id: 'kedi',
    name: 'Kedi',
    aka: 'Cat',
    group: 'dik',
    line: 'F5d6C4d3C5',
    idea: 'Dik açılışın üçüncü hamlede c4 ile ayrılan kolu. Sakaguchi ve Berner bu açılışın devamlarıdır.',
  },
  { id: 'sakaguchi', name: 'Sakaguchi', group: 'dik', line: 'F5d6C4d3C5f4E3f3C2c6' },
  { id: 'berner', name: 'Berner', group: 'dik', line: 'F5d6C4d3C5f4E3f3C2b4B3' },
  { id: 'italyan', name: 'İtalyan', aka: 'Italian', group: 'dik', line: 'F5d6C4d3E6' },
  { id: 'no-cat', name: 'No-Cat', group: 'dik', line: 'F5d6C4g5' },
  { id: 'kirlangic', name: 'Kırlangıç', aka: 'Swallow', group: 'dik', line: 'F5d6C4g5C6' },
  { id: 'at', name: 'At', aka: 'Horse', group: 'dik', line: 'F5d6C5f4D3' },
  {
    id: 'gul',
    name: 'Gül',
    aka: 'Rose',
    group: 'dik',
    line: 'F5d6C5f4E3c6D3f6E6d7',
    popular: true,
    idea: 'Ustaların en çok güvendiği açılışlardan biri. Uzun ve iyi bilinen bir ana hattı vardır; Greenberg, Düz ve Brightstein gibi devamları ondan çıkar.',
  },
  { id: 'ralle', name: 'Ralle', group: 'dik', line: 'F5d6C5f4E3c6D3f3' },
  { id: 'greenberg', name: 'Greenberg', aka: 'Dawg', group: 'dik', line: 'F5d6C5f4E3c6D3f6E6d7E7' },
  { id: 'gul-birdie', name: 'Gül-Birdie', aka: 'Rose-birdie, Rose-Tamenori', group: 'dik', line: 'F5d6C5f4E3c6D3f6E6d7G3c4B4' },
  { id: 'brightstein', name: 'Brightstein', group: 'dik', line: 'F5d6C5f4E3c6D3f6E6d7G3c4G5c3B4e2' },
  { id: 'duz', name: 'Düz', aka: 'Flat', group: 'dik', line: 'F5d6C5f4E3c6D3f6E6d7G4' },
  { id: 'donen-duz', name: 'Dönen Düz', aka: 'Rotating Flat', group: 'dik', line: 'F5d6C5f4E3c6D3f6E6d7G4c4' },
  { id: 'murakami', name: 'Murakami', group: 'dik', line: 'F5d6C5f4E3c6D3f6E6d7G4c4G6' },
  { id: 'bhagat', name: 'Bhagat', group: 'dik', line: 'F5d6C5f4E3c6D7' },
  { id: 'inoue', name: 'Inoue', group: 'dik', line: 'F5d6C5f4E3c6E6' },
  { id: 'iago', name: 'IAGO', group: 'dik', line: 'F5d6C5f4E3c6E6f6' },
  { id: 'saman', name: 'Şaman', aka: 'Shaman, Danish', group: 'dik', line: 'F5d6C5f4E3c6F3' },
  { id: 'mimura', name: 'Mimura', group: 'dik', line: 'F5d6C5f4E3d3' },

  // ---------- f5 f4 ----------
  {
    id: 'paralel',
    name: 'Paralel açılış',
    group: 'paralel',
    line: 'F5f4',
    idea: 'Beyaz siyahın taşının hemen yanına oynar. Siyaha kolayca iyi bir oyun verdiği için Beyaz için en zayıf cevap sayılır.',
    notes: { 1: 'Zayıf cevap: Siyaha kolay bir oyun verir.' },
  },

  // ---------- f5 f6 ----------
  {
    id: 'capraz',
    name: 'Çapraz açılış',
    group: 'capraz',
    line: 'F5f6',
    popular: true,
    idea: 'Beyazın ikinci en sık cevabı. Bufalo, İnek, Heath, Yılan gibi pek çok ünlü açılış buradan çıkar.',
  },
  { id: 'kanat', name: 'Kanat varyantı', aka: 'Wing', group: 'capraz', line: 'F5f6D3f4' },
  { id: 'yarim-kanat', name: 'Yarım kanat varyantı', aka: 'Semi-Wing', group: 'capraz', line: 'F5f6C4f4' },
  {
    id: 'bufalo',
    name: 'Bufalo',
    aka: 'Buffalo, Kenichi',
    group: 'capraz',
    line: 'F5f6E6f4C3',
    popular: true,
    idea: 'Çapraz açılışın bilinen hatlarından. Hokuriku, Tanida ve Maruoka adlı varyantları vardır.',
  },
  { id: 'hokuriku-bufalo', name: 'Hokuriku Bufalo', group: 'capraz', line: 'F5f6E6f4C3c4' },
  { id: 'tanida-bufalo', name: 'Tanida Bufalo', group: 'capraz', line: 'F5f6E6f4C3d6F3c4C5b4' },
  { id: 'maruoka-bufalo', name: 'Maruoka Bufalo', group: 'capraz', line: 'F5f6E6f4C3d7F3' },
  {
    id: 'inek',
    name: 'İnek',
    aka: 'Cow',
    group: 'capraz',
    line: 'F5f6E6f4E3',
    popular: true,
    idea: 'Çapraz açılışın en çok oynanan hatlarından biri. Baca, Yarasa, Tanida, Uçak ve Yelkenli gibi devamları vardır.',
  },
  { id: 'rose-v-toth', name: 'Rose-v-Toth', group: 'capraz', line: 'F5f6E6f4E3c5C4' },
  { id: 'landau', name: 'Landau', group: 'capraz', line: 'F5f6E6f4E3c5C4d3C3' },
  { id: 'maruoka', name: 'Maruoka', group: 'capraz', line: 'F5f6E6f4E3c5C4d3F3e2' },
  { id: 'tanida', name: 'Tanida', group: 'capraz', line: 'F5f6E6f4E3c5C4e7' },
  { id: 'yelkenli', name: 'Yelkenli', aka: 'Sailboat', group: 'capraz', line: 'F5f6E6f4E3c5C4e7B5e2' },
  { id: 'ucak', name: 'Uçak', aka: 'Aircraft, Feldborg', group: 'capraz', line: 'F5f6E6f4E3c5C4e7G4' },
  { id: 'yarasa', name: 'Yarasa', aka: 'Bat, Cow Bat, Cambridge', group: 'capraz', line: 'F5f6E6f4E3c5G5' },
  { id: 'yarasa-piau', name: 'Yarasa, Piau devamı', aka: 'Melnikov', group: 'capraz', line: 'F5f6E6f4E3c5G5g3G4f3C4' },
  { id: 'baca', name: 'Baca', aka: 'Chimney', group: 'capraz', line: 'F5f6E6f4E3d6' },
  { id: 'lolipop', name: 'Lolipop', aka: 'Lollipop', group: 'capraz', line: 'F5f6E6f4G3d6' },
  { id: 'hamilton', name: 'Hamilton', group: 'capraz', line: 'F5f6E6f4G3f3G4' },
  { id: 'rakun', name: 'Rakun Köpeği', aka: 'Raccoon Dog', group: 'capraz', line: 'F5f6E6f4G4' },
  {
    id: 'heath',
    name: 'Heath',
    aka: 'Tobidashi (dışarı fırlama)',
    group: 'capraz',
    line: 'F5f6E6f4G5',
    idea: 'Siyah g5 ile taşlarının dışına "fırlar"; Japonca adı Tobidashi bu anlama gelir. Heath-Baca ve Heath-Yarasa adlı devamları vardır.',
  },
  { id: 'heath-baca', name: 'Heath-Baca', aka: 'Heath-Chimney, Mass-Turning', group: 'capraz', line: 'F5f6E6f4G5d6' },
  { id: 'iwasaki', name: 'Iwasaki', group: 'capraz', line: 'F5f6E6f4G5e7D7' },
  { id: 'heath-yarasa', name: 'Heath-Yarasa', aka: 'Heath-Bat', group: 'capraz', line: 'F5f6E6f4G5e7E3' },
  { id: 'mimura-2', name: 'Mimura II', group: 'capraz', line: 'F5f6E6f4G5e7F7c5E3f3C4d3C2' },
  { id: 'yilan', name: 'Yılan', aka: 'Snake, Peasant', group: 'capraz', line: 'F5f6E6f4G6' },
  { id: 'piramit', name: 'Piramit', aka: 'Pyramid', group: 'capraz', line: 'F5f6E6f4G6c5G4g5F3e3C4' },
  {
    id: 'x-kare',
    name: 'X-kare açılışı',
    aka: 'X-square',
    group: 'capraz',
    line: 'F5f6E6f4G7',
    idea: 'Siyah g7\'ye, boş h8 köşesinin çaprazındaki X-karesine oynar. Köşeyi rakibe açabileceği için kötü bir hamledir; ne yapılmaması gerektiğini gösterir.',
    notes: { 4: 'Kötü hamle: X-karesi, köşeyi rakibe açar.' },
  },
]

const FAMILY: Record<string, string> = { dik: 'Dik açılış', capraz: 'Çapraz açılış', paralel: 'Paralel açılış' }

/** "F5d6C3" -> ["f5", "d6", "c3"] */
export function parseLine(line: string): string[] {
  return (line.match(/[a-h][1-8]/gi) ?? []).map((move) => move.toLowerCase())
}

/** Black (Side 'w') moves first, so a line of odd length ends with Black's choice. */
const choosingSide = (moves: string[]): Side => (moves.length % 2 === 1 ? 'w' : 'b')

/** The board's turns and mirrors that keep the starting discs in place (f5 -> f5, e6, c4, d3). */
const SYMMETRIES: ((col: number, row: number) => [number, number])[] = [
  (c, r) => [r, c],
  (c, r) => [7 - c, 7 - r],
  (c, r) => [7 - r, 7 - c],
]

function transform(move: string, map: (col: number, row: number) => [number, number]): string {
  const [col, row] = map('abcdefgh'.indexOf(move[0]), Number(move[1]) - 1)
  return `${'abcdefgh'[col]}${row + 1}`
}

let built: Opening[] | null = null

function buildOpenings(): Opening[] {
  return ROWS.map(({ line, idea, ...row }) => {
    const moves = parseLine(line)
    return {
      ...row,
      moves,
      // The squares alone: the usual labels also count the discs turned over ("f5 (+1)").
      labels: moves,
      side: choosingSide(moves),
      idea: idea ?? `${FAMILY[row.group]} ailesinden bir hat. Hamleleri izle, sonra kendin oynayarak ezberle.`,
    }
  })
}

/** Rows as written, for the tests. */
export const REVERSI_OPENING_ROWS: readonly { id: string; line: string }[] = ROWS

export const REVERSI_OPENINGS: OpeningSet = {
  intro:
    'Reversi açılışlarının çoğunun bir adı vardır; adlarını genelde tahtada oluşan şekilden alırlar. Siyahın dört ilk hamlesi aslında aynıdır (tahta döndürülünce birbirine dönüşür), bu yüzden hepsi f5 ile yazılır. Genel ilke: az taş çevir, ortada kal, kenarlara ve köşe yanındaki karelere erken gitme.',
  groups: GROUPS,
  list: () => (built ??= buildOpenings()),
  variants: (moves) => SYMMETRIES.map((map) => moves.map((move) => transform(move, map))),
}
