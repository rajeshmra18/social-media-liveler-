import React, { FC, useEffect, useRef, useState } from "react"
import { ActivityIndicator, Keyboard, Pressable, View, TextInputInstance } from "react-native"
import FontAwesome from "@expo/vector-icons/FontAwesome"
import { AuthHero, DesignInput, Screen, Text } from "../../components"
import { AuthStackScreenProps } from "../../navigators"
import { authApi } from "../../api/api"
import { colors } from "../../theme"
import { showToast } from "../../utils"
import { Styles } from "./Styles"

interface ForgotPasswordScreenProps extends AuthStackScreenProps<"ForgotPassword"> {}

type Step = "email" | "reset" | "done"
type Errors = Record<string, string>

const CODE_LENGTH = 6
const MIN_PASSWORD_LENGTH = 8
/** The server sends a new code at most once a minute */
const RESEND_SECONDS = 60
const EMAIL_FORMAT = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/**
 * Forgot password: 1) enter the email, 2) enter the 6-digit code from the email with a new
 * password, 3) done. Uses the same look as the Login screen.
 */
export const ForgotPasswordScreen: FC<ForgotPasswordScreenProps> = function ForgotPasswordScreen(_props) {
  const { navigation } = _props

  const [step, setStep] = useState<Step>("email")
  const [email, setEmail] = useState("")
  const [code, setCode] = useState("")
  const [newPassword, setNewPassword] = useState("")
  const [errors, setErrors] = useState<Errors>({})
  const [formError, setFormError] = useState("")
  const [notice, setNotice] = useState("")
  const [isLoading, setIsLoading] = useState(false)
  // Seconds before "Resend code" works again
  const [cooldown, setCooldown] = useState(0)

  const passwordInput = useRef<TextInputInstance>(null)
  const cleanEmail = email.trim().toLowerCase()

  useEffect(() => {
    if (cooldown <= 0) return
    const timer = setTimeout(() => setCooldown((seconds) => seconds - 1), 1000)
    return () => clearTimeout(timer)
  }, [cooldown])

  // Login is the screen underneath, so go back to it instead of opening a second copy
  const goToLogin = () => (navigation.canGoBack() ? navigation.goBack() : navigation.navigate("Login"))

  async function sendCode(isResend = false) {
    Keyboard.dismiss()
    setFormError("")
    setNotice("")
    if (!EMAIL_FORMAT.test(cleanEmail)) {
      setErrors({ email: "must be a valid email address" })
      return
    }
    setErrors({})

    setIsLoading(true)
    const result = await authApi.forgotPassword(cleanEmail)
    setIsLoading(false)
    if (!result.ok) {
      setFormError(result.error.fieldErrors.email ?? result.error.message)
      return
    }

    setCooldown(RESEND_SECONDS)
    setStep("reset")
    if (isResend) setNotice("A new code was sent.")
  }

  async function resetPassword() {
    Keyboard.dismiss()
    setFormError("")
    setNotice("")

    const problems: Errors = {}
    if (code.length !== CODE_LENGTH) problems.code = `enter the ${CODE_LENGTH}-digit code from the email`
    if (newPassword.length === 0) problems.newPassword = "can't be blank"
    else if (newPassword.length < MIN_PASSWORD_LENGTH)
      problems.newPassword = `must be at least ${MIN_PASSWORD_LENGTH} characters`
    setErrors(problems)
    if (Object.keys(problems).length) return

    setIsLoading(true)
    const result = await authApi.resetPassword({ email: cleanEmail, code, new_password: newPassword })
    setIsLoading(false)
    if (result.ok) {
      showToast("Password changed")
      setNewPassword("")
      setCode("")
      setStep("done")
      return
    }

    const { fieldErrors, message } = result.error
    const fromServer: Errors = {}
    if (fieldErrors.code) fromServer.code = fieldErrors.code
    if (fieldErrors.new_password) fromServer.newPassword = fieldErrors.new_password
    setErrors(fromServer)
    setFormError(fieldErrors.email ?? (Object.keys(fromServer).length ? "" : message))
  }

  return (
    <Screen
      preset="auto"
      contentContainerStyle={Styles.screenContentContainer}
      safeAreaEdges={["bottom"]}
      StatusBarProps={{ style: "light" }}
    >
      <AuthHero height={200} />

      <View style={Styles.sheet}>
        {step === "email" && (
          <>
            <Text text="Forgot password?" style={Styles.heading} />
            <Text text="Enter your email and we will send you a code" style={Styles.subheading} />
            {!!formError && <ErrorBox text={formError} />}

            <DesignInput
              value={email}
              onChangeText={(value) => {
                setEmail(value.replace(/ /g, ""))
                setErrors({})
              }}
              containerStyle={Styles.textField}
              label="Email"
              icon="envelope-o"
              autoCapitalize="none"
              autoComplete="email"
              autoCorrect={false}
              keyboardType="email-address"
              placeholder="you@example.com"
              error={errors.email}
              onSubmitEditing={() => sendCode()}
            />

            <MainButton text="Send code" isLoading={isLoading} onPress={() => sendCode()} />

            <View style={Styles.links}>
              <Pressable onPress={goToLogin} hitSlop={8} accessibilityRole="link">
                <Text text="Back to log in" style={Styles.link} />
              </Pressable>
            </View>
          </>
        )}

        {step === "reset" && (
          <>
            <Text text="Check your email" style={Styles.heading} />
            <Text text={`We sent a ${CODE_LENGTH}-digit code to ${cleanEmail}`} style={Styles.subheading} />
            {!!notice && (
              <View style={Styles.messageBox}>
                <FontAwesome name="check-circle" size={16} color={colors.theme} />
                <Text text={notice} style={Styles.noticeText} />
              </View>
            )}
            {!!formError && <ErrorBox text={formError} />}

            <DesignInput
              value={code}
              onChangeText={(value) => {
                setCode(value.replace(/\D/g, "").slice(0, CODE_LENGTH))
                setErrors((current) => ({ ...current, code: "" }))
              }}
              containerStyle={Styles.textField}
              label="Code"
              icon="key"
              keyboardType="number-pad"
              autoComplete="one-time-code"
              maxLength={CODE_LENGTH}
              placeholder={`${CODE_LENGTH}-digit code`}
              error={errors.code}
              onSubmitEditing={() => passwordInput.current?.focus()}
            />
            <DesignInput
              ref={passwordInput}
              value={newPassword}
              onChangeText={(value) => {
                setNewPassword(value)
                setErrors((current) => ({ ...current, newPassword: "" }))
              }}
              containerStyle={Styles.textField}
              label="New password"
              icon="lock"
              autoCapitalize="none"
              autoComplete="new-password"
              autoCorrect={false}
              secureTextEntry
              placeholder="Choose a new password"
              error={errors.newPassword}
              onSubmitEditing={resetPassword}
            />
            <Text text="The code works for 15 minutes. Check your spam folder too." style={Styles.hint} />

            <MainButton text="Reset password" isLoading={isLoading} onPress={resetPassword} />

            <View style={Styles.links}>
              <Pressable
                onPress={() => sendCode(true)}
                disabled={cooldown > 0 || isLoading}
                hitSlop={8}
                accessibilityRole="button"
              >
                <Text
                  text={cooldown > 0 ? `Resend code in ${cooldown}s` : "Resend code"}
                  style={[Styles.link, cooldown > 0 && Styles.linkWaiting]}
                />
              </Pressable>
              <Pressable
                onPress={() => {
                  setErrors({})
                  setFormError("")
                  setNotice("")
                  setStep("email")
                }}
                hitSlop={8}
                accessibilityRole="button"
              >
                <Text text="Use a different email" style={Styles.link} />
              </Pressable>
            </View>
          </>
        )}

        {step === "done" && (
          <>
            <View style={Styles.doneIcon}>
              <FontAwesome name="check" size={26} color={colors.theme} />
            </View>
            <Text text="Password changed" style={Styles.heading} />
            <Text text="You can now log in with your new password" style={Styles.subheading} />
            <MainButton text="Back to log in" onPress={goToLogin} />
          </>
        )}
      </View>
    </Screen>
  )
}

function ErrorBox({ text }: { text: string }) {
  return (
    <View style={Styles.messageBox} accessibilityRole="alert">
      <FontAwesome name="exclamation-circle" size={16} color={colors.error} />
      <Text text={text} style={Styles.errorText} />
    </View>
  )
}

function MainButton({ text, isLoading, onPress }: { text: string; isLoading?: boolean; onPress: () => void }) {
  return (
    <Pressable
      style={({ pressed }) => [Styles.mainButton, pressed && { opacity: 0.85 }]}
      onPress={onPress}
      disabled={isLoading}
      accessibilityRole="button"
    >
      {isLoading ? <ActivityIndicator color={colors.white} /> : <Text text={text} style={Styles.mainButtonText} />}
    </Pressable>
  )
}
