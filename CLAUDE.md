# Latin Dictionary — instrukce pro Claude

Tento dokument je nejdřív čtený, když Claude začne v tomto repu pracovat. Obsahuje záměr aplikace, architektonická pravidla, dev workflow, deploy poznámky a git workflow. Než cokoli změníš, zkontroluj že nový kód těmto pravidlům odpovídá.

## Rychlá orientace

- **Repo**: `github.com/tesarik/latin-dictionary`, hlavní větev `main`
- **Nasazení**: aplikace běží v **podadresáři** `/latin-dictionary/` na libovolné doméně — `https://<doména>/latin-dictionary/` (viz Deploy). Doména není nikde v kódu zadrátovaná.
- **Lokální cesta**: `/home/jtdg86/github/latin-dictionary/`
- **Uživatel**: Jaroslav Tesařík (`jaroslav.tesarik@cleverfarm.ag`) — český, aplikaci používá on sám ke studiu latiny
- **Historie**: Projekt začal jako `latin-agent`; v červenci 2026 byl přejmenován a přesunut do `latin-dictionary/` s GitHub repem. Kompletní historie změn je v `CHANGELOG.md`.

## Účel aplikace

Webová aplikace, do které uživatel zadá latinské slovo v libovolném tvaru. Aplikace pomocí LLM (Claude API) vrátí:

- **lemma** (slovníkový tvar) a **principal parts** (např. `puella, puellae`, nebo `amō, amāre, amāvī, amātum`)
- **gramatické kategorie konkrétního zadaného tvaru** (deklinace/konjugace, pád, číslo, rod, čas, modus, slovesný rod, osoba)
- **český překlad**
- **příkladovou větu** v latině s českým překladem

Uživatel pak slovo uloží do JSON slovníku a kdykoli si může vyexportovat **TSV soubor pro Anki**.

## Architektura

Dvě části, oddělené disciplinovaně:

```
latin-dictionary/
├── frontend/        # Vite + React 18 + TypeScript SPA, buildí se do dist/
│   ├── tsconfig.json                # jen references na app/node projekty
│   ├── tsconfig.app.json            # src/ — strict, noUncheckedIndexedAccess
│   ├── tsconfig.node.json           # vite.config.ts
│   └── src/
│       ├── App.tsx                  # záložky Analýza/Z fotky/Slovník, stav, propojení API
│       ├── api.ts                   # typovaný fetch wrapper kolem /api/*.php
│       ├── types.ts                 # Analysis, DictionaryEntry, kódové uniony
│       ├── grammar.ts               # kódy → zkratky, formTags/lemmaTags, baseForm
│       ├── styles.css               # vlastní CSS, žádný framework
│       └── components/
│           ├── WordInput.tsx        # vstupní pole
│           ├── WordCard.tsx         # výsledek analýzy (ukládá se automaticky)
│           ├── PhotoImport.tsx      # import z fotky (přepis → výběr → analýza)
│           ├── Message.tsx          # zelená/červená hláška se zavíráním
│           └── Dictionary.tsx       # rejstřík hesel (read-only), hledání, export
└── backend/         # čisté PHP 8, žádné Composer závislosti
    ├── api/         # veřejné HTTP endpointy
    │   ├── analyze.php       (POST {word})        → analýza slova přes Claude
    │   ├── extract.php       (POST {image})       → přečte latinská slova z fotky
    │   ├── dictionary.php    (GET)                → načti slovník
    │   ├── save.php          (POST entry)         → upsert podle lemma
    │   ├── delete.php        (POST {id})
    │   └── export.php        (GET)                → stáhne TSV pro Anki
    ├── lib/         # internal — chráněno .htaccess před přímým HTTP
    │   ├── env.php           # loader .env (žádné Dotenv lib)
    │   ├── claude.php        # volání Anthropic API přes cURL
    │   ├── store.php         # JSON storage s flock zámkem
    │   └── cors.php          # CORS + JSON helpery
    ├── data/        # writable, chráněno .htaccess — sem se ukládá dictionary.json
    └── .env         # ANTHROPIC_API_KEY, ANTHROPIC_MODEL, DICTIONARY_PATH
```

