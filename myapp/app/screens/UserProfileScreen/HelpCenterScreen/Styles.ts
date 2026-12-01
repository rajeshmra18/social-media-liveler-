import { ImageStyle, TextStyle, ViewStyle, StyleSheet } from "react-native"
import { colors, spacing } from "../../../theme"
import { Normalize, normalizeDimensions, SCALER } from "../../../utils"

const screenContentContainer: ViewStyle = {
  // flex: 1,
  backgroundColor: colors.background,
}

const headingText: TextStyle = {
  marginTop: spacing.tiny,
  margin: spacing.extraSmall,
  color: colors.textDim,
  fontSize: Normalize(12),
  lineHeight: Normalize(18),
}

export const Styles = StyleSheet.create({
  screenContentContainer,
  headingText,
  subContainer: {
    marginHorizontal: spacing.large,
    marginVertical: spacing.small,
  },
  textHeading: {
    color: colors.link,
    fontSize: Normalize(12),
    lineHeight: Normalize(18),
    fontWeight: "400",
  },
  text: {
    marginVertical: spacing.medium,
    color: colors.textDim,
    fontSize: Normalize(12),
    lineHeight: Normalize(18),
    fontWeight: "400",
  },
  optionText: {
    marginVertical: spacing.medium,
    // margin: spacing.extraSmall,
    color: colors.textDim,
    fontSize: Normalize(12),
    lineHeight: Normalize(18),
    fontWeight: "900",
  },
  versionContainer: {
    justifyContent: "center",
    // backgroundColor: "blue",
    alignItems: "center",
  },
})
