// Práce s latinskými tvary a gramatickými kódy.
//
// Kódy definuje systémový prompt v `backend/lib/claude.php` a jsou jediná
// „pravda". Tenhle modul je jediné místo ve frontendu, kde se mapují na češtinu
// (druhé místo je `backend/api/export.php` pro Anki karty).

import type {
  Analysis,
  Case,
  Gender,
  GrammaticalCategories,
  GrammaticalNumber,
  Mood,
  PartOfSpeech,
  Tense,
  Voice,
} from './types'

/**
 * Základní tvar hesla. Model vrací `lemma` jako citační zápis — u substantiv
 * „nominativ, genitiv" (`puella, puellae`), u adjektiv tři rody
 * (`bonus, bona, bonum`). Do rejstříku patří jen první člen.
 */
export function baseForm(lemma: string): string {
  const [first] = lemma.split(',')
  return (first ?? lemma).trim() || lemma
}

/**
 * Klíč pro porovnání dvou lemmat. Backend deduplikuje podle celého lemmatu, ale
 * pro porovnání napříč dvěma různými voláními modelu je celý citační zápis
 * křehký (`rosa, rosae` vs `rosa, rosae (f)`), proto se srovnává jen základní
 * tvar bez ohledu na velikost písmen.
 */
export function lemmaKey(lemma: string): string {
  return baseForm(lemma).toLowerCase()
}

export const POS_CS: Record<PartOfSpeech, string> = {
  noun: 'substantivum',
  verb: 'sloveso',
  adjective: 'adjektivum',
  adverb: 'adverbium',
  pronoun: 'zájmeno',
  preposition: 'předložka',
  conjunction: 'spojka',
  interjection: 'citoslovce',
  numeral: 'číslovka',
}

export const CASE_CS: Record<Case, string> = { nom: 'nom.', gen: 'gen.', dat: 'dat.', acc: 'ak.', abl: 'abl.', voc: 'vok.', loc: 'lok.' }
export const NUM_CS: Record<GrammaticalNumber, string> = { sg: 'sg.', pl: 'pl.' }
export const GENDER_CS: Record<Gender, string> = { m: 'masc.', f: 'fem.', n: 'neutr.' }
export const TENSE_CS: Record<Tense, string> = { pres: 'praes.', impf: 'imperf.', fut: 'fut.', perf: 'perf.', plup: 'plusqperf.', futp: 'futurum II' }
export const MOOD_CS: Record<Mood, string> = { ind: 'ind.', sub: 'konj.', imp: 'imp.', inf: 'inf.', part: 'part.', ger: 'ger.' }
export const VOICE_CS: Record<Voice, string> = { act: 'akt.', pass: 'pas.' }

/**
 * Přeloží kód na českou zkratku. Data jdou z LLM přes netypovaný JSON, takže
 * kód mimo schéma je reálná možnost — v tom případě se zobrazí tak, jak přišel.
 */
export function label<K extends string>(map: Record<K, string>, code: K | null | undefined): string | null {
  if (!code) return null
  return (map as Record<string, string | undefined>)[code] ?? code
}

const notNull = (t: string | null): t is string => t !== null

/**
 * Kategorie **konkrétního zadaného tvaru** — pád, číslo, čas, způsob…
 * Pro kartu analýzy, kde se popisuje přesně to, co uživatel napsal.
 */
export function formTags(g: GrammaticalCategories | undefined): string[] {
  if (!g) return []
  return [
    g.declension ? `${g.declension}. deklinace` : null,
    g.conjugation ? `${g.conjugation}. konjugace` : null,
    label(GENDER_CS, g.gender),
    label(CASE_CS, g.case),
    label(NUM_CS, g.number),
    label(TENSE_CS, g.tense),
    label(MOOD_CS, g.mood),
    label(VOICE_CS, g.voice),
    g.person ? `${g.person}. os.` : null,
  ].filter(notNull)
}

/**
 * Kategorie platné pro **heslo**, ne pro zadaný tvar — pro seznam ve slovníku.
 *
 * Uložené `grammaticalCategories` popisují tvar, který uživatel zadal (`puella`
 * uložená z tvaru `puellae` má `case: 'gen'`), takže pád, číslo, čas, způsob,
 * rod slovesný ani osobu tu ukazovat nelze — o heslu nevypovídají. Vybírá se
 * proto podle slovního druhu jen to, co je vlastností lemmatu:
 *
 * - substantivum → deklinace + rod
 * - sloveso → konjugace
 * - ostatní → jen slovní druh
 *
 * Adjektiva vědomě dostanou jen slovní druh: uložená deklinace u nich závisí na
 * rodu zadaného tvaru (`bonum` → 2., `magnārum` → 1.), takže by seznam mátla.
 */
export function lemmaTags(entry: Pick<Analysis, 'partOfSpeech' | 'grammaticalCategories'>): string[] {
  const g = entry.grammaticalCategories
  const pos = label(POS_CS, entry.partOfSpeech)
  const declension = g?.declension ? `${g.declension}. deklinace` : null
  const conjugation = g?.conjugation ? `${g.conjugation}. konjugace` : null

  switch (entry.partOfSpeech) {
    case 'noun':
      return [pos, declension, label(GENDER_CS, g?.gender)].filter(notNull)
    case 'verb':
      return [pos, conjugation].filter(notNull)
    case 'adjective':
    case 'adverb':
    case 'pronoun':
    case 'preposition':
    case 'conjunction':
    case 'interjection':
    case 'numeral':
      return [pos].filter(notNull)
    default:
      // Neznámý nebo chybějící slovní druh — ukaž, co je k dispozici.
      return [pos, declension, conjugation, label(GENDER_CS, g?.gender)].filter(notNull)
  }
}