## Klíčové konstantní zákazy / pravidla

**1. Backend MUSÍ zůstat čisté PHP, bez Composeru.** Aplikace běží na sdíleném hostingu, kde Composer ani jiné runtimy (Node, Python) nejsou zaručené. Pokud bys chtěl nové závislosti, najdi PHP řešení bez závislostí — cURL pro HTTP, native `json_encode`/`json_decode`, native `flock` pro souborové zámky, atd.

**2. LLM volání je pouze v `backend/lib/claude.php`.** API klíč nikdy nesmí do frontend kódu. Veškerá komunikace s Claude API jde přes backend.

**3. Frontend → backend výhradně přes `/api/*.php`.** Žádné jiné URL. Cesta k API se skládá z `import.meta.env.BASE_URL + 'api'` (viz `frontend/src/api.ts`), takže funguje v dev (`/api/*`) i v podadresáři (`/latin-dictionary/api/*`). V dev režimu Vite proxyuje `/api/*` na `VITE_API_PROXY` (default `http://localhost:8000`).

**4. UI texty jsou česky.** Uživatel je Čech a aplikace je pro české studenty latiny. Latinská slova samozřejmě nepřekládej, ale popisky tlačítek, chybové hlášky, gramatické zkratky atd. patří do češtiny. Výjimkou je záhlaví — název `Dictionarium Latinum` a podtitul `in usum discentium` jsou vědomá latinská ozdoba ve stylu titulních listů starých slovníků, sázená patkovou kurzívou. Nepřekládej je a nerozšiřuj latinu do zbytku rozhraní.

**5. Gramatické kategorie používají kódy z `claude.php` systémového promptu.** `noun|verb|adjective|...` pro POS, `nom|gen|dat|acc|abl|voc|loc` pro pád, atd. Mapování na české zkratky je výhradně ve `frontend/src/grammar.ts` a `backend/api/export.php` — kódy jsou jediná „pravda". Komponenty si zkratky nemapují samy, berou je z `grammar.ts`.


**6. Anki export je TSV s `#separator:tab` a `#html:true` hlavičkou.** Anki to umí importovat napřímo. Přední strana = lemma, zadní strana = HTML s překladem + tvary + gramatika + příklad.

**7. Slovník deduplikuje podle lemma.** `entry_id_for($lemma)` je sha1 z lowercase lemmatu, upsert. Pokud uživatel uloží stejné slovo dvakrát, druhá analýza přepíše první.

**8. Uložené `grammaticalCategories` popisují zadaný tvar, ne lemma.** `puella` uložená z tvaru `puellae` má `case: 'gen'`. Proto `grammar.ts` rozlišuje dvě funkce: `formTags()` pro kartu analýzy (všechny kategorie zadaného tvaru) a `lemmaTags()` pro rejstřík ve slovníku (jen to, co je vlastností hesla — u substantiv deklinace + rod, u sloves konjugace, u ostatních jen slovní druh). Adjektiva dostávají záměrně jen slovní druh: jejich uložená deklinace závisí na rodu zadaného tvaru (`bonum` → 2., `magnārum` → 1.), takže by rejstřík mátla.

**9. Vizuální jazyk: monochrom, bezpatkové písmo, barva jen kde nese význam.** Paleta v `:root` ve `styles.css` je bílá, černá a tóny šedé; odlišení nesou váha písma, velikost, kurzíva a odstín. Barva je povolená přesně na dvou místech: hlášky (`--ok` zelená / `--err` červená — šedá nerozliší „povedlo se" od „nepovedlo se") a primární akční tlačítka (`--action` červená). Záložky, odznaky, štítky a oddělovače zůstávají černobílé. Nezaváděj patková písma ani další barvy.

**10. Slovník je jen ke čtení.** Záložka Slovník needituje ani nemaže — frontend proto vůbec nemá `api.remove()`. Endpoint `backend/api/delete.php` zůstává funkční pro případnou budoucí správu.

