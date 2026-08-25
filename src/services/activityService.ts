import type { ActivityRecord } from "../lib/models";
import { isDemoMode, requireSupabase } from "../lib/supabase";
import { unwrap } from "./serviceUtils";

export const activityService = {
  async list(chronicleId: string, limit = 30): Promise<ActivityRecord[]> {
    if (isDemoMode) return [];
    const result = await requireSupabase().from("activity_events").select("*").eq("chronicle_id", chronicleId).order("occurred_at", { ascending: false }).limit(Math.min(Math.max(limit, 1), 100));
    return unwrap(result, "Could not load activity.").map((row) => ({ id: String(row.id), chronicleId: row.chronicle_id, actorId: row.actor_id, action: row.action, entityType: row.entity_type, entityId: row.entity_id, entityTitle: row.title, createdAt: row.occurred_at }));
  },
};
