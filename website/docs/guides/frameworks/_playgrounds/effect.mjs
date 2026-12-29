// Files of the StackBlitz playground embedded in ../effect.md
// Tests pass as is: follow the comment flagged "Bug" in the sources to bring the bug back
export const effectPlayground = {
  title: 'fast-check + Effect playground',
  openFile: 'tags.spec.ts,tags.ts',
  files: {
    'package.json': `{
  "name": "fast-check-effect-playground",
  "private": true,
  "type": "module",
  "scripts": {
    "test": "vitest"
  },
  "dependencies": {
    "effect": "^4.2.1"
  },
  "devDependencies": {
    "fast-check": "^5.0.1",
    "vitest": "^5.1.2"
  },
  "stackblitz": {
    "installDependencies": true,
    "startCommand": "npx vitest --watch --reporter=verbose"
  }
}
`,
    'tags.spec.ts': `import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { Result, Schema } from 'effect';
import { TagsFromString } from './tags';

describe('TagsFromString', () => {
  it('should decode back any encoded list of tags', async () => {
    await fc.assert(
      fc.property(fc.array(fc.stringMatching(/^[^,]+$/)), (tags) => {
        // Arrange
        const encoded = Schema.encodeSync(TagsFromString)(tags);

        // Act
        const decoded = Schema.decodeResult(TagsFromString)(encoded);

        // Assert
        expect(decoded).toEqual(Result.succeed(tags));
      }),
    );
  });
});
`,
    'tags.ts': `import { Schema, SchemaGetter } from 'effect';

const Tag = Schema.String.check(Schema.isPattern(/^[^,]+$/));

// Decodes 'news,sport' into ['news', 'sport'] and encodes it back
export const TagsFromString = Schema.String.pipe(
  Schema.decodeTo(Schema.Array(Tag), {
    decode: SchemaGetter.transform((raw) => (raw === '' ? [] : raw.split(','))),
    // Bug: comment the line above and uncomment the line below, an empty list no longer survives the round-trip
    // decode: SchemaGetter.transform((raw) => raw.split(',')),
    encode: SchemaGetter.transform((tags) => tags.join(',')),
  }),
);
`,
  },
};
