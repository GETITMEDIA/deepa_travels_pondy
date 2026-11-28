<?php
/**
 * Deepa Travels Pondicherry - JSON Updates & Poster Manager API
 * Stores poster metadata in /data/updates.json and image files in /images/updates/
 * (Replaces browser-only IndexedDB storage with server-side PHP + JSON).
 */

declare(strict_types=1);

ini_set('display_errors', '0');

session_start();

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');
header('Pragma: no-cache');

// Admin password (change this before deploying or set DEEPA_ADMIN_PASSWORD env var)
define('ADMIN_PASSWORD', getenv('DEEPA_ADMIN_PASSWORD') ?: 'admin');

define('ROOT_DIR', dirname(__DIR__));
define('JSON_FILE', ROOT_DIR . DIRECTORY_SEPARATOR . 'data' . DIRECTORY_SEPARATOR . 'updates.json');
define('UPLOAD_DIR', ROOT_DIR . DIRECTORY_SEPARATOR . 'images' . DIRECTORY_SEPARATOR . 'updates');
define('UPLOAD_WEB_PREFIX', '/images/updates/');
define('MAX_FILE_SIZE_BYTES', 10 * 1024 * 1024); // 10 MB per image

const ALLOWED_MIME_MAP = [
    'image/jpeg' => 'jpg',
    'image/png'  => 'png',
    'image/webp' => 'webp',
    'image/avif' => 'avif',
    'image/gif'  => 'gif',
];

