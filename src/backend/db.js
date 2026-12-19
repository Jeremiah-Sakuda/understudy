import { sql, migrationRunner } from '@forge/sql';

/**
 * Forge SQL: settings, handover items, coverage snapshots and cached datasets.
 * Snapshots hold counts only. Datasets hold normalized source data so scheduled and
 * event triggers (which have no user and so cannot read Teamwork Graph) can recompute.
 */
const MIGRATIONS = [
  ['v001_settings', 'CREATE TABLE IF NOT EXISTS settings (k VARCHAR(64) PRIMARY KEY, v TEXT NOT NULL)'],
  [
    'v002_handovers',
    `CREATE TABLE IF NOT EXISTS handovers (
      id VARCHAR(64) PRIMARY KEY,
      mode VARCHAR(16) NOT NULL,
      issue_id VARCHAR(32) NOT NULL,
      issue_key VARCHAR(32) NOT NULL,
      service_id VARCHAR(128) NOT NULL,
      lane VARCHAR(16) NOT NULL,
      person_id VARCHAR(128) NOT NULL,
      person_name VARCHAR(255),
      summary VARCHAR(512),
      created_at VARCHAR(32) NOT NULL,
      closed_at VARCHAR(32) NULL,
      INDEX idx_handovers_issue (issue_id)
    )`,
  ],
  [
    'v003_snapshots',
    `CREATE TABLE IF NOT EXISTS snapshots (
      id BIGINT AUTO_INCREMENT PRIMARY KEY,
      mode VARCHAR(16) NOT NULL,
      computed_at VARCHAR(32) NOT NULL,
      body MEDIUMTEXT NOT NULL,
      INDEX idx_snapshots_mode (mode, id)
    )`,
  ],
  [
    'v004_datasets',
    `CREATE TABLE IF NOT EXISTS datasets (
      name VARCHAR(32) PRIMARY KEY,
      synced_at VARCHAR(32) NOT NULL,
      body LONGTEXT NOT NULL
    )`,
  ],
  [
    'v005_audit',
    `CREATE TABLE IF NOT EXISTS audit (
      id BIGINT AUTO_INCREMENT PRIMARY KEY,
      at VARCHAR(32) NOT NULL,
      account_id VARCHAR(128),
      action VARCHAR(32) NOT NULL,
      subject VARCHAR(255),
      INDEX idx_audit_at (at)
    )`,
  ],
];

let migrated = null;
export function ensureSchema() {
  if (!migrated) {
    let runner = migrationRunner;
    for (const [name, statement] of MIGRATIONS) runner = runner.enqueue(name, statement);
    migrated = runner.run().catch((err) => {
      migrated = null;
      throw err;
    });
  }
  return migrated;
}

async function query(text, ...params) {
  await ensureSchema();
  const result = await sql.prepare(text).bindParams(...params).execute();
  return result.rows;
}

// ---------------------------------------------------------------- settings
export const DEFAULT_SETTINGS = Object.freeze({
  mode: 'sample', // 'sample' | 'live'
  whatIfEnabled: true,
  projectKey: null,
  serviceMap: null, // live mode: [{ id, name, repos[], incidentJql, confluenceSpaces[] }]
  alertsEnabled: true, // nightly: comment on a "coverage watch" work item when a lane drops to one or nobody
  alertProjectKey: null, // where alerts go; only an admin sets it
  watchIssueKey: null,
  staleNoticeFor: null, // live mode: the read the last "data is old" notice was about
  alertBaseline: null, // the snapshot the last alert run compared against
  alertError: null, // why the last alert couldn't be posted, shown in Settings
});

export async function getSettings() {
  const rows = await query('SELECT k, v FROM settings');
  const stored = Object.fromEntries(rows.map((r) => [r.k, JSON.parse(r.v)]));
  return { ...DEFAULT_SETTINGS, ...stored };
}

