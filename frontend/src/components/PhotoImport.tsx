import { useRef, useState, type ChangeEvent } from 'react'
import { api } from '../api'
import { lemmaKey, label, POS_CS } from '../grammar'
import type { DictionaryEntry, ExtractedWord } from '../types'

/**
 * Delší hrana odesílaného obrázku. Odpovídá stropu modelu pro vysoké rozlišení;
 * cokoli většího už model stejně zmenší, jen bys to nahrával zbytečně.
 */
const MAX_EDGE = 2576
const JPEG_QUALITY = 0.82

interface Downscaled {
  base64: string
  dataUrl: string
  width: number
  height: number
  bytes: number
}

/**
 * Zmenší fotku v prohlížeči a překóduje na JPEG.
 *
 * Děje se to na klientu schválně: `post_max_size` na sdíleném hostingu bývá
 * 8 MB a base64 data nafoukne o třetinu, takže fotka z mobilu by se jinak
 * nemusela vejít. Zároveň se tím drží dole cena za obrázek.
 */
async function downscale(file: File): Promise<Downscaled> {
  const bitmap = await createImageBitmap(file)
  try {
    const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height))
    const width = Math.round(bitmap.width * scale)
    const height = Math.round(bitmap.height * scale)

    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Prohlížeč neumí vykreslit obrázek na canvas.')
    ctx.drawImage(bitmap, 0, 0, width, height)

    const dataUrl = canvas.toDataURL('image/jpeg', JPEG_QUALITY)
    const base64 = dataUrl.split(',')[1] ?? ''
    // Base64 kóduje 3 bajty do 4 znaků.
    return { base64, dataUrl, width, height, bytes: Math.round((base64.length * 3) / 4) }
  } finally {
    bitmap.close()
  }
}

interface PhotoImportProps {
  entries: DictionaryEntry[]
  onSaved: () => Promise<void>
  onError: (message: string) => void
  onInfo: (message: string) => void
}

type Phase = 'idle' | 'extracting' | 'review' | 'saving'

/**
 * Dvoufázový import z fotky.
 *
 * 1. Fotka jde do `extract.php`, které vrátí jen přehled nalezených slov —
 *    tvar, lemma a hrubý význam. Malý výstup, jedno levné volání.
 * 2. Vybraná slova projdou běžnou analýzou (`analyze.php`) a uloží se.
 *
 * Rozdělení není kosmetika: plná analýza celé stránky by se nevešla do limitu
 * tokenů, platila by se i za slova, která už ve slovníku jsou, a špatně
 * přečtené slovo by se uložilo bez možnosti zásahu.
 */
