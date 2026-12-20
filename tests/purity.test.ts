import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { ROOT, sourceFiles } from './helpers';

// Rule 7: the analyzer is pure TypeScript so it can move to other platforms.
describe('analyzer purity', () => {
  it('imports nothing from Electron or Node', () => {
    const offenders: string[] = [];
    for (const file of sourceFiles(['packages/analyzer/src'], ['.ts'])) {
      if (file.endsWith('.test.ts')) continue;
      const text = fs.readFileSync(file, 'utf8');
      for (const m of text.matchAll(/(?:from\s+|import\s*\(\s*|require\s*\(\s*)['"]([^'"]+)['"]/g)) {
        const spec = m[1]!;
        if (spec === 'electron' || spec.startsWith('node:') || !spec.startsWith('.')) {
          offenders.push(`${path.relative(ROOT, file)}: ${spec}`);
        }
      }
    }
    expect(offenders).toEqual([]);
  });
});
