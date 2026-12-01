import { observer } from "mobx-react-lite"
import React, { FC, useEffect, useRef, useState } from "react"
import { ActivityIndicator, Keyboard, Pressable, View, TextInputInstance } from "react-native"
import { AuthHero, DesignInput, Screen, Text } from "../../components"
import { useStores } from "../../models"
import { AuthStackScreenProps } from "../../navigators"
import FontAwesome from "@expo/vector-icons/FontAwesome"
import { colors } from "../../theme"
import { showToast } from "../../utils"
import { Styles } from "./Styles"

interface LoginScreenProps extends AuthStackScreenProps<"Login"> {}

export const LoginScreen: FC<LoginScreenProps> = observer(function LoginScreen(_props) {

  const { navigation } = _props;

  const authPasswordInput = useRef<TextInputInstance>(null)
  const [isSubmitted, setIsSubmitted] = useState(false)
  const [isLoading, setisLoading] = useState<boolean>(false);
  // Message from the server, e.g. "Invalid email or password."
  const [loginError, setLoginError] = useState("")
  const {
    auth: {
      authEmail,
      authPassword,
      setAuthEmail,
      setAuthPassword,
      clearAuthForm,
      rememberMe,
      setRememberMe,
      loginValidationErrors,
      loginUser,
    },
  } = useStores()

  useEffect(() => {
    return () => clearAuthForm()
  }, [])

  const errors: typeof loginValidationErrors = isSubmitted ? loginValidationErrors : ({} as any)

  async function login() {
    Keyboard.dismiss();
    setIsSubmitted(true)
    setLoginError("")
    if (Object.values(loginValidationErrors).some((v) => v)) return

    setisLoading(true);
    const result = await loginUser()
    if (result.ok) {
      showToast("Successfully Logged In");
      // The app moves to the home screen now, so there is nothing more to update here
      return
    }

    showToast("Log In Failed");
    setLoginError(result.message)
    setAuthPassword("");
    setIsSubmitted(false);
    setisLoading(false);
  }

  return (
    <Screen
      preset="auto"
      contentContainerStyle={Styles.screenContentContainer}
      safeAreaEdges={["bottom"]}
      StatusBarProps={{ style: "light" }}
    >
      <AuthHero height={230} />

      <View style={Styles.sheet}>
        <Text text="Welcome back" style={Styles.heading} />
        <Text text="Log in to your Liveler account" style={Styles.subheading} />
        {!!loginError && (
          <View style={Styles.errorBox} accessibilityRole="alert">
            <FontAwesome name="exclamation-circle" size={16} color={colors.error} />
            <Text text={loginError} style={Styles.errorText} />
          </View>
        )}

        <DesignInput
          value={authEmail}
          onChangeText={setAuthEmail}
          containerStyle={Styles.textField}
          label="Email"
          icon="envelope-o"
          autoCapitalize="none"
          autoComplete="email"
          autoCorrect={false}
          keyboardType="email-address"
          placeholder="you@example.com"
          error={errors?.authEmail}
          onSubmitEditing={() => authPasswordInput.current?.focus()}
        />
        <DesignInput
          ref={authPasswordInput}
          value={authPassword}
          onChangeText={setAuthPassword}
          containerStyle={Styles.textField}
          label="Password"
          icon="lock"
          autoCapitalize="none"
          autoComplete="password"
          autoCorrect={false}
          secureTextEntry
          placeholder="Your password"
          error={errors?.authPassword}
          onSubmitEditing={login}
        />

        <View style={Styles.optionsRow}>
          <Pressable
            style={Styles.rememberMe}
            onPress={() => setRememberMe(!rememberMe)}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: rememberMe }}
          >
            <View style={[Styles.checkbox, rememberMe && Styles.checkboxChecked]}>
              {rememberMe && <FontAwesome name="check" size={11} color={colors.white} />}
            </View>
            <Text text="Remember me" style={Styles.rememberMeText} />
          </Pressable>
          <Pressable onPress={() => navigation.navigate("ForgotPassword")} hitSlop={8} accessibilityRole="link">
            <Text text="Forgot password?" style={Styles.forgotPassword} />
          </Pressable>
        </View>

        <Pressable
          testID="login-button"
          style={({ pressed }) => [Styles.loginButton, pressed && { opacity: 0.85 }]}
          onPress={login}
          disabled={isLoading}
          accessibilityRole="button"
        >
          {isLoading ? <ActivityIndicator color={colors.white} /> : <Text text="Log in" style={Styles.loginButtonText} />}
        </Pressable>

        <View style={Styles.footer}>
          <Text text="New to Liveler?" style={Styles.footerText} />
          <Pressable onPress={() => navigation.navigate("Register")} hitSlop={8} accessibilityRole="link">
            <Text text="Sign up" style={Styles.footerLink} />
          </Pressable>
        </View>
      </View>
    </Screen>
  )
})
