<?php
/**
 * Deepa Travels Pondicherry - Blogs Manager API
 * Stores blog metadata in /data/blogs.json, images in /images/blogs/,
 * and generates static SEO pages at /blogs/<slug>.html (slug + .html <= 35 chars, lowercase only).
 */

declare(strict_types=1);

ini_set('display_errors', '0');

if (!defined('BLOGS_API_LIBRARY_ONLY')) {
    session_start();
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');
    header('Pragma: no-cache');
}

define('ROOT_DIR', dirname(__DIR__));
define('BLOGS_JSON_FILE', ROOT_DIR . DIRECTORY_SEPARATOR . 'data' . DIRECTORY_SEPARATOR . 'blogs.json');
define('BLOGS_UPLOAD_DIR', ROOT_DIR . DIRECTORY_SEPARATOR . 'images' . DIRECTORY_SEPARATOR . 'blogs');
define('BLOGS_PAGES_DIR', ROOT_DIR);
define('BLOGS_UPLOAD_WEB_PREFIX', '/images/blogs/');
define('BLOGS_MAX_FILE_SIZE', 10 * 1024 * 1024); // 10 MB
define('BLOGS_MAX_TOTAL_SLUG_LEN', 35); // Including ".html" (5 chars) => max 30 chars for slug base
define('BLOGS_MAX_SLUG_BASE_LEN', 30);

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
    foreach ([$dataDir, BLOGS_UPLOAD_DIR, BLOGS_PAGES_DIR] as $dir) {
        if (!is_dir($dir) && !mkdir($dir, 0755, true) && !is_dir($dir)) {
            sendBlogJson(['ok' => false, 'error' => 'Unable to create directory: ' . basename($dir)], 500);
        }
    }
    if (!file_exists(BLOGS_JSON_FILE)) {
        if (@file_put_contents(BLOGS_JSON_FILE, "[]\n", LOCK_EX) === false) {
            sendBlogJson(['ok' => false, 'error' => 'data/blogs.json is not writable.'], 500);
        }
    }
    if (!is_writable(BLOGS_JSON_FILE) || !is_writable(BLOGS_UPLOAD_DIR) || !is_writable(BLOGS_PAGES_DIR)) {
        sendBlogJson(['ok' => false, 'error' => 'Server upload, blogs, or data folder is not writable.'], 500);
    }
}

