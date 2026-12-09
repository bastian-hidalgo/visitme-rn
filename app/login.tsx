import AppleLoginButton, {
  type AppleLoginButtonStatus,
  type AppleLoginStatusChangeDetails,
} from "@/components/auth/AppleLoginButton";
import GoogleLoginButton, {
  type GoogleLoginButtonStatus,
} from "@/components/auth/GoogleLoginButton";
import { ThemedText } from "@/components/themed-text";
import {
  BottomSheetBackdrop,
  BottomSheetModal,
  BottomSheetScrollView,
  BottomSheetTextInput,
  type BottomSheetBackdropProps,
} from "@gorhom/bottom-sheet";
import { Image } from "expo-image";
import * as Linking from "expo-linking";
import { useRouter } from "expo-router";
import { useVideoPlayer, VideoView } from "expo-video";
import { ArrowRight, Mail } from "lucide-react-native";
import { AnimatePresence, MotiView } from "moti";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Keyboard,
  type KeyboardEvent,
  Platform,
  Pressable,
  StyleSheet,
  View,
} from "react-native";
import {
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";
import Toast from "react-native-toast-message";
import { env } from "../constants/env";
import { supabase } from "../lib/supabase";
import { useSupabaseAuth } from "../providers/supabase-auth-provider";
import { useCrashlytics, useUserActionTracking } from "@/lib/monitoring";

const videoSource = require("@/assets/videos/login-bg.mp4");

const getMagicLinkRedirectUrl = () => {
  const base = (env.authBaseUrl || "").trim();
  const deviceDeepLink = Linking.createURL("/auth/callback/client");
  if (!base || base.startsWith("visitmeapp://")) {
    return base || deviceDeepLink;
  }
  const url = new URL(base);
  url.searchParams.set("deep_link", deviceDeepLink);
  return url.toString();
};

type LoginEmailFormProps = {
  showPasswordInput: boolean;
  isBusy: boolean;
  isMagicLinkLoading: boolean;
  isPasswordLoading: boolean;
  onMagicLinkSubmit: (email: string) => void;
  onPasswordSubmit: (email: string, password: string) => void;
  onBack: () => void;
};

const LoginEmailForm = memo(function LoginEmailForm({
  showPasswordInput,
  isBusy,
  isMagicLinkLoading,
  isPasswordLoading,
  onMagicLinkSubmit,
  onPasswordSubmit,
  onBack,
}: LoginEmailFormProps) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  return (
    <View style={styles.emailForm}>
      <View style={styles.inputGroup}>
        <ThemedText style={styles.inputLabel}>Correo electrónico</ThemedText>
        <BottomSheetTextInput
          autoCapitalize="none"
          keyboardType="email-address"
          placeholder="ejemplo@visitme.cl"
          placeholderTextColor="#94A3B8"
          style={styles.textInput}
          value={email}
          onChangeText={setEmail}
          editable={!isBusy}
        />
      </View>

      {showPasswordInput && (
        <View style={styles.inputGroup}>
          <ThemedText style={styles.inputLabel}>Contraseña</ThemedText>
          <BottomSheetTextInput
            secureTextEntry
            placeholder="Tu contraseña"
            placeholderTextColor="#94A3B8"
            style={styles.textInput}
            value={password}
            onChangeText={setPassword}
            editable={!isBusy}
          />
        </View>
      )}

      <Pressable
        style={[styles.formSubmitButton, isBusy && styles.buttonDisabled]}
        onPress={() =>
          showPasswordInput
            ? onPasswordSubmit(email, password)
            : onMagicLinkSubmit(email)
        }
        disabled={isBusy}
      >
        {isMagicLinkLoading || isPasswordLoading ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <ThemedText style={styles.formSubmitText}>
            {showPasswordInput ? "Entrar" : "Enviar Enlace Mágico"}
          </ThemedText>
        )}
      </Pressable>

      <Pressable style={styles.backButton} onPress={onBack}>
        <ThemedText style={styles.backButtonText}>Usar otro método</ThemedText>
      </Pressable>
    </View>
  );
});

