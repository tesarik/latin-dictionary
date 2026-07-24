<?php
declare(strict_types=1);

require_once __DIR__ . '/../lib/cors.php';
require_once __DIR__ . '/../lib/store.php';

setup_cors();

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    send_error('POST required', 405);
}

$body = read_json_body();
$id = trim((string)($body['id'] ?? ''));
if ($id === '') {
    send_error('id is required');
}

try {
    $ok = delete_entry($id);
    send_json(['ok' => $ok]);
} catch (Throwable $e) {
    send_error($e->getMessage(), 500);
}
