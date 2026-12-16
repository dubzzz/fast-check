// babel-jest, but with a cache key independent from the location of the generated spec (rootDir, path of the config...)
// Combined with a shared id and cache directory in the generated Jest configs, it lets all the runs of Jest share the
// transpiled version of fast-check instead of transpiling it again and again.
// Safe as long as all the generated specs come with the same Babel configuration (see RunJest.ts).
const { createHash } = require('node:crypto');
const { createTransformer } = require('babel-jest');

const transformer = createTransformer();

module.exports = {
  canInstrument: transformer.canInstrument,
  getCacheKey(sourceText, sourcePath, transformOptions) {
    return createHash('sha1')
      .update(sourceText)
      .update('\0')
      .update(sourcePath)
      .update('\0')
      .update(transformOptions.instrument ? 'instrument' : '')
      .update('\0')
      .update(process.version)
      .digest('hex');
  },
  process: transformer.process,
  processAsync: transformer.processAsync,
};
