<?php
declare(strict_types=1);

require_once __DIR__ . '/env.php';

function dictionary_path(): string
{
    $configured = env('DICTIONARY_PATH', '../data/dictionary.json');
    if ($configured[0] === '/' || preg_match('/^[A-Za-z]:/', $configured)) {
        return $configured;
    }
    return realpath(__DIR__ . '/../') . '/' . ltrim($configured, './');
}

function load_dictionary(): array
{
    $path = dictionary_path();
    if (!file_exists($path)) {
        return ['entries' => []];
    }
    $raw = file_get_contents($path);
    if ($raw === false) {
        // Soubor existuje, ale nejde přečíst (typicky práva). Vrátit prázdný
        // slovník by znamenalo, že ho první další uložení přepíše.
        throw new RuntimeException(
            'Slovník ' . basename($path) . ' existuje, ale nejde přečíst. '
            . 'Zkontroluj práva k souboru. Kvůli ochraně dat se nic neuloží.'
        );
    }
    if (trim($raw) === '') {
        return ['entries' => []];
    }
    $data = json_decode($raw, true);
    if (!is_array($data) || !isset($data['entries']) || !is_array($data['entries'])) {
        // Soubor není prázdný, ale nedá se přečíst jako slovník. Tichý návrat
        // prázdného slovníku by vedl ke ztrátě dat: první další uložení by
        // soubor přepsalo. Odložíme ho tedy vedle a chybu ohlásíme.
        //
        // Po odložení už na původní cestě soubor není, takže další zavolání
        // vrátí prázdný slovník a aplikace jede dál — chyba se objeví jednou.
        $quarantined = quarantine_dictionary($path);
        $where = $quarantined === null
            ? 'Přesunout ho vedle se ale nepodařilo, zkontroluj práva ke složce.'
            : 'Původní obsah je zachovaný v ' . basename($quarantined) . '.';
        throw new RuntimeException(
            'Slovník ' . basename($path) . ' je poškozený (není to platný JSON '
            . 'se seznamem hesel). ' . $where
        );
    }
    return $data;
}

/**
 * Odloží poškozený slovník vedle původního souboru a vrátí novou cestu,
 * nebo null, když přesun nešel.
 *
 * Nepřepisuje: kdyby ve stejné sekundě přišlo víc požadavků, přidá pořadové
 * číslo.
 */
function quarantine_dictionary(string $path): ?string
{
    $stamp = date('Y-m-d-His');
    $target = $path . '.corrupt-' . $stamp;
    for ($i = 2; file_exists($target); $i++) {
        $target = $path . '.corrupt-' . $stamp . '-' . $i;
    }
    return @rename($path, $target) ? $target : null;
}

function save_dictionary(array $data): void
{
    $path = dictionary_path();
    $dir = dirname($path);
    if (!is_dir($dir)) {
        mkdir($dir, 0775, true);
    }
    $json = json_encode($data, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT);
    if ($json === false) {
        throw new RuntimeException('Failed to encode dictionary to JSON');
    }
    $fp = fopen($path, 'c+');
    if ($fp === false) {
        throw new RuntimeException("Cannot open dictionary at $path");
    }
    if (!flock($fp, LOCK_EX)) {
        fclose($fp);
        throw new RuntimeException('Cannot lock dictionary file');
    }
    ftruncate($fp, 0);
    rewind($fp);
    fwrite($fp, $json);
    fflush($fp);
    flock($fp, LOCK_UN);
    fclose($fp);
}

function entry_id_for(string $lemma): string
{
    return substr(hash('sha1', mb_strtolower(trim($lemma), 'UTF-8')), 0, 12);
}

function upsert_entry(array $entry): array
{
    $data = load_dictionary();
    $lemma = isset($entry['lemma']) ? (string)$entry['lemma'] : '';
    if ($lemma === '') {
        throw new InvalidArgumentException('Entry has no lemma');
    }
    $id = entry_id_for($lemma);
    $entry['id'] = $id;
    $entry['savedAt'] = date('c');

    $replaced = false;
    foreach ($data['entries'] as $i => $existing) {
        if (($existing['id'] ?? '') === $id) {
            $data['entries'][$i] = $entry;
            $replaced = true;
            break;
        }
    }
    if (!$replaced) {
        $data['entries'][] = $entry;
    }
    usort($data['entries'], fn($a, $b) => strcasecmp($a['lemma'] ?? '', $b['lemma'] ?? ''));
    save_dictionary($data);
    return $entry;
}

function delete_entry(string $id): bool
{
    $data = load_dictionary();
    $before = count($data['entries']);
    $data['entries'] = array_values(array_filter(
        $data['entries'],
        fn($e) => ($e['id'] ?? '') !== $id,
    ));
    if (count($data['entries']) === $before) {
        return false;
    }
    save_dictionary($data);
    return true;
}
