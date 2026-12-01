import { ViewStyle, StyleSheet } from "react-native"
import { colors, typography } from "../../../theme"
import { Normalize } from "../../../utils"

const screenContentContainer: ViewStyle = {
  backgroundColor: colors.background,
}

export const Styles = StyleSheet.create({
  screenContentContainer,
  page: {
    paddingHorizontal: 16,
    paddingTop: 22,
    paddingBottom: 30,
  },
  formCard: {
    backgroundColor: colors.white,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#F0F0F0",
    padding: 18,
    shadowColor: colors.black,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 2,
  },
  input: {
    backgroundColor: colors.white,
    marginBottom: 14,
  },
  inputOutline: {
    borderRadius: 12,
  },
  errorText: {
    color: colors.error,
    marginBottom: 8,
  },
  saveButton: {
    marginTop: 6,
    backgroundColor: colors.theme,
    borderRadius: 24,
    height: 48,
    alignItems: "center",
    justifyContent: "center",
  },
  saveButtonText: {
    color: colors.white,
    fontSize: 16,
    lineHeight: 22,
    fontFamily: typography.primary.medium,
  },
  version: {
    textAlign: "center",
    fontSize: Normalize(12),
    color: colors.textDim2,
    marginTop: 24,
  },
})
