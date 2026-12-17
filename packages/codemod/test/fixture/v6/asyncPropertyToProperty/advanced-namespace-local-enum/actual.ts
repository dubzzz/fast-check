import { asyncProperty, boolean } from 'fast-check';
namespace N {
  export enum asyncProperty {
    A,
  }
}
asyncProperty(boolean(), async () => true);
