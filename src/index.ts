import type { Code, Root } from 'mdast';
import { RelGeoLanguageService } from '@relgeo/language-service';
import type { RelGeoSemanticLine } from '@relgeo/language-service';
import { visit } from 'unist-util-visit';
import { buildHighlightedChildren } from './render';

export const RELGEO_DSL_VERSION = '0.5';
export const RELGEO_PACKAGE_LINE = '0.5.x';

export type RemarkRelgeoHlFailurePolicy = 'tolerant' | 'strict';

export interface RemarkRelgeoHlDiagnostic {
  code: 'HIGHLIGHT_SERVICE_FAILED';
  severity: 'error';
  message: string;
  phase: 'highlight';
  location: {
    fence: string;
    range?: {
      start: { line: number; column: number; offset?: number };
      end: { line: number; column: number; offset?: number };
    };
  };
}

export class RemarkRelgeoHlError extends Error {
  readonly diagnostic: RemarkRelgeoHlDiagnostic;

  constructor(diagnostic: RemarkRelgeoHlDiagnostic) {
    super(diagnostic.message);
    this.name = 'RemarkRelgeoHlError';
    this.diagnostic = diagnostic;
  }
}

export interface RemarkRelgeoHlOptions {
  classPrefix?: string;
  fence?: string;
  failurePolicy?: RemarkRelgeoHlFailurePolicy;
  languageService?: Pick<RelGeoLanguageService, 'getSemanticTokens'> | null;
}

type AnnotatedCode = Code & {
  data?: {
    hName?: string;
    hProperties?: Record<string, unknown>;
    hChildren?: import('./render').HastChild[];
  };
  meta?: string | null;
};

function createHighlightDiagnostic(
  error: unknown,
  code: AnnotatedCode,
  fence: string,
): RemarkRelgeoHlDiagnostic {
  const position = code.position;
  return {
    code: 'HIGHLIGHT_SERVICE_FAILED',
    severity: 'error',
    message: error instanceof Error ? error.message : String(error),
    phase: 'highlight',
    location: {
      fence,
      ...(position ? { range: position } : {}),
    },
  };
}

function serializeDiagnostic(diagnostic: RemarkRelgeoHlDiagnostic): string {
  return JSON.stringify(diagnostic);
}

function requestSemanticLines(
  languageService: Pick<RelGeoLanguageService, 'getSemanticTokens'>,
  source: string,
): RelGeoSemanticLine[] {
  const semanticLines = languageService.getSemanticTokens(source);
  if (!Array.isArray(semanticLines)) {
    throw new Error('Semantic token service returned an invalid token response.');
  }
  return semanticLines;
}

function validateClassPrefix(value: string): string {
  if (!/^[A-Za-z_][A-Za-z0-9_-]*$/.test(value)) {
    throw new TypeError('classPrefix must be a non-empty CSS class prefix without whitespace.');
  }

  return value;
}

function validateOptions(options: RemarkRelgeoHlOptions): {
  fence: string;
  classPrefix: string;
  failurePolicy: RemarkRelgeoHlFailurePolicy;
} {
  const fence = options.fence ?? 'rg';
  if (typeof fence !== 'string' || fence.trim() === '' || /\s/.test(fence)) {
    throw new TypeError('fence must be a non-empty language identifier without whitespace.');
  }

  const classPrefix = validateClassPrefix(options.classPrefix ?? 'relgeo-hl');
  const failurePolicy = options.failurePolicy ?? 'tolerant';
  if (failurePolicy !== 'tolerant' && failurePolicy !== 'strict') {
    throw new TypeError("failurePolicy must be either 'tolerant' or 'strict'.");
  }

  if (
    options.languageService !== undefined
    && options.languageService !== null
    && typeof options.languageService.getSemanticTokens !== 'function'
  ) {
    throw new TypeError('languageService must expose getSemanticTokens when provided.');
  }

  return { fence, classPrefix, failurePolicy };
}

export function remarkRelgeoHl(options: RemarkRelgeoHlOptions = {}) {
  const { fence, classPrefix, failurePolicy } = validateOptions(options);
  const languageService = options.languageService === null
    ? null
    : options.languageService ?? new RelGeoLanguageService();

  return function transformer(tree: Root) {
    visit(tree, 'code', (node) => {
      const code = node as AnnotatedCode;
      if (code.lang !== fence) return;

      let semanticLines: RelGeoSemanticLine[] = [];
      let diagnostic: RemarkRelgeoHlDiagnostic | null = null;

      if (languageService === null) {
        diagnostic = createHighlightDiagnostic(
          new Error('Semantic token service unavailable; using lexical fallback.'),
          code,
          fence,
        );
      } else {
        try {
          semanticLines = requestSemanticLines(languageService, code.value);
        } catch (error) {
        diagnostic = createHighlightDiagnostic(error, code, fence);
        if (failurePolicy === 'strict') {
          throw new RemarkRelgeoHlError(diagnostic);
        }
        }
      }

      if (diagnostic && failurePolicy === 'strict') {
        throw new RemarkRelgeoHlError(diagnostic);
      }

      code.lang = null;

      code.data = {
        ...(code.data ?? {}),
        hName: 'pre',
        hProperties: {
          className: [
            'astro-code',
            classPrefix,
            `${classPrefix}--${fence}`,
            ...(diagnostic ? [`${classPrefix}--fallback`] : []),
          ],
          'data-relgeo-kind': diagnostic ? 'highlight-error' : 'highlight',
          'data-relgeo-fence': fence,
          'data-relgeo-dsl-version': RELGEO_DSL_VERSION,
          'data-relgeo-package-line': RELGEO_PACKAGE_LINE,
          'data-relgeo-plugin': 'remark-relgeo-hl',
          'data-relgeo-meta': code.meta ?? '',
          ...(diagnostic
            ? {
                'data-relgeo-diagnostic': serializeDiagnostic(diagnostic),
                role: 'alert',
              }
            : {}),
        },
        hChildren: [
          {
            type: 'element',
            tagName: 'code',
            properties: {
              className: [`language-${fence}`, `${classPrefix}__code`],
            },
            children: buildHighlightedChildren(code.value, semanticLines, classPrefix),
          },
        ],
      };
    });
  };
}

export * from './render';
export default remarkRelgeoHl;
