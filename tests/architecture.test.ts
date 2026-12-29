import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

function files(dir: string): string[] {
  return readdirSync(dir, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.ts')).map((f) => join(dir, f));
}

const imports = (source: string): string[] => [...source.matchAll(/from '([^']+)'/g)].map((m) => m[1]);
const code = (source: string): string => source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');

describe('architecture', () => {
  it.each(files('src/sim'))('%s is pure: no Three.js, DOM, clock or unseeded chance', (file) => {
    const source = readFileSync(file, 'utf8');
    for (const from of imports(source)) expect(from).toMatch(/^\.{1,2}\/(?!.*(render|ui|assets|save)\/)/);
    expect(code(source)).not.toMatch(/\b(document|window|Math\.random|Date\.|new Date|performance\.|localStorage|requestAnimationFrame)\b/);
  });

  it.each(files('src/render'))('%s never sends commands', (file) => {
    for (const from of imports(readFileSync(file, 'utf8'))) expect(from).not.toMatch(/sim\/(commands|game|systems)|\/ui\//);
  });

  it.each(files('src').filter((f) => !f.includes('palette.ts')))('%s takes its colours from the palette', (file) => {
    expect(code(readFileSync(file, 'utf8'))).not.toMatch(/['"]#[0-9a-fA-F]{3,8}['"]|0x[0-9a-fA-F]{6}\b/);
  });

  it('asks other sites for nothing at runtime', () => {
    for (const file of files('src')) expect(code(readFileSync(file, 'utf8'))).not.toMatch(/https?:\/\/(?!www\.w3\.org)/);
  });
});
