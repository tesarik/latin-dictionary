import { useMemo, useState } from 'react'
import { api } from '../api'
import { lemmaTags } from '../grammar'
import type { DictionaryEntry } from '../types'

interface DictionaryProps {
  entries: DictionaryEntry[]
}

/**
 * Základní tvar hesla. Model vrací `lemma` jako citační zápis — u substantiv
 * „nominativ, genitiv" (`puella, puellae`), u adjektiv tři rody
 * (`bonus, bona, bonum`). Do rejstříku patří jen první člen; zbytek zápisu
 * nese řádek variant.
 */
function baseForm(lemma: string): string {
  const [first] = lemma.split(',')
  return (first ?? lemma).trim() || lemma
}

/** Písmeno pro abecední oddělovač — bez makronů a diakritiky. */
function initial(word: string): string {
  const stripped = word.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  return (stripped[0] ?? '?').toUpperCase()
}

/**
 * Slovník je jen ke čtení — abecední rejstřík hesel s českým významem.
 * Řazení dělá backend (`usort` podle lemma v `store.php`), tady se jen filtruje.
 *
 * Řádek ukazuje jen to podstatné. Příkladová věta a poznámka k nejednoznačnosti
 * tvaru jsou pro učení nejcennější, ale zaplavily by seznam — proto se odklápí
 * kliknutím na heslo.
 */
export default function Dictionary({ entries }: DictionaryProps) {
  const [q, setQ] = useState('')
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set())

  const toggle = (id: string) => {
    setOpen((prev) => {
      const next = new Set(prev)
      if (!next.delete(id)) next.add(id)
      return next
    })
  }

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase()
    if (!needle) return entries
    return entries.filter((e) =>
      [e.lemma, e.input, e.translationCs, e.principalParts]
        .filter((s): s is string => Boolean(s))
        .some((s) => s.toLowerCase().includes(needle)),
    )
  }, [entries, q])

  return (
    <section className="dictionary">
      <div className="toolbar">
        <input
          className="search"
          type="search"
          placeholder="Hledat ve slovníku…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <a href={api.exportUrl()}>
          <button className="primary" disabled={!entries.length}>
            Export do Anki
          </button>
        </a>
      </div>

      {filtered.length === 0 ? (
        <div className="empty">
          {entries.length === 0
            ? 'Slovník je prázdný. Přejdi na Analýzu, zadej slovo a ulož ho.'
            : 'Žádný záznam neodpovídá vyhledávání.'}
        </div>
      ) : (
        <ol className="entries">
          {filtered.map((e, i) => {
            const base = baseForm(e.lemma)
            // Když principalParts chybí, ať se citační zápis neztratí.
            const variants = e.principalParts || (e.lemma === base ? '' : e.lemma)
            const tags = lemmaTags(e)
            const letter = initial(base)
            const prev = filtered[i - 1]
            const showLetter = !prev || initial(baseForm(prev.lemma)) !== letter

            const hasDetail = Boolean(e.exampleLatin || e.notes)
            const isOpen = open.has(e.id)

            const summary = (
              <>
                <span className="latin">
                  <span className="head">{base}</span>
                  {variants && <span className="variants">{variants}</span>}
                </span>
                <span className="czech">
                  <span className="sense">{e.translationCs}</span>
                  {tags.length > 0 && <span className="grammar">{tags.join(' · ')}</span>}
                </span>
              </>
            )

            return (
              <li className="entry" key={e.id}>
                {showLetter && <div className="letter" aria-hidden="true">{letter}</div>}

                {hasDetail ? (
                  <button
                    type="button"
                    className="entry-main"
                    aria-expanded={isOpen}
                    onClick={() => toggle(e.id)}
                  >
                    {summary}
                  </button>
                ) : (
                  <div className="entry-main static">{summary}</div>
                )}

                {isOpen && (
                  <div className="entry-detail">
                    {e.exampleLatin && (
                      <p className="example">
                        <span className="latin">{e.exampleLatin}</span>
                        {e.exampleCs && <span className="cs">{e.exampleCs}</span>}
                      </p>
                    )}
                    {e.notes && <p className="notes">{e.notes}</p>}
                  </div>
                )}
              </li>
            )
          })}
        </ol>
      )}
    </section>
  )
}
