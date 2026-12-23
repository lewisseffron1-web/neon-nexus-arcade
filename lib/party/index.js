'use strict';
// Party games, in the order they are shown. (Listed by hand so the Cloudflare build can bundle them.)
module.exports = [
  require('./quickfire'),
  require('./draw'),
  require('./bomb'),
  require('./impostor'),
  require('./bluff'),
  require('./boxes'),
  require('./trails'),
  require('./shed'),
];
