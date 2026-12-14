'use strict';
const {env} = require('../tests/auth-fixtures.cjs');
module.exports = {
  vars:{...env, CONFIG_ENCRYPTION_KEY:Buffer.alloc(32,14).toString('base64url')},
  databaseId:'00000000-0000-4000-8000-000000000000',
};
