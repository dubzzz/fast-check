import * as fc from 'fast-check';
const Holder = class fc {
  method() {
    return fc.asyncProperty();
  }
};
fc.asyncProperty();