export default function PhotoImport({ entries, onSaved, onError, onInfo }: PhotoImportProps) {
  const fileRef = useRef<HTMLInputElement>(null)
  const [phase, setPhase] = useState<Phase>('idle')
  const [preview, setPreview] = useState<string | null>(null)
  const [words, setWords] = useState<ExtractedWord[]>([])
  const [textLatin, setTextLatin] = useState('')
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set())
  const [progress, setProgress] = useState({ done: 0, total: 0 })

  const known = new Set(entries.map((e) => lemmaKey(e.lemma)))
  const isKnown = (w: ExtractedWord) => known.has(lemmaKey(w.lemma))

  const reset = () => {
    setPhase('idle')
    setPreview(null)
    setWords([])
    setTextLatin('')
    setSelected(new Set())
    setProgress({ done: 0, total: 0 })
    if (fileRef.current) fileRef.current.value = ''
  }

  const handleFile = async (e: ChangeEvent<HTMLInputElement>): Promise<void> => {
    const file = e.target.files?.[0]
    if (!file) return
    onError('')
    onInfo('')
    setPhase('extracting')
    try {
      const img = await downscale(file)
      setPreview(img.dataUrl)
      const result = await api.extract(img.base64, 'image/jpeg')
      setWords(result.words)
      setTextLatin(result.textLatin)
      // Předvybere jen to, co ve slovníku ještě není.
      setSelected(new Set(result.words.filter((w) => !known.has(lemmaKey(w.lemma))).map((w) => w.form)))
      setPhase('review')
      if (result.words.length === 0) {
        onInfo('Na fotce se nepodařilo přečíst žádné latinské slovo.')
      }
    } catch (err) {
      onError(`Čtení fotky selhalo: ${err instanceof Error ? err.message : String(err)}`)
      reset()
    }
  }

  const toggle = (form: string) => {
    setSelected((prev) => {
      const next = new Set(prev)
      if (!next.delete(form)) next.add(form)
      return next
    })
  }

  const setAll = (on: boolean) => {
    setSelected(on ? new Set(words.filter((w) => !isKnown(w)).map((w) => w.form)) : new Set())
  }

  const saveSelected = async (): Promise<void> => {
    const chosen = words.filter((w) => selected.has(w.form))
    if (chosen.length === 0) return
    setPhase('saving')
    setProgress({ done: 0, total: chosen.length })
    onError('')

    // Postupně, ne paralelně: každé slovo je vlastní volání modelu a dávka
    // desítek souběžných požadavků by narazila na limity.
    const failed: string[] = []
    for (const [i, word] of chosen.entries()) {
      try {
        const analysis = await api.analyze(word.form)
        if (!analysis.lemma) throw new Error('analýza nevrátila lemma')
        await api.save(analysis)
      } catch (err) {
        failed.push(`${word.form} (${err instanceof Error ? err.message : String(err)})`)
      }
      setProgress({ done: i + 1, total: chosen.length })
    }

    await onSaved()
    const okCount = chosen.length - failed.length
    if (failed.length === 0) {
      onInfo(`Uloženo ${okCount} ${okCount === 1 ? 'slovo' : okCount < 5 ? 'slova' : 'slov'} do slovníku.`)
    } else {
      onError(`Uloženo ${okCount} z ${chosen.length}. Nepovedlo se: ${failed.join('; ')}`)
    }
    reset()
  }

  const selectableCount = words.filter((w) => !isKnown(w)).length

  return (
    <section className="photo-import">
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handleFile}
        hidden
      />

      {phase === 'idle' && (
        <div className="photo-start">
          <button className="primary" onClick={() => fileRef.current?.click()}>
            Vyfotit nebo vybrat obrázek
          </button>
          <p className="hint">
            Vyfoť stránku s latinským textem. Aplikace z ní přečte slova a ty vybereš,
            která se mají rozebrat a uložit do slovníku.
          </p>
        </div>
      )}

      {phase === 'extracting' && (
        <div className="photo-busy">
          <span className="spinner dark" />
          Čtu text z fotky…
        </div>
      )}

      {phase === 'saving' && (
        <div className="photo-busy">
          <span className="spinner dark" />
          Analyzuji a ukládám… {progress.done} / {progress.total}
        </div>
      )}

      {phase === 'review' && (
        <>
          <div className="photo-review-head">
            {preview && <img className="photo-preview" src={preview} alt="Načtená fotka" />}
            <div>
              <p className="hint">
                Nalezeno {words.length}{' '}
                {words.length === 1 ? 'slovo' : words.length < 5 ? 'slova' : 'slov'}
                {words.length > selectableCount && `, z toho ${words.length - selectableCount} už ve slovníku máš`}.
                Zkontroluj čtení proti fotce a vyber, co uložit.
              </p>
              <div className="photo-actions">
                <button onClick={() => setAll(true)} disabled={selectableCount === 0}>
                  Vybrat vše
                </button>
                <button onClick={() => setAll(false)} disabled={selected.size === 0}>
                  Zrušit výběr
                </button>
                <button onClick={reset}>Zahodit</button>
              </div>
            </div>
          </div>

          <ol className="extracted">
            {words.map((w, i) => {
              const already = isKnown(w)
              const pos = label(POS_CS, w.partOfSpeech)
              return (
                <li className={`extracted-word${already ? ' known' : ''}`} key={`${w.form}-${i}`}>
                  <label>
                    <input
                      type="checkbox"
                      checked={selected.has(w.form)}
                      disabled={already}
                      onChange={() => toggle(w.form)}
                    />
                    <span className="latin">
                      <span className="head">{w.form}</span>
                      <span className="variants">{w.lemma}</span>
                    </span>
                    <span className="czech">
                      <span className="sense">{w.glossCs}</span>
                      <span className="grammar">
                        {already ? 'už ve slovníku' : pos}
                        {w.uncertain && <span className="uncertain"> · nejisté čtení</span>}
                      </span>
                    </span>
                  </label>
                </li>
              )
            })}
          </ol>

          {words.length > 0 && (
            <div className="photo-submit">
              <button
                className="primary"
                onClick={saveSelected}
                disabled={selected.size === 0}
              >
                Rozebrat a uložit ({selected.size})
              </button>
            </div>
          )}

          {textLatin && (
            <details className="photo-transcript">
              <summary>Přepsaný text</summary>
              <pre>{textLatin}</pre>
            </details>
          )}
        </>
      )}
    </section>
  )
}
