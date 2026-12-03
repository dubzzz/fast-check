import { property, boolean } from 'fast-check';
declare namespace N {
  const asyncProperty: () => number;
}
namespace N {
  export const answer = asyncProperty();
}
property(boolean(), async () => true);
