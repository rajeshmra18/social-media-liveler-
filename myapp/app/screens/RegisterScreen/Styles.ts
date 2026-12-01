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
  paddingTop: 28,
  paddingBottom: 28,
}

const heading: TextStyle = {
  fontFamily: typography.primary.bold,
  fontSize: 24,
  lineHeight: 30,
  color: "#222226",
}

const subheading: TextStyle = {
  fontSize: 15,
  lineHeight: 21,
  color: colors.design.msgMuted,
  marginTop: 4,
  marginBottom: 4,
}

const textField: ViewStyle = {
  marginTop: 16,
}

const nameRow: ViewStyle = {
  flexDirection: "row",
  alignItems: "flex-start",
  gap: 12,
  marginTop: 16,
}

const nameField: ViewStyle = {
  flex: 1,
}

const fieldLabel: TextStyle = {
  fontFamily: typography.primary.medium,
  fontSize: 13,
  lineHeight: 18,
  color: colors.design.heading,
  marginBottom: 6,
}

const phoneRow: ViewStyle = {
  flexDirection: "row",
  alignItems: "flex-start",
  gap: 10,
}

const phoneInput: ViewStyle = {
  flex: 1,
}

const fieldError: TextStyle = {
  color: colors.error,
  marginTop: 4,
}

const formError: TextStyle = {
  color: colors.error,
  textAlign: "center",
  marginTop: 16,
}

const dateLine: ViewStyle = {
  flexDirection: "row",
  alignItems: "center",
  borderWidth: 1,
  borderRadius: 14,
  minHeight: 48,
  paddingHorizontal: 14,
  borderColor: colors.design.inputBorder,
  backgroundColor: colors.white,
}

const dateText: TextStyle = {
  marginHorizontal: 0,
  marginVertical: 10,
  fontSize: 16,
}

const dateIcon: TextStyle = {
  width: 18,
  textAlign: "center",
  marginRight: 10,
}

const genderRow: ViewStyle = {
  flexDirection: "row",
  gap: 12,
}

const genderOption: ViewStyle = {
  flex: 1,
  height: 48,
  flexDirection: "row",
  alignItems: "center",
  justifyContent: "center",
  borderWidth: 1,
  borderRadius: 14,
  borderColor: colors.design.inputBorder,
  backgroundColor: colors.white,
}

const genderOptionSelected: ViewStyle = {
  borderColor: colors.theme,
  backgroundColor: colors.design.navHover,
}

const genderText: TextStyle = {
  fontSize: 15,
  lineHeight: 20,
  color: colors.design.heading,
}

const genderTextSelected: TextStyle = {
  fontFamily: typography.primary.semiBold,
  color: colors.theme,
}

const submitButton: ViewStyle = {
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

const submitText: TextStyle = {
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
  marginTop: 20,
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
  textField,
  nameRow,
  nameField,
  fieldLabel,
  phoneRow,
  phoneInput,
  fieldError,
  formError,
  dateLine,
  dateText,
  dateIcon,
  genderRow,
  genderOption,
  genderOptionSelected,
  genderText,
  genderTextSelected,
  submitButton,
  submitText,
  footer,
  footerText,
  footerLink,
})