export async function saveSettings(patch) {
  for (const [k, v] of Object.entries(patch)) {
    if (!(k in DEFAULT_SETTINGS)) continue;
    await query('INSERT INTO settings (k, v) VALUES (?, ?) ON DUPLICATE KEY UPDATE v = VALUES(v)', k, JSON.stringify(v));
  }
  return getSettings();
}

// ---------------------------------------------------------------- handovers
const toHandover = (r) => ({
  id: r.id,
  issueId: r.issue_id,
  issueKey: r.issue_key,
  serviceId: r.service_id,
  lane: r.lane,
  personId: r.person_id,
  personName: r.person_name,
  summary: r.summary,
  createdAt: r.created_at,
  closedAt: r.closed_at ?? null,
});

export async function listHandovers(mode) {
  return (await query('SELECT * FROM handovers WHERE mode = ? ORDER BY created_at DESC', mode)).map(toHandover);
}

export async function insertHandover(mode, h) {
  await query(
    `INSERT INTO handovers (id, mode, issue_id, issue_key, service_id, lane, person_id, person_name, summary, created_at, closed_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)`,
    h.id, mode, h.issueId, h.issueKey, h.serviceId, h.lane, h.personId, h.personName, h.summary.slice(0, 512), h.createdAt,
  );
}

export async function findHandoverByIssue(issueId) {
  const rows = await query('SELECT * FROM handovers WHERE issue_id = ?', String(issueId));
  return rows.length ? { mode: rows[0].mode, ...toHandover(rows[0]) } : null;
}

export async function deleteHandover(id) {
  await query('DELETE FROM handovers WHERE id = ?', id);
}

export async function setHandoverClosed(id, closedAt) {
  await query('UPDATE handovers SET closed_at = ? WHERE id = ?', closedAt, id);
}

// ---------------------------------------------------------------- snapshots
/** A safe integer for an inlined LIMIT (1 to 1000). */
const toLimit = (n) => Math.min(1000, Math.max(1, Math.floor(Number(n) || 1)));

export async function latestSnapshots(mode, limit = 2) {
  // Forge SQL doesn't accept a bound parameter in LIMIT, so the (integer) limit is inlined.
  // By time, not id: Forge SQL (TiDB) hands out AUTO_INCREMENT ids in batches per server, so
  // the newest row can have a smaller id.
  const rows = await query(`SELECT body FROM snapshots WHERE mode = ? ORDER BY computed_at DESC, id DESC LIMIT ${toLimit(limit)}`, mode);
  return rows.map((r) => JSON.parse(r.body));
}

/** The newest snapshot taken at or before an ISO time, for "since last week" on the gadget. */
export async function snapshotAtOrBefore(mode, iso) {
  const rows = await query('SELECT body FROM snapshots WHERE mode = ? AND computed_at <= ? ORDER BY computed_at DESC, id DESC LIMIT 1', mode, iso);
  return rows.length ? JSON.parse(rows[0].body) : null;
}

export async function saveSnapshot(mode, snapshot) {
  await query('INSERT INTO snapshots (mode, computed_at, body) VALUES (?, ?, ?)', mode, snapshot.computedAt, JSON.stringify(snapshot));
  // Keep about two months of nightly snapshots plus event-driven ones.
  await query(
    `DELETE FROM snapshots WHERE mode = ? AND computed_at < (
       SELECT min_at FROM (SELECT computed_at AS min_at FROM snapshots WHERE mode = ? ORDER BY computed_at DESC LIMIT 1 OFFSET 199) t
     )`,
    mode, mode,
  );
}

// ---------------------------------------------------------------- cached datasets
export async function getCachedDataset(name) {
  const rows = await query('SELECT synced_at, body FROM datasets WHERE name = ?', name);
  return rows.length ? { syncedAt: rows[0].synced_at, ...JSON.parse(rows[0].body) } : null;
}

