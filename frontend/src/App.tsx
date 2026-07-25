import { useEffect, useState } from 'react'
import WordInput from './components/WordInput'
import WordCard from './components/WordCard'
import Dictionary from './components/Dictionary'
import Message from './components/Message'
import PhotoImport from './components/PhotoImport'
import { api } from './api'
import type { Analysis, DictionaryEntry } from './types'

type Tab = 'analyza' | 'fotka' | 'slovnik'

/** V `catch` je chyba typu `unknown` — vytáhne z ní čitelnou hlášku. */
function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err)
}

export default function App() {
  const [tab, setTab] = useState<Tab>('analyza')
  const [analysis, setAnalysis] = useState<Analysis | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')
  const [entries, setEntries] = useState<DictionaryEntry[]>([])

  const loadDictionary = async (): Promise<void> => {
    try {
      const data = await api.dictionary()
      setEntries(data.entries || [])
    } catch (err) {
      setError(`Slovník se nepodařilo načíst: ${errorMessage(err)}`)
    }
  }

  useEffect(() => { loadDictionary() }, [])

  /**
   * Uloží analýzu do slovníku. Nikdy nevyhazuje — chybu si ohlásí sama, aby ji
   * `handleAnalyze()` nezaměnil za selhání analýzy.
   *
   * Slovník deduplikuje podle lemmatu (`upsert_entry` v `store.php`), takže
   * opakovaná analýza téhož slova heslo přepíše a nevznikne duplikát.
   */
  const saveToDictionary = async (data: Analysis): Promise<void> => {
    if (!data.lemma) {
      setError('Analýza nevrátila lemma, heslo nešlo uložit do slovníku.')
      return
    }
    try {
      await api.save(data)
      setInfo(`„${data.lemma}“ uloženo do slovníku.`)
      await loadDictionary()
    } catch (err) {
      setError(`Uložení do slovníku selhalo: ${errorMessage(err)}`)
    }
  }

  const handleAnalyze = async (word: string): Promise<void> => {
    setError('')
    setInfo('')
    setAnalysis(null)
    setLoading(true)
    try {
      const data = await api.analyze(word)
      setAnalysis(data)
      await saveToDictionary(data)
    } catch (err) {
      setError(`Analýza selhala: ${errorMessage(err)}`)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="app">
      <header>
        <h1>Dictionarium <span>Latinum</span></h1>
        {/* Fráze z titulních listů starých latinských slovníků: „k užitku učících se". */}
        <span className="subtitle">in usum discentium</span>
      </header>

      <nav className="tabs" role="tablist">
        <button
          role="tab"
          aria-selected={tab === 'analyza'}
          onClick={() => setTab('analyza')}
        >
          Analýza
        </button>
        <button
          role="tab"
          aria-selected={tab === 'fotka'}
          onClick={() => setTab('fotka')}
        >
          Z fotky
        </button>
        <button
          role="tab"
          aria-selected={tab === 'slovnik'}
          onClick={() => setTab('slovnik')}
        >
          Slovník <span className="count">{entries.length}</span>
        </button>
      </nav>

      {error && <Message kind="error" text={error} onClose={() => setError('')} />}
      {info && <Message kind="success" text={info} onClose={() => setInfo('')} />}

      {tab === 'analyza' && (
        <>
          <WordInput onAnalyze={handleAnalyze} loading={loading} />
          <WordCard data={analysis} />
        </>
      )}

      {tab === 'fotka' && (
        <PhotoImport
          entries={entries}
          onSaved={loadDictionary}
          onError={setError}
          onInfo={setInfo}
        />
      )}

      {tab === 'slovnik' && <Dictionary entries={entries} />}
    </div>
  )
}
