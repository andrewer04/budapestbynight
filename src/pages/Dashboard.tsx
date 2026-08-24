import { Archive, ArrowRight, BookOpenText, CalendarDays, ChevronRight, Clock3, Compass, HandCoins, LockKeyhole, MapPin, PackageOpen, Plus, Sparkles } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import type { ChronicleState } from "../types";
import { PriorityMark, PrivacyBadge, Section } from "../components/ui";

export function Dashboard({ state }: { state: ChronicleState }) {
  const navigate = useNavigate();
  const activeQuests = state.quests.filter((quest) => quest.status === "ongoing").slice(0, 3);
  const latestSession = state.sessions[0];
  const recentNote = state.notes.filter((note) => !note.archived)[0];
  const owedByMe = state.boons.filter((boon) => boon.debtor === "Réka Varga" && boon.status !== "Fulfilled").length;
  const owedToMe = state.boons.filter((boon) => boon.creditor === "Réka Varga" && boon.status !== "Fulfilled").length;
  const sharedInventory = state.inventory.filter((item) => item.visibility === "shared").slice(0, 5);

  return (
    <div className="page page--dashboard">
      <div className="dashboard-heading">
        <h1>Good evening, Réka</h1>
        <p>Everything the coterie needs before the night begins.</p>
      </div>
      <div className="dashboard-grid">
        <div className="dashboard-main">
          <section className="next-session">
            <div className="next-session__art" aria-hidden="true" />
            <div className="next-session__content">
              <div className="next-session__label"><CalendarDays />Next session</div>
              <h2>The Price of Silence</h2>
              <div className="next-session__meta"><Clock3 /><span>Saturday, 29 August · 19:00</span></div>
              <div className="next-session__meta"><MapPin /><span>Széchenyi Baths — service entrance</span></div>
              <p>A nightly meeting turns sour when a witness disappears. The coterie must decide how much silence is worth.</p>
              <button className="button button--primary" onClick={() => navigate(`/chronicle/sessions/${latestSession.id}`)}>View session <ArrowRight /></button>
            </div>
          </section>

          <Section title="Active quests" icon={<Compass />} action={<Link to="/quests">View board <ChevronRight /></Link>}>
            <div className="quest-list">
              {activeQuests.map((quest) => (
                <Link to="/quests" className="quest-row" key={quest.id}>
                  <PriorityMark priority={quest.priority} />
                  <span className="quest-row__copy"><strong>{quest.title}</strong><small>{quest.description}</small></span>
                  <span className="quest-row__location"><MapPin />{quest.location}</span>
                  <ChevronRight className="row-chevron" />
                </Link>
              ))}
            </div>
          </Section>

          <Section title="Latest chronicle entry" icon={<BookOpenText />} action={<Link to="/chronicle">All entries <ChevronRight /></Link>}>
            <div className="chronicle-preview">
              <div>
                <h3>Session {latestSession.number} — {latestSession.title}</h3>
                <p>{latestSession.summary}</p>
                <Link className="text-link" to={`/chronicle/sessions/${latestSession.id}`}>Read entry <ArrowRight /></Link>
              </div>
              <div className="related-mini">
                <span>Related references</span>
                <Link to="/world/npcs/agnes-farkas">Ágnes dossier</Link>
                <Link to="/world/locations/danube-drains">Old chantry map</Link>
                <Link to="/world/locations/danube-drains">Danube drains</Link>
                <Link to="/quests">The wight's bargain</Link>
              </div>
            </div>
          </Section>
        </div>

        <aside className="dashboard-side" aria-label="Personal and recent information">
          <Section title="Boons" icon={<HandCoins />} action={<Link to="/coterie?tab=boons">View ledger <ChevronRight /></Link>}>
            <div className="boon-summary">
              <Link to="/coterie?tab=boons&view=owed-by-me"><strong>{owedByMe}</strong><span>Owed by me</span><ChevronRight /></Link>
              <Link to="/coterie?tab=boons&view=owed-to-me"><strong>{owedToMe}</strong><span>Owed to me</span><ChevronRight /></Link>
            </div>
          </Section>

          <Section title="My private notes" icon={<LockKeyhole />} action={<Link to="/my-space?new=note">New note <Plus /></Link>}>
            <Link to={`/my-space?note=${recentNote.id}`} className="private-note-preview">
              <Archive />
              <span><strong>{recentNote.title}</strong><small>Updated {recentNote.updated}</small></span>
              <PrivacyBadge />
            </Link>
          </Section>

          <Section title="Coterie inventory" icon={<PackageOpen />} action={<Link to="/coterie?tab=inventory">View all <ChevronRight /></Link>}>
            <div className="compact-list">
              {sharedInventory.map((item) => <div key={item.id}><span>{item.name}</span><strong>{item.quantity}</strong></div>)}
            </div>
          </Section>

          <Section title="Wishlist" icon={<Sparkles />} action={<Link to="/coterie?tab=wishlist">View all <ChevronRight /></Link>}>
            <div className="compact-list compact-list--wishlist">
              {state.wishlist.slice(0, 4).map((item) => <div key={item.id}><span>{item.name}</span><small>{item.lead}</small></div>)}
            </div>
          </Section>
        </aside>
      </div>
    </div>
  );
}
