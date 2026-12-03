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
  intro: {
    marginTop: spacing.small,
    color: colors.textDim,
    fontSize: Normalize(13),
    lineHeight: Normalize(20),
  },
  topic: {
    marginTop: spacing.large,
  },
  topicHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: spacing.extraSmall,
  },
  topicIcon: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
    marginRight: spacing.small,
    backgroundColor: colors.lineSeperator,
  },
  topicTitle: {
    color: colors.theme,
    fontSize: Normalize(14),
    lineHeight: Normalize(20),
    fontWeight: "700",
  },
  card: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.cardSeperator,
    overflow: "hidden",
  },
  question: {
    backgroundColor: colors.background,
    paddingVertical: 2,
  },
  questionDivider: {
    borderTopWidth: 1,
    borderTopColor: colors.cardSeperator,
  },
  questionTitle: {
    color: colors.design.heading,
    fontSize: Normalize(13),
    lineHeight: Normalize(19),
    fontWeight: "600",
  },
  answer: {
    paddingHorizontal: spacing.medium,
    paddingBottom: spacing.medium,
    color: colors.textDim,
    fontSize: Normalize(13),
    lineHeight: Normalize(20),
  },
  contactCard: {
    marginTop: spacing.extraLarge,
    padding: spacing.medium,
    borderRadius: 12,
    backgroundColor: colors.lineSeperator,
    alignItems: "center",
  },
  contactTitle: {
    color: colors.design.heading,
    fontSize: Normalize(14),
    lineHeight: Normalize(20),
    fontWeight: "700",
  },
  contactText: {
    marginTop: spacing.extraSmall,
    color: colors.textDim,
    fontSize: Normalize(12),
    lineHeight: Normalize(18),
    textAlign: "center",
  },
  contactButton: {
    marginTop: spacing.small,
    paddingVertical: spacing.small,
    paddingHorizontal: spacing.large,
    borderRadius: 20,
    backgroundColor: colors.theme,
  },
  contactButtonText: {
    color: colors.white,
    fontSize: Normalize(13),
    fontWeight: "700",
  },
})
