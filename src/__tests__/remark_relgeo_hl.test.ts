import { describe, expect, it } from 'vitest';
import type { Root } from 'mdast';
import { RelGeoLanguageService } from '@relgeo/language-service';
import { buildHighlightedHtml, remarkRelgeoHl } from '../index';

type HighlightedChild = {
  type: 'element' | 'text';
  tagName?: string;
  properties?: Record<string, unknown>;
  children?: HighlightedChild[];
  value?: string;
};

type HighlightedCodeNode = {
  lang: string | null;
  data?: {
    hName?: string;
    hProperties?: Record<string, unknown>;
    hChildren?: Array<{
      type: 'element';
      tagName: string;
      properties?: Record<string, unknown>;
      children?: HighlightedChild[];
    }>;
  };
};

function textContent(node: HighlightedChild): string {
  if (node.type === 'text') return node.value ?? '';
  return (node.children ?? []).map(textContent).join('');
}

function runPlugin(
  source: string,
  options: Parameters<typeof remarkRelgeoHl>[0] = {},
  position?: {
    start: { line: number; column: number; offset?: number };
    end: { line: number; column: number; offset?: number };
  },
) {
  const tree: Root = {
    type: 'root',
    children: [
      {
        type: 'code',
        lang: 'rg',
        meta: null,
        value: source,
        position,
      },
    ],
  };

  const transformer = remarkRelgeoHl({
    ...options,
    languageService: options.languageService === undefined
      ? new RelGeoLanguageService()
      : options.languageService,
  });
  transformer(tree);

  return tree.children[0] as HighlightedCodeNode;
}

