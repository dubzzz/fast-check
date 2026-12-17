import * as fc from 'fast-check';

fc.object({ stringUnit: 'binary' });
try {
  work();
} catch {
  fc.object({ stringUnit: 'grapheme-ascii' });
  try {
    recover();
  } catch {
    const fc = localFactory;
    fc.object({ withUnicodeString: true });
  }
}
