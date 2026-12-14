import {base64url} from 'jose';

export class AdminError extends Error {
  constructor(status, code) { super(code); this.status = status; this.code = code; }
}
export function requireValue(condition, code = 'invalid_request', status = 400) {
  if (!condition) throw new AdminError(status, code);
}

async function encryptionKey(env) {
  const value = env.CONFIG_ENCRYPTION_KEY;
  requireValue(typeof value === 'string' && /^[A-Za-z\d_-]{43}$/.test(value) && value !== env.ADMIN_SESSION_SECRET, 'encryption_not_configured', 503);
  const bytes = base64url.decode(value);
  requireValue(bytes.length === 32 && base64url.encode(bytes) === value, 'encryption_not_configured', 503);
  return crypto.subtle.importKey('raw', bytes, 'AES-GCM', false, ['encrypt', 'decrypt']);
}
export async function encrypt(env, purpose, value) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = await crypto.subtle.encrypt({name: 'AES-GCM', iv, additionalData: new TextEncoder().encode('atohome:1:' + purpose)}, await encryptionKey(env), new TextEncoder().encode(value));
  return 'v1.' + base64url.encode(iv) + '.' + base64url.encode(new Uint8Array(ciphertext));
}
export async function decrypt(env, purpose, value) {
  try {
    const [version, iv, ciphertext] = value.split('.');
    requireValue(version === 'v1' && value.split('.').length === 3 && iv.length === 16 && base64url.encode(base64url.decode(ciphertext)) === ciphertext, 'invalid_ciphertext', 503);
    return new TextDecoder().decode(await crypto.subtle.decrypt({name: 'AES-GCM', iv: base64url.decode(iv), additionalData: new TextEncoder().encode('atohome:1:' + purpose)}, await encryptionKey(env), base64url.decode(ciphertext)));
  } catch { throw new AdminError(503, 'config_decryption_failed'); }
}

export function createStore(env) {
  requireValue(env.ADMIN_DB?.prepare, 'database_not_configured', 503);
  // Every API request starts on the primary, including deployments with D1 replicas.
  const db = env.ADMIN_DB.withSession ? env.ADMIN_DB.withSession('first-primary') : env.ADMIN_DB;
  const statement = (sql, ...values) => db.prepare(sql).bind(...values);
  const run = (sql, ...values) => statement(sql, ...values).run();
  const first = (sql, ...values) => statement(sql, ...values).first();
  return {
    async config() {
      const row = await first('SELECT * FROM site_config WHERE id = 1');
      requireValue(row, 'schema_not_initialized', 503);
      return {...row, github: row.github ? JSON.parse(row.github) : null, cloudflare: row.cloudflare ? JSON.parse(row.cloudflare) : null};
    },
    async save(kind, value, revision) {
      requireValue(['github', 'cloudflare'].includes(kind));
      const result = await run(`UPDATE site_config SET ${kind} = ?, revision = revision + 1 WHERE id = 1 AND revision = ? AND active_operation IS NULL`, value ? JSON.stringify(value) : null, revision);
      requireValue(result.meta.changes === 1, 'configuration_changed_or_publish_active', 409);
    },
    operation: id => first('SELECT * FROM publish_operations WHERE id = ?', id),
    async start(op) {
      const result = await db.batch([
        statement(`INSERT INTO publish_operations (id, revision, baseline, message, manifest, created_at)
          SELECT ?, ?, ?, ?, ?, ? FROM site_config WHERE id = 1 AND revision = ? AND active_operation IS NULL`, op.id, op.revision, op.baseline, op.message, op.manifest, op.created_at, op.revision),
        statement("UPDATE site_config SET active_operation = ? WHERE id = 1 AND active_operation IS NULL AND revision = ? AND EXISTS (SELECT 1 FROM publish_operations WHERE id = ? AND state = 'ready')", op.id, op.revision, op.id),
      ]);
      requireValue(result[0].meta.changes === 1, 'publish_active_or_configuration_changed', 409);
    },
    async claim(id, state, now) {
      const allowed = state === 'uploading' ? "state = 'ready' OR (state = 'uploading' AND lease_until < ?)" : "state IN ('ready', 'uncertain') OR (state = 'committing' AND lease_until < ?)";
      const lease = crypto.randomUUID();
      const result = await run(`UPDATE publish_operations SET state = ?, lease_until = ?, lease_id = ? WHERE id = ? AND (${allowed})`, state, now + 120000, lease, id, now);
      requireValue(result.meta.changes === 1, 'operation_busy_or_finished', 409);
      return lease;
    },
    async progress(id, blobs, candidate, state, lease) {
      const result = await run("UPDATE publish_operations SET blobs = ?, candidate = ?, state = ?, lease_until = CASE WHEN ? = 'committing' THEN lease_until ELSE 0 END WHERE id = ? AND lease_id = ? AND state NOT IN ('success', 'conflict', 'aborted')", JSON.stringify(blobs), candidate, state, state, id, lease);
      requireValue(result.meta.changes === 1, 'operation_lease_lost', 409);
    },
    async finish(id, state, lease = null) {
      const result = await db.batch([
        statement("UPDATE publish_operations SET state = ?, lease_until = 0 WHERE id = ? AND (? IS NULL OR lease_id = ?) AND state NOT IN ('success', 'conflict', 'aborted')", state, id, lease, lease),
        statement("UPDATE site_config SET active_operation = NULL WHERE id = 1 AND active_operation = ? AND EXISTS (SELECT 1 FROM publish_operations WHERE id = ? AND state IN ('success', 'conflict', 'aborted'))", id, id),
      ]);
      return result[0].meta.changes === 1;
    },
    async abort(id, now) {
      const result = await db.batch([
        statement("UPDATE publish_operations SET state = 'aborted' WHERE id = ? AND (state = 'ready' OR (state = 'uploading' AND lease_until < ?) OR (state = 'committing' AND candidate IS NULL AND lease_until < ?))", id, now, now),
        statement("UPDATE site_config SET active_operation = NULL WHERE id = 1 AND active_operation = ? AND EXISTS (SELECT 1 FROM publish_operations WHERE id = ? AND state = 'aborted')", id, id),
      ]);
      requireValue(result[0].meta.changes === 1, 'cannot_abort_active_operation', 409);
    },
  };
}
