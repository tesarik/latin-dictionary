<?php
declare(strict_types=1);

require_once __DIR__ . '/../lib/cors.php';
require_once __DIR__ . '/../lib/store.php';

setup_cors();

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'GET') {
    send_error('GET required', 405);
}

$POS_CS = [
    'noun' => 'substantivum', 'verb' => 'sloveso', 'adjective' => 'adjektivum',
    'adverb' => 'adverbium', 'pronoun' => 'zájmeno', 'preposition' => 'předložka',
    'conjunction' => 'spojka', 'interjection' => 'citoslovce', 'numeral' => 'číslovka',
];
$GENDER_CS = ['m' => 'masc.', 'f' => 'fem.', 'n' => 'neutr.'];

function build_back(array $e, array $POS_CS, array $GENDER_CS): string
{
    $parts = [];
    if (!empty($e['translationCs'])) {
        $parts[] = '<b>' . htmlspecialchars($e['translationCs'], ENT_QUOTES | ENT_HTML5) . '</b>';
    }
    if (!empty($e['principalParts'])) {
        $parts[] = '<i>' . htmlspecialchars($e['principalParts'], ENT_QUOTES | ENT_HTML5) . '</i>';
    }
    $meta = [];
    if (!empty($e['partOfSpeech'])) {
        $meta[] = $POS_CS[$e['partOfSpeech']] ?? $e['partOfSpeech'];
    }
    $g = $e['grammaticalCategories'] ?? [];
    if (!empty($g['declension'])) $meta[] = $g['declension'] . '. deklinace';
    if (!empty($g['conjugation'])) $meta[] = $g['conjugation'] . '. konjugace';
    if (!empty($g['gender'])) $meta[] = $GENDER_CS[$g['gender']] ?? $g['gender'];
    if ($meta) {
        $parts[] = htmlspecialchars(implode(' · ', $meta), ENT_QUOTES | ENT_HTML5);
    }
    if (!empty($e['exampleLatin'])) {
        $ex = '<i>' . htmlspecialchars($e['exampleLatin'], ENT_QUOTES | ENT_HTML5) . '</i>';
        if (!empty($e['exampleCs'])) {
            $ex .= '<br><span style="color:#777">' . htmlspecialchars($e['exampleCs'], ENT_QUOTES | ENT_HTML5) . '</span>';
        }
        $parts[] = $ex;
    }
    return implode('<br><br>', $parts);
}

try {
    $data = load_dictionary();
    $entries = $data['entries'] ?? [];

    $filename = 'latin-anki-' . date('Y-m-d') . '.txt';
    header('Content-Type: text/tab-separated-values; charset=utf-8');
    header('Content-Disposition: attachment; filename="' . $filename . '"');

    $out = fopen('php://output', 'w');
    // Anki tab-separated import — Front<TAB>Back
    // Při importu v Anki nastav "Field separator: Tab" a "Allow HTML in fields: yes".
    fwrite($out, "#separator:tab\n");
    fwrite($out, "#html:true\n");
    foreach ($entries as $e) {
        $front = $e['lemma'] ?? '';
        $back = build_back($e, $POS_CS, $GENDER_CS);
        // Tab/newline by sice neměly nastat, ale pro jistotu je nahradíme
        $front = str_replace(["\t", "\n", "\r"], [' ', ' ', ''], $front);
        $back = str_replace(["\t", "\n", "\r"], [' ', ' ', ''], $back);
        fwrite($out, $front . "\t" . $back . "\n");
    }
    fclose($out);
} catch (Throwable $e) {
    send_error($e->getMessage(), 500);
}
