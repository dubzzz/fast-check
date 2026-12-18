import { describe, expect, it } from 'vitest';
import { haveSameShape, mayHaveSameShape } from './SameShapeArbitraries.js';
import { integer } from '../../integer.js';
import { nat } from '../../nat.js';
import { string } from '../../string.js';
import { array } from '../../array.js';
import { tuple } from '../../tuple.js';
import { record } from '../../record.js';
import { option } from '../../option.js';
import { oneof } from '../../oneof.js';
import { letrec } from '../../letrec.js';
import { noShrink } from '../../noShrink.js';
import { constant } from '../../constant.js';
import { boolean } from '../../boolean.js';
import { noBias } from '../../noBias.js';
import { limitShrink } from '../../limitShrink.js';
import { clone } from '../../clone.js';
import { AlwaysShrinkableArbitrary } from '../AlwaysShrinkableArbitrary.js';
import type { Arbitrary } from '../../../check/arbitrary/definition/Arbitrary.js';

describe('haveSameShape', () => {
  it.each`
    label                               | arbA                                     | arbB
    ${'the same instance'}              | ${integer()}                             | ${undefined}
    ${'two integers'}                   | ${integer()}                             | ${integer()}
    ${'integers with different ranges'} | ${integer()}                             | ${nat()}
    ${'two strings'}                    | ${string()}                              | ${string()}
    ${'two arrays of integers'}         | ${array(integer())}                      | ${array(nat())}
    ${'two records with alike values'}  | ${record({ a: integer(), b: string() })} | ${record({ a: nat(), b: string() })}
    ${'two options of integers'}        | ${option(integer())}                     | ${option(integer())}
    ${'two mapped integers'}            | ${integer().map((v) => String(v))}       | ${integer().map((v) => v + 1)}
    ${'two noShrink of integers'}       | ${noShrink(integer())}                   | ${noShrink(integer())}
    ${'two tuples with alike children'} | ${tuple(integer(), string())}            | ${tuple(nat(), string())}
  `('should consider $label as having the same shape', ({ arbA, arbB }) => {
    // Arrange / Act / Assert
    expect(haveSameShape(arbA, arbB ?? arbA)).toBe(true);
  });

  it.each`
    label                                | arbA                                     | arbB
    ${'an integer and a string'}         | ${integer()}                             | ${string()}
    ${'an integer and a mapped integer'} | ${integer()}                             | ${integer().map((v) => v)}
    ${'arrays of different items'}       | ${array(integer())}                      | ${array(string())}
    ${'options of different values'}     | ${option(integer())}                     | ${option(string())}
    ${'oneofs with different branches'}  | ${oneof(integer(), string())}            | ${oneof(string(), integer())}
    ${'tuples with different children'}  | ${tuple(integer(), string())}            | ${tuple(string(), integer())}
    ${'tuples with different sizes'}     | ${tuple(integer())}                      | ${tuple(integer(), integer())}
    ${'records with different values'}   | ${record({ a: integer(), b: string() })} | ${record({ a: string(), b: integer() })}
  `('should not consider $label as having the same shape', ({ arbA, arbB }) => {
    // Arrange / Act / Assert
    expect(haveSameShape(arbA, arbB)).toBe(false);
    expect(haveSameShape(arbB, arbA)).toBe(false);
  });

  it('should see through the lazy arbitraries of letrec', () => {
    // Arrange
    const { tieInt, tieOtherInt, tieString, int } = letrec((tie) => ({
      tieInt: tie('int'),
      tieOtherInt: tie('otherInt'),
      tieString: tie('str'),
      int: integer(),
      otherInt: integer(),
      str: string(),
    }));

    // Act / Assert
    expect(haveSameShape(tieInt, tieOtherInt)).toBe(true);
    expect(haveSameShape(tieInt, int)).toBe(true);
    expect(haveSameShape(tieInt, integer())).toBe(true);
    expect(haveSameShape(tieInt, tieString)).toBe(false);
    expect(haveSameShape(tieString, integer())).toBe(false);
  });

  it('should not loop forever on recursive structures', () => {
    // Arrange
    const { treeA, treeB } = letrec((tie) => ({
      treeA: oneof({ depthSize: 'small' }, tie('leafA'), tuple(tie('treeA'), tie('treeA'))),
      treeB: oneof({ depthSize: 'small' }, tie('leafB'), tuple(tie('treeB'), tie('treeB'))),
      leafA: integer(),
      leafB: integer(),
    }));

    // Act / Assert
    expect(haveSameShape(treeA as Arbitrary<unknown>, treeB as Arbitrary<unknown>)).toBe(true);
  });

  // The comparison relies on the conventions used by the arbitraries wrapping other ones (`arb`, `arbs`, `warbs`):
  // any built-in wrapper not following them anymore would silently be seen as the same shape whatever it wraps.
  it.each`
    label                  | build
    ${'map'}               | ${(a: Arbitrary<unknown>) => a.map((v) => v)}
    ${'filter'}            | ${(a: Arbitrary<unknown>) => a.filter(() => true)}
    ${'chain'}             | ${(a: Arbitrary<unknown>) => a.chain(() => a)}
    ${'noBias'}            | ${(a: Arbitrary<unknown>) => noBias(a)}
    ${'noShrink'}          | ${(a: Arbitrary<unknown>) => noShrink(a)}
    ${'limitShrink'}       | ${(a: Arbitrary<unknown>) => limitShrink(a, 2)}
    ${'clone'}             | ${(a: Arbitrary<unknown>) => clone(a, 2)}
    ${'array'}             | ${(a: Arbitrary<unknown>) => array(a)}
    ${'tuple'}             | ${(a: Arbitrary<unknown>) => tuple(a)}
    ${'record'}            | ${(a: Arbitrary<unknown>) => record({ k: a })}
    ${'option'}            | ${(a: Arbitrary<unknown>) => option(a)}
    ${'oneof'}             | ${(a: Arbitrary<unknown>) => oneof(a, a)}
    ${'always shrinkable'} | ${(a: Arbitrary<unknown>) => new AlwaysShrinkableArbitrary(a)}
  `('should look inside $label', ({ build }) => {
    // Arrange
    const wrap = build as (a: Arbitrary<unknown>) => Arbitrary<unknown>;

    // Act / Assert
    expect(haveSameShape(wrap(integer()), wrap(nat()))).toBe(true);
    expect(haveSameShape(wrap(integer()), wrap(boolean()))).toBe(false);
    expect(haveSameShape(wrap(constant(1)), wrap(integer()))).toBe(false);
  });

  it('should only report a mismatch of the first pairs with the cheap check', () => {
    // Arrange
    const deepA = record({ a: integer(), b: integer(), c: integer(), d: integer(), e: integer() });
    const deepB = record({ a: integer(), b: integer(), c: integer(), d: integer(), e: string() });

    // Act / Assert
    expect(mayHaveSameShape(integer(), string())).toBe(false);
    expect(mayHaveSameShape(new AlwaysShrinkableArbitrary(integer()), new AlwaysShrinkableArbitrary(string()))).toBe(
      false,
    );
    expect(mayHaveSameShape(string(), integer().map(String))).toBe(false);
    expect(mayHaveSameShape(deepA, deepB)).toBe(true); // mismatch too deep for the cheap check
    expect(haveSameShape(deepA, deepB)).toBe(false);
  });

  it('should pass the cheap check whenever the arbitraries have the same shape', () => {
    // Arrange
    const candidates: Arbitrary<unknown>[] = [
      integer(),
      nat(),
      string(),
      array(integer()),
      array(string()),
      record({ a: integer(), b: string() }),
      record({ a: string(), b: integer() }),
      option(integer()),
      option(string()),
      tuple(integer(), string()),
      new AlwaysShrinkableArbitrary(integer()),
      new AlwaysShrinkableArbitrary(string()),
    ];

    // Act / Assert
    for (const arbA of candidates) {
      for (const arbB of candidates) {
        if (haveSameShape(arbA, arbB)) {
          expect(mayHaveSameShape(arbA, arbB)).toBe(true);
        }
      }
    }
  });
});
