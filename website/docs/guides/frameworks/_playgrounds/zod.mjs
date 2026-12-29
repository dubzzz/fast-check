// Files of the StackBlitz playground embedded in ../zod.md
// Tests pass as is: follow the comment flagged "Bug" in the sources to bring the bug back
export const zodPlayground = {
  title: 'fast-check + Zod playground',
  openFile: 'display-name.spec.ts,display-name.ts',
  files: {
    'package.json': `{
  "name": "fast-check-zod-playground",
  "private": true,
  "type": "module",
  "scripts": {
    "test": "vitest"
  },
  "devDependencies": {
    "fast-check": "^5.0.1",
    "vitest": "^5.1.2",
    "zod": "^4.6.7"
  },
  "stackblitz": {
    "installDependencies": true,
    "startCommand": "npx vitest --watch --reporter=verbose"
  }
}
`,
    'display-name.spec.ts': `import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { DisplayName } from './display-name';

describe('DisplayName', () => {
  it('should accept its own output', async () => {
    await fc.assert(
      fc.property(typedTextArbitrary, (input) => {
        // Arrange
        const first = DisplayName.safeParse(input);
        fc.pre(first.success);

        // Act
        const second = DisplayName.safeParse(first.data);

        // Assert
        expect(second).toEqual({ success: true, data: first.data });
      }),
    );
  });
});

// Helpers

// Text as typed in a form field: anything, possibly surrounded by whitespace
const typedTextArbitrary = fc
  .tuple(fc.stringMatching(/^\\s*$/), fc.string(), fc.stringMatching(/^\\s*$/))
  .map(([before, text, after]) => before + text + after);
`,
    'display-name.ts': `import * as z from 'zod';

// A required field of a form
export const DisplayName = z.string().trim().min(1, 'Required');
// Bug: comment the line above and uncomment the line below, the property will report a blank name it lets through
// export const DisplayName = z.string().min(1, 'Required').trim();
`,
  },
};
