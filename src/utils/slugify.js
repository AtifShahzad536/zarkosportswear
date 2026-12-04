/**
 * Generates clean URL-safe slugs preserving hyphens and lowercase ASCII characters.
 */
export function slugify(input = '') {
  return String(input)
    .toLowerCase()
    .trim()
    .replace(/['"`]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/**
 * Escapes special regex characters before constructing MongoDB $regex filters.
 */
export function escapeRegex(value = '') {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
