/** Supabase CLI-compatible database contract for the versioned schema. */
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

type Relationship = {
  foreignKeyName: string;
  columns: string[];
  isOneToOne?: boolean;
  referencedRelation: string;
  referencedColumns: string[];
};
type TableDefinition<Row, Insert, Update> = { Row: Row; Insert: Insert; Update: Update; Relationships: Relationship[] };

export interface Database {
  public: {
    Tables: {
      profiles: TableDefinition<
        { id: string; display_name: string; avatar_path: string | null; onboarding_completed: boolean; created_at: string; updated_at: string },
        { id: string; display_name: string; avatar_path?: string | null; onboarding_completed?: boolean; created_at?: string; updated_at?: string },
        { display_name?: string; avatar_path?: string | null; onboarding_completed?: boolean; updated_at?: string }
      >;
      chronicles: TableDefinition<
        { id: string; slug: string; name: string; summary_markdown: string; current_situation_markdown: string; major_events: string[]; important_factions_markdown: string; unresolved_threads_markdown: string; next_session_at: string | null; next_session_title: string | null; next_session_note: string | null; next_session_location: string | null; created_by: string | null; created_at: string; updated_at: string },
        { id?: string; slug: string; name: string; summary_markdown?: string; current_situation_markdown?: string; major_events?: string[]; important_factions_markdown?: string; unresolved_threads_markdown?: string; next_session_at?: string | null; next_session_title?: string | null; next_session_note?: string | null; next_session_location?: string | null; created_by?: string | null; created_at?: string; updated_at?: string },
        { slug?: string; name?: string; summary_markdown?: string; current_situation_markdown?: string; major_events?: string[]; important_factions_markdown?: string; unresolved_threads_markdown?: string; next_session_at?: string | null; next_session_title?: string | null; next_session_note?: string | null; next_session_location?: string | null; updated_at?: string }
      >;
      memberships: TableDefinition<
        { id: string; chronicle_id: string; user_id: string; role: AppRole; status: MembershipStatus; primary_character_id: string | null; invited_by: string | null; joined_at: string | null; revoked_at: string | null; created_at: string; updated_at: string },
        { id?: string; chronicle_id: string; user_id: string; role?: AppRole; status?: MembershipStatus; primary_character_id?: string | null; invited_by?: string | null; joined_at?: string | null; revoked_at?: string | null; created_at?: string; updated_at?: string },
        { role?: AppRole; status?: MembershipStatus; primary_character_id?: string | null; joined_at?: string | null; revoked_at?: string | null; updated_at?: string }
      >;
      chronicle_invitations: TableDefinition<
        { id: string; chronicle_id: string; email: string; role: AppRole; character_id: string | null; status: InvitationStatus; invited_by: string; invited_user_id: string | null; last_sent_at: string; accepted_at: string | null; revoked_at: string | null; created_at: string; updated_at: string },
        { id?: string; chronicle_id: string; email: string; role?: AppRole; character_id?: string | null; status?: InvitationStatus; invited_by: string; invited_user_id?: string | null; last_sent_at?: string; accepted_at?: string | null; revoked_at?: string | null; created_at?: string; updated_at?: string },
        { role?: AppRole; character_id?: string | null; status?: InvitationStatus; invited_user_id?: string | null; last_sent_at?: string; accepted_at?: string | null; revoked_at?: string | null; updated_at?: string }
      >;
      subjects: TableDefinition<
        { id: string; chronicle_id: string; kind: SubjectKind; display_name: string; created_by: string | null; created_at: string; updated_at: string; revision: number; archived_at: string | null },
        { id?: string; chronicle_id: string; kind: SubjectKind; display_name: string; created_by?: string | null; created_at?: string; updated_at?: string; revision?: number; archived_at?: string | null },
        { display_name?: string; updated_at?: string; revision?: number; archived_at?: string | null }
      >;
      sessions: TableDefinition<
        ContentRow & { session_number: number; title: string; session_date: string; summary_markdown: string; plot_markdown: string; major_events: string[]; shared_search_vector: unknown | null },
        ContentInsert & { session_number: number; title: string; session_date: string; summary_markdown?: string; plot_markdown?: string; major_events?: string[] },
        ContentUpdate & { session_number?: number; title?: string; session_date?: string; summary_markdown?: string; plot_markdown?: string; major_events?: string[] }
      >;
      quests: TableDefinition<
        ContentRow & { title: string; description_markdown: string; status: QuestStatus; priority: QuestPriority; owner_subject_id: string | null; owner_label: string; due_at: string | null; completed_at: string | null; outcome_markdown: string | null; shared_search_vector: unknown | null },
        ContentInsert & { title: string; description_markdown?: string; status?: QuestStatus; priority?: QuestPriority; owner_subject_id?: string | null; owner_label?: string; due_at?: string | null; completed_at?: string | null; outcome_markdown?: string | null },
        ContentUpdate & { title?: string; description_markdown?: string; status?: QuestStatus; priority?: QuestPriority; owner_subject_id?: string | null; owner_label?: string; due_at?: string | null; completed_at?: string | null; outcome_markdown?: string | null }
      >;
      characters: TableDefinition<
        ContentRow & { subject_id: string; player_profile_id: string | null; character_kind: CharacterKind; ghoul_master_character_id: string | null; character_name: string; clan: string | null; description_markdown: string; background_markdown: string; known_connections_markdown: string },
        ContentInsert & { subject_id?: string; player_profile_id?: string | null; character_kind?: CharacterKind; ghoul_master_character_id?: string | null; character_name: string; clan?: string | null; description_markdown?: string; background_markdown?: string; known_connections_markdown?: string },
        ContentUpdate & { subject_id?: string; player_profile_id?: string | null; character_kind?: CharacterKind; ghoul_master_character_id?: string | null; character_name?: string; clan?: string | null; description_markdown?: string; background_markdown?: string; known_connections_markdown?: string }
      >;
      npcs: TableDefinition<
        ContentRow & { subject_id: string; name: string; alias: string | null; faction: string | null; relationship: string | null; status: NpcStatus; description_markdown: string; first_appearance_session_id: string | null; shared_search_vector: unknown | null },
        ContentInsert & { subject_id?: string; name: string; alias?: string | null; faction?: string | null; relationship?: string | null; status?: NpcStatus; description_markdown?: string; first_appearance_session_id?: string | null },
        ContentUpdate & { subject_id?: string; name?: string; alias?: string | null; faction?: string | null; relationship?: string | null; status?: NpcStatus; description_markdown?: string; first_appearance_session_id?: string | null }
      >;
      locations: TableDefinition<
        ContentRow & { name: string; district: string | null; status: string | null; description_markdown: string; importance_markdown: string; map_reference: string | null; shared_search_vector: unknown | null },
        ContentInsert & { name: string; district?: string | null; status?: string | null; description_markdown?: string; importance_markdown?: string; map_reference?: string | null },
        ContentUpdate & { name?: string; district?: string | null; status?: string | null; description_markdown?: string; importance_markdown?: string; map_reference?: string | null }
      >;
      inventory_items: TableDefinition<
        ContentRow & { name: string; description_markdown: string; quantity: number; category: string | null; holder: string | null; acquisition_source: string | null; notes_markdown: string; related_session_id: string | null; shared_search_vector: unknown | null; private_search_vector: unknown | null },
        ContentInsert & { name: string; description_markdown?: string; quantity?: number; category?: string | null; holder?: string | null; acquisition_source?: string | null; notes_markdown?: string; related_session_id?: string | null },
        ContentUpdate & { name?: string; description_markdown?: string; quantity?: number; category?: string | null; holder?: string | null; acquisition_source?: string | null; notes_markdown?: string; related_session_id?: string | null }
      >;
      boons: TableDefinition<
        ContentRow & { debtor_subject_id: string; creditor_subject_id: string; debtor_label: string; creditor_label: string; severity: BoonSeverity; reason_markdown: string; status: BoonStatus; boon_date: string; related_session_id: string | null; notes_markdown: string },
        ContentInsert & { debtor_subject_id: string; creditor_subject_id: string; debtor_label: string; creditor_label: string; severity: BoonSeverity; reason_markdown: string; status?: BoonStatus; boon_date?: string; related_session_id?: string | null; notes_markdown?: string },
        ContentUpdate & { debtor_subject_id?: string; creditor_subject_id?: string; debtor_label?: string; creditor_label?: string; severity?: BoonSeverity; reason_markdown?: string; status?: BoonStatus; boon_date?: string; related_session_id?: string | null; notes_markdown?: string }
      >;
      wishlist_entries: TableDefinition<
        ContentRow & { name: string; description_markdown: string; category: string | null; priority: QuestPriority; requested_by_subject_id: string | null; requested_by_label: string; status: WishlistStatus; estimated_cost: string | null; acquisition_lead: string | null; related_quest_id: string | null; related_location_id: string | null },
        ContentInsert & { name: string; description_markdown?: string; category?: string | null; priority?: QuestPriority; requested_by_subject_id?: string | null; requested_by_label?: string; status?: WishlistStatus; estimated_cost?: string | null; acquisition_lead?: string | null; related_quest_id?: string | null; related_location_id?: string | null },
        ContentUpdate & { name?: string; description_markdown?: string; category?: string | null; priority?: QuestPriority; requested_by_subject_id?: string | null; requested_by_label?: string; status?: WishlistStatus; estimated_cost?: string | null; acquisition_lead?: string | null; related_quest_id?: string | null; related_location_id?: string | null }
      >;
      private_notes: TableDefinition<
        ContentRow & { title: string; body_markdown: string; tags: string[]; pinned: boolean; private_search_vector: unknown },
        ContentInsert & { title?: string; body_markdown?: string; tags?: string[]; pinned?: boolean },
        ContentUpdate & { title?: string; body_markdown?: string; tags?: string[]; pinned?: boolean }
      >;
      homebrew_rules: TableDefinition<
        ContentRow & { title: string; category: string | null; rule_markdown: string; rationale_markdown: string; version_label: string | null; revision_date: string; official_rule_url: string | null; shared_search_vector: unknown | null },
        ContentInsert & { title: string; category?: string | null; rule_markdown: string; rationale_markdown?: string; version_label?: string | null; revision_date?: string; official_rule_url?: string | null },
        ContentUpdate & { title?: string; category?: string | null; rule_markdown?: string; rationale_markdown?: string; version_label?: string | null; revision_date?: string; official_rule_url?: string | null }
      >;
      attachments: TableDefinition<
        ContentRow & { kind: AttachmentKind; bucket_id: AttachmentBucket; storage_path: string; file_name: string; mime_type: string; size_bytes: number; alt_text: string | null; character_id: string | null; npc_id: string | null; location_id: string | null; session_id: string | null; quest_id: string | null; inventory_item_id: string | null; private_note_id: string | null; homebrew_rule_id: string | null; uploader_id: string; upload_status: AttachmentUploadStatus },
        ContentInsert & { kind: AttachmentKind; bucket_id: AttachmentBucket; storage_path: string; file_name: string; mime_type: string; size_bytes: number; alt_text?: string | null; character_id?: string | null; npc_id?: string | null; location_id?: string | null; session_id?: string | null; quest_id?: string | null; inventory_item_id?: string | null; private_note_id?: string | null; homebrew_rule_id?: string | null; uploader_id?: string; upload_status?: AttachmentUploadStatus },
        ContentUpdate & { alt_text?: string | null; archived_at?: string | null }
      >;
      activity_events: TableDefinition<
        { id: number; chronicle_id: string; actor_id: string | null; entity_type: string; entity_id: string; action: ActivityAction; title: string; source_visibility: ContentVisibility; occurred_at: string },
        never,
        never
      >;
      session_quests: LinkDefinition<"session_id", "quest_id">;
      session_npcs: LinkDefinition<"session_id", "npc_id">;
      session_locations: LinkDefinition<"session_id", "location_id">;
      quest_npcs: LinkDefinition<"quest_id", "npc_id">;
      quest_locations: LinkDefinition<"quest_id", "location_id">;
      npc_locations: LinkDefinition<"npc_id", "location_id">;
      note_sessions: LinkDefinition<"note_id", "session_id">;
      note_quests: LinkDefinition<"note_id", "quest_id">;
      note_npcs: LinkDefinition<"note_id", "npc_id">;
      note_locations: LinkDefinition<"note_id", "location_id">;
    };
    Views: Record<string, never>;
    Functions: {
      search_shared_content: SearchFunction;
      search_private_content: SearchFunction;
      is_chronicle_member: { Args: { p_chronicle_id: string }; Returns: boolean };
      has_chronicle_role: { Args: { p_chronicle_id: string; p_roles: AppRole[] }; Returns: boolean };
      is_chronicle_admin: { Args: { p_chronicle_id: string }; Returns: boolean };
      is_chronicle_storyteller: { Args: { p_chronicle_id: string }; Returns: boolean };
      can_read_content: { Args: { p_chronicle_id: string; p_visibility: ContentVisibility; p_owner_id: string | null; p_reveal_at: string | null }; Returns: boolean };
      can_write_content: { Args: { p_chronicle_id: string; p_visibility: ContentVisibility; p_owner_id: string | null; p_reveal_at: string | null }; Returns: boolean };
      is_chronicle_character_staff: { Args: { p_chronicle_id: string }; Returns: boolean };
      can_write_character: { Args: { p_chronicle_id: string; p_visibility: ContentVisibility; p_owner_id: string | null; p_reveal_at: string | null; p_character_kind: CharacterKind; p_player_profile_id: string | null }; Returns: boolean };
      create_my_ghoul: {
        Args: {
          p_chronicle_id: string;
          p_character_name: string;
          p_clan?: string | null;
          p_description_markdown?: string;
          p_background_markdown?: string;
          p_known_connections_markdown?: string;
        };
        Returns: Tables<"characters">;
      };
      claim_my_ghoul: { Args: { p_chronicle_id: string; p_ghoul_id: string }; Returns: Tables<"characters"> };
      release_my_ghoul: { Args: { p_chronicle_id: string; p_ghoul_id: string }; Returns: Tables<"characters"> };
      shares_active_chronicle: { Args: { p_other_user_id: string }; Returns: boolean };
      can_read_entity: { Args: { p_entity_type: string; p_entity_id: string }; Returns: boolean };
      can_write_entity: { Args: { p_entity_type: string; p_entity_id: string }; Returns: boolean };
      save_chronicle_aggregate: {
        Args: {
          p_entity_type: string;
          p_row: Json;
          p_links?: Json;
          p_expected_revision?: number | null;
          p_expected_updated_at?: string | null;
        };
        Returns: Json;
      };
      text_array_to_search_text: { Args: { p_values: string[] }; Returns: string };
    };
    Enums: {
      app_role: AppRole;
      membership_status: MembershipStatus;
      invitation_status: InvitationStatus;
      content_visibility: ContentVisibility;
      quest_priority: QuestPriority;
      quest_status: QuestStatus;
      subject_kind: SubjectKind;
      character_kind: CharacterKind;
      npc_status: NpcStatus;
      boon_severity: BoonSeverity;
      boon_status: BoonStatus;
      wishlist_status: WishlistStatus;
      attachment_kind: AttachmentKind;
      attachment_upload_status: AttachmentUploadStatus;
      activity_action: ActivityAction;
    };
    CompositeTypes: Record<string, never>;
  };
}

