import type { ASTPath, JSCodeshift } from 'jscodeshift';
import { isFunctionExpression, isNamedMember } from './ast.js';
import { findBindings } from './bindings.js';
import { importOfBinding } from './imports.js';

// How a runner calls a test callback. Every runner below awaits the promise the callback returns, unless the callback
// declares a `done` parameter: the runner then waits for `done` and fails or ignores the promise.
type Runner = {
  // Parameters the runner fills before `done`: 1 when it passes a test context first, as in `(t) => {}`
  context: number;
  // Whether options can come between the name and the callback, as in `test(name, options, callback)`
  optionsBeforeCallback: boolean;
};

// Jest, Mocha and Jasmine pass `done` first and take the callback right after the name.
const doneRunner: Runner = { context: 0, optionsBeforeCallback: false };
// Bun passes `done` first too, but also accepts options before the callback.
const bunRunner: Runner = { context: 0, optionsBeforeCallback: true };
// Vitest, node:test and Deno pass a test context first. node:test passes `done` second, the others never do.
const contextRunner: Runner = { context: 1, optionsBeforeCallback: true };

// Tests declared through globals: Jest, Vitest with globals, Mocha, Jasmine and Bun. The runner is unknown, so a
// global gets the most restrictive call shape.
const globalTests = ['it', 'test', 'specify', 'fit', 'xit', 'xtest', 'xspecify'];

// Test functions exported by each module, `default` standing for the default export.
const testModules: readonly { source: RegExp; exports: readonly string[]; runner: Runner }[] = [
  { source: /^vitest$/, exports: ['it', 'test'], runner: contextRunner },
  { source: /^@jest\/globals$/, exports: ['it', 'test', 'fit', 'xit', 'xtest'], runner: doneRunner },
  { source: /^mocha$/, exports: ['it', 'test', 'specify', 'xit', 'xspecify'], runner: doneRunner },
  { source: /^node:test$/, exports: ['default', 'it', 'test'], runner: contextRunner },
  { source: /^bun:test$/, exports: ['it', 'test', 'xit', 'xtest'], runner: bunRunner },
  { source: /^(?:jsr:)?@std\/testing(?:@[^/]+)?\/bdd$/, exports: ['it', 'test'], runner: contextRunner },
];

// Members that return a test function: conditions, as `test.skipIf(condition)`, and parameterized tests, as
// `test.each(cases)`, whose callback receives the cases as parameters.
const conditionalTests = ['if', 'runIf', 'skipIf', 'todoIf', 'failingIf', 'concurrentIf', 'serialIf'];
const parameterizedTests = ['each', 'for'];

function importedTestRunner(j: JSCodeshift, binding: ASTPath): Runner | undefined {
  const imported = importOfBinding(j, binding);
  if (imported === undefined || imported.typeOnly) {
    return;
  }
  const name = j.ImportDefaultSpecifier.check(binding.parent.node) ? 'default' : imported.namedExport;
  if (name === undefined) {
    return;
  }
  return testModules.find(({ source, exports }) => source.test(imported.source) && exports.includes(name))?.runner;
}

function testApiRunner(j: JSCodeshift, path: ASTPath, node: unknown): Runner | undefined {
  if (j.Identifier.check(node)) {
    const bindings = findBindings(j, path, node.name);
    if (!bindings) {
      return globalTests.includes(node.name) ? doneRunner : undefined;
    }
    return bindings.length === 1 ? importedTestRunner(j, bindings[0]) : undefined;
  }
  if (
    isNamedMember(j, node) &&
    node.property.name === 'test' &&
    j.Identifier.check(node.object) &&
    node.object.name === 'Deno' &&
    !findBindings(j, path, 'Deno')
  ) {
    return contextRunner;
  }
}

function testCallee(
  j: JSCodeshift,
  path: ASTPath,
  node: unknown,
): { runner: Runner; parameterized: boolean } | undefined {
  const runner = testApiRunner(j, path, node);
  if (runner) {
    return { runner, parameterized: false };
  }
  if (j.MemberExpression.check(node) && !node.computed) {
    return testCallee(j, path, node.object);
  }
  const callee = j.CallExpression.check(node)
    ? node.callee
    : j.TaggedTemplateExpression.check(node)
      ? node.tag
      : undefined;
  if (!isNamedMember(j, callee)) {
    return;
  }
  const parameterized = parameterizedTests.includes(callee.property.name);
  if (parameterized || conditionalTests.includes(callee.property.name)) {
    const test = testCallee(j, path, callee.object);
    if (test) {
      return { runner: test.runner, parameterized: test.parameterized || parameterized };
    }
  }
}

// Whether a test runner calls this function as a test callback and would await the promise it returns once made
// async. The callback must sit where the runner expects it and must not declare a `done` parameter. The callback of a
// parameterized test may declare any parameter: they receive the cases.
export function runnerAwaitsCallback(j: JSCodeshift, path: ASTPath): boolean {
  const callback = path.node;
  const call = path.parent?.node;
  if (!isFunctionExpression(j, callback) || !j.CallExpression.check(call)) {
    return false;
  }
  const test = testCallee(j, path.parent, call.callee);
  if (!test) {
    return false;
  }
  const index = call.arguments.indexOf(callback);
  const expectedPlace =
    index === 1 || (index === 2 && call.arguments.length === 3 && test.runner.optionsBeforeCallback);
  // A `this` parameter only types the context Mocha binds to a function callback.
  const parameters = callback.params.filter((param) => !j.Identifier.check(param) || param.name !== 'this');
  return expectedPlace && (test.parameterized || parameters.length <= test.runner.context);
}
