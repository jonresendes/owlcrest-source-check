'use strict';
// Browser entry: lets the app analyse pasted text on the device, with no server at all.
const { analyse } = require('./analyse');
module.exports = { analysePasted: (input) => analyse(input, null) };
