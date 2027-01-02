import React, { useState } from "react";
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useRouter } from "expo-router";
import { ArrowLeft, Eye, EyeOff } from "lucide-react-native";
import { useAuth } from "@/context/AuthContext";
import { extractApiError } from "@/services/api";
import { useTheme } from "@/theme";
import { useResponsive } from "@/hooks/useResponsive";

export default function Login() {
  const { login } = useAuth();
  const { palette, tokens } = useTheme();
  const { isWide, headerTopPadding } = useResponsive();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const router = useRouter();
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  const handleLogin = async () => {
    setErrorMessage("");
    if (!email.trim() || !password) {
      setErrorMessage("Please enter your email and password.");
      return;
    }
    try {
      setIsLoading(true);
      await login(email, password);
      router.replace("/(tabs)");
    } catch (error) {
      setErrorMessage(extractApiError(error).message);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={[styles.container, { backgroundColor: palette.background }]}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingTop: headerTopPadding, paddingBottom: 32 },
        ]}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.topRow}>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Back to store"
            onPress={() => router.replace("/(tabs)")}
            style={styles.backBtn}
          >
            <ArrowLeft size={22} color={palette.textPrimary} />
          </TouchableOpacity>
        </View>

        <View
          style={[
            styles.card,
            isWide && styles.cardWide,
            {
              backgroundColor: palette.surface,
              borderColor: palette.border,
              borderRadius: tokens.radius.lg,
              shadowColor: palette.shadow,
            },
          ]}
        >
          <Image
            source={{
              uri: "https://images.unsplash.com/photo-1483985988355-763728e1935b?q=80&w=2070&auto=format&fit=crop",
            }}
            style={[styles.heroImage, isWide && styles.heroImageWide]}
          />

          <View style={styles.formPane}>
            <Text style={[styles.title, { color: palette.textPrimary }]}>Welcome to Myntra</Text>
            <Text style={[styles.subtitle, { color: palette.textSecondary }]}>
              Login to continue shopping
            </Text>

            {errorMessage ? (
              <View
                accessibilityRole="alert"
                style={[
                  styles.errorBanner,
                  { backgroundColor: palette.dangerBg, borderColor: palette.danger },
                ]}
              >
                <Text style={[styles.errorText, { color: palette.danger }]}>{errorMessage}</Text>
              </View>
            ) : null}

            <TextInput
              accessibilityLabel="Email address"
              style={[
                styles.input,
                {
                  backgroundColor: palette.surfaceSecondary,
                  color: palette.textPrimary,
                  borderColor: palette.border,
                },
              ]}
              placeholder="Email"
              placeholderTextColor={palette.textMuted}
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              keyboardType="email-address"
            />

            <View
              style={[
                styles.passwordContainer,
                {
                  backgroundColor: palette.surfaceSecondary,
                  borderColor: palette.border,
                },
              ]}
            >
              <TextInput
                accessibilityLabel="Password"
                style={[styles.passwordInput, { color: palette.textPrimary }]}
                placeholder="Password"
                placeholderTextColor={palette.textMuted}
                value={password}
                onChangeText={setPassword}
                secureTextEntry={!showPassword}
              />
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel={showPassword ? "Hide password" : "Show password"}
                style={styles.eyeIcon}
                onPress={() => setShowPassword(!showPassword)}
              >
                {showPassword ? (
                  <EyeOff size={20} color={palette.textMuted} />
                ) : (
                  <Eye size={20} color={palette.textMuted} />
                )}
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Login"
              style={[styles.button, { backgroundColor: palette.primary }]}
              onPress={handleLogin}
              disabled={isLoading}
            >
              {isLoading ? (
                <ActivityIndicator color={palette.textOnPrimary} />
              ) : (
                <Text style={[styles.buttonText, { color: palette.textOnPrimary }]}>LOGIN</Text>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Go to sign up"
              style={styles.signupLink}
              onPress={() => router.push("/signup")}
            >
              <Text style={[styles.signupText, { color: palette.primary }]}>
                Don&apos;t have an account? Sign Up
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    minHeight: 0,
  },
  scroll: {
    flex: 1,
    minHeight: 0,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 16,
    justifyContent: "center",
    alignItems: "center",
  },
  topRow: {
    width: "100%",
    maxWidth: 880,
    marginBottom: 8,
  },
  backBtn: {
    minWidth: 44,
    minHeight: 44,
    justifyContent: "center",
    alignItems: "center",
    alignSelf: "flex-start",
  },
  card: {
    width: "100%",
    maxWidth: 460,
    borderWidth: 1,
    overflow: "hidden",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 6,
    elevation: 3,
  },
  cardWide: {
    maxWidth: 880,
    flexDirection: "row",
  },
  heroImage: {
    width: "100%",
    height: 180,
    resizeMode: "cover",
  },
  heroImageWide: {
    width: "44%",
    height: "auto",
    minHeight: 420,
  },
  formPane: {
    flex: 1,
    padding: 24,
    justifyContent: "center",
  },
  title: {
    fontSize: 26,
    fontWeight: "bold",
    marginBottom: 6,
  },
  subtitle: {
    fontSize: 15,
    marginBottom: 20,
  },
  errorBanner: {
    padding: 12,
    borderRadius: 8,
    borderWidth: 1,
    marginBottom: 14,
  },
  errorText: {
    fontSize: 14,
    fontWeight: "600",
  },
  input: {
    padding: 14,
    borderRadius: 10,
    borderWidth: 1,
    marginBottom: 14,
    fontSize: 16,
    minHeight: 48,
  },
  passwordContainer: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 10,
    borderWidth: 1,
    marginBottom: 14,
  },
  passwordInput: {
    flex: 1,
    padding: 14,
    fontSize: 16,
    minHeight: 48,
  },
  eyeIcon: {
    minWidth: 44,
    minHeight: 44,
    justifyContent: "center",
    alignItems: "center",
  },
  button: {
    padding: 14,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    minHeight: 48,
    marginTop: 8,
  },
  buttonText: {
    fontSize: 16,
    fontWeight: "bold",
  },
  signupLink: {
    marginTop: 16,
    alignItems: "center",
    justifyContent: "center",
    minHeight: 44,
  },
  signupText: {
    fontSize: 15,
    fontWeight: "600",
  },
});
