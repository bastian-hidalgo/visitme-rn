import { getBaseUrl } from '@/lib/getBaseUrl';
import { supabase } from '@/lib/supabase'; // Importa el cliente que ya tiene AsyncStorage

export type BookingTypeCode = 'event' | 'study_therapy' | string;

export interface SpaceBookingType {
  id: string;
  common_space_id?: string;
  code: string;
  name: string;
  description: string | null;
  price: number;
  is_active: boolean;
  allowed_days: number[];
  max_monthly_per_dept: number | null;
  consumes_grace_days?: boolean;
  applies_cooldown: boolean;
  requires_approval?: boolean;
  sort_order?: number;
}

export interface ReservationEligibilityResponse {
  space: {
    id: string;
    name: string;
    status: string;
    booking_block_days: number | null;
    grace_days_threshold: number | null;
    is_free_by_default: boolean | null;
    event_price: number | null;
    time_block_hours: number | null;
  };
  cooldown: {
    isBlocked: boolean;
    remainingDays: number;
    bookingBlockDays: number;
    nextAvailableDate?: string | null;
  };
  pricing: {
    costApplied: number;
    isGraceUse: boolean;
    isFreeByDefault?: boolean;
    graceDaysThreshold?: number;
    graceUsedThisMonth?: number;
    graceRemaining?: number;
    eventPrice?: number;
    bookingTypeCode?: string;
    bookingTypeName?: string;
  };
  bookingTypes: SpaceBookingType[];
  bookingTypeQuota: {
    code: string;
    name: string;
    price: number;
    usedThisMonth: number;
    maxMonthlyPerDept: number | null;
    remainingThisMonth: number | null;
    isQuotaExceeded: boolean;
    allowedDays: number[];
    isAllowedOnTargetDate?: boolean;
  } | null;
  recentReservations: {
    id: string;
    date: string;
    block: string | null;
    start_time: string | null;
    end_time: string | null;
    status: string;
  }[];
}

export interface CreateReservationPayload {
  department_id: string;
  community_id: string;
  common_space_id: string;
  date: string;
  time_section_id: string | null;
  block: 'morning' | 'afternoon' | null;
  duration_hours: number;
  booking_type_code: BookingTypeCode;
}

export class ReservationApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'ReservationApiError';
    this.status = status;
  }
}

function resolveApiBaseUrl(): string {
  const explicit = process.env.EXPO_PUBLIC_API_URL?.trim();
  const base = explicit || getBaseUrl() || 'https://app.visitme.cl';
  return base.replace(/\/$/, '');
}

async function getAccessToken(forceRefresh = false): Promise<string> {
  if (forceRefresh) {
    const { data, error } = await supabase.auth.refreshSession();
    const refreshed = data.session?.access_token;
    if (error || !refreshed) {
      throw new ReservationApiError(
        'Tu sesión expiró. Inicia sesión nuevamente.',
        401,
      );
    }
    return refreshed;
  }

  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) {
    throw new ReservationApiError(
      'Tu sesión expiró. Inicia sesión nuevamente.',
      401,
    );
  }
  return token;
}

async function fetchWithAuthRetry(
  url: string,
  init: RequestInit,
): Promise<Response> {
  const token = await getAccessToken(false);

  const response = await fetch(url, {
    ...init,
    headers: {
      ...(init.headers || {}),
      Authorization: `Bearer ${token}`,
    },
  });

  if (response.status !== 401) {
    return response;
  }

  const refreshedToken = await getAccessToken(true);
  return fetch(url, {
    ...init,
    headers: {
      ...(init.headers || {}),
      Authorization: `Bearer ${refreshedToken}`,
    },
  });
}

export async function fetchReservationEligibility(params: {
  spaceId: string;
  departmentId: string;
  bookingTypeCode?: BookingTypeCode;
  date?: string | null;
}): Promise<ReservationEligibilityResponse> {
  const query = new URLSearchParams({
    spaceId: params.spaceId,
    departmentId: params.departmentId,
    bookingTypeCode: params.bookingTypeCode || 'event',
  });
  if (params.date) {
    query.set('date', params.date);
  }

  const url = `${resolveApiBaseUrl()}/api/reservations/eligibility?${query.toString()}`;
  const response = await fetchWithAuthRetry(url, {
    method: 'GET',
    headers: {
      Accept: 'application/json',
    },
  });

  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new ReservationApiError(
      data?.error || 'No pudimos verificar la elegibilidad de la reserva.',
      response.status,
    );
  }

  return data as ReservationEligibilityResponse;
}

export async function createReservation(payload: CreateReservationPayload) {
  const url = `${resolveApiBaseUrl()}/api/reservations`;
  const response = await fetchWithAuthRetry(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify(payload),
  });

  const data = await response.json().catch(() => null);
  if (!response.ok) {
    let fallbackMessage = 'Ocurrió un problema al crear la reserva.';
    if (response.status === 400) {
      fallbackMessage =
        'El horario o modalidad elegida no está disponible para este día.';
    } else if (response.status === 403) {
      fallbackMessage =
        'No cumples con los requisitos o alcanzaste el límite para esta reserva.';
    } else if (response.status === 409) {
      fallbackMessage =
        'Este horario ya está reservado o se cruza con otra reserva existente.';
    }
    throw new ReservationApiError(
      data?.error || fallbackMessage,
      response.status,
    );
  }

  return data;
}

export async function cancelReservation(id: string, reason: string) {
  // 1. Obtener mi sesión real de Supabase Auth
  const { data: { user } } = await supabase.auth.getUser();
  console.log("[DEBUG] Mi UID (auth.uid()):", user?.id);

  // 2. Traer la reserva "a ciegas" (si el SELECT te deja)
  const { data: reserva, error: selectError } = await supabase
    .from('common_space_reservations')
    .select('id, reserved_by, status')
    .eq('id', id)
    .maybeSingle();

  if (selectError) console.error("[DEBUG] Error en SELECT:", selectError);
  
  if (!reserva) {
    console.error("[DEBUG] No se encontró la reserva. El RLS de SELECT te está ocultando la fila.");
    throw new Error("No tienes acceso a esta reserva.");
  }

  console.log("[DEBUG] ID Creador en DB (reserved_by):", reserva.reserved_by);
  console.log("[DEBUG] Estado actual:", reserva.status);

  if (reserva.reserved_by !== user?.id) {
    console.error("[DEBUG] ¡ALERTA! Los IDs no coinciden. No puedes cancelar lo que no creaste.");
  }

  // 3. Intento de update
  const { data, error: updateError } = await supabase
    .from('common_space_reservations')
    .update({ 
      status: 'cancelado', 
      cancellation_reason: reason 
    })
    .eq('id', id)
    .select();

  if (updateError) throw updateError;
  return data;
}