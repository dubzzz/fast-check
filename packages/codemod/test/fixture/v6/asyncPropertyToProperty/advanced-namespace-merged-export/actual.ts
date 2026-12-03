import { asyncProperty, boolean } from 'fast-check';
namespace N {
  export const asyncProperty = () => 42;
}
namespace N {
  export const answer = asyncProperty();
}
asyncProperty(boolean(), async () => true);