export default function LoginScreen() {
  const {
    session,
    isLoading: isAuthLoading,
    authRestrictionMessage,
  } = useSupabaseAuth();
  const insets = useSafeAreaInsets();
  const router = useRouter();

  // Crashlytics hooks
  const { addBreadcrumb, recordError } = useCrashlytics();
  const { addBreadcrumb: addActionBreadcrumb } = useUserActionTracking();

  const [showPasswordInput, setShowPasswordInput] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [isMagicLinkLoading, setIsMagicLinkLoading] = useState(false);
  const [isPasswordLoading, setIsPasswordLoading] = useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const [isAppleLoading, setIsAppleLoading] = useState(false);

  const [logoTapCount, setLogoTapCount] = useState(0);

  const bottomSheetRef = useRef<BottomSheetModal>(null);
  const [isShowingEmailForm, setIsShowingEmailForm] = useState(false);
  const [androidKeyboardPadding, setAndroidKeyboardPadding] = useState(0);
  const isMountedRef = useRef(true);

  useEffect(() => {
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (Platform.OS !== "android") return;

    const showSub = Keyboard.addListener(
      "keyboardDidShow",
      (event: KeyboardEvent) => {
        const kbHeight = event.endCoordinates.height;
        setAndroidKeyboardPadding(kbHeight > 0 ? kbHeight + insets.bottom : 0);
        bottomSheetRef.current?.snapToIndex(1);
      },
    );

    const hideSub = Keyboard.addListener("keyboardDidHide", () => {
      setAndroidKeyboardPadding(0);
    });

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, [insets.bottom]);

  // Video Player
  const player = useVideoPlayer(videoSource, (player) => {
    player.loop = true;
    player.muted = true;
    player.play();
  });

  useEffect(() => {
    if (authRestrictionMessage) {
      setErrorMessage(authRestrictionMessage);
    }
  }, [authRestrictionMessage]);

  useEffect(() => {
    if (!isAuthLoading && session) {
      router.replace("/(tabs)");
    }
  }, [isAuthLoading, router, session]);

  useEffect(() => {
    if (logoTapCount === 0) return;

    addActionBreadcrumb("Logo pressed", { tapCount: logoTapCount.toString() });
    if (logoTapCount !== 6) return;

    setShowPasswordInput(true);
    setIsShowingEmailForm(true);
    player.pause();
    bottomSheetRef.current?.present();
    requestAnimationFrame(() => {
      bottomSheetRef.current?.snapToIndex(1);
    });
    Toast.show({
      type: "success",
      text1: "Modo demo activado",
      text2: "Ingreso con contraseña habilitado.",
    });
    setLogoTapCount(0);
  }, [addActionBreadcrumb, logoTapCount, player]);

  const handleLogoPress = useCallback(() => {
    setLogoTapCount((prev) => (prev >= 6 ? 1 : prev + 1));
  }, []);

  const handleShowEmailForm = useCallback(() => {
    setIsShowingEmailForm(true);
    bottomSheetRef.current?.snapToIndex(1);
  }, []);

  const handleHideEmailForm = useCallback(() => {
    Keyboard.dismiss();
    setIsShowingEmailForm(false);
    setErrorMessage(null);
    setStatusMessage(null);
    bottomSheetRef.current?.snapToIndex(0);
  }, []);

  const snapPoints = useMemo(() => ["48%", "88%"], []);

  const openLoginOptions = useCallback(() => {
    player.pause();
    bottomSheetRef.current?.present();
  }, [player]);

  const resumeVideo = useCallback(() => {
    // onDismiss can arrive after auth navigation has released expo-video's native player.
    if (!isMountedRef.current || session) return;

    try {
      player.play();
    } catch (error) {
      if (
        (error as { code?: string })?.code !==
        "ERR_NATIVE_SHARED_OBJECT_NOT_FOUND"
      ) {
        throw error;
      }
    }
  }, [player, session]);

  const handleMagicLinkSubmit = useCallback(
    async (email: string) => {
      // Breadcrumb para tracking
      addActionBreadcrumb("Magic link submit", { email: email.trim() });

      if (!email.trim() || !email.includes("@")) {
        setErrorMessage("Ingresa un correo electrónico válido.");
        return;
      }

      try {
        setIsMagicLinkLoading(true);
        setErrorMessage(null);
        setStatusMessage(null);

        const emailRedirectTo = getMagicLinkRedirectUrl();
        const { error: otpError } = await supabase.auth.signInWithOtp({
          email: email.trim(),
          options: { emailRedirectTo },
        });

        if (otpError) {
          recordError(otpError, "LoginScreen.magicLink");
          throw otpError;
        }

        setStatusMessage("Enlace enviado. Revisa tu correo.");
        addBreadcrumb("Magic link sent successfully", "auth");
      } catch (error) {
        recordError(error as Error, "LoginScreen.magicLink");
        console.error("[LoginScreen] Magic link error:", error);
        setErrorMessage("Error al enviar el enlace. Intenta de nuevo.");
      } finally {
        setIsMagicLinkLoading(false);
      }
    },
    [addActionBreadcrumb, recordError, addBreadcrumb],
  );

  const handlePasswordSubmit = useCallback(
    async (email: string, password: string) => {
      // Breadcrumb para tracking
      addActionBreadcrumb("Password login submit", { email: email.trim() });

      if (!email.trim() || !password.trim()) {
        setErrorMessage("Completa todos los campos.");
        return;
      }

      try {
        setIsPasswordLoading(true);
        setErrorMessage(null);
        const { error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password: password.trim(),
        });
        if (error) {
          recordError(error, "LoginScreen.passwordLogin");
          throw error;
        }
        addBreadcrumb("Password login successful", "auth");
      } catch (error: any) {
        recordError(error as Error, "LoginScreen.passwordLogin");
        console.error("[LoginScreen] Password login error:", error);
        setErrorMessage(error.message || "Error al iniciar sesión.");
      } finally {
        setIsPasswordLoading(false);
      }
    },
    [addActionBreadcrumb, recordError, addBreadcrumb],
  );

  const handleGoogleStatusChange = useCallback(
    (
      status: GoogleLoginButtonStatus,
      details?: { errorMessage?: string | null },
    ) => {
      if (status === "loading") {
        setIsGoogleLoading(true);
        setErrorMessage(null);
        addActionBreadcrumb("Google login started");
        return;
      }
      setIsGoogleLoading(false);
      if (status === "error") {
        const errorMsg = details?.errorMessage ?? "Error con Google.";
        recordError(new Error(errorMsg), "LoginScreen.googleLogin");
        setErrorMessage(errorMsg);
      }
      if (status === "success") {
        addBreadcrumb("Google login successful", "auth");
      }
    },
    [],
  );

  const handleAppleStatusChange = useCallback(
    (
      status: AppleLoginButtonStatus,
      details?: AppleLoginStatusChangeDetails,
    ) => {
      if (status === "loading") {
        setIsAppleLoading(true);
        setErrorMessage(null);
        addActionBreadcrumb("Apple login started");
        return;
      }
      setIsAppleLoading(false);
      if (status === "error") {
        const errorMsg = details?.errorMessage ?? "Error con Apple.";
        recordError(new Error(errorMsg), "LoginScreen.appleLogin");
        setErrorMessage(errorMsg);
      }
      if (status === "success") {
        addBreadcrumb("Apple login successful", "auth");
      }
    },
    [],
  );

  const renderBackdrop = useCallback(
    (props: BottomSheetBackdropProps) => (
      <BottomSheetBackdrop
        {...props}
        disappearsOnIndex={-1}
        appearsOnIndex={0}
        opacity={0.5}
      />
    ),
    [],
  );

  if (isAuthLoading || session) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#6366F1" />
      </View>
    );
  }

  const isBusy =
    isMagicLinkLoading ||
    isPasswordLoading ||
    isGoogleLoading ||
    isAppleLoading;

  return (
    <View style={styles.container}>
      {/* Background Video */}
      <VideoView
        player={player}
        style={[StyleSheet.absoluteFill, { backgroundColor: "#000" }]}
        contentFit="cover"
        nativeControls={false}
        fullscreenOptions={{ enable: false }}
        allowsPictureInPicture={false}
      />

      {/* Dark Overlay for readability */}
      <View
        style={[
          StyleSheet.absoluteFill,
          { backgroundColor: "rgba(0,0,0,0.35)" },
        ]}
      />

      <SafeAreaView style={styles.safeArea}>
        <View style={styles.mainContent}>
          {/* Logo */}
          <MotiView
            from={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ type: "timing", duration: 1000 }}
            style={styles.logoContainer}
          >
            <Pressable onPress={handleLogoPress}>
              <Image
                source={require("@/assets/logo-white.png")}
                style={styles.logo}
                contentFit="contain"
              />
            </Pressable>
          </MotiView>

          {/* Welcome Text */}
          <View style={styles.welcomeContainer}>
            <MotiView
              from={{ opacity: 0, translateY: 20 }}
              animate={{ opacity: 1, translateY: 0 }}
              transition={{ type: "timing", duration: 800, delay: 400 }}
            >
              <ThemedText style={styles.welcomeTitle}>
                Vive tu comunidad
              </ThemedText>
            </MotiView>
            <MotiView
              from={{ opacity: 0, translateY: 20 }}
              animate={{ opacity: 1, translateY: 0 }}
              transition={{ type: "timing", duration: 800, delay: 600 }}
            >
              <ThemedText style={styles.welcomeSubtitle}>
                Reserva espacios comunes, gestiona invitaciones seguras, recibe
                encomiendas y mantente conectado con tu comunidad.
              </ThemedText>
            </MotiView>
          </View>

          {/* Login CTA */}
          <MotiView
            from={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ type: "timing", duration: 800, delay: 1000 }}
            style={styles.ctaContainer}
          >
            <Pressable style={styles.ctaButton} onPress={openLoginOptions}>
              <ThemedText style={styles.ctaButtonText}>
                Comenzar ahora
              </ThemedText>
              <ArrowRight size={20} color="#fff" />
            </Pressable>
          </MotiView>
        </View>

        {/* Footer Info */}
        <MotiView
          from={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 1000, delay: 1200 }}
          style={[styles.footer, { marginBottom: insets.bottom + 10 }]}
        >
          <ThemedText style={styles.footerText}>
            Exclusivo para residentes autorizados.
          </ThemedText>
        </MotiView>
      </SafeAreaView>

      {/* Login Modal */}
      <BottomSheetModal
        ref={bottomSheetRef}
        index={0}
        snapPoints={snapPoints}
        enableDynamicSizing={false}
        topInset={insets.top}
        backdropComponent={renderBackdrop}
        enablePanDownToClose
        keyboardBehavior="extend"
        keyboardBlurBehavior="restore"
        android_keyboardInputMode="adjustResize"
        handleIndicatorStyle={{ backgroundColor: "#E2E8F0", width: 40 }}
        backgroundStyle={{ borderRadius: 32 }}
        onDismiss={() => {
          Keyboard.dismiss();
          setAndroidKeyboardPadding(0);
          resumeVideo();
          handleHideEmailForm();
        }}
      >
        <BottomSheetScrollView
          contentContainerStyle={[
            styles.bottomSheetContent,
            {
              paddingBottom:
                Math.max(insets.bottom + 24, 40) +
                (Platform.OS === "android" ? androidKeyboardPadding : 0),
            },
          ]}
          keyboardDismissMode="interactive"
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.sheetHeader}>
            <ThemedText style={styles.sheetTitle}>Iniciar Sesión</ThemedText>
            <ThemedText style={styles.sheetSubtitle}>
              {isShowingEmailForm
                ? "Ingresa tu correo institucional."
                : "Elige tu método de acceso preferido."}
            </ThemedText>
          </View>

          {!isShowingEmailForm ? (
            <View style={styles.optionsList}>
              {Platform.OS === "ios" && (
                <AppleLoginButton
                  onStatusChange={handleAppleStatusChange}
                  onSuccess={() => {}}
                  disabled={isBusy}
                />
              )}
              <GoogleLoginButton
                onStatusChange={handleGoogleStatusChange}
                onSuccess={() => {}}
                disabled={isBusy}
              />

              <View style={styles.divider}>
                <View style={styles.dividerLine} />
                <ThemedText style={styles.dividerText}>o también</ThemedText>
                <View style={styles.dividerLine} />
              </View>

              <Pressable
                onPress={handleShowEmailForm}
                style={styles.emailOptionButton}
              >
                <View style={styles.emailIconBox}>
                  <Mail size={18} color="#6366F1" />
                </View>
                <ThemedText style={styles.emailOptionText}>
                  Continuar con Email
                </ThemedText>
              </Pressable>
            </View>
          ) : (
            <LoginEmailForm
              showPasswordInput={showPasswordInput}
              isBusy={isBusy}
              isMagicLinkLoading={isMagicLinkLoading}
              isPasswordLoading={isPasswordLoading}
              onMagicLinkSubmit={handleMagicLinkSubmit}
              onPasswordSubmit={handlePasswordSubmit}
              onBack={handleHideEmailForm}
            />
          )}

          {/* Messages */}
          <AnimatePresence>
            {(errorMessage || statusMessage) && (
              <MotiView
                from={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                style={[
                  styles.messageContainer,
                  errorMessage
                    ? styles.errorContainer
                    : styles.successContainer,
                ]}
              >
                <ThemedText
                  style={[
                    styles.messageText,
                    errorMessage ? styles.errorText : styles.successText,
                  ]}
                >
                  {errorMessage || statusMessage}
                </ThemedText>
              </MotiView>
            )}
          </AnimatePresence>
        </BottomSheetScrollView>
      </BottomSheetModal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#fff",
  },
  safeArea: { flex: 1 },
  mainContent: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 32,
  },
  logoContainer: {
    marginBottom: 40,
  },
  logo: {
    width: 220,
    height: 60,
  },
  welcomeContainer: {
    alignItems: "center",
    gap: 12,
    marginBottom: 60,
  },
  welcomeTitle: {
    fontSize: 32,
    fontWeight: "800",
    color: "#fff",
    textAlign: "center",
    textShadowColor: "rgba(0,0,0,0.5)",
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 10,
  },
  welcomeSubtitle: {
    fontSize: 16,
    color: "rgba(255,255,255,0.9)",
    textAlign: "center",
    lineHeight: 24,
    paddingHorizontal: 20,
  },
  ctaContainer: {
    width: "100%",
  },
  ctaButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
    backgroundColor: "#6366F1",
    paddingVertical: 18,
    borderRadius: 24,
    shadowColor: "#6366F1",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.4,
    shadowRadius: 16,
    elevation: 10,
  },
  ctaButtonText: {
    color: "#fff",
    fontSize: 18,
    fontWeight: "700",
  },
  footer: {
    alignItems: "center",
  },
  footerText: {
    color: "rgba(255,255,255,0.6)",
    fontSize: 12,
    fontWeight: "500",
  },
  // Bottom Sheet
  bottomSheetContent: {
    padding: 24,
    paddingBottom: 40,
  },
  sheetHeader: {
    marginBottom: 32,
    alignItems: "center",
  },
  sheetTitle: {
    fontSize: 24,
    fontWeight: "800",
    color: "#1E293B",
    marginBottom: 8,
  },
  sheetSubtitle: {
    fontSize: 14,
    color: "#64748B",
    textAlign: "center",
  },
  optionsList: {
    gap: 16,
  },
  divider: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginVertical: 8,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: "#F1F5F9",
  },
  dividerText: {
    fontSize: 12,
    color: "#94A3B8",
    fontWeight: "600",
    textTransform: "uppercase",
  },
  emailOptionButton: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F8FAFC",
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  emailIconBox: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: "#EEF2FF",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
  emailOptionText: {
    fontSize: 15,
    fontWeight: "600",
    color: "#475569",
  },
  // Email Form
  emailForm: {
    gap: 20,
  },
  inputGroup: {
    gap: 8,
  },
  inputLabel: {
    fontSize: 13,
    fontWeight: "600",
    color: "#64748B",
    marginLeft: 4,
  },
  textInput: {
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 16,
    color: "#1E293B",
    textAlignVertical: "center",
    includeFontPadding: false,
  },
  formSubmitButton: {
    backgroundColor: "#6366F1",
    paddingVertical: 16,
    borderRadius: 18,
    alignItems: "center",
    shadowColor: "#6366F1",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 4,
  },
  formSubmitText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "700",
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  backButton: {
    alignItems: "center",
    paddingVertical: 8,
  },
  backButtonText: {
    fontSize: 14,
    color: "#64748B",
    fontWeight: "500",
  },
  // Messages
  messageContainer: {
    marginTop: 24,
    padding: 12,
    borderRadius: 12,
    alignItems: "center",
  },
  errorContainer: {
    backgroundColor: "#FFF1F2",
  },
  successContainer: {
    backgroundColor: "#F0FDF4",
  },
  messageText: {
    fontSize: 13,
    fontWeight: "600",
    textAlign: "center",
  },
  errorText: {
    color: "#E11D48",
  },
  successText: {
    color: "#16A34A",
  },
});
