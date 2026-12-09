export const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6];
export const STUDY_THERAPY_CODE = "study_therapy";

const DAY_LABELS: Record<number, string> = {
  0: "Dom",
  1: "Lun",
  2: "Mar",
  3: "Mié",
  4: "Jue",
  5: "Vie",
  6: "Sáb",
};

export function timeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.slice(0, 5).split(":").map(Number);
  return h * 60 + m;
}

export function isOvernight(start: string, end: string): boolean {
  return timeToMinutes(end) <= timeToMinutes(start);
}

export function normalizeDays(days?: number[] | null): number[] {
  if (!days || days.length === 0) return ALL_DAYS;
  return Array.from(new Set(days)).sort((a, b) => a - b);
}

/** Obtiene el día de la semana (0..6) de un string 'YYYY-MM-DD' sin drift de timezone */
export function getDowFromDateStr(dateStr: string): number {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

export function getSectionsForDate<
  T extends { days_of_week?: number[] | null; is_active?: boolean },
>(sections: T[], dateStr: string): T[] {
  const dow = getDowFromDateStr(dateStr);
  return sections.filter(
    (s) => s.is_active !== false && normalizeDays(s.days_of_week).includes(dow),
  );
}

export function rangesOverlapSameDay(
  aStart: string,
  aEnd: string,
  bStart: string,
  bEnd: string,
): boolean {
  const s1 = timeToMinutes(aStart);
  let e1 = timeToMinutes(aEnd);
  if (e1 <= s1) e1 += 1440;

  const s2 = timeToMinutes(bStart);
  let e2 = timeToMinutes(bEnd);
  if (e2 <= s2) e2 += 1440;

  return Math.max(s1, s2) < Math.min(e1, e2);
}

export function formatTimeRange(start: string, end: string): string {
  return `${start.slice(0, 5)} – ${end.slice(0, 5)}${isOvernight(start, end) ? " (+1d)" : ""}`;
}

export function formatAllowedDays(days?: number[] | null): string {
  const norm = normalizeDays(days);
  if (norm.length === 7) return "Todos los días";
  const key = norm.join(",");
  if (key === "0,1,2,3,4") return "Dom–Jue";
  if (key === "1,2,3,4,5") return "Lun–Vie";
  if (key === "5,6") return "Vie–Sáb";
  if (key === "0,6") return "Sáb–Dom";
  return norm.map((d) => DAY_LABELS[d]).join(", ");
}

export function calculateDurationHoursFromTimes(
  start: string,
  end: string,
): number {
  const s = timeToMinutes(start);
  let e = timeToMinutes(end);
  if (e <= s) e += 1440;
  return (e - s) / 60;
}
