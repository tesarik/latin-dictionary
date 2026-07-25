import type {
  Analysis,
  DictionaryResponse,
  ExtractResponse,
  SaveResponse,
} from './types'

// V dev je import.meta.env.BASE_URL '/', v prod např. '/latin-dictionary/'.
// BASE tedy vychází '/api' v dev a '/latin-dictionary/api' na hostingu.
const BASE = import.meta.env.BASE_URL.replace(/\/$/, '') + '/api'

async function request<T>(path: string, opts: RequestInit = {}): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    headers: { 'Content-Type': 'application/json' },
    ...opts,
  })
  const contentType = res.headers.get('content-type') || ''
  if (!res.ok) {
    let detail = ''
    try {
      detail = contentType.includes('json')
        ? ((await res.json()) as { error?: string }).error || ''
        : await res.text()
    } catch {
      // Tělo se nepodařilo přečíst — spadneme na `HTTP <status>` níže.
    }
    throw new Error(detail || `HTTP ${res.status}`)
  }
  // Všechny /api/*.php endpointy volané odsud vracejí JSON. Non-JSON odpověď
  // se statusem 2xx znamená rozbitý backend (např. PHP fatal vypsaný jako HTML).
  if (!contentType.includes('json')) {
    throw new Error(`Server nevrátil JSON (HTTP ${res.status})`)
  }
  return (await res.json()) as T
}

export const api = {
  analyze: (word: string): Promise<Analysis> =>
    request('/analyze.php', { method: 'POST', body: JSON.stringify({ word }) }),
  /** `image` je base64 bez hlavičky data URL. */
  extract: (image: string, mediaType: string): Promise<ExtractResponse> =>
    request('/extract.php', {
      method: 'POST',
      body: JSON.stringify({ image, mediaType }),
    }),
  dictionary: (): Promise<DictionaryResponse> => request('/dictionary.php'),
  save: (entry: Analysis): Promise<SaveResponse> =>
    request('/save.php', { method: 'POST', body: JSON.stringify(entry) }),
  // Mazání je záměrně bez frontendové podpory — slovník je jen ke čtení.
  // Endpoint backend/api/delete.php dál existuje.
  exportUrl: (): string => `${BASE}/export.php`,
}
