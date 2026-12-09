import {
  calculateDurationHoursFromTimes,
  formatTimeRange,
} from '@/utils/commonSpaceSchedule'

export type ReservationScheduleFields = {
  start_time?: string | null
  end_time?: string | null
  block?: 'morning' | 'afternoon' | null
}

export function formatTime(value: string): string {
  return value.slice(0, 5)
}

export function formatReservationSchedule(
  reservation: ReservationScheduleFields,
): string {
  if (reservation.start_time && reservation.end_time) {
    return formatTimeRange(reservation.start_time, reservation.end_time)
  }

  if (reservation.block === 'morning') return 'Mañana'
  if (reservation.block === 'afternoon') return 'Tarde'
  return 'Horario no definido'
}

export function calculateDurationHours(section: {
  start_time: string
  end_time: string
}): number {
  return calculateDurationHoursFromTimes(section.start_time, section.end_time)
}