function sendJson(array $payload, int $statusCode = 200): void
{
    http_response_code($statusCode);
    echo json_encode($payload, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
    exit;
}

function isAuthenticated(): bool
{
    return !empty($_SESSION['deepa_admin_auth']) && $_SESSION['deepa_admin_auth'] === true;
}

function requireAuth(): void
{
    if (!isAuthenticated()) {
        sendJson(['ok' => false, 'error' => 'Unauthorized. Please log in again.'], 401);
    }
}

function readJsonRequestBody(): array
{
    $raw = file_get_contents('php://input');
    if ($raw === false || trim($raw) === '') {
        return [];
    }
    $decoded = json_decode($raw, true);
    return is_array($decoded) ? $decoded : [];
}

function ensureStorageReady(): void
{
    $dataDir = dirname(JSON_FILE);
    if (!is_dir($dataDir) && !mkdir($dataDir, 0755, true) && !is_dir($dataDir)) {
        sendJson(['ok' => false, 'error' => 'Unable to create data directory.'], 500);
    }
    if (!is_dir(UPLOAD_DIR) && !mkdir(UPLOAD_DIR, 0755, true) && !is_dir(UPLOAD_DIR)) {
        sendJson(['ok' => false, 'error' => 'Unable to create images/updates directory.'], 500);
    }
    if (!file_exists(JSON_FILE)) {
        if (@file_put_contents(JSON_FILE, "[]\n", LOCK_EX) === false) {
            sendJson(['ok' => false, 'error' => 'Storage file is not writable on the server.'], 500);
        }
    }
    if (!is_writable(JSON_FILE) || !is_writable(UPLOAD_DIR)) {
        sendJson(['ok' => false, 'error' => 'Server upload or data folder is not writable. Please check folder permissions (755).'], 500);
    }
}

function readUpdatesList(): array
{
    ensureStorageReady();
    $fp = fopen(JSON_FILE, 'rb');
    if ($fp === false) {
        sendJson(['ok' => false, 'error' => 'Cannot read data/updates.json.'], 500);
    }

    flock($fp, LOCK_SH);
    $raw = stream_get_contents($fp);
    flock($fp, LOCK_UN);
    fclose($fp);

    if ($raw === false || trim($raw) === '') {
        return [];
    }
    $decoded = json_decode($raw, true);
    return is_array($decoded) ? array_values($decoded) : [];
}

/**
 * Atomically read, transform, and write data/updates.json under an exclusive lock.
 * Callback receives array $items and returns [$newItems, $resultPayload, $shouldWrite].
 */
function withUpdatesLock(callable $callback): array
{
    ensureStorageReady();
    $fp = fopen(JSON_FILE, 'c+b');
    if ($fp === false) {
        sendJson(['ok' => false, 'error' => 'Cannot open data/updates.json for writing.'], 500);
    }

    if (!flock($fp, LOCK_EX)) {
        fclose($fp);
        sendJson(['ok' => false, 'error' => 'Could not acquire file lock on data/updates.json.'], 500);
    }

    $raw = stream_get_contents($fp);
    $items = [];
    if ($raw !== false && trim($raw) !== '') {
        $decoded = json_decode($raw, true);
        if (is_array($decoded)) {
            $items = array_values($decoded);
        }
    }

    [$newItems, $result, $shouldWrite] = $callback($items);

    if ($shouldWrite) {
        $encoded = json_encode($newItems, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
        if ($encoded === false) {
            flock($fp, LOCK_UN);
            fclose($fp);
            sendJson(['ok' => false, 'error' => 'Failed to encode JSON data.'], 500);
        }
        rewind($fp);
        ftruncate($fp, 0);
        fwrite($fp, $encoded . "\n");
        fflush($fp);
    }

    flock($fp, LOCK_UN);
    fclose($fp);

    return $result;
}

function detectMimeType(string $tmpPath): string
{
    if (function_exists('finfo_open')) {
        $finfo = finfo_open(FILEINFO_MIME_TYPE);
        if ($finfo !== false) {
            $mime = finfo_file($finfo, $tmpPath);
            finfo_close($finfo);
            if (is_string($mime) && $mime !== '') {
                return $mime;
            }
        }
    }
    if (function_exists('getimagesize')) {
        $info = @getimagesize($tmpPath);
        if (is_array($info) && !empty($info['mime'])) {
            return (string)$info['mime'];
        }
    }
    return '';
}

function normalizeUploadedFiles(array $fileEntry): array
{
    if (!isset($fileEntry['name'])) {
        return [];
    }
    if (!is_array($fileEntry['name'])) {
        return [$fileEntry];
    }
    $normalized = [];
    $count = count($fileEntry['name']);
    for ($i = 0; $i < $count; $i++) {
        $normalized[] = [
            'name'     => $fileEntry['name'][$i] ?? '',
            'type'     => $fileEntry['type'][$i] ?? '',
            'tmp_name' => $fileEntry['tmp_name'][$i] ?? '',
            'error'    => $fileEntry['error'][$i] ?? UPLOAD_ERR_NO_FILE,
            'size'     => $fileEntry['size'][$i] ?? 0,
        ];
    }
    return $normalized;
}

function sanitizeText(string $value, int $maxLength = 500): string
{
    $clean = trim(preg_replace('/\s+/u', ' ', $value) ?? '');
    if (function_exists('mb_substr')) {
        return mb_substr($clean, 0, $maxLength, 'UTF-8');
    }
    return substr($clean, 0, $maxLength);
}

function getNextId(array $items): int
{
    $maxId = 0;
    foreach ($items as $item) {
        if (isset($item['id']) && is_numeric($item['id'])) {
            $num = (int)$item['id'];
            if ($num > $maxId) {
                $maxId = $num;
            }
        }
    }
    return $maxId + 1;
}

function getNextPostFileNumber(): int
{
    $maxNum = 0;
    $existing = glob(UPLOAD_DIR . DIRECTORY_SEPARATOR . 'post_*.*');
    if (is_array($existing)) {
        foreach ($existing as $path) {
            if (preg_match('/^post_(\d+)\./i', basename($path), $m)) {
                $num = (int)$m[1];
                if ($num > $maxNum) {
                    $maxNum = $num;
                }
            }
        }
    }
    return $maxNum + 1;
}

function deleteImageFileIfUnused(string $imagePath, array $remainingItems): void
{
    $normalized = '/' . ltrim($imagePath, '/');
    if (strpos($normalized, UPLOAD_WEB_PREFIX) !== 0) {
        return;
    }

    foreach ($remainingItems as $item) {
        if (!empty($item['image'])) {
            $other = '/' . ltrim((string)$item['image'], '/');
            if ($other === $normalized) {
                return;
            }
        }
    }

    $fileName = basename($normalized);
    if ($fileName === '' || $fileName === '.' || $fileName === '..') {
        return;
    }

    $fullPath = UPLOAD_DIR . DIRECTORY_SEPARATOR . $fileName;
    if (is_file($fullPath)) {
        @unlink($fullPath);
    }
}

$action = $_GET['action'] ?? ($_POST['action'] ?? 'list');
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

switch ($action) {
    case 'check_auth':
        sendJson([
            'ok' => true,
            'authenticated' => isAuthenticated(),
        ]);
        break;

    case 'login':
        if ($method !== 'POST') {
            sendJson(['ok' => false, 'error' => 'Method not allowed.'], 405);
        }
        $body = readJsonRequestBody();
        $password = (string)($body['password'] ?? ($_POST['password'] ?? ''));
        if (!hash_equals((string)ADMIN_PASSWORD, $password)) {
            sendJson(['ok' => false, 'error' => 'Invalid password.'], 401);
        }
        session_regenerate_id(true);
        $_SESSION['deepa_admin_auth'] = true;
        sendJson(['ok' => true, 'authenticated' => true]);
        break;

    case 'logout':
        $_SESSION = [];
        if (ini_get('session.use_cookies')) {
            $params = session_get_cookie_params();
            setcookie(
                session_name(),
                '',
                time() - 42000,
                $params['path'],
                $params['domain'],
                $params['secure'],
                $params['httponly']
            );
        }
        session_destroy();
        sendJson(['ok' => true, 'authenticated' => false]);
        break;

    case 'list':
        $posters = readUpdatesList();
        sendJson(['ok' => true, 'posters' => $posters]);
        break;

    case 'upload':
        if ($method !== 'POST') {
            sendJson(['ok' => false, 'error' => 'Method not allowed.'], 405);
        }
        requireAuth();

        if (empty($_FILES['images'])) {
            sendJson(['ok' => false, 'error' => 'No image files received.'], 400);
        }

        $files = normalizeUploadedFiles($_FILES['images']);
        if (count($files) === 0) {
            sendJson(['ok' => false, 'error' => 'Please select at least one image.'], 400);
        }

        $customTitle = sanitizeText((string)($_POST['title'] ?? ''), 180);
        $customCategory = sanitizeText((string)($_POST['category'] ?? 'Offers'), 60) ?: 'Offers';
        $customDesc = sanitizeText((string)($_POST['description'] ?? ''), 600);
        $customDate = sanitizeText((string)($_POST['date'] ?? ''), 20);
        if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $customDate)) {
            $customDate = date('Y-m-d');
        }
        $expiryDate = sanitizeText((string)($_POST['expiryDate'] ?? ''), 20);
        if ($expiryDate !== '' && !preg_match('/^\d{4}-\d{2}-\d{2}$/', $expiryDate)) {
            $expiryDate = '';
        }

        ensureStorageReady();
        $savedImages = [];
        $errors = [];
        $nextFileNumber = getNextPostFileNumber();

        foreach ($files as $index => $file) {
            if ($file['error'] !== UPLOAD_ERR_OK) {
                $errors[] = ($file['name'] ?: 'File #' . ($index + 1)) . ' failed to upload (code ' . $file['error'] . ').';
                continue;
            }
            if ($file['size'] <= 0 || $file['size'] > MAX_FILE_SIZE_BYTES) {
                $errors[] = ($file['name'] ?: 'File #' . ($index + 1)) . ' exceeds the 10 MB limit.';
                continue;
            }

            $mime = detectMimeType($file['tmp_name']);
            if (!isset(ALLOWED_MIME_MAP[$mime])) {
                $errors[] = ($file['name'] ?: 'File #' . ($index + 1)) . ' is not a supported image format.';
                continue;
            }

            $ext = ALLOWED_MIME_MAP[$mime];
            $padded = str_pad((string)$nextFileNumber, 2, '0', STR_PAD_LEFT);
            $fileName = 'post_' . $padded . '.' . $ext;
            $destPath = UPLOAD_DIR . DIRECTORY_SEPARATOR . $fileName;
            while (file_exists($destPath)) {
                $nextFileNumber++;
                $padded = str_pad((string)$nextFileNumber, 2, '0', STR_PAD_LEFT);
                $fileName = 'post_' . $padded . '.' . $ext;
                $destPath = UPLOAD_DIR . DIRECTORY_SEPARATOR . $fileName;
            }
            $nextFileNumber++;

            if (!move_uploaded_file($file['tmp_name'], $destPath)) {
                $errors[] = 'Could not save ' . ($file['name'] ?: $fileName) . ' to disk.';
                continue;
            }

            $savedImages[] = UPLOAD_WEB_PREFIX . $fileName;
        }

        if (count($savedImages) === 0) {
            sendJson([
                'ok' => false,
                'error' => implode(' ', $errors) ?: 'No valid images were uploaded.'
            ], 400);
        }

        $result = withUpdatesLock(function (array $items) use (
            $savedImages,
            $customTitle,
            $customCategory,
            $customDesc,
            $customDate,
            $expiryDate
        ) {
            $nextId = getNextId($items);
            $added = [];
            $totalExisting = count($items);

            foreach ($savedImages as $idx => $imgPath) {
                $id = $nextId + $idx;
                $title = $customTitle !== ''
                    ? ($idx > 0 && count($savedImages) > 1 ? $customTitle . ' (' . ($idx + 1) . ')' : $customTitle)
                    : 'Latest Travel Update #' . ($totalExisting + $idx + 1);

                $entry = [
                    'id'          => $id,
                    'image'       => $imgPath,
                    'title'       => $title,
                    'description' => $customDesc !== ''
                        ? $customDesc
                        : 'Latest offer and travel package from Deepa Travels Pondicherry.',
                    'category'    => $customCategory,
                    'date'        => $customDate,
                    'status'      => 'published',
                    'shareUrl'    => '/updates',
                    'expiryDate'  => $expiryDate,
                ];
                $added[] = $entry;
            }

            // Prepend newest uploads at the top of updates.json
            $newItems = array_merge(array_reverse($added), $items);

            return [
                $newItems,
                ['added' => $added, 'posters' => $newItems],
                true,
            ];
        });

        sendJson([
            'ok'      => true,
            'added'   => $result['added'],
            'posters' => $result['posters'],
            'warnings'=> $errors,
        ]);
        break;

    case 'update':
        if ($method !== 'POST') {
            sendJson(['ok' => false, 'error' => 'Method not allowed.'], 405);
        }
        requireAuth();

        $body = readJsonRequestBody();
        $id = $body['id'] ?? ($_POST['id'] ?? null);
        if ($id === null || $id === '') {
            sendJson(['ok' => false, 'error' => 'Poster id is required.'], 400);
        }

        $result = withUpdatesLock(function (array $items) use ($id, $body) {
            $found = false;
            foreach ($items as &$item) {
                if (isset($item['id']) && (string)$item['id'] === (string)$id) {
                    if (isset($body['title'])) {
                        $item['title'] = sanitizeText((string)$body['title'], 180) ?: ($item['title'] ?? 'Travel Update');
                    }
                    if (isset($body['category'])) {
                        $item['category'] = sanitizeText((string)$body['category'], 60) ?: ($item['category'] ?? 'Offers');
                    }
                    if (isset($body['description'])) {
                        $item['description'] = sanitizeText((string)$body['description'], 600);
                    }
                    if (isset($body['status'])) {
                        $status = strtolower(trim((string)$body['status']));
                        $item['status'] = in_array($status, ['published', 'draft'], true) ? $status : 'published';
                    }
                    if (isset($body['date']) && preg_match('/^\d{4}-\d{2}-\d{2}$/', (string)$body['date'])) {
                        $item['date'] = (string)$body['date'];
                    }
                    $found = true;
                    break;
                }
            }
            unset($item);

            return [$items, ['found' => $found, 'posters' => $items], $found];
        });

        if (!$result['found']) {
            sendJson(['ok' => false, 'error' => 'Poster not found.'], 404);
        }

        sendJson(['ok' => true, 'posters' => $result['posters']]);
        break;

    case 'delete':
        if ($method !== 'POST') {
            sendJson(['ok' => false, 'error' => 'Method not allowed.'], 405);
        }
        requireAuth();

        $body = readJsonRequestBody();
        $id = $body['id'] ?? ($_POST['id'] ?? null);
        if ($id === null || $id === '') {
            sendJson(['ok' => false, 'error' => 'Poster id is required.'], 400);
        }

        $result = withUpdatesLock(function (array $items) use ($id) {
            $removed = null;
            $remaining = [];
            foreach ($items as $item) {
                if ($removed === null && isset($item['id']) && (string)$item['id'] === (string)$id) {
                    $removed = $item;
                    continue;
                }
                $remaining[] = $item;
            }

            if ($removed === null) {
                return [$items, ['deleted' => false, 'posters' => $items, 'removed' => null], false];
            }

            return [$remaining, ['deleted' => true, 'posters' => $remaining, 'removed' => $removed], true];
        });

        if (!$result['deleted']) {
            sendJson(['ok' => false, 'error' => 'Poster not found.'], 404);
        }

        if (!empty($result['removed']['image'])) {
            deleteImageFileIfUnused((string)$result['removed']['image'], $result['posters']);
        }

        sendJson(['ok' => true, 'posters' => $result['posters']]);
        break;

    default:
        sendJson(['ok' => false, 'error' => 'Unknown action.'], 400);
}
