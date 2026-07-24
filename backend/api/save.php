<?php
declare(strict_types=1);

require_once __DIR__ . '/../lib/cors.php';
require_once __DIR__ . '/../lib/store.php';

setup_cors();

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    send_error('POST required', 405);
}

$body = read_json_body();
if (empty($body['lemma'])) {
    send_error('lemma is required');
}

$entry = [
    'input' => (string)($body['input'] ?? ''),
    'lemma' => (string)$body['lemma'],
    'partOfSpeech' => (string)($body['partOfSpeech'] ?? ''),
    'principalParts' => (string)($body['principalParts'] ?? ''),
    'grammaticalCategories' => is_array($body['grammaticalCategories'] ?? null)
        ? $body['grammaticalCategories'] : [],
    'translationCs' => (string)($body['translationCs'] ?? ''),
    'exampleLatin' => (string)($body['exampleLatin'] ?? ''),
    'exampleCs' => (string)($body['exampleCs'] ?? ''),
    'notes' => (string)($body['notes'] ?? ''),
];

try {
    $saved = upsert_entry($entry);
    send_json(['ok' => true, 'id' => $saved['id'], 'entry' => $saved]);
} catch (Throwable $e) {
    send_error($e->getMessage(), 500);
}
