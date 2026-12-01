import { colors, spacing, typography } from "../../theme"
import { StyleSheet } from "react-native"
import { Normalize } from "../../utils"

export default StyleSheet.create({
  tabs: {
    padding: spacing.small,
    alignItems: "flex-start",
  },
  tabContainer: {
    paddingHorizontal: spacing.medium,
    flexDirection: "row",
    alignItems: "center",
    borderBottomWidth: 2,
    justifyContent: "center",
    margin: spacing[5],
  },
  tabTitle: {
    fontSize: Normalize(16),
    fontFamily: typography.primary.normal,
    lineHeight: Normalize(24),
    color: colors.text,
    fontWeight: "700",
  },
})
