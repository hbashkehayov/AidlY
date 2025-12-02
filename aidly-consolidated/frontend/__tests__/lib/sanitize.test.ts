/**
 * @jest-environment jsdom
 */
import { sanitizeHtml, sanitizeEmailHtml } from '@/lib/sanitize';

describe('sanitizeHtml', () => {
  it('returns empty string for null input', () => {
    expect(sanitizeHtml(null)).toBe('');
  });

  it('returns empty string for undefined input', () => {
    expect(sanitizeHtml(undefined)).toBe('');
  });

  it('returns empty string for empty string input', () => {
    expect(sanitizeHtml('')).toBe('');
  });

  it('preserves allowed HTML tags', () => {
    const input = '<p>Hello <strong>World</strong></p>';
    const result = sanitizeHtml(input);
    expect(result).toContain('<p>');
    expect(result).toContain('<strong>');
    expect(result).toContain('Hello');
    expect(result).toContain('World');
  });

  it('removes script tags', () => {
    const input = '<p>Hello</p><script>alert("xss")</script>';
    const result = sanitizeHtml(input);
    expect(result).not.toContain('<script>');
    expect(result).not.toContain('alert');
    expect(result).toContain('<p>Hello</p>');
  });

  it('removes iframe tags', () => {
    const input = '<p>Content</p><iframe src="http://evil.com"></iframe>';
    const result = sanitizeHtml(input);
    expect(result).not.toContain('<iframe');
    expect(result).not.toContain('evil.com');
  });

  it('removes form tags', () => {
    const input = '<form action="/steal"><input type="text"></form>';
    const result = sanitizeHtml(input);
    expect(result).not.toContain('<form');
    expect(result).not.toContain('<input');
  });

  it('removes event handlers', () => {
    const input = '<img src="x" onerror="alert(1)">';
    const result = sanitizeHtml(input);
    expect(result).not.toContain('onerror');
    expect(result).not.toContain('alert');
  });

  it('removes onclick handlers', () => {
    const input = '<a href="#" onclick="steal()">Click</a>';
    const result = sanitizeHtml(input);
    expect(result).not.toContain('onclick');
    expect(result).not.toContain('steal');
  });

  it('preserves anchor tags with href', () => {
    const input = '<a href="https://example.com">Link</a>';
    const result = sanitizeHtml(input);
    expect(result).toContain('<a');
    expect(result).toContain('href="https://example.com"');
  });

  it('preserves images with allowed attributes', () => {
    const input = '<img src="image.jpg" alt="Test" width="100">';
    const result = sanitizeHtml(input);
    expect(result).toContain('src="image.jpg"');
    expect(result).toContain('alt="Test"');
  });

  it('preserves table elements', () => {
    const input = '<table><tr><td>Cell</td></tr></table>';
    const result = sanitizeHtml(input);
    expect(result).toContain('<table>');
    expect(result).toContain('<tr>');
    expect(result).toContain('<td>');
  });

  it('preserves list elements', () => {
    const input = '<ul><li>Item 1</li><li>Item 2</li></ul>';
    const result = sanitizeHtml(input);
    expect(result).toContain('<ul>');
    expect(result).toContain('<li>');
  });

  it('preserves heading elements', () => {
    const input = '<h1>Title</h1><h2>Subtitle</h2>';
    const result = sanitizeHtml(input);
    expect(result).toContain('<h1>');
    expect(result).toContain('<h2>');
  });

  it('removes object tags', () => {
    const input = '<object data="flash.swf"></object>';
    const result = sanitizeHtml(input);
    expect(result).not.toContain('<object');
  });

  it('removes embed tags', () => {
    const input = '<embed src="plugin.swf">';
    const result = sanitizeHtml(input);
    expect(result).not.toContain('<embed');
  });

  it('handles complex nested structures', () => {
    const input = `
      <div>
        <p>Normal content</p>
        <script>malicious()</script>
        <ul>
          <li onclick="attack()">Item</li>
        </ul>
      </div>
    `;
    const result = sanitizeHtml(input);
    expect(result).toContain('<p>Normal content</p>');
    expect(result).toContain('<ul>');
    expect(result).toContain('<li>Item</li>');
    expect(result).not.toContain('<script>');
    expect(result).not.toContain('onclick');
    expect(result).not.toContain('malicious');
  });
});

describe('sanitizeEmailHtml', () => {
  it('returns empty string for null input', () => {
    expect(sanitizeEmailHtml(null)).toBe('');
  });

  it('returns empty string for undefined input', () => {
    expect(sanitizeEmailHtml(undefined)).toBe('');
  });

  it('preserves basic HTML structure', () => {
    const input = '<p>Hello <strong>World</strong></p>';
    const result = sanitizeEmailHtml(input);
    expect(result).toContain('<p>');
    expect(result).toContain('<strong>');
  });

  it('removes script tags', () => {
    const input = '<script>alert("xss")</script><p>Content</p>';
    const result = sanitizeEmailHtml(input);
    expect(result).not.toContain('<script>');
    expect(result).toContain('<p>Content</p>');
  });

  it('blocks external images by default', () => {
    const input = '<img src="https://external.com/image.jpg" alt="External">';
    const result = sanitizeEmailHtml(input, false);
    expect(result).toContain('data-blocked="true"');
    expect(result).not.toContain('https://external.com');
  });

  it('allows external images when flag is set', () => {
    const input = '<img src="https://external.com/image.jpg" alt="External">';
    const result = sanitizeEmailHtml(input, true);
    expect(result).toContain('https://external.com/image.jpg');
    expect(result).not.toContain('data-blocked');
  });

  it('adds target="_blank" to links', () => {
    const input = '<a href="https://example.com">Link</a>';
    const result = sanitizeEmailHtml(input);
    expect(result).toContain('target="_blank"');
    expect(result).toContain('rel="noopener noreferrer"');
  });

  it('preserves font tags for email compatibility', () => {
    const input = '<font color="red">Text</font>';
    const result = sanitizeEmailHtml(input);
    expect(result).toContain('<font');
    expect(result).toContain('color="red"');
  });

  it('preserves center tags for email compatibility', () => {
    const input = '<center>Centered text</center>';
    const result = sanitizeEmailHtml(input);
    expect(result).toContain('<center>');
  });

  it('removes link tags', () => {
    const input = '<link rel="stylesheet" href="evil.css"><p>Content</p>';
    const result = sanitizeEmailHtml(input);
    expect(result).not.toContain('<link');
    expect(result).not.toContain('evil.css');
  });

  it('removes meta tags', () => {
    const input = '<meta http-equiv="refresh" content="0;url=evil.com"><p>Content</p>';
    const result = sanitizeEmailHtml(input);
    expect(result).not.toContain('<meta');
  });

  it('handles protocol-relative image URLs', () => {
    const input = '<img src="//external.com/image.jpg">';
    const result = sanitizeEmailHtml(input, false);
    expect(result).toContain('data-blocked="true"');
  });

  it('preserves table styling attributes', () => {
    const input = '<table border="1" cellpadding="5" cellspacing="0"><tr><td bgcolor="#fff">Cell</td></tr></table>';
    const result = sanitizeEmailHtml(input);
    expect(result).toContain('border="1"');
    expect(result).toContain('cellpadding="5"');
    expect(result).toContain('bgcolor="#fff"');
  });
});
