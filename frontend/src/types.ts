// Datové typy sdílené frontendem.
//
// POZOR: kódy níže musí odpovídat schématu v systémovém promptu
// `backend/lib/claude.php` (LATIN_SYSTEM_PROMPT). Kódy jsou jediná „pravda";
// mapování na české zkratky žije ve `components/WordCard.tsx` a v
// `backend/api/export.php`.

export type PartOfSpeech =
  | 'noun'
  | 'verb'
  | 'adjective'
  | 'adverb'
  | 'pronoun'
  | 'preposition'
  | 'conjunction'
  | 'interjection'
  | 'numeral'

export type Declension = '1' | '2' | '3' | '4' | '5'
export type Conjugation = '1' | '2' | '3' | '3io' | '4'
export type Gender = 'm' | 'f' | 'n'
export type Case = 'nom' | 'gen' | 'dat' | 'acc' | 'abl' | 'voc' | 'loc'
export type GrammaticalNumber = 'sg' | 'pl'
export type Tense = 'pres' | 'impf' | 'fut' | 'perf' | 'plup' | 'futp'
export type Mood = 'ind' | 'sub' | 'imp' | 'inf' | 'part' | 'ger'
export type Voice = 'act' | 'pass'
export type Person = '1' | '2' | '3'

/**
 * Gramatické kategorie **konkrétního zadaného tvaru**, ne lemmatu.
 *
 * Všechna pole jsou volitelná i nullable: model vrací `null` pro kategorie,
 * které se na daný slovní druh nevztahují, a starší uložené záznamy nemusí
 * některé klíče mít vůbec.
 */
export interface GrammaticalCategories {
  declension?: Declension | null
  conjugation?: Conjugation | null
  gender?: Gender | null
  case?: Case | null
  number?: GrammaticalNumber | null
  tense?: Tense | null
  mood?: Mood | null
  voice?: Voice | null
  person?: Person | null
}

/** Výsledek analýzy slova — odpověď `POST /api/analyze.php`. */
export interface Analysis {
  /** Zadaný tvar, normalizovaný na lowercase. `analyze.php` ho vždy doplní. */
  input: string
  /** Slovníkový tvar (heslo). */
  lemma: string
  partOfSpeech?: PartOfSpeech
  /** Např. `puella, puellae (f)` nebo `amō, amāre, amāvī, amātum`. */
  principalParts?: string
  grammaticalCategories?: GrammaticalCategories
  translationCs?: string
  exampleLatin?: string
  exampleCs?: string
  /** Volitelná poznámka česky, typicky o nejednoznačnosti tvaru. */
  notes?: string
}

/**
 * Záznam uložený ve slovníku — `save.php` všechna textová pole přetypuje na
 * string (chybějící na `''`) a doplní `id` + `savedAt`.
 */
export interface DictionaryEntry extends Analysis {
  /** Prvních 12 znaků sha1 z lowercase lemmatu — slovník dedupe podle lemma. */
  id: string
  /** ISO 8601 časové razítko uložení. */
  savedAt: string
}

// --- Tvary odpovědí jednotlivých endpointů ---------------------------------

export interface DictionaryResponse {
  entries: DictionaryEntry[]
}

export interface SaveResponse {
  ok: true
  id: string
  entry: DictionaryEntry
}

/**
 * Jedno slovo přečtené z fotky — odpověď `POST /api/extract.php`.
 *
 * Je to jen náhled pro výběr, ne plná analýza: `lemma` slouží k porovnání
 * s existujícím slovníkem, `glossCs` k rozhodnutí, jestli slovo uložit.
 * Plnou analýzu obstará až `analyze.php` pro vybraná slova.
 */
export interface ExtractedWord {
  /** Tvar tak, jak stojí v textu. */
  form: string
  lemma: string
  partOfSpeech?: PartOfSpeech
  /** Velmi krátký český význam, 1–3 slova. */
  glossCs?: string
  /** Model si čtením nebyl jistý — stojí za kontrolu proti fotce. */
  uncertain?: boolean
}

export interface ExtractResponse {
  /** Přepis celého latinského textu z fotky; může být prázdný. */
  textLatin: string
  words: ExtractedWord[]
}
