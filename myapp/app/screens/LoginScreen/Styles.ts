import { TextStyle, ViewStyle, StyleSheet } from "react-native"
import { colors, typography } from "../../theme"

const screenContentContainer: ViewStyle = {
  flexGrow: 1,
  backgroundColor: colors.white,
}

// A white sheet that rises over the red hero
const sheet: ViewStyle = {
  flexGrow: 1,
  marginTop: -28,
  borderTopLeftRadius: 28,
  borderTopRightRadius: 28,
  backgroundColor: colors.white,
  paddingHorizontal: 24,
  paddingTop: 30,
  paddingBottom: 28,
}

const heading: TextStyle = {
  fontFamily: typography.primary.bold,
  fontSize: 26,
  lineHeight: 32,
  color: "#222226",
}

const subheading: TextStyle = {
  fontSize: 15,
  lineHeight: 21,
  color: colors.design.msgMuted,
  marginTop: 4,
  marginBottom: 8,
}

const errorBox: ViewStyle = {
  flexDirection: "row",
  alignItems: "center",
  gap: 8,
  backgroundColor: colors.design.navHover,
  borderRadius: 12,
  paddingVertical: 10,
  paddingHorizontal: 12,
  marginTop: 12,
}

const errorText: TextStyle = {
  flex: 1,
  fontSize: 13,
  lineHeight: 18,
  color: colors.error,
}

const textField: ViewStyle = {
  marginTop: 16,
}

const optionsRow: ViewStyle = {
  flexDirection: "row",
  justifyContent: "space-between",
  alignItems: "center",
  marginTop: 16,
}

const rememberMe: ViewStyle = {
  flexDirection: "row",
  alignItems: "center",
}

const checkbox: ViewStyle = {
  width: 20,
  height: 20,
  borderRadius: 6,
  borderWidth: 1.5,
  borderColor: colors.design.inputText,
  alignItems: "center",
  justifyContent: "center",
  marginRight: 8,
}

const checkboxChecked: ViewStyle = {
  backgroundColor: colors.theme,
  borderColor: colors.theme,
}

const rememberMeText: TextStyle = {
  fontSize: 14,
  lineHeight: 20,
  color: colors.design.heading,
}

const forgotPassword: TextStyle = {
  fontFamily: typography.primary.medium,
  fontSize: 14,
  lineHeight: 20,
  color: colors.theme,
}

const loginButton: ViewStyle = {
  height: 52,
  borderRadius: 26,
  backgroundColor: colors.theme,
  alignItems: "center",
  justifyContent: "center",
  marginTop: 24,
  shadowColor: colors.theme,
  shadowOffset: { width: 0, height: 6 },
  shadowOpacity: 0.25,
  shadowRadius: 12,
  elevation: 4,
}

const loginButtonText: TextStyle = {
  fontFamily: typography.primary.semiBold,
  fontSize: 16,
  lineHeight: 22,
  color: colors.white,
}

const footer: ViewStyle = {
  flexDirection: "row",
  justifyContent: "center",
  alignItems: "center",
  flexWrap: "wrap",
  marginTop: 24,
}

const footerText: TextStyle = {
  fontSize: 14,
  lineHeight: 20,
  color: colors.design.msgMuted,
}

const footerLink: TextStyle = {
  fontFamily: typography.primary.semiBold,
  fontSize: 14,
  lineHeight: 20,
  color: colors.theme,
  marginLeft: 5,
}

export const Styles = StyleSheet.create({
  screenContentContainer,
  sheet,
  heading,
  subheading,
  errorBox,
  errorText,
  textField,
  optionsRow,
  rememberMe,
  checkbox,
  checkboxChecked,
  rememberMeText,
  forgotPassword,
  loginButton,
  loginButtonText,
  footer,
  footerText,
  footerLink,
})