type AppRole = "player" | "storyteller" | "administrator";
type MembershipStatus = "invited" | "active" | "revoked";
type InvitationStatus = "pending" | "accepted" | "revoked";
export type ContentVisibility = "shared" | "private" | "storyteller_only" | "scheduled_reveal";
type QuestPriority = "low" | "normal" | "high" | "urgent";
type QuestStatus = "upcoming" | "ongoing" | "completed";
type SubjectKind = "player_character" | "npc";
type CharacterKind = "player_character" | "ghoul";
type NpcStatus = "active" | "missing" | "dead" | "unknown";
type BoonSeverity = "trivial" | "minor" | "major" | "life";
type BoonStatus = "owed" | "called_in" | "fulfilled" | "disputed";
type WishlistStatus = "wanted" | "researching" | "acquired" | "unavailable";
type AttachmentKind = "portrait" | "location_image" | "handout";
type AttachmentBucket = "chronicle-portraits" | "chronicle-location-images" | "chronicle-handouts";
type AttachmentUploadStatus = "pending" | "ready" | "rejected";
type ActivityAction = "created" | "updated" | "archived" | "restored";

type ContentRow = { id: string; chronicle_id: string; visibility: ContentVisibility; owner_id: string | null; created_by: string | null; reveal_at: string | null; created_at: string; updated_at: string; revision: number; archived_at: string | null };
type ContentInsert = { id?: string; chronicle_id: string; visibility?: ContentVisibility; owner_id?: string | null; created_by?: string | null; reveal_at?: string | null; created_at?: string; updated_at?: string; revision?: number; archived_at?: string | null };
type ContentUpdate = { visibility?: ContentVisibility; owner_id?: string | null; reveal_at?: string | null; updated_at?: string; revision?: number; archived_at?: string | null };
type LinkDefinition<Left extends string, Right extends string> = TableDefinition<
  { chronicle_id: string; created_by: string | null; created_at: string } & Record<Left | Right, string>,
  { chronicle_id: string; created_by?: string | null; created_at?: string } & Record<Left | Right, string>,
  never
>;
type SearchFunction = { Args: { p_chronicle_id: string; p_query: string; p_limit?: number; p_offset?: number }; Returns: Array<{ entity_type: string; entity_id: string; title: string; excerpt: string; rank: number; updated_at: string }> };

export type Tables<T extends keyof Database["public"]["Tables"]> = Database["public"]["Tables"][T]["Row"];
export type TablesInsert<T extends keyof Database["public"]["Tables"]> = Database["public"]["Tables"][T]["Insert"];
export type TablesUpdate<T extends keyof Database["public"]["Tables"]> = Database["public"]["Tables"][T]["Update"];
export type Enums<T extends keyof Database["public"]["Enums"]> = Database["public"]["Enums"][T];
export type MembershipRole = Enums<"app_role">;
export type MembershipStatusType = Enums<"membership_status">;
export type ContentVisibilityType = Enums<"content_visibility">;
export type CharacterKindType = Enums<"character_kind">;
