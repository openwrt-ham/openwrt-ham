// Stand-in for ucode's uci module in the tests (the host ucode is built
// without it): cursor().get_all() returns the JSON in $SA818_TEST_CONFIG, in
// the format of the real get_all().

'use strict';

import { readfile } from 'fs';

export function cursor() {
  return {
    get_all: (config) => {
      let path = getenv('SA818_TEST_CONFIG');
      let data = path ? readfile(path) : null;

      return data ? json(data) : null;
    },
  };
};
