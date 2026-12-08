import {
  askAnnie,
  AssistantApiError,
  confirmAnnieAction,
  fetchAssistantMeta,
  type AssistantMeta,
  type AssistantPendingAction,
} from "@/services/assistantApi";
import { useCallback, useEffect, useRef, useState } from "react";

export type PendingActionStatus =
  | "pending"
  | "confirming"
  | "confirmed"
  | "dismissed"
  | "expired";

export interface AnnieMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  animate?: boolean;
  pendingAction?: AssistantPendingAction;
  actionStatus?: PendingActionStatus;
}

export interface AnnieErrorState {
  message: string;
  retryable: boolean;
  status?: number;
}

export function useAnnieAssistant(communityId: string | null) {
  const [meta, setMeta] = useState<AssistantMeta | null>(null);
  const [metaLoading, setMetaLoading] = useState(false);
  const [messages, setMessages] = useState<AnnieMessage[]>([]);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<AnnieErrorState | null>(null);
  const [lastFailedText, setLastFailedText] = useState<string | null>(null);

  const communityIdRef = useRef<string | null>(communityId);
  const messagesRef = useRef<AnnieMessage[]>(messages);
  const sendingRef = useRef(sending);

  useEffect(() => {
    communityIdRef.current = communityId;
  }, [communityId]);

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  useEffect(() => {
    sendingRef.current = sending;
  }, [sending]);

  // Al cambiar de comunidad se limpia completamente el contexto y se recarga meta
  useEffect(() => {
    setMessages([]);
    setError(null);
    setLastFailedText(null);
    setMeta(null);
    setSending(false);

    if (!communityId) {
      setMetaLoading(false);
      return;
    }

    let active = true;
    setMetaLoading(true);

    fetchAssistantMeta(communityId)
      .then((data) => {
        if (!active) return;
        setMeta(data.enabled ? data : null);
      })
      .catch(() => {
        if (!active) return;
        setMeta(null);
      })
      .finally(() => {
        if (active) setMetaLoading(false);
      });

    return () => {
      active = false;
    };
  }, [communityId]);

  const resetConversation = useCallback(() => {
    setMessages([]);
    setError(null);
    setLastFailedText(null);
  }, []);

  const clearError = useCallback(() => {
    setError(null);
    setLastFailedText(null);
  }, []);

  const markMessageAnimated = useCallback((messageId: string) => {
    setMessages((prev) =>
      prev.map((m) => (m.id === messageId ? { ...m, animate: false } : m)),
    );
  }, []);

  const sendMessage = useCallback(
    async (rawText: string): Promise<{ ok: boolean; retryable: boolean }> => {
      const text = rawText.trim().slice(0, 500);
      if (!text || !communityId || sendingRef.current) {
        return { ok: false, retryable: false };
      }

      const requestCommunityId = communityId;
      setError(null);
      setLastFailedText(null);

      const userMsgId = `u-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const userMsg: AnnieMessage = {
        id: userMsgId,
        role: "user",
        content: text,
      };

      const historySnapshot = messagesRef.current.slice(-6).map((m) => ({
        role: m.role,
        content: m.content,
      }));

      setMessages((prev) => [...prev, userMsg]);
      setSending(true);

      try {
        const res = await askAnnie({
          message: text,
          communityId: requestCommunityId,
          history: historySnapshot,
        });

        // Ignorar respuesta si el usuario cambió de comunidad mientras esperaba
        if (communityIdRef.current !== requestCommunityId) {
          return { ok: false, retryable: false };
        }

        const assistantMsg: AnnieMessage = {
          id: `a-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          role: "assistant",
          content: res.reply,
          animate: true,
          pendingAction: res.pendingAction,
          actionStatus: res.pendingAction ? "pending" : undefined,
        };

        setMessages((prev) => [...prev, assistantMsg]);
        return { ok: true, retryable: false };
      } catch (err) {
        if (communityIdRef.current !== requestCommunityId) {
          return { ok: false, retryable: false };
        }

        // Remover el mensaje optimista no respondido para mantener el historial limpio
        setMessages((prev) => prev.filter((m) => m.id !== userMsgId));

        if (err instanceof AssistantApiError) {
          setError({
            message: err.message,
            retryable: err.retryable,
            status: err.status,
          });
          setLastFailedText(text);
          return { ok: false, retryable: err.retryable };
        }

        setError({
          message: "Error de conexión. Intenta nuevamente.",
          retryable: true,
        });
        setLastFailedText(text);
        return { ok: false, retryable: true };
      } finally {
        if (communityIdRef.current === requestCommunityId) {
          setSending(false);
        }
      }
    },
    [communityId],
  );

  const retryLastMessage = useCallback(async () => {
    if (!lastFailedText) return { ok: false, retryable: false };
    return sendMessage(lastFailedText);
  }, [lastFailedText, sendMessage]);

  const confirmAction = useCallback(
    async (messageId: string, token: string, expiresAt?: number) => {
      if (!communityId || sendingRef.current) return;

      if (expiresAt && Date.now() >= expiresAt) {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === messageId ? { ...m, actionStatus: "expired" } : m,
          ),
        );
        return;
      }

      const requestCommunityId = communityId;
      setError(null);
      setSending(true);
      setMessages((prev) =>
        prev.map((m) =>
          m.id === messageId ? { ...m, actionStatus: "confirming" } : m,
        ),
      );

      try {
        const res = await confirmAnnieAction({
          token,
          communityId: requestCommunityId,
        });

        if (communityIdRef.current !== requestCommunityId) return;

        setMessages((prev) => [
          ...prev.map((m) =>
            m.id === messageId
              ? {
                  ...m,
                  actionStatus: (res.confirmed
                    ? "confirmed"
                    : "pending") as PendingActionStatus,
                }
              : m,
          ),
          {
            id: `a-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            role: "assistant",
            content: res.reply,
            animate: true,
          },
        ]);
      } catch (err) {
        if (communityIdRef.current !== requestCommunityId) return;

        setMessages((prev) =>
          prev.map((m) =>
            m.id === messageId ? { ...m, actionStatus: "pending" } : m,
          ),
        );

        if (err instanceof AssistantApiError) {
          setError({
            message: err.message,
            retryable: err.retryable,
            status: err.status,
          });
        } else {
          setError({
            message: "No se pudo confirmar la acción. Intenta nuevamente.",
            retryable: true,
          });
        }
      } finally {
        if (communityIdRef.current === requestCommunityId) {
          setSending(false);
        }
      }
    },
    [communityId],
  );

  const dismissAction = useCallback((messageId: string) => {
    setMessages((prev) =>
      prev.map((m) =>
        m.id === messageId ? { ...m, actionStatus: "dismissed" } : m,
      ),
    );
  }, []);

  return {
    meta,
    metaLoading,
    messages,
    sending,
    error,
    lastFailedText,
    sendMessage,
    retryLastMessage,
    confirmAction,
    dismissAction,
    resetConversation,
    clearError,
    markMessageAnimated,
  };
}