export async function saveCachedDataset(name, body) {
  const syncedAt = new Date().toISOString();
  await query(
    'INSERT INTO datasets (name, synced_at, body) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE synced_at = VALUES(synced_at), body = VALUES(body)',
    name, syncedAt, JSON.stringify(body),
  );
  return syncedAt;
}

// ---------------------------------------------------------------- audit (privacy)
/** Who planned whose absence, so admins can see how the feature is used. Keeps the newest 500 rows. */
export async function addAudit({ accountId, action, subject, sameAs, keepSubject = false, sameAsActions = null }) {
  if (sameAs) {
    // The same person adjusting the same plan within ten minutes: update that entry.
    const since = new Date(Date.now() - 10 * 60 * 1000).toISOString();
    const [last] = await query('SELECT id, at, account_id, action, subject FROM audit ORDER BY at DESC, id DESC LIMIT 1');
    if (last && last.account_id === (accountId ?? null) && (sameAsActions ?? [action]).includes(last.action) && last.at >= since && String(last.subject ?? '').startsWith(sameAs)) {
      // keepSubject: a later step of the same plan (opening its handover) only refreshes the time.
      if (keepSubject) await query('UPDATE audit SET at = ? WHERE id = ?', new Date().toISOString(), last.id);
      else await query('UPDATE audit SET at = ?, subject = ? WHERE id = ?', new Date().toISOString(), subject ?? null, last.id);
      return;
    }
  }
  await query('INSERT INTO audit (at, account_id, action, subject) VALUES (?, ?, ?, ?)', new Date().toISOString(), accountId ?? null, action, subject ?? null);
  await query('DELETE FROM audit WHERE at < (SELECT min_at FROM (SELECT at AS min_at FROM audit ORDER BY at DESC LIMIT 1 OFFSET 499) t)');
}

export async function listAudit(limit = 20) {
  // By time, not id: Forge SQL (TiDB) hands out AUTO_INCREMENT ids in batches per server, so
  // a later row can have a smaller id.
  const rows = await query(`SELECT at, account_id, action, subject FROM audit ORDER BY at DESC, id DESC LIMIT ${toLimit(limit)}`);
  return rows.map((r) => ({ at: r.at, accountId: r.account_id, action: r.action, subject: r.subject }));
}

// ---------------------------------------------------------------- personal data (Atlassian accounts)
/** Every Atlassian account id this app stores, with when it last changed. Sample people are not accounts. */
export async function listStoredAccounts() {
  const seen = new Map();
  const note = (id, at) => {
    if (!id || id.startsWith('fh-')) return;
    if (!seen.has(id) || seen.get(id) < at) seen.set(id, at);
  };
  for (const r of await query('SELECT account_id, MAX(at) AS at FROM audit WHERE account_id IS NOT NULL GROUP BY account_id')) note(r.account_id, r.at);
  for (const r of await query("SELECT person_id, MAX(created_at) AS at FROM handovers WHERE mode = 'live' GROUP BY person_id")) note(r.person_id, r.at);
  const live = await getCachedDataset('live');
  for (const p of live?.dataset?.people ?? []) if (p.accountId) note(p.accountId, live.syncedAt);
  return [...seen.entries()].map(([accountId, updatedAt]) => ({ accountId, updatedAt: new Date(updatedAt ?? Date.now()).toISOString() }));
}

/**
 * A closed account: drop it from the audit log, anonymize its handover records, and drop the
 * cached live read (it is rebuilt from the source, which no longer has the person).
 */
export async function forgetAccount(accountId) {
  await query('DELETE FROM audit WHERE account_id = ?', accountId);
  await query("UPDATE handovers SET person_id = 'closed-account', person_name = 'Former user' WHERE person_id = ?", accountId);
  await query("DELETE FROM datasets WHERE name IN ('live', 'live-progress')");
}

/** An updated account (for example a new name): drop the cached live read so names refresh. */
export async function refreshAccount() {
  await query("DELETE FROM datasets WHERE name IN ('live', 'live-progress')");
}
