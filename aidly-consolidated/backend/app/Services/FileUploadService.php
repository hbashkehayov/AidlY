<?php

namespace App\Services;

use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

class FileUploadService
{
    // Allowed MIME types for attachments
    protected const ALLOWED_MIME_TYPES = [
        // Images
        'image/jpeg',
        'image/png',
        'image/gif',
        'image/webp',
        'image/svg+xml',
        // Documents
        'application/pdf',
        'application/msword',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'application/vnd.ms-excel',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'application/vnd.ms-powerpoint',
        'application/vnd.openxmlformats-officedocument.presentationml.presentation',
        // Text
        'text/plain',
        'text/csv',
        'text/html',
        // Archives
        'application/zip',
        'application/x-rar-compressed',
        'application/x-7z-compressed',
        // Other
        'application/json',
        'application/xml',
    ];

    // Dangerous file extensions that should be blocked
    protected const BLOCKED_EXTENSIONS = [
        'php', 'php3', 'php4', 'php5', 'phtml', 'phar',
        'exe', 'bat', 'cmd', 'sh', 'bash', 'zsh',
        'js', 'vbs', 'vbe', 'jse', 'wsf', 'wsh',
        'msi', 'dll', 'scr', 'com', 'pif',
        'app', 'jar', 'py', 'rb', 'pl',
        'htaccess', 'htpasswd',
    ];

    // Maximum file size in bytes (10MB default)
    protected int $maxFileSize;

    public function __construct()
    {
        $this->maxFileSize = (int) env('MAX_UPLOAD_SIZE', 10 * 1024 * 1024);
    }

    /**
     * Validate and process a base64 encoded file upload.
     *
     * @param array $fileData Array with keys: content_base64, filename, mime_type, size
     * @return array ['valid' => bool, 'error' => ?string, 'sanitized' => ?array]
     */
    public function validateBase64Upload(array $fileData): array
    {
        // Check required fields
        if (empty($fileData['content_base64']) || empty($fileData['filename'])) {
            return ['valid' => false, 'error' => 'Missing required file data'];
        }

        $filename = $fileData['filename'];
        $mimeType = $fileData['mime_type'] ?? 'application/octet-stream';
        $declaredSize = $fileData['size'] ?? 0;

        // Validate filename
        $filenameValidation = $this->validateFilename($filename);
        if (!$filenameValidation['valid']) {
            return $filenameValidation;
        }

        // Decode base64 content
        $content = base64_decode($fileData['content_base64'], true);
        if ($content === false) {
            return ['valid' => false, 'error' => 'Invalid base64 encoding'];
        }

        $actualSize = strlen($content);

        // Validate file size
        if ($actualSize > $this->maxFileSize) {
            return [
                'valid' => false,
                'error' => 'File size exceeds maximum allowed (' . $this->formatBytes($this->maxFileSize) . ')'
            ];
        }

        // Detect actual MIME type from content
        $detectedMimeType = $this->detectMimeType($content, $filename);

        // Validate MIME type
        if (!$this->isAllowedMimeType($detectedMimeType)) {
            Log::warning('Blocked file upload: disallowed MIME type', [
                'filename' => $filename,
                'declared_mime' => $mimeType,
                'detected_mime' => $detectedMimeType,
            ]);
            return ['valid' => false, 'error' => 'File type not allowed'];
        }

        // Check for PHP/script content in files
        if ($this->containsMaliciousContent($content)) {
            Log::warning('Blocked file upload: potentially malicious content', [
                'filename' => $filename,
            ]);
            return ['valid' => false, 'error' => 'File contains potentially malicious content'];
        }

        // Generate safe filename
        $safeFilename = $this->generateSafeFilename($filename);

        return [
            'valid' => true,
            'error' => null,
            'sanitized' => [
                'content' => $content,
                'filename' => $safeFilename,
                'original_filename' => $filename,
                'mime_type' => $detectedMimeType,
                'size' => $actualSize,
            ]
        ];
    }

