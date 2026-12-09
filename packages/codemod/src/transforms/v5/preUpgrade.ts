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
  const transforms = [
    defaultImport,
    randomMethods,
    stringUnit,
    randomTypeFactory,
    lifecyclePlugins,
    runnerPlugins, // Before checkToAssert so global reporters shared with check() stay unmigrated.
    checkToAssert,
    propertyToAsyncProperty,
  ];
  let source = file.source;
  for (const transform of transforms) {
    source = transform({ ...file, source }, api);
  }
  return source;
}
