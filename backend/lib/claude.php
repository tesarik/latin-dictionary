<?php
declare(strict_types=1);

require_once __DIR__ . '/env.php';

const LATIN_SYSTEM_PROMPT = <<<'PROMPT'
You are a Latin linguistic analyzer for Czech learners. Given a Latin word in any form, return a strict JSON object analyzing it. Respond with JSON ONLY — no prose, no markdown fences.

Schema:
{
  "input": "<the input word, normalized to lowercase, macrons removed if any>",
  "lemma": "<headword citation form: for nouns 'nominative, genitive' (e.g. 'puella, puellae'); for verbs the 1sg present indicative active (e.g. 'amō'); for adjectives 'masc, fem, neut' (e.g. 'bonus, bona, bonum'); for others the standard headword>",
  "partOfSpeech": "noun|verb|adjective|adverb|pronoun|preposition|conjunction|interjection|numeral",
  "principalParts": "<for nouns: 'nom, gen (gender)'; for verbs: '1sg pres, inf, 1sg perf, supine'; for adjectives: 'masc, fem, neut'; empty string if not applicable>",
  "grammaticalCategories": {
    "declension": "1|2|3|4|5|null",
    "conjugation": "1|2|3|3io|4|null",
    "gender": "m|f|n|null",
    "case": "nom|gen|dat|acc|abl|voc|loc|null",
    "number": "sg|pl|null",
    "tense": "pres|impf|fut|perf|plup|futp|null",
    "mood": "ind|sub|imp|inf|part|ger|null",
    "voice": "act|pass|null",
    "person": "1|2|3|null"
  },
  "translationCs": "<Czech translation — main meanings, comma-separated, max 1 sentence>",
  "exampleLatin": "<short illustrative Latin sentence using the lemma (classical author preferred, but a clear made-up sentence is fine)>",
  "exampleCs": "<Czech translation of the example>",
  "notes": "<optional: if the form is ambiguous, mention alternative parses here in Czech; otherwise empty string>"
}

Rules:
- The grammaticalCategories describe the EXACT inflected form the user typed, not the lemma. Use null (not the string "null") for categories that don't apply.
- If you can't recognize the word as Latin, return an object with "error" key explaining (in Czech).
- Use Czech vocabulary for translationCs, exampleCs, and notes. Everything else in Latin or in the codes above.
- Output must be valid JSON parseable by json_decode.
PROMPT;

const EXTRACT_SYSTEM_PROMPT = <<<'PROMPT'
You read a photograph of Latin text (a textbook page, a printed edition, an inscription, handwriting) and return the Latin vocabulary found in it. Respond with JSON ONLY — no prose, no markdown fences.

Schema:
{
  "textLatin": "<the Latin text transcribed as faithfully as you can, preserving line structure with \n; empty string if you cannot read any Latin>",
  "words": [
    {
      "form": "<the word exactly as it appears in the text, lowercase, macrons kept if the print shows them>",
      "lemma": "<headword citation form: for nouns 'nominative, genitive' (e.g. 'puella, puellae'); for verbs the 1sg present indicative active (e.g. 'amō'); for adjectives 'masc, fem, neut' (e.g. 'bonus, bona, bonum'); for others the standard headword>",
      "partOfSpeech": "noun|verb|adjective|adverb|pronoun|preposition|conjunction|interjection|numeral",
      "glossCs": "<very short Czech meaning, 1-3 words>",
      "uncertain": true|false
    }
  ]
}

Rules:
- Return ONLY Latin words. Skip Czech or other modern-language commentary, translations, headings, exercise numbers, page numbers, and footnote markers.
- Deduplicate by lemma: if a word occurs several times, list it once, using the first form you saw.
- Keep the words in the order they appear in the text.
- Set "uncertain" to true when the print is unclear, damaged, or ambiguous and you are guessing at the reading. The user will review these before saving.
- The "lemma" convention must match exactly the one described above — it is used to match against an existing dictionary.
- If the photo contains no readable Latin, return {"textLatin": "", "words": []}.
- Output must be valid JSON parseable by json_decode.
PROMPT;

/**
 * Jediné místo, kde se volá Anthropic API. Vrací dekódovanou odpověď.
 *
 * `max_tokens` je strop na myšlení I odpověď dohromady. Sonnet 5 má adaptivní
 * myšlení zapnuté, když se `thinking` neuvede, takže těsný limit uřízne JSON
 * uprostřed — proto jsou limity níž velkorysé a `effort` se drží nízko.
 */
