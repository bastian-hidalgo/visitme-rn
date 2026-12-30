import { useResidentContext } from "@/components/contexts/ResidentContext";
import { AnimatedSegmentedControl, TactilePressable, VisitmeSkeleton } from "@/components/resident/MotionPrimitives";
import { VisitmeFonts, VisitmePalette } from "@/constants/theme";
import { useVisitmeTheme } from "@/hooks/use-visitme-theme";
import { decodeBase64ToArrayBuffer } from "@/lib/base64";
import { format } from "@/lib/time";
import { supabase } from "@/lib/supabase";
import { useUser } from "@/providers/user-provider";
import type { Database } from "@/types/supabase";
import { BottomSheetBackdrop, BottomSheetModal, BottomSheetScrollView, BottomSheetTextInput } from "@gorhom/bottom-sheet";
import { randomUUID } from "expo-crypto";
import * as Haptics from "expo-haptics";
import { Image } from "expo-image";
import { useLocalSearchParams, useRouter } from "expo-router";
import { ArrowLeft, ArrowUpRight, BookOpen, ChevronRight, ImagePlus, Plus, RefreshCw, X } from "lucide-react-native";
import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Alert, AppState, Platform, StyleSheet, Text, View } from "react-native";
import ImagePicker from "react-native-image-crop-picker";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Toast from "react-native-toast-message";

type Feedback = Database["public"]["Tables"]["feedback"]["Row"];
type Unit = { department_id: string; label: string };
type PickedImage = { uri: string; base64: string; mime: string };
const PAGE_SIZE = 25;
const categories = [
  { key: "convivencia", label: "Convivencia" },
  { key: "seguridad", label: "Seguridad" },
  { key: "mantenimiento", label: "Mantenimiento" },
  { key: "aseo", label: "Aseo" },
  { key: "administracion", label: "Administración" },
  { key: "otros", label: "Otros" },
] as const;
type Category = (typeof categories)[number]["key"];
type FeedbackType = "reclamo" | "sugerencia";
const statusLabel = (status: string) => ({ pendiente: "Pendiente", en_revision: "En revisión", resuelto: "Resuelto" }[status] ?? status);
const typeLabel = (type: string) => type === "reclamo" ? "Reclamo" : "Sugerencia";
const folioLabel = (row: Feedback) => `#${String(row.folio).padStart(5, "0")}`;

// Keep the native editor in charge of IME composition. A controlled value can
// send an older JS snapshot back to Android while the keyboard is composing.
function ComplaintDescription({ message, onChangeText }: {
  message: string;
  onChangeText: (value: string) => void;
}) {
  const theme = useVisitmeTheme();
  // Freeze the initial value for this mount; reopening restores the draft,
  // but typing never feeds the updated text back into the native editor.
  const [initialMessage] = useState(message);
  const inputStyle = useMemo(() => [
    styles.input,
    { color: theme.ink, backgroundColor: theme.cardSubtle, borderColor: theme.line },
  ], [theme]);

  return (
    <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.line }]}>
      <Text style={[styles.label, { color: theme.ink }]}>Descripción</Text>
      <BottomSheetTextInput
        defaultValue={initialMessage}
        onChangeText={onChangeText}
        accessibilityLabel="Descripción de la solicitud"
        multiline
        maxLength={1000}
        autoCapitalize="sentences"
        placeholder="Describe lo ocurrido o lo que te gustaría mejorar..."
        placeholderTextColor={theme.muted}
        style={inputStyle}
      />
      <Text style={[styles.small, { color: theme.muted }]}>
        {message.length} / 1000 caracteres
      </Text>
    </View>
  );
}

function FeedbackPanel() {
  const { id, communityId } = useUser();
  return <ComplaintBook key={`${id}:${communityId}`} />;
}

