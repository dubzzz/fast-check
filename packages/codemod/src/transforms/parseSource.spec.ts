import jscodeshift from 'jscodeshift';
import { describe, expect, it } from 'vitest';
import { findBinding } from './bindings.js';
import { parseSource } from './parseSource.js';

const j = jscodeshift.withParser('ts');

describe('parseSource', () => {
  it('should preserve destructured catch bindings around a catch without a parameter', () => {
    const source = `const value = outer;
try {} catch ({ message: value }) {
  try {} catch { var recovered = value; use(value); }
}
use(value, recovered);`;
    const root = parseSource(j, source);
    const [inside, outside] = root.find(j.CallExpression).paths();
    const pattern = root.find(j.ObjectProperty).get().node;
    const [outer, recovered] = root.find(j.VariableDeclarator).nodes();
    expect(findBinding(j, inside, 'value')?.node).toBe(pattern.value);
    expect(findBinding(j, outside, 'value')?.node).toBe(outer.id);
    expect(findBinding(j, outside, 'recovered')?.node).toBe(recovered.id);
    expect(root.toSource()).toBe(source);
  });
});
