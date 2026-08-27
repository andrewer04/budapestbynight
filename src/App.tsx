import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { Layout } from "./components/Layout";
import { SearchPanel } from "./components/SearchPanel";
import { ErrorState, LoadingState, PermissionDenied } from "./components/ui";
import { useAuth } from "./context/AuthContext";
import { useChronicleContext } from "./context/ChronicleContext";
import { usePortalState } from "./hooks/usePortalState";
import { isDemoMode } from "./lib/supabase";
import { AuthPage } from "./pages/AuthPage";
import { NoMembershipPage } from "./pages/NoMembershipPage";
import { OnboardingPage, type OnboardingValues } from "./pages/OnboardingPage";
import { uploadService } from "./services/uploadService";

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

  if (auth.status === "loading") return <LoadingState label="Restoring your secure session…" />;
  if (auth.status === "error") {
    return <ErrorState title="Sign-in could not be restored" message={auth.error?.message ?? "Try signing in again."} onRetry={() => void auth.retry()} onSignOut={() => void auth.signOut().catch(() => undefined)} />;
  }
  if (auth.status === "unauthenticated" || !auth.user) {
    return <AuthPage onRequestLink={auth.signInWithMagicLink} error={auth.error?.message} />;
  }
  if (!auth.profile || auth.profile.id !== auth.user.id) {
    return <LoadingState label="Verifying your chronicle profile…" />;
  }

  if (chronicle.status === "idle" || chronicle.status === "loading") return <LoadingState label="Checking your chronicle invitation…" />;
  if (chronicle.status === "error") {
    return <ErrorState title="Chronicle access could not be checked" message={chronicle.error?.message ?? "Try again."} onRetry={() => void chronicle.retry()} />;
  }
  if (chronicle.status === "no_membership" || !chronicle.activeChronicle) {
    return <NoMembershipPage email={auth.user.email ?? undefined} onSignOut={auth.signOut} />;
  }
  if (!chronicle.membership || chronicle.membership.profileId !== auth.user.id) {
    return <LoadingState label="Checking your chronicle invitation…" />;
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
  const auth = useAuth();
  const chronicle = useChronicleContext();
  const portal = usePortalState();
  const [searchOpen, setSearchOpen] = useState(false);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);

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

  const avatarAttachment = portal.state.attachments.find((attachment) => attachment.storagePath === auth.profile?.avatarPath);
  useEffect(() => {
    let active = true;
    let objectUrl: string | null = null;
    setAvatarUrl(null);
    if (avatarAttachment) {
      void portal.sessionActions.openAttachment(avatarAttachment).then((url) => {
        if (!active) return;
        objectUrl = url.startsWith("blob:") ? url : null;
        setAvatarUrl(url);
      }).catch(() => undefined);
    }
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [avatarAttachment?.id, avatarAttachment?.revision, portal.sessionActions.openAttachment]);

  const membershipActions = useMemo(() => ({
    invite: portal.memberships.invite,
    resend: portal.memberships.resend,
    revoke: portal.memberships.revoke,
    setRole: portal.memberships.setRole,
    retry: () => void portal.memberships.retry(),
  }), [portal.memberships.invite, portal.memberships.resend, portal.memberships.retry, portal.memberships.revoke, portal.memberships.setRole]);

  if (portal.loading) return <LoadingState label="Loading chronicle records…" />;
  if (portal.error) return <ErrorState message={portal.error} onRetry={() => void portal.retry()} />;
  if (!auth.profile || !chronicle.activeChronicle || !chronicle.role) return <LoadingState />;
  const profile = auth.profile;
  const primaryCharacter = portal.state.characters.find((character) => character.id === chronicle.membership?.primaryCharacterId);
  const currentCharacterSubjectId = primaryCharacter?.subjectId;

  return (
    <Layout
      onOpenSearch={() => setSearchOpen(true)}
      profile={{ displayName: auth.profile.displayName, characterName: primaryCharacter?.characterName, avatarUrl }}
      chronicleName={chronicle.activeChronicle.name}
      role={chronicle.role}
      canManageMembership={chronicle.permissions.canManageMembership}
      onSignOut={auth.signOut}
      demoMode={isDemoMode}
    >
      <Suspense fallback={<LoadingState label="Opening this chronicle section…" />}>
      <Routes>
        <Route path="/" element={<Dashboard state={portal.state} currentPlayerName={auth.profile.displayName} currentSubjectId={currentCharacterSubjectId} />} />
        <Route path="/auth/callback" element={<Navigate to="/" replace />} />
        <Route path="/chronicle" element={<ChroniclePage state={portal.state} actions={portal.sessionActions} canEdit={chronicle.permissions.canEditShared} />} />
        <Route path="/chronicle/sessions/:sessionId" element={<ChroniclePage state={portal.state} actions={portal.sessionActions} canEdit={chronicle.permissions.canEditShared} />} />
        <Route path="/quests" element={<QuestsPage state={portal.state} actions={portal.questActions} canEdit={chronicle.permissions.canEditShared} />} />
        <Route path="/coterie" element={<CoteriePage state={portal.state} actions={portal.coterieActions} currentPlayerName={auth.profile.displayName} currentSubjectId={currentCharacterSubjectId} currentProfileId={auth.profile.id} currentRole={chronicle.role} primaryCharacterId={chronicle.membership?.primaryCharacterId ?? undefined} canEdit={chronicle.permissions.canEditShared} />} />
        <Route path="/coterie/characters/:characterId" element={<CoteriePage state={portal.state} actions={portal.coterieActions} currentPlayerName={auth.profile.displayName} currentSubjectId={currentCharacterSubjectId} currentProfileId={auth.profile.id} currentRole={chronicle.role} primaryCharacterId={chronicle.membership?.primaryCharacterId ?? undefined} canEdit={chronicle.permissions.canEditShared} />} />
        <Route path="/my-space" element={<MySpacePage state={portal.state} actions={portal.mySpaceActions} currentProfileId={auth.profile.id} />} />
        <Route path="/world" element={<WorldPage state={portal.state} actions={portal.worldActions} canEdit={chronicle.permissions.canEditShared} />} />
        <Route path="/world/npcs/:npcId" element={<WorldPage state={portal.state} actions={portal.worldActions} canEdit={chronicle.permissions.canEditShared} />} />
        <Route path="/world/locations/:locationId" element={<WorldPage state={portal.state} actions={portal.worldActions} canEdit={chronicle.permissions.canEditShared} />} />
        <Route path="/admin/members" element={chronicle.permissions.canManageMembership
          ? <AdminMembershipPage memberships={portal.memberships.members} invitations={portal.memberships.invitations} characters={portal.state.characters} actions={membershipActions} loading={portal.memberships.loading} error={portal.memberships.error} currentProfileId={auth.profile.id} />
          : <div className="page"><PermissionDenied message="Only chronicle administrators can manage invitations and membership." /></div>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      </Suspense>
      {searchOpen ? <SearchPanel state={portal.state} onClose={() => setSearchOpen(false)} searchShared={portal.searchShared} /> : null}
    </Layout>
  );
}
