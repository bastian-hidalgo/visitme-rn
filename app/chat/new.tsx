import {
  SmoothReveal,
  TactilePressable,
  VisitmeSkeleton,
} from "@/components/resident/MotionPrimitives";
import { VisitmeFonts, VisitmePalette } from "@/constants/theme";
import { useVisitmeTheme } from "@/hooks/use-visitme-theme";
import { chatApi } from "@/lib/chat/api";
import { supabase } from "@/lib/supabase";
import { useSupabaseAuth } from "@/providers/supabase-auth-provider";
import { useUser } from "@/providers/user-provider";
import type { CommunityMembershipRow } from "@/types/communities";
import * as Crypto from "expo-crypto";
import * as Haptics from "expo-haptics";
import { useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { ArrowUpRight, Check, ChevronLeft } from "lucide-react-native";
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

type CommunityOption = {
  id: string;
  name: string;
  slug: string;
};

const categories = [
  { value: "consulta_general", label: "Consulta general" },
  { value: "reservas", label: "Reservas" },
  { value: "mantencion", label: "Mantención" },
  { value: "administracion", label: "Administración" },
];

export default function NewChatScreen() {
  const router = useRouter();
  const theme = useVisitmeTheme();
  const insets = useSafeAreaInsets();
  const { session, isLoading: authLoading } = useSupabaseAuth();
  const { communityId: activeCommunityId, communityName: activeCommunityName } =
    useUser();
  const [communities, setCommunities] = useState<CommunityOption[]>([]);
  const [communityId, setCommunityId] = useState<string | null>(
    activeCommunityId || null,
  );
  const [communitiesLoading, setCommunitiesLoading] = useState(true);
  const [category, setCategory] = useState(categories[0].value);
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const clientMessageIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (authLoading || !session?.user.id) return;

    let active = true;
    const loadCommunities = async () => {
      setCommunitiesLoading(true);
      try {
        const { data, error: membershipsError } = await supabase
          .from("user_communities")
          .select("community:community_id(id, slug, name)")
          .eq("user_id", session.user.id)
          .returns<CommunityMembershipRow[]>();

        if (membershipsError) throw membershipsError;

        const options = (data ?? [])
          .map((entry) => entry.community)
          .filter(
            (
              community,
            ): community is {
              id: string;
              slug: string;
              name: string | null;
            } => Boolean(community?.id && community.slug),
          )
          .map((community) => ({
            id: community.id,
            slug: community.slug,
            name: community.name?.trim() || community.slug,
          }));

        if (!active) return;
        setCommunities(options);
        setCommunityId((current) => {
          if (current && options.some((option) => option.id === current)) {
            return current;
          }
          if (
            activeCommunityId &&
            options.some((option) => option.id === activeCommunityId)
          ) {
            return activeCommunityId;
          }
          return options.length === 1 ? options[0].id : null;
        });
      } catch (loadError) {
        console.error("[NewChat] Failed to load communities", loadError);
        if (active) setError("No pudimos cargar tus comunidades.");
      } finally {
        if (active) setCommunitiesLoading(false);
      }
    };

    void loadCommunities();
    return () => {
      active = false;
    };
  }, [activeCommunityId, authLoading, session?.user.id]);

  const selectedCommunity = useMemo(
    () => communities.find((community) => community.id === communityId),
    [communities, communityId],
  );

  const submit = async () => {
    if (!communityId) {
      setError("Selecciona la comunidad a la que quieres escribir.");
      return;
    }
    if (!body.trim()) {
      setError("Escribe el mensaje inicial.");
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      const conversation = await chatApi.createConversation({
        community_id: communityId,
        category,
        priority: "normal",
        subject: subject.trim() || undefined,
        body: body.trim(),
        client_message_id:
          clientMessageIdRef.current ??
          (clientMessageIdRef.current = Crypto.randomUUID()),
      });
      clientMessageIdRef.current = null;
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      router.replace({
        pathname: "/chat/[id]" as never,
        params: { id: conversation.id },
      });
    } catch (cause) {
      const chatError = cause as {
        status?: number;
        code?: string;
        message?: string;
      };
      const message =
        chatError.status === 403 || chatError.code === "COMMUNITY_ACCESS_DENIED"
          ? "No tienes acceso a esta comunidad."
          : chatError.status === 404
            ? "La comunidad seleccionada no existe."
            : chatError.status === 422
              ? "No tienes un departamento activo en esta comunidad."
              : chatError.status === 400
                ? "Revisa la comunidad y el mensaje antes de continuar."
                : chatError.message || "No se pudo crear la conversación.";
      setError(message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={[styles.root, { backgroundColor: theme.background }]}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <StatusBar style={theme.mode === "dark" ? "light" : "dark"} />

      {/* Header */}
      <View style={[styles.header, { paddingTop: insets.top + 10 }]}>
        <Pressable
          onPress={() => router.back()}
          accessibilityLabel="Volver"
          hitSlop={10}
          style={[
            styles.backBtn,
            { backgroundColor: theme.card, borderColor: theme.line },
          ]}
        >
          <ChevronLeft size={20} color={theme.ink} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={[styles.title, { color: theme.ink }]}>
            Nueva consulta
          </Text>
          <Text style={[styles.subtitle, { color: theme.muted }]}>
            {selectedCommunity?.name || activeCommunityName || "Conserjería"}
          </Text>
        </View>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          styles.content,
          { paddingBottom: Math.max(insets.bottom + 110, 130) },
        ]}
      >
        {communitiesLoading ? (
          <View style={{ gap: 14 }}>
            <VisitmeSkeleton height={48} borderRadius={16} />
            <VisitmeSkeleton height={220} borderRadius={24} />
          </View>
        ) : (
          <>
            {communities.length > 1 && (
              <SmoothReveal delay={20} distance={10}>
                <Text style={[styles.sectionLabel, { color: theme.muted }]}>
                  Comunidad
                </Text>
                <View style={styles.chipWrap}>
                  {communities.map((c) => {
                    const active = c.id === communityId;
                    return (
                      <Pressable
                        key={c.id}
                        onPress={() => {
                          void Haptics.selectionAsync();
                          setCommunityId(c.id);
                        }}
                        style={[
                          styles.chip,
                          {
                            backgroundColor: active
                              ? VisitmePalette.navy
                              : theme.card,
                            borderColor: active
                              ? VisitmePalette.navy
                              : theme.line,
                          },
                        ]}
                      >
                        {active && <Check size={14} color="#FFFFFF" />}
                        <Text
                          style={[
                            styles.chipText,
                            { color: active ? "#FFFFFF" : theme.ink },
                          ]}
                        >
                          {c.name}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </SmoothReveal>
            )}

            <SmoothReveal delay={50} distance={10}>
              <Text style={[styles.sectionLabel, { color: theme.muted }]}>
                Categoría
              </Text>
              <View style={styles.chipWrap}>
                {categories.map((item) => {
                  const active = category === item.value;
                  return (
                    <Pressable
                      key={item.value}
                      onPress={() => {
                        void Haptics.selectionAsync();
                        setCategory(item.value);
                      }}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: active
                            ? VisitmePalette.navy
                            : theme.card,
                          borderColor: active
                            ? VisitmePalette.navy
                            : theme.line,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          { color: active ? "#FFFFFF" : theme.ink },
                        ]}
                      >
                        {item.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </SmoothReveal>

            <SmoothReveal delay={95} distance={12}>
              <View
                style={[
                  styles.card,
                  { backgroundColor: theme.card, borderColor: theme.line },
                ]}
              >
                <View style={styles.field}>
                  <Text style={[styles.label, { color: theme.ink }]}>
                    Asunto{" "}
                    <Text style={{ color: theme.muted, fontWeight: "400" }}>
                      (opcional)
                    </Text>
                  </Text>
                  <TextInput
                    value={subject}
                    onChangeText={setSubject}
                    placeholder="Ej. Consulta sobre visitas"
                    placeholderTextColor={theme.muted}
                    maxLength={120}
                    style={[
                      styles.input,
                      {
                        backgroundColor: theme.cardSubtle,
                        borderColor: theme.line,
                        color: theme.ink,
                      },
                    ]}
                  />
                </View>

                <View style={styles.field}>
                  <Text style={[styles.label, { color: theme.ink }]}>
                    Mensaje
                  </Text>
                  <TextInput
                    value={body}
                    onChangeText={setBody}
                    placeholder="Cuéntanos en qué podemos ayudarte..."
                    placeholderTextColor={theme.muted}
                    multiline
                    textAlignVertical="top"
                    maxLength={4000}
                    style={[
                      styles.input,
                      styles.textarea,
                      {
                        backgroundColor: theme.cardSubtle,
                        borderColor: theme.line,
                        color: theme.ink,
                      },
                    ]}
                  />
                </View>

                {error && <Text style={styles.error}>{error}</Text>}
              </View>
            </SmoothReveal>
          </>
        )}
      </ScrollView>

      <View
        style={[
          styles.stickyFooter,
          {
            backgroundColor: theme.background,
            borderTopColor: theme.line,
            paddingBottom: Math.max(insets.bottom + 12, 20),
          },
        ]}
      >
        <TactilePressable
          disabled={submitting || communitiesLoading || !communityId}
          onPress={() => void submit()}
          style={[
            styles.submitBtn,
            (submitting || communitiesLoading || !communityId) && {
              opacity: 0.45,
            },
          ]}
        >
          {submitting ? (
            <ActivityIndicator color={VisitmePalette.yellowInk} />
          ) : (
            <>
              <Text style={styles.submitText}>Enviar consulta</Text>
              <ArrowUpRight
                size={17}
                color={VisitmePalette.yellowInk}
                strokeWidth={2.5}
              />
            </>
          )}
        </TactilePressable>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 18,
    paddingBottom: 14,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 99,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  title: {
    fontFamily: VisitmeFonts.extrabold,
    fontSize: 24,
    letterSpacing: -0.6,
  },
  subtitle: {
    fontFamily: VisitmeFonts.medium,
    fontSize: 13,
    marginTop: 1,
  },
  content: {
    paddingHorizontal: 18,
    gap: 16,
  },
  sectionLabel: {
    fontFamily: VisitmeFonts.bold,
    fontSize: 12.5,
    marginBottom: 8,
    paddingLeft: 4,
  },
  chipWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  chipText: {
    fontFamily: VisitmeFonts.bold,
    fontSize: 13,
  },
  card: {
    borderRadius: 24,
    borderWidth: 1,
    padding: 18,
    gap: 16,
  },
  field: { gap: 7 },
  label: {
    fontFamily: VisitmeFonts.bold,
    fontSize: 13.5,
  },
  input: {
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 13,
    fontFamily: VisitmeFonts.medium,
    fontSize: 15,
  },
  textarea: {
    height: 150,
  },
  error: {
    fontFamily: VisitmeFonts.bold,
    fontSize: 13,
    color: VisitmePalette.danger,
  },
  stickyFooter: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 18,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  submitBtn: {
    backgroundColor: VisitmePalette.yellow,
    minHeight: 52,
    borderRadius: 999,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
  },
  submitText: {
    fontFamily: VisitmeFonts.extrabold,
    fontSize: 15,
    color: VisitmePalette.yellowInk,
  },
});
