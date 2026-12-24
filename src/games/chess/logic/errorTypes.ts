export type ChessErrorType =
  | 'hung_piece'
  | 'allowed_mate'
  | 'allowed_fork'
  | 'allowed_tactic'
  | 'missed_capture'
  | 'missed_mate'
  | 'missed_tactic'
  | 'other'

/** Most fundamental habit first ("other" last): also used to break ties in the game summary. */
export const CHESS_ERROR_TYPES: { id: ChessErrorType; label: string }[] = [
  { id: 'hung_piece', label: 'Taş bırakma' },
  { id: 'allowed_mate', label: 'Mat tehdidini görmeme' },
  { id: 'allowed_fork', label: 'Çatalı görmeme' },
  { id: 'allowed_tactic', label: 'Rakibin taktiğini görmeme' },
  { id: 'missed_capture', label: 'Bedava taşı almama' },
  { id: 'missed_mate', label: 'Matı kaçırma' },
  { id: 'missed_tactic', label: 'Taktik fırsatı kaçırma' },
  { id: 'other', label: 'Diğer (konum hatası)' },
]
