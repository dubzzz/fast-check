import type { API, FileInfo } from 'jscodeshift';
import checkToAssert from './checkToAssert.js';
import defaultImport from './defaultImport.js';
import lifecyclePlugins from './lifecyclePlugins.js';
import propertyToAsyncProperty from './propertyToAsyncProperty.js';
import randomMethods from './randomMethods.js';
import randomTypeFactory from './randomTypeFactory.js';
import runnerPlugins from './runnerPlugins.js';
import stringUnit from './stringUnit.js';

export default function transform(file: FileInfo, api: API): string {
  return [
    defaultImport,
    randomMethods,
    stringUnit,
    randomTypeFactory,
    // Expose properties hidden by hooks before making their consumers asynchronous.
    lifecyclePlugins,
    // Await check() before replacing it with assert() and capturing its result.
    propertyToAsyncProperty,
    checkToAssert,
    runnerPlugins,
  ].reduce((source, transform) => transform({ ...file, source }, api), file.source);
}
