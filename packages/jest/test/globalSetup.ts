import { promises as fs } from 'fs';
import { generatedTestsDirectory, warmUpJestTransformCache } from './__test-helpers__/RunJest.js';

export async function setup(): Promise<void> {
  // Start from scratch: never reuse a Jest cache left behind by an interrupted run
  await fs.rm(generatedTestsDirectory, { recursive: true, force: true, maxRetries: 10 });
  await fs.mkdir(generatedTestsDirectory, { recursive: true });
  await warmUpJestTransformCache();
}

export async function teardown(): Promise<void> {
  await fs.rm(generatedTestsDirectory, { recursive: true, maxRetries: 10 });
}
