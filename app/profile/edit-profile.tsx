import {
  SmoothReveal,
  TactilePressable,
  VisitmeSkeleton,
} from "@/components/resident/MotionPrimitives";
import { VisitmeFonts, VisitmePalette } from "@/constants/theme";
import { useVisitmeTheme } from "@/hooks/use-visitme-theme";
import { useEditProfile } from "@/hooks/useEditProfile";
import { dayjs, formatDate } from "@/lib/time";
import DateTimePicker, {
  type DateTimePickerEvent,
} from "@react-native-community/datetimepicker";
import * as Haptics from "expo-haptics";
import { Image } from "expo-image";
import { Stack, useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import {
  Bell,
  Calendar,
  Camera,
  ChevronLeft,
  ChevronRight,
  Mail,
  Phone,
  User as UserIcon,
} from "lucide-react-native";
import React, { useMemo } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

export default function EditProfileScreen() {
  const router = useRouter();
  const theme = useVisitmeTheme();
  const insets = useSafeAreaInsets();
  const {
    initializing,
    saving,
    showDatePicker,
    openDatePicker,
    closeDatePicker,
    handleBirthdayChange,
    clearBirthday,
    name,
    setName,
    phone,
    setPhone,
    email,
    birthday,
    acceptsNotifications,
    toggleNotifications,
    avatarPreview,
    pickAvatar,
    handleSave,
  } = useEditProfile();

  const datePickerValue = useMemo(() => {
    if (birthday) return dayjs(birthday).toDate();
    return dayjs().subtract(18, "year").toDate();
  }, [birthday]);

  const handleSelectBirthday = (
    event: DateTimePickerEvent,
    selected?: Date,
  ) => {
    if (Platform.OS === "android") {
      if (event.type === "set" && selected) handleBirthdayChange(selected);
      closeDatePicker();
    } else if (selected) {
      handleBirthdayChange(selected);
    }
  };

  const onSave = async () => {
    const success = await handleSave();
    if (success) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      router.back();
    }
  };

  return (
    <KeyboardAvoidingView
      style={[styles.root, { backgroundColor: theme.background }]}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <Stack.Screen options={{ headerShown: false }} />
      <StatusBar style="light" translucent />

      {/* Deep Navy Avatar Hero */}
      <View style={[styles.hero, { paddingTop: insets.top + 12 }]}>
        <View style={styles.heroTop}>
          <Pressable
            onPress={() => router.back()}
            accessibilityLabel="Volver"
            hitSlop={10}
            style={styles.heroBack}
          >
            <ChevronLeft size={20} color="#FFFFFF" />
          </Pressable>
          <Text style={styles.heroNavTitle}>Editar perfil</Text>
          <View style={{ width: 38 }} />
        </View>

        <View style={styles.avatarSection}>
          <View style={styles.avatarWrap}>
            <Image
              source={
                avatarPreview
                  ? { uri: avatarPreview }
                  : require("@/assets/img/avatar.webp")
              }
              style={styles.avatar}
              contentFit="cover"
            />
            <TactilePressable onPress={pickAvatar} style={styles.cameraBtn}>
              <Camera size={16} color={VisitmePalette.yellowInk} />
            </TactilePressable>
          </View>
          <Text style={styles.heroSub}>Actualiza tu información personal</Text>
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
        {initializing ? (
          <View style={{ gap: 14 }}>
            <VisitmeSkeleton height={240} borderRadius={24} />
            <VisitmeSkeleton height={86} borderRadius={24} />
          </View>
        ) : (
          <>
            <SmoothReveal delay={35} distance={12}>
              <View
                style={[
                  styles.card,
                  { backgroundColor: theme.card, borderColor: theme.line },
                ]}
              >
                <Text style={[styles.cardTitle, { color: theme.ink }]}>
                  Información personal
                </Text>

                {/* Name */}
                <View
                  style={[
                    styles.fieldRow,
                    {
                      borderBottomWidth: StyleSheet.hairlineWidth,
                      borderBottomColor: theme.line,
                    },
                  ]}
                >
                  <View
                    style={[
                      styles.fieldIcon,
                      { backgroundColor: theme.cardSubtle },
                    ]}
                  >
                    <UserIcon size={17} color={theme.tint} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.fieldLabel, { color: theme.muted }]}>
                      Tu nombre
                    </Text>
                    <TextInput
                      value={name}
                      onChangeText={setName}
                      placeholder="Ingresa tu nombre"
                      placeholderTextColor={theme.muted}
                      style={[styles.input, { color: theme.ink }]}
                    />
                  </View>
                </View>

                {/* Phone */}
                <View
                  style={[
                    styles.fieldRow,
                    {
                      borderBottomWidth: StyleSheet.hairlineWidth,
                      borderBottomColor: theme.line,
                    },
                  ]}
                >
                  <View
                    style={[
                      styles.fieldIcon,
                      { backgroundColor: theme.cardSubtle },
                    ]}
                  >
                    <Phone size={17} color={theme.tint} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.fieldLabel, { color: theme.muted }]}>
                      Teléfono
                    </Text>
                    <TextInput
                      value={phone}
                      onChangeText={setPhone}
                      placeholder="+56 9 1234 5678"
                      placeholderTextColor={theme.muted}
                      keyboardType="phone-pad"
                      style={[styles.input, { color: theme.ink }]}
                    />
                  </View>
                </View>

                {/* Birthday */}
                <Pressable
                  onPress={() => {
                    void Haptics.selectionAsync();
                    openDatePicker();
                  }}
                  style={[
                    styles.fieldRow,
                    {
                      borderBottomWidth: StyleSheet.hairlineWidth,
                      borderBottomColor: theme.line,
                    },
                  ]}
                >
                  <View
                    style={[
                      styles.fieldIcon,
                      { backgroundColor: theme.cardSubtle },
                    ]}
                  >
                    <Calendar size={17} color={theme.tint} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.fieldLabel, { color: theme.muted }]}>
                      Cumpleaños
                    </Text>
                    <Text style={[styles.fieldValue, { color: theme.ink }]}>
                      {birthday
                        ? formatDate(birthday)
                        : "Añadir fecha de cumpleaños"}
                    </Text>
                  </View>
                  <ChevronRight size={17} color={theme.muted} />
                </Pressable>

                {showDatePicker && (
                  <View style={styles.pickerWrap}>
                    <DateTimePicker
                      value={datePickerValue}
                      mode="date"
                      display={Platform.OS === "ios" ? "spinner" : "default"}
                      maximumDate={new Date()}
                      onChange={handleSelectBirthday}
                    />
                    {Platform.OS === "ios" && (
                      <View style={styles.pickerActions}>
                        {birthday && (
                          <Pressable onPress={clearBirthday}>
                            <Text style={styles.clearText}>Limpiar</Text>
                          </Pressable>
                        )}
                        <Pressable onPress={closeDatePicker}>
                          <Text
                            style={[styles.doneText, { color: theme.tint }]}
                          >
                            Listo
                          </Text>
                        </Pressable>
                      </View>
                    )}
                  </View>
                )}

                {/* Email */}
                <View style={styles.fieldRow}>
                  <View
                    style={[
                      styles.fieldIcon,
                      { backgroundColor: theme.cardSubtle },
                    ]}
                  >
                    <Mail size={17} color={theme.tint} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.fieldLabel, { color: theme.muted }]}>
                      Correo electrónico
                    </Text>
                    <Text
                      numberOfLines={1}
                      style={[styles.fieldValue, { color: theme.muted }]}
                    >
                      {email}
                    </Text>
                  </View>
                </View>
              </View>
            </SmoothReveal>

            {/* Preferences */}
            <SmoothReveal delay={85} distance={12}>
              <View
                style={[
                  styles.card,
                  { backgroundColor: theme.card, borderColor: theme.line },
                ]}
              >
                <View style={styles.fieldRow}>
                  <View
                    style={[
                      styles.fieldIcon,
                      { backgroundColor: theme.cardSubtle },
                    ]}
                  >
                    <Bell size={17} color={theme.tint} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.switchTitle, { color: theme.ink }]}>
                      Recibir notificaciones
                    </Text>
                    <Text style={[styles.switchSub, { color: theme.muted }]}>
                      Encomiendas, visitas y avisos de tu edificio
                    </Text>
                  </View>
                  <Switch
                    value={acceptsNotifications}
                    onValueChange={(v) => {
                      void Haptics.selectionAsync();
                      toggleNotifications(v);
                    }}
                    trackColor={{
                      true: VisitmePalette.cobalt,
                      false: "rgba(100,116,139,0.28)",
                    }}
                    thumbColor="#FFFFFF"
                  />
                </View>
              </View>
            </SmoothReveal>
          </>
        )}
      </ScrollView>

      {!initializing && (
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
            onPress={onSave}
            disabled={saving}
            style={[styles.saveBtn, saving && { opacity: 0.55 }]}
          >
            {saving ? (
              <ActivityIndicator color={VisitmePalette.yellowInk} />
            ) : (
              <Text style={styles.saveBtnText}>Guardar cambios</Text>
            )}
          </TactilePressable>
        </View>
      )}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  hero: {
    backgroundColor: VisitmePalette.navy,
    paddingHorizontal: 20,
    paddingBottom: 24,
    borderBottomLeftRadius: 30,
    borderBottomRightRadius: 30,
  },
  heroTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 16,
  },
  heroBack: {
    width: 38,
    height: 38,
    borderRadius: 99,
    backgroundColor: "rgba(255,255,255,0.12)",
    alignItems: "center",
    justifyContent: "center",
  },
  heroNavTitle: {
    fontFamily: VisitmeFonts.extrabold,
    fontSize: 17,
    color: "#FFFFFF",
  },
  avatarSection: {
    alignItems: "center",
    gap: 10,
  },
  avatarWrap: {
    position: "relative",
  },
  avatar: {
    width: 90,
    height: 90,
    borderRadius: 45,
    borderWidth: 3,
    borderColor: "rgba(255,255,255,0.28)",
  },
  cameraBtn: {
    position: "absolute",
    right: -2,
    bottom: -2,
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: VisitmePalette.yellow,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: VisitmePalette.navy,
  },
  heroSub: {
    fontFamily: VisitmeFonts.medium,
    fontSize: 13,
    color: "#93B2E1",
  },
  content: {
    padding: 18,
    gap: 15,
  },
  card: {
    borderRadius: 24,
    borderWidth: 1,
    overflow: "hidden",
  },
  cardTitle: {
    fontFamily: VisitmeFonts.extrabold,
    fontSize: 14,
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 6,
  },
  fieldRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 13,
  },
  fieldIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  fieldLabel: {
    fontFamily: VisitmeFonts.semibold,
    fontSize: 11.5,
  },
  input: {
    fontFamily: VisitmeFonts.bold,
    fontSize: 15,
    paddingVertical: 2,
  },
  fieldValue: {
    fontFamily: VisitmeFonts.bold,
    fontSize: 14.5,
    marginTop: 2,
  },
  pickerWrap: {
    paddingHorizontal: 12,
    paddingBottom: 10,
  },
  pickerActions: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: 18,
    paddingHorizontal: 10,
    paddingTop: 4,
  },
  clearText: {
    fontFamily: VisitmeFonts.bold,
    fontSize: 13.5,
    color: VisitmePalette.danger,
  },
  doneText: {
    fontFamily: VisitmeFonts.extrabold,
    fontSize: 13.5,
  },
  switchTitle: {
    fontFamily: VisitmeFonts.extrabold,
    fontSize: 14.5,
  },
  switchSub: {
    fontFamily: VisitmeFonts.regular,
    fontSize: 12,
    marginTop: 2,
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
  saveBtn: {
    backgroundColor: VisitmePalette.yellow,
    minHeight: 52,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
  },
  saveBtnText: {
    fontFamily: VisitmeFonts.extrabold,
    fontSize: 15,
    color: VisitmePalette.yellowInk,
  },
});
