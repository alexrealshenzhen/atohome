'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {build} = require('./build-site.cjs');
const {vars, databaseId} = require('./local-pages-fixture.cjs');
const root = path.resolve(__dirname, '..');
const output = path.join(root, 'artifacts', 'pages-local');
fs.mkdirSync(output, {recursive:true});
build({outDir:path.join(output,'public')});
fs.cpSync(path.join(root,'functions'),path.join(output,'functions'),{recursive:true});
for (const file of ['config-model.js','publication-content.js']) {
  fs.mkdirSync(path.join(output,'admin'), {recursive:true});
  fs.copyFileSync(path.join(root,'admin',file),path.join(output,'admin',file));
}
fs.cpSync(path.join(root,'migrations'),path.join(output,'migrations'),{recursive:true});
fs.writeFileSync(path.join(output,'wrangler.jsonc'),JSON.stringify({
  name:'atohome-local-verification',compatibility_date:'2026-12-14',pages_build_output_dir:'./public',
  vars,
  d1_databases:[{binding:'ADMIN_DB',database_name:'atohome-local-only',database_id:databaseId,migrations_dir:'migrations'}],
},null,2));
console.log('Prepared isolated local Pages directory: '+output);
