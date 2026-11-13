import type { RelGeoSemanticLine, RelGeoSemanticToken } from '@relgeo/language-service';

const RELGEO_TOKEN_KINDS: ReadonlySet<string> = new Set([
  'keyword',
  'container-keyword',
  'key',
  'geometry-key',
  'presentation-key',
  'layout-key',
  'parameter-key',
  'meta-key',
  'meta-preset-key',
  'component-param-key',
  'object-id',
  'object-type',
  'enum-value',
  'selector',
  'compat-alias',
  'string',
  'number',
  'unit',
  'angle',
  'boolean',
  'function',
  'query-function',
  'math-function',
  'collection-function',
  'anchor',
  'reference',
  'identifier',
  'operator',
  'punctuation',
  'comment',
]);

export type HastChild =
  | { type: 'text'; value: string }
  | {
      type: 'element';
      tagName: string;
      properties?: Record<string, unknown>;
      children?: HastChild[];
    };

export type RelGeoHighlightedSourceLine = {
  text: string;
  lineNumber: number;
  blockId?: string;
};

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function isSafeTokenKind(value: unknown): value is RelGeoSemanticToken['kind'] {
  return typeof value === 'string'
    && RELGEO_TOKEN_KINDS.has(value);
}

function safeTokensForLine(
  line: string,
  tokens: unknown,
): RelGeoSemanticToken[] {
  if (!Array.isArray(tokens)) return [];

  const safe: RelGeoSemanticToken[] = [];
  let cursor = 0;
  for (const candidate of tokens) {
    if (typeof candidate !== 'object' || candidate === null) continue;
    const token = candidate as Partial<RelGeoSemanticToken>;
    const start = token.start;
    const end = token.end;
    if (typeof start !== 'number'
      || typeof end !== 'number'
      || !Number.isInteger(start)
      || !Number.isInteger(end)
      || start < cursor
      || end <= start
      || end > line.length
      || !isSafeTokenKind(token.kind)) {
      continue;
    }

    safe.push({ start, end, kind: token.kind });
    cursor = end;
  }

  return safe;
}

function tokensAtLine(semanticLines: unknown, index: number): unknown {
  if (!Array.isArray(semanticLines)) return [];
  const line = semanticLines[index];
  if (typeof line !== 'object' || line === null) return [];
  return (line as Partial<RelGeoSemanticLine>).tokens;
}

function buildTokenChildren(
  line: string,
  tokens: unknown,
  classPrefix: string
): HastChild[] {
  const children: HastChild[] = [];
  let cursor = 0;

  for (const token of safeTokensForLine(line, tokens)) {
    if (token.start > cursor) {
      children.push({ type: 'text', value: line.slice(cursor, token.start) });
    }

    children.push({
      type: 'element',
      tagName: 'span',
      properties: {
        className: [`${classPrefix}__token`, `${classPrefix}__token--${token.kind}`],
        dataTokenKind: token.kind,
      },
      children: [{ type: 'text', value: line.slice(token.start, token.end) }],
    });

    cursor = token.end;
  }

  if (cursor < line.length) {
    children.push({ type: 'text', value: line.slice(cursor) });
  }

  return children;
}

function buildTokenHtml(
  lineText: string,
  tokens: unknown,
  classPrefix: string
): string {
  let cursor = 0;
  let html = '';

  for (const token of safeTokensForLine(lineText, tokens)) {
    if (token.start > cursor) {
      html += escapeHtml(lineText.slice(cursor, token.start));
    }

    html += `<span class="${classPrefix}__token ${classPrefix}__token--${token.kind}" data-token-kind="${token.kind}">${escapeHtml(
      lineText.slice(token.start, token.end)
    )}</span>`;
    cursor = token.end;
  }

  if (cursor < lineText.length) {
    html += escapeHtml(lineText.slice(cursor));
  }

  return html;
}

export function buildHighlightedChildren(
  source: string,
  semanticLines: RelGeoSemanticLine[],
  classPrefix: string
): HastChild[] {
  return source.split('\n').map((line, index, lines) => {
    const children: HastChild[] = buildTokenChildren(line, tokensAtLine(semanticLines, index), classPrefix);
    if (index < lines.length - 1) {
      children.push({ type: 'text', value: '\n' });
    }

    return {
      type: 'element',
      tagName: 'span',
      properties: {
        className: ['rg-line'],
        dataLine: index + 1,
      },
      children,
    };
  });
}

export function buildHighlightedHtml(
  sourceLines: RelGeoHighlightedSourceLine[],
  semanticLines: RelGeoSemanticLine[],
  classPrefix: string
): string {
  return sourceLines
    .map((line, index) => {
      const blockAttr = line.blockId
        ? ` data-block-id="${escapeHtml(line.blockId)}"`
        : '';

      return `<span class="rg-line" data-line="${line.lineNumber}"${blockAttr}>${buildTokenHtml(
        line.text,
        tokensAtLine(semanticLines, index),
        classPrefix
      )}</span>`;
    })
    .join('');
}
