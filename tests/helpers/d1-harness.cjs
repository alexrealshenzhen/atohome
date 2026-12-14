const {DatabaseSync} = require('node:sqlite');
const fs = require('node:fs');
const path = require('node:path');

function database() {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec(fs.readFileSync(path.resolve(__dirname, '../../migrations/0001_admin_config.sql'), 'utf8'));
  function prepare(sql) {
    return {bind(...values) {
      return {
        async first() {return sqlite.prepare(sql).get(...values) || null;},
        async run() {const result = sqlite.prepare(sql).run(...values); return {success: true, meta: {changes: Number(result.changes)}};},
      };
    }};
  }
  const db = {prepare, withSession(mode) {if (mode !== 'first-primary') throw new Error('Read must use primary'); return db;}, async batch(statements) {
    sqlite.exec('BEGIN');
    try {const result = []; for (const item of statements) result.push(await item.run()); sqlite.exec('COMMIT'); return result;}
    catch (error) {sqlite.exec('ROLLBACK'); throw error;}
  }};
  return {binding: db, sqlite, close: () => sqlite.close()};
}
module.exports = {database};
