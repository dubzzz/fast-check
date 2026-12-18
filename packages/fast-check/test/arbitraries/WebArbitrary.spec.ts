import { describe, it, expect } from 'vitest';
import * as fc from '../../src/fast-check.js';
import { seed } from '../seed.js';
import { URL } from 'url';

describe(`WebArbitrary (seed: ${seed})`, () => {
  it('Should produce valid domains', async () => {
    await fc.assert(
      fc.property(fc.domain(), (domain) => {
        const p = `http://user:pass@${domain}/path/?query#fragment`;
        const u = new URL(p);
        expect(u.hostname).toEqual(domain);
      }),
      { seed: seed },
    );
  });
  it('Should produce valid authorities', async () => {
    await fc.assert(
      fc.property(
        fc.webAuthority({
          withIPv4: false,
          withIPv6: false,
          withUserInfo: true,
          withPort: true,
        }),
        (authority) => {
          const domain = /(^|@)([-a-z0-9.]+)(:\d+$|$)/.exec(authority)![2];
          const p = `http://${authority}`;
          const u = new URL(p);
          expect(u.hostname).toEqual(domain);
        },
      ),
      { seed: seed },
    );
  });
  it('Should produce valid URL parts', async () => {
    await fc.assert(
      fc.property(
        fc.webAuthority({
          withIPv4: true,
          withIPv6: true,
          withIPv4Extended: true,
          withUserInfo: true,
          withPort: true,
        }),
        fc.array(fc.webSegment()).map((p) => p.map((v) => `/${v}`).join('')),
        fc.webQueryParameters(),
        fc.webFragments(),
        (authority, path, query, fragment) => {
          const p = `http://${authority}${path}?${query}#${fragment}`;
          const u = new URL(p);
          expect({ search: decodeURIComponent(u.search), hash: u.hash }).toEqual({
            search: query === '' ? '' : decodeURIComponent(`?${query}`),
            hash: fragment === '' ? '' : `#${fragment}`,
          });

          // Transform    /%2e into /.
          // Transform /%2e%2e into /..
          // Transform   /%2e. into /..  - related to #1235
          // Transform   /.%2e into /..  - related to #1235
          const dotSanitizedPath = path
            .replace(/\/(%2e|%2E)($|\/)/g, '/.$2')
            .replace(/\/(%2e|%2E|\.)(%2e|%2E|\.)($|\/)/g, '/..$3');
          if (!dotSanitizedPath.includes('/..')) {
            const sanitizedPath = dropAnySelfInPath(dotSanitizedPath);

            // We also have to sanitize the output of URL as Node might fail to simplify some URLs: new URL("http://domain.me/J/.5/./y/")
            expect(dropAnySelfInPath(u.pathname)).toEqual(sanitizedPath === '' ? '/' : sanitizedPath);
          }
        },
      ),
      { seed },
    );
  });
});

function dropAnySelfInPath(path: string): string {
  return path
    .replace(/\/\.\/(\.\/)*/g, '/') // replace /./, /././, etc.. by /
    .replace(/(\/\.)+$/, '/'); // replace trailing /. by / if any
}

describe('WebArbitrary (canShrinkWithoutContext)', () => {
  it.each(['/', '?', '#', '\\', ' ', 'a/b', 'a?b'])(
    'should not consider %j as a value webSegment could have produced',
    (value) => {
      // Arrange
      const arb = fc.webSegment();

      // Act / Assert
      expect(arb.canShrinkWithoutContext(value)).toBe(false);
    },
  );

  it('should consider any value produced by webSegment as shrinkable without context', async () => {
    // Arrange
    const arb = fc.webSegment();

    // Act
    const values = await fc.sample(arb, { seed, numRuns: 1000 });

    // Assert
    for (const value of values) {
      expect(arb.canShrinkWithoutContext(value)).toBe(true);
    }
  });
});
