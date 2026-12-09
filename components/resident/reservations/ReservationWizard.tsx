import { useResidentContext } from "@/components/contexts/ResidentContext";
import {
  createReservation,
  fetchReservationEligibility,
  ReservationApiError,
  type BookingTypeCode,
  type ReservationEligibilityResponse,
  type SpaceBookingType,
} from "@/lib/api/reservations";
import { useStepperize } from "@/lib/stepperize";
import { supabase } from "@/lib/supabase";
import { useUser } from "@/providers/user-provider";
import {
  calculateDurationHoursFromTimes,
  formatAllowedDays,
  formatTimeRange,
  getDowFromDateStr,
  getSectionsForDate,
  isOvernight,
  normalizeDays,
  rangesOverlapSameDay,
  STUDY_THERAPY_CODE,
} from "@/utils/commonSpaceSchedule";

import dayjs from "dayjs";
import "dayjs/locale/es";
import { LinearGradient } from "expo-linear-gradient";
import {
  AlertCircle,
  Banknote,
  Check,
  ChevronLeft,
  Clock,
  MapPin,
  Sparkles,
  Timer,
  Users,
} from "lucide-react-native";
import { MotiView } from "moti";
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  ActivityIndicator,
  Dimensions,
  FlatList,
  Image,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import SoundPlayer from "react-native-sound-player";
import Toast from "react-native-toast-message";

const WINDOW_WIDTH = Dimensions.get("window").width;
const SCREEN_HORIZONTAL_PADDING = 20;
const STEP_CARD_WIDTH = WINDOW_WIDTH - SCREEN_HORIZONTAL_PADDING * 2;
const SPACE_CARD_GAP = 12;
const SPACE_CARD_SCALE = 0.85;
const SPACE_CARD_WIDTH = Math.round(STEP_CARD_WIDTH * 0.88 * SPACE_CARD_SCALE);
const SPACE_CARD_SNAP_INTERVAL = SPACE_CARD_WIDTH + SPACE_CARD_GAP;

type StepId = "space" | "department" | "availability" | "schedule";

type DepartmentOption = {
  id: string;
  label: string;
};

type CommonSpace = {
  id: string;
  name: string;
  description: string | null;
  event_price: number | null;
  image_url: string | null;
  time_block_hours: number;
  booking_block_days: number | null;
  grace_days_threshold: number | null;
  is_free_by_default: boolean | null;
  last_reservation_date?: string | null; // 📝 Added to track cooldown per card
};

type TimeSection = {
  id: string;
  name: string;
  start_time: string;
  end_time: string;
  days_of_week?: number[] | null;
  is_active?: boolean;
  sort_order: number;
};

type OccupancySlot = {
  date: string | null;
  block: "morning" | "afternoon" | null;
  time_section_id: string | null;
  start_time?: string | null;
  end_time?: string | null;
};

type DayAvailability = {
  iso: string;
  weekday: string;
  label: string;
  amTaken: boolean;
  pmTaken: boolean;
  legacyAmTaken: boolean;
  legacyPmTaken: boolean;
  takenSectionIds: string[];
  takenTimeRanges: string[];
  occupancySlots: OccupancySlot[];
  daySectionsCount: number;
  status: "available" | "partial" | "full" | "unavailable";
};

type ReservationWizardProps = {
  onExit?: () => void;
};

dayjs.locale("es");

const BLOCKS = [
  {
    id: "morning" as const,
    title: "Bloque AM",
    range: "08:00 - 14:00",
    description: "Ideal para actividades familiares o reuniones matutinas.",
    block: "morning" as const,
    gradient: ["#0D2245", "#1849B2"] as const,
  },
  {
    id: "afternoon" as const,
    title: "Bloque PM",
    range: "15:00 - 21:00",
    description: "Perfecto para celebraciones y encuentros al atardecer.",
    block: "afternoon" as const,
    gradient: ["#16315E", "#0D2245"] as const,
  },
];

const STEP_DEFINITIONS = [
  {
    id: "space" as const,
    title: "Espacio",
    description: "Elige el espacio común con el que iniciarás la reserva.",
  },
  {
    id: "department" as const,
    title: "Departamento",
    description: "Define a qué departamento quedará asociada la reserva.",
  },
  {
    id: "availability" as const,
    title: "Disponibilidad",
    description: "Selecciona el día que prefieras reservar.",
  },
  {
    id: "schedule" as const,
    title: "Horario",
    description: "Confirma el bloque horario de tu evento.",
  },
];

const STATUS_COLORS: Record<
  DayAvailability["status"],
  { background: string; text: string; label: string }
> = {
  available: { background: "rgba(24, 73, 178, 0.12)", text: "#1849B2", label: "Disponible" },
  partial: { background: "#fef3c7", text: "#92400e", label: "Parcial" },
  full: { background: "#fee2e2", text: "#b91c1c", label: "Sin cupos" },
  unavailable: { background: "#f3f4f6", text: "#6b7280", label: "Sin horario" },
};

const PLACEHOLDER_IMAGE =
  "https://images.unsplash.com/photo-1570129477492-45c003edd2be?auto=format&fit=crop&w=900&q=80";

function formatLongDate(iso: string) {
  return dayjs(iso)
    .format("dddd D [de] MMMM")
    .replace(/^./, (c) => c.toUpperCase());
}

function getBlockLabel(block: "morning" | "afternoon" | null) {
  if (!block) return "";
  return block === "morning" ? "Bloque AM" : "Bloque PM";
}

function formatTime(value: string) {
  return value.slice(0, 5);
}

function getBlockForSection(section: TimeSection): "morning" | "afternoon" {
  return Number(section.start_time.slice(0, 2)) < 12 ? "morning" : "afternoon";
}

function isSectionTakenOnDay(
  section: TimeSection,
  slots: OccupancySlot[],
): boolean {
  const sectionBlock = getBlockForSection(section);
  return slots.some((slot) => {
    if (slot.time_section_id && slot.time_section_id === section.id) {
      return true;
    }
    if (
      slot.start_time &&
      slot.end_time &&
      rangesOverlapSameDay(
        section.start_time,
        section.end_time,
        slot.start_time,
        slot.end_time,
      )
    ) {
      return true;
    }
    if (!slot.time_section_id && !slot.start_time && slot.block === sectionBlock) {
      return true;
    }
    return false;
  });
}

