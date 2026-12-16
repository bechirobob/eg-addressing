// Simulator entry point.
//
//   node sim/run.ts seed   Fill an empty database with the pilot's history, from PILOT_START to now,
//                          in one transaction. Needs the owner role (it also writes the staff list).
//   node sim/run.ts live   Reload every open item and keep the pilot running on the wall clock:
//                          one committed transaction every few seconds, with a heartbeat row.

import { writeFileSync } from "node:fs";
import pg from "pg";
import { PILOT_START } from "./rules.ts";
import { Rng } from "./random.ts";
import { buildStaff, type Staff } from "./staff.ts";
import { SPECS, Store, selectList, type Kind, type Row } from "./store.ts";
import { World, type BuildingRef, type QueueKind, type RecordState } from "./world.ts";

pg.types.setTypeParser(20, (value) => Number(value));
pg.types.setTypeParser(1700, (value) => Number(value));

const TICK_MS = 3000;
const HEARTBEAT_FILE = "/tmp/sim-heartbeat";
const SEED_STEP_MS = 10 * 60_000;

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 2 });
const log = (message: string, extra: Record<string, unknown> = {}) => console.log(JSON.stringify({ at: new Date().toISOString(), message, ...extra }));

async function loadBuildings(db: pg.Pool | pg.PoolClient): Promise<BuildingRef[]> {
  const { rows } = await db.query(`
    select b.id, b.district_code, d.name as district_name, st_x(b.entrance) as lng, st_y(b.entrance) as lat,
           r.name as road, l.name as locality, b.locality_id, b.road_id,
           (b.name is not null or coalesce(b.osm_type, '') in ('school', 'hospital', 'church', 'commercial', 'public', 'government', 'retail', 'hotel', 'university', 'clinic', 'office', 'civic', 'mosque', 'kindergarten')) as service
    from building b
    left join road r on r.id = b.road_id and r.name is not null and st_dwithin(r.geom, b.entrance, 0.0006)
    left join locality l on l.id = b.locality_id
    join district d on d.code = b.district_code
    where b.eligible`);
  return rows.map((r) => ({
    id: r.id,
    district: r.district_code,
    districtName: r.district_name,
    entrance: [Number(r.lng), Number(r.lat)],
    road: r.road,
    locality: r.locality,
    localityId: r.locality_id,
    roadId: r.road_id,
    service: r.service,
  }));
}

async function districts(db: pg.Pool | pg.PoolClient): Promise<string[]> {
  return (await db.query("select code from district order by code")).rows.map((r) => r.code);
}

async function saveClock(db: pg.PoolClient, world: World, extra: Record<string, unknown> = {}) {
  const value = { lastTick: world.now.toISOString(), lastCut: world.lastCut, sequences: Object.fromEntries(world.sequences), steps: world.steps, ...extra };
  await db.query(
    `insert into sim_state (key, value, updated_at) values ('clock', $1::jsonb, now())
     on conflict (key) do update set value = sim_state.value || excluded.value, updated_at = now()`,
    [JSON.stringify(value)],
  );
}

