import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "../context/AuthContext";
import { useChronicleContext } from "../context/ChronicleContext";
import { queryClient, queryKeys } from "../lib/queryClient";
import { uploadService } from "../services/uploadService";
import { worldService } from "../services/worldService";

export function usePortalShell() {
  const auth = useAuth();
  const chronicle = useChronicleContext();
  const chronicleId = chronicle.activeChronicle?.id;
  const membership = chronicle.membership;
  const userId = auth.user?.id;
  const primaryCharacterId = membership?.primaryCharacterId ?? null;
  const avatarPath = auth.profile?.avatarPath ?? null;
  const accessVersion = membership
    ? `${membership.id}:${membership.role}:${membership.status}:${membership.updatedAt}`
    : "none";
  const queryKey = useMemo(() => queryKeys.resource(
    userId ?? "anonymous",
    chronicleId ?? "none",
    accessVersion,
    "shell",
    { avatarPath, primaryCharacterId },
  ), [accessVersion, avatarPath, chronicleId, primaryCharacterId, userId]);

  const query = useQuery({
    queryKey,
    enabled: Boolean(userId && chronicleId),
    queryFn: async ({ signal }) => {
      if (!chronicleId) return { primaryCharacter: null, avatarAttachment: null };
      const [primaryCharacter, avatarAttachment] = await Promise.all([
        primaryCharacterId ? worldService.getCharacter(chronicleId, primaryCharacterId, signal) : Promise.resolve(null),
        avatarPath ? uploadService.findByStoragePath(chronicleId, avatarPath, signal) : Promise.resolve(null),
      ]);
      return { primaryCharacter, avatarAttachment };
    },
  }, queryClient);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    let objectUrl: string | null = null;
    setAvatarUrl(null);
    const attachment = query.data?.avatarAttachment;
    if (attachment) {
      void uploadService.createSignedUrl(attachment).then((url) => {
        if (!active) return;
        objectUrl = url.startsWith("blob:") ? url : null;
        setAvatarUrl(url);
      }).catch(() => undefined);
    }
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [query.data?.avatarAttachment]);

  return {
    primaryCharacter: query.data?.primaryCharacter ?? null,
    avatarUrl,
    loading: query.isPending,
    error: query.error,
    retry: query.refetch,
  };
}
