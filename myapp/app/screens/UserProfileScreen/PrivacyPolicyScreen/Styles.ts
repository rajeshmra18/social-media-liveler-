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
  text: {
    marginVertical: spacing.medium,
    color: colors.textDim,
    fontSize: Normalize(12),
    lineHeight: Normalize(18),
    fontWeight: "400",
  },
  optionContainer: {
    flexDirection: "row",
    justifyContent: "space-between",
    // backgroundColor: "blue",
    alignItems: "center",
  },
  optionText: {
    marginVertical: spacing.medium,
    // margin: spacing.extraSmall,
    color: colors.textDim,
    fontSize: Normalize(12),
    lineHeight: Normalize(18),
    fontWeight: "900",
  },
  seperator: {
    borderTopWidth: 0.5,
    borderTopColor: colors.textDim,
  },
  versionContainer: {
    justifyContent: "center",
    // backgroundColor: "blue",
    alignItems: "center",
  },
  updated: {
    marginTop: spacing.extraSmall,
    color: colors.textDim,
    fontSize: Normalize(11),
    lineHeight: Normalize(16),
  },
  intro: {
    marginTop: spacing.small,
    padding: spacing.medium,
    borderRadius: 12,
    backgroundColor: colors.lineSeperator,
    color: colors.design.heading,
    fontSize: Normalize(13),
    lineHeight: Normalize(20),
  },
  section: {
    marginTop: spacing.large,
  },
  sectionHeading: {
    marginBottom: spacing.extraSmall,
    color: colors.theme,
    fontSize: Normalize(14),
    lineHeight: Normalize(20),
    fontWeight: "700",
  },
  bulletRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    marginTop: spacing.extraSmall,
  },
  bulletDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginTop: Normalize(8),
    marginRight: spacing.small,
    backgroundColor: colors.theme,
  },
  bulletText: {
    flex: 1,
    color: colors.design.heading,
    fontSize: Normalize(13),
    lineHeight: Normalize(20),
  },
  paragraph: {
    marginTop: spacing.extraSmall,
    color: colors.design.heading,
    fontSize: Normalize(13),
    lineHeight: Normalize(20),
  },
})
