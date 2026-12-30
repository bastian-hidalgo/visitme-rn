import dayjs from "dayjs";
import "dayjs/locale/es";
import utc from "dayjs/plugin/utc";

dayjs.extend(utc);

/**
 * common_space_reservations.date represents a calendar day, stored at UTC
 * midnight for compatibility. It is not the instant the reservation starts.
 * Preserve that day even when the device or Santiago is behind UTC.
 */
export function reservationDateKey(value: string | null | undefined): string {
  const key = value?.match(/^(\d{4}-\d{2}-\d{2})(?:$|[T ])/i)?.[1];
  if (!key) return "";
  const date = dayjs.utc(key);
  return date.isValid() && date.format("YYYY-MM-DD") === key ? key : "";
}

export function formatReservationDate(
  value: string | null | undefined,
  pattern = "DD/MM/YYYY",
): string {
  const key = reservationDateKey(value);
  return key ? dayjs.utc(key).locale("es").format(pattern) : "";
}

/** The current calendar day in the community's timezone, not the phone's. */
export function reservationTodayKey(
  instant: Date = new Date(),
  timeZone = "America/Santiago",
): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(instant);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find(item => item.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}

export function reservationDayLabel(value: string | null | undefined, today: string): string {
  const key = reservationDateKey(value);
  if (!key) return "";
  return key === today ? "Hoy" : formatReservationDate(key, "D MMM");
}
