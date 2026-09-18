import { useEffect, useRef, useState, type PropsWithChildren } from "react";
import { Bell, BookOpen, ChevronDown, CircleUserRound, Compass, Home, LogOut, Menu, MoonStar, Search, ShieldCheck, UserCog, UsersRound, X } from "lucide-react";
import { NavLink, useLocation } from "react-router-dom";
import type { ChronicleRole } from "../types";
import { t, type MessageKey } from "../lib/i18n";

const nav: Array<{ to: string; label: MessageKey; icon: typeof Home; end?: boolean }> = [
  { to: "/", label: "Home", icon: Home, end: true },
  { to: "/chronicle", label: "Chronicle", icon: BookOpen },
  { to: "/quests", label: "Quests", icon: Compass },
  { to: "/coterie", label: "Coterie", icon: UsersRound },
  { to: "/my-space", label: "My Space", icon: CircleUserRound },
  { to: "/world", label: "World", icon: ShieldCheck },
];

export function Layout({ children, onOpenSearch, profile, chronicleName = "Budapest by Night", role = "player", canManageMembership = false, onSignOut, demoMode = false }: PropsWithChildren<{
  onOpenSearch: () => void;
  profile?: { displayName: string; characterName?: string | null; avatarUrl?: string | null };
  chronicleName?: string;
  role?: ChronicleRole;
  canManageMembership?: boolean;
  onSignOut?: () => void | Promise<void>;
  demoMode?: boolean;
}>) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const profileMenuRef = useRef<HTMLDivElement>(null);
  const location = useLocation();
  const displayName = profile?.displayName || "Chronicle member";
  const initials = displayName.split(/\s+/).map((part) => part[0]).join("").slice(0, 2).toLocaleUpperCase() || "CM";

  useEffect(() => {
    if (!profileOpen) return;
    const close = (event: MouseEvent) => {
      if (!profileMenuRef.current?.contains(event.target as Node)) setProfileOpen(false);
    };
    window.addEventListener("mousedown", close);
    return () => window.removeEventListener("mousedown", close);
  }, [profileOpen]);

  const closeMobile = () => setMobileOpen(false);

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">{t("Skip to content")}</a>
      <header className="topbar">
        <NavLink to="/" className="brand" aria-label={t("Budapest by Night home")} onClick={closeMobile}>
          <span className="brand__mark" aria-hidden="true"><MoonStar /></span>
          <span className="brand__wordmark">Budapest<br />{t("by Night")}<small>{chronicleName}</small></span>
        </NavLink>
        <nav className={`primary-nav${mobileOpen ? " primary-nav--open" : ""}`} aria-label={t("Primary navigation")}>
          {nav.map(({ to, label, icon: Icon, end }) => (
            <NavLink key={to} to={to} end={end} className={({ isActive }) => `nav-link${isActive ? " nav-link--active" : ""}`} onClick={closeMobile}>
              <Icon aria-hidden="true" /><span>{t(label)}</span>
            </NavLink>
          ))}
          {canManageMembership ? <NavLink to="/admin/members" className={({ isActive }) => `nav-link${isActive ? " nav-link--active" : ""}`} onClick={closeMobile}><UserCog aria-hidden="true" /><span>{t("Admin")}</span></NavLink> : null}
        </nav>
        <div className="topbar__actions">
          <button className="search-trigger" onClick={onOpenSearch} aria-label={t("Search shared chronicle content")}>
            <Search /><span>{t("Search")}</span><kbd>⌘ K</kbd>
          </button>
          <button className="icon-button notification-button" aria-label={t("Notifications are not enabled yet")} title={t("Notifications are not enabled yet")}><Bell /></button>
          <div className="profile-menu" ref={profileMenuRef}>
            <button className="profile-button" aria-label={`${t("Open profile for")} ${displayName}`} aria-haspopup="menu" aria-expanded={profileOpen} onClick={() => setProfileOpen((open) => !open)}>
              <span className="profile-button__avatar">{profile?.avatarUrl ? <img src={profile.avatarUrl} alt="" /> : initials}</span>
              <span className="profile-button__name">{displayName}</span>
              <ChevronDown />
            </button>
            {profileOpen ? <div className="profile-menu__panel" role="menu"><div><strong>{displayName}</strong>{profile?.characterName ? <span>{profile.characterName}</span> : null}<small>{role}</small></div>{canManageMembership ? <NavLink to="/admin/members" role="menuitem" onClick={() => setProfileOpen(false)}><UserCog />{t("Manage members")}</NavLink> : null}<button role="menuitem" onClick={() => onSignOut?.()}><LogOut />{t("Sign out")}</button></div> : null}
          </div>
          <button className="icon-button mobile-menu" onClick={() => setMobileOpen((open) => !open)} aria-expanded={mobileOpen} aria-label={t("Toggle navigation")}>
            {mobileOpen ? <X /> : <Menu />}
          </button>
        </div>
      </header>
      <main id="main-content" tabIndex={-1} key={location.pathname}>{children}</main>
      <footer className="app-footer"><span>{chronicleName}</span><span>{demoMode ? t("Demo mode · In-memory data") : t("Invite-only player portal · Supabase secured")}</span></footer>
    </div>
  );
}
