import fs from 'node:fs';
import path from 'node:path';

export const ROOT = path.resolve(__dirname, '..');

const SKIP = new Set(['node_modules', 'dist', 'dist-electron', 'release']);

/** Every source file under the given repo-relative directories. */
export function sourceFiles(dirs: string[], exts = ['.ts', '.tsx', '.html', '.js']): string[] {
  const out: string[] = [];
  const walk = (dir: string) => {
    if (!fs.existsSync(dir)) return;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (SKIP.has(entry.name)) continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (exts.includes(path.extname(entry.name))) out.push(full);
    }
  };
  for (const d of dirs) walk(path.join(ROOT, d));
  return out;
}
