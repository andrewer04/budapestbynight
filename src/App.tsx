import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { Navigate, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import { Layout } from "./components/Layout";
import { SearchPanel } from "./components/SearchPanel";
import { Button, ErrorState, InlineNotice, LoadingState, PermissionDenied } from "./components/ui";
import { useAuth } from "./context/AuthContext";
import { useChronicleContext } from "./context/ChronicleContext";
import { usePortalState, type PortalResource } from "./hooks/usePortalState";
import { usePortalShell } from "./hooks/usePortalShell";
import { useBoonCounts } from "./hooks/useBoonCounts";
import { isDemoMode } from "./lib/supabase";
import { queryClient } from "./lib/queryClient";
import { AuthPage } from "./pages/AuthPage";
import { NoMembershipPage } from "./pages/NoMembershipPage";
import { OnboardingPage, type OnboardingValues } from "./pages/OnboardingPage";
import { uploadService } from "./services/uploadService";
import { EditorGuardProvider, useEditorGuard } from "./components/EditorGuard";
import { t } from "./lib/i18n";

const AdminMembershipPage = lazy(() => import("./pages/AdminMembershipPage").then((module) => ({ default: module.AdminMembershipPage })));
const ChroniclePage = lazy(() => import("./pages/ChroniclePage").then((module) => ({ default: module.ChroniclePage })));
const CoteriePage = lazy(() => import("./pages/CoteriePage").then((module) => ({ default: module.CoteriePage })));
const Dashboard = lazy(() => import("./pages/Dashboard").then((module) => ({ default: module.Dashboard })));
const MySpacePage = lazy(() => import("./pages/MySpacePage").then((module) => ({ default: module.MySpacePage })));
const QuestsPage = lazy(() => import("./pages/QuestsPage").then((module) => ({ default: module.QuestsPage })));
const WorldPage = lazy(() => import("./pages/WorldPage").then((module) => ({ default: module.WorldPage })));

export function App() {
  const auth = useAuth();
  const chronicle = useChronicleContext();
  const previousAccessRef = useRef<string | null>(null);
  const currentAccess = `${auth.user?.id ?? "anonymous"}:${chronicle.membership?.id ?? "none"}:${chronicle.membership?.role ?? "none"}:${chronicle.membership?.status ?? "none"}:${chronicle.membership?.updatedAt ?? "none"}`;

  useEffect(() => {
    if (previousAccessRef.current !== null && previousAccessRef.current !== currentAccess) {
      void queryClient.cancelQueries();
      queryClient.clear();
    }
    previousAccessRef.current = currentAccess;
  }, [currentAccess]);

  if (auth.status === "loading") return <LoadingState label={t("Restoring your secure session…")} />;
  if (auth.status === "error") {
    return <ErrorState title={t("Sign-in could not be restored")} message={auth.error?.message ?? t("Try signing in again.")} onRetry={() => void auth.retry()} onSignOut={() => void auth.signOut().catch(() => undefined)} />;
  }
  if (auth.status === "unauthenticated" || !auth.user) {
    return <AuthPage onRequestLink={auth.signInWithMagicLink} error={auth.error?.message} />;
  }
  if (!auth.profile || auth.profile.id !== auth.user.id) {
    return <LoadingState label={t("Verifying your chronicle profile…")} />;
  }

  if (chronicle.status === "idle" || chronicle.status === "loading") return <LoadingState label={t("Checking your chronicle invitation…")} />;
  if (chronicle.status === "error") {
    return <ErrorState title={t("Chronicle access could not be checked")} message={chronicle.error?.message ?? t("Try again.")} onRetry={() => void chronicle.retry()} />;
  }
  if (chronicle.status === "no_membership" || !chronicle.activeChronicle) {
    return <NoMembershipPage email={auth.user.email ?? undefined} onSignOut={auth.signOut} />;
  }
  if (!chronicle.membership || chronicle.membership.profileId !== auth.user.id) {
    return <LoadingState label={t("Checking your chronicle invitation…")} />;
  }

  if (!auth.profile.onboardingCompleted) {
    return <OnboardingPage email={auth.user.email ?? undefined} onComplete={(values) => completeOnboarding(values, auth, chronicle)} />;
  }

  const portalAccessKey = `${chronicle.membership.id}:${chronicle.membership.role}:${chronicle.membership.status}:${chronicle.membership.updatedAt}`;
  return <Portal key={portalAccessKey} />;
}

async function completeOnboarding(
  values: OnboardingValues,
  auth: ReturnType<typeof useAuth>,
  chronicle: ReturnType<typeof useChronicleContext>,
) {
  const expectedUserId = auth.user?.id;
  if (!expectedUserId || auth.profile?.id !== expectedUserId) {
    throw new Error("Your signed-in account changed. Reload before saving your profile.");
  }
  let avatar: Awaited<ReturnType<typeof uploadService.upload>> | null = null;
  try {
    if (values.avatarFile) {
      if (!chronicle.activeChronicle) throw new Error("Your chronicle must be active before an avatar can be uploaded.");
      avatar = await uploadService.upload({
        chronicleId: chronicle.activeChronicle.id,
        uploaderId: expectedUserId,
        file: values.avatarFile,
        kind: "portrait",
        altText: `Avatar for ${values.displayName}`,
        visibility: "shared",
      });
    }
    await auth.completeOnboarding({
      displayName: values.displayName,
      avatarPath: avatar?.storagePath ?? null,
    }, expectedUserId);
  } catch (error) {
    if (avatar) {
      try { await uploadService.archive(avatar.id, avatar); } catch { /* A later maintenance pass can archive an orphaned upload. */ }
    }
    throw error;
  }
}

function Portal() {
  const location = useLocation();
  const oldCharacterDetail = location.pathname.startsWith("/coterie/characters/");
  const oldCharacterDirectory = location.pathname === "/coterie" && new URLSearchParams(location.search).get("tab") === "characters";
  if (oldCharacterDetail || oldCharacterDirectory) return <Navigate replace to={{ pathname: oldCharacterDetail ? location.pathname.replace("/coterie/characters/", "/world/characters/") : "/world", search: location.search, hash: location.hash }} />;
  return <EditorGuardProvider><PortalContent /></EditorGuardProvider>;
}

function PortalContent() {
  const auth = useAuth();
  const chronicle = useChronicleContext();
  const location = useLocation();
  const navigate = useNavigate();
  const editorGuard = useEditorGuard();
  const [searchOpen, setSearchOpen] = useState(false);
  const resources = useMemo(() => resourcesForRoute(location.pathname, location.search), [location.pathname, location.search]);
  const shell = usePortalShell();
  const portal = usePortalState(resources, location.pathname, location.search, shell.primaryCharacter?.subjectId);
  const boonCounts = useBoonCounts(shell.primaryCharacter?.subjectId, location.pathname === "/");
  const readyRoute = useRef<string | null>(null);
  if (readyRoute.current !== location.pathname) readyRoute.current = null;
  if (!portal.loading && !portal.error) readyRoute.current = location.pathname;
  const keepRoute = readyRoute.current === location.pathname;
  const portalPage = portal.page ?? { index: 0, hasMore: false };

  useEffect(() => {
    const handleShortcut = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLocaleLowerCase() === "k") {
        event.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener("keydown", handleShortcut);
    return () => window.removeEventListener("keydown", handleShortcut);
  }, []);

  const membershipActions = useMemo(() => ({
    invite: portal.memberships.invite,
    resend: portal.memberships.resend,
    revoke: portal.memberships.revoke,
    setRole: portal.memberships.setRole,
    retry: () => void portal.memberships.retry(),
  }), [portal.memberships.invite, portal.memberships.resend, portal.memberships.retry, portal.memberships.revoke, portal.memberships.setRole]);

  if (!auth.profile || !chronicle.activeChronicle || !chronicle.role) return <LoadingState />;
  const profile = auth.profile;
  const primaryCharacter = shell.primaryCharacter;
  const currentCharacterSubjectId = primaryCharacter?.subjectId;

  return (
    <Layout
      onOpenSearch={() => setSearchOpen(true)}
      profile={{ displayName: auth.profile.displayName, characterName: primaryCharacter?.name, avatarUrl: shell.avatarUrl }}
      chronicleName={chronicle.activeChronicle.name}
      role={chronicle.role}
      canManageMembership={chronicle.permissions.canManageMembership}
      onSignOut={() => editorGuard.request(() => { void auth.signOut(); })}
      demoMode={isDemoMode}
    >
      {location.pathname !== "/" && !keepRoute && portal.loading ? <LoadingState label={t("Loading chronicle records…")} /> : location.pathname !== "/" && !keepRoute && portal.error
        ? <ErrorState message={portal.error} onRetry={() => void portal.retry()} />
        : <>{portal.error && location.pathname !== "/" ? <InlineNotice tone="danger">{portal.error} <Button variant="ghost" onClick={() => void portal.retry(false)}>{t("Retry")}</Button></InlineNotice> : null}<Suspense fallback={<LoadingState label={t("Opening this chronicle section…")} />}>
      <Routes>
        <Route path="/" element={<Dashboard state={portal.state} boonCounts={boonCounts.counts} resources={{ ...portal.queryStates, boons: { loading: boonCounts.loading, error: boonCounts.error?.message ?? null, retry: boonCounts.retry } }} currentPlayerName={auth.profile.displayName} currentSubjectId={currentCharacterSubjectId} />} />
        <Route path="/auth/callback" element={<Navigate to="/" replace />} />
        <Route path="/chronicle" element={<ChroniclePage state={portal.state} actions={portal.sessionActions} canEdit={chronicle.permissions.canEditShared} />} />
        <Route path="/chronicle/sessions/:sessionId" element={<ChroniclePage state={portal.state} actions={portal.sessionActions} canEdit={chronicle.permissions.canEditShared} />} />
        <Route path="/quests" element={<QuestsPage state={portal.state} actions={portal.questActions} columnPages={portal.questPages} canEdit={chronicle.permissions.canEditShared} />} />
        <Route path="/coterie" element={<CoteriePage state={portal.state} actions={portal.coterieActions} currentPlayerName={auth.profile.displayName} currentSubjectId={currentCharacterSubjectId} canEdit={chronicle.permissions.canEditShared} />} />
        <Route path="/my-space" element={<MySpacePage state={portal.state} actions={portal.mySpaceActions} currentProfileId={auth.profile.id} />} />
        <Route path="/world" element={<WorldPage characterActions={portal.coterieActions} currentProfileId={auth.profile.id} currentRole={chronicle.role} primaryCharacterId={chronicle.membership?.primaryCharacterId ?? undefined} state={portal.state} actions={portal.worldActions} canEdit={chronicle.permissions.canEditShared} />} />
        <Route path="/world/npcs/:npcId" element={<WorldPage characterActions={portal.coterieActions} currentProfileId={auth.profile.id} currentRole={chronicle.role} primaryCharacterId={chronicle.membership?.primaryCharacterId ?? undefined} state={portal.state} actions={portal.worldActions} canEdit={chronicle.permissions.canEditShared} />} />
        <Route path="/world/characters/:characterId" element={<WorldPage characterActions={portal.coterieActions} currentProfileId={auth.profile.id} currentRole={chronicle.role} primaryCharacterId={chronicle.membership?.primaryCharacterId ?? undefined} state={portal.state} actions={portal.worldActions} canEdit={chronicle.permissions.canEditShared} />} />
        <Route path="/world/locations/:locationId" element={<WorldPage characterActions={portal.coterieActions} currentProfileId={auth.profile.id} currentRole={chronicle.role} primaryCharacterId={chronicle.membership?.primaryCharacterId ?? undefined} state={portal.state} actions={portal.worldActions} canEdit={chronicle.permissions.canEditShared} />} />
        <Route path="/admin/members" element={chronicle.permissions.canManageMembership
          ? <AdminMembershipPage memberships={portal.memberships.members} invitations={portal.memberships.invitations} characters={portal.state.characters} actions={membershipActions} loading={portal.memberships.loading} error={portal.memberships.error} currentProfileId={auth.profile.id} />
          : <div className="page"><PermissionDenied message={t("Only chronicle administrators can manage invitations and membership.")} /></div>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      </Suspense>
      {!(location.pathname === "/chronicle" && new URLSearchParams(location.search).get("tab") === "story") && !location.pathname.startsWith("/world/characters/") && !new URLSearchParams(location.search).has("record") && (portalPage.index > 0 || portalPage.hasMore) ? <nav className="pagination" aria-label={t("Page {page}", { page: portalPage.index + 1 })}>
        <Button variant="secondary" disabled={portalPage.index === 0} onClick={() => navigateToPage(location.pathname, location.search, portalPage.index - 1, navigate)}>{t("Previous")}</Button>
        <span>{t("Page {page}", { page: portalPage.index + 1 })}</span>
        <Button variant="secondary" disabled={!portalPage.hasMore} onClick={() => navigateToPage(location.pathname, location.search, portalPage.index + 1, navigate)}>{t("Next")}</Button>
      </nav> : null}</>}
      {searchOpen ? <SearchPanel state={portal.state} onClose={() => setSearchOpen(false)} searchShared={portal.searchShared} /> : null}
    </Layout>
  );
}

function navigateToPage(pathname: string, search: string, page: number, navigate: ReturnType<typeof useNavigate>) {
  const params = new URLSearchParams(search);
  if (page <= 0) params.delete("page");
  else params.set("page", String(page + 1));
  navigate({ pathname, search: params.toString() });
}

function resourcesForRoute(pathname: string, search: string): ReadonlySet<PortalResource> {
  const resources = new Set<PortalResource>();
  if (pathname === "/") {
    (["activity", "inventory", "notes", "quests", "sessions", "world"] as const)
      .forEach((resource) => resources.add(resource));
  } else if (pathname.startsWith("/chronicle")) {
    resources.add("sessions");
    resources.add("quests");
    resources.add("world");
    resources.add("uploads");
  } else if (pathname.startsWith("/quests")) {
    resources.add("quests");
  } else if (pathname.startsWith("/coterie")) {
    const tab = new URLSearchParams(search).get("tab") ?? "inventory";
    if (tab === "inventory") resources.add("inventory");
    if (tab === "boons") {
      resources.add("boons");
      resources.add("sessions");
      resources.add("world");
    }
    if (tab === "wishlist") resources.add("world");
  } else if (pathname.startsWith("/my-space")) {
    resources.add("notes");
    resources.add("inventory");
  } else if (pathname.startsWith("/world/characters/")) {
    resources.add("world");
    resources.add("memberships");
    resources.add("boons");
  } else if (pathname.startsWith("/world/")) {
    resources.add("world");
    resources.add("sessions");
    resources.add("quests");
    resources.add("boons");
  } else if (pathname.startsWith("/world")) {
    resources.add("world");
    if (new URLSearchParams(search).get("tab") === "characters") resources.add("memberships");
  } else if (pathname.startsWith("/admin/members")) {
    resources.add("memberships");
    resources.add("world");
  }
  return resources;
}
