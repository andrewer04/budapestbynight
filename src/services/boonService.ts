import type { ContentVisibility, Tables, TablesInsert, TablesUpdate } from "../lib/database.types";
import type { ArchiveFilter, BoonRecord, PageOptions, PageResult, VersionStamp } from "../lib/models";
import { StaleWriteError, validationError } from "../lib/errors";
import { isDemoMode, requireSupabase } from "../lib/supabase";
import { requireText } from "../lib/validation";
import { getDemoState, newDemoId, updateDemoState } from "./demoStore";
import {
  filterArchive,
  mapContentMetadata,
  matchesVersion,
  nextVersion,
  paginate,
  toPageResult,
  requireUpdatedRow,
  unwrap,
} from "./serviceUtils";

export interface BoonListOptions extends PageOptions, ArchiveFilter {
  status?: BoonRecord["status"];
  subjectId?: string;
  party?: "debtor" | "creditor";
  partyLabel?: string;
}

export interface BoonInput {
  chronicleId: string;
  createdBy: string;
  debtorSubjectId: string;
  creditorSubjectId: string;
  debtor: string;
  creditor: string;
  severity: BoonRecord["severity"];
  status?: BoonRecord["status"];
  reason: string;
  date: string;
  relatedSessionId?: string | null;
  notes?: string;
  visibility?: ContentVisibility;
  ownerId?: string | null;
  revealAt?: string | null;
}

export type BoonPatch = Partial<Omit<BoonInput, "chronicleId" | "createdBy">>;

export interface BoonCounts {
  owedBySubject: number;
  owedToSubject: number;
}

