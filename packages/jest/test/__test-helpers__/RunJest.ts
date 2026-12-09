import * as path from 'path';
import { promises as fs } from 'fs';
import { promisify } from 'util';
import { execFile as _execFile } from 'child_process';
import { expect } from 'vitest';

const execFile = promisify(_execFile);

const generatedTestsDirectoryName = '.test-artifacts';
export const generatedTestsDirectory: string = path.join(import.meta.dirname, '..', '..', generatedTestsDirectoryName);

const specFileName = `generated.spec.cjs`;
const jestConfigName = `jest.config.cjs`;
const jestCacheDirectory = path.join(generatedTestsDirectory, '.jest-cache');

// fast-check and @fast-check/worker are ESM-only. Jest can require them natively starting at Node v24.9.0 but only
// when started with --experimental-vm-modules, see https://jestjs.io/docs/ecmascript-modules#require-of-esm
// On older versions of Node, we fall back onto babel-jest to transpile them into CommonJS.
const [nodeMajor = 0, nodeMinor = 0] = process.versions.node.split('.').map(Number);
const jestCanRequireEsm = nodeMajor > 24 || (nodeMajor === 24 && nodeMinor >= 9);

let num = -1;

export async function writeToFile(
  runner: 'test' | 'it',
  options: { useWorkers: boolean; testTimeoutConfig?: number; testRunner?: 'jasmine' },
  fileContent: () => void,
): Promise<string> {
  const { useWorkers } = options;

  // Prepare directory for spec
  const specDirectorySeed = `${Math.random().toString(16).substring(2)}-${++num}`;
  const specDirectory = path.join(generatedTestsDirectory, `test-${specDirectorySeed}`);
  await fs.mkdir(specDirectory, { recursive: true });

  // Prepare test file itself
  const specFileName = `generated.spec.cjs`;
  const specFilePath = path.join(specDirectory, specFileName);
  let fileContentString = String(fileContent);
  if (fileContentString.includes('expect')) {
    // "expect" would be replaced by Vitest by "__vite_ssr_import_0__.expect"
    throw new Error('Drop any reference to expect to avoid running against the one from Vitest: use jestExpect');
  }
  fileContentString = fileContentString.replace(/jestExpect/g, 'expect');
  const wrapInDescribeIfNeeded =
    runner === 'it'
      ? (testCode: string) => `describe('test suite', () => {\n${testCode}\n});`
      : (testCode: string) => testCode;
  const importFromFastCheckJest = useWorkers
    ? `const {pathToFileURL} = require('node:url');\nconst {${runner}: runner, expect} = require('@fast-check/jest/worker').init(pathToFileURL(__filename));\n`
    : `const {${runner}: runner} = require('@fast-check/jest');\n`;
  const specContent =
    "const fc = require('fast-check');\n" +
    importFromFastCheckJest +
    wrapInDescribeIfNeeded(
      fileContentString.substring(fileContentString.indexOf('{') + 1, fileContentString.lastIndexOf('}')),
    );

  // Prepare jest config itself
  const jestConfigPath = path.join(specDirectory, jestConfigName);
  const jestConfig = {
    testMatch: [`<rootDir>/${specFileName}`],
    cacheDirectory: jestCacheDirectory,
    ...(jestCanRequireEsm
      ? { transform: {} }
      : {
          // Same id for all generated configs, so that they share one transform cache: otherwise every single run
          // of Jest would have to transpile the whole bundle of fast-check again
          id: 'fast-check-jest-e2e',
          transform: { '^.+\\.[t|j]sx?$': path.join(import.meta.dirname, 'BabelJestWithSharedCache.cjs') },
          ...(useWorkers ? { transformIgnorePatterns: ['/node_modules/(?!(?:@fast-check/worker)/)'] } : {}),
        }),
    testTimeout: options.testTimeoutConfig,
    testRunner: options.testRunner !== undefined ? 'jest-jasmine2' : undefined,
  };

  // Prepare babel config (if needed)
  const babelConfigPath = path.join(specDirectory, 'babel.config.cjs');
  const babelConfig = `module.exports = { presets: [['@babel/preset-env', { targets: { node: 'current' }, modules: 'commonjs' }]], };`;

  // Write the files
  await Promise.all([
    fs.writeFile(specFilePath, specContent),
    fs.writeFile(jestConfigPath, `module.exports = ${JSON.stringify(jestConfig)};`),
    ...(!jestCanRequireEsm ? [fs.writeFile(babelConfigPath, babelConfig)] : []),
  ]);

  return specDirectory;
}

