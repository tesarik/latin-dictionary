<?php
declare(strict_types=1);

require_once __DIR__ . '/../lib/cors.php';
require_once __DIR__ . '/../lib/claude.php';

setup_cors();

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    send_error('POST required', 405);
}

$body = read_json_body();
$word = trim((string)($body['word'] ?? ''));
if ($word === '') {
    send_error('Field "word" is required');
}
if (mb_strlen($word) > 60) {
    send_error('Word is too long (max 60 chars)');
}

try {
    $result = call_claude($word);
    if (!isset($result['input'])) {
        $result['input'] = $word;
    }
    send_json($result);
} catch (Throwable $e) {
    send_error($e->getMessage(), 500);
}
