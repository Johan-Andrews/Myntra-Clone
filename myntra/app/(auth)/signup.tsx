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

export default function Signup() {
  const { Signup } = useAuth();
  const { palette, tokens } = useTheme();
  const { isWide, headerTopPadding } = useResponsive();
  const router = useRouter();
  const [isLoading, setIsLoading] = useState(false);
  const [serverError, setServerError] = useState("");
  const [formData, setFormData] = useState({
    fullName: "",
    email: "",
    password: "",
  });
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState({
    fullName: "",
    email: "",
    password: "",
  });

  const validateForm = () => {
    let isValid = true;
    const newErrors = { fullName: "", email: "", password: "" };

    if (!formData.fullName.trim()) {
      newErrors.fullName = "Full name is required";
      isValid = false;
    }

    if (!formData.email.trim()) {
      newErrors.email = "Email is required";
      isValid = false;
    } else if (!/\S+@\S+\.\S+/.test(formData.email)) {
      newErrors.email = "Please enter a valid email";
      isValid = false;
    }

    if (!formData.password) {
      newErrors.password = "Password is required";
      isValid = false;
    } else if (formData.password.length < 8) {
      newErrors.password = "Password must be at least 8 characters";
      isValid = false;
    }

    setErrors(newErrors);
    return isValid;
  };

  const handleSignup = async () => {
    setServerError("");
    if (!validateForm()) return;

    try {
      setIsLoading(true);
      await Signup(formData.fullName, formData.email, formData.password);
      router.replace("/(tabs)");
    } catch (error) {
      setServerError(extractApiError(error).message);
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
            accessibilityLabel="Back to login"
            onPress={() => router.back()}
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
              uri: "https://images.pexels.com/photos/5632402/pexels-photo-5632402.jpeg?auto=compress&cs=tinysrgb&w=1260&h=750&dpr=2",
            }}
            style={[styles.heroImage, isWide && styles.heroImageWide]}
          />

          <View style={styles.formPane}>
            <Text style={[styles.title, { color: palette.textPrimary }]}>Create Account</Text>
            <Text style={[styles.subtitle, { color: palette.textSecondary }]}>
              Join Myntra and discover amazing fashion
            </Text>

            {serverError ? (
              <View
                accessibilityRole="alert"
                style={[
                  styles.serverErrorBox,
                  { backgroundColor: palette.dangerBg, borderColor: palette.danger },
                ]}
              >
                <Text style={[styles.errorText, { color: palette.danger }]}>{serverError}</Text>
              </View>
            ) : null}

            <View style={styles.inputGroup}>
              <TextInput
                accessibilityLabel="Full name"
                style={[
                  styles.input,
                  {
                    backgroundColor: palette.surfaceSecondary,
                    color: palette.textPrimary,
                    borderColor: errors.fullName ? palette.danger : palette.border,
                  },
                ]}
                placeholder="Full Name"
                placeholderTextColor={palette.textMuted}
                value={formData.fullName}
                onChangeText={(text) => setFormData({ ...formData, fullName: text })}
              />
              {errors.fullName ? (
                <Text style={[styles.errorText, { color: palette.danger }]}>{errors.fullName}</Text>
              ) : null}
            </View>

            <View style={styles.inputGroup}>
              <TextInput
                accessibilityLabel="Email address"
                style={[
                  styles.input,
                  {
                    backgroundColor: palette.surfaceSecondary,
                    color: palette.textPrimary,
                    borderColor: errors.email ? palette.danger : palette.border,
                  },
                ]}
                placeholder="Email"
                placeholderTextColor={palette.textMuted}
                value={formData.email}
                onChangeText={(text) => setFormData({ ...formData, email: text })}
                keyboardType="email-address"
                autoCapitalize="none"
              />
              {errors.email ? (
                <Text style={[styles.errorText, { color: palette.danger }]}>{errors.email}</Text>
              ) : null}
            </View>

            <View style={styles.inputGroup}>
              <View
                style={[
                  styles.passwordContainer,
                  {
                    backgroundColor: palette.surfaceSecondary,
                    borderColor: errors.password ? palette.danger : palette.border,
                  },
                ]}
              >
                <TextInput
                  accessibilityLabel="Password"
                  style={[styles.passwordInput, { color: palette.textPrimary }]}
                  placeholder="Password"
                  placeholderTextColor={palette.textMuted}
                  value={formData.password}
                  onChangeText={(text) => setFormData({ ...formData, password: text })}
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
              {errors.password ? (
                <Text style={[styles.errorText, { color: palette.danger }]}>{errors.password}</Text>
              ) : null}
            </View>

            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Sign up"
              style={[styles.button, { backgroundColor: palette.primary }]}
              onPress={handleSignup}
              disabled={isLoading}
            >
              {isLoading ? (
                <ActivityIndicator color={palette.textOnPrimary} />
              ) : (
                <Text style={[styles.buttonText, { color: palette.textOnPrimary }]}>SIGN UP</Text>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Go to login"
              style={styles.loginLink}
              onPress={() => router.push("/login")}
            >
              <Text style={[styles.loginText, { color: palette.primary }]}>
                Already have an account? Login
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
    height: 170,
    resizeMode: "cover",
  },
  heroImageWide: {
    width: "44%",
    height: "auto",
    minHeight: 460,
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
  serverErrorBox: {
    padding: 12,
    borderRadius: 8,
    borderWidth: 1,
    marginBottom: 14,
  },
  inputGroup: {
    marginBottom: 14,
  },
  input: {
    padding: 14,
    borderRadius: 10,
    borderWidth: 1,
    fontSize: 16,
    minHeight: 48,
  },
  errorText: {
    fontSize: 12,
    marginTop: 5,
    marginLeft: 5,
    fontWeight: "600",
  },
  passwordContainer: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 10,
    borderWidth: 1,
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
    marginTop: 10,
  },
  buttonText: {
    fontSize: 16,
    fontWeight: "bold",
  },
  loginLink: {
    marginTop: 16,
    alignItems: "center",
    justifyContent: "center",
    minHeight: 44,
  },
  loginText: {
    fontSize: 15,
    fontWeight: "600",
  },
});
