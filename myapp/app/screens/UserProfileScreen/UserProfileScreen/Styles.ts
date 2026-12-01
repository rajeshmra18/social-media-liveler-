import { ImageStyle, TextStyle, ViewStyle, StyleSheet } from "react-native"
import { colors, spacing, typography } from "../../../theme"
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
  page: {
    paddingHorizontal: 16,
    paddingTop: 22,
    paddingBottom: 30,
  },
  stats: {
    marginBottom: -12,
  },
  version: {
    textAlign: "center",
    fontSize: Normalize(12),
    color: colors.textDim2,
    marginTop: 24,
  },
  headingText,
  subContainer: {
    marginHorizontal: spacing.large,
    marginVertical: spacing.small,
  },
  text: {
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
  modalScreen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: "#F0F0F0",
    backgroundColor: colors.white,
  },
  modalBack: {
    width: 36,
    alignItems: "center",
  },
  modalTitle: {
    fontFamily: typography.primary.semiBold,
    fontSize: 17,
    lineHeight: 24,
    color: colors.design.heading,
  },
  modalBody: {
    padding: 16,
  },
})
