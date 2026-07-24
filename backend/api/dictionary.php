<?php
declare(strict_types=1);

require_once __DIR__ . '/../lib/cors.php';
require_once __DIR__ . '/../lib/store.php';

setup_cors();

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'GET') {
    send_error('GET required', 405);
}

try {
    $data = load_dictionary();
    send_json($data);
} catch (Throwable $e) {
    send_error($e->getMessage(), 500);
}
