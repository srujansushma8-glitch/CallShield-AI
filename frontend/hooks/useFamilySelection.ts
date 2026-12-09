"use client";

import { useCallback, useEffect, useState } from "react";
import { apiRequest, getErrorMessage } from "@/lib/api";
import type { FamilyGroup } from "@/types/api";

interface UseFamilySelectionResult {
  families: FamilyGroup[];
  selectedFamilyId: string;
  setSelectedFamilyId: (id: string) => void;
  loading: boolean;
  loadError: string | null;
  reloadFamilies: (preferredFamilyId?: string) => Promise<void>;
}

/**
 * Loads the signed-in user's active family groups and tracks the selected family ID
 * across family-scoped workspace pages.
 */
export function useFamilySelection(
  onFamilyResolved?: (familyId: string) => Promise<void> | void
): UseFamilySelectionResult {
  const [families, setFamilies] = useState<FamilyGroup[]>([]);
  const [selectedFamilyId, setSelectedFamilyId] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const reloadFamilies = useCallback(
    async (preferredFamilyId?: string) => {
      setLoadError(null);
      try {
        const list = await apiRequest<FamilyGroup[]>("/api/families");
        setFamilies(list);
        if (list.length > 0) {
          const targetId =
            preferredFamilyId && list.some((f) => f.id === preferredFamilyId)
              ? preferredFamilyId
              : list[0].id;
          setSelectedFamilyId(targetId);
          if (onFamilyResolved) {
            await onFamilyResolved(targetId);
          }
        }
      } catch (err) {
        setLoadError(getErrorMessage(err, "Could not load family groups."));
      } finally {
        setLoading(false);
      }
    },
    [onFamilyResolved]
  );

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const list = await apiRequest<FamilyGroup[]>("/api/families");
        if (!active) return;
        setFamilies(list);
        if (list.length > 0) {
          setSelectedFamilyId(list[0].id);
          if (onFamilyResolved) {
            await onFamilyResolved(list[0].id);
          }
        }
      } catch (err) {
        if (active) {
          setLoadError(getErrorMessage(err, "Could not load family groups."));
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [onFamilyResolved]);

  return {
    families,
    selectedFamilyId,
    setSelectedFamilyId,
    loading,
    loadError,
    reloadFamilies,
  };
}