async function seed() {
  const client = await pool.connect();
  try {
    const { rows } = await client.query("select count(*)::int as n from intake_case");
    if (rows[0].n > 0) throw new Error("The database already holds simulated history; seed runs only on an empty database.");
    const codes = await districts(client);
    const buildings = await loadBuildings(client);
    log("seed starting", { buildings: buildings.length, districts: codes.length });

    await client.query("begin");
    const rng = new Rng(20260715);
    const staff = buildStaff(rng, codes);
    for (const s of staff) {
      await client.query("insert into staff (id, full_name, team, access_role, district_code) values ($1, $2, $3, $4, $5)", [s.id, s.fullName, s.team, s.accessRole, s.district]);
    }
    const store = new Store(client);
    const world = new World({ now: PILOT_START, rng, store, staff, buildings, districts: codes });
    const end = Date.now();
    let t = PILOT_START.getTime();
    let lastLog = 0;
    while (t < end) {
      t = Math.min(t + SEED_STEP_MS, end);
      world.advance(new Date(t));
      if (store.pending() > 15_000) await store.flush();
      if (t - lastLog > 7 * 86_400_000) {
        lastLog = t;
        log("seed progress", { simulated: new Date(t).toISOString().slice(0, 10), records: world.records.length, rows: store.rowsWritten });
      }
    }
    await store.flush();
    await saveClock(client, world, { seededAt: new Date().toISOString(), pilotStart: PILOT_START.toISOString() });
    await client.query("commit");
    log("seed finished", { records: world.records.length, rows: store.rowsWritten, steps: world.steps });
  } catch (error) {
    await client.query("rollback").catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

async function loadRows(db: pg.PoolClient, kind: Kind, where: string, params: unknown[] = []): Promise<Row[]> {
  const { rows } = await db.query(`select ${selectList(kind)} from ${SPECS[kind].table} where ${where}`, params);
  return rows;
}

async function live() {
  const client = await pool.connect();
  const clock = (await client.query("select value from sim_state where key = 'clock'")).rows[0]?.value;
  if (!clock) throw new Error("No simulated history yet: run `node sim/run.ts seed` first.");

  const codes = await districts(client);
  const buildings = await loadBuildings(client);
  const staff: Staff[] = (await client.query("select id, full_name, team, access_role, district_code from staff where active")).rows.map((r) => ({
    id: r.id,
    fullName: r.full_name,
    team: r.team,
    accessRole: r.access_role,
    district: r.district_code,
  }));
  const store = new Store(client);
  for (const kind of Object.keys(SPECS) as Kind[]) {
    if (kind === "publication_release_item") continue;
    const { rows } = await client.query(`select coalesce(max(id), 0)::int as max from ${SPECS[kind].table}`);
    store.setNextId(kind, rows[0].max + 1);
  }

  const world = new World({ now: new Date(clock.lastTick), rng: new Rng(Date.now() >>> 0), store, staff, buildings, districts: codes });
  world.lastCut = clock.lastCut ?? null;
  for (const [key, value] of Object.entries(clock.sequences ?? {})) world.sequences.set(key, Number(value));

  // The register: live records with their current version and live code.
  const records = await loadRows(client, "location_record", "lifecycle_state in ('active', 'disputed')");
  const versions = new Map((await loadRows(client, "location_record_version", "recorded_to is null")).map((v) => [v.record_id as number, v]));
  const aliases = new Map((await loadRows(client, "public_code_alias", "code_state in ('reserved-internal', 'active-public')")).map((a) => [a.record_id as number, a]));
  const byRecord = new Map<number, RecordState>();
  for (const rec of records) {
    const ver = versions.get(rec.id as number);
    const alias = aliases.get(rec.id as number);
    if (!ver || !alias) continue;
    for (const row of [rec, ver, alias]) store.markPersisted(row);
    const state = { rec, ver, alias };
    byRecord.set(rec.id as number, state);
    world.addLoadedRecord(state);
  }
  const unpublished = await client.query(
    "select v.id from location_record_version v where v.recorded_to is null and not exists (select 1 from publication_release_item i where i.record_version_id = v.id)",
  );
  for (const { id } of unpublished.rows) {
    const state = world.byVersion.get(id);
    if (state) world.unpublished.add(state);
  }

  // Open work, back on the queue at its stored next step.
  const intakes = await loadRows(client, "intake_case", "intake_state in ('submitted', 'under-review', 'duplicate-review', 'needs-field-check')");
  const intakeById = new Map(intakes.map((row) => [row.id as number, row]));
  const resume = (kind: QueueKind, rows: Row[]) => {
    for (const row of rows) {
      store.markPersisted(row);
      world.enqueue(kind, row);
    }
  };
  for (const row of intakes) world.registered.add(row.building_id as number);
  resume("intake_case", intakes);

  const assignments = await loadRows(client, "field_assignment", "assignment_state in ('assigned', 'in-progress', 'field-captured', 'evidence-under-review', 'evidence-approved', 'needs-recapture')");
  for (const row of assignments) row._intake = intakeById.get(row.intake_case_id as number);
  resume("field_assignment", assignments.filter((row) => row._intake));

  for (const kind of ["correction_case", "dispute_case"] as const) {
    const rows = await loadRows(client, kind, "case_state <> 'closed'");
    for (const row of rows) row._state = byRecord.get(row.record_id as number);
    resume(kind, rows);
  }

  const releases = await loadRows(client, "publication_release", "next_step_at is not null");
  if (releases.length) {
    const items = await client.query("select release_id, record_version_id, code_alias_id from publication_release_item where release_id = any($1)", [releases.map((r) => r.id)]);
    for (const release of releases) {
      release._items = items.rows
        .filter((item) => item.release_id === release.id)
        .map((item) => world.byVersion.get(item.record_version_id))
        .filter((state): state is RecordState => Boolean(state))
        .map((state) => ({ state, ver: state.ver, alias: state.alias }));
    }
  }
  resume("publication_release", releases);

  log("live starting", { from: world.now.toISOString(), records: world.records.length, queued: world.queue.size, buildings: buildings.length });

  let stopping = false;
  const stop = () => {
    stopping = true;
  };
  process.on("SIGTERM", stop);
  process.on("SIGINT", stop);

  let lastLog = 0;
  while (!stopping) {
    const started = Date.now();
    await client.query("begin");
    try {
      world.advance(new Date(started));
      await store.flush();
      await saveClock(client, world, { liveSince: clock.liveSince ?? new Date().toISOString(), heartbeat: new Date().toISOString() });
      await client.query("commit");
    } catch (error) {
      await client.query("rollback").catch(() => {});
      throw error;
    }
    // The container health check reads this file's age; /tmp is the only writable path.
    writeFileSync(HEARTBEAT_FILE, new Date().toISOString());
    if (started - lastLog > 300_000) {
      lastLog = started;
      log("live tick", { records: world.records.length, queued: world.queue.size, rows: store.rowsWritten, steps: world.steps });
    }
    await new Promise((resolve) => setTimeout(resolve, Math.max(250, TICK_MS - (Date.now() - started))));
  }
  client.release();
  await pool.end();
  log("live stopped");
}

const mode = process.argv[2];
const task = mode === "seed" ? seed : mode === "live" ? live : null;
if (!task) {
  console.error("Usage: node sim/run.ts seed|live");
  process.exit(2);
}
task().then(
  () => pool.end().catch(() => {}),
  (error) => {
    console.error(error);
    process.exit(1);
  },
);
