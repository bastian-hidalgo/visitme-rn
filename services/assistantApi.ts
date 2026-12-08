import { getBaseUrl } from "@/lib/getBaseUrl";
import { supabase } from "@/lib/supabase";

export interface AssistantTurn {
  role: "user" | "assistant";
  content: string;
}

export interface AssistantMeta {
  enabled: boolean;
  communityId: string;
  communityName: string;
  role: "resident" | "concierge" | "community_admin" | "admin";
  isCommittee: boolean;
  canAccessFinance: boolean;
  suggestions: string[];
}

export interface AssistantPendingAction {
  type: "create_reservation" | "cancel_reservation";
  summary: string;
  details: Record<string, string>;
  token: string;
  expiresAt: number;
}

export interface AskAnnieResponse {
  reply: string;
  skillsUsed: string[];
  role?: AssistantMeta["role"];
  isCommittee?: boolean;
  canAccessFinance?: boolean;
  pendingAction?: AssistantPendingAction;
}

export interface ConfirmAnnieActionResponse {
  reply: string;
  confirmed?: boolean;
}

export class AssistantApiError extends Error {
  status: number;
  retryable: boolean;
  retryAfterSeconds?: number;

  constructor(
    message: string,
    options: { status: number; retryable?: boolean; retryAfterSeconds?: number },
  ) {
    super(message);
    this.name = "AssistantApiError";
    this.status = options.status;
    this.retryable = Boolean(options.retryable);
    this.retryAfterSeconds = options.retryAfterSeconds;
  }
}

function resolveApiBaseUrl(): string {
  const explicit = process.env.EXPO_PUBLIC_API_URL?.trim();
  const base = explicit || getBaseUrl() || "https://app.visitme.cl";
  return base.replace(/\/$/, "");
}

async function getAccessToken(forceRefresh = false): Promise<string> {
  if (forceRefresh) {
    const { data, error } = await supabase.auth.refreshSession();
    const refreshed = data.session?.access_token;
    if (error || !refreshed) {
      throw new AssistantApiError(
        "Tu sesión expiró. Inicia sesión nuevamente.",
        { status: 401, retryable: false },
      );
    }
    return refreshed;
  }

  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) {
    throw new AssistantApiError("Tu sesión expiró. Inicia sesión nuevamente.", {
      status: 401,
      retryable: false,
    });
  }
  return token;
}

async function fetchWithAuthRetry(
  url: string,
  init: RequestInit,
): Promise<Response> {
  const token = await getAccessToken(false);

  let res: Response;
  try {
    res = await fetch(url, {
      ...init,
      headers: {
        ...(init.headers || {}),
        Authorization: `Bearer ${token}`,
      },
    });
  } catch {
    throw new AssistantApiError(
      "Sin conexión en este momento. Revisa tu internet e intenta nuevamente.",
      { status: 0, retryable: true },
    );
  }

  if (res.status !== 401) {
    return res;
  }

  // Reintentar una sola vez refrescando la sesión Supabase
  const freshToken = await getAccessToken(true);
  try {
    return await fetch(url, {
      ...init,
      headers: {
        ...(init.headers || {}),
        Authorization: `Bearer ${freshToken}`,
      },
    });
  } catch {
    throw new AssistantApiError(
      "Sin conexión en este momento. Revisa tu internet e intenta nuevamente.",
      { status: 0, retryable: true },
    );
  }
}

async function parseErrorResponse(
  res: Response,
  fallbackMessage: string,
): Promise<AssistantApiError> {
  const data = (await res.json().catch(() => ({}))) as { error?: string };
  const serverMessage =
    typeof data.error === "string" && data.error.trim().length > 0
      ? data.error.trim()
      : null;

  if (res.status === 401) {
    return new AssistantApiError(
      serverMessage || "Tu sesión expiró. Inicia sesión nuevamente.",
      { status: 401, retryable: false },
    );
  }

  if (res.status === 403) {
    return new AssistantApiError(
      serverMessage || "No tienes permiso para usar Annie en esta comunidad.",
      { status: 403, retryable: false },
    );
  }

  if (res.status === 429) {
    const retryAfterRaw = res.headers.get("Retry-After");
    const retryAfterSeconds = retryAfterRaw
      ? Number.parseInt(retryAfterRaw, 10)
      : undefined;
    const validRetryAfter =
      retryAfterSeconds !== undefined && !Number.isNaN(retryAfterSeconds)
        ? retryAfterSeconds
        : undefined;

    const rateMsg =
      serverMessage ||
      (validRetryAfter
        ? `Alcanzaste el límite de consultas. Intenta nuevamente en ${validRetryAfter} s.`
        : "Alcanzaste el límite de consultas por ahora. Intenta en unos minutos.");

    return new AssistantApiError(rateMsg, {
      status: 429,
      retryable: false,
      retryAfterSeconds: validRetryAfter,
    });
  }

  if (res.status === 502 || res.status === 503 || res.status === 504) {
    return new AssistantApiError(
      serverMessage ||
        "Annie está experimentando una demora temporal. Puedes reintentar ahora.",
      { status: res.status, retryable: true },
    );
  }

  return new AssistantApiError(serverMessage || fallbackMessage, {
    status: res.status,
    retryable: res.status >= 500,
  });
}

export async function fetchAssistantMeta(
  communityId: string,
): Promise<AssistantMeta> {
  const baseUrl = resolveApiBaseUrl();
  const res = await fetchWithAuthRetry(
    `${baseUrl}/api/assistant/chat?community_id=${encodeURIComponent(communityId)}`,
    { method: "GET" },
  );

  if (!res.ok) {
    throw await parseErrorResponse(res, "No se pudo cargar Annie.");
  }

  return (await res.json()) as AssistantMeta;
}

export async function askAnnie(params: {
  message: string;
  communityId: string;
  history?: AssistantTurn[];
}): Promise<AskAnnieResponse> {
  const baseUrl = resolveApiBaseUrl();
  const res = await fetchWithAuthRetry(`${baseUrl}/api/assistant/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      message: params.message.trim().slice(0, 500),
      community_id: params.communityId,
      history: (params.history ?? []).slice(-6),
    }),
  });

  if (!res.ok) {
    throw await parseErrorResponse(
      res,
      "Annie no pudo responder en este momento.",
    );
  }

  return (await res.json()) as AskAnnieResponse;
}

export async function confirmAnnieAction(params: {
  token: string;
  communityId: string;
}): Promise<ConfirmAnnieActionResponse> {
  const baseUrl = resolveApiBaseUrl();
  const res = await fetchWithAuthRetry(`${baseUrl}/api/assistant/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      confirm_action: { token: params.token },
      community_id: params.communityId,
    }),
  });

  if (!res.ok) {
    throw await parseErrorResponse(res, "No se pudo confirmar la acción.");
  }

  return (await res.json()) as ConfirmAnnieActionResponse;
}