// Environment with AI agent env vars removed so that Jest uses its default reporter
// instead of the AgentReporter (which strips verbose test result markers).
const jestEnv = Object.fromEntries(
  Object.entries(process.env).filter(
    ([key]) =>
      !['AI_AGENT', 'AUGMENT_AGENT', 'CLAUDE_CODE', 'CLAUDECODE', 'CODEX_SANDBOX', 'CODEX_THREAD_ID'].includes(key) &&
      !['CURSOR_AGENT', 'GEMINI_CLI', 'GOOSE_PROVIDER', 'OPENCODE', 'REPL_ID'].includes(key),
  ),
);

export async function runSpec(
  specDirectory: string,
  opts: { jestSeed?: number; testTimeoutCLI?: number } = {},
): Promise<string> {
  try {
    const { stderr: specOutput } = await execFile(
      'node',
      [
        ...(jestCanRequireEsm ? ['--experimental-vm-modules'] : []),
        '../../node_modules/jest/bin/jest.js',
        '--config',
        jestConfigName,
        '--show-seed',
        ...(opts.jestSeed !== undefined ? ['--seed', String(opts.jestSeed)] : []),
        ...(opts.testTimeoutCLI !== undefined ? [`--testTimeout=${opts.testTimeoutCLI}`] : []),
      ],
      { cwd: specDirectory, env: jestEnv },
    );
    return specOutput;
  } catch (err) {
    return (err as any).stderr;
  }
}

// Fill the shared transform cache with a single run of Jest (if transpilation is needed), instead of letting the
// first specs running concurrently all transpile fast-check at the same time
export async function warmUpJestTransformCache(): Promise<void> {
  if (jestCanRequireEsm) {
    return;
  }
  const specDirectory = await writeToFile('test', { useWorkers: true }, () => {
    test('warm-up', () => {});
  });
  const out = await runSpec(specDirectory);
  expectPass(out);
}

export function expectPass(out: string): void {
  expect(out).toMatch(new RegExp('PASS .*/' + specFileName));
}

export function expectFail(out: string): void {
  expect(out).toMatch(new RegExp('FAIL .*/' + specFileName));
}

export function expectTimeout(out: string, timeout: number): void {
  expect(out).toContain('Property interrupted after 0 tests');
  const timeRegex = /[×✕] .* \(with seed=-?\d+\) \((\d+) ms\)/;
  expect(out).toMatch(timeRegex);
  const time = timeRegex.exec(out)!;
  expect(Number(time[1])).toBeGreaterThanOrEqual(timeout);
  expect(Number(time[1])).toBeLessThan(timeout * 2);
}

export function expectAlignedSeeds(out: string, opts: { noAlignWithJest?: boolean } = {}): void {
  // Seed printed by jest has the shape:
  // >   Seed:        -518086725
  // >   Test Suites: 1 failed, 1 total
  // >   Tests:       1 failed, 1 total
  // >   Snapshots:   0 total
  // >   Time:        0.952 s
  // >   Ran all test suites
  const JestSeedMatcher = /Seed:\s+(-?\d+)/;
  expect(out).toMatch(JestSeedMatcher);
  const jestSeed = JestSeedMatcher.exec(out)![1];
  // Seed printed by jest-fast-check next to test name has the shape:
  // >   × property fail on falsy property (with seed=-518086725)
  const JestFastCheckSeedMatcher = opts.noAlignWithJest
    ? /[×✕] .* \(with seed=(-?\d+)\)/
    : new RegExp('[×✕] .* \\(with seed=(' + jestSeed + ')\\)');
  expect(out).toMatch(JestFastCheckSeedMatcher);
  const jestFastCheckSeed = JestFastCheckSeedMatcher.exec(out)![1];
  // Seed printed by fast-check in case of failure has the shape:
  // >   Property failed after 1 tests
  // >   { seed: -518086725, path: \"0\", endOnFailure: true }
  expect(out).toMatch(new RegExp('\\{[^}]*seed\\s*:\\s*' + jestFastCheckSeed + '[^\\d]'));
}
