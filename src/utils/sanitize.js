import xss from 'xss';

const SAFE_RICH_HTML_OPTIONS = {
  whiteList: {
    ...xss.whiteList,
    h1: ['class'],
    h2: ['class'],
    h3: ['class'],
    h4: ['class'],
    p: ['class'],
    ul: ['class'],
    ol: ['class'],
    li: ['class'],
    blockquote: ['class'],
    code: ['class'],
    pre: ['class'],
    a: ['href', 'title', 'target', 'rel', 'class'],
    img: ['src', 'alt', 'title', 'width', 'height', 'class', 'loading'],
    span: ['class'],
    strong: [],
    em: [],
    br: [],
    hr: [],
    table: ['class'],
    thead: [],
    tbody: [],
    tr: [],
    th: ['colspan', 'rowspan'],
    td: ['colspan', 'rowspan'],
  },
  stripIgnoreTag: true,
  stripIgnoreTagBody: ['script', 'style', 'iframe'],
};

const richSanitizer = new xss.FilterXSS(SAFE_RICH_HTML_OPTIONS);

/**
 * Sanitizes rich CMS / blog HTML while stripping dangerous scripts and event handlers.
 */
export function sanitizeHtml(html = '') {
  if (typeof html !== 'string') return '';
  return richSanitizer.process(html);
}

/**
 * Strips all HTML tags cleanly for plain-text inputs.
 */
export function stripHtml(input = '') {
  if (typeof input !== 'string') return '';
  return xss(input, { whiteList: {}, stripIgnoreTag: true, stripIgnoreTagBody: true }).trim();
}
