import DOMPurify from 'dompurify';

/**
 * Sanitize HTML content to prevent XSS attacks.
 * Uses DOMPurify with a strict configuration.
 */
export function sanitizeHtml(dirty: string | null | undefined): string {
  if (!dirty) return '';

  return DOMPurify.sanitize(dirty, {
    ALLOWED_TAGS: [
      'p', 'br', 'b', 'i', 'u', 's', 'strong', 'em', 'span', 'div',
      'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
      'ul', 'ol', 'li',
      'a', 'img',
      'table', 'thead', 'tbody', 'tr', 'th', 'td',
      'blockquote', 'pre', 'code',
      'hr', 'sub', 'sup'
    ],
    ALLOWED_ATTR: [
      'href', 'src', 'alt', 'title', 'class', 'style', 'target', 'rel',
      'width', 'height', 'align', 'valign', 'colspan', 'rowspan'
    ],
    ALLOW_DATA_ATTR: false,
    ADD_ATTR: ['target'],
    FORBID_TAGS: ['script', 'style', 'iframe', 'form', 'input', 'object', 'embed'],
    FORBID_ATTR: ['onerror', 'onload', 'onclick', 'onmouseover', 'onfocus', 'onblur'],
  });
}

/**
 * Sanitize email content with more permissive settings for display.
 */
export function sanitizeEmailHtml(dirty: string | null | undefined, allowExternalImages = false): string {
  if (!dirty) return '';

  let sanitized = DOMPurify.sanitize(dirty, {
    ALLOWED_TAGS: [
      'p', 'br', 'b', 'i', 'u', 's', 'strong', 'em', 'span', 'div',
      'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
      'ul', 'ol', 'li',
      'a', 'img',
      'table', 'thead', 'tbody', 'tr', 'th', 'td',
      'blockquote', 'pre', 'code',
      'hr', 'sub', 'sup', 'font', 'center'
    ],
    ALLOWED_ATTR: [
      'href', 'src', 'alt', 'title', 'class', 'style', 'target', 'rel',
      'width', 'height', 'align', 'valign', 'colspan', 'rowspan',
      'color', 'bgcolor', 'border', 'cellpadding', 'cellspacing', 'face', 'size'
    ],
    ALLOW_DATA_ATTR: false,
    ADD_ATTR: ['target'],
    FORBID_TAGS: ['script', 'iframe', 'form', 'input', 'object', 'embed', 'link', 'meta'],
    FORBID_ATTR: ['onerror', 'onload', 'onclick', 'onmouseover', 'onfocus', 'onblur'],
    ADD_TAGS: [],
  });

  // Block external images if requested
  if (!allowExternalImages) {
    sanitized = sanitized.replace(
      /<img([^>]*)\ssrc=["'](https?:)?\/\/[^"']+["']([^>]*)>/gi,
      '<img$1 src="/images/blocked-image-placeholder.png" data-blocked="true" title="External image blocked"$3>'
    );
  }

  // Ensure all links open in new tab with security attributes
  sanitized = sanitized.replace(
    /<a\s([^>]*href=["'][^"']+["'][^>]*)>/gi,
    '<a $1 target="_blank" rel="noopener noreferrer">'
  );

  return sanitized;
}
