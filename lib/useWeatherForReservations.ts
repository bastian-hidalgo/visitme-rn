import { supabase } from '@/lib/supabase';
import { reservationDateKey } from '@/lib/reservation-date';
import type { Reservation } from '@/types/reservation';
import { useEffect, useState } from 'react';

// 🔹 Extiende con campos adicionales de clima
export type ReservationWithWeather = Reservation & {
  weather?: 'sunny' | 'rainy' | 'cloudy' | 'windy'
  weather_description?: string | null
}

export function useWeatherForReservations(
  reservations: Reservation[]
): ReservationWithWeather[] {
  const [result, setResult] = useState<ReservationWithWeather[]>([])

  useEffect(() => {
    if (!reservations?.length) {
      setResult([])
      return
    }

    const loadWeather = async () => {
      const valid = reservations.filter((r) => reservationDateKey(r.date) && r.community_id)

      if (!valid.length) {
        setResult(reservations as ReservationWithWeather[])
        return
      }

      const dates = [...new Set(valid.map((r) => reservationDateKey(r.date)))]
      const communities = [...new Set(valid.map((r) => r.community_id!))]

      const { data: forecasts, error } = await supabase
        .from('weather_forecast')
        .select('date, community_id, weather, description')
        .in('date', dates)
        .in('community_id', communities)

      if (error) {
        console.error('Error loading weather:', error)
        setResult(reservations as ReservationWithWeather[])
        return
      }

      const enriched: ReservationWithWeather[] = reservations.map((res) => {
        const date = res.date ? reservationDateKey(res.date) : null
        const match = forecasts?.find(
          (f) => f.date === date && f.community_id === res.community_id
        )

        return {
          ...res,
          weather: match?.weather as ReservationWithWeather['weather'],
          weather_description: match?.description ?? null,
        }
      })

      setResult(enriched)
    }

    loadWeather()
  }, [reservations])

  return result
}
