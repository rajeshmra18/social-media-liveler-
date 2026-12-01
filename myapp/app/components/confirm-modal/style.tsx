import { StyleSheet, TextStyle, ViewStyle } from "react-native"
import { colors, spacing } from "../../theme"
import { Normalize, normalizeDimensions } from "../../utils"

const container: ViewStyle = {
  flexDirection: 'column',
  borderRadius: 20,
  borderWidth: 0,
  backgroundColor: colors.white,
  paddingVertical: 20,
  paddingHorizontal: 16,
  shadowColor: colors.black,
  shadowOffset: { width: 0, height: 4 },
  shadowOpacity: 0.2,
  shadowRadius: 12,
  elevation: 8,
}

const title: TextStyle = {
  marginHorizontal: spacing.small,
  marginBottom: 6,
  color: colors.design.heading,
  fontSize: 17,
  lineHeight: 24,
  fontWeight: "600",
  textAlign: "center"
}

const buttonContainer: ViewStyle = {
  flexDirection: 'row',
  marginTop: 16,
  justifyContent: "center"
}

// Both buttons share the row evenly; the preset gives them their colours
const buttonView: ViewStyle = {
  flex: 1,
  minHeight: 44,
  marginHorizontal: 6,
}

const buttonText: TextStyle = {
  color: colors.white,
  fontSize: 15,
  textAlign: "center"
}

const cancelText: TextStyle = {
  color: colors.theme,
  fontSize: 15,
  textAlign: "center"
}

export const Styles = StyleSheet.create({
  container,
  title,
  buttonContainer,
  buttonView,
  buttonText,
  cancelText,
});