function validateBlogSlug(string $rawSlug): string
{
    $slug = trim($rawSlug);
    if (substr($slug, -5) === '.html') {
        $slug = substr($slug, 0, -5);
    }
    if ($slug === '') {
        sendBlogJson(['ok' => false, 'error' => 'URL slug is required.'], 400);
    }
    if (preg_match('/[A-Z]/', $slug)) {
        sendBlogJson(['ok' => false, 'error' => 'URL slug must contain lowercase letters only (a-z, 0-9, hyphens).'], 400);
    }
    if (!preg_match('/^[a-z0-9]+(?:-[a-z0-9]+)*$/', $slug)) {
        sendBlogJson(['ok' => false, 'error' => 'URL slug can only use lowercase letters, numbers, and single hyphens (e.g., one-way-taxi-pondicherry).'], 400);
    }
    if (strlen($slug) + 5 > BLOGS_MAX_TOTAL_SLUG_LEN) {
        sendBlogJson([
            'ok' => false,
            'error' => 'URL slug including .html must be 35 characters or fewer (max ' . BLOGS_MAX_SLUG_BASE_LEN . ' characters before .html).'
        ], 400);
    }
    if ($slug === 'index') {
        sendBlogJson(['ok' => false, 'error' => 'The slug "index" is reserved. Please choose another slug.'], 400);
    }
    return $slug;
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

function escHtml(string $str): string
{
    return htmlspecialchars($str, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}

function normalizePlainDescription(string $raw): string
{
    $stripped = strip_tags($raw);
    $clean = preg_replace('/\s+/u', ' ', trim($stripped));
    return $clean ?? trim($stripped);
}

function sanitizeBlogContentHtml(string $raw): string
{
    $raw = trim($raw);
    if ($raw === '') {
        return '';
    }

    // If plain text (no HTML tags), convert double newlines to <p> blocks
    if (!preg_match('/<\s*[a-zA-Z][^>]*>/', $raw)) {
        $paragraphs = preg_split("/\r?\n\s*\r?\n/", $raw) ?: [];
        $out = '';
        foreach ($paragraphs as $para) {
            $trimmed = trim($para);
            if ($trimmed !== '') {
                $out .= '<p>' . nl2br(escHtml($trimmed)) . "</p>\n";
            }
        }
        return trim($out);
    }

    if (!class_exists('DOMDocument')) {
        $allowed = '<p><br><strong><b><em><i><u><h2><h3><h4><ul><ol><li><blockquote>';
        return trim(strip_tags($raw, $allowed));
    }

    $prevErrors = libxml_use_internal_errors(true);
    $dom = new DOMDocument('1.0', 'UTF-8');
    $wrapped = '<!DOCTYPE html><html><head><meta charset="UTF-8"></head><body>' . $raw . '</body></html>';
    $dom->loadHTML($wrapped, LIBXML_HTML_NOIMPLIED | LIBXML_HTML_NODEFDTD);
    libxml_clear_errors();
    libxml_use_internal_errors($prevErrors);

    $body = $dom->getElementsByTagName('body')->item(0);
    if (!$body) {
        return '';
    }

    $dropTags = ['script', 'style', 'iframe', 'object', 'embed', 'svg', 'form', 'input', 'textarea', 'select', 'button', 'noscript'];
    $allowedTags = ['p', 'br', 'strong', 'em', 'u', 'h2', 'h3', 'h4', 'ul', 'ol', 'li', 'blockquote'];
    $blockTags = ['p', 'h2', 'h3', 'h4', 'ul', 'ol', 'li', 'blockquote'];

    $serializeChildren = static function (DOMNode $parent) use (&$serializeNode): string {
        $buf = '';
        foreach ($parent->childNodes as $child) {
            $buf .= $serializeNode($child);
        }
        return $buf;
    };

    $serializeNode = static function (DOMNode $node) use (&$serializeChildren, $dropTags, $allowedTags, $blockTags): string {
        if ($node->nodeType === XML_TEXT_NODE) {
            return escHtml($node->nodeValue ?? '');
        }
        if ($node->nodeType !== XML_ELEMENT_NODE) {
            return '';
        }

        $tag = strtolower($node->nodeName);
        if (in_array($tag, $dropTags, true)) {
            return '';
        }

        if ($tag === 'b') {
            $tag = 'strong';
        } elseif ($tag === 'i') {
            $tag = 'em';
        } elseif ($tag === 'h1') {
            $tag = 'h2';
        } elseif ($tag === 'div') {
            $hasBlockChild = false;
            foreach ($node->childNodes as $ch) {
                if ($ch->nodeType === XML_ELEMENT_NODE && in_array(strtolower($ch->nodeName), array_merge($blockTags, ['div']), true)) {
                    $hasBlockChild = true;
                    break;
                }
            }
            $tag = $hasBlockChild ? '' : 'p';
        }

        $inner = $serializeChildren($node);

        if ($tag === 'br') {
            return '<br>';
        }
        if ($tag === '' || !in_array($tag, $allowedTags, true)) {
            return $inner;
        }

        // Skip completely empty formatting wrappers except empty paragraph breaks
        $textOnly = trim(str_replace("\xc2\xa0", ' ', strip_tags($inner)));
        if ($textOnly === '' && strpos($inner, '<br>') === false) {
            return '';
        }
        if ($tag === 'p' && $textOnly === '' && preg_match('/^(?:<br>\s*)+$/i', trim($inner))) {
            return '';
        }

        return '<' . $tag . '>' . $inner . '</' . $tag . '>';
    };

    $result = '';
    $inlineBuffer = '';
    $flushInline = static function () use (&$inlineBuffer, &$result): void {
        $trimmed = trim(str_replace("\xc2\xa0", ' ', $inlineBuffer));
        if ($trimmed !== '') {
            $result .= '<p>' . trim($inlineBuffer) . "</p>\n";
        }
        $inlineBuffer = '';
    };

    foreach ($body->childNodes as $child) {
        $rendered = $serializeNode($child);
        if ($rendered === '') {
            continue;
        }
        if (preg_match('/^<(?:p|h2|h3|h4|ul|ol|blockquote)>/i', $rendered)) {
            $flushInline();
            $result .= $rendered . "\n";
        } else {
            $inlineBuffer .= $rendered;
        }
    }
    $flushInline();

    return trim($result);
}

function formatArticleBodyHtml(string $contentHtml, string $fallbackDesc): string
{
    $cleanHtml = sanitizeBlogContentHtml($contentHtml);
    if ($cleanHtml === '') {
        $cleanHtml = sanitizeBlogContentHtml($fallbackDesc);
    }
    if ($cleanHtml === '') {
        return '';
    }

    $lines = preg_split("/\r?\n/", $cleanHtml) ?: [];
    $indented = '';
    foreach ($lines as $line) {
        $trimmed = trim($line);
        if ($trimmed !== '') {
            $indented .= '                            ' . $trimmed . "\n";
        }
    }
    return $indented;
}

function generateBlogHtmlPage(array $blog): void
{
    $slug = (string) ($blog['slug'] ?? '');
    if ($slug === '' || $slug === 'index') {
        return;
    }

    $filePath = BLOGS_PAGES_DIR . DIRECTORY_SEPARATOR . $slug . '.html';
    if (strtolower((string) ($blog['status'] ?? 'published')) !== 'published') {
        if (is_file($filePath)) {
            @unlink($filePath);
        }
        return;
    }

    $title = (string) ($blog['title'] ?? 'Deepa Travels Blog');
    $seoTitle = (string) ($blog['seoTitle'] ?? ($title . ' | Deepa Travels'));
    $desc = normalizePlainDescription((string) ($blog['description'] ?? ''));
    $metaDesc = mb_substr($desc, 0, 160, 'UTF-8');
    $content = (string) ($blog['content'] ?? '');
    $image = (string) ($blog['image'] ?? '/images/blogs/one-way-drop-taxi-pondicherry.jpg');
    $imageAlt = (string) ($blog['imageAlt'] ?? $title);
    $canonical = 'https://deepatravelspondy.com/' . $slug . '.html';
    $absImage = (strpos($image, 'http') === 0) ? $image : ('https://deepatravelspondy.com' . $image);
    $waText = rawurlencode('Hello Deepa Travels, I would like to enquire about ' . $title . '.');
    $createdDate = substr((string) ($blog['createdAt'] ?? date('Y-m-d')), 0, 10);
    $updatedDate = substr((string) ($blog['updatedAt'] ?? $createdDate), 0, 10);

    $bodyHtml = formatArticleBodyHtml($content, $desc);

    $blogPostingJson = json_encode([
        '@context' => 'https://schema.org',
        '@type' => 'BlogPosting',
        'headline' => $title,
        'description' => $metaDesc,
        'image' => $absImage,
        'author' => [
            '@type' => 'Organization',
            'name' => 'Deepa Travels',
            'url' => 'https://deepatravelspondy.com/',
        ],
        'publisher' => [
            '@type' => 'Organization',
            'name' => 'Deepa Travels',
            'logo' => [
                '@type' => 'ImageObject',
                'url' => 'https://deepatravelspondy.com/images/3D%20PNG.avif',
            ],
        ],
        'datePublished' => $createdDate,
        'dateModified' => $updatedDate,
        'mainEntityOfPage' => [
            '@type' => 'WebPage',
            '@id' => $canonical,
        ],
    ], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT);

    $breadcrumbJson = json_encode([
        '@context' => 'https://schema.org',
        '@type' => 'BreadcrumbList',
        'itemListElement' => [
            ['@type' => 'ListItem', 'position' => 1, 'name' => 'Home', 'item' => 'https://deepatravelspondy.com/'],
            ['@type' => 'ListItem', 'position' => 2, 'name' => 'Blogs', 'item' => 'https://deepatravelspondy.com/blogs.html'],
            ['@type' => 'ListItem', 'position' => 3, 'name' => $title, 'item' => $canonical],
        ],
    ], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT);

    $html = '<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <title>' . escHtml($seoTitle) . '</title>
    <meta name="description" content="' . escHtml($metaDesc) . '"/>
    <!-- Primary Keywords -->
    <meta name="keywords" content="taxi service in pondicherry, taxi services in pondicherry, call taxi in pondicherry, cab service in pondicherry, best taxi service in pondicherry, best taxi in pondicherry, outstation taxi in pondicherry, one way drop taxi in pondicherry, pondicherry to chennai taxi service, local taxi service in pondicherry, local taxi in pondicherry, taxi booking in pondicherry, deepa travels in pondicherry, local sightseeing taxi in pondicherry, one way taxi service in pondicherry, round trip taxi service in pondicherry, car rental with driver in pondicherry, 7 seater car rental in pondicherry, innova car rental in pondicherry, tempo traveller rental in pondicherry, reliable outstation cab service in pondicherry, bangalore to pondicherry taxi service, corporate cab service in pondicherry, 24 hour taxi service in pondicherry, emergency taxi service in pondicherry, affordable taxi service in pondicherry, affordable taxi fare in pondicherry, best taxi agencies in pondicherry, taxi service pondicherry, call taxi pondicherry, cab service pondicherry, outstation taxi pondicherry, one way taxi pondicherry, local cab service pondicherry, DEEPA TRAVELS, TAXI SERVICE IN PONDICHERRY, TAXI SERVICES IN PONDICHERRY, CALL TAXI IN PONDICHERRY, CAB SERVICE IN PONDICHERRY, BEST TAXI SERVICE IN PONDICHERRY, BEST TAXI IN PONDICHERRY, OUTSTATION TAXI IN PONDICHERRY, ONE WAY DROP TAXI IN PONDICHERRY, LOCAL TAXI SERVICE IN PONDICHERRY, TAXI BOOKING IN PONDICHERRY, CAR RENTAL IN PONDICHERRY, INNOVA RENTAL IN PONDICHERRY, TEMPO TRAVELLER RENTAL IN PONDICHERRY, CORPORATE CAB SERVICE IN PONDICHERRY, 24 HOUR TAXI SERVICE IN PONDICHERRY, AFFORDABLE TAXI SERVICE IN PONDICHERRY"/>
    <!-- Secondary Keywords -->
    <meta name="secondary-keywords" content="airport taxi service in pondicherry, airport taxi in pondicherry, chennai airport taxi from pondicherry, pondicherry to chennai airport taxi service, chennai airport pickup and drop taxi service from pondicherry, pondicherry airport taxi service, chennai airport call taxi service, airport cab service pondicherry, AIRPORT TAXI SERVICE IN PONDICHERRY, AIRPORT TAXI IN PONDICHERRY"/>
    <meta name="author" content="Deepa Travels - Premium Taxi Services"/>
    <meta name="viewport" content="width=device-width, initial-scale=1.0"/>
    <meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1">
    <link rel="canonical" href="' . escHtml($canonical) . '" />
    <meta property="og:title" content="' . escHtml($seoTitle) . '" />
    <meta property="og:description" content="' . escHtml($metaDesc) . '" />
    <meta property="og:type" content="article" />
    <meta property="og:url" content="' . escHtml($canonical) . '" />
    <meta property="og:site_name" content="Deepa Travels" />
    <meta property="og:locale" content="en_IN" />
    <meta property="og:image" content="' . escHtml($absImage) . '" />
    <meta property="og:image:alt" content="' . escHtml($imageAlt) . '" />
    <meta name="twitter:card" content="summary_large_image">
    <meta name="twitter:title" content="' . escHtml($seoTitle) . '">
    <meta name="twitter:description" content="' . escHtml($metaDesc) . '">
    <meta name="twitter:image" content="' . escHtml($absImage) . '">
    <script type="application/ld+json">
' . $blogPostingJson . '
    </script>
    <script type="application/ld+json">
' . $breadcrumbJson . '
    </script>
    <link href="/css/bootstrap.css" rel="stylesheet">
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link href="https://fonts.googleapis.com/css?family=Arimo:400,400i,700,700i|Rubik:300,300i,400,400i,500,500i,700,700i,900,900i|BenchNine:300,400,700&display=swap" rel="stylesheet">
    <link href="/css/flaticon.css" rel="stylesheet">
    <link href="/css/font-awesome.css" rel="stylesheet">
    <link href="/css/animate.css" rel="stylesheet">
    <link href="/css/jquery.mCustomScrollbar.min.css" rel="stylesheet">
    <link href="/css/owl.css" rel="stylesheet">
    <link href="/css/style.css" rel="stylesheet">
    <link href="/css/responsive.css" rel="stylesheet">
    <link href="/css/pages-extra.css?v=20261128" rel="stylesheet">
    <link href="/css/contact-whatsapp.css" rel="stylesheet">
    <link href="/css/blogs.css" rel="stylesheet">
    <link rel="shortcut icon" href="/images/logo-01.png" type="image/x-icon">
    <link rel="icon" href="/images/logo-01.png" type="image/x-icon">
</head>
<body>
<div class="page-wrapper">
    <header class="main-header header-style-three">
        <div class="auto-container">
            <div class="main-box clearfix">
                <div class="logo-box">
                    <div class="logo">
                        <a href="/"><img src="/images/3D PNG.avif" alt="Deepa Travels Pondicherry Logo" title="Deepa Travels" width="246" height="61"></a>
                    </div>
                </div>
                <div class="nav-outer">
                    <nav class="main-menu navbar-expand-md" aria-label="Main Navigation">
                        <div class="navbar-header">
                            <button class="navbar-toggler" type="button" data-toggle="collapse" data-target="#navbarSupportedContent" aria-controls="navbarSupportedContent" aria-expanded="false" aria-label="Toggle navigation"><i class="fa fa-bars"></i></button>
                        </div>
                        <div class="collapse navbar-collapse clearfix" id="navbarSupportedContent">
                            <ul class="navigation clearfix">
                                <li><a href="/">Home</a></li>
                                <li><a href="/about.html">About</a></li>
                                <li><a href="/services.html">Services</a></li>
                                <li><a href="/tariff.html">Tariff</a></li>
                                <li><a href="/updates.html">Updates</a></li>
                                <li><a href="/contact.html">Contact us</a></li>
                            </ul>
                        </div>
                    </nav>
                    <div class="outer-box" style="padding-top: 23px; display: flex; align-items: center; gap: 15px;">
                        <a href="https://wa.me/917358665487" target="_blank" rel="noopener noreferrer" class="theme-btn btn-style-one">Chat With Us</a>
                        <a href="tel:+917358665487" style="font-size: 18px; color: #ffffff; text-decoration: none;"><span style="display:inline-flex; align-items:center; justify-content:center; width:34px; height:34px; border-radius:10px; background-color:#fdeaea; margin-right:8px; vertical-align:middle;"><i class="fa fa-phone" style="color:#f4685c; font-size:16px;"></i></span>7358665487</a>
                    </div>
                </div>
            </div>
        </div>
        <div class="sticky-header">
            <div class="auto-container clearfix">
                <div class="logo pull-left">
                    <a href="/" title="Deepa Travels"><img src="/images/3D PNG.avif" alt="Deepa Travels Logo" width="246" height="61"></a>
                </div>
                <div class="pull-right">
                    <nav class="main-menu navbar-expand-md" aria-label="Sticky Navigation">
                        <div class="navbar-header">
                            <button class="navbar-toggler" type="button" data-toggle="collapse" data-target="#stickyNavbarSupportedContent" aria-controls="stickyNavbarSupportedContent" aria-expanded="false" aria-label="Toggle navigation"><span class="icon flaticon-menu-button"></span></button>
                        </div>
                        <div class="collapse navbar-collapse clearfix" id="stickyNavbarSupportedContent" style="padding-top: 20px;">
                            <ul class="navigation clearfix">
                                <li><a href="/">Home</a></li>
                                <li><a href="/about.html">About</a></li>
                                <li><a href="/services.html">Services</a></li>
                                <li><a href="/tariff.html">Tariff</a></li>
                                <li><a href="/updates.html">Updates</a></li>
                                <li><a href="/contact.html">Contact us</a></li>
                            </ul>
                        </div>
                    </nav>
                    <div class="outer-box" style="padding-top: 23px; display: flex; align-items: center; gap: 15px;">
                        <a href="https://wa.me/917358665487" target="_blank" rel="noopener noreferrer" class="theme-btn btn-style-one">Chat With Us</a>
                        <a href="tel:+917358665487" style="font-size: 18px; color: #000000; text-decoration: none;"><span style="display:inline-flex; align-items:center; justify-content:center; width:34px; height:34px; border-radius:10px; background-color:#fdeaea; margin-right:8px; vertical-align:middle;"><i class="fa fa-phone" style="color:#f4685c; font-size:16px;"></i></span>7358665487</a>
                    </div>
                </div>
            </div>
        </div>
    </header>

    <main class="dt-blog-article-page">
        <section class="dt-blog-article-section">
            <div class="auto-container">
                <div class="dt-blog-article-wrap">
                    <article class="dt-blog-article-card">
                        <div class="dt-blog-article-hero">
                            <img src="' . escHtml($image) . '" alt="' . escHtml($imageAlt) . '">
                        </div>
                        <div class="dt-blog-article-content">
                            <h1>' . escHtml($title) . '</h1>
' . $bodyHtml . '                            <div class="dt-blog-cta-box">
                                <h3>Book your ride with Deepa Travels</h3>
                                <p><strong>Phone:</strong> <a href="tel:+917358665487">73586 65487</a> / <a href="tel:+917397117582">73971 17582</a><br><strong>Website:</strong> <a href="https://deepatravelspondy.com/">https://deepatravelspondy.com/</a></p>
                                <div class="dt-blog-cta-actions">
                                    <a href="https://wa.me/917358665487?text=' . $waText . '" target="_blank" rel="noopener noreferrer" class="dt-blog-btn dt-blog-btn-wa"><i class="fa fa-whatsapp" aria-hidden="true"></i> Book on WhatsApp</a>
                                    <a href="tel:+917358665487" class="dt-blog-btn dt-blog-btn-dark"><i class="fa fa-phone" aria-hidden="true"></i> Call 73586 65487</a>
                                    <a href="/blogs.html" class="dt-blog-btn dt-blog-btn-outline"><i class="fa fa-arrow-left" aria-hidden="true"></i> Back to Blogs</a>
                                </div>
                            </div>
                        </div>
                    </article>
                </div>
            </div>
        </section>
    </main>

    <footer class="main-footer" style="padding-top: 10px;">
        <div class="auto-container">
            <div class="widgets-section">
                <div class="row">
                    <div class="big-column col-xl-7 col-lg-12 col-md-12 col-sm-12">
                        <div class="row">
                            <div class="footer-column col-xl-6 col-lg-6 col-md-6 col-sm-12">
                                <div class="footer-widget about-widget">
                                    <div class="footer-logo"><figure><a href="/"><img src="/images/3D PNG.avif" alt="Deepa Travels Logo" width="246" height="61"></a></figure></div>
                                    <div class="widget-content"><div class="text">Deepa Travels is a trusted Puducherry taxi service since 2005, offering reliable 24/7 cabs for Pondicherry &amp; Chennai Airport transfers, local sightseeing, one-way drops, and outstation trips with clean sedans, Innova Crysta, and Tempo Travellers.</div></div>
                                </div>
                            </div>
                            <div class="footer-column col-xl-6 col-lg-6 col-md-6 col-sm-12">
                                <div class="footer-widget recent-posts">
                                    <h2 class="widget-title">Taxi services</h2>
                                    <div class="widget-content">
                                        <div class="post"><div class="thumb"><a href="/contact.html"><img src="/images/car3.jpg" alt="Innova Crysta Taxi Pondicherry"></a></div><h4><a href="/contact.html">No waiting, no hassle, book your ride instantly</a></h4></div>
                                        <div class="post"><div class="thumb"><a href="/contact.html"><img src="/images/car7.jpg" alt="Outstation Cab Pondicherry"></a></div><h4><a href="/contact.html">Reliable rides, anytime, anywhere Call &amp; Go</a></h4></div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                    <div class="big-column col-xl-5 col-lg-12 col-md-12 col-sm-12">
                        <div class="row clearfix">
                            <div class="footer-column col-xl-5 col-lg-6 col-md-6 col-sm-12">
                                <div class="footer-widget links-widget">
                                    <h2 class="widget-title">Useful links</h2>
                                    <div class="widget-content">
                                        <ul class="list">
                                            <li><a href="/">Home</a></li>
                                            <li><a href="/about.html">About us</a></li>
                                            <li><a href="/services.html">Services</a></li>
                                            <li><a href="/tariff.html">Tariff</a></li>
                                            <li><a href="/updates.html">Updates</a></li>
                                            <li><a href="/contact.html">Contact us</a></li>
                                        </ul>
                                    </div>
                                </div>
                            </div>
                            <div class="footer-column col-xl-7 col-lg-6 col-md-6 col-sm-12">
                                <div class="footer-widget gallery-widget">
                                    <h2 class="widget-title">Location</h2>
                                    <iframe title="Deepa Travels Pondicherry Location Map" src="https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d14841.86953402104!2d79.80376879498692!3d11.931859262734891!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x3a5361b2e19fe8d3%3A0xeb686144138d7f3c!2sDEEPA%20TRAVELS%20-%20CALL%20TAXI%20SERVICE%20%2F%20TAXI%20SERVICE%20%2F%20CAB%20SERVICE%20%2FOUTSTATION%20SERVICE%20%2FONE%20WAY%20DROP%20TAXI%20SERVICE%20IN%20PONDICHERRY!5e1!3m2!1sen!2sin!4v1781845786880!5m2!1sen!2sin" width="100%" height="200px" style="border:0;" allowfullscreen="" loading="lazy" referrerpolicy="no-referrer-when-downgrade"></iframe>
                                    <a href="https://www.google.com/maps/search/?api=1&amp;query=Deepa+Travels+Govinda+Salai+Goubert+Nagar+Puducherry+605011" target="_blank" rel="noopener noreferrer" style="display:inline-flex;align-items:center;gap:6px;margin-top:8px;color:#ff8a00;font-size:13.5px;font-weight:500;"><i class="fa fa-map-marker" aria-hidden="true"></i> Open in Google Maps</a>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
        <div class="footer-bottom">
            <div class="auto-container">
                <div class="inner-container clearfix">
                    <div class="social-links">
                        <ul class="social-icon-two">
                            <li><a href="https://www.facebook.com/profile.php?id=61596197552033" target="_blank" rel="noopener noreferrer" aria-label="Deepa Travels on Facebook"><i class="fa fa-facebook" aria-hidden="true"></i></a></li>
                            <li><a href="https://www.google.com/search?q=Deepa+Travels&amp;stick=H4sIAAAAAAAA_-NgU1I1qDBONDU2M0wySjW0TEu1SDG2MqhITTKzMDM0MTE0tkgxTzNOXsTK65KaWpCoEFKUWJaaUwwAQ6CnRzkAAAA&amp;hl=en&amp;mat=Cfvna_cKOd1FElYB88OiL37pZ9kUmTdsBKW4t5SYFUXxKVdKFYyebnKIjn3lHlQdiJ0Czext4l_gjsMggNF1WIWF3jRGdVDvGfIOoIpLg54Qew_qq-DuVQf9xXZQxDWVoQ&amp;authuser=0&amp;ved=1t:350944" target="_blank" rel="noopener noreferrer" aria-label="Deepa Travels on Google Business"><i class="fa fa-google" aria-hidden="true"></i></a></li>
                            <li><a href="https://www.instagram.com/deepa_travels_pondy/" target="_blank" rel="noopener noreferrer" aria-label="Deepa Travels on Instagram"><i class="fa fa-instagram" aria-hidden="true"></i></a></li>
                            <li><a href="https://wa.me/917358665487" target="_blank" rel="noopener noreferrer" aria-label="Chat with Deepa Travels on WhatsApp"><i class="fa fa-whatsapp" aria-hidden="true"></i></a></li>
                        </ul>
                    </div>
                    <div class="copyright-text">
                        <p>Copyright © 2026 Deepa Travels. All rights reserved. | Proudly created by <a href="https://www.getitmediasolutions.com/" target="_blank" rel="noopener noreferrer">Getitmedia Solution Pvt</a></p>
                    </div>
                </div>
            </div>
        </div>
    </footer>
</div>
<div class="scroll-to-top scroll-to-target" data-target="html"><span class="fa fa-arrow-circle-o-up"></span></div>
<a href="https://wa.me/917358665487" class="dt-whatsapp-fab" target="_blank" rel="noopener noreferrer" aria-label="Chat with Deepa Travels on WhatsApp" title="Chat on WhatsApp (+91 7358665487)"><i class="fa fa-whatsapp" aria-hidden="true"></i></a>
<script src="/js/jquery.js" defer></script>
<script src="/js/popper.min.js" defer></script>
<script src="/js/bootstrap.min.js" defer></script>
<script src="/js/owl.js" defer></script>
<script src="/js/wow.js" defer></script>
<script src="/js/appear.js" defer></script>
<script src="/js/script.js" defer></script>
<script src="/js/color-settings.js" defer></script>
</body>
</html>
';

    @file_put_contents($filePath, $html, LOCK_EX);
}

function deleteBlogHtmlPage(?string $slug): void
{
    if (!$slug || $slug === 'index') {
        return;
    }
    $clean = basename($slug);
    if ($clean === '' || $clean === '.' || $clean === '..') {
        return;
    }
    $filePath = BLOGS_PAGES_DIR . DIRECTORY_SEPARATOR . $clean . '.html';
    if (is_file($filePath)) {
        @unlink($filePath);
    }
}

if (defined('BLOGS_API_LIBRARY_ONLY')) {
    return;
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
    $description = normalizePlainDescription((string) ($_POST['description'] ?? ''));
    $rawContent = (string) ($_POST['content'] ?? '');
    $content = sanitizeBlogContentHtml($rawContent);
    $slug = validateBlogSlug((string) ($_POST['slug'] ?? ''));
    $imageAlt = trim((string) ($_POST['imageAlt'] ?? '')) ?: $title;
    $status = strtolower(trim((string) ($_POST['status'] ?? 'published')));
    if (!in_array($status, ['published', 'draft'], true)) {
        $status = 'published';
    }

    $contentPlain = trim(str_replace("\xc2\xa0", ' ', strip_tags($content)));
    if ($title === '' || $description === '' || $contentPlain === '') {
        sendBlogJson(['ok' => false, 'error' => 'Blog title, blog description, and blog content are required.'], 400);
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
        'slug' => $slug,
        'url' => '/' . $slug . '.html',
        'title' => $title,
        'description' => $description,
        'content' => $content,
        'image' => $imagePath,
        'imageAlt' => $imageAlt,
        'status' => $status,
        'createdAt' => $now,
        'updatedAt' => $now,
    ];

    $result = withBlogsLock(static function (array $items) use ($newBlog, $slug) {
        foreach ($items as $existing) {
            if (($existing['slug'] ?? '') === $slug) {
                return [$items, ['ok' => false, 'error' => 'A blog with slug "' . $slug . '.html" already exists.'], false];
            }
        }
        array_unshift($items, $newBlog);
        return [$items, ['ok' => true, 'blog' => $newBlog], true];
    });

    if (!($result['ok'] ?? false)) {
        deleteLocalBlogImage($imagePath);
        sendBlogJson($result, 409);
    }

    generateBlogHtmlPage($newBlog);
    sendBlogJson($result, 201);
}

if ($action === 'edit') {
    $id = trim((string) ($_POST['id'] ?? ''));
    $title = trim((string) ($_POST['title'] ?? ''));
    $description = normalizePlainDescription((string) ($_POST['description'] ?? ''));
    $rawContent = (string) ($_POST['content'] ?? '');
    $content = sanitizeBlogContentHtml($rawContent);
    $slug = validateBlogSlug((string) ($_POST['slug'] ?? ''));
    $imageAlt = trim((string) ($_POST['imageAlt'] ?? ''));
    $status = strtolower(trim((string) ($_POST['status'] ?? 'published')));
    if (!in_array($status, ['published', 'draft'], true)) {
        $status = 'published';
    }

    $contentPlain = trim(str_replace("\xc2\xa0", ' ', strip_tags($content)));
    if ($id === '' || $title === '' || $description === '' || $contentPlain === '') {
        sendBlogJson(['ok' => false, 'error' => 'Blog ID, title, blog description, and blog content are required.'], 400);
    }

    $newUploadedImage = null;
    if (!empty($_FILES['image']) && ($_FILES['image']['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_NO_FILE) {
        $newUploadedImage = saveUploadedBlogImage($_FILES['image']);
    }

    $oldImageToDelete = null;
    $oldSlugToDelete = null;
    $updatedBlogRef = null;

    $result = withBlogsLock(static function (array $items) use ($id, $slug, $title, $description, $content, $imageAlt, $status, $newUploadedImage, &$oldImageToDelete, &$oldSlugToDelete, &$updatedBlogRef) {
        foreach ($items as $existing) {
            if (($existing['slug'] ?? '') === $slug && ($existing['id'] ?? '') !== $id) {
                return [$items, ['ok' => false, 'error' => 'Another blog already uses slug "' . $slug . '.html".'], false];
            }
        }

        $found = false;
        foreach ($items as $idx => $item) {
            if (($item['id'] ?? '') === $id) {
                $found = true;
                if ($newUploadedImage !== null) {
                    $oldImageToDelete = $item['image'] ?? null;
                    $item['image'] = $newUploadedImage;
                }
                if (($item['slug'] ?? '') !== '' && ($item['slug'] ?? '') !== $slug) {
                    $oldSlugToDelete = (string) $item['slug'];
                }
                $item['slug'] = $slug;
                $item['url'] = '/' . $slug . '.html';
                $item['title'] = $title;
                $item['description'] = $description;
                $item['content'] = $content;
                if ($imageAlt !== '') {
                    $item['imageAlt'] = $imageAlt;
                }
                $item['status'] = $status;
                $item['updatedAt'] = date('c');
                $items[$idx] = $item;
                $updatedBlogRef = $item;
                break;
            }
        }
        if (!$found) {
            return [$items, ['ok' => false, 'error' => 'Blog post not found.'], false];
        }
        return [$items, ['ok' => true, 'blog' => $updatedBlogRef], true];
    });

    if (!($result['ok'] ?? false)) {
        if ($newUploadedImage !== null) {
            deleteLocalBlogImage($newUploadedImage);
        }
        sendBlogJson($result, 400);
    }

    if ($oldImageToDelete !== null) {
        deleteLocalBlogImage($oldImageToDelete);
    }
    if ($oldSlugToDelete !== null) {
        deleteBlogHtmlPage($oldSlugToDelete);
    }
    if (is_array($updatedBlogRef)) {
        generateBlogHtmlPage($updatedBlogRef);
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
    $deletedSlug = null;
    $result = withBlogsLock(static function (array $items) use ($id, &$deletedImage, &$deletedSlug) {
        $remaining = [];
        $found = false;
        foreach ($items as $item) {
            if (($item['id'] ?? '') === $id) {
                $found = true;
                $deletedImage = $item['image'] ?? null;
                $deletedSlug = $item['slug'] ?? null;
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
    deleteBlogHtmlPage($deletedSlug);
    sendBlogJson($result);
}

sendBlogJson(['ok' => false, 'error' => 'Unknown action.'], 400);