    /**
     * Validate filename for security issues.
     */
    protected function validateFilename(string $filename): array
    {
        // Check for path traversal
        if (str_contains($filename, '..') || str_contains($filename, '/') || str_contains($filename, '\\')) {
            return ['valid' => false, 'error' => 'Invalid filename'];
        }

        // Check for null bytes
        if (str_contains($filename, "\0")) {
            return ['valid' => false, 'error' => 'Invalid filename'];
        }

        // Get extension
        $extension = strtolower(pathinfo($filename, PATHINFO_EXTENSION));

        // Check for blocked extensions
        if (in_array($extension, self::BLOCKED_EXTENSIONS)) {
            return ['valid' => false, 'error' => 'File type not allowed'];
        }

        // Check for double extensions (e.g., file.php.jpg)
        $parts = explode('.', $filename);
        if (count($parts) > 2) {
            foreach ($parts as $part) {
                if (in_array(strtolower($part), self::BLOCKED_EXTENSIONS)) {
                    return ['valid' => false, 'error' => 'File type not allowed'];
                }
            }
        }

        return ['valid' => true, 'error' => null];
    }

    /**
     * Detect MIME type from file content.
     */
    protected function detectMimeType(string $content, string $filename): string
    {
        // Use finfo to detect MIME type from content
        $finfo = new \finfo(FILEINFO_MIME_TYPE);
        $detectedType = $finfo->buffer($content);

        // Fallback to extension-based detection for some types
        if ($detectedType === 'application/octet-stream') {
            $extension = strtolower(pathinfo($filename, PATHINFO_EXTENSION));
            $extensionMap = [
                'pdf' => 'application/pdf',
                'doc' => 'application/msword',
                'docx' => 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
                'xls' => 'application/vnd.ms-excel',
                'xlsx' => 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
                'csv' => 'text/csv',
                'json' => 'application/json',
                'xml' => 'application/xml',
            ];

            if (isset($extensionMap[$extension])) {
                return $extensionMap[$extension];
            }
        }

        return $detectedType ?: 'application/octet-stream';
    }

    /**
     * Check if MIME type is allowed.
     */
    protected function isAllowedMimeType(string $mimeType): bool
    {
        return in_array($mimeType, self::ALLOWED_MIME_TYPES);
    }

    /**
     * Check for potentially malicious content.
     */
    protected function containsMaliciousContent(string $content): bool
    {
        // Check for PHP tags
        $phpPatterns = [
            '<?php',
            '<?=',
            '<script',
            '<%',
            '<asp',
        ];

        $contentLower = strtolower($content);
        foreach ($phpPatterns as $pattern) {
            if (str_contains($contentLower, strtolower($pattern))) {
                return true;
            }
        }

        return false;
    }

    /**
     * Generate a safe filename.
     */
    protected function generateSafeFilename(string $originalFilename): string
    {
        $extension = pathinfo($originalFilename, PATHINFO_EXTENSION);
        $safeName = Str::slug(pathinfo($originalFilename, PATHINFO_FILENAME));

        // Limit filename length
        $safeName = substr($safeName, 0, 100);

        return time() . '_' . Str::uuid() . '_' . $safeName . '.' . $extension;
    }

    /**
     * Store a validated file.
     *
     * @param array $sanitizedData From validateBase64Upload
     * @param string $directory Subdirectory to store in
     * @return string Storage path
     */
    public function storeFile(array $sanitizedData, string $directory): string
    {
        $path = "attachments/{$directory}/{$sanitizedData['filename']}";

        // Store in private disk (not publicly accessible)
        Storage::disk('local')->put($path, $sanitizedData['content']);

        return $path;
    }

    /**
     * Format bytes to human readable string.
     */
    protected function formatBytes(int $bytes): string
    {
        $units = ['B', 'KB', 'MB', 'GB'];
        $i = 0;
        while ($bytes >= 1024 && $i < count($units) - 1) {
            $bytes /= 1024;
            $i++;
        }
        return round($bytes, 2) . ' ' . $units[$i];
    }
}