function anthropic_request(array $payload): array
{
    $apiKey = env('ANTHROPIC_API_KEY');
    if (!$apiKey) {
        throw new RuntimeException('ANTHROPIC_API_KEY is not configured');
    }
    $payload['model'] = env('ANTHROPIC_MODEL', 'claude-sonnet-5');

    $ch = curl_init('https://api.anthropic.com/v1/messages');
    curl_setopt_array($ch, [
        CURLOPT_POST => true,
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_HTTPHEADER => [
            'Content-Type: application/json',
            'x-api-key: ' . $apiKey,
            'anthropic-version: 2023-06-01',
        ],
        CURLOPT_POSTFIELDS => json_encode($payload),
        CURLOPT_TIMEOUT => 120,
    ]);

    $response = curl_exec($ch);
    $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    $err = curl_error($ch);
    curl_close($ch);

    if ($response === false) {
        throw new RuntimeException("Claude API request failed: $err");
    }
    if ($httpCode < 200 || $httpCode >= 300) {
        throw new RuntimeException("Claude API HTTP $httpCode: $response");
    }

    $data = json_decode($response, true);
    if (!is_array($data)) {
        throw new RuntimeException('Unexpected Claude API response shape');
    }
    return $data;
}

/**
 * Vytáhne z odpovědi první textový blok. Při zapnutém myšlení předchází
 * textovému bloku blok `thinking`, takže nelze brát content[0] natvrdo.
 */
function response_text(array $data): string
{
    foreach ($data['content'] ?? [] as $block) {
        if (($block['type'] ?? '') === 'text' && !empty($block['text'])) {
            return $block['text'];
        }
    }
    if (($data['stop_reason'] ?? '') === 'max_tokens') {
        throw new RuntimeException(
            'Odpověď se nevešla do limitu tokenů a byla oříznuta. '
            . 'Zkus to znovu, případně navyš max_tokens v lib/claude.php.'
        );
    }
    throw new RuntimeException('Unexpected Claude API response shape');
}

function decode_or_fail(string $text): array
{
    $parsed = extract_json($text);
    if (!is_array($parsed)) {
        throw new RuntimeException('Claude did not return valid JSON: ' . substr($text, 0, 200));
    }
    if (isset($parsed['error'])) {
        throw new RuntimeException((string)$parsed['error']);
    }
    return $parsed;
}

function call_claude(string $word): array
{
    $data = anthropic_request([
        'max_tokens' => 4000,
        // Rozbor jednoho tvaru je dobře vymezená úloha — nízké úsilí stačí
        // a drží cenu dole.
        'output_config' => ['effort' => 'low'],
        'system' => LATIN_SYSTEM_PROMPT,
        'messages' => [
            ['role' => 'user', 'content' => "Analyze this Latin word: " . $word],
        ],
    ]);
    return decode_or_fail(response_text($data));
}

/**
 * Přečte latinská slova z fotky. Vrací `textLatin` a `words`.
 *
 * Obrázek přichází jako base64. Zmenšuje se už v prohlížeči — jednak kvůli
 * limitu `post_max_size` na hostingu, jednak proto, že cena za obrázek roste
 * s rozlišením.
 */
function call_claude_vision(string $base64Image, string $mediaType): array
{
    $data = anthropic_request([
        // Přepis stránky je delší výstup než rozbor jednoho slova.
        'max_tokens' => 8000,
        // Čtení fotky je těžší úloha než rozbor tvaru, proto o stupeň výš.
        'output_config' => ['effort' => 'medium'],
        'system' => EXTRACT_SYSTEM_PROMPT,
        'messages' => [
            ['role' => 'user', 'content' => [
                ['type' => 'image', 'source' => [
                    'type' => 'base64',
                    'media_type' => $mediaType,
                    'data' => $base64Image,
                ]],
                ['type' => 'text', 'text' => 'Read the Latin vocabulary from this photo.'],
            ]],
        ],
    ]);
    return decode_or_fail(response_text($data));
}

function extract_json(string $text): ?array
{
    $text = trim($text);
    if (preg_match('/^```(?:json)?\s*(.+?)\s*```$/s', $text, $m)) {
        $text = $m[1];
    }
    $decoded = json_decode($text, true);
    if (is_array($decoded)) return $decoded;
    $start = strpos($text, '{');
    $end = strrpos($text, '}');
    if ($start !== false && $end !== false && $end > $start) {
        $candidate = substr($text, $start, $end - $start + 1);
        $decoded = json_decode($candidate, true);
        if (is_array($decoded)) return $decoded;
    }
    return null;
}