**11. Frontend je TypeScript ve `strict` režimu.** `src/types.ts` zrcadlí schéma ze systémového promptu v `lib/claude.php` — když se mění prompt, musí se změnit i typy (a naopak). Data ale přicházejí z LLM přes netypovaný JSON, takže typy jsou **kontrakt, ne garance**: pole gramatických kategorií jsou volitelná i nullable a překlad kódů na českou zkratku (`label()` v `grammar.ts`) má fallback pro hodnotu mimo schéma. Před commitem pouštěj `npm run typecheck` (`npm run build` ho spouští automaticky).

**12. Import z fotky je dvoufázový a je to záměr.** `extract.php` vrátí z fotky jen přehled slov (tvar, lemma, krátký význam), teprve vybraná projdou běžnou `analyze.php`. Nespojuj to do jednoho volání: plná analýza celé stránky se nevejde do limitu tokenů, platilo by se i za slova, která už ve slovníku jsou, a špatně přečtené slovo by se uložilo bez možnosti opravy. Obrázek se zmenšuje **v prohlížeči** (canvas v `PhotoImport.tsx`) — GD extension na sdíleném hostingu není zaručená a base64 by jinak narazil na `post_max_size`.

## LLM model

Default model je `claude-sonnet-5` (konfigurovatelné v `.env` přes `ANTHROPIC_MODEL`). Vybraný kvůli vysokému rozlišení obrázků — 2576 px na delší hraně proti 1568 px u Sonnetu 4.6, což je u vyfoceného textu znát. Pokud se model změní, prozkoumat:
- udržet system prompty ve `lib/claude.php` aktualizované se schématem, které frontend očekává (`WordCard.tsx` čte `lemma`, `principalParts`, `grammaticalCategories.*`, `translationCs`, `exampleLatin`, `exampleCs`, `notes`; `PhotoImport.tsx` čte `textLatin` a `words[]`)
- **`max_tokens` je strop na myšlení I odpověď dohromady.** Sonnet 5 má adaptivní myšlení zapnuté, když se parametr `thinking` neuvede — na Sonnetu 4.6 to znamenalo naopak žádné myšlení, takže těsný limit uřízne JSON uprostřed. Proto je `max_tokens` 4000 pro analýzu a 8000 pro čtení fotky a `response_text()` hlásí oříznutí srozumitelnou hláškou místo záhadného parse erroru.
- `output_config.effort` drží cenu dole: `low` pro rozbor jednoho tvaru (dobře vymezená úloha), `medium` pro čtení fotky (těžší). Při změně modelu ověř, že jsou úrovně podporované.

## Dev workflow

```bash
# 1) první setup
cp backend/.env.example backend/.env   # doplň ANTHROPIC_API_KEY
cp frontend/.env.example frontend/.env # default VITE_API_PROXY stačí

# 2) backend (vyžaduje lokální php, na hostingu netřeba)
php -S localhost:8000 -t backend

# 3) frontend
cd frontend
npm install
npm run dev    # http://localhost:5173

# 4) kontrola typů (build ji dělá taky, tohle je rychlejší smyčka)
npm run typecheck

# 5) build pro deploy (VITE_BASE_PATH podle cíle)
VITE_BASE_PATH=/latin-dictionary/ npm run build  # → frontend/dist/
```

## Git workflow

- **Nikdy necommituj rovnou do `main`.** Vytvoř feature větev (`feat/xxx`, `fix/xxx`, `chore/xxx`), pushni ji a otevři PR na GitHubu (`gh pr create`).
- Uživatel používá terminologii „MR" (GitLab), ale repo je na GitHubu — jde tedy o PR.
- Commit messages: krátký imperativ v první řádce, těla podle potřeby. Přidávej `Co-Authored-By: Claude Opus 4.7 (1M context) <noreply@anthropic.com>` (viz systémové pokyny).
- `git add` explicitně po souborech/složkách, ne `-A`. `dictionary.json` je v `.gitignore` a nesmí se commitnout.
- Změny zaznamenávej do `CHANGELOG.md` (sekce `[Unreleased]`, Keep a Changelog formát, datum YYYY-MM-DD).

