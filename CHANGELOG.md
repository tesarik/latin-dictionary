# Changelog

Všechny významné změny v tomto projektu se zaznamenávají do tohoto souboru.

Formát vychází z [Keep a Changelog](https://keepachangelog.com/cs/1.1.0/),
projekt používá [semantické verzování](https://semver.org/lang/cs/).

## [Unreleased]

### Added

- **Import slovíček z fotky.** Nová záložka „Z fotky": vyfotíš stránku s latinským textem, aplikace z ní přečte slova a ty zaškrtneš, která se mají rozebrat a uložit.
- `backend/api/extract.php` + `call_claude_vision()` v `lib/claude.php` — obrázek jde do modelu jako `image` blok kódovaný base64. Endpoint hlídá formát (JPEG/PNG/GIF/WebP), velikost (6 MB base64) i platnost kódování a umí přijmout i celé data URL.
- `frontend/src/components/PhotoImport.tsx` — `<input capture="environment">` otevře na mobilu rovnou fotoaparát; obrázek se **v prohlížeči** zmenší přes canvas na 2576 px delší hrany a překóduje na JPEG.
- Slova, která už ve slovníku jsou, se v seznamu ztlumí a nejdou vybrat (porovnává se základní tvar lemmatu bez ohledu na velikost písmen). Model označuje nejistá čtení, ta jsou v seznamu vyznačená.
- `baseForm()` a `lemmaKey()` v `grammar.ts` — sdílené mezi rejstříkem a importem z fotky.

### Changed

- **Default model je `claude-sonnet-5`** (dřív `claude-sonnet-4-6`). Důvod je vysoké rozlišení obrázků: 2576 px na delší hraně proti 1568 px, což je u vyfoceného textu znát.
- **`max_tokens` navýšeno na 4000 (analýza) a 8000 (čtení fotky).** Sonnet 5 má adaptivní myšlení zapnuté, když se parametr `thinking` neuvede — na Sonnetu 4.6 to znamenalo naopak žádné myšlení. Protože `max_tokens` je strop na myšlení i odpověď dohromady, původních 1200 by JSON odpověď uřízlo uprostřed.
- `output_config.effort` nastaven explicitně: `low` pro rozbor jednoho tvaru, `medium` pro čtení fotky. Drží cenu dole u úloh, kde vysoké úsilí nic nepřidá.
- `lib/claude.php` refaktorován: volání API je v `anthropic_request()`, čtení textu z odpovědi v `response_text()` (přeskočí blok `thinking` a u oříznuté odpovědi hlásí srozumitelnou chybu místo parse erroru).

## [0.1.1] — 2026-07-25

Opravné vydání — ztráta dat u poškozeného slovníku a rozbité rozvržení na mobilu.

### Fixed

- **Tlačítko „Analyzovat" přetékalo mimo obrazovku na mobilu.** Vstupní pole je flex položka s výchozím `min-width: auto`, takže se nezmenšilo pod svou vlastní šířku (`input` má implicitní `size=20`, tj. ~297 px) a tlačítko vytlačilo ven — na displeji širokém 390 px končilo na 442 px, celá stránka se posouvala do stran. Řeší `min-width: 0` na vstupním poli.
- Zavírací křížek u hlášky měl dotykový cíl 25×24 px. Teď má 44×44 px; samotný křížek zůstal stejně velký a výška pruhu se nezměnila.
- **Poškozený `dictionary.json` už nevede ke ztrátě dat.** `load_dictionary()` dřív tiše vrátil prázdný slovník, kdykoli se soubor nepodařilo přečíst jako JSON se seznamem hesel — a první další uložení ho přepsalo. Teď se soubor odloží vedle jako `dictionary.json.corrupt-<datum>` a chyba se ohlásí uživateli včetně názvu záložního souboru. Na původní cestě soubor nezůstane, takže další požadavek vrátí prázdný slovník a aplikace jede dál; chyba se objeví jednou.
- Když slovník existuje, ale nejde přečíst (typicky práva), `load_dictionary()` vyhodí chybu místo tichého prázdného slovníku. Soubor se v tom případě **nepřesouvá** — nedá se přečíst, takže se s ním nemanipuluje.

### Changed

- Mobilní rozvržení: pod 640 px se nástrojová lišta slovníku skládá pod sebe a export je přes celou šířku (dřív se zalomil na vlastní řádek a zůstal osamocený vlevo). Pod 480 px jde tlačítko „Analyzovat" pod vstupní pole, obojí přes celou šířku, a zmenší se okraje stránky i velikost názvu.

## [0.1.0] — 2026-07-24

První vydání — analýza latinského slova v libovolném tvaru přes Claude API, slovník na vlastní záložce a export do Anki.

### Added

- **Frontend** (Vite + React 18 + TypeScript ve `strict` režimu) v `frontend/`, dvě záložky:
  - **Analýza** — `WordInput` pro zadání latinského slova v libovolném tvaru a `WordCard` s výsledkem: lemma, principal parts, gramatické kategorie zadaného tvaru, český překlad, příkladová věta a poznámka k nejednoznačnosti tvaru. Slovo se po analýze ukládá do slovníku automaticky.
  - **Slovník** — abecední rejstřík jen ke čtení: heslo v základním tvaru, varianty, český význam a gramatická kategorie podle slovního druhu. Hledání, abecední oddělovače podle prvního písmene a rozklikávací detail s příkladovou větou a poznámkou. Tlačítko exportu do Anki.
  - `api.ts` — typovaný fetch wrapper kolem `/api/*.php`; cesta se skládá z `import.meta.env.BASE_URL`, takže funguje v dev i v podadresáři
  - `types.ts` — datové typy zrcadlící schéma systémového promptu z `backend/lib/claude.php`
  - `grammar.ts` — jediné místo, kde se gramatické kódy mapují na české zkratky; `formTags()` pro kategorie zadaného tvaru, `lemmaTags()` pro kategorie platné pro heslo
  - `Message.tsx` — hláška se zavíracím křížkem, `role="alert"` u chyby a `role="status"` u potvrzení
  - vlastní monochromatické CSS bez frameworku, bezpatkové písmo
- **Backend** (čisté PHP 8, bez Composer závislostí) v `backend/`
  - `lib/env.php` — minimalistický loader `.env`
  - `lib/claude.php` — volání Anthropic API přes cURL, systémový prompt vrací strukturované JSON
  - `lib/store.php` — JSON file storage s `flock` zámkem, dedupe podle lemma (sha1 hash)
  - `lib/cors.php` — CORS pro lokální dev, JSON helpery
  - endpointy: `analyze.php`, `dictionary.php`, `save.php`, `delete.php`, `export.php`
  - `.htaccess` chrání `lib/`, `data/` a `.env` před přímým HTTP přístupem
- **Anki export** — TSV soubor s `#separator:tab` a `#html:true` hlavičkou, přední strana = lemma, zadní = HTML s překladem, principal parts, gramatickou kategorií a příkladovou větou
- **Nasazení do podadresáře** — `VITE_BASE_PATH` (např. `/latin-dictionary/`) se při buildu použije jako `base` a URL k API se automaticky prefixují. Konkrétní doména není nikde v kódu ani v konfiguraci.
- **Vite dev proxy** — `/api/*` se v dev režimu proxyuje na `VITE_API_PROXY` (default `http://localhost:8000`)
- **Kontrola typů** — `npm run typecheck` (`tsc -b`); `npm run build` ji spouští před `vite build`, takže typová chyba build zastaví
- **`CLAUDE.md`** s instrukcemi pro AI asistenty (architektura, konvence, deploy)

### Configuration

- `ANTHROPIC_API_KEY` — povinný API klíč (`.env`)
- `ANTHROPIC_MODEL` — default `claude-sonnet-4-6`
- `DICTIONARY_PATH` — default `../data/dictionary.json` (relativní vůči `backend/`)
- `VITE_API_PROXY` — default `http://localhost:8000`
- `VITE_BASE_PATH` — podadresář pro build, default `/`

### Constraints

- Backend musí zůstat čisté PHP bez Composeru (sdílený hosting)
- LLM klíč nikdy nesmí do frontend kódu
- Žádná databáze — JSON storage stačí
- Frontend texty v češtině, gramatické kódy v interním formátu
- Slovník je jen ke čtení; frontend nemá `api.remove()`, endpoint `delete.php` zůstává funkční
- Vzhled je monochromatický a bezpatkový, barva jen u hlášek a primárních akčních tlačítek

### Poznámky k vývoji

Projekt začal v květnu 2026 jako `latin-agent` s frontendem v JS/JSX a teplou „manuskriptovou" paletou. Před tímto vydáním prošel revizí:

- frontend přepsán z JS/JSX do TS/TSX (`api.js` → `api.ts`, `main.jsx` → `main.tsx`, `App.jsx` → `App.tsx`, komponenty → `.tsx`, `vite.config.js` → `vite.config.ts`); `strict` včetně `noUncheckedIndexedAccess`, `noUnusedLocals` a `noUnusedParameters`
- slovník přesunut na vlastní záložku a zamčen jen ke čtení — mazání odstraněné z frontendu včetně `api.remove()` a typu `DeleteResponse`
- heslo v rejstříku se zobrazuje v základním tvaru (`puella, puellae` → `puella`); dřív se u adjektiv a zájmen lemma a principal parts doslova opakovaly
- ukládání po analýze zautomatizované, tlačítko „Uložit do slovníku" odstraněné
- vzhled překlopen do monochromu s bezpatkovým písmem a větší velikostí (základ 17 px)
- aplikace přejmenovaná z „Latin Agent" na **Dictionarium Latinum** s podtitulem `in usum discentium`
- tlačítko exportu přejmenované z „Export Anki (CSV)" na „Export do Anki" — export je TSV, ne CSV
- opraveno: `api.ts` hlásí chybu, když endpoint vrátí se statusem 2xx něco jiného než JSON (typicky PHP fatal vypsaný jako HTML). Dřív se vracel objekt `Response`, což se projevilo až jako tiše prázdný slovník bez hlášky.

[Unreleased]: ../../compare/0.1.1...HEAD
[0.1.1]: ../../compare/0.1.0...0.1.1
[0.1.0]: ../../releases/tag/0.1.0
