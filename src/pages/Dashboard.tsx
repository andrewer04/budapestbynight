import { Archive, ArrowRight, BookOpenText, CalendarDays, ChevronRight, Clock3, Compass, HandCoins, LockKeyhole, MapPin, PackageOpen, Plus, Sparkles } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import type { ReactNode } from "react";
import type { ChronicleState } from "../types";
import type { BoonCounts } from "../services/boonService";
import { EmptyState, PriorityMark, PrivacyBadge, Section } from "../components/ui";
import { localeTag, t } from "../lib/i18n";

interface WidgetResourceState {
  loading: boolean;
  error: string | null;
  retry: () => Promise<void>;
}

type DashboardResources = Record<"sessions" | "quests" | "notes" | "inventory" | "boons" | "world" | "activity", WidgetResourceState>;

function formatNextSession(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(localeTag, { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" }).format(date);
}

export function Dashboard({ state, resources, boonCounts, currentPlayerName = "Réka Varga", currentSubjectId }: { state: ChronicleState; resources?: DashboardResources; boonCounts?: BoonCounts; currentPlayerName?: string; currentSubjectId?: string }) {
  const navigate = useNavigate();
  const activeQuests = state.quests.filter((quest) => !quest.archivedAt && (quest.visibility ?? "shared") === "shared" && quest.status === "ongoing").slice(0, 3);
  const latestSession = state.sessions.find((session) => !session.archivedAt && (session.visibility ?? "shared") === "shared");
  const recentNote = state.notes.find((note) => !note.archived && !note.archivedAt);
  const isCurrentDebtor = (boon: ChronicleState["boons"][number]) => boon.debtorSubjectId && currentSubjectId ? boon.debtorSubjectId === currentSubjectId : boon.debtor === currentPlayerName;
  const isCurrentCreditor = (boon: ChronicleState["boons"][number]) => boon.creditorSubjectId && currentSubjectId ? boon.creditorSubjectId === currentSubjectId : boon.creditor === currentPlayerName;
  const owedByMe = boonCounts?.owedBySubject ?? state.boons.filter((boon) => !boon.archivedAt && isCurrentDebtor(boon) && boon.status !== "Fulfilled").length;
  const owedToMe = boonCounts?.owedToSubject ?? state.boons.filter((boon) => !boon.archivedAt && isCurrentCreditor(boon) && boon.status !== "Fulfilled").length;
  const sharedInventory = state.inventory.filter((item) => !item.archivedAt && item.visibility === "shared").slice(0, 5);
  const sharedWishlist = state.wishlist.filter((item) => !item.archivedAt && (item.visibility ?? "shared") === "shared").slice(0, 4);
  const relatedNpcs = latestSession ? state.npcs.filter((npc) => latestSession.npcIds.includes(npc.id) && !npc.archivedAt) : [];
  const relatedLocations = latestSession ? state.locations.filter((location) => latestSession.locationIds.includes(location.id) && !location.archivedAt) : [];
  const relatedQuests = latestSession ? state.quests.filter((quest) => latestSession.questIds.includes(quest.id) && !quest.archivedAt) : [];
  const firstName = currentPlayerName.trim().split(/\s+/)[0] || "Kindred";

  return (
    <div className="page page--dashboard">
      <div className="dashboard-heading">
        <h1>{t("Good evening, {name}", { name: firstName })}</h1>
        <p>{t("Everything the coterie needs before the night begins.")}</p>
      </div>
      <div className="dashboard-grid">
        <div className="dashboard-main">
          <section className="next-session">
            <div className="next-session__art" aria-hidden="true" />
            <div className="next-session__content">
              <div className="next-session__label"><CalendarDays />{t("Next session")}</div>
              <h2>{state.chronicle.nextSessionTitle}</h2>
              <div className="next-session__meta"><Clock3 /><span>{formatNextSession(state.chronicle.nextSessionAt)}</span></div>
              <div className="next-session__meta"><MapPin /><span>{state.chronicle.nextSessionLocation}</span></div>
              <p>{state.chronicle.nextSessionSummary}</p>
              <button className="button button--primary" disabled={!latestSession} onClick={() => latestSession && navigate(`/chronicle/sessions/${latestSession.id}`)}>{t("View latest session")} <ArrowRight /></button>
            </div>
          </section>

          <Section title={t("Active quests")} icon={<Compass />} action={<Link to="/quests">{t("View board")} <ChevronRight /></Link>}>
            <WidgetBoundary state={resources?.quests}>
            <div className="quest-list">
              {activeQuests.map((quest) => (
                <Link to="/quests" className="quest-row" key={quest.id}>
                  <PriorityMark priority={quest.priority} />
                  <span className="quest-row__copy"><strong>{quest.title}</strong><small>{quest.description}</small></span>
                  <span className="quest-row__location"><MapPin />{quest.location}</span>
                  <ChevronRight className="row-chevron" />
                </Link>
              ))}
              {!activeQuests.length ? <EmptyState title={t("No active quests")} body={t("Ongoing quests will appear here before the next session.")} /> : null}
            </div>
            </WidgetBoundary>
          </Section>

          <Section title={t("Latest chronicle entry")} icon={<BookOpenText />} action={<Link to="/chronicle">{t("All entries")} <ChevronRight /></Link>}>
            <WidgetBoundary state={resources?.sessions}>
            {latestSession ? <div className="chronicle-preview">
              <div>
                <h3>{t("Session {number}", { number: latestSession.number })} — {latestSession.title}</h3>
                <p>{latestSession.summary}</p>
                <Link className="text-link" to={`/chronicle/sessions/${latestSession.id}`}>{t("Read entry")} <ArrowRight /></Link>
              </div>
              <div className="related-mini">
                <span>{t("Related references")}</span>
                {relatedNpcs.map((npc) => <Link key={`npc-${npc.id}`} to={`/world/npcs/${npc.id}`}>{npc.name}</Link>)}
                {relatedLocations.map((location) => <Link key={`location-${location.id}`} to={`/world/locations/${location.id}`}>{location.name}</Link>)}
                {relatedQuests.map((quest) => <Link key={`quest-${quest.id}`} to="/quests">{quest.title}</Link>)}
                {!relatedNpcs.length && !relatedLocations.length && !relatedQuests.length ? <small>{t("No linked records")}</small> : null}
              </div>
            </div> : <EmptyState title={t("No session entries yet")} body={t("Create the first recap to begin the shared chronicle.")} />}
            </WidgetBoundary>
          </Section>
        </div>

        <aside className="dashboard-side" aria-label={t("Personal and recent information")}>
          <Section title={t("Boons")} icon={<HandCoins />} action={<Link to="/coterie?tab=boons">{t("View ledger")} <ChevronRight /></Link>}>
            <WidgetBoundary state={resources?.boons}>
            <div className="boon-summary">
              <Link to="/coterie?tab=boons&view=owed-by-me"><strong>{owedByMe}</strong><span>{t("Owed by me")}</span><ChevronRight /></Link>
              <Link to="/coterie?tab=boons&view=owed-to-me"><strong>{owedToMe}</strong><span>{t("Owed to me")}</span><ChevronRight /></Link>
            </div>
            </WidgetBoundary>
          </Section>

          <Section title={t("My private notes")} icon={<LockKeyhole />} action={<Link to="/my-space?new=note">{t("New note")} <Plus /></Link>}>
            <WidgetBoundary state={resources?.notes}>
            {recentNote ? <Link to={`/my-space?note=${recentNote.id}`} className="private-note-preview">
              <Archive />
              <span><strong>{recentNote.title}</strong><small>{t("Updated")} {recentNote.updated}</small></span>
              <PrivacyBadge />
            </Link> : <EmptyState title={t("No private notes")} body={t("Your notes remain owner-scoped and excluded from shared search.")} />}
            </WidgetBoundary>
          </Section>

          <Section title={t("Coterie inventory")} icon={<PackageOpen />} action={<Link to="/coterie?tab=inventory">{t("View all")} <ChevronRight /></Link>}>
            <WidgetBoundary state={resources?.inventory}>
            <div className="compact-list">
              {sharedInventory.map((item) => <div key={item.id}><span>{item.name}</span><strong>{item.quantity}</strong></div>)}
            </div>
            </WidgetBoundary>
          </Section>

          <Section title={t("Wishlist")} icon={<Sparkles />} action={<Link to="/coterie?tab=wishlist">{t("View all")} <ChevronRight /></Link>}>
            <WidgetBoundary state={resources?.world}>
            <div className="compact-list compact-list--wishlist">
              {sharedWishlist.map((item) => <div key={item.id}><span>{item.name}</span><small>{item.lead}</small></div>)}
            </div>
            </WidgetBoundary>
          </Section>
        </aside>
      </div>
    </div>
  );
}

function WidgetBoundary({ state, children }: { state?: WidgetResourceState; children: ReactNode }) {
  if (state?.loading) return <div className="widget-state" role="status">{t("Loading…")}</div>;
  if (state?.error) return <div className="widget-state widget-state--error" role="alert"><span>{state.error}</span><button type="button" onClick={() => void state.retry()}>{t("Retry")}</button></div>;
  return <>{children}</>;
}