export default function ReservationWizard({ onExit }: ReservationWizardProps) {
  const { id: userId, communityId } = useUser();
  const { fetchReservations } = useResidentContext();

  const [loading, setLoading] = useState(true);
  const [departments, setDepartments] = useState<DepartmentOption[]>([]);
  const [spaces, setSpaces] = useState<CommonSpace[]>([]);
  const [spaceIndex, setSpaceIndex] = useState(0);
  const [selectedSpaceId, setSelectedSpaceId] = useState<string | null>(null);
  const [availability, setAvailability] = useState<DayAvailability[]>([]);
  const [timeSections, setTimeSections] = useState<TimeSection[]>([]);
  const [availabilityLoading, setAvailabilityLoading] = useState(false);
  const [availabilityError, setAvailabilityError] = useState<string | null>(
    null,
  );
  const [selectedDepartmentId, setSelectedDepartmentId] = useState<
    string | null
  >(null);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [selectedBlock, setSelectedBlock] = useState<
    "morning" | "afternoon" | null
  >(null);
  const [selectedTimeSectionId, setSelectedTimeSectionId] = useState<
    string | null
  >(null);

  const [success, setSuccess] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // 📝 Estados para Bloqueo y Cobros
  const [blockingDays, setBlockingDays] = useState<number>(0);
  const [blockingMessage, setBlockingMessage] = useState<string | null>(null);
  const [costInfo, setCostInfo] = useState<{
    cost: number;
    isGrace: boolean;
    isStudyTherapy?: boolean;
  } | null>(null);
  const [communityGraceDays, setCommunityGraceDays] = useState<number>(0);
  const [monthReservationsCount, setMonthReservationsCount] =
    useState<number>(0);
  const [studyTherapyType, setStudyTherapyType] =
    useState<SpaceBookingType | null>(null);
  const [bookingTypeCode, setBookingTypeCode] =
    useState<BookingTypeCode>("event");
  const [eligibility, setEligibility] =
    useState<ReservationEligibilityResponse | null>(null);

  const stepper = useStepperize<StepId>({
    steps: STEP_DEFINITIONS,
    initialStep: "space",
  });

  const carouselRef = useRef<FlatList<CommonSpace>>(null);

  const selectedDepartment = useMemo(
    () => departments.find((item) => item.id === selectedDepartmentId) ?? null,
    [departments, selectedDepartmentId],
  );
  const selectedSpace = useMemo(
    () => spaces.find((item) => item.id === selectedSpaceId) ?? null,
    [selectedSpaceId, spaces],
  );

  const showStudyTherapySelector = Boolean(
    selectedSpace &&
      !selectedSpace.is_free_by_default &&
      studyTherapyType?.is_active,
  );
  const isStudyTherapySelected = Boolean(
    showStudyTherapySelector && bookingTypeCode === STUDY_THERAPY_CODE,
  );
  const isStudyTherapyAllowedForSelectedDate = useMemo(() => {
    if (!isStudyTherapySelected || !selectedDate || !studyTherapyType) {
      return true;
    }
    return normalizeDays(studyTherapyType.allowed_days).includes(
      getDowFromDateStr(selectedDate),
    );
  }, [isStudyTherapySelected, selectedDate, studyTherapyType]);

  const isStudyTherapyQuotaExceeded = Boolean(
    isStudyTherapySelected && eligibility?.bookingTypeQuota?.isQuotaExceeded,
  );
  const isCooldownBlocked = Boolean(eligibility?.cooldown?.isBlocked);

  useEffect(() => {
    if (!selectedSpace) {
      setCostInfo(null);
      setBlockingMessage(null);
      return;
    }

    if (isStudyTherapySelected) {
      setCostInfo({ cost: 0, isGrace: false, isStudyTherapy: true });
      return;
    }

    if (eligibility?.pricing) {
      setCostInfo({
        cost: eligibility.pricing.costApplied,
        isGrace: eligibility.pricing.isGraceUse,
        isStudyTherapy: false,
      });
      return;
    }

    // 💰 Lógica de Costo y Gracia (fallback local)
    const price = selectedSpace.event_price || 0;
    if (selectedSpace.is_free_by_default || price === 0) {
      setCostInfo({ cost: 0, isGrace: false, isStudyTherapy: false });
    } else {
      const threshold =
        selectedSpace.grace_days_threshold ?? communityGraceDays;
      const isGraceAvailable = monthReservationsCount < threshold;
      setCostInfo({
        cost: isGraceAvailable ? 0 : price,
        isGrace: isGraceAvailable,
        isStudyTherapy: false,
      });
    }
  }, [
    selectedSpace,
    spaceIndex,
    spaces,
    monthReservationsCount,
    blockingDays,
    communityGraceDays,
    isStudyTherapySelected,
    eligibility,
  ]);
  const selectedDayInfo = useMemo(
    () => availability.find((day) => day.iso === selectedDate) ?? null,
    [availability, selectedDate],
  );

  const completedSteps = useMemo(() => {
    const done = new Set<StepId>();
    if (selectedSpace) done.add("space");
    if (selectedDepartment) done.add("department");
    if (selectedDate) done.add("availability");
    if (selectedBlock) done.add("schedule");
    return done;
  }, [selectedBlock, selectedDate, selectedDepartment, selectedSpace]);

  const stepSummaries = useMemo(
    () => ({
      space: selectedSpace?.name ?? null,
      department: selectedDepartment?.label ?? null,
      availability: selectedDate ? formatLongDate(selectedDate) : null,
      schedule:
        selectedBlock && selectedDayInfo
          ? `${getBlockLabel(selectedBlock)} · ${formatLongDate(selectedDayInfo.iso)}`
          : selectedBlock
            ? getBlockLabel(selectedBlock)
            : null,
    }),
    [
      selectedBlock,
      selectedDate,
      selectedDayInfo,
      selectedDepartment?.label,
      selectedSpace?.name,
    ],
  );

  const canNavigateToStep = useCallback(
    (target: StepId) => {
      // 🚫 Bloqueo preventivo: no permite avanzar si hay un mensaje de bloqueo activo
      if (
        blockingMessage &&
        (target === "department" ||
          target === "availability" ||
          target === "schedule")
      ) {
        return false;
      }
      const index = stepper.order.indexOf(target);
      if (index === -1) return false;
      if (index <= stepper.activeIndex) return true;
      const required = stepper.order.slice(0, index);
      return required.every((id) => completedSteps.has(id));
    },
    [blockingMessage, completedSteps, stepper.activeIndex, stepper.order],
  );

  const resetAfterSpaceChange = useCallback(() => {
    setAvailability([]);
    setTimeSections([]);
    setStudyTherapyType(null);
    setBookingTypeCode("event");
    setEligibility(null);
    setAvailabilityError(null);
    setSelectedDate(null);
    setSelectedBlock(null);
    setSelectedTimeSectionId(null);
  }, []);

  useEffect(() => {
    try {
      SoundPlayer.loadSoundFile("notification", "mp3");
    } catch (err) {
      console.warn("Error al cargar sonido de notificación", err);
    }
  }, []);

  const playNotificationSound = useCallback(() => {
    try {
      SoundPlayer.playSoundFile("notification", "mp3");
    } catch (err) {
      console.warn("No se pudo reproducir el sonido de notificación", err);
    }
  }, []);

  useEffect(() => {
    if (success) {
      playNotificationSound();
    }
  }, [success, playNotificationSound]);

  const loadAvailability = useCallback(
    async (spaceId: string, isFreeByDefault?: boolean | null) => {
      if (!communityId) return;
      setAvailabilityLoading(true);
      setAvailabilityError(null);

      try {
        const start = dayjs().startOf("day");
        const end = start.add(30, "day");

        // RPC devuelve solo los datos de ocupación y valida que el residente
        // pertenezca a la comunidad; el SELECT directo está limitado por RLS
        // a las reservas de su propio departamento.
        const [occupancyResponse, sectionsResponse, studyTherapyResponse] =
          await Promise.all([
            supabase.rpc("get_common_space_reservation_availability", {
              p_common_space_id: spaceId,
              p_community_id: communityId,
              p_from_date: start.format("YYYY-MM-DD"),
              p_to_date: end.format("YYYY-MM-DD"),
            }),
            supabase
              .from("common_space_time_sections")
              .select(
                "id, common_space_id, name, start_time, end_time, days_of_week, is_active, sort_order" as any,
              )
              .eq("common_space_id", spaceId)
              .eq("is_active", true)
              .order("sort_order", { ascending: true }),
            !isFreeByDefault
              ? supabase
                  .from("common_space_booking_types" as any)
                  .select(
                    "id, common_space_id, code, name, description, price, is_active, allowed_days, max_monthly_per_dept, applies_cooldown",
                  )
                  .eq("common_space_id", spaceId)
                  .eq("code", STUDY_THERAPY_CODE)
                  .eq("is_active", true)
                  .maybeSingle()
              : Promise.resolve({ data: null, error: null }),
          ]);

        if (occupancyResponse.error) throw occupancyResponse.error;
        if (sectionsResponse.error) throw sectionsResponse.error;

        const sections = ((sectionsResponse.data ?? []) as unknown as TimeSection[]).filter(
          (s) => s.is_active !== false,
        );
        setTimeSections(sections);
        setStudyTherapyType(
          !isFreeByDefault && !studyTherapyResponse.error
            ? ((studyTherapyResponse.data as unknown as SpaceBookingType | null) ??
                null)
            : null,
        );

        const occupancyRows = (occupancyResponse.data ?? []) as OccupancySlot[];

        const grouped = occupancyRows.reduce<
          Record<
            string,
            {
              amTaken: boolean;
              pmTaken: boolean;
              legacyAmTaken: boolean;
              legacyPmTaken: boolean;
              takenCount: number;
              takenSectionIds: string[];
              takenTimeRanges: string[];
              slots: OccupancySlot[];
            }
          >
        >((acc, item) => {
          if (!item.date) return acc;
          const dateKey = item.date.slice(0, 10);
          const existing = acc[dateKey] || {
            amTaken: false,
            pmTaken: false,
            legacyAmTaken: false,
            legacyPmTaken: false,
            takenCount: 0,
            takenSectionIds: [],
            takenTimeRanges: [],
            slots: [],
          };
          if (item.block === "morning") {
            existing.amTaken = true;
            if (!item.time_section_id) existing.legacyAmTaken = true;
          }
          if (item.block === "afternoon") {
            existing.pmTaken = true;
            if (!item.time_section_id) existing.legacyPmTaken = true;
          }
          existing.takenCount += 1;
          existing.slots.push(item);
          if (item.time_section_id) {
            existing.takenSectionIds.push(item.time_section_id);
          }
          if (item.start_time && item.end_time) {
            existing.takenTimeRanges.push(
              formatTimeRange(item.start_time, item.end_time),
            );
          }
          acc[dateKey] = existing;
          return acc;
        }, {});

        const hasConfiguredSections = sections.length > 0;
        const days: DayAvailability[] = Array.from({ length: 30 }).map(
          (_, index) => {
            const day = start.add(index, "day");
            const iso = day.format("YYYY-MM-DD");
            const info = grouped[iso] || {
              amTaken: false,
              pmTaken: false,
              legacyAmTaken: false,
              legacyPmTaken: false,
              takenCount: 0,
              takenSectionIds: [],
              takenTimeRanges: [],
              slots: [],
            };

            const daySections = hasConfiguredSections
              ? getSectionsForDate(sections, iso)
              : [];

            let status: DayAvailability["status"];
            if (hasConfiguredSections) {
              if (daySections.length === 0) {
                status = "unavailable";
              } else {
                const takenSectionsCount = daySections.filter((section) =>
                  isSectionTakenOnDay(section, info.slots),
                ).length;
                if (takenSectionsCount >= daySections.length) {
                  status = "full";
                } else if (takenSectionsCount > 0) {
                  status = "partial";
                } else {
                  status = "available";
                }
              }
            } else {
              status =
                info.amTaken && info.pmTaken
                  ? "full"
                  : info.amTaken || info.pmTaken
                    ? "partial"
                    : "available";
            }

            return {
              iso,
              weekday: day.format("ddd").replace(".", ""),
              label: day.format("D MMM").replace(".", ""),
              amTaken: info.amTaken,
              pmTaken: info.pmTaken,
              legacyAmTaken: info.legacyAmTaken,
              legacyPmTaken: info.legacyPmTaken,
              takenSectionIds: info.takenSectionIds ?? [],
              takenTimeRanges: info.takenTimeRanges ?? [],
              occupancySlots: info.slots,
              daySectionsCount: daySections.length,
              status,
            };
          },
        );

        setAvailability(days);
      } catch (error) {
        console.error("Error al cargar disponibilidad", error);
        setAvailabilityError(
          "No pudimos obtener la disponibilidad de este espacio",
        );
      } finally {
        setAvailabilityLoading(false);
      }
    },
    [communityId],
  );

  useEffect(() => {
    if (!communityId || !userId) return;
    let cancelled = false;

    const loadInitialData = async () => {
      setLoading(true);
      console.log("[ReservationWizard] Iniciando carga de datos", {
        userId,
        communityId,
      });
      try {
        const [
          departmentsResponse,
          spacesResponse,
          communityResponse,
          lastReservationResponse,
        ] = await Promise.all([
          supabase
            .from("user_departments")
            .select("department_id, can_reserve")
            .eq("user_id", userId)
            .eq("community_id", communityId)
            .eq("active", true),
          supabase
            .from("common_spaces")
            .select(
              "id, name, description, event_price, image_url, time_block_hours, status, booking_block_days, grace_days_threshold, is_free_by_default",
            )
            .eq("community_id", communityId)
            .in("status", ["activo", "habilitado"])
            .order("name", { ascending: true }),
          supabase
            .from("communities")
            .select("booking_block_days, grace_days" as any)
            .eq("id", communityId)
            .single(),
          supabase
            .from("common_space_reservations")
            .select("created_at, common_space_id")
            .eq("community_id", communityId)
            .eq("reserved_by", userId)
            .not("status", "eq", "cancelado")
            .order("created_at", { ascending: false }),
        ]);

        if (cancelled) {
          console.log(
            "[ReservationWizard] Carga cancelada antes de procesar la respuesta",
          );
          return;
        }

        console.log("[ReservationWizard] Respuesta de departamentos", {
          error: departmentsResponse.error,
          count: departmentsResponse.data?.length ?? 0,
          rows: departmentsResponse.data,
        });
        console.log("[ReservationWizard] Respuesta de common_spaces", {
          query: {
            communityId,
            statuses: ["activo", "habilitado"],
          },
          error: spacesResponse.error,
          count: spacesResponse.data?.length ?? 0,
          spaces: spacesResponse.data?.map((space) => ({
            id: space.id,
            name: space.name,
            status: space.status,
            image_url: space.image_url,
          })),
        });
        console.log("[ReservationWizard] Respuesta de comunidad", {
          error: communityResponse.error,
          data: communityResponse.data,
        });
        console.log("[ReservationWizard] Respuesta de últimas reservas", {
          error: lastReservationResponse.error,
          count: lastReservationResponse.data?.length ?? 0,
        });

        if (departmentsResponse.error) throw departmentsResponse.error;
        if (spacesResponse.error) throw spacesResponse.error;

        const departmentIds = (departmentsResponse.data || []).map(
          (row) => row.department_id,
        );
        const departmentDetailsResponse = departmentIds.length
          ? await supabase
              .from("departments")
              .select("id, number, reservations_blocked")
              .in("id", departmentIds)
          : { data: [], error: null };

        if (departmentDetailsResponse.error) {
          throw departmentDetailsResponse.error;
        }

        const departmentDetails = new Map(
          (departmentDetailsResponse.data || []).map((department) => [
            department.id,
            department,
          ]),
        );

        const {
          booking_block_days: communityCooldown = 0,
          grace_days: communityGrace = 0,
        } = (communityResponse.data as any) || {};
        setBlockingDays(communityCooldown);
        setCommunityGraceDays(communityGrace);

        const latestDates: Record<string, string> = {};
        const allRes = (lastReservationResponse.data || []) as {
          created_at: string;
          common_space_id: string;
        }[];
        allRes.forEach((res) => {
          if (
            res.common_space_id &&
            (!latestDates[res.common_space_id] ||
              dayjs(res.created_at).isAfter(
                dayjs(latestDates[res.common_space_id]),
              ))
          ) {
            latestDates[res.common_space_id] = res.created_at;
          }
        });

        // 📊 Consultar reservas del mes para cálculo de gracia
        const startOfMonth = dayjs().startOf("month").format("YYYY-MM-DD");
        const { count: monthResCount } = await supabase
          .from("common_space_reservations")
          .select("id", { count: "exact", head: true })
          .eq("community_id", communityId as string)
          .eq("reserved_by", userId as string)
          .gte("date", startOfMonth)
          .not("status", "eq", "cancelado");

        setMonthReservationsCount(monthResCount || 0);

        const departmentOptions = (departmentsResponse.data || [])
          .map((row) => {
            const department = departmentDetails.get(row.department_id);
            return {
              id: row.department_id,
              label: department?.number
                ? `Depto ${department.number}`
                : "Departamento",
              canReserve: row.can_reserve !== false,
              blocked: department?.reservations_blocked === true,
            };
          })
          .filter((item) => item.canReserve && !item.blocked)
          .map(({ id, label }) => ({ id, label }));

        const spaceOptions = (spacesResponse.data || []).map((space) => ({
          id: space.id,
          name: space.name,
          description: space.description,
          event_price: space.event_price,
          image_url: space.image_url,
          time_block_hours: space.time_block_hours || 1,
          booking_block_days: space.booking_block_days,
          grace_days_threshold: space.grace_days_threshold,
          is_free_by_default: space.is_free_by_default,
          last_reservation_date: latestDates[space.id] || null,
        })) as CommonSpace[];

        if (cancelled) return;

        console.log("[ReservationWizard] Opciones finales para renderizar", {
          departments: departmentOptions,
          spaces: spaceOptions.map((space) => ({
            id: space.id,
            name: space.name,
            status: (spacesResponse.data ?? []).find(
              (row) => row.id === space.id,
            )?.status,
            image_url: space.image_url,
          })),
        });

        setDepartments(departmentOptions);
        setSpaces(spaceOptions);
        setSpaceIndex((current) =>
          Math.min(current, Math.max(spaceOptions.length - 1, 0)),
        );
        setSelectedSpaceId((prev) =>
          prev && spaceOptions.some((space) => space.id === prev) ? prev : null,
        );
      } catch (error) {
        console.error("[ReservationWizard] Error al cargar datos iniciales", {
          error,
          userId,
          communityId,
        });
        if (!cancelled) {
          Toast.show({
            type: "error",
            text1: "No pudimos cargar los datos iniciales",
          });
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    loadInitialData();

    return () => {
      cancelled = true;
    };
  }, [communityId, userId]);

  useEffect(() => {
    if (!selectedSpaceId || !communityId || !userId) return;

    let cancelled = false;
    const fetchSpaceMonthStats = async () => {
      resetAfterSpaceChange();

      // 📊 Consultar reservas del mes para ESTE ESPACIO para cálculo de gracia
      const startOfMonth = dayjs().startOf("month").format("YYYY-MM-DD");
      const { count } = await supabase
        .from("common_space_reservations")
        .select("id", { count: "exact", head: true })
        .eq("community_id", communityId)
        .eq("reserved_by", userId)
        .eq("common_space_id", selectedSpaceId)
        .gte("date", startOfMonth)
        .not("status", "eq", "cancelado");

      if (!cancelled) {
        setMonthReservationsCount(count || 0);
        const currentSpace = spaces.find((s) => s.id === selectedSpaceId);
        loadAvailability(selectedSpaceId, currentSpace?.is_free_by_default);
      }
    };

    fetchSpaceMonthStats();
    return () => {
      cancelled = true;
    };
  }, [
    communityId,
    userId,
    selectedSpaceId,
    spaces,
    loadAvailability,
    resetAfterSpaceChange,
  ]);

  useEffect(() => {
    if (!selectedSpaceId || !selectedDepartmentId) {
      setEligibility(null);
      return;
    }

    let cancelled = false;
    const loadEligibility = async () => {
      try {
        const data = await fetchReservationEligibility({
          spaceId: selectedSpaceId,
          departmentId: selectedDepartmentId,
          bookingTypeCode,
          date: selectedDate,
        });
        if (cancelled) return;
        setEligibility(data);
        if (!data.space?.is_free_by_default) {
          const st = (data.bookingTypes || []).find(
            (bt) => bt.code === STUDY_THERAPY_CODE && bt.is_active,
          );
          if (st) {
            setStudyTherapyType(st);
          }
        } else {
          setStudyTherapyType(null);
          if (bookingTypeCode === STUDY_THERAPY_CODE) {
            setBookingTypeCode("event");
          }
        }
      } catch (err) {
        console.warn("[ReservationWizard] No se pudo consultar eligibility:", err);
      }
    };

    loadEligibility();
    return () => {
      cancelled = true;
    };
  }, [selectedSpaceId, selectedDepartmentId, bookingTypeCode, selectedDate]);

  useEffect(() => {
    if (
      departments.length === 1 &&
      selectedSpaceId &&
      !selectedDepartmentId &&
      departments[0]
    ) {
      setSelectedDepartmentId(departments[0].id);
      setSelectedDate(null);
      setSelectedBlock(null);
      setSelectedTimeSectionId(null);
      if (stepper.activeStep === "department") {
        stepper.goTo("availability");
      }
    }
  }, [departments, selectedDepartmentId, selectedSpaceId, stepper]);

  const handleSelectDepartment = (departmentId: string) => {
    if (selectedDepartmentId !== departmentId) {
      setSelectedDepartmentId(departmentId);
      setSelectedDate(null);
      setSelectedBlock(null);
      setSelectedTimeSectionId(null);
    }
    stepper.goTo("availability");
  };

  const handleMomentumScrollEnd = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      if (!spaces.length) return;
      const offset = Math.max(0, event.nativeEvent.contentOffset.x);
      const index = Math.round(offset / SPACE_CARD_SNAP_INTERVAL);
      setSpaceIndex((current) =>
        index === current
          ? current
          : Math.max(0, Math.min(index, spaces.length - 1)),
      );
    },
    [spaces.length],
  );

  const handleSelectSpace = useCallback(
    (space: CommonSpace, index: number) => {
      setSpaceIndex(index);

      // 🚫 No bloquear la selección inicial, permitir el foco
      // para que el banner explicativo se muestre.

      // 🚫 Lógica de Bloqueo (Cooldown)
      const spaceCooldown = space.booking_block_days ?? blockingDays;
      const spaceLastResDate = space.last_reservation_date;
      let isLocked = false;
      let remainingDaysCount = 0;
      if (spaceLastResDate && spaceCooldown > 0) {
        const lastCreatedDate = dayjs(spaceLastResDate);
        const nextAvailable = lastCreatedDate.add(spaceCooldown, "day");
        const diffFromToday = nextAvailable.diff(dayjs(), "day");

        if (diffFromToday > 0) {
          isLocked = true;
          remainingDaysCount = diffFromToday;
        }
      }

      if (spaceIndex !== index) {
        carouselRef.current?.scrollToIndex({ index, animated: true });
      }

      if (!isLocked) {
        setSelectedSpaceId(space.id);
        stepper.goTo("department");
      } else {
        Toast.show({
          type: "info",
          text1: "Pausa reglamentaria ⏱️",
          text2: `Debes esperar ${remainingDaysCount} ${remainingDaysCount === 1 ? "día" : "días"} más para reservar este espacio.`,
        });
      }
    },
    [blockingDays, carouselRef, spaceIndex, stepper],
  );

  const handleSelectDot = useCallback(
    (index: number) => {
      if (index < 0 || index >= spaces.length) return;
      const target = spaces[index];
      handleSelectSpace(target, index);
    },
    [handleSelectSpace, spaces],
  );

  const handleSelectDay = (day: DayAvailability) => {
    if (day.status === "unavailable") {
      Toast.show({
        type: "info",
        text1: "Sin horarios configurados para este día",
      });
      return;
    }
    if (day.status === "full") {
      Toast.show({
        type: "info",
        text1: "Este día no tiene horarios disponibles",
      });
      return;
    }
    setSelectedDate(day.iso);
    setSelectedBlock(null);
    setSelectedTimeSectionId(null);
    stepper.goTo("schedule");
  };

  const handleSelectBlock = (
    block: "morning" | "afternoon",
    timeSectionId?: string,
  ) => {
    setSelectedBlock(block);
    setSelectedTimeSectionId(timeSectionId ?? null);
  };

  const selectedTimeSection = useMemo(
    () =>
      timeSections.find((section) => section.id === selectedTimeSectionId) ??
      null,
    [selectedTimeSectionId, timeSections],
  );

  const dayTimeSections = useMemo(
    () => (selectedDate ? getSectionsForDate(timeSections, selectedDate) : []),
    [selectedDate, timeSections],
  );

  const scheduleOptions = useMemo(
    () =>
      timeSections.length > 0
        ? dayTimeSections.map((section) => ({
            id: section.id,
            title: section.name,
            range: formatTimeRange(section.start_time, section.end_time),
            description: "Horario configurado por tu comunidad.",
            block: getBlockForSection(section),
            gradient: ["#0D2245", "#1849B2"] as const,
            section,
            isOvernightSlot: isOvernight(section.start_time, section.end_time),
          }))
        : BLOCKS.map((block) => ({
            ...block,
            section: null as TimeSection | null,
            isOvernightSlot: false,
          })),
    [dayTimeSections, timeSections.length],
  );

  const handleConfirmReservation = async () => {
    if (
      !selectedDepartment ||
      !selectedSpace ||
      !selectedDate ||
      !selectedBlock ||
      !communityId ||
      !userId
    )
      return;

    if (isStudyTherapySelected && !isStudyTherapyAllowedForSelectedDate) {
      Toast.show({
        type: "error",
        text1: "Modalidad no permitida este día",
        text2: `Estudio o terapia solo está disponible: ${formatAllowedDays(studyTherapyType?.allowed_days)}`,
      });
      return;
    }

    if (isStudyTherapyQuotaExceeded) {
      Toast.show({
        type: "error",
        text1: "Tope mensual alcanzado",
        text2: "Ya utilizaste todas tus reservas de Estudio o terapia este mes.",
      });
      return;
    }

    setSubmitting(true);

    try {
      await createReservation({
        department_id: selectedDepartment.id,
        community_id: communityId,
        common_space_id: selectedSpace.id,
        date: selectedDate,
        time_section_id: selectedTimeSectionId,
        block: selectedTimeSectionId ? null : selectedBlock,
        duration_hours: selectedTimeSection
          ? calculateDurationHoursFromTimes(
              selectedTimeSection.start_time,
              selectedTimeSection.end_time,
            )
          : selectedSpace.time_block_hours || 1,
        booking_type_code: isStudyTherapySelected ? STUDY_THERAPY_CODE : "event",
      });

      Toast.show({ type: "success", text1: "Reserva creada con éxito" });
      await fetchReservations();
      setSuccess(true);
    } catch (error) {
      console.error("Error al confirmar la reserva", error);
      if (error instanceof ReservationApiError) {
        const title =
          error.status === 409
            ? "Horario no disponible"
            : error.status === 403
              ? "Reserva restringida"
              : error.status === 400
                ? "Revisa tu selección"
                : "No se pudo crear la reserva";
        Toast.show({
          type: "error",
          text1: title,
          text2: error.message,
        });
      } else {
        Toast.show({
          type: "error",
          text1: "Ocurrió un problema al crear la reserva",
        });
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleExit = useCallback(() => {
    onExit?.();
  }, [onExit]);

  const handleSuccessContinue = useCallback(async () => {
    await playNotificationSound();
    handleExit();
  }, [handleExit, playNotificationSound]);

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator color="#1849B2" size="large" />
        <Text style={styles.loadingText}>Cargando datos...</Text>
      </View>
    );
  }

  if (!departments.length || !spaces.length) {
    return (
      <View style={styles.emptyState}>
        <Text style={styles.emptyTitle}>No hay espacios disponibles</Text>
        <Text style={styles.emptySubtitle}>
          Aún no tienes departamentos habilitados o no existen espacios comunes
          configurados en tu comunidad.
        </Text>
        <Pressable style={styles.secondaryButton} onPress={handleExit}>
          <Text style={styles.secondaryButtonLabel}>Volver</Text>
        </Pressable>
      </View>
    );
  }

  if (success) {
    const blockLabel = selectedTimeSection
      ? `${selectedTimeSection.name} (${formatTimeRange(selectedTimeSection.start_time, selectedTimeSection.end_time)})`
      : getBlockLabel(selectedBlock);
    const formattedDate = selectedDayInfo
      ? formatLongDate(selectedDayInfo.iso)
      : "";
    return (
      <View style={styles.successContainer}>
        <LinearGradient
          colors={["#0D2245", "#1849B2"]}
          style={styles.successBadge}
        >
          <Check size={34} color="#fff" />
        </LinearGradient>
        <Text style={styles.successTitle}>¡Reserva confirmada!</Text>
        <Text style={styles.successMessage}>
          Tu reserva de {selectedSpace?.name} quedó agendada para{" "}
          {formattedDate} en el {blockLabel}.
        </Text>
        <Pressable
          style={styles.primaryButton}
          onPress={handleSuccessContinue}
          accessibilityRole="button"
        >
          <Text style={styles.primaryButtonLabel}>Ver mis reservas</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        bounces={false}
      >
        <View style={styles.headerRow}>
          <Pressable
            onPress={handleExit}
            style={styles.backButton}
            accessibilityRole="button"
          >
            <ChevronLeft size={20} color="#0D2245" />
            <Text style={styles.backButtonLabel}>Salir</Text>
          </Pressable>
        </View>

        <View style={styles.headerCopy}>
          <Text style={styles.headerTitle}>Nueva reserva</Text>
          <Text style={styles.headerSubtitle}>
            Sigue los pasos y agenda tu espacio común con una experiencia
            guiada.
          </Text>
        </View>

        <View style={styles.stepperWrapper}>
          <View style={styles.stepperTrackRow}>
            {STEP_DEFINITIONS.map((step, index) => {
              const status = stepper.getStatus(step.id, completedSteps);
              const canNavigate = canNavigateToStep(step.id);
              const isComplete = status === "complete";
              const isActive = status === "active";
              const trackActive = stepper.activeIndex > index;
              return (
                <React.Fragment key={`${step.id}-track`}>
                  <Pressable
                    onPress={() => (canNavigate ? stepper.goTo(step.id) : null)}
                    disabled={!canNavigate}
                    style={styles.stepperCircleButton}
                    accessibilityRole="button"
                  >
                    <View
                      style={[
                        styles.stepperCircle,
                        isActive && styles.stepperCircleActive,
                        isComplete && styles.stepperCircleComplete,
                      ]}
                    >
                      {isComplete ? (
                        <Check size={14} color="#1e1b4b" />
                      ) : (
                        <Text style={styles.stepperIndex}>{index + 1}</Text>
                      )}
                    </View>
                  </Pressable>
                  {index < STEP_DEFINITIONS.length - 1 ? (
                    <View
                      style={[
                        styles.stepperTrack,
                        trackActive && styles.stepperTrackActive,
                      ]}
                    />
                  ) : null}
                </React.Fragment>
              );
            })}
          </View>

          <View style={styles.stepperLabelsRow}>
            {STEP_DEFINITIONS.map((step) => {
              const status = stepper.getStatus(step.id, completedSteps);
              const canNavigate = canNavigateToStep(step.id);
              const summary = stepSummaries[step.id];
              const isActive = status === "active";
              const isComplete = status === "complete";
              return (
                <Pressable
                  key={`${step.id}-label`}
                  onPress={() => (canNavigate ? stepper.goTo(step.id) : null)}
                  disabled={!canNavigate}
                  style={styles.stepperLabelGroup}
                  accessibilityRole="button"
                >
                  <Text
                    style={[
                      styles.stepperLabel,
                      (isActive || isComplete) && styles.stepperLabelActive,
                    ]}
                    numberOfLines={1}
                  >
                    {step.title}
                  </Text>
                  {summary ? (
                    <Text style={styles.stepperSummary} numberOfLines={2}>
                      {summary}
                    </Text>
                  ) : (
                    <Text style={styles.stepperDescription} numberOfLines={2}>
                      {step.description}
                    </Text>
                  )}
                </Pressable>
              );
            })}
          </View>
        </View>

        {costInfo && stepper.activeIndex > 0 && (
          <MotiView
            from={{ opacity: 0, scale: 0.95, translateY: -10 }}
            animate={{ opacity: 1, scale: 1, translateY: 0 }}
            style={[
              styles.costBadgeBanner,
              costInfo.isStudyTherapy || costInfo.isGrace
                ? styles.costBadgeBannerGrace
                : styles.costBadgeBannerPaid,
            ]}
          >
            <View
              style={[
                styles.costBadgeIcon,
                costInfo.isStudyTherapy || costInfo.isGrace
                  ? styles.costBadgeIconGrace
                  : styles.costBadgeIconPaid,
              ]}
            >
              {costInfo.isStudyTherapy ? (
                <Sparkles size={20} color="#fff" />
              ) : (
                <Banknote size={20} color="#fff" />
              )}
            </View>
            <View style={styles.costBadgeTextContent}>
              <Text
                style={[
                  styles.costBadgeLabel,
                  costInfo.isStudyTherapy || costInfo.isGrace
                    ? styles.costBadgeLabelGrace
                    : styles.costBadgeLabelPaid,
                ]}
              >
                {costInfo.isStudyTherapy
                  ? "Gratis (Estudio o terapia)"
                  : costInfo.isGrace
                    ? "¡Día de gracia disponible!"
                    : costInfo.cost === 0
                      ? "Sin costo adicional"
                      : `Costo de reserva: $${Math.round(costInfo.cost).toLocaleString("es-CL")}`}
              </Text>
              <Text style={styles.costBadgeDescription}>
                {costInfo.isStudyTherapy
                  ? "Modalidad gratuita · No descuenta días de gracia de eventos."
                  : costInfo.isGrace
                    ? "Esta reserva no tendrá costo adicional para ti."
                    : costInfo.cost === 0
                      ? "Este espacio es gratuito por defecto."
                      : "El monto se cargará a tu cuenta de gastos comunes."}
              </Text>
            </View>
          </MotiView>
        )}

        {stepper.activeStep === "space" && (
          <MotiView
            key="space"
            style={[styles.stepCard, styles.spaceStepCard]}
            from={{ opacity: 0, translateY: 20 }}
            animate={{ opacity: 1, translateY: 0 }}
            transition={{ duration: 300 }}
          >
            <View style={[styles.spaceStepHeader, styles.spaceStepHeaderText]}>
              <Text style={styles.sectionTitle}>Elige el espacio común</Text>
              <Text style={styles.sectionSubtitle}>
                Desliza las tarjetas y toca una opción para continuar.
              </Text>
            </View>
            <View style={styles.spaceListWrapper}>
              <FlatList
                ref={carouselRef}
                horizontal
                data={spaces}
                keyExtractor={(item) => item.id}
                showsHorizontalScrollIndicator={false}
                decelerationRate="fast"
                snapToAlignment="start"
                snapToInterval={SPACE_CARD_SNAP_INTERVAL}
                contentContainerStyle={styles.carouselContent}
                style={styles.carouselList}
                onMomentumScrollEnd={handleMomentumScrollEnd}
                ItemSeparatorComponent={() => (
                  <View style={{ width: SPACE_CARD_GAP }} />
                )}
                getItemLayout={(_, index) => ({
                  length: SPACE_CARD_SNAP_INTERVAL,
                  offset: SPACE_CARD_SNAP_INTERVAL * index,
                  index,
                })}
                renderItem={({ item, index }) => {
                  const isSelected = selectedSpaceId === item.id;

                  const spaceCooldown = item.booking_block_days ?? blockingDays;
                  const lastResDate = item.last_reservation_date;
                  let isLocked = false;
                  let remainingDays = 0;
                  if (lastResDate && spaceCooldown > 0) {
                    const lastCreatedDate = dayjs(lastResDate);
                    const nextAvailable = lastCreatedDate.add(
                      spaceCooldown,
                      "day",
                    );
                    const diffFromToday = nextAvailable.diff(dayjs(), "day");
                    if (diffFromToday > 0) {
                      isLocked = true;
                      remainingDays = diffFromToday;
                    }
                  }

                  return (
                    <Pressable
                      onPress={() => handleSelectSpace(item, index)}
                      style={[
                        styles.spaceSlide,
                        { width: SPACE_CARD_WIDTH },
                        isSelected && styles.spaceSlideSelected,
                        isLocked && styles.spaceSlideLocked,
                      ]}
                      accessibilityRole="button"
                      accessibilityState={{
                        selected: isSelected,
                        disabled: isLocked,
                      }}
                    >
                      <Image
                        source={{ uri: item.image_url || PLACEHOLDER_IMAGE }}
                        style={[
                          styles.spaceImage,
                          isLocked && { opacity: 0.6 },
                        ]}
                      />
                      <LinearGradient
                        colors={["rgba(15,23,42,0.1)", "rgba(15,23,42,0.8)"]}
                        style={styles.spaceOverlay}
                      />
                      <View style={styles.spaceContent}>
                        <View style={styles.spaceHeader}>
                          <Text style={styles.spaceName}>{item.name}</Text>
                          {isLocked ? (
                            <View style={styles.cooldownBadge}>
                              <Clock size={12} color="#93c5fd" />
                              <Text style={styles.cooldownBadgeText}>
                                No puedes reservar: Faltan {remainingDays}{" "}
                                {remainingDays === 1 ? "día" : "días"}
                              </Text>
                            </View>
                          ) : item.description ? (
                            <Text
                              style={styles.spaceDescription}
                              numberOfLines={2}
                            >
                              {item.description}
                            </Text>
                          ) : null}
                        </View>
                        <View style={styles.spaceChipRow}>
                          <View style={styles.spaceChip}>
                            <Clock size={14} color="#EAF1FF" />
                            <Text style={styles.spaceChipText}>
                              {item.time_block_hours} h por bloque
                            </Text>
                          </View>
                          <View style={styles.spaceChip}>
                            <Timer size={14} color="#EAF1FF" />
                            <Text style={styles.spaceChipText}>
                              {isSelected && costInfo
                                ? `Costo: $${Math.round(costInfo.cost).toLocaleString("es-CL")}${costInfo.isGrace ? " (Gracia)" : ""}`
                                : item.event_price
                                  ? `$${Math.round(item.event_price).toLocaleString("es-CL")}`
                                  : "Sin costo adicional"}
                            </Text>
                          </View>
                        </View>
                      </View>
                      {isLocked && !isSelected && (
                        <View style={styles.lockedOverlay}>
                          <Clock size={32} color="rgba(255,255,255,0.6)" />
                        </View>
                      )}
                      {isSelected ? (
                        <View style={styles.spaceSelectedBadge}>
                          <Check size={14} color="#fff" />
                          <Text style={styles.spaceSelectedBadgeLabel}>
                            Seleccionado
                          </Text>
                        </View>
                      ) : null}
                    </Pressable>
                  );
                }}
              />
            </View>
            <View style={[styles.carouselDots, styles.spaceStepHeader]}>
              {spaces.map((space, index) => {
                const isActive = index === spaceIndex;
                const isChosen = selectedSpaceId === space.id;
                return (
                  <Pressable
                    key={space.id}
                    onPress={() => handleSelectDot(index)}
                    style={[
                      styles.carouselDot,
                      isActive && styles.carouselDotActive,
                      isChosen && styles.carouselDotSelected,
                    ]}
                    accessibilityRole="button"
                    accessibilityState={{ selected: isChosen }}
                  />
                );
              })}
            </View>
          </MotiView>
        )}

        {stepper.activeStep === "department" && (
          <MotiView
            key="department"
            style={styles.stepCard}
            from={{ opacity: 0, translateY: 16 }}
            animate={{ opacity: 1, translateY: 0 }}
            transition={{ duration: 300 }}
          >
            <Text style={styles.sectionTitle}>Selecciona tu departamento</Text>
            <Text style={styles.sectionSubtitle}>
              Tus reservas quedarán asociadas al departamento que elijas.
            </Text>
            <View style={styles.departmentGrid}>
              {departments.map((department) => {
                const isActive = selectedDepartment?.id === department.id;
                return (
                  <Pressable
                    key={department.id}
                    onPress={() => handleSelectDepartment(department.id)}
                    style={[
                      styles.departmentChip,
                      isActive && styles.departmentChipActive,
                    ]}
                    accessibilityRole="button"
                    accessibilityState={{ selected: isActive }}
                  >
                    <Text
                      style={[
                        styles.departmentLabel,
                        isActive && styles.departmentLabelActive,
                      ]}
                    >
                      {department.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </MotiView>
        )}

        {stepper.activeStep === "availability" && (
          <MotiView
            key="availability"
            style={styles.stepCard}
            from={{ opacity: 0, translateY: 16 }}
            animate={{ opacity: 1, translateY: 0 }}
            transition={{ duration: 300 }}
          >
            <Text style={styles.sectionTitle}>Revisa la disponibilidad</Text>
            <Text style={styles.sectionSubtitle}>
              Selecciona un día para ver los bloques disponibles.
            </Text>
            {availabilityLoading ? (
              <View style={styles.availabilityLoading}>
                <ActivityIndicator color="#1849B2" />
                <Text style={styles.loadingText}>
                  Obteniendo disponibilidad…
                </Text>
              </View>
            ) : availabilityError ? (
              <View style={styles.availabilityError}>
                <Text style={styles.availabilityErrorText}>
                  {availabilityError}
                </Text>
              </View>
            ) : (
              <FlatList
                data={availability}
                keyExtractor={(item) => item.iso}
                numColumns={2}
                columnWrapperStyle={{ gap: 12 }}
                contentContainerStyle={{ gap: 12, paddingVertical: 8 }}
                scrollEnabled={false}
                renderItem={({ item }) => {
                  const isSelected = selectedDate === item.iso;
                  const isDisabledDay =
                    item.status === "unavailable" || item.status === "full";
                  const colors = STATUS_COLORS[item.status];
                  return (
                    <Pressable
                      onPress={() => handleSelectDay(item)}
                      disabled={item.status === "unavailable"}
                      style={[
                        styles.dayCard,
                        isSelected && styles.dayCardSelected,
                        isDisabledDay && styles.dayCardDisabled,
                      ]}
                      accessibilityRole="button"
                      accessibilityState={{
                        selected: isSelected,
                        disabled: item.status === "unavailable",
                      }}
                    >
                      <Text
                        style={[
                          styles.dayWeekday,
                          isSelected && styles.dayWeekdaySelected,
                        ]}
                      >
                        {item.weekday}
                      </Text>
                      <Text
                        style={[
                          styles.dayLabel,
                          isSelected && styles.dayLabelSelected,
                        ]}
                      >
                        {item.label}
                      </Text>
                      <View
                        style={[
                          styles.dayStatusBadge,
                          { backgroundColor: colors.background },
                        ]}
                      >
                        <Text
                          style={[styles.dayStatusText, { color: colors.text }]}
                        >
                          {colors.label}
                        </Text>
                      </View>
                    </Pressable>
                  );
                }}
              />
            )}
            <View style={styles.legendRow}>
              {Object.entries(STATUS_COLORS).map(([key, value]) => (
                <View key={key} style={styles.legendItem}>
                  <View
                    style={[styles.legendDot, { backgroundColor: value.text }]}
                  />
                  <Text style={styles.legendText}>{value.label}</Text>
                </View>
              ))}
            </View>
          </MotiView>
        )}

        {stepper.activeStep === "schedule" && (
          <MotiView
            key="schedule"
            style={styles.stepCard}
            from={{ opacity: 0, translateY: 16 }}
            animate={{ opacity: 1, translateY: 0 }}
            transition={{ duration: 300 }}
          >
            <Text style={styles.sectionTitle}>Elige el horario</Text>
            <Text style={styles.sectionSubtitle}>
              Selecciona uno de los horarios configurados por tu comunidad.
            </Text>

            {showStudyTherapySelector && studyTherapyType ? (
              <View style={styles.bookingTypeSection}>
                <Text style={styles.bookingTypeLabel}>Modalidad de reserva</Text>
                <View style={styles.bookingTypeSegmentRow}>
                  <Pressable
                    onPress={() => setBookingTypeCode("event")}
                    style={[
                      styles.bookingTypeOption,
                      !isStudyTherapySelected && styles.bookingTypeOptionActive,
                    ]}
                    accessibilityRole="button"
                    accessibilityState={{ selected: !isStudyTherapySelected }}
                  >
                    <Text
                      style={[
                        styles.bookingTypeOptionTitle,
                        !isStudyTherapySelected &&
                          styles.bookingTypeOptionTitleActive,
                      ]}
                    >
                      Evento
                    </Text>
                    <Text
                      style={[
                        styles.bookingTypeOptionSub,
                        !isStudyTherapySelected &&
                          styles.bookingTypeOptionSubActive,
                      ]}
                    >
                      {selectedSpace?.event_price
                        ? `$${Math.round(selectedSpace.event_price).toLocaleString("es-CL")}`
                        : "Tarifa normal"}
                    </Text>
                  </Pressable>

                  <Pressable
                    onPress={() => setBookingTypeCode(STUDY_THERAPY_CODE)}
                    style={[
                      styles.bookingTypeOption,
                      isStudyTherapySelected &&
                        styles.bookingTypeOptionStudyActive,
                    ]}
                    accessibilityRole="button"
                    accessibilityState={{ selected: isStudyTherapySelected }}
                  >
                    <Text
                      style={[
                        styles.bookingTypeOptionTitle,
                        isStudyTherapySelected &&
                          styles.bookingTypeOptionStudyTitleActive,
                      ]}
                    >
                      {studyTherapyType.name || "Estudio o terapia"}
                    </Text>
                    <Text
                      style={[
                        styles.bookingTypeOptionSub,
                        isStudyTherapySelected &&
                          styles.bookingTypeOptionStudySubActive,
                      ]}
                    >
                      Gratis ($0)
                    </Text>
                  </Pressable>
                </View>

                {studyTherapyType.description && isStudyTherapySelected ? (
                  <Text style={styles.bookingTypeHelper}>
                    {studyTherapyType.description}
                  </Text>
                ) : null}

                {isStudyTherapySelected && !isStudyTherapyAllowedForSelectedDate ? (
                  <View style={styles.bookingTypeWarningBox}>
                    <AlertCircle size={18} color="#b45309" />
                    <View style={{ flex: 1, gap: 6 }}>
                      <Text style={styles.bookingTypeWarningText}>
                        Estudio o terapia solo está disponible:{" "}
                        {formatAllowedDays(studyTherapyType.allowed_days)}
                      </Text>
                      <Pressable
                        onPress={() => setBookingTypeCode("event")}
                        style={styles.bookingTypeSwitchBtn}
                      >
                        <Text style={styles.bookingTypeSwitchBtnText}>
                          Cambiar a Evento
                        </Text>
                      </Pressable>
                    </View>
                  </View>
                ) : null}

                {isStudyTherapyQuotaExceeded ? (
                  <View style={styles.bookingTypeWarningBox}>
                    <AlertCircle size={18} color="#b91c1c" />
                    <View style={{ flex: 1 }}>
                      <Text
                        style={[
                          styles.bookingTypeWarningText,
                          { color: "#991b1b" },
                        ]}
                      >
                        Alcanzaste el tope mensual de reservas Estudio o terapia
                        para este espacio (
                        {eligibility?.bookingTypeQuota?.usedThisMonth}/
                        {eligibility?.bookingTypeQuota?.maxMonthlyPerDept}).
                      </Text>
                    </View>
                  </View>
                ) : null}
              </View>
            ) : null}

            <View style={styles.blockGrid}>
              {scheduleOptions.map((block) => {
                const info = selectedDayInfo;
                const isConfiguredSection = timeSections.length > 0;
                const isToday = info?.iso === dayjs().format("YYYY-MM-DD");
                const endTimePart = block.section
                  ? formatTime(block.section.end_time)
                  : block.range.split("-")[1]?.trim();
                const isPastSlot = Boolean(
                  isToday &&
                    !block.isOvernightSlot &&
                    endTimePart &&
                    /^\d{2}:\d{2}$/.test(endTimePart) &&
                    dayjs(`${info?.iso} ${endTimePart}`, "YYYY-MM-DD HH:mm").isBefore(
                      dayjs(),
                    ),
                );
                const isTaken =
                  isConfiguredSection && block.section
                    ? isSectionTakenOnDay(
                        block.section,
                        info?.occupancySlots ?? [],
                      )
                    : block.id === "morning"
                      ? info?.amTaken
                      : info?.pmTaken;
                const isUnavailable = Boolean(isTaken || isPastSlot);
                const isSelected = isConfiguredSection
                  ? selectedTimeSectionId === block.id
                  : selectedBlock === block.id;
                return (
                  <Pressable
                    key={block.id}
                    style={[
                      styles.blockCard,
                      isSelected && styles.blockCardSelected,
                      isUnavailable && styles.blockCardDisabled,
                    ]}
                    onPress={() =>
                      !isUnavailable
                        ? handleSelectBlock(
                            block.block,
                            isConfiguredSection ? block.id : undefined,
                          )
                        : null
                    }
                    disabled={isUnavailable}
                  >
                    <LinearGradient
                      colors={block.gradient}
                      style={styles.blockGradient}
                    >
                      <View style={styles.blockHeader}>
                        <Clock size={16} color="#fff" />
                        <Text style={styles.blockRange}>{block.range}</Text>
                      </View>
                      {block.isOvernightSlot ? (
                        <View style={styles.overnightBadge}>
                          <Text style={styles.overnightBadgeText}>
                            Termina al día siguiente (+1d)
                          </Text>
                        </View>
                      ) : null}
                      <Text style={styles.blockTitle}>{block.title}</Text>
                      <Text style={styles.blockDescription}>
                        {block.description}
                      </Text>
                      <View style={styles.blockFooter}>
                        <Text style={styles.blockStatus}>
                          {isTaken
                            ? "No disponible"
                            : isPastSlot
                              ? "Horario finalizado"
                              : "Disponible"}
                        </Text>
                      </View>
                    </LinearGradient>
                  </Pressable>
                );
              })}
            </View>

            {selectedDepartment && selectedSpace && selectedDayInfo ? (
              <View style={styles.summaryCard}>
                <Text style={styles.summaryTitle}>Resumen de tu reserva</Text>
                <View style={styles.summaryRow}>
                  <Users size={16} color="#1849B2" />
                  <Text style={styles.summaryText}>
                    {selectedDepartment.label}
                  </Text>
                </View>
                <View style={styles.summaryRow}>
                  <MapPin size={16} color="#1849B2" />
                  <Text style={styles.summaryText}>{selectedSpace.name}</Text>
                </View>
                <View style={styles.summaryRow}>
                  <Clock size={16} color="#1849B2" />
                  <Text style={styles.summaryText}>
                    {formatLongDate(selectedDayInfo.iso)} ·{" "}
                    {selectedTimeSection
                      ? `${selectedTimeSection.name} (${formatTimeRange(selectedTimeSection.start_time, selectedTimeSection.end_time)})`
                      : getBlockLabel(selectedBlock)}
                  </Text>
                </View>
                <View style={styles.summaryPaymentSection}>
                  <Text style={styles.summaryPaymentTitle}>
                    Detalle de Pago
                  </Text>
                  {isStudyTherapySelected ? (
                    <View style={styles.studyTherapySummaryBox}>
                      <View style={styles.studyTherapyBadge}>
                        <Sparkles size={13} color="#065f46" />
                        <Text style={styles.studyTherapyBadgeText}>
                          Gratis (Estudio o terapia)
                        </Text>
                      </View>
                      <Text style={styles.summaryPaymentNote}>
                        No descuenta días de gracia de eventos.
                      </Text>
                    </View>
                  ) : (
                    <>
                      <View style={styles.summaryPaymentRow}>
                        <Text style={styles.summaryPaymentLabel}>
                          Monto a pagar
                        </Text>
                        <Text style={styles.summaryPaymentAmount}>
                          ${Math.round(costInfo?.cost || 0).toLocaleString("es-CL")}
                        </Text>
                      </View>
                      {costInfo?.isGrace && (
                        <Text style={styles.summaryPaymentNote}>
                          * Se ha aplicado un beneficio de tu comunidad.
                        </Text>
                      )}
                    </>
                  )}
                </View>
              </View>
            ) : null}

            <Pressable
              style={[
                styles.primaryButton,
                (!selectedBlock ||
                  submitting ||
                  !isStudyTherapyAllowedForSelectedDate ||
                  isStudyTherapyQuotaExceeded ||
                  isCooldownBlocked) &&
                  styles.primaryButtonDisabled,
              ]}
              onPress={handleConfirmReservation}
              disabled={
                !selectedBlock ||
                submitting ||
                !isStudyTherapyAllowedForSelectedDate ||
                isStudyTherapyQuotaExceeded ||
                isCooldownBlocked
              }
              accessibilityRole="button"
            >
              {submitting ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.primaryButtonLabel}>Confirmar reserva</Text>
              )}
            </Pressable>
          </MotiView>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: "#FAF7F2",
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingBottom: 96,
  },
  header: {
    paddingTop: 16,
    paddingBottom: 24,
  },
  headerRow: {
    paddingTop: 16,
    paddingBottom: 6,
  },
  backButton: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "rgba(13, 34, 69, 0.09)",
    gap: 6,
  },
  backButtonLabel: {
    color: "#0D2245",
    fontWeight: "700",
    fontSize: 13,
  },
  headerCopy: {
    gap: 6,
    paddingBottom: 12,
    marginTop: 4,
  },
  headerTitle: {
    fontSize: 28,
    fontWeight: "800",
    letterSpacing: -0.6,
    color: "#0D2245",
  },
  headerSubtitle: {
    color: "#5C6B82",
    fontSize: 14,
    lineHeight: 20,
  },
  stepperWrapper: {
    marginTop: 12,
    marginBottom: 12,
    borderRadius: 24,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "rgba(13, 34, 69, 0.09)",
    paddingVertical: 16,
    paddingHorizontal: 16,
  },
  stepperTrackRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  stepperCircleButton: {
    padding: 4,
  },
  stepperCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: "#F4EFE6",
    justifyContent: "center",
    alignItems: "center",
  },
  stepperCircleActive: {
    backgroundColor: "#0D2245",
    transform: [{ scale: 1.05 }],
  },
  stepperCircleComplete: {
    backgroundColor: "#1849B2",
  },
  stepperIndex: {
    color: "#0D2245",
    fontWeight: "700",
    fontSize: 14,
  },
  stepperTrack: {
    flex: 1,
    height: 2,
    borderRadius: 999,
    backgroundColor: "rgba(13, 34, 69, 0.1)",
    marginHorizontal: 8,
  },
  stepperTrackActive: {
    backgroundColor: "#1849B2",
  },
  stepperLabelsRow: {
    flexDirection: "row",
    gap: 12,
    marginTop: 18,
  },
  stepperLabelGroup: {
    flex: 1,
    alignItems: "flex-start",
    gap: 4,
  },
  stepperLabel: {
    color: "#5C6B82",
    fontWeight: "700",
    fontSize: 13,
  },
  stepperLabelActive: {
    color: "#0D2245",
  },
  stepperSummary: {
    color: "#1849B2",
    fontWeight: "700",
    fontSize: 12,
  },
  stepperDescription: {
    color: "#6b7280",
    fontSize: 11,
    lineHeight: 16,
  },
  stepCard: {
    borderRadius: 24,
    padding: 24,
    backgroundColor: "#ffffff",
    shadowColor: "rgba(124, 58, 237, 0.12)",
    shadowOpacity: 1,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 12 },
    elevation: 8,
    marginBottom: 24,
  },
  spaceStepCard: {
    paddingHorizontal: 0,
    paddingTop: 6,
    paddingBottom: 6,
  },
  spaceStepHeader: {
    paddingHorizontal: 24,
  },
  spaceStepHeaderText: {
    gap: 6,
  },
  spaceListWrapper: {
    marginTop: 24,
  },
  sectionTitle: {
    fontSize: 22,
    fontWeight: "700",
    color: "#1f2937",
  },
  sectionSubtitle: {
    marginTop: 6,
    color: "#6b7280",
    fontSize: 14,
    lineHeight: 20,
  },
  departmentGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
    marginTop: 18,
  },
  departmentChip: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#e5e7eb",
    backgroundColor: "#f9fafb",
  },
  departmentChipActive: {
    borderColor: "#0D2245",
    backgroundColor: "#EAF1FF",
  },
  departmentLabel: {
    fontWeight: "600",
    color: "#374151",
  },
  departmentLabelActive: {
    color: "#1849B2",
  },
  carouselList: {
    marginTop: 0,
  },
  carouselContent: {
    paddingHorizontal: 20, // 👈 Offset to help with peek effect
  },
  spaceSlide: {
    height: Math.round(360 * SPACE_CARD_SCALE),
    borderRadius: 20,
    overflow: "hidden",
    backgroundColor: "#1f2937",
  },
  spaceSlideSelected: {
    shadowColor: "rgba(109, 40, 217, 0.35)",
    shadowOffset: { width: 0, height: 15 },
    shadowOpacity: 1,
    shadowRadius: 27,
    elevation: 14,
  },
  spaceImage: {
    position: "absolute",
    width: "100%",
    height: "100%",
  },
  spaceOverlay: {
    position: "absolute",
    width: "100%",
    height: "100%",
  },
  spaceContent: {
    flex: 1,
    padding: 20,
    justifyContent: "flex-end",
    gap: 14,
  },
  spaceHeader: {
    gap: 5,
  },
  spaceName: {
    fontSize: 19,
    fontWeight: "700",
    color: "#ffffff",
  },
  spaceDescription: {
    fontSize: 12,
    lineHeight: 16,
    color: "rgba(255,255,255,0.85)",
  },
  spaceChipRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 7,
  },
  spaceChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: "rgba(255,255,255,0.18)",
  },
  spaceChipText: {
    color: "#f8fafc",
    fontWeight: "600",
    fontSize: 11,
  },
  spaceSelectedBadge: {
    position: "absolute",
    top: 14,
    right: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: "rgba(109,40,217,0.92)",
  },
  spaceSelectedBadgeLabel: {
    color: "#ffffff",
    fontWeight: "600",
    fontSize: 11,
  },
  spaceSlideLocked: {
    opacity: 0.9,
  },
  cooldownBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 2,
  },
  cooldownBadgeText: {
    color: "#fca5a5",
    fontSize: 12,
    fontWeight: "700",
  },
  lockedOverlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "rgba(15,23,42,0.4)",
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 24,
  },
  carouselDots: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 10,
    marginTop: 18,
    marginBottom: 12,
  },
  carouselDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: "#d1d5db",
  },
  carouselDotActive: {
    backgroundColor: "#0D2245",
  },
  carouselDotSelected: {
    backgroundColor: "#1849B2",
    transform: [{ scale: 1.2 }],
  },
  availabilityLoading: {
    marginTop: 24,
    alignItems: "center",
    gap: 12,
  },
  availabilityError: {
    marginTop: 24,
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#fecaca",
    backgroundColor: "#fef2f2",
  },
  availabilityErrorText: {
    color: "#b91c1c",
    textAlign: "center",
    fontSize: 14,
    lineHeight: 20,
  },
  dayCard: {
    flex: 1,
    paddingVertical: 16,
    borderRadius: 16,
    backgroundColor: "#f9fafb",
    borderWidth: 1,
    borderColor: "#e5e7eb",
    alignItems: "center",
    gap: 6,
  },
  dayCardSelected: {
    borderColor: "#0D2245",
    backgroundColor: "#F4EFE6",
    shadowColor: "rgba(93, 63, 211, 0.2)",
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 1,
    shadowRadius: 24,
    elevation: 6,
  },
  dayCardDisabled: {
    opacity: 0.5,
  },
  dayWeekday: {
    fontSize: 12,
    fontWeight: "600",
    color: "#6b7280",
    textTransform: "uppercase",
  },
  dayWeekdaySelected: {
    color: "#1849B2",
  },
  dayLabel: {
    fontSize: 18,
    fontWeight: "700",
    color: "#1f2937",
  },
  dayLabelSelected: {
    color: "#1849B2",
  },
  dayStatusBadge: {
    marginTop: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: "rgba(13, 34, 69, 0.09)",
  },
  dayStatusText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#1849B2",
  },
  legendRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
    marginTop: 18,
  },
  legendItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  legendDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  legendText: {
    color: "#6b7280",
    fontSize: 12,
  },
  blockGrid: {
    marginTop: 18,
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 16,
  },
  blockCard: {
    borderRadius: 20,
    overflow: "hidden",
    flexGrow: 1,
    flexShrink: 0,
    width: "48%",
  },
  blockCardSelected: {
    borderWidth: 3,
    borderColor: "#fcd34d",
  },
  blockCardDisabled: {
    opacity: 0.45,
  },
  blockGradient: {
    padding: 20,
    gap: 12,
    minHeight: 170,
  },
  blockHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  blockRange: {
    color: "#f1f5f9",
    fontWeight: "600",
    fontSize: 13,
    flexShrink: 1,
  },
  overnightBadge: {
    alignSelf: "flex-start",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: "rgba(252, 211, 77, 0.22)",
  },
  overnightBadgeText: {
    color: "#fde68a",
    fontSize: 11,
    fontWeight: "700",
  },
  bookingTypeSection: {
    marginTop: 16,
    gap: 10,
  },
  bookingTypeLabel: {
    fontSize: 13,
    fontWeight: "700",
    color: "#374151",
  },
  bookingTypeSegmentRow: {
    flexDirection: "row",
    gap: 10,
  },
  bookingTypeOption: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: "#e5e7eb",
    backgroundColor: "#f9fafb",
    alignItems: "center",
    gap: 2,
  },
  bookingTypeOptionActive: {
    borderColor: "#1849B2",
    backgroundColor: "#EAF1FF",
  },
  bookingTypeOptionStudyActive: {
    borderColor: "#10b981",
    backgroundColor: "#ecfdf5",
  },
  bookingTypeOptionTitle: {
    fontSize: 13.5,
    fontWeight: "700",
    color: "#374151",
    textAlign: "center",
  },
  bookingTypeOptionTitleActive: {
    color: "#0D2245",
  },
  bookingTypeOptionStudyTitleActive: {
    color: "#065f46",
  },
  bookingTypeOptionSub: {
    fontSize: 12,
    fontWeight: "600",
    color: "#6b7280",
  },
  bookingTypeOptionSubActive: {
    color: "#1849B2",
  },
  bookingTypeOptionStudySubActive: {
    color: "#059669",
  },
  bookingTypeHelper: {
    fontSize: 12,
    color: "#4b5563",
    lineHeight: 17,
  },
  bookingTypeWarningBox: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    padding: 12,
    borderRadius: 14,
    backgroundColor: "#fffbeb",
    borderWidth: 1,
    borderColor: "#fde68a",
  },
  bookingTypeWarningText: {
    fontSize: 12.5,
    fontWeight: "600",
    color: "#92400e",
    lineHeight: 18,
  },
  bookingTypeSwitchBtn: {
    alignSelf: "flex-start",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: "#0D2245",
  },
  bookingTypeSwitchBtnText: {
    color: "#ffffff",
    fontSize: 12,
    fontWeight: "700",
  },
  studyTherapySummaryBox: {
    gap: 6,
  },
  studyTherapyBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    alignSelf: "flex-start",
    backgroundColor: "#d1fae5",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  studyTherapyBadgeText: {
    color: "#065f46",
    fontSize: 12.5,
    fontWeight: "700",
  },
  blockTitle: {
    fontSize: 20,
    fontWeight: "700",
    color: "#ffffff",
  },
  blockDescription: {
    color: "rgba(255,255,255,0.85)",
    fontSize: 13,
    lineHeight: 18,
  },
  blockFooter: {
    alignItems: "flex-start",
  },
  blockStatus: {
    marginTop: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: "rgba(15,23,42,0.35)",
    color: "#f8fafc",
    fontWeight: "600",
    fontSize: 12,
  },
  summaryCard: {
    marginTop: 20,
    padding: 18,
    borderRadius: 18,
    backgroundColor: "#f9f5ff",
    borderWidth: 1,
    borderColor: "rgba(13, 34, 69, 0.09)",
    gap: 12,
  },
  summaryTitle: {
    fontWeight: "700",
    color: "#312e81",
    fontSize: 16,
  },
  summaryRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  summaryText: {
    color: "#1f2937",
    fontSize: 14,
    fontWeight: "600",
    flex: 1,
  },
  summaryCostRow: {
    marginTop: 4,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: "rgba(13, 34, 69, 0.09)",
  },
  costBadgeBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderRadius: 20,
    marginBottom: 20,
    borderWidth: 1.5,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 4,
  },
  costBadgeBannerGrace: {
    backgroundColor: "#ecfdf5",
    borderColor: "#10b981",
  },
  costBadgeBannerPaid: {
    backgroundColor: "#F4EFE6",
    borderColor: "#0D2245",
  },
  costBadgeIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  costBadgeIconGrace: {
    backgroundColor: "#10b981",
  },
  costBadgeIconPaid: {
    backgroundColor: "#0D2245",
  },
  costBadgeTextContent: {
    flex: 1,
    gap: 2,
  },
  costBadgeLabel: {
    fontSize: 15,
    fontWeight: "800",
  },
  costBadgeLabelGrace: {
    color: "#065f46",
  },
  costBadgeLabelPaid: {
    color: "#1849B2",
  },
  costBadgeDescription: {
    fontSize: 12,
    color: "#4b5563",
    fontWeight: "500",
  },
  summaryPaymentSection: {
    marginTop: 8,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: "rgba(13, 34, 69, 0.09)",
    gap: 8,
  },
  summaryPaymentTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: "#312e81",
    marginBottom: 4,
  },
  summaryPaymentRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  summaryPaymentLabel: {
    fontSize: 13,
    color: "#6b7280",
    fontWeight: "500",
  },
  summaryPaymentValue: {
    fontSize: 14,
    fontWeight: "700",
    color: "#1f2937",
  },
  summaryPaymentAmount: {
    fontSize: 18,
    fontWeight: "800",
    color: "#1f2937",
  },
  summaryPaymentNote: {
    fontSize: 11,
    color: "#059669",
    fontStyle: "italic",
    marginTop: 4,
  },
  primaryButton: {
    marginTop: 24,
    backgroundColor: "#FCD535",
    paddingVertical: 16,
    paddingHorizontal: 32,
    borderRadius: 999,
    alignItems: "center",
  },
  primaryButtonDisabled: {
    backgroundColor: "rgba(252, 213, 53, 0.45)",
  },
  primaryButtonLabel: {
    color: "#172033",
    fontWeight: "800",
    fontSize: 15,
  },
  secondaryButton: {
    marginTop: 24,
    paddingVertical: 14,
    paddingHorizontal: 24,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#e5e7eb",
    alignItems: "center",
  },
  secondaryButtonLabel: {
    color: "#4b5563",
    fontWeight: "600",
    fontSize: 14,
  },
  loadingContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FAF7F2",
  },
  loadingText: {
    marginTop: 12,
    color: "#6b7280",
    fontSize: 14,
  },
  emptyState: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 32,
    backgroundColor: "#ffffff",
  },
  emptyTitle: {
    fontSize: 20,
    fontWeight: "700",
    color: "#1f2937",
    textAlign: "center",
  },
  emptySubtitle: {
    marginTop: 8,
    color: "#6b7280",
    textAlign: "center",
    fontSize: 14,
    lineHeight: 20,
  },
  stepFooter: {
    backgroundColor: "#fff",
    padding: 20,
    borderTopWidth: 1,
    borderTopColor: "#f3f4f6",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  successContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#ffffff",
    paddingHorizontal: 32,
  },
  successBadge: {
    width: 80,
    height: 80,
    borderRadius: 40,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 24,
  },
  successTitle: {
    fontSize: 24,
    fontWeight: "700",
    color: "#1f2937",
    textAlign: "center",
  },
  successMessage: {
    marginTop: 12,
    color: "#4b5563",
    textAlign: "center",
    fontSize: 15,
    lineHeight: 22,
  },
});
