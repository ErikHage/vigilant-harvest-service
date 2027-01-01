import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

const ROOT = join(process.cwd(), 'src');

/** Every string and piece of a template in a file. A `?` of the code's own, such as a ternary's, is in none. */
function textsIn(fileName: string, source: string): string[] {
  const texts: string[] = [];
  const visit = (node: ts.Node): void => {
    if (ts.isStringLiteralLike(node) || ts.isTemplateHead(node) || ts.isTemplateMiddleOrTemplateTail(node)) {
      texts.push(node.text);
    }
    ts.forEachChild(node, visit);
  };

  visit(ts.createSourceFile(fileName, source, ts.ScriptTarget.Latest));
  return texts;
}

/** Not one that ends a word, as in a message that asks something. */
const PLACEHOLDER = /(^|[\s(,])\?/;

const withPlaceholder = (fileName: string, source: string): string[] =>
  textsIn(fileName, source).filter(text => PLACEHOLDER.test(text));

describe('named placeholders', () => {
  it('has no query that takes a value by position', () => {
    const files = readdirSync(ROOT, { recursive: true, encoding: 'utf8', }).filter(file => file.endsWith('.ts'));
    const found = files.flatMap(file => withPlaceholder(file, readFileSync(join(ROOT, file), 'utf8')).map(text => `${file}: ${text}`));

    expect(files.length).toBeGreaterThan(0);
    expect(found).toEqual([]);
  });

  it.each([
    [ 'a string', 'const sql = \'DELETE FROM pets WHERE pet_id = ?\';', ],
    [ 'a template', 'const sql = `DELETE FROM ${table} WHERE pet_id = ?`;', ],
    [ 'a list of values', 'const sql = \'INSERT INTO pets (pet_id, name) VALUES (?,?)\';', ],
    [ 'the middle of a template', 'const sql = `${read} WHERE pet_id = ? ${order}`;', ],
  ])('finds one in %s', (_, source) => {
    expect(withPlaceholder('a.ts', source)).toHaveLength(1);
  });

  it('passes a question', () => {
    expect(withPlaceholder('a.ts', 'const message = \'Does it have the role?\';')).toEqual([]);
  });

  it('passes a ? that is code', () => {
    expect(withPlaceholder('a.ts', 'const sql = scoped ? `a ${b ?? c}` : d?.e;')).toEqual([]);
  });
});
