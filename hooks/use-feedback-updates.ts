import { supabase } from "@/lib/supabase";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState } from "react-native";

// Poll only in the foreground: works with push disabled and without enabling
// the private feedback table in the Realtime publication.
export function useFeedbackUpdates(id: string | undefined, communityId: string | undefined) {
  const scope = id && communityId ? `${id}:${communityId}` : "";
  const [result, setResult] = useState({ scope: "", count: 0, replyCount: 0 });
  const version = useRef(0);
  const lastLoggedError = useRef<string | null>(null);
  const activeScope = useRef(scope);
  activeScope.current = scope;

  const refreshFeedbackUpdates = useCallback(async () => {
    if (!id || !communityId || activeScope.current !== scope) return;
    const request = ++version.current;
    try {
      const unreadQuery = () => supabase.from("feedback")
        .select("id", { count: "exact", head: true })
        .eq("user_id", id).eq("community_id", communityId)
        .eq("has_unread_update", true);
      const [updates, replies] = await Promise.all([
        unreadQuery(),
        unreadQuery().not("resolution_notes", "is", null),
      ]);
      if (request !== version.current || activeScope.current !== scope) return;
      if (updates.error) throw updates.error;
      if (replies.error) throw replies.error;
      lastLoggedError.current = null;
      setResult({ scope, count: updates.count ?? 0, replyCount: replies.count ?? 0 });
    } catch (error) {
      // Keep the last successful count when offline, but don't silently hide
      // the reason if the migration or API schema is missing.
      const code = (error as { code?: string })?.code ?? "network";
      if (__DEV__ && lastLoggedError.current !== code) {
        lastLoggedError.current = code;
        console.warn("[ComplaintBook] Unable to fetch unread updates:", code);
      }
    }
  }, [id, communityId, scope]);

  const cancelRequests = useCallback(() => { ++version.current; }, []);

  useEffect(() => {
    if (!scope) return;
    void refreshFeedbackUpdates();
    const interval = setInterval(() => {
      if (AppState.currentState === "active") void refreshFeedbackUpdates();
    }, 15000);
    const subscription = AppState.addEventListener("change", state => {
      if (state === "active") void refreshFeedbackUpdates();
    });
    return () => {
      cancelRequests();
      clearInterval(interval);
      subscription.remove();
    };
  }, [scope, refreshFeedbackUpdates, cancelRequests]);

  return {
    unreadFeedbackCount: result.scope === scope ? result.count : 0,
    unreadFeedbackReplyCount: result.scope === scope ? result.replyCount : 0,
    refreshFeedbackUpdates,
  };
}
