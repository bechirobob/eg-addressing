// The simulated pilot. One World advances every open request, field visit, case and release along
// the lifecycles in docs/sda/data-model/controlled-vocabularies.md and writes each change, with
// its audit event, through the Store. It runs on a simulated clock to fill history and on the
// wall clock when live.

import { encodeLocationCode } from "../src/lib/location-code.ts";
import * as R from "./rules.ts";
import { Rng } from "./random.ts";
import type { Staff } from "./staff.ts";
import type { Kind, LngLat, Row, Store } from "./store.ts";

const MIN = 60_000;
const DAY = 86_400_000;

export interface BuildingRef {
  id: number;
  district: string;
  districtName: string;
  entrance: LngLat;
  road: string | null;
  locality: string | null;
  localityId: number | null;
  roadId: number | null;
  service: boolean;
}

export interface RecordState {
  rec: Row;
  ver: Row;
  alias: Row;
}

export type QueueKind = "intake_case" | "field_assignment" | "correction_case" | "dispute_case" | "publication_release";

interface Job {
  at: number;
  kind: QueueKind;
  row: Row;
}

/** Binary min-heap of due steps; a job is stale when its row has moved on since it was queued. */
class Queue {
  #items: Job[] = [];
  get size() {
    return this.#items.length;
  }
  push(job: Job) {
    const a = this.#items;
    a.push(job);
    let i = a.length - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (a[parent].at <= a[i].at) break;
      [a[parent], a[i]] = [a[i], a[parent]];
      i = parent;
    }
  }
  peek(): Job | undefined {
    return this.#items[0];
  }
  pop(): Job | undefined {
    const a = this.#items;
    const top = a[0];
    const last = a.pop();
    if (a.length && last) {
      a[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < a.length && a[l].at < a[m].at) m = l;
        if (r < a.length && a[r].at < a[m].at) m = r;
        if (m === i) break;
        [a[m], a[i]] = [a[i], a[m]];
        i = m;
      }
    }
    return top;
  }
}

const metresToDegrees = (lat: number, east: number, north: number): LngLat => [east / (111_320 * Math.cos((lat * Math.PI) / 180)), north / 110_540];

export class World {
  now: Date;
  readonly rng: Rng;
  readonly store: Store;
  readonly staff: Staff[];
  readonly buildingsByDistrict = new Map<string, BuildingRef[]>();
  readonly allDistricts: string[];
  readonly registered = new Set<number>();
  readonly liveCodes = new Map<string, Row>();
  readonly records: RecordState[] = [];
  readonly recordIndex = new Map<number, number>();
  readonly byVersion = new Map<number, RecordState>();
  /** Current versions not yet in any public lookup release. */
  readonly unpublished = new Set<RecordState>();
  readonly queue = new Queue();
  readonly sequences = new Map<string, number>();
  lastCut: string | null = null;
  steps = 0;

  #byTeam = new Map<string, Staff[]>();
  #agents = new Map<string, Staff[]>();

  constructor(opts: { now: Date; rng: Rng; store: Store; staff: Staff[]; buildings: BuildingRef[]; districts: string[] }) {
    this.now = opts.now;
    this.rng = opts.rng;
    this.store = opts.store;
    this.staff = opts.staff;
    this.allDistricts = opts.districts;
    for (const b of opts.buildings) {
      const list = this.buildingsByDistrict.get(b.district) ?? [];
      list.push(b);
      this.buildingsByDistrict.set(b.district, list);
    }
    for (const s of opts.staff) {
      const team = this.#byTeam.get(s.team) ?? [];
      team.push(s);
      this.#byTeam.set(s.team, team);
      if (s.team === "field-operations" && s.district) {
        const agents = this.#agents.get(s.district) ?? [];
        agents.push(s);
        this.#agents.set(s.district, agents);
      }
    }
  }

  // Helpers --------------------------------------------------------------------------------------

