import { asyncProperty, boolean } from 'fast-check';
declare namespace N {
  const asyncProperty: () => number;
}
namespace N {
  export const answer = asyncProperty();
}
asyncProperty(boolean(), async () => true);