export const boonService = {
  async list(chronicleId: string, options: BoonListOptions = {}): Promise<BoonRecord[]> {
    if (isDemoMode) {
      let records = filterArchive(getDemoState().boons.filter((boon) => boon.chronicleId === chronicleId), options.archived);
      if (options.status) records = records.filter((boon) => boon.status === options.status);
      if (options.subjectId) records = records.filter((boon) => options.party === "debtor" ? boon.debtorSubjectId === options.subjectId : options.party === "creditor" ? boon.creditorSubjectId === options.subjectId : boon.debtorSubjectId === options.subjectId || boon.creditorSubjectId === options.subjectId);
      if (!options.subjectId && options.party && options.partyLabel) records = records.filter((boon) => boon[options.party!] === options.partyLabel);
      records = [...records].sort((left, right) => right.date.localeCompare(left.date) || left.id.localeCompare(right.id));
      return paginate(records, options.limit, options.offset);
    }

    const client = requireSupabase();
    let query = client.from("boons").select("*").eq("chronicle_id", chronicleId);
    if (options.archived !== "include") query = options.archived === "only" ? query.not("archived_at", "is", null) : query.is("archived_at", null);
    if (options.status) query = query.eq("status", options.status);
    if (options.subjectId && options.party) query = query.eq(options.party === "debtor" ? "debtor_subject_id" : "creditor_subject_id", options.subjectId);
    else if (options.subjectId) query = query.or(`debtor_subject_id.eq.${options.subjectId},creditor_subject_id.eq.${options.subjectId}`);
    if (!options.subjectId && options.party && options.partyLabel) query = query.eq(options.party === "debtor" ? "debtor_label" : "creditor_label", options.partyLabel);
    query = query.order("boon_date", { ascending: false }).order("id", { ascending: true });
    if (options.limit !== undefined || options.offset !== undefined) {
      const offset = options.offset ?? 0;
      query = query.range(offset, offset + Math.min(options.limit ?? 100, 200) - 1);
    }
    if (options.signal) query = query.abortSignal(options.signal);
    return unwrap(await query, "Could not load boons.").map(mapBoon);
  },

  async listPage(chronicleId: string, options: BoonListOptions = {}): Promise<PageResult<BoonRecord>> {
    const pageSize = Math.min(Math.max(1, options.limit ?? 25), 100);
    return toPageResult(await boonService.list(chronicleId, { ...options, limit: pageSize + 1 }), pageSize);
  },

  async countOpenForSubject(chronicleId: string, subjectId: string, signal?: AbortSignal): Promise<BoonCounts> {
    if (isDemoMode) {
      const records = getDemoState().boons.filter((boon) => boon.chronicleId === chronicleId && !boon.archivedAt && boon.status !== "fulfilled");
      return {
        owedBySubject: records.filter((boon) => boon.debtorSubjectId === subjectId).length,
        owedToSubject: records.filter((boon) => boon.creditorSubjectId === subjectId).length,
      };
    }
    const client = requireSupabase();
    let debtorQuery = client.from("boons").select("id", { count: "exact", head: true })
      .eq("chronicle_id", chronicleId).eq("debtor_subject_id", subjectId).is("archived_at", null).neq("status", "fulfilled");
    let creditorQuery = client.from("boons").select("id", { count: "exact", head: true })
      .eq("chronicle_id", chronicleId).eq("creditor_subject_id", subjectId).is("archived_at", null).neq("status", "fulfilled");
    if (signal) {
      debtorQuery = debtorQuery.abortSignal(signal);
      creditorQuery = creditorQuery.abortSignal(signal);
    }
    const [debtorResult, creditorResult] = await Promise.all([debtorQuery, creditorQuery]);
    if (debtorResult.error) throw debtorResult.error;
    if (creditorResult.error) throw creditorResult.error;
    return { owedBySubject: debtorResult.count ?? 0, owedToSubject: creditorResult.count ?? 0 };
  },

  async create(input: BoonInput): Promise<BoonRecord> {
    const values = normalizeInput(input);
    if (isDemoMode) {
      const now = new Date().toISOString();
      const record: BoonRecord = {
        id: newDemoId("boon"),
        chronicleId: input.chronicleId,
        createdBy: input.createdBy,
        createdAt: now,
        updatedAt: now,
        revision: 1,
        archivedAt: null,
        visibility: values.visibility ?? "shared",
        ownerId: values.owner_id ?? null,
        revealAt: values.reveal_at ?? null,
        debtorSubjectId: values.debtor_subject_id,
        creditorSubjectId: values.creditor_subject_id,
        debtor: values.debtor_label,
        creditor: values.creditor_label,
        severity: values.severity,
        status: values.status ?? "owed",
        reason: values.reason_markdown,
        date: values.boon_date ?? new Date().toISOString().slice(0, 10),
        relatedSessionId: values.related_session_id ?? null,
        notes: values.notes_markdown ?? "",
      };
      updateDemoState("boons", (state) => ({ ...state, boons: [record, ...state.boons] }));
      return record;
    }
    const row = unwrap(await requireSupabase().from("boons").insert(values).select("*").single(), "Could not record the boon.");
    return mapBoon(row);
  },

  async update(boonId: string, patch: BoonPatch, expected: VersionStamp): Promise<BoonRecord> {
    if (isDemoMode) return updateDemoBoon(boonId, patch, expected);
    const client = requireSupabase();
    let query = client.from("boons").update(normalizePatch(patch)).eq("id", boonId).eq("revision", expected.revision);
    if (expected.updatedAt) query = query.eq("updated_at", expected.updatedAt);
    return mapBoon(requireUpdatedRow(await query.select("*").maybeSingle(), "boon", boonId));
  },

  async fulfill(boonId: string, expected: VersionStamp): Promise<BoonRecord> {
    return this.update(boonId, { status: "fulfilled" }, expected);
  },

  async archive(boonId: string, expected: VersionStamp): Promise<BoonRecord> {
    return setArchived(boonId, expected, new Date().toISOString());
  },

  async restore(boonId: string, expected: VersionStamp): Promise<BoonRecord> {
    return setArchived(boonId, expected, null);
  },
};

function normalizeInput(input: BoonInput): TablesInsert<"boons"> {
  validateSubjects(input.debtorSubjectId, input.creditorSubjectId);
  return {
    chronicle_id: input.chronicleId,
    created_by: input.createdBy,
    debtor_subject_id: input.debtorSubjectId,
    creditor_subject_id: input.creditorSubjectId,
    debtor_label: requireText(input.debtor, "Debtor", 200),
    creditor_label: requireText(input.creditor, "Creditor", 200),
    severity: input.severity,
    status: input.status ?? "owed",
    reason_markdown: requireText(input.reason, "Reason"),
    boon_date: requireText(input.date, "Date", 100),
    related_session_id: input.relatedSessionId ?? null,
    notes_markdown: input.notes?.trim() ?? "",
    visibility: input.visibility ?? "shared",
    owner_id: input.ownerId ?? null,
    reveal_at: input.revealAt ?? null,
  };
}

