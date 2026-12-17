import { property, boolean } from 'fast-check';
namespace N {
  export enum asyncProperty {
    A,
  }
}
property(boolean(), async () => true);
