// Minimal assertions for the unit tests. Failures are counted and printed;
// finish() exits with 1 if there were any.

'use strict';

let failures = 0;

export function eq(what, actual, expected) {
  let a = sprintf('%J', actual), e = sprintf('%J', expected);

  if (a != e) {
    print('FAIL ', what, '\n  expected: ', e, '\n  actual:   ', a, '\n');
    failures++;
  }
};

export function finish() {
  exit(failures ? 1 : 0);
};
