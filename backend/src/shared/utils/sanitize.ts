/**
 * Escapes HTML special characters to prevent XSS when embedding
 * user-controlled strings in HTML contexts (emails, SSE data).
 */
export function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#x27;')
    .replace(/\//g, '&#x2F;')
}

/**
 * Strips all HTML tags from a string — used for plain-text contexts
 * where HTML should never appear (log messages, audit entries).
 */
export function stripHtml(str: string): string {
  return str.replace(/<[^>]*>/g, '')
}
