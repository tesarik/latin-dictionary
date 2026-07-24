# Changelog

Všechny významné změny v tomto projektu se zaznamenávají do tohoto souboru.

Formát vychází z [Keep a Changelog](https://keepachangelog.com/cs/1.1.0/),
projekt používá [semantické verzování](https://semver.org/lang/cs/).

## [Unreleased]

### Added

- Podpora nasazení do podadresáře — nová proměnná `VITE_BASE_PATH` v `frontend/.env` (např. `/latin-dictionary/`), Vite build ji použije jako `base` a URL k API se automaticky prefixují.
- **TypeScript ve frontendu** — `tsconfig.json` (references) + `tsconfig.app.json` a `tsconfig.node.json`, režim `strict` včetně `noUncheckedIndexedAccess`, `noUnusedLocals` a `noUnusedParameters`.
- `frontend/src/types.ts` — datové typy zrcadlící schéma ze systémového promptu v `backend/lib/claude.php`: `Analysis`, `DictionaryEntry`, `GrammaticalCategories`, kódové uniony (`PartOfSpeech`, `Case`, `Tense`, `Mood`, …) a tvary odpovědí endpointů.
- Nový skript `npm run typecheck` (`tsc -b`); `npm run build` teď kontrolu typů spouští před `vite build`, takže typová chyba build zastaví.
- Devdependencies `typescript`, `@types/react`, `@types/react-dom`, `@types/node`.
- **Záložky Analýza / Slovník** — `App.tsx` drží aktivní záložku v lokálním stavu (žádný router, žádná nová závislost), počet hesel je jako odznak v názvu záložky.
- `frontend/src/grammar.ts` — nový sdílený modul pro překlad gramatických kódů na české zkratky. Rozlišuje `formTags()` (kategorie zadaného tvaru, pro kartu analýzy) a `lemmaTags()` (kategorie platné pro heslo, pro rejstřík ve slovníku).
- Slovník ukazuje gramatickou kategorii podle slovního druhu — u substantiv deklinaci a rod, u sloves konjugaci, u ostatních jen slovní druh.
- Slovník má abecední oddělovače podle prvního písmene hesla (bez makronů a diakritiky).
- Řádek slovníku lze rozkliknout: odklopí příkladovou větu s překladem a poznámku k nejednoznačnosti tvaru. Řádek je `<button>` s `aria-expanded`, takže funguje i z klávesnice.
- `frontend/src/components/Message.tsx` — hláška se zavíracím křížkem (`aria-label`, `role="alert"` u chyby a `role="status"` u potvrzení).

### Changed

- Frontend přepsán z JS/JSX do TS/TSX — `api.js` → `api.ts`, `main.jsx` → `main.tsx`, `App.jsx` → `App.tsx`, `components/{WordInput,WordCard,Dictionary}.jsx` → `.tsx`, `vite.config.js` → `vite.config.ts`. `index.html` odkazuje na `/src/main.tsx`. Importy už neuvádějí přípony souborů.
- `frontend/src/api.ts` používá `import.meta.env.BASE_URL` místo hardcoded `/api`, aby fungoval jak v dev, tak v podadresáři na hostingu. Wrapper `request()` je generický a vrací typovanou odpověď.
- `frontend/vite.config.ts` čte `VITE_BASE_PATH` (aplikuje se pouze při buildu, dev server běží vždy na `/`).
- `WordCard.tsx` — mapy kódů na české zkratky jsou typované jako `Record<Kód, string>` a překlad prochází helperem `label()`, který drží dosavadní fallback na surový kód mimo schéma. Sestavení tagů (`buildTags`) přepsáno na deklarativní seznam, výstup je nezměněný.
- `App.tsx` — chyby z `catch` (typ `unknown`) prochází helperem `errorMessage()`, hlášky zůstávají v češtině.
- Dokumentace: `CLAUDE.md` má nové pravidlo 8 (frontend je strict TypeScript, `types.ts` zrcadlí prompt), aktualizovaný strom souborů a odkazy na `.ts`/`.tsx`.
- `CLAUDE.md` už neobsahuje konkrétní produkční domény — aplikace běží v podadresáři `/latin-dictionary/` na libovolném hostu.
- **Slovník je jen ke čtení** a žije na vlastní záložce — mazání je z frontendu odstraněné včetně `api.remove()` a typu `DeleteResponse`. Endpoint `backend/api/delete.php` zůstává funkční.
- Heslo v rejstříku se zobrazuje v základním tvaru (první člen citačního zápisu — `puella, puellae` → `puella`), celý zápis nese řádek variant. Dřív se u adjektiv a zájmen lemma a principal parts doslova opakovaly.
- `WordCard.tsx` už si nemapuje zkratky sám, bere je z `grammar.ts`.
- Rejstřík je dvousloupcový: vlevo latina (heslo + varianty), vpravo český význam + gramatika.
- Tlačítko exportu přejmenované z „Export Anki (CSV)" na „Export do Anki" — export je TSV, ne CSV.
- Aplikace se v hlavičce a v `<title>` jmenuje **Dictionarium Latinum** (dřív „Latin Agent", což bylo dědictví původního názvu repa `latin-agent`). Podtitul je `in usum discentium` — fráze z titulních listů starých latinských slovníků, sázená patkovou kurzívou. Zbytek rozhraní zůstává český.
- `frontend/package.json` — `name` z `latin-agent-frontend` na `latin-dictionary-frontend`.
- Ze slovníku zmizelo tlačítko „Obnovit" — data se načítají při startu a po každém uložení, takže bylo nadbytečné. Odpadl tím i prop `onReload`.
- **Slovo se po analýze ukládá automaticky.** Tlačítko „Uložit do slovníku" zmizelo, `WordCard` už nemá žádné akce a bere jen `data`. Z `App.tsx` odpadl stav `saving`/`savedId`; ukládání řeší `saveToDictionary()`, která chybu ohlásí sama, aby ji `handleAnalyze()` nezaměnil za selhání analýzy. Duplikáty nehrozí — slovník deduplikuje podle lemmatu.
- Z karty analýzy zmizel řádek „Vstup: …" — byl redundantní se vstupním polem přímo nad kartou a nesl jediný inline styl v kódu.
- **Vzhled překlopen do monochromu** — bílá, černá a tóny šedé, bezpatkové písmo, žádné patky ani teplá „manuskriptová" paleta. Odlišení nesou váha písma, velikost, kurzíva a odstín šedé. Písmo je celkově větší (základ 17 px, `line-height` 1.6).
- Barva zůstala jen tam, kde nese význam: hlášky (zelená/červená) a primární akční tlačítka (červená). Záložky, odznaky a štítky jsou černobílé. Pravidlo je zapsané v `CLAUDE.md` (pravidlo 9) i v komentáři `:root` ve `styles.css`.
- Hlášky jde zavřít křížkem.
- Focus na vstupních polích už není `box-shadow`, ale ostrý `outline` — rozostřený stín kolem širokého pole (které má `autoFocus`) působil jako stín kolem celé stránky.

### Fixed

- `api.ts` hlásí chybu, když endpoint vrátí se statusem 2xx něco jiného než JSON (typicky PHP fatal error vypsaný jako HTML). Dřív se v takovém případě vracel objekt `Response`, což se projevilo až jako prázdný slovník bez chybové hlášky.

## [0.1.0] — 2026-05-22

První funkční verze — analýza latinského slova přes Claude API, JSON slovník a Anki export.

### Added

- **Frontend** (Vite + React 18) v `frontend/`
  - `WordInput` — vstupní pole pro libovolný tvar latinského slova
  - `WordCard` — zobrazení výsledku analýzy: lemma, principal parts, gramatické kategorie konkrétního tvaru, český překlad, příkladová věta, tlačítko „Uložit do slovníku"
  - `Dictionary` — abecedně řazený seznam uložených slov, hledání, mazání jednotlivých záznamů, tlačítko pro Anki export
  - `api.js` — thin fetch wrapper kolem `/api/*.php`
  - vlastní CSS bez frameworku (manuskript-inspirovaná paleta)
- **Backend** (čisté PHP 8, bez Composer závislostí) v `backend/`
  - `lib/env.php` — minimalistický loader `.env`
  - `lib/claude.php` — volání Anthropic API přes cURL, systémový prompt vrací strukturované JSON
  - `lib/store.php` — JSON file storage s `flock` zámkem, dedupe podle lemma (sha1 hash)
  - `lib/cors.php` — CORS pro lokální dev, JSON helpery
  - endpointy: `analyze.php`, `dictionary.php`, `save.php`, `delete.php`, `export.php`
  - `.htaccess` chrání `lib/`, `data/` a `.env` před přímým HTTP přístupem
- **Anki export** — TSV soubor s `#separator:tab` a `#html:true` hlavičkou, přední strana = lemma, zadní = HTML s překladem, principal parts, gramatickou kategorií a příkladovou větou
- **Vite dev proxy** — `/api/*` se v dev režimu proxyuje na `VITE_API_PROXY` (default `http://localhost:8000`)
- **`CLAUDE.md`** s instrukcemi pro AI asistenty (architektura, konvence, deploy)

### Configuration

- `ANTHROPIC_API_KEY` — povinný API klíč (`.env`)
- `ANTHROPIC_MODEL` — default `claude-sonnet-4-6`
- `DICTIONARY_PATH` — default `../data/dictionary.json` (relativní vůči `backend/`)
- `VITE_API_PROXY` — default `http://localhost:8000`

### Constraints

- Backend musí zůstat čisté PHP bez Composeru (sdílený hosting)
- LLM klíč nikdy nesmí do frontend kódu
- Žádná databáze — JSON storage stačí
- Frontend texty v češtině, gramatické kódy v interním formátu

[Unreleased]: ../../compare/v0.1.0...HEAD
[0.1.0]: ../../releases/tag/v0.1.0
