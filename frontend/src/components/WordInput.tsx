import { useState, type FormEvent } from 'react'

interface WordInputProps {
  onAnalyze: (word: string) => void
  loading: boolean
}

export default function WordInput({ onAnalyze, loading }: WordInputProps) {
  const [value, setValue] = useState('')

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const w = value.trim()
    if (!w) return
    onAnalyze(w)
  }

  return (
    <form className="input-row" onSubmit={submit}>
      <input
        type="text"
        placeholder="Zadej latinské slovo v libovolném tvaru (např. amavisti, rosae, bonum)…"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        autoFocus
        disabled={loading}
      />
      <button type="submit" className="primary" disabled={loading || !value.trim()}>
        {loading ? <><span className="spinner" />Analyzuji…</> : 'Analyzovat'}
      </button>
    </form>
  )
}