## Deploy

Aplikace je nasazená v **podadresáři** `/latin-dictionary/` — na jakékoli doméně, tedy `https://<doména>/latin-dictionary/`. Doména se nikde nekonfiguruje (žádné absolutní URL v kódu ani v `.env`); jediné, na čem záleží, je cesta podadresáře. To znamená:

1. Build musí proběhnout s `VITE_BASE_PATH=/latin-dictionary/`, jinak se assety načítají ze špatné cesty (bílá stránka).
2. `frontend/src/api.ts` používá `import.meta.env.BASE_URL`, takže volání API automaticky dostane prefix `/latin-dictionary/api/*`.

Cílová struktura na hostingu:

```
public_html/latin-dictionary/       ← web root podadresáře
├── index.html + assets/…           (obsah frontend/dist/)
├── api/                            (obsah backend/api/)
├── lib/                            (obsah backend/lib/)
│   └── .htaccess                   Require all denied
├── data/                           prázdné, writable pro PHP (chmod 775)
│   └── .htaccess                   Require all denied
├── .env                            s ANTHROPIC_API_KEY (chmod 600)
└── .htaccess                       z backend/.htaccess (chrání .env)
```

`data/` a `lib/` mají vlastní `.htaccess` s `Require all denied`, aby nešly přímo přes HTTP. `data/dictionary.json` musí být zapisovatelné PHP procesem.

Ověření po nasazení:
(`<doména>` nahraď skutečným hostem, kam se nasazovalo)

- `https://<doména>/latin-dictionary/` → aplikace naběhne
- `https://<doména>/latin-dictionary/api/dictionary.php` → `{"entries":[]}`
- `https://<doména>/latin-dictionary/.env` → 403 Forbidden

## Konvence při změnách

- **Bug fix v analýze**: pravděpodobně problém v systémovém promptu (`lib/claude.php`), v parsování odpovědi (`extract_json`) nebo v renderování (`WordCard.tsx`). Vždy si pusť skutečnou analýzu reálného slova, ne jen unit-test.
- **Nové pole v záznamu**: přidat do schématu systémového promptu, do `save.php` (kopírování z body), do `WordCard.tsx` (zobrazení), do `export.php` (Anki back side). Stará uložená data zůstávají kompatibilní díky `??` defaultům.
- **Nový endpoint**: vytvoř soubor v `backend/api/`, zavolej `setup_cors()` a `read_json_body()` z `lib/cors.php`. Přidej method do `frontend/src/api.ts` (včetně návratového typu v `src/types.ts`).
- **Nepoužívej build kroky v PHP**. Žádné `npm run build` na hostingu, žádný transpiler. PHP soubory se nahrávají tak, jak jsou.

## Co aplikace **nedělá** (záměrně)

- Žádné uživatelské účty / autentizace. Pokud potřeba, řeší se na úrovni hostingu (HTTP Basic, IP whitelist) nebo lze později doplnit jednoduchý heslový gate v `setup_cors()`.
- Žádná databáze. JSON soubor stačí pro typický rozsah (stovky až tisíce slov). Pokud bude potřeba víc, přepnout na SQLite (PDO, bez extension navíc). `load_dictionary()` nikdy nevrací prázdný slovník jako náhradu za nečitelná data — poškozený soubor odloží na `dictionary.json.corrupt-<datum>` a vyhodí chybu, protože tichý prázdný slovník by první další uložení přepsalo. Tuhle pojistku nerozbíjej.
- Žádný `.apkg` Anki balíček — jen TSV. `.apkg` by vyžadoval SQLite + ZIP + binární media handling, což na sdíleném PHP hostingu bývá křehké.
- Žádné automatické dohledávání citací z klasických autorů. LLM si může vymyslet ilustrativní větu — to je úmysl, ne chyba.
