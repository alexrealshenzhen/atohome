'use strict';
// Run in the isolated fixture only. Explicit bindings keep `pages dev` on the same D1 ID as migrations.
const {spawnSync} = require('node:child_process');
const path = require('node:path');
const {vars, databaseId} = require('./local-pages-fixture.cjs');
const dir = path.resolve(__dirname, '../artifacts/pages-local');
const args = ['pages','dev','public','--ip','127.0.0.1','--port','8788','--local-protocol','https',
  '--d1','ADMIN_DB='+databaseId, ...Object.entries(vars).flatMap(([key,value])=>['--binding',key+'='+value])];
if (!process.argv[2]) throw new Error('Pass the absolute path to wrangler/bin/wrangler.js');
const result = spawnSync(process.execPath,[process.argv[2],...args],{cwd:dir,stdio:'inherit',env:{...process.env,WRANGLER_SEND_METRICS:'false'}});
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
