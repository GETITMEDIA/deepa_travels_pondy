<?php
/**
 * Deepa Travels Pondicherry - Blogs Manager API
 * Stores blog metadata in /data/blogs.json and uploaded images in /images/blogs/
 */

declare(strict_types=1);

ini_set('display_errors', '0');

session_start();

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');
header('Pragma: no-cache');

define('ROOT_DIR', dirname(__DIR__));
define('BLOGS_JSON_FILE', ROOT_DIR . DIRECTORY_SEPARATOR . 'data' . DIRECTORY_SEPARATOR . 'blogs.json');
define('BLOGS_UPLOAD_DIR', ROOT_DIR . DIRECTORY_SEPARATOR . 'images' . DIRECTORY_SEPARATOR . 'blogs');
define('BLOGS_UPLOAD_WEB_PREFIX', '/images/blogs/');
define('BLOGS_MAX_FILE_SIZE', 10 * 1024 * 1024); // 10 MB

const BLOGS_ALLOWED_MIME = [
    'image/jpeg' => 'jpg',
    'image/png'  => 'png',
    'image/webp' => 'webp',
    'image/avif' => 'avif',
    'image/gif'  => 'gif',
];

function sendBlogJson(array $payload, int $statusCode = 200): void
{
    http_response_code($statusCode);
    echo json_encode($payload, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
    exit;
}

function isBlogAdminAuth(): bool
{
    return !empty($_SESSION['deepa_admin_auth']) && $_SESSION['deepa_admin_auth'] === true;
}

function requireBlogAuth(): void
{
    if (!isBlogAdminAuth()) {
        sendBlogJson(['ok' => false, 'error' => 'Unauthorized. Please log in again.'], 401);
    }
}

function ensureBlogsStorageReady(): void
{
    $dataDir = dirname(BLOGS_JSON_FILE);
    if (!is_dir($dataDir) && !mkdir($dataDir, 0755, true) && !is_dir($dataDir)) {
        sendBlogJson(['ok' => false, 'error' => 'Unable to create data directory.'], 500);
    }
    if (!is_dir(BLOGS_UPLOAD_DIR) && !mkdir(BLOGS_UPLOAD_DIR, 0755, true) && !is_dir(BLOGS_UPLOAD_DIR)) {
        sendBlogJson(['ok' => false, 'error' => 'Unable to create images/blogs directory.'], 500);
    }
    if (!file_exists(BLOGS_JSON_FILE)) {
        if (@file_put_contents(BLOGS_JSON_FILE, "[]\n", LOCK_EX) === false) {
            sendBlogJson(['ok' => false, 'error' => 'data/blogs.json is not writable.'], 500);
        }
    }
    if (!is_writable(BLOGS_JSON_FILE) || !is_writable(BLOGS_UPLOAD_DIR)) {
        sendBlogJson(['ok' => false, 'error' => 'Server upload or data folder is not writable.'], 500);
    }
}

function readBlogsList(): array
{
    ensureBlogsStorageReady();
    $fp = fopen(BLOGS_JSON_FILE, 'rb');
    if ($fp === false) {
        sendBlogJson(['ok' => false, 'error' => 'Cannot read data/blogs.json.'], 500);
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

function withBlogsLock(callable $callback): array
{
    ensureBlogsStorageReady();
    $fp = fopen(BLOGS_JSON_FILE, 'c+b');
    if ($fp === false) {
        sendBlogJson(['ok' => false, 'error' => 'Cannot open data/blogs.json for writing.'], 500);
    }
    if (!flock($fp, LOCK_EX)) {
        fclose($fp);
        sendBlogJson(['ok' => false, 'error' => 'Could not acquire file lock on data/blogs.json.'], 500);
    }

    $raw = stream_get_contents($fp);
    $items = ($raw !== false && trim($raw) !== '') ? json_decode($raw, true) : [];
    if (!is_array($items)) {
        $items = [];
    }

    [$newItems, $resultPayload, $shouldWrite] = $callback(array_values($items));

    if ($shouldWrite) {
        ftruncate($fp, 0);
        rewind($fp);
        $encoded = json_encode(array_values($newItems), JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE) . "\n";
        fwrite($fp, $encoded);
        fflush($fp);
    }

    flock($fp, LOCK_UN);
    fclose($fp);

    return $resultPayload;
}

function saveUploadedBlogImage(array $file): string
{
    if (($file['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_OK) {
        sendBlogJson(['ok' => false, 'error' => 'Image upload failed (code ' . (int) ($file['error'] ?? -1) . ').'], 400);
    }
    if (($file['size'] ?? 0) <= 0 || ($file['size'] ?? 0) > BLOGS_MAX_FILE_SIZE) {
        sendBlogJson(['ok' => false, 'error' => 'Image must be smaller than 10 MB.'], 400);
    }

    $tmpName = $file['tmp_name'] ?? '';
    if (!is_uploaded_file($tmpName)) {
        sendBlogJson(['ok' => false, 'error' => 'Invalid uploaded file.'], 400);
    }

    $finfo = new finfo(FILEINFO_MIME_TYPE);
    $mime = $finfo->file($tmpName);
    if (!isset(BLOGS_ALLOWED_MIME[$mime])) {
        sendBlogJson(['ok' => false, 'error' => 'Unsupported image type. Allowed: JPG, PNG, WEBP, AVIF, GIF.'], 400);
    }

    $ext = BLOGS_ALLOWED_MIME[$mime];
    $filename = 'blog_' . date('Ymd_His') . '_' . bin2hex(random_bytes(4)) . '.' . $ext;
    $dest = BLOGS_UPLOAD_DIR . DIRECTORY_SEPARATOR . $filename;

    if (!move_uploaded_file($tmpName, $dest)) {
        sendBlogJson(['ok' => false, 'error' => 'Could not save uploaded image.'], 500);
    }

    return BLOGS_UPLOAD_WEB_PREFIX . $filename;
}

function deleteLocalBlogImage(?string $imagePath): void
{
    if (!$imagePath || strpos($imagePath, BLOGS_UPLOAD_WEB_PREFIX) !== 0) {
        return;
    }
    $basename = basename($imagePath);
    if ($basename === '' || $basename === '.' || $basename === '..') {
        return;
    }
    $fullPath = BLOGS_UPLOAD_DIR . DIRECTORY_SEPARATOR . $basename;
    if (is_file($fullPath)) {
        @unlink($fullPath);
    }
}

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$action = $_GET['action'] ?? $_POST['action'] ?? '';

if ($method === 'GET') {
    $items = readBlogsList();
    $includeAll = (($_GET['all'] ?? '') === '1') && isBlogAdminAuth();
    if (!$includeAll) {
        $items = array_values(array_filter($items, static function ($item) {
            return is_array($item) && strtolower((string) ($item['status'] ?? 'published')) === 'published';
        }));
    }
    sendBlogJson(['ok' => true, 'blogs' => $items]);
}

if ($method !== 'POST') {
    sendBlogJson(['ok' => false, 'error' => 'Method not allowed.'], 405);
}

requireBlogAuth();

if ($action === 'add') {
    $title = trim((string) ($_POST['title'] ?? ''));
    $description = trim((string) ($_POST['description'] ?? ''));
    $status = strtolower(trim((string) ($_POST['status'] ?? 'published')));
    if (!in_array($status, ['published', 'draft'], true)) {
        $status = 'published';
    }

    if ($title === '' || $description === '') {
        sendBlogJson(['ok' => false, 'error' => 'Blog title and description are required.'], 400);
    }

    $imagePath = '';
    if (!empty($_FILES['image']) && ($_FILES['image']['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_NO_FILE) {
        $imagePath = saveUploadedBlogImage($_FILES['image']);
    } elseif (!empty($_POST['imageUrl'])) {
        $imagePath = trim((string) $_POST['imageUrl']);
    }

    if ($imagePath === '') {
        sendBlogJson(['ok' => false, 'error' => 'Please upload a blog image.'], 400);
    }

    $now = date('c');
    $newBlog = [
        'id' => 'blog_' . time() . '_' . bin2hex(random_bytes(3)),
        'title' => $title,
        'description' => $description,
        'image' => $imagePath,
        'status' => $status,
        'createdAt' => $now,
        'updatedAt' => $now,
    ];

    $result = withBlogsLock(static function (array $items) use ($newBlog) {
        array_unshift($items, $newBlog);
        return [$items, ['ok' => true, 'blog' => $newBlog], true];
    });

    sendBlogJson($result, 201);
}

if ($action === 'edit') {
    $id = trim((string) ($_POST['id'] ?? ''));
    $title = trim((string) ($_POST['title'] ?? ''));
    $description = trim((string) ($_POST['description'] ?? ''));
    $status = strtolower(trim((string) ($_POST['status'] ?? 'published')));
    if (!in_array($status, ['published', 'draft'], true)) {
        $status = 'published';
    }

    if ($id === '' || $title === '' || $description === '') {
        sendBlogJson(['ok' => false, 'error' => 'Blog ID, title, and description are required.'], 400);
    }

    $newUploadedImage = null;
    if (!empty($_FILES['image']) && ($_FILES['image']['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_NO_FILE) {
        $newUploadedImage = saveUploadedBlogImage($_FILES['image']);
    }

    $oldImageToDelete = null;
    $result = withBlogsLock(static function (array $items) use ($id, $title, $description, $status, $newUploadedImage, &$oldImageToDelete) {
        $found = false;
        $updatedBlog = null;
        foreach ($items as $idx => $item) {
            if (($item['id'] ?? '') === $id) {
                $found = true;
                if ($newUploadedImage !== null) {
                    $oldImageToDelete = $item['image'] ?? null;
                    $item['image'] = $newUploadedImage;
                }
                $item['title'] = $title;
                $item['description'] = $description;
                $item['status'] = $status;
                $item['updatedAt'] = date('c');
                $items[$idx] = $item;
                $updatedBlog = $item;
                break;
            }
        }
        if (!$found) {
            return [$items, ['ok' => false, 'error' => 'Blog post not found.'], false];
        }
        return [$items, ['ok' => true, 'blog' => $updatedBlog], true];
    });

    if (!($result['ok'] ?? false)) {
        if ($newUploadedImage !== null) {
            deleteLocalBlogImage($newUploadedImage);
        }
        sendBlogJson($result, 404);
    }

    if ($oldImageToDelete !== null) {
        deleteLocalBlogImage($oldImageToDelete);
    }

    sendBlogJson($result);
}

if ($action === 'delete') {
    $raw = file_get_contents('php://input');
    $body = ($raw !== false && trim($raw) !== '') ? json_decode($raw, true) : [];
    $id = trim((string) ($_POST['id'] ?? ($body['id'] ?? '')));

    if ($id === '') {
        sendBlogJson(['ok' => false, 'error' => 'Blog ID is required.'], 400);
    }

    $deletedImage = null;
    $result = withBlogsLock(static function (array $items) use ($id, &$deletedImage) {
        $remaining = [];
        $found = false;
        foreach ($items as $item) {
            if (($item['id'] ?? '') === $id) {
                $found = true;
                $deletedImage = $item['image'] ?? null;
                continue;
            }
            $remaining[] = $item;
        }
        if (!$found) {
            return [$items, ['ok' => false, 'error' => 'Blog post not found.'], false];
        }
        return [$remaining, ['ok' => true, 'deletedId' => $id], true];
    });

    if (!($result['ok'] ?? false)) {
        sendBlogJson($result, 404);
    }

    deleteLocalBlogImage($deletedImage);
    sendBlogJson($result);
}

sendBlogJson(['ok' => false, 'error' => 'Unknown action.'], 400);
