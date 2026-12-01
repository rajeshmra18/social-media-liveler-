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

const messageBox: ViewStyle = {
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

const noticeText: TextStyle = {
  flex: 1,
  fontSize: 13,
  lineHeight: 18,
  color: colors.design.heading,
}

const textField: ViewStyle = {
  marginTop: 16,
}

const hint: TextStyle = {
  fontSize: 13,
  lineHeight: 18,
  color: colors.design.msgMuted,
  marginTop: 12,
}

const mainButton: ViewStyle = {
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

const mainButtonText: TextStyle = {
  fontFamily: typography.primary.semiBold,
  fontSize: 16,
  lineHeight: 22,
  color: colors.white,
}

const links: ViewStyle = {
  alignItems: "center",
  gap: 14,
  marginTop: 24,
}

const link: TextStyle = {
  fontFamily: typography.primary.semiBold,
  fontSize: 14,
  lineHeight: 20,
  color: colors.theme,
}

const linkWaiting: TextStyle = {
  fontFamily: typography.primary.normal,
  color: colors.design.msgMuted,
}

const doneIcon: ViewStyle = {
  width: 64,
  height: 64,
  borderRadius: 32,
  backgroundColor: colors.design.navHover,
  alignItems: "center",
  justifyContent: "center",
  marginBottom: 16,
}

export const Styles = StyleSheet.create({
  screenContentContainer,
  sheet,
  heading,
  subheading,
  messageBox,
  errorText,
  noticeText,
  textField,
  hint,
  mainButton,
  mainButtonText,
  links,
  link,
  linkWaiting,
  doneIcon,
})