function ComplaintBook() {
  const theme = useVisitmeTheme();
  const insets = useSafeAreaInsets();
  const { id, communityId, communityName } = useUser();
  const { isFeedbackPanelOpen, closePanels, selectedDepartmentId, openFeedbackPanel, unreadFeedbackCount, refreshFeedbackUpdates } = useResidentContext();
  const router = useRouter();
  const { complaintBook, complaintCommunity } = useLocalSearchParams<{ complaintBook?: string; complaintCommunity?: string }>();
  useEffect(() => {
    if (complaintBook !== "1" || !communityId) return;
    router.setParams({ complaintBook: undefined, complaintCommunity: undefined });
    if (complaintCommunity && complaintCommunity !== communityId) {
      Toast.show({ type: "info", text1: "Actualización de otra comunidad", text2: "Cambia de comunidad para consultar tu solicitud." });
      return;
    }
    openFeedbackPanel();
  }, [complaintBook, complaintCommunity, communityId, openFeedbackPanel, router]);
  const sheet = useRef<BottomSheetModal>(null);
  const snapPoints = useMemo(() => ["92%"], []);
  const [mode, setMode] = useState<"history" | "form" | "detail">("history");
  const [rows, setRows] = useState<Feedback[]>([]);
  const [units, setUnits] = useState<Unit[]>([]);
  const [unitError, setUnitError] = useState(false);
  const [reading, setReading] = useState(false);
  const [readError, setReadError] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [active, setActive] = useState<Feedback | null>(null);
  const [signedImage, setSignedImage] = useState<string | null>(null);
  const [imageError, setImageError] = useState(false);
  const [type, setType] = useState<FeedbackType>("reclamo");
  const [category, setCategory] = useState<Category>("otros");
  const [unitId, setUnitId] = useState("");
  const [message, setMessage] = useState("");
  const [photo, setPhoto] = useState<PickedImage | null>(null);
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const [hasPendingAttempt, setHasPendingAttempt] = useState(false);
  const submitting = useRef(false);
  const requestVersion = useRef(0);
  const attempt = useRef<{ id: string; path: string | null; uploaded: boolean } | null>(null);
  const alive = useRef(true);

  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const load = useCallback(async (offset = 0) => {
    if (!id || !communityId) return;
    const version = ++requestVersion.current;
    setReading(true);
    setReadError(false);
    try {
      const { data, error: queryError } = await supabase.from("feedback").select("*")
        .eq("user_id", id).eq("community_id", communityId)
        .order("has_unread_update", { ascending: false }).order("created_at", { ascending: false }).order("id", { ascending: false })
        .range(offset, offset + PAGE_SIZE);
      if (queryError) throw queryError;
      if (!alive.current || version !== requestVersion.current) return;
      const items = (data ?? []).slice(0, PAGE_SIZE);
      setRows(previous => offset ? [...previous, ...items.filter(item => !previous.some(row => row.id === item.id))] : items);
      setHasMore((data?.length ?? 0) > PAGE_SIZE);
    } catch {
      if (alive.current && version === requestVersion.current) setReadError(true);
    } finally {
      if (alive.current && version === requestVersion.current) setReading(false);
    }
  }, [communityId, id]);

  const loadUnits = useCallback(async () => {
    setUnitError(false);
    const { data, error: queryError } = await supabase.from("users_with_departments")
      .select("department_id, department_number").eq("id", id).eq("community_id", communityId);
    if (!alive.current) return;
    if (queryError) { setUnitError(true); setUnits([]); return; }
    setUnits((data ?? []).flatMap(row => row.department_id ? [{
      department_id: row.department_id, label: row.department_number ? `Unidad ${row.department_number}` : "Unidad",
    }] : []));
  }, [communityId, id]);

  useEffect(() => {
    if (isFeedbackPanelOpen) {
      sheet.current?.present();
      void load();
      void loadUnits();
    } else {
      sheet.current?.dismiss();
      ++requestVersion.current;
      setMode("history");
      setActive(null);
    }
  }, [isFeedbackPanelOpen, load, loadUnits]);

  useEffect(() => {
    if (!isFeedbackPanelOpen || mode !== "detail" || !active?.has_unread_update) return;
    let cancelled = false;
    const viewed = active;
    async function acknowledge() {
      try {
        const { data: acknowledged, error: readFailure } = await supabase.rpc("mark_feedback_update_read", {
          p_feedback_id: viewed.id, p_revision: viewed.response_revision,
        });
        if (readFailure) throw readFailure;
        if (!cancelled && acknowledged) {
          setRows(previous => previous.map(row =>
            row.id === viewed.id && row.response_revision === viewed.response_revision
              ? { ...row, resident_read_revision: viewed.response_revision, has_unread_update: false } : row));
        }
        void refreshFeedbackUpdates();
      } catch {
        // Leave the unread indicator intact if the acknowledgement failed.
      }
    }
    void acknowledge();
    return () => { cancelled = true; };
  }, [active, isFeedbackPanelOpen, mode, refreshFeedbackUpdates]);

  // Refresh the first page while the history is visible, without interrupting
  // an in-progress form, a detail view, or a user browsing older pages.
  useEffect(() => {
    if (!isFeedbackPanelOpen || mode !== "history" || reading || rows.length > PAGE_SIZE) return;
    const interval = setInterval(() => {
      if (AppState.currentState === "active") void load();
    }, 15000);
    return () => clearInterval(interval);
  }, [isFeedbackPanelOpen, mode, load, rows.length, reading]);

  useEffect(() => {
    setSignedImage(null);
    setImageError(false);
    if (!active?.image_url || mode !== "detail") return;
    let cancelled = false;
    void supabase.storage.from("feedback-images").createSignedUrl(active.image_url, 300)
      .then(({ data, error: imageFailure }) => {
        if (cancelled) return;
        if (imageFailure || !data) setImageError(true);
        else setSignedImage(data.signedUrl);
      });
    return () => { cancelled = true; };
  }, [active, mode]);

  const backdrop = useCallback((props: Parameters<typeof BottomSheetBackdrop>[0]) => (
    <BottomSheetBackdrop {...props} appearsOnIndex={0} disappearsOnIndex={-1} opacity={0.62} pressBehavior={sending ? "none" : "close"} />
  ), [sending]);

  const resetForm = () => {
    setType("reclamo"); setCategory("otros"); setMessage(""); setPhoto(null); setError("");
    attempt.current = null;
    setHasPendingAttempt(false);
  };
  const start = () => {
    setUnitId(previous => units.some(unit => unit.department_id === previous) ? previous :
      units.some(unit => unit.department_id === selectedDepartmentId) ? selectedDepartmentId : units.length === 1 ? units[0].department_id : "");
    setMode("form");
  };

  const pickImage = async () => {
    try {
      const result = await ImagePicker.openPicker({
        mediaType: "photo", includeBase64: true, compressImageQuality: 0.8,
        compressImageMaxWidth: 1600, compressImageMaxHeight: 1600,
      });
      if (!result.data || !result.mime?.startsWith("image/")) throw new Error("Invalid image");
      if (result.size > 8 * 1024 * 1024) { setError("La imagen debe pesar menos de 8 MB."); return; }
      setPhoto({ uri: result.path, base64: result.data, mime: result.mime });
      setError("");
    } catch (e) {
      if ((e as { code?: string }).code !== "E_PICKER_CANCELLED") Alert.alert("No pudimos abrir la foto", "Intenta nuevamente.");
    }
  };

  const submit = async () => {
    if (submitting.current || !id || !communityId) return;
    if (!units.some(unit => unit.department_id === unitId)) { setError("Selecciona tu unidad."); return; }
    const trimmed = message.trim();
    if (trimmed.length < 10 || trimmed.length > 1000) { setError("Escribe entre 10 y 1000 caracteres."); return; }
    submitting.current = true; setSending(true); setError("");
    try {
      if (!attempt.current) {
        attempt.current = { id: randomUUID(), path: photo ? `${id}/${randomUUID()}` : null, uploaded: false };
        setHasPendingAttempt(true);
      }
      const pending = attempt.current;
      // A retry after an ambiguous response must not create a second report.
      const { data: existing, error: lookupError } = await supabase.from("feedback").select("*").eq("id", pending.id).eq("user_id", id).eq("community_id", communityId).maybeSingle();
      if (lookupError) throw lookupError;
      let saved = existing;
      if (!saved) {
        if (photo && pending.path && !pending.uploaded) {
          const { error: uploadError } = await supabase.storage.from("feedback-images").upload(pending.path, decodeBase64ToArrayBuffer(photo.base64), { contentType: photo.mime, upsert: false });
          if (uploadError) {
            // An upload may have succeeded even if the network response was lost.
            const { data: signed, error: signError } = await supabase.storage.from("feedback-images").createSignedUrl(pending.path, 60);
            if (signError || !signed) throw uploadError;
          }
          pending.uploaded = true;
        }
        const { data, error: insertError } = await supabase.from("feedback").insert({
          id: pending.id, user_id: id, community_id: communityId, department_id: unitId,
          type, category, message: trimmed, image_url: pending.path,
        }).select("*").single();
        if (insertError) throw insertError;
        saved = data;
      }
      if (!alive.current) return;
      resetForm();
      setActive(saved); setMode("detail");
      void load();
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      Toast.show({ type: "success", text1: "Solicitud registrada", text2: folioLabel(saved) });
    } catch {
      if (!alive.current) return;
      setError("No pudimos confirmar el envío. Reintenta sin perder tu solicitud.");
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    } finally {
      submitting.current = false;
      if (alive.current) setSending(false);
    }
  };

  const discard = () => {
    const pending = attempt.current;
    if (pending?.path) void supabase.storage.from("feedback-images").remove([pending.path]);
    resetForm(); setMode("history");
    void load();
  };
  const back = () => {
    if (sending) return;
    if (mode === "form" && (message.trim() || photo || attempt.current)) {
      Alert.alert("¿Descartar solicitud?", "Se perderá el borrador. Si un envío anterior se completó, seguirá en tu historial.", [
        { text: "Continuar editando", style: "cancel" }, { text: "Descartar", style: "destructive", onPress: discard },
      ]);
    } else { setMode("history"); setActive(null); void load(); }
  };
  const ink = { color: theme.ink };
  const muted = { color: theme.muted };
  const card = { backgroundColor: theme.card, borderColor: theme.line };
  const unitLabel = (value: string) => units.find(unit => unit.department_id === value)?.label ?? "Unidad registrada";
  const chip = (label: string, selected: boolean, onPress: () => void, key: string) => (
    <TactilePressable key={key} onPress={onPress} disabled={sending || hasPendingAttempt} accessibilityRole="button" accessibilityState={{ selected }} style={[styles.chip, { backgroundColor: selected ? theme.ink : theme.card, borderColor: theme.line }]}>
      <Text style={[styles.small, { color: selected ? theme.background : theme.ink }]}>{label}</Text>
    </TactilePressable>
  );
  const status = (row: Feedback) => <View style={[styles.status, { backgroundColor: row.status === "resuelto" ? theme.badgeOkBg : theme.badgeWaitBg }]}>
    <Text style={[styles.small, { color: row.status === "resuelto" ? theme.badgeOkInk : theme.badgeWaitInk }]}>{statusLabel(row.status)}</Text>
  </View>;

  return (
    <BottomSheetModal ref={sheet} snapPoints={snapPoints} index={0} enableDynamicSizing={false}
      backdropComponent={backdrop} enablePanDownToClose={!sending} onDismiss={closePanels}
      backgroundStyle={{ backgroundColor: theme.background, borderTopLeftRadius: 32, borderTopRightRadius: 32 }}
      handleIndicatorStyle={{ width: 40, backgroundColor: theme.muted }}
      keyboardBehavior="interactive" keyboardBlurBehavior="restore">
      <BottomSheetScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.content, { paddingBottom: Math.max(insets.bottom + 28, 40) }]}>
        <View style={styles.header}>
          {mode !== "history" && <TactilePressable accessibilityLabel="Volver al historial" disabled={sending} onPress={back} style={[styles.icon, card]}><ArrowLeft size={20} color={theme.ink} /></TactilePressable>}
          <View style={{ flex: 1 }}>
            <Text style={[styles.title, ink]}>{mode === "history" ? "Libro de reclamos" : mode === "form" ? "Nueva solicitud" : "Detalle de solicitud"}</Text>
            <Text style={[styles.body, muted]}>{communityName || "Tu comunidad"}</Text>
          </View>
          <TactilePressable accessibilityLabel="Cerrar" disabled={sending} onPress={() => sheet.current?.dismiss()} style={[styles.icon, card]}><X size={20} color={theme.ink} /></TactilePressable>
        </View>

        {mode === "history" && <>
          <View style={[styles.intro, { backgroundColor: theme.hero }]}>
            <BookOpen size={27} color={VisitmePalette.yellow} />
            <Text style={[styles.sectionTitle, { color: theme.heroText }]}>Haz llegar tu voz a la comunidad</Text>
            <Text style={[styles.body, { color: theme.heroMuted }]}>Envía reclamos y sugerencias a administración y consulta su seguimiento.</Text>
            <TactilePressable accessibilityRole="button" onPress={start} style={styles.primary}><Plus size={20} color={VisitmePalette.yellowInk} /><Text style={styles.primaryText}>Nueva solicitud</Text></TactilePressable>
          </View>
          <View style={styles.row}><Text style={[styles.sectionTitle, ink]}>Mis solicitudes</Text>
            <TactilePressable accessibilityLabel="Actualizar historial" disabled={reading} onPress={() => void load()} style={[styles.icon, card]}><RefreshCw size={18} color={theme.tint} /></TactilePressable></View>
          {unreadFeedbackCount > 0 && <Text style={[styles.body, { color: theme.tint }]}>{unreadFeedbackCount === 1 ? "1 solicitud con novedades sin leer" : `${unreadFeedbackCount} solicitudes con novedades sin leer`}</Text>}
          {readError && <Text accessibilityRole="alert" style={[styles.body, { color: theme.coral }]}>No pudimos cargar el historial. Intenta actualizar.</Text>}
          {reading && rows.length === 0 && <><VisitmeSkeleton height={100} /><VisitmeSkeleton height={100} /></>}
          {!reading && !readError && !rows.length && <View style={[styles.card, card]}><Text style={[styles.label, ink]}>Aún no tienes solicitudes</Text><Text style={[styles.body, muted]}>Aquí aparecerán los reclamos y sugerencias que envíes.</Text></View>}
          {rows.map(row => <TactilePressable key={row.id} accessibilityRole="button" onPress={() => { setActive(row); setMode("detail"); }} style={[styles.card, card, row.has_unread_update && { borderColor: theme.tint }]}>
            {row.has_unread_update && <View style={styles.unreadRow}><View style={[styles.dot, { backgroundColor: theme.coral, width: 8, height: 8 }]} /><Text style={[styles.small, { color: theme.tint }]}>{row.resolution_notes ? "Respuesta sin leer" : "Estado actualizado"}</Text></View>}
            <View style={styles.row}><Text style={[styles.small, muted]}>{typeLabel(row.type)} · {folioLabel(row)}</Text>{status(row)}</View>
            <Text style={[styles.label, ink]} numberOfLines={2}>{row.message}</Text>
            <View style={styles.row}><Text style={[styles.small, muted]}>{row.created_at ? format(row.created_at, "DD MMM YYYY") : "Sin fecha"}</Text><ChevronRight size={18} color={theme.tint} /></View>
          </TactilePressable>)}
          {hasMore && <TactilePressable disabled={reading} onPress={() => void load(rows.length)} style={[styles.secondary, card]}>{reading ? <ActivityIndicator color={theme.tint} /> : <Text style={[styles.label, ink]}>Ver más solicitudes</Text>}</TactilePressable>}
        </>}

        {mode === "form" && <>
          <Text style={[styles.body, muted]}>No utilices este canal para emergencias. Contacta directamente a conserjería.</Text>
          {hasPendingAttempt ? <View style={[styles.card, card]}><Text style={[styles.label, ink]}>Solicitud pendiente de confirmación</Text><Text style={[styles.body, muted]}>{message}</Text><Text style={[styles.small, muted]}>Reintenta el envío o vuelve al historial para descartar el borrador.</Text></View> : <>
            <AnimatedSegmentedControl value={type} onChange={setType} options={[{ key: "reclamo", label: "Reclamo" }, { key: "sugerencia", label: "Sugerencia" }]} />
            <Text style={[styles.label, ink]}>Unidad</Text>
            <View style={styles.chips}>{units.map(unit => chip(unit.label, unitId === unit.department_id, () => setUnitId(unit.department_id), unit.department_id))}</View>
            {units.length === 0 && <TactilePressable onPress={() => void loadUnits()} style={[styles.secondary, card]}><Text style={[styles.body, ink]}>{unitError ? "No pudimos cargar tus unidades. Reintentar" : "No hay unidades disponibles. Volver a consultar"}</Text></TactilePressable>}
            <Text style={[styles.label, ink]}>Categoría</Text>
            <View style={styles.chips}>{categories.map(item => chip(item.label, category === item.key, () => setCategory(item.key), item.key))}</View>
            <ComplaintDescription message={message} onChangeText={setMessage} />
            {Platform.OS !== "web" && (photo ? <View style={[styles.card, card]}><Image source={{ uri: photo.uri }} style={styles.photo} contentFit="contain" /><TactilePressable onPress={() => setPhoto(null)} style={styles.secondary}><Text style={[styles.label, ink]}>Quitar imagen</Text></TactilePressable></View> :
              <TactilePressable onPress={() => void pickImage()} style={[styles.secondary, card]}><ImagePlus size={20} color={theme.tint} /><Text style={[styles.label, ink]}>Adjuntar foto (opcional)</Text></TactilePressable>)}
          </>}
          {!!error && <Text accessibilityRole="alert" style={[styles.body, { color: theme.coral }]}>{error}</Text>}
          <TactilePressable onPress={() => void submit()} disabled={sending || !unitId} style={[styles.primary, !unitId && { backgroundColor: theme.cardSubtle }]}>
            {sending ? <ActivityIndicator color={VisitmePalette.yellowInk} /> : <><Text style={[styles.primaryText, !unitId && muted]}>{hasPendingAttempt ? "Reintentar envío" : "Registrar solicitud"}</Text><ArrowUpRight size={19} color={unitId ? VisitmePalette.yellowInk : theme.muted} /></>}
          </TactilePressable>
        </>}

        {mode === "detail" && active && <>
          <View style={[styles.card, card]}>
            <View style={styles.row}><Text style={[styles.small, muted]}>{typeLabel(active.type)} · {folioLabel(active)}</Text>{status(active)}</View>
            <Text style={[styles.sectionTitle, ink]}>{categories.find(item => item.key === active.category)?.label ?? "Otros"}</Text>
            <Text style={[styles.body, muted]}>{unitLabel(active.department_id)} · {active.created_at ? format(active.created_at, "DD/MM/YYYY HH:mm") : "Sin fecha"}</Text>
            <Text selectable style={[styles.message, ink]}>{active.message}</Text>
            {active.image_url && (signedImage ? <Image source={{ uri: signedImage }} cachePolicy="none" style={styles.photo} contentFit="contain" onError={() => { setImageError(true); setSignedImage(null); }} /> : imageError ? <Text style={[styles.body, muted]}>No pudimos mostrar el adjunto.</Text> : <ActivityIndicator color={theme.tint} />)}
          </View>
          <View style={[styles.card, card]}>
            <Text style={[styles.sectionTitle, ink]}>Seguimiento</Text>
            {["pendiente", "en_revision", "resuelto"].map((step, index) => {
              const current = ["pendiente", "en_revision", "resuelto"].indexOf(active.status);
              return <View key={step} style={styles.step}><View style={[styles.dot, { backgroundColor: index <= current ? theme.tint : theme.line }]} /><Text style={[styles.label, index <= current ? ink : muted]}>{index === 0 ? "Ingresado" : statusLabel(step)}</Text></View>;
            })}
            {active.resolution_notes && <View style={[styles.response, { backgroundColor: theme.cardSubtle }]}><Text style={[styles.label, ink]}>Respuesta de administración</Text><Text selectable style={[styles.message, ink]}>{active.resolution_notes}</Text>{active.resolved_at && <Text style={[styles.small, muted]}>{format(active.resolved_at, "DD/MM/YYYY HH:mm")}</Text>}</View>}
            {!active.resolution_notes && <Text style={[styles.body, muted]}>{active.status === "resuelto" ? "No hay una respuesta registrada." : "Todavía no hay una respuesta de administración."}</Text>}
          </View>
        </>}
      </BottomSheetScrollView>
    </BottomSheetModal>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 20, paddingTop: 8, gap: 16 },
  header: { flexDirection: "row", alignItems: "center", gap: 12 },
  title: { fontFamily: VisitmeFonts.extrabold, fontSize: 23, letterSpacing: -0.6 },
  sectionTitle: { fontFamily: VisitmeFonts.extrabold, fontSize: 18, letterSpacing: -0.3 },
  label: { fontFamily: VisitmeFonts.bold, fontSize: 14 },
  body: { fontFamily: VisitmeFonts.medium, fontSize: 13, lineHeight: 19 },
  message: { fontFamily: VisitmeFonts.medium, fontSize: 15, lineHeight: 23 },
  small: { fontFamily: VisitmeFonts.semibold, fontSize: 12 },
  icon: { width: 44, height: 44, borderRadius: 24, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  intro: { padding: 20, borderRadius: 26, gap: 12 },
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  card: { padding: 16, gap: 12, borderWidth: 1, borderRadius: 22 },
  status: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 6 },
  primary: { backgroundColor: VisitmePalette.yellow, minHeight: 52, borderRadius: 999, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, paddingHorizontal: 12 },
  primaryText: { color: VisitmePalette.yellowInk, fontFamily: VisitmeFonts.extrabold, fontSize: 15 },
  secondary: { minHeight: 48, borderWidth: 1, borderRadius: 18, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, paddingHorizontal: 12 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: { minHeight: 44, paddingHorizontal: 13, borderRadius: 22, borderWidth: 1, justifyContent: "center" },
  input: { minHeight: 125, borderWidth: 1, borderRadius: 16, padding: 14, textAlignVertical: "top", fontFamily: VisitmeFonts.medium, fontSize: 15 },
  photo: { width: "100%", height: 240, borderRadius: 14 },
  step: { flexDirection: "row", gap: 12, alignItems: "center", minHeight: 28 },
  dot: { width: 12, height: 12, borderRadius: 6 },
  response: { borderRadius: 16, padding: 14, gap: 8 },
  unreadRow: { flexDirection: "row", alignItems: "center", gap: 7 },
});

export default memo(FeedbackPanel);
