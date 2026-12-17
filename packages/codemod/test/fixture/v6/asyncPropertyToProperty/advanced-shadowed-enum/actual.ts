import * as fc from 'fast-check';
{
  enum fc {
    asyncProperty,
  }
  use(fc.asyncProperty);
}
fc.asyncProperty();
