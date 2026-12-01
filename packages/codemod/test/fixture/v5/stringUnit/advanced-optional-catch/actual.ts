import * as fc from 'fast-check';

fc.object({ withUnicodeString: true });
try {
  work();
} catch {
  fc.object({ withUnicodeString: false });
  try {
    recover();
  } catch {
    const fc = localFactory;
    fc.object({ withUnicodeString: true });
  }
}
