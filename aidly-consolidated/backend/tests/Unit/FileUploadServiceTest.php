<?php

namespace Tests\Unit;

use App\Services\FileUploadService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class FileUploadServiceTest extends TestCase
{
    protected FileUploadService $service;

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('local');
        $this->service = new FileUploadService();
    }

    // =====================
    // Valid Upload Tests
    // =====================

    public function test_validates_valid_pdf_upload(): void
    {
        $pdfContent = '%PDF-1.4 test pdf content';
        $base64 = base64_encode($pdfContent);

        $result = $this->service->validateBase64Upload([
            'content_base64' => $base64,
            'filename' => 'document.pdf',
            'mime_type' => 'application/pdf',
            'size' => strlen($pdfContent),
        ]);

        $this->assertTrue($result['valid']);
        $this->assertNull($result['error']);
        $this->assertArrayHasKey('sanitized', $result);
    }

    public function test_validates_valid_image_upload(): void
    {
        // Create minimal valid PNG header
        $pngContent = base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==');
        $base64 = base64_encode($pngContent);

        $result = $this->service->validateBase64Upload([
            'content_base64' => $base64,
            'filename' => 'image.png',
            'mime_type' => 'image/png',
        ]);

        $this->assertTrue($result['valid']);
    }

    public function test_validates_valid_text_file(): void
    {
        $content = 'Plain text content here';
        $base64 = base64_encode($content);

        $result = $this->service->validateBase64Upload([
            'content_base64' => $base64,
            'filename' => 'notes.txt',
            'mime_type' => 'text/plain',
        ]);

        $this->assertTrue($result['valid']);
    }

    // =====================
    // Missing Data Tests
    // =====================

    public function test_rejects_missing_content(): void
    {
        $result = $this->service->validateBase64Upload([
            'filename' => 'document.pdf',
        ]);

        $this->assertFalse($result['valid']);
        $this->assertEquals('Missing required file data', $result['error']);
    }

    public function test_rejects_missing_filename(): void
    {
        $result = $this->service->validateBase64Upload([
            'content_base64' => base64_encode('content'),
        ]);

        $this->assertFalse($result['valid']);
        $this->assertEquals('Missing required file data', $result['error']);
    }

    public function test_rejects_empty_content(): void
    {
        $result = $this->service->validateBase64Upload([
            'content_base64' => '',
            'filename' => 'test.txt',
        ]);

        $this->assertFalse($result['valid']);
    }

    // =====================
    // Filename Security Tests
    // =====================

    public function test_rejects_path_traversal_with_dots(): void
    {
        $result = $this->service->validateBase64Upload([
            'content_base64' => base64_encode('content'),
            'filename' => '../../../etc/passwd',
        ]);

        $this->assertFalse($result['valid']);
        $this->assertEquals('Invalid filename', $result['error']);
    }

    public function test_rejects_path_traversal_with_slash(): void
    {
        $result = $this->service->validateBase64Upload([
            'content_base64' => base64_encode('content'),
            'filename' => '/etc/passwd',
        ]);

        $this->assertFalse($result['valid']);
    }

    public function test_rejects_path_traversal_with_backslash(): void
    {
        $result = $this->service->validateBase64Upload([
            'content_base64' => base64_encode('content'),
            'filename' => '..\\..\\windows\\system32\\config',
        ]);

        $this->assertFalse($result['valid']);
    }

    public function test_rejects_null_bytes_in_filename(): void
    {
        $result = $this->service->validateBase64Upload([
            'content_base64' => base64_encode('content'),
            'filename' => "test\0.txt",
        ]);

        $this->assertFalse($result['valid']);
    }

    // =====================
    // Blocked Extension Tests
    // =====================

    public function test_rejects_php_extension(): void
    {
        $result = $this->service->validateBase64Upload([
            'content_base64' => base64_encode('<?php echo "hello"; ?>'),
            'filename' => 'malware.php',
        ]);

        $this->assertFalse($result['valid']);
        $this->assertEquals('File type not allowed', $result['error']);
    }

    public function test_rejects_phtml_extension(): void
    {
        $result = $this->service->validateBase64Upload([
            'content_base64' => base64_encode('content'),
            'filename' => 'script.phtml',
        ]);

        $this->assertFalse($result['valid']);
    }

    public function test_rejects_exe_extension(): void
    {
        $result = $this->service->validateBase64Upload([
            'content_base64' => base64_encode('MZ executable'),
            'filename' => 'program.exe',
        ]);

        $this->assertFalse($result['valid']);
    }

    public function test_rejects_sh_extension(): void
    {
        $result = $this->service->validateBase64Upload([
            'content_base64' => base64_encode('#!/bin/bash'),
            'filename' => 'script.sh',
        ]);

        $this->assertFalse($result['valid']);
    }

    public function test_rejects_js_extension(): void
    {
        $result = $this->service->validateBase64Upload([
            'content_base64' => base64_encode('console.log("test")'),
            'filename' => 'script.js',
        ]);

        $this->assertFalse($result['valid']);
    }

    public function test_rejects_htaccess(): void
    {
        $result = $this->service->validateBase64Upload([
            'content_base64' => base64_encode('Options +ExecCGI'),
            'filename' => '.htaccess',
        ]);

        $this->assertFalse($result['valid']);
    }

    // =====================
    // Double Extension Tests
    // =====================

    public function test_rejects_double_extension_php_jpg(): void
    {
        $result = $this->service->validateBase64Upload([
            'content_base64' => base64_encode('<?php malware ?>'),
            'filename' => 'image.php.jpg',
        ]);

        $this->assertFalse($result['valid']);
    }

    public function test_rejects_double_extension_exe_pdf(): void
    {
        $result = $this->service->validateBase64Upload([
            'content_base64' => base64_encode('content'),
            'filename' => 'document.exe.pdf',
        ]);

        $this->assertFalse($result['valid']);
    }

    // =====================
    // Malicious Content Tests
    // =====================

    public function test_rejects_php_tags_in_content(): void
    {
        $maliciousContent = 'Some text <?php echo shell_exec($_GET["cmd"]); ?> more text';
        $result = $this->service->validateBase64Upload([
            'content_base64' => base64_encode($maliciousContent),
            'filename' => 'document.txt',
            'mime_type' => 'text/plain',
        ]);

        $this->assertFalse($result['valid']);
        $this->assertEquals('File contains potentially malicious content', $result['error']);
    }

    public function test_rejects_short_php_tags_in_content(): void
    {
        $maliciousContent = 'Image data <?= $variable ?> more data';
        $result = $this->service->validateBase64Upload([
            'content_base64' => base64_encode($maliciousContent),
            'filename' => 'image.jpg',
        ]);

        $this->assertFalse($result['valid']);
    }

    public function test_rejects_script_tags_in_content(): void
    {
        $maliciousContent = '<script>alert("xss")</script>';
        $result = $this->service->validateBase64Upload([
            'content_base64' => base64_encode($maliciousContent),
            'filename' => 'page.html',
        ]);

        $this->assertFalse($result['valid']);
    }

    public function test_rejects_asp_tags_in_content(): void
    {
        $maliciousContent = '<% Response.Write("ASP code") %>';
        $result = $this->service->validateBase64Upload([
            'content_base64' => base64_encode($maliciousContent),
            'filename' => 'document.txt',
        ]);

        $this->assertFalse($result['valid']);
    }

    // =====================
    // Base64 Encoding Tests
    // =====================

    public function test_rejects_invalid_base64(): void
    {
        $result = $this->service->validateBase64Upload([
            'content_base64' => 'not-valid-base64!!!',
            'filename' => 'test.txt',
        ]);

        $this->assertFalse($result['valid']);
        $this->assertEquals('Invalid base64 encoding', $result['error']);
    }

    // =====================
    // File Size Tests
    // =====================

    public function test_rejects_oversized_file(): void
    {
        // Create content larger than 10MB
        $largeContent = str_repeat('x', 11 * 1024 * 1024);
        $base64 = base64_encode($largeContent);

        $result = $this->service->validateBase64Upload([
            'content_base64' => $base64,
            'filename' => 'large.txt',
        ]);

        $this->assertFalse($result['valid']);
        $this->assertStringContainsString('File size exceeds', $result['error']);
    }

    // =====================
    // Sanitized Output Tests
    // =====================

    public function test_sanitized_output_contains_expected_fields(): void
    {
        $content = 'Test content';
        $result = $this->service->validateBase64Upload([
            'content_base64' => base64_encode($content),
            'filename' => 'test.txt',
            'mime_type' => 'text/plain',
        ]);

        $this->assertTrue($result['valid']);
        $this->assertArrayHasKey('content', $result['sanitized']);
        $this->assertArrayHasKey('filename', $result['sanitized']);
        $this->assertArrayHasKey('original_filename', $result['sanitized']);
        $this->assertArrayHasKey('mime_type', $result['sanitized']);
        $this->assertArrayHasKey('size', $result['sanitized']);
    }

    public function test_generates_unique_safe_filename(): void
    {
        $result = $this->service->validateBase64Upload([
            'content_base64' => base64_encode('content'),
            'filename' => 'My Document (1).txt',
        ]);

        $this->assertTrue($result['valid']);
        $this->assertNotEquals('My Document (1).txt', $result['sanitized']['filename']);
        $this->assertStringEndsWith('.txt', $result['sanitized']['filename']);
        $this->assertEquals('My Document (1).txt', $result['sanitized']['original_filename']);
    }

    // =====================
    // Store File Tests
    // =====================

    public function test_stores_file_successfully(): void
    {
        $content = 'Test file content';
        $sanitized = [
            'content' => $content,
            'filename' => 'test-file.txt',
        ];

        $path = $this->service->storeFile($sanitized, 'tickets/123');

        $this->assertStringStartsWith('attachments/tickets/123/', $path);
        Storage::disk('local')->assertExists($path);
    }

    // =====================
    // MIME Type Detection Tests
    // =====================

    public function test_detects_png_mime_type(): void
    {
        // Valid 1x1 PNG
        $pngContent = base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==');

        $result = $this->service->validateBase64Upload([
            'content_base64' => base64_encode($pngContent),
            'filename' => 'image.png',
        ]);

        $this->assertTrue($result['valid']);
        $this->assertEquals('image/png', $result['sanitized']['mime_type']);
    }

    public function test_detects_jpeg_mime_type(): void
    {
        // Minimal JPEG header (JFIF)
        $jpegHeader = hex2bin('ffd8ffe000104a46494600010100000100010000');
        $jpegContent = $jpegHeader . str_repeat("\x00", 100);

        $result = $this->service->validateBase64Upload([
            'content_base64' => base64_encode($jpegContent),
            'filename' => 'photo.jpg',
        ]);

        $this->assertTrue($result['valid']);
        $this->assertEquals('image/jpeg', $result['sanitized']['mime_type']);
    }

    // =====================
    // Allowed MIME Types
    // =====================

    public function test_allows_csv_files(): void
    {
        $csvContent = "name,email\nJohn,john@example.com";

        $result = $this->service->validateBase64Upload([
            'content_base64' => base64_encode($csvContent),
            'filename' => 'data.csv',
            'mime_type' => 'text/csv',
        ]);

        $this->assertTrue($result['valid']);
    }

    public function test_allows_json_files(): void
    {
        $jsonContent = '{"key": "value"}';

        $result = $this->service->validateBase64Upload([
            'content_base64' => base64_encode($jsonContent),
            'filename' => 'config.json',
            'mime_type' => 'application/json',
        ]);

        $this->assertTrue($result['valid']);
    }

    public function test_allows_zip_files(): void
    {
        // Minimal ZIP header
        $zipHeader = "PK\x03\x04";
        $zipContent = $zipHeader . str_repeat("\x00", 100);

        $result = $this->service->validateBase64Upload([
            'content_base64' => base64_encode($zipContent),
            'filename' => 'archive.zip',
        ]);

        $this->assertTrue($result['valid']);
    }
}