  #t(offsetMinutes = 0) {
    return new Date(this.now.getTime() + offsetMinutes * MIN);
  }

  #after(range: readonly [number, number]) {
    return this.#t(this.rng.minutes(range));
  }

  #schedule(kind: QueueKind, row: Row, at: Date | null) {
    row.next_step_at = at;
    if (at) this.queue.push({ at: at.getTime(), kind, row });
  }

  #touch(kind: Kind, row: Row) {
    this.store.touch(kind, row);
  }

  /** Put a row loaded from the database back on the queue at its stored next step. */
  enqueue(kind: QueueKind, row: Row) {
    const at = row.next_step_at as Date | null;
    if (at) this.queue.push({ at: at.getTime(), kind, row });
  }

  #number(prefix: string) {
    const year = this.now.getUTCFullYear();
    const key = `${prefix}-${year}`;
    const n = (this.sequences.get(key) ?? 0) + 1;
    this.sequences.set(key, n);
    return `${key}-${String(n).padStart(6, "0")}`;
  }

  #team(team: Staff["team"], district?: string): Staff {
    const people = this.#byTeam.get(team)!;
    if (district) {
      const local = people.filter((p) => p.district === district);
      if (local.length) return this.rng.pick(local);
      // Mainland work goes to the Bata office, island work to Malabo.
      const office = district.startsWith("BN") || district.startsWith("BS") || district.startsWith("AN") ? "BN-D-MALABO" : "LI-D-BATA";
      const regional = people.filter((p) => p.district === office);
      if (regional.length) return this.rng.pick(regional);
    }
    return this.rng.pick(people);
  }

  #agent(district: string): Staff {
    return this.rng.pick(this.#agents.get(district) ?? this.#byTeam.get("field-operations")!);
  }

  #event(
    subjectKind: string,
    row: Row,
    ref: string,
    from: string | null,
    to: string,
    actor: { kind: "staff" | "resident" | "system" | "import"; id?: number | null },
    extra: { decision?: string; district?: string | null; detail?: Record<string, unknown> } = {},
  ) {
    const event: Row = {
      id: this.store.nextId("audit_event"),
      at: this.#t(),
      actor_kind: actor.kind,
      actor_id: actor.id ?? null,
      subject_kind: subjectKind,
      subject_id: row.id,
      subject_ref: ref,
      from_state: from,
      to_state: to,
      decision_type: extra.decision ?? null,
      district_code: extra.district ?? (row.district_code as string | undefined) ?? null,
      detail: extra.detail ?? null,
    };
    this.#touch("audit_event", event);
  }

  #openDistricts(): string[] {
    let open: string[] | "all" = R.ROLLOUT[0].districts;
    for (const phase of R.ROLLOUT) if (this.now >= phase.from) open = phase.districts;
    return open === "all" ? this.allDistricts.filter((d) => this.buildingsByDistrict.has(d)) : open;
  }

  #pickBuilding(district: string, allowRegistered: boolean): BuildingRef | null {
    const pool = this.buildingsByDistrict.get(district);
    if (!pool?.length) return null;
    for (let tries = 0; tries < 30; tries++) {
      const b = this.rng.pick(pool);
      if (allowRegistered ? this.registered.has(b.id) : !this.registered.has(b.id)) return b;
    }
    return null;
  }

  #jitter(point: LngLat, metres: number): LngLat {
    const [dx, dy] = metresToDegrees(point[1], this.rng.normal(metres), this.rng.normal(metres));
    return [round7(point[0] + dx), round7(point[1] + dy)];
  }

  // Tick -----------------------------------------------------------------------------------------

  /** Advance from the current time to `until`: new arrivals, then every step that falls due. */
  advance(until: Date) {
    const from = this.now.getTime();
    const span = until.getTime() - from;
    if (span <= 0) return;
    const days = span / DAY;
    const mid = new Date(from + span / 2);

    const requests = this.rng.poisson((R.requestsPerDay(mid) * R.hourFactor(mid) * days) / 0.832);
    const corrections = this.rng.poisson(((this.records.length / 1000) * R.CORRECTIONS_PER_1000_A_DAY) * days);
    const disputes = this.records.length > 500 ? this.rng.poisson(R.DISPUTES_PER_DAY * days) : 0;

    const arrivals: [number, () => void][] = [];
    for (let i = 0; i < requests; i++) arrivals.push([from + this.rng.next() * span, () => this.newRequest()]);
    for (let i = 0; i < corrections; i++) arrivals.push([from + this.rng.next() * span, () => this.newCorrection()]);
    for (let i = 0; i < disputes; i++) arrivals.push([from + this.rng.next() * span, () => this.newDispute()]);
    arrivals.sort((a, b) => a[0] - b[0]);

    let next = 0;
    for (;;) {
      const job = this.queue.peek();
      const arrival = arrivals[next];
      const jobAt = job && job.at <= until.getTime() ? job.at : Infinity;
      const arrivalAt = arrival ? arrival[0] : Infinity;
      if (jobAt === Infinity && arrivalAt === Infinity) break;
      if (arrivalAt <= jobAt) {
        this.now = new Date(arrivalAt);
        arrival[1]();
        next++;
      } else {
        this.queue.pop();
        if (job!.row.next_step_at && (job!.row.next_step_at as Date).getTime() === job!.at) {
          this.now = new Date(job!.at);
          this.#step(job!.kind, job!.row);
          this.steps++;
        }
      }
    }
    this.now = until;
    this.#releases();
  }

  #step(kind: QueueKind, row: Row) {
    if (kind === "intake_case") this.#stepIntake(row);
    else if (kind === "field_assignment") this.#stepField(row);
    else if (kind === "correction_case") this.#stepCorrection(row);
    else if (kind === "dispute_case") this.#stepDispute(row);
    else this.#stepRelease(row);
  }

  // Requests -------------------------------------------------------------------------------------

  newRequest() {
    // Districts draw requests in proportion to the buildings they have.
    const district = this.rng.weighted(this.#openDistricts().map((d) => [d, this.buildingsByDistrict.get(d)?.length ?? 0] as const));
    const source = this.rng.weighted(R.SOURCE_MIX);
    const duplicate = source === "citizen-submitted" && this.rng.chance(R.DUPLICATE_ODDS);
    const building = this.#pickBuilding(district, duplicate) ?? (duplicate ? this.#pickBuilding(district, false) : null);
    if (!building) return;
    const capture = R.CAPTURE[source];
    const row: Row = {
      id: this.store.nextId("intake_case"),
      case_no: this.#number("REQ"),
      source_class: source,
      intake_state: "submitted",
      district_code: district,
      building_id: building.id,
      point: this.#jitter(building.entrance, capture.jitter),
      capture_method: capture.method,
      accuracy_m: round1(this.rng.between(...capture.accuracy)),
      contact_masked: source === "citizen-submitted" ? `+240 222 ••• ${String(this.rng.int(0, 999)).padStart(3, "0")}` : null,
      handler_id: null,
      record_id: null,
      submitted_at: this.#t(),
      updated_at: this.#t(),
      closed_at: null,
    };
    this.registered.add(building.id);
    const actor =
      source === "citizen-submitted"
        ? { kind: "resident" as const }
        : source === "imported-provisional"
          ? { kind: "import" as const }
          : { kind: "staff" as const, id: source === "unverified-field" ? this.#agent(district).id : this.#team("registry", district).id };
    this.#event("intake_case", row, row.case_no as string, null, "submitted", actor, { detail: { source } });
    this.#schedule("intake_case", row, this.#after(R.DELAY.toDeskReview));
    this.#touch("intake_case", row);
  }

  #setIntake(row: Row, to: string, actor: { kind: "staff" | "system"; id?: number | null }, extra: { decision?: string; detail?: Record<string, unknown> } = {}) {
    const from = row.intake_state as string;
    row.intake_state = to;
    row.updated_at = this.#t();
    if (to === "rejected" || to === "closed" || to === "promoted-to-canonical") row.closed_at = this.#t();
    this.#event("intake_case", row, row.case_no as string, from, to, actor, extra);
    this.#touch("intake_case", row);
  }

  #stepIntake(row: Row) {
    const state = row.intake_state;
    if (state === "submitted") {
      const handler = this.#team("registry", row.district_code as string);
      row.handler_id = handler.id;
      this.#setIntake(row, "under-review", { kind: "staff", id: handler.id });
      this.#schedule("intake_case", row, this.#after(R.DELAY.deskDecision));
      return;
    }
    const handler = { kind: "staff" as const, id: row.handler_id as number };
    if (state === "under-review") {
      const buildingTaken = this.#buildingHasRecord(row.building_id as number);
      if (buildingTaken) {
        this.#setIntake(row, "duplicate-review", handler);
        this.#schedule("intake_case", row, this.#after(R.DELAY.duplicateDecision));
      } else if (this.rng.chance(R.DESK_REJECT_ODDS)) {
        this.#setIntake(row, "rejected", handler, { detail: { reason: this.rng.pick(["outside-territory", "location-unclear", "incomplete"]) } });
        this.#schedule("intake_case", row, null);
        this.registered.delete(row.building_id as number);
      } else if (this.rng.chance(R.DIRECT_PROMOTE_ODDS[row.source_class as string] ?? 0)) {
        this.#promote(row, null, handler.id);
      } else {
        this.#setIntake(row, "needs-field-check", handler);
        this.#schedule("intake_case", row, null);
        this.#newAssignment(row, 1);
      }
      return;
    }
    if (state === "duplicate-review") {
      if (this.rng.chance(0.88)) {
        this.#setIntake(row, "closed", handler, { detail: { reason: "already-registered" } });
        this.#schedule("intake_case", row, null);
      } else {
        this.#setIntake(row, "needs-field-check", handler);
        this.#schedule("intake_case", row, null);
        this.#newAssignment(row, 1);
      }
    }
  }

  #buildingHasRecord(buildingId: number) {
    return this.#recordBuildings.has(buildingId);
  }
  #recordBuildings = new Set<number>();

  // Field visits ---------------------------------------------------------------------------------

  #newAssignment(intake: Row, attempt: number, existing?: Row) {
    const agent = this.#agent(intake.district_code as string);
    const row: Row = existing ?? {
      id: this.store.nextId("field_assignment"),
      assignment_no: this.#number("FV"),
      intake_case_id: intake.id,
      district_code: intake.district_code,
    };
    Object.assign(row, {
      agent_id: agent.id,
      assignment_state: "assigned",
      attempt,
      assigned_at: this.#t(),
      due_at: this.#t(3 * 24 * 60),
      started_at: null,
      captured_at: null,
      reviewed_at: null,
      reviewer_id: null,
      captured_point: null,
      accuracy_m: null,
      quality_result: null,
      updated_at: this.#t(),
    });
    row._intake = intake;
    this.#event("field_assignment", row, row.assignment_no as string, existing ? "needs-recapture" : null, "assigned", { kind: "staff", id: intake.handler_id as number }, { detail: { agent: agent.id, attempt } });
    this.#schedule("field_assignment", row, this.#after(R.DELAY.fieldStart));
    this.#touch("field_assignment", row);
  }

  #setField(row: Row, to: string, actor: { kind: "staff" | "system"; id?: number | null }, extra: { decision?: string; detail?: Record<string, unknown> } = {}) {
    const from = row.assignment_state as string;
    row.assignment_state = to;
    row.updated_at = this.#t();
    this.#event("field_assignment", row, row.assignment_no as string, from, to, actor, extra);
    this.#touch("field_assignment", row);
  }

  #stepField(row: Row) {
    const intake = row._intake as Row;
    const agent = { kind: "staff" as const, id: row.agent_id as number };
    switch (row.assignment_state) {
      case "assigned":
        row.started_at = this.#t();
        this.#setField(row, "in-progress", agent);
        this.#schedule("field_assignment", row, this.#after(R.DELAY.fieldCapture));
        return;
      case "in-progress": {
        const building = this.#buildingFor(intake);
        const accuracy = round1(this.rng.between(1.5, 8));
        row.captured_point = this.#jitter(building ? building.entrance : (intake.point as LngLat), accuracy / 2.5);
        row.accuracy_m = accuracy;
        row.captured_at = this.#t();
        const kinds = ["gate-photo", "street-photo", "gps-track", ...(this.rng.chance(0.35) ? ["document-scan"] : [])];
        for (const kind of kinds) {
          this.#touch("evidence_object", {
            id: this.store.nextId("evidence_object"),
            owner_kind: "field_assignment",
            owner_id: row.id,
            evidence_kind: kind,
            sha256: this.rng.hex(32),
            size_bytes: kind === "gps-track" ? this.rng.int(8_000, 42_000) : this.rng.int(1_100_000, 3_900_000),
            classification: kind === "document-scan" ? "highly-restricted" : "restricted",
            retention_state: "active",
            captured_at: this.#t(),
          });
        }
        this.#setField(row, "field-captured", agent, { detail: { accuracy_m: accuracy, evidence: kinds.length } });
        this.#schedule("field_assignment", row, this.#after(R.DELAY.evidenceUpload));
        return;
      }
      case "field-captured": {
        const reviewer = this.#team("gis-data", row.district_code as string);
        row.reviewer_id = reviewer.id;
        this.#setField(row, "evidence-under-review", { kind: "system" });
        this.#schedule("field_assignment", row, this.#after(R.DELAY.evidenceDecision));
        return;
      }
      case "evidence-under-review": {
        const reviewer = { kind: "staff" as const, id: row.reviewer_id as number };
        const result = this.rng.weighted(R.EVIDENCE_QUALITY);
        row.quality_result = result;
        row.reviewed_at = this.#t();
        if (result === "failed") {
          if (this.rng.chance(R.RECAPTURE_ODDS)) {
            this.#setField(row, "needs-recapture", reviewer, { detail: { quality: result } });
            this.#schedule("field_assignment", row, this.#after(R.DELAY.recapture));
          } else {
            this.#setField(row, "evidence-rejected", reviewer, { detail: { quality: result } });
            this.#schedule("field_assignment", row, null);
            this.#setIntake(intake, "rejected", reviewer, { detail: { reason: "evidence-rejected" } });
            this.registered.delete(intake.building_id as number);
          }
        } else {
          this.#setField(row, "evidence-approved", reviewer, { decision: "approve-geometry", detail: { quality: result } });
          this.#schedule("field_assignment", row, this.#after(R.DELAY.linkRecord));
        }
        return;
      }
      case "needs-recapture":
        this.#newAssignment(intake, (row.attempt as number) + 1, row);
        return;
      case "evidence-approved": {
        const state = this.#promote(intake, row, intake.handler_id as number);
        if (state) {
          this.#setField(row, "linked-to-canonical", { kind: "system" }, { detail: { record: state.rec.id, code: state.alias.code } });
        } else {
          this.#setField(row, "cancelled", { kind: "system" }, { detail: { reason: "duplicate-square" } });
        }
        this.#schedule("field_assignment", row, null);
        return;
      }
    }
  }

  #buildingIndex = new Map<number, BuildingRef>();
  #buildingFor(intake: Row): BuildingRef | undefined {
    if (this.#buildingIndex.size === 0) for (const list of this.buildingsByDistrict.values()) for (const b of list) this.#buildingIndex.set(b.id, b);
    return this.#buildingIndex.get(intake.building_id as number);
  }

  // The register ---------------------------------------------------------------------------------

  /** Promote a request to the register: a record, its first version and a reserved public code. */
  #promote(intake: Row, assignment: Row | null, handlerId: number): RecordState | null {
    const building = this.#buildingFor(intake);
    const point = (assignment?.captured_point ?? intake.point) as LngLat;
    const code = encodeLocationCode(point[1], point[0]);
    if (!code || this.liveCodes.has(code)) {
      this.#setIntake(intake, "duplicate-review", { kind: "system" }, { detail: { reason: "square-taken", code } });
      this.#schedule("intake_case", intake, this.#after(R.DELAY.duplicateDecision));
      return null;
    }
    const at = this.#t();
    const rec: Row = {
      id: this.store.nextId("location_record"),
      record_type: building?.service ? "service-location" : "address",
      lifecycle_state: "active",
      building_id: intake.building_id,
      district_code: intake.district_code,
      locality_id: building?.localityId ?? null,
      road_id: building?.roadId ?? null,
      current_version: 1,
      created_at: at,
      updated_at: at,
    };
    const warning = assignment?.quality_result === "passed-with-warning";
    const ver: Row = {
      id: this.store.nextId("location_record_version"),
      record_id: rec.id,
      version_no: 1,
      lifecycle_state: "active",
      label: labelFor(building),
      point,
      capture_method: assignment ? "field-device-gps" : intake.capture_method,
      accuracy_m: assignment?.accuracy_m ?? intake.accuracy_m,
      quality_state: warning ? "valid-with-warning" : "accepted-canonical",
      classification: "public-after-release",
      change_reason: null,
      recorded_from: at,
      recorded_to: null,
    };
    const alias: Row = { id: this.store.nextId("public_code_alias"), code, record_id: rec.id, code_state: "reserved-internal", issued_at: at, state_changed_at: at };
    const state: RecordState = { rec, ver, alias };
    this.#addRecord(state);
    this.unpublished.add(state);
    this.#touch("location_record", rec);
    this.#touch("location_record_version", ver);
    this.#touch("public_code_alias", alias);
    intake.record_id = rec.id;
    this.#setIntake(intake, "promoted-to-canonical", { kind: "staff", id: handlerId }, { decision: "promote-record", detail: { record: rec.id, code } });
    this.#schedule("intake_case", intake, null);
    this.#event("location_record", rec, code, null, "active", { kind: "staff", id: handlerId }, { decision: "promote-record", detail: { intake: intake.case_no } });
    this.#event("public_code_alias", alias, code, null, "reserved-internal", { kind: "system" }, { district: rec.district_code as string });
    return state;
  }

  #addRecord(state: RecordState) {
    this.recordIndex.set(state.rec.id as number, this.records.length);
    this.records.push(state);
    this.byVersion.set(state.ver.id as number, state);
    this.liveCodes.set(state.alias.code as string, state.alias);
    if (state.rec.building_id) {
      this.#recordBuildings.add(state.rec.building_id as number);
      this.registered.add(state.rec.building_id as number);
    }
  }

  addLoadedRecord(state: RecordState) {
    this.#addRecord(state);
  }

  #removeRecord(state: RecordState) {
    const index = this.recordIndex.get(state.rec.id as number);
    if (index === undefined) return;
    const last = this.records.pop()!;
    if (last !== state) {
      this.records[index] = last;
      this.recordIndex.set(last.rec.id as number, index);
    }
    this.recordIndex.delete(state.rec.id as number);
  }

  #randomRecord(): RecordState | null {
    if (!this.records.length) return null;
    for (let tries = 0; tries < 10; tries++) {
      const state = this.rng.pick(this.records);
      if (state.rec.lifecycle_state === "active") return state;
    }
    return null;
  }

  /** A new current version: the old one is closed first, then the successor opens. */
  #newVersion(state: RecordState, changes: Partial<Row>, reason: string) {
    const at = this.#t();
    const old = state.ver;
    old.recorded_to = at;
    old.lifecycle_state = "superseded";
    this.#touch("location_record_version", old);
    this.byVersion.delete(old.id as number);
    const ver: Row = {
      ...old,
      id: this.store.nextId("location_record_version"),
      version_no: (old.version_no as number) + 1,
      lifecycle_state: "active",
      ...changes,
      change_reason: reason,
      recorded_from: at,
      recorded_to: null,
    };
    state.ver = ver;
    state.rec.current_version = ver.version_no;
    state.rec.updated_at = at;
    this.byVersion.set(ver.id as number, state);
    this.unpublished.add(state);
    this.#touch("location_record_version", ver);
    this.#touch("location_record", state.rec);
  }

  // Corrections and disputes ---------------------------------------------------------------------

  newCorrection() {
    const state = this.#randomRecord();
    if (!state) return;
    const row: Row = {
      id: this.store.nextId("correction_case"),
      case_no: this.#number("COR"),
      record_id: state.rec.id,
      correction_type: this.rng.weighted(R.CORRECTION_TYPES),
      case_state: "submitted",
      source_class: this.rng.weighted(R.CORRECTION_SOURCES),
      handler_id: null,
      submitted_at: this.#t(),
      updated_at: this.#t(),
      closed_at: null,
      _state: state,
    };
    const actor = row.source_class === "citizen-submitted" ? { kind: "resident" as const } : { kind: "staff" as const, id: this.#team(row.source_class === "gis-data-authority" ? "gis-data" : "registry").id };
    this.#event("correction_case", row, row.case_no as string, null, "submitted", actor, { district: state.rec.district_code as string, detail: { type: row.correction_type, code: state.alias.code } });
    this.#schedule("correction_case", row, this.#after(R.DELAY.correctionReview));
    this.#touch("correction_case", row);
  }

  #setCase(kind: "correction_case" | "dispute_case", row: Row, to: string, actor: { kind: "staff" | "system"; id?: number | null }, extra: { decision?: string; detail?: Record<string, unknown> } = {}) {
    const from = row.case_state as string;
    row.case_state = to;
    row.updated_at = this.#t();
    if (to === "closed") row.closed_at = this.#t();
    const state = row._state as RecordState | undefined;
    this.#event(kind, row, row.case_no as string, from, to, actor, { ...extra, district: (state?.rec.district_code as string) ?? null });
    this.#touch(kind, row);
  }

  #stepCorrection(row: Row) {
    const state = row._state as RecordState | undefined;
    if (row.case_state === "submitted") {
      const handler = this.#team("registry", state?.rec.district_code as string);
      row.handler_id = handler.id;
      this.#setCase("correction_case", row, "under-review", { kind: "staff", id: handler.id });
      this.#schedule("correction_case", row, this.#after(R.DELAY.correctionReview));
      return;
    }
    const handler = { kind: "staff" as const, id: row.handler_id as number };
    switch (row.case_state) {
      case "under-review": {
        const roll = this.rng.next();
        if (roll < 0.12) {
          this.#setCase("correction_case", row, "needs-evidence", handler);
          this.#schedule("correction_case", row, this.#after(R.DELAY.correctionEvidence));
        } else if (roll < 0.3 || !state || state.rec.lifecycle_state !== "active") {
          this.#setCase("correction_case", row, "rejected", handler);
          this.#schedule("correction_case", row, this.#after(R.DELAY.caseClose));
        } else {
          this.#setCase("correction_case", row, "approved", handler);
          this.#schedule("correction_case", row, this.#after(R.DELAY.correctionApply));
        }
        return;
      }
      case "needs-evidence":
        if (this.rng.chance(0.6) && state?.rec.lifecycle_state === "active") {
          this.#setCase("correction_case", row, "approved", handler);
          this.#schedule("correction_case", row, this.#after(R.DELAY.correctionApply));
        } else {
          this.#setCase("correction_case", row, "rejected", handler);
          this.#schedule("correction_case", row, this.#after(R.DELAY.caseClose));
        }
        return;
      case "approved":
        if (state && state.rec.lifecycle_state === "active") this.#applyCorrection(row, state, handler.id);
        this.#setCase("correction_case", row, "resolved", handler);
        this.#schedule("correction_case", row, this.#after(R.DELAY.caseClose));
        return;
      case "resolved":
      case "rejected":
        this.#setCase("correction_case", row, "closed", { kind: "system" });
        this.#schedule("correction_case", row, null);
        return;
    }
  }

  #applyCorrection(row: Row, state: RecordState, handlerId: number) {
    const code = state.alias.code as string;
    const type = row.correction_type as string;
    if (type === "duplicate") {
      const from = state.rec.lifecycle_state as string;
      state.rec.lifecycle_state = "retired";
      state.rec.updated_at = this.#t();
      state.alias.code_state = "retired";
      state.alias.state_changed_at = this.#t();
      this.liveCodes.delete(code);
      this.unpublished.delete(state);
      this.#removeRecord(state);
      this.#touch("location_record", state.rec);
      this.#touch("public_code_alias", state.alias);
      this.#event("location_record", state.rec, code, from, "retired", { kind: "staff", id: handlerId }, { decision: "supersede-record", detail: { correction: row.case_no } });
      this.#event("public_code_alias", state.alias, code, "active-public", "retired", { kind: "system" }, { district: state.rec.district_code as string });
      return;
    }
    if (type === "geometry") {
      const point = this.#jitter(state.ver.point as LngLat, this.rng.between(1.5, 4));
      this.#newVersion(state, { point, capture_method: this.rng.chance(0.3) ? "surveyed" : "field-device-gps", accuracy_m: round1(this.rng.between(0.8, 3)), quality_state: "accepted-canonical" }, "geometry");
      const next = encodeLocationCode(point[1], point[0]);
      if (next && next !== code && !this.liveCodes.has(next)) {
        const prior = state.alias;
        prior.code_state = "superseded";
        prior.state_changed_at = this.#t();
        this.liveCodes.delete(code);
        this.#touch("public_code_alias", prior);
        this.#event("public_code_alias", prior, code, "active-public", "superseded", { kind: "system" }, { district: state.rec.district_code as string, detail: { successor: next } });
        const alias: Row = { id: this.store.nextId("public_code_alias"), code: next, record_id: state.rec.id, code_state: "reserved-internal", issued_at: this.#t(), state_changed_at: this.#t() };
        state.alias = alias;
        this.liveCodes.set(next, alias);
        this.#touch("public_code_alias", alias);
        this.#event("public_code_alias", alias, next, null, "reserved-internal", { kind: "system" }, { district: state.rec.district_code as string, detail: { predecessor: code } });
      }
    } else if (type === "label") {
      const label = state.ver.label as string;
      const number = Number(code.slice(-2)) + 1;
      const [first, ...rest] = label.split(", ");
      this.#newVersion(state, { label: /\d/.test(first) ? label : [`${first} ${number}`, ...rest].join(", ") }, "label");
    } else if (type === "classification") {
      this.#newVersion(state, { classification: "restricted" }, "classification");
    } else {
      this.#newVersion(state, {}, "administrative-context");
    }
    this.#event("location_record", state.rec, state.alias.code as string, "active", "active", { kind: "staff", id: handlerId }, { decision: "correct-record", detail: { correction: row.case_no, type, version: state.ver.version_no } });
  }

  newDispute() {
    const state = this.#randomRecord();
    if (!state) return;
    const row: Row = {
      id: this.store.nextId("dispute_case"),
      case_no: this.#number("DSP"),
      record_id: state.rec.id,
      dispute_type: this.rng.weighted(R.DISPUTE_TYPES),
      case_state: "submitted",
      handler_id: null,
      submitted_at: this.#t(),
      updated_at: this.#t(),
      closed_at: null,
      _state: state,
    };
    state.rec.lifecycle_state = "disputed";
    state.rec.updated_at = this.#t();
    this.#touch("location_record", state.rec);
    this.#event("dispute_case", row, row.case_no as string, null, "submitted", { kind: "resident" }, { district: state.rec.district_code as string, detail: { type: row.dispute_type, code: state.alias.code } });
    this.#event("location_record", state.rec, state.alias.code as string, "active", "disputed", { kind: "system" }, { detail: { dispute: row.case_no } });
    this.#schedule("dispute_case", row, this.#after(R.DELAY.disputeReview));
    this.#touch("dispute_case", row);
  }

  #stepDispute(row: Row) {
    const state = row._state as RecordState | undefined;
    switch (row.case_state) {
      case "submitted": {
        const handler = this.#team("registry", state?.rec.district_code as string);
        row.handler_id = handler.id;
        this.#setCase("dispute_case", row, "under-review", { kind: "staff", id: handler.id });
        this.#schedule("dispute_case", row, this.#after(this.rng.chance(0.3) ? R.DELAY.disputeResolve : R.DELAY.disputeReview));
        return;
      }
      case "under-review":
        if (this.rng.chance(0.3)) {
          this.#setCase("dispute_case", row, "needs-evidence", { kind: "staff", id: row.handler_id as number });
          this.#schedule("dispute_case", row, this.#after(R.DELAY.disputeResolve));
        } else {
          this.#resolveDispute(row, state);
        }
        return;
      case "needs-evidence":
        this.#resolveDispute(row, state);
        return;
      case "resolved":
        this.#setCase("dispute_case", row, "closed", { kind: "system" });
        this.#schedule("dispute_case", row, null);
        return;
    }
  }

  #resolveDispute(row: Row, state: RecordState | undefined) {
    const handler = { kind: "staff" as const, id: row.handler_id as number };
    if (state && state.rec.lifecycle_state === "disputed") {
      state.rec.lifecycle_state = "active";
      state.rec.updated_at = this.#t();
      if (row.dispute_type === "geometry" && this.rng.chance(0.5)) {
        this.#newVersion(state, { point: this.#jitter(state.ver.point as LngLat, 1.2), capture_method: "surveyed", accuracy_m: 0.8 }, "geometry");
      }
      this.#touch("location_record", state.rec);
      this.#event("location_record", state.rec, state.alias.code as string, "disputed", "active", handler, { decision: "resolve-dispute", detail: { dispute: row.case_no } });
    }
    this.#setCase("dispute_case", row, "resolved", handler, { decision: "resolve-dispute" });
    this.#schedule("dispute_case", row, this.#after(R.DELAY.caseClose));
  }

  // Publication ----------------------------------------------------------------------------------

  /** Cut the daily public lookup at 06:00 Malabo time; statistics and signage exports on Mondays. */
  #releases() {
    const local = new Date(this.now.getTime() + 3_600_000);
    if (local.getUTCHours() < R.DAILY_CUT_HOUR) local.setUTCDate(local.getUTCDate() - 1);
    const day = local.toISOString().slice(0, 10);
    if (this.lastCut === day) return;
    const cut = new Date(`${day}T0${R.DAILY_CUT_HOUR - 1}:00:00Z`);
    if (cut > this.now || cut < R.PILOT_START) {
      if (cut < R.PILOT_START) this.lastCut = day;
      return;
    }
    this.lastCut = day;
    const saved = this.now;
    this.now = cut;
    const stamp = day.replaceAll("-", "");
    if (this.unpublished.size) this.#cutRelease("public-lookup", `PL-${stamp}`, [...this.unpublished]);
    if (cut.getUTCDay() === 1) {
      const week = isoWeek(cut);
      this.#cutRelease("statistics", `ST-${week}`, []);
      if (this.records.length > 2000) this.#cutRelease("signage-export", `SG-${week}`, []);
    }
    this.now = saved;
  }

  #cutRelease(type: string, number: string, items: RecordState[]) {
    const row: Row = {
      id: this.store.nextId("publication_release"),
      release_no: number,
      projection_type: type,
      release_state: "draft",
      item_count: type === "public-lookup" ? items.length : type === "statistics" ? this.records.length : this.records.filter((s) => s.alias.code_state === "active-public").length,
      manifest_sha256: this.rng.hex(32),
      cut_at: this.#t(),
      requested_at: null,
      approved_at: null,
      published_at: null,
      approved_by: null,
      updated_at: this.#t(),
      _items: items.map((s) => ({ state: s, ver: s.ver, alias: s.alias })),
    };
    for (const s of items) {
      this.unpublished.delete(s);
      this.#touch("publication_release_item", {
        release_id: row.id,
        record_version_id: s.ver.id,
        code_alias_id: s.alias.id,
        projection_state: s.ver.classification === "restricted" ? "redacted" : "included",
      });
    }
    this.#event("publication_release", row, number, null, "draft", { kind: "system" }, { detail: { type, items: row.item_count } });
    this.#schedule("publication_release", row, this.#after(R.DELAY.releaseRequest));
    this.#touch("publication_release", row);
  }

  #setRelease(row: Row, to: string, actor: { kind: "staff" | "system"; id?: number | null }, extra: { decision?: string; detail?: Record<string, unknown> } = {}) {
    const from = row.release_state as string;
    row.release_state = to;
    row.updated_at = this.#t();
    this.#event("publication_release", row, row.release_no as string, from, to, actor, extra);
    this.#touch("publication_release", row);
  }

  #stepRelease(row: Row) {
    const officer = this.#team("publication");
    switch (row.release_state) {
      case "draft":
        row.requested_at = this.#t();
        this.#setRelease(row, "approval-requested", { kind: "staff", id: officer.id });
        // Signage stays locked until the signage authority is recorded.
        this.#schedule("publication_release", row, row.projection_type === "signage-export" ? null : this.#after(R.DELAY.releaseApprove));
        return;
      case "approval-requested": {
        const approver = this.staff.find((s) => s.team === "publication" && s.accessRole === "admin") ?? officer;
        row.approved_at = this.#t();
        row.approved_by = approver.id;
        this.#setRelease(row, "approved", { kind: "staff", id: approver.id }, { decision: "approve-publication" });
        this.#schedule("publication_release", row, this.#after(R.DELAY.releasePublish));
        return;
      }
      case "approved": {
        row.published_at = this.#t();
        for (const item of (row._items as { state: RecordState; ver: Row; alias: Row }[]) ?? []) {
          if (item.alias.code_state === "reserved-internal") {
            item.alias.code_state = "active-public";
            item.alias.state_changed_at = this.#t();
            this.#touch("public_code_alias", item.alias);
          }
          if (item.ver.classification === "public-after-release" && item.ver.recorded_to === null) {
            item.ver.classification = "public";
            this.#touch("location_record_version", item.ver);
          }
        }
        this.#setRelease(row, "published", { kind: "system" });
        this.#schedule("publication_release", row, null);
        return;
      }
    }
  }
}

function labelFor(building: BuildingRef | undefined): string {
  const parts = [building?.road, building?.locality].filter((p): p is string => Boolean(p));
  const unique = parts.filter((p, i) => parts.indexOf(p) === i);
  return unique.length ? unique.join(", ") : (building?.districtName ?? "");
}

function isoWeek(date: Date): string {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((d.getTime() - yearStart.getTime()) / DAY + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(week).padStart(2, "0")}`;
}

const round1 = (n: number) => Math.round(n * 10) / 10;
const round7 = (n: number) => Math.round(n * 1e7) / 1e7;
