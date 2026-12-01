import { ViewStyle, StyleSheet } from "react-native"
import { colors, spacing } from "../../theme"

const screenContentContainer: ViewStyle = {
  flex: 1,
  backgroundColor: colors.background,
}

const body: ViewStyle = {
  flex: 1,
  paddingHorizontal: 16,
  paddingTop: 22,
}

const list: ViewStyle = {
  flex: 1,
}

const footerText: ViewStyle = {
  flex: 1,
  alignItems: 'center',
  justifyContent: 'center',
  marginVertical: spacing.extraLarge
}

export const Styles = StyleSheet.create({
  screenContentContainer,
  body,
  list,
  footerText
});
