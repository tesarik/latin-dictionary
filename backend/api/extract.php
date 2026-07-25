<?php
declare(strict_types=1);

require_once __DIR__ . '/../lib/cors.php';
require_once __DIR__ . '/../lib/claude.php';

setup_cors();

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    send_error('POST required', 405);
}

const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];
// Base64 nafoukne data o zhruba třetinu. 6 MB zakódovaných dat odpovídá
// ~4,5 MB fotce a bezpečně se vejde pod obvyklý post_max_size (8M).
const MAX_IMAGE_BASE64_BYTES = 6 * 1024 * 1024;

$body = read_json_body();

$image = (string)($body['image'] ?? '');
if ($image === '') {
    send_error('Field "image" is required');
}
// Frontend může poslat i celé data URL — useknem hlavičku.
if (preg_match('#^data:([^;,]+);base64,(.*)$#s', $image, $m)) {
    $mediaType = $m[1];
    $image = $m[2];
} else {
    $mediaType = (string)($body['mediaType'] ?? '');
}

if (!in_array($mediaType, ALLOWED_IMAGE_TYPES, true)) {
    send_error('Nepodporovaný formát obrázku. Povolené: ' . implode(', ', ALLOWED_IMAGE_TYPES));
}
if (strlen($image) > MAX_IMAGE_BASE64_BYTES) {
    send_error('Obrázek je příliš velký. Zmenši ho a zkus to znovu.', 413);
}
// strict = true: odmítne cokoli, co není platný base64.
if (base64_decode($image, true) === false) {
    send_error('Obrázek není platný base64.');
}

try {
    $result = call_claude_vision($image, $mediaType);
    send_json([
        'textLatin' => (string)($result['textLatin'] ?? ''),
        'words' => is_array($result['words'] ?? null) ? array_values($result['words']) : [],
    ]);
} catch (Throwable $e) {
    send_error($e->getMessage(), 500);
}