describe('@relgeo/remark-relgeo-hl', () => {
  it('converts rg fences into pre > code with semantic token spans', () => {
    const node = runPlugin(`objects:
  panel:
    type: rect
    size: [80mm, 40]
    center: panel.center
    meta:
      strokeWidth: 1
      role: centerline
      intent: datum
      fill: none
      width: 2
    place:
      center: panel.center
    style: guideLine
parameters:
  width:
    default: max(distance(panel.center, panel.right), 80mm)
views:
  front:
    target: panel
    scale: 1
    filter:
      roles: [final]
repeatTest:
  spacing: fixed-distance
  pick: first
derived:
  itemCount: count(panel.holes) # note`);

    expect(node.lang).toBeNull();
    expect(node.data?.hName).toBe('pre');
    expect(node.data?.hProperties?.['data-relgeo-kind']).toBe('highlight');
    expect(node.data?.hProperties?.['data-relgeo-dsl-version']).toBe('0.5');
    expect(node.data?.hProperties?.['data-relgeo-package-line']).toBe('0.5.x');
    expect(node.data?.hProperties?.['data-relgeo-plugin']).toBe('remark-relgeo-hl');

    const codeChild = node.data?.hChildren?.[0];
    expect(codeChild?.tagName).toBe('code');

    const lines = codeChild?.children ?? [];
    expect(lines).toHaveLength(28);

    const firstLine = lines[0];
    expect(firstLine?.tagName).toBe('span');
    expect(firstLine?.properties?.className).toEqual(['rg-line']);

    const lineChildren = firstLine?.children ?? [];
    const tokenKinds = lineChildren
      .filter((child) => child.type === 'element')
      .map((child) => child.properties?.dataTokenKind);

    expect(tokenKinds).toContain('container-keyword');

    const valueLine = lines[4];
    const valueTokenKinds = (valueLine?.children ?? [])
      .filter((child) => child.type === 'element')
      .map((child) => child.properties?.dataTokenKind);

    expect(valueTokenKinds).toContain('geometry-key');
    expect(valueTokenKinds).toContain('reference');

    const metaLine = lines[6];
    const metaTokenKinds = (metaLine?.children ?? [])
      .filter((child) => child.type === 'element')
      .map((child) => child.properties?.dataTokenKind);

    expect(metaTokenKinds).toContain('meta-key');

    const enumMetaLine = lines[7];
    const enumMetaTokenKinds = (enumMetaLine?.children ?? [])
      .filter((child) => child.type === 'element')
      .map((child) => child.properties?.dataTokenKind);

    expect(enumMetaTokenKinds).toContain('enum-value');

    const aliasLine = lines[10];
    const aliasTokenKinds = (aliasLine?.children ?? [])
      .filter((child) => child.type === 'element')
      .map((child) => child.properties?.dataTokenKind);

    expect(aliasTokenKinds).toContain('compat-alias');

    const layoutLine = lines[11];
    const layoutTokenKinds = (layoutLine?.children ?? [])
      .filter((child) => child.type === 'element')
      .map((child) => child.properties?.dataTokenKind);

    expect(layoutTokenKinds).toContain('layout-key');

    const presentationLine = lines[13];
    const presentationTokenKinds = (presentationLine?.children ?? [])
      .filter((child) => child.type === 'element')
      .map((child) => child.properties?.dataTokenKind);

    expect(presentationTokenKinds).toContain('compat-alias');

    const parameterLine = lines[15];
    const parameterTokenKinds = (parameterLine?.children ?? [])
      .filter((child) => child.type === 'element')
      .map((child) => child.properties?.dataTokenKind);

    expect(parameterTokenKinds).toContain('parameter-key');

    const expressionLine = lines[16];
    const expressionTokenKinds = (expressionLine?.children ?? [])
      .filter((child) => child.type === 'element')
      .map((child) => child.properties?.dataTokenKind);

    expect(expressionTokenKinds).toContain('math-function');
    expect(expressionTokenKinds).toContain('query-function');

    const filterEnumLine = lines[22];
    const filterEnumTokenKinds = (filterEnumLine?.children ?? [])
      .filter((child) => child.type === 'element')
      .map((child) => child.properties?.dataTokenKind);

    expect(filterEnumTokenKinds).toContain('enum-value');

    const selectorLine = lines[25];
    const selectorTokenKinds = (selectorLine?.children ?? [])
      .filter((child) => child.type === 'element')
      .map((child) => child.properties?.dataTokenKind);

    expect(selectorTokenKinds).toContain('selector');
    expect(selectorTokenKinds).toContain('geometry-key');

    const finalLine = lines[27];
    const finalTokenKinds = (finalLine?.children ?? [])
      .filter((child) => child.type === 'element')
      .map((child) => child.properties?.dataTokenKind);

    expect(finalTokenKinds).toContain('comment');
    expect(finalTokenKinds).toContain('collection-function');
  });

  it('leaves non-rg fences untouched', () => {
    const tree: Root = {
      type: 'root',
      children: [
        {
          type: 'code',
          lang: 'yaml',
          meta: null,
          value: 'foo: bar',
        },
      ],
    };

    const transformer = remarkRelgeoHl();
    transformer(tree);

    const node = tree.children[0] as HighlightedCodeNode;
    expect(node.lang).toBe('yaml');
    expect(node.data).toBeUndefined();
  });

  it('supports explicit fence overrides while preserving the default mapping', () => {
    const targetTree: Root = {
      type: 'root',
      children: [{ type: 'code', lang: 'relgeo', meta: null, value: 'objects:' }],
    };
    const nonTargetTree: Root = {
      type: 'root',
      children: [{ type: 'code', lang: 'rg', meta: null, value: 'objects:' }],
    };

    remarkRelgeoHl({ fence: 'relgeo', languageService: null })(targetTree);
    remarkRelgeoHl({ fence: 'relgeo', languageService: null })(nonTargetTree);

    expect((targetTree.children[0] as any).lang).toBeNull();
    expect((targetTree.children[0] as any).data.hProperties['data-relgeo-fence']).toBe('relgeo');
    expect((nonTargetTree.children[0] as any).lang).toBe('rg');
    expect((nonTargetTree.children[0] as any).data).toBeUndefined();
  });

  it('renders line-based highlighted HTML for animation consumers', () => {
    const sourceLines = [
      { text: 'objects:', lineNumber: 1 },
      { text: '  panel:', lineNumber: 2, blockId: 'panel-block' },
      { text: '    type: rect', lineNumber: 3, blockId: 'panel-block' },
      { text: '    fill: "#fff"', lineNumber: 4, blockId: 'style-block' },
    ];
    const source = sourceLines.map((line) => line.text).join('\n');
    const semanticLines = new RelGeoLanguageService().getSemanticTokens(source);

    const html = buildHighlightedHtml(sourceLines, semanticLines, 'relgeo-hl');

    expect(html).toContain('data-line="1"');
    expect(html).toContain('data-line="4"');
    expect(html).toContain('data-block-id="panel-block"');
    expect(html).toContain('data-block-id="style-block"');
    expect(html).toContain('relgeo-hl__token--container-keyword');
    expect(html).toContain('relgeo-hl__token--object-id');
    expect(html).toContain('relgeo-hl__token--object-type');
    expect(html).toContain('relgeo-hl__token--string');
  });

  it('preserves source when the language service fails', () => {
    const node = runPlugin('objects:\n  panel:\n    type: rect', {
      languageService: {
        getSemanticTokens: () => {
          throw new Error('synthetic token service failure');
        },
      },
    }, {
      start: { line: 8, column: 3, offset: 90 },
      end: { line: 10, column: 16, offset: 127 },
    });

    expect(node.data?.hProperties?.['data-relgeo-kind']).toBe('highlight-error');
    expect(node.data?.hProperties?.['data-relgeo-diagnostic']).toBeDefined();
    expect(node.data?.hChildren?.[0]?.children?.[0]?.children?.[0]?.value).toBe('objects:');

    const diagnostic = JSON.parse(
      String(node.data?.hProperties?.['data-relgeo-diagnostic']),
    );
    expect(diagnostic).toMatchObject({
      code: 'HIGHLIGHT_SERVICE_FAILED',
      severity: 'error',
      phase: 'highlight',
      location: { fence: 'rg' },
    });
    expect(diagnostic.location.range.start.line).toBe(8);
  });

  it('uses an independent source-preserving lexical fallback when the service is unavailable', () => {
    const source = 'objects:\n  panel:\n    type: rect';
    const node = runPlugin(source, { languageService: null });
    const properties = node.data?.hProperties ?? {};
    const codeChild = node.data?.hChildren?.[0];
    const renderedText = codeChild?.children?.map(textContent).join('');

    expect(properties['data-relgeo-kind']).toBe('highlight-error');
    expect(properties['data-relgeo-diagnostic']).toContain('Semantic token service unavailable');
    expect(renderedText).toContain(source);
    expect(codeChild?.children?.flatMap((line) => line.children ?? [])
      .some((child) => child.type === 'element')).toBe(false);
  });

  it('keeps lexical fallback opt-in strictness explicit', () => {
    expect(() => runPlugin('objects:', {
      failurePolicy: 'strict',
      languageService: null,
    })).toThrowError(expect.objectContaining({ name: 'RemarkRelgeoHlError' }));
  });

  it('keeps service-failure fallback deterministic across repeated transforms', () => {
    const source = 'objects:\n  panel:\n    type: rect';
    const options = {
      languageService: {
        getSemanticTokens: () => {
          throw new Error('synthetic token service failure');
        },
      },
    };

    const first = runPlugin(source, options);
    const second = runPlugin(source, options);

    expect(first.data?.hProperties).toEqual(second.data?.hProperties);
    expect(first.data?.hChildren).toEqual(second.data?.hChildren);
    expect(first.data?.hChildren?.[0]?.children?.map((line) => line.children?.[0]?.value))
      .toEqual(['objects:', '  panel:', '    type: rect']);
  });

  it('ignores malformed token spans without losing source or creating unsafe classes', () => {
    const source = 'objects: <unsafe & value>';
    const node = runPlugin(source, {
      languageService: {
        getSemanticTokens: () => [{
          line: 0,
          tokens: [
            { start: -1, end: 99, kind: '"><img src=x onerror=alert(1)>' },
            { start: 0, end: 8, kind: 'container-keyword' },
            { start: 4, end: 14, kind: 'identifier' },
          ],
        }],
      } as any,
    });

    const codeChild = node.data?.hChildren?.[0];
    const renderedText = codeChild?.children?.map(textContent).join('');

    expect(renderedText).toBe(source);
    expect(JSON.stringify(codeChild)).not.toContain('onerror');
    expect(codeChild?.children?.[0]?.children?.some(
      (child) => child.type === 'element' && child.properties?.dataTokenKind === 'container-keyword',
    )).toBe(true);
  });

  it('preserves unsupported source and whitespace when the service returns no tokens', () => {
    const source = 'unsupported: "<script>"  \n\n  trailing  ';
    const node = runPlugin(source, {
      languageService: {
        getSemanticTokens: () => [],
      },
    });

    const codeChild = node.data?.hChildren?.[0];
    const renderedText = codeChild?.children
      ?.flatMap((line) => line.children ?? [])
      .filter((child) => child.type === 'text')
      .map((child) => child.value)
      .join('');

    expect(renderedText).toBe(source);
    expect(codeChild?.children).toHaveLength(3);
    expect(codeChild?.children?.every((line) => line.children?.every(
      (child) => child.type === 'text',
    ))).toBe(true);
  });

  it('turns an invalid service response into a source-preserving diagnostic fallback', () => {
    const source = 'objects:\n  panel:\n    type: rect';
    const node = runPlugin(source, {
      languageService: {
        getSemanticTokens: () => null as any,
      },
    });

    const codeChild = node.data?.hChildren?.[0];
    expect(codeChild?.children?.map(textContent).join('')).toBe(source);
    expect(node.data?.hProperties?.['data-relgeo-kind']).toBe('highlight-error');
    expect(node.data?.hProperties?.['data-relgeo-diagnostic']).toContain(
      'invalid token response',
    );
  });

  it('escapes source and ignores invalid token kinds in direct HTML output', () => {
    const html = buildHighlightedHtml(
      [{ text: '<script> & "quoted"', lineNumber: 1 }],
      [{
        line: 0,
        tokens: [{ start: 0, end: 8, kind: '"><script>' as any }],
      }],
      'relgeo-hl',
    );

    expect(html).toContain('&lt;script&gt; &amp; &quot;quoted&quot;');
    expect(html).not.toContain('<script>');
    expect(html).not.toContain('onerror');
  });

  it('allows strict callers to fail on token-service errors', () => {
    expect(() => runPlugin('objects:', {
      failurePolicy: 'strict',
      languageService: {
        getSemanticTokens: () => {
          throw new Error('synthetic token service failure');
        },
      },
    })).toThrowError(expect.objectContaining({ name: 'RemarkRelgeoHlError' }));
  });

  it('validates highlighter options while ignoring unknown keys', () => {
    expect(() => remarkRelgeoHl({ unknownOption: true } as any)).not.toThrow();
    expect(() => remarkRelgeoHl({ fence: ' ' })).toThrow(TypeError);
    expect(() => remarkRelgeoHl({ classPrefix: 'not valid' })).toThrow(TypeError);
    expect(() => remarkRelgeoHl({ failurePolicy: 'sometimes' as any })).toThrow(TypeError);
    expect(() => remarkRelgeoHl({ languageService: {} as any })).toThrow(TypeError);
  });
});
