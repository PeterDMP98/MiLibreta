import en from '../locales/en.json';
import es from '../locales/es.json';

interface NodeFs {
  readdirSync(path: string, options: { withFileTypes: true }): {
    name: string;
    isDirectory: () => boolean;
  }[];
  readFileSync(path: string, encoding: string): string;
}

interface NodePath {
  join(...paths: string[]): string;
  resolve(...paths: string[]): string;
}

const fs = require('node:fs') as NodeFs;
const path = require('node:path') as NodePath;

function collectKeys(obj: Record<string, unknown>, prefix = ''): string[] {
  const keys: string[] = [];
  for (const [key, value] of Object.entries(obj)) {
    const fullKey = prefix ? `${prefix}.${key}` : key;
    if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
      keys.push(...collectKeys(value as Record<string, unknown>, fullKey));
    } else {
      keys.push(fullKey);
    }
  }
  return keys.sort();
}

function listSourceFiles(dir: string): string[] {
  const files: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === '__tests__' || entry.name === 'node_modules') {
      continue;
    }
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...listSourceFiles(full));
    } else if (entry.name.endsWith('.ts') || entry.name.endsWith('.tsx')) {
      files.push(full);
    }
  }
  return files;
}

describe('i18n locale parity & codebase audit', () => {
  it('keeps identical translation keys between es.json and en.json', () => {
    const esKeys = collectKeys(es);
    const enKeys = collectKeys(en);
    expect(enKeys).toEqual(esKeys);
    expect(esKeys.length).toBeGreaterThan(0);
  });

  it('verifies every static t() key used across src/ exists in both es.json and en.json', () => {
    const esKeySet = new Set(collectKeys(es));
    const enKeySet = new Set(collectKeys(en));
    const srcRoot = path.resolve(process.cwd(), 'src');
    const sourceFiles = listSourceFiles(srcRoot);

    const staticKeyRegex = /\bt\(\s*['"]([a-zA-Z0-9_.-]+)['"]/g;
    const missingInEs: string[] = [];
    const missingInEn: string[] = [];
    let inspectedKeyCount = 0;

    for (const filePath of sourceFiles) {
      const content = fs.readFileSync(filePath, 'utf8');
      let match: RegExpExecArray | null = staticKeyRegex.exec(content);
      while (match !== null) {
        const key = match[1];
        if (key) {
          inspectedKeyCount += 1;
          const existsEs = esKeySet.has(key) || esKeySet.has(`${key}_one`);
          const existsEn = enKeySet.has(key) || enKeySet.has(`${key}_one`);
          if (!existsEs) {
            missingInEs.push(`${key} (${filePath})`);
          }
          if (!existsEn) {
            missingInEn.push(`${key} (${filePath})`);
          }
        }
        match = staticKeyRegex.exec(content);
      }
    }

    expect(inspectedKeyCount).toBeGreaterThan(50);
    expect(missingInEs).toEqual([]);
    expect(missingInEn).toEqual([]);
  });
});
