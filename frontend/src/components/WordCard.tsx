import { POS_CS, formTags, label } from '../grammar'
import type { Analysis } from '../types'

interface WordCardProps {
  data: Analysis | null
}

/**
 * Výsledek analýzy. Ukládání do slovníku řeší `App.tsx` automaticky hned po
 * analýze, takže karta nemá žádné akce — jen zobrazuje.
 */
export default function WordCard({ data }: WordCardProps) {
  if (!data) return null
  const tags = formTags(data.grammaticalCategories)
  const pos = label(POS_CS, data.partOfSpeech)

  return (
    <div className="word-card">
      <h2 className="lemma">{data.lemma}</h2>
      {data.principalParts && <p className="principal">{data.principalParts}</p>}

      <div className="row">
        {pos && <span className="tag pos">{pos}</span>}
        {tags.map((t, i) => <span key={i} className="tag">{t}</span>)}
      </div>

      {data.translationCs && <div className="translation">{data.translationCs}</div>}

      {data.exampleLatin && (
        <div className="example">
          <div className="latin">{data.exampleLatin}</div>
          {data.exampleCs && <div className="cs">{data.exampleCs}</div>}
        </div>
      )}

      {data.notes && <div className="notes">{data.notes}</div>}
    </div>
  )
}
