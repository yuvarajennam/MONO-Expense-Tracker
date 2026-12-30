/**
 * MONO — Safe HTML Escaping Utility (Stage 05 Security Hardening)
 * Prevents XSS when rendering user-entered strings (titles, notes, category names,
 * goal names, commitments, display names) inside template literals.
 */

const ESCAPE_MAP = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

export function escapeHtml(value) {
  if (value === null || value === undefined) return '';
  return String(value).replace(/[&<>"']/g, (ch) => ESCAPE_MAP[ch]);
}

