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

function call_claude(string $word): array
{
    $apiKey = env('ANTHROPIC_API_KEY');
    if (!$apiKey) {
        throw new RuntimeException('ANTHROPIC_API_KEY is not configured');
    }
    $model = env('ANTHROPIC_MODEL', 'claude-sonnet-4-6');

    $payload = [
        'model' => $model,
        'max_tokens' => 1200,
        'system' => LATIN_SYSTEM_PROMPT,
        'messages' => [
            ['role' => 'user', 'content' => "Analyze this Latin word: " . $word],
        ],
    ];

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
        CURLOPT_TIMEOUT => 60,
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
    if (!is_array($data) || empty($data['content'][0]['text'])) {
        throw new RuntimeException('Unexpected Claude API response shape');
    }
    $text = $data['content'][0]['text'];

    $parsed = extract_json($text);
    if (!is_array($parsed)) {
        throw new RuntimeException('Claude did not return valid JSON: ' . substr($text, 0, 200));
    }
    if (isset($parsed['error'])) {
        throw new RuntimeException((string)$parsed['error']);
    }
    return $parsed;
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
