import { asyncProperty, boolean } from 'fast-check';
namespace A {
  export namespace B {
    export const asyncProperty = () => 42;
  }
}
namespace A.B {
  export const answer = asyncProperty();
}
namespace C {
  export const asyncProperty = () => 42;
}
namespace C.D {
  export const answer = asyncProperty();
}
asyncProperty(boolean(), async () => true);