function normalizePatch(patch: BoonPatch): TablesUpdate<"boons"> {
  if (patch.debtorSubjectId && patch.creditorSubjectId) validateSubjects(patch.debtorSubjectId, patch.creditorSubjectId);
  const values: TablesUpdate<"boons"> = {};
  if (patch.debtorSubjectId !== undefined) values.debtor_subject_id = patch.debtorSubjectId;
  if (patch.creditorSubjectId !== undefined) values.creditor_subject_id = patch.creditorSubjectId;
  if (patch.debtor !== undefined) values.debtor_label = requireText(patch.debtor, "Debtor", 200);
  if (patch.creditor !== undefined) values.creditor_label = requireText(patch.creditor, "Creditor", 200);
  if (patch.severity !== undefined) values.severity = patch.severity;
  if (patch.status !== undefined) values.status = patch.status;
  if (patch.reason !== undefined) values.reason_markdown = requireText(patch.reason, "Reason");
  if (patch.date !== undefined) values.boon_date = requireText(patch.date, "Date", 100);
  if (patch.relatedSessionId !== undefined) values.related_session_id = patch.relatedSessionId;
  if (patch.notes !== undefined) values.notes_markdown = patch.notes.trim();
  if (patch.visibility !== undefined) values.visibility = patch.visibility;
  if (patch.ownerId !== undefined) values.owner_id = patch.ownerId;
  if (patch.revealAt !== undefined) values.reveal_at = patch.revealAt;
  return values;
}

function mapBoon(row: Tables<"boons">): BoonRecord {
  return {
    ...mapContentMetadata(row),
    debtorSubjectId: row.debtor_subject_id,
    creditorSubjectId: row.creditor_subject_id,
    debtor: row.debtor_label,
    creditor: row.creditor_label,
    severity: row.severity,
    status: row.status,
    reason: row.reason_markdown,
    date: row.boon_date,
    relatedSessionId: row.related_session_id,
    notes: row.notes_markdown,
  };
}

function updateDemoBoon(boonId: string, patch: BoonPatch, expected: VersionStamp): BoonRecord {
  const record = getDemoState().boons.find((boon) => boon.id === boonId);
  if (!record || !matchesVersion(record, expected.revision, expected.updatedAt)) throw new StaleWriteError("boon", boonId);
  const values = normalizePatch(patch);
  const next = nextVersion({
    ...record,
    debtorSubjectId: values.debtor_subject_id ?? record.debtorSubjectId,
    creditorSubjectId: values.creditor_subject_id ?? record.creditorSubjectId,
    debtor: values.debtor_label ?? record.debtor,
    creditor: values.creditor_label ?? record.creditor,
    severity: values.severity ?? record.severity,
    status: values.status ?? record.status,
    reason: values.reason_markdown ?? record.reason,
    date: values.boon_date ?? record.date,
    relatedSessionId: values.related_session_id === undefined ? record.relatedSessionId : values.related_session_id,
    notes: values.notes_markdown ?? record.notes,
    visibility: values.visibility ?? record.visibility,
    ownerId: values.owner_id === undefined ? record.ownerId : values.owner_id,
    revealAt: values.reveal_at === undefined ? record.revealAt : values.reveal_at,
  });
  validateSubjects(next.debtorSubjectId, next.creditorSubjectId);
  updateDemoState("boons", (state) => ({ ...state, boons: state.boons.map((boon) => boon.id === boonId ? next : boon) }));
  return next;
}

async function setArchived(boonId: string, expected: VersionStamp, archivedAt: string | null): Promise<BoonRecord> {
  if (isDemoMode) {
    const record = updateDemoBoon(boonId, {}, expected);
    const next = { ...record, archivedAt };
    updateDemoState("boons", (state) => ({ ...state, boons: state.boons.map((boon) => boon.id === boonId ? next : boon) }));
    return next;
  }
  const client = requireSupabase();
  let query = client.from("boons").update({ archived_at: archivedAt }).eq("id", boonId).eq("revision", expected.revision);
  if (expected.updatedAt) query = query.eq("updated_at", expected.updatedAt);
  return mapBoon(requireUpdatedRow(await query.select("*").maybeSingle(), "boon", boonId));
}

function validateSubjects(debtorSubjectId: string, creditorSubjectId: string): void {
  if (!debtorSubjectId || !creditorSubjectId) throw validationError("Choose both a debtor and a creditor.");
  if (debtorSubjectId === creditorSubjectId) throw validationError("A subject cannot owe a boon to themselves.");
}
