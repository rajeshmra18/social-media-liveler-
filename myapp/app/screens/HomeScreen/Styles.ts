import { ViewStyle, StyleSheet } from "react-native"
import { colors, spacing } from "../../theme"

const screenContentContainer: ViewStyle = {
  flexGrow: 1,
  backgroundColor: colors.background,
}

const list: ViewStyle = {
  paddingHorizontal: 16,
  paddingTop: 22,
  paddingBottom: 40,
}

const section: ViewStyle = {
  marginBottom: 22,
}

const footerText: ViewStyle = {
  flex: 1,
  alignItems: 'center',
  justifyContent: 'center',
  marginVertical: spacing.extraLarge
}

export const Styles = StyleSheet.create({
  screenContentContainer,
  list,
  section,
  footerText,
});
