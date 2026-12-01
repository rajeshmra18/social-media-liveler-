import { TextStyle, ViewStyle, StyleSheet } from "react-native"
import { colors, typography } from "../../theme"

export const CARD_MAX_WIDTH = 420

const modal: ViewStyle = {
  justifyContent: "center",
  alignItems: "center",
  margin: 0,
  paddingHorizontal: 16,
}

const card: ViewStyle = {
  width: "100%",
  maxWidth: CARD_MAX_WIDTH,
  borderRadius: 20,
  backgroundColor: colors.white,
  padding: 16,
  shadowColor: colors.black,
  shadowOffset: { width: 0, height: 4 },
  shadowOpacity: 0.2,
  shadowRadius: 12,
  elevation: 8,
}

const header: ViewStyle = {
  flexDirection: "row",
  alignItems: "center",
  marginBottom: 12,
}

const title: TextStyle = {
  flex: 1,
  fontFamily: typography.primary.semiBold,
  fontSize: 18,
  lineHeight: 24,
  color: colors.design.heading,
}

const close: ViewStyle = {
  width: 32,
  height: 32,
  borderRadius: 16,
  backgroundColor: "#F2F2F4",
  alignItems: "center",
  justifyContent: "center",
  marginLeft: 10,
}

const pressed: ViewStyle = {
  opacity: 0.7,
}

const scroll: ViewStyle = {
  flexShrink: 1,
}

const titleInput: TextStyle = {
  height: 46,
  borderWidth: 1,
  borderColor: colors.design.inputBorder,
  borderRadius: 12,
  paddingHorizontal: 14,
  fontSize: 15,
  color: colors.design.heading,
  marginBottom: 12,
}

const frame: ViewStyle = {
  alignSelf: "center",
  borderRadius: 16,
  overflow: "hidden",
  backgroundColor: "#16161A",
}

const empty: ViewStyle = {
  alignItems: "center",
  justifyContent: "center",
  paddingHorizontal: 16,
  borderWidth: 1.5,
  borderStyle: "dashed",
  borderColor: colors.theme,
  backgroundColor: "#FBF3F4",
}

const emptyIcon: ViewStyle = {
  width: 56,
  height: 56,
  borderRadius: 28,
  backgroundColor: colors.design.cardPink,
  alignItems: "center",
  justifyContent: "center",
  marginBottom: 10,
}

const emptyTitle: TextStyle = {
  fontFamily: typography.primary.semiBold,
  fontSize: 15,
  lineHeight: 20,
  color: colors.theme,
}

const hint: TextStyle = {
  fontSize: 12,
  lineHeight: 17,
  color: colors.design.cardLabel,
  textAlign: "center",
  marginTop: 6,
}

const change: ViewStyle = {
  alignSelf: "center",
  flexDirection: "row",
  alignItems: "center",
  gap: 6,
  paddingVertical: 8,
  marginTop: 4,
}

const changeText: TextStyle = {
  fontFamily: typography.primary.medium,
  fontSize: 13,
  lineHeight: 18,
  color: colors.theme,
}

const error: TextStyle = {
  fontSize: 13,
  lineHeight: 18,
  color: colors.error,
  marginTop: 10,
}

const actions: ViewStyle = {
  flexDirection: "row",
  gap: 10,
  marginTop: 14,
}

const action: ViewStyle = {
  flex: 1,
  flexDirection: "row",
  gap: 8,
  height: 44,
  borderRadius: 12,
  alignItems: "center",
  justifyContent: "center",
}

const actionRed: ViewStyle = {
  backgroundColor: colors.theme,
}

const actionRedText: TextStyle = {
  fontFamily: typography.primary.semiBold,
  fontSize: 14,
  lineHeight: 20,
  color: colors.white,
}

const actionQuiet: ViewStyle = {
  backgroundColor: "#F2F2F4",
}

const actionQuietText: TextStyle = {
  fontFamily: typography.primary.medium,
  fontSize: 14,
  lineHeight: 20,
  color: colors.design.heading,
}

export const Styles = StyleSheet.create({
  modal,
  card,
  header,
  title,
  close,
  pressed,
  scroll,
  titleInput,
  frame,
  empty,
  emptyIcon,
  emptyTitle,
  hint,
  change,
  changeText,
  error,
  actions,
  action,
  actionRed,
  actionRedText,
  actionQuiet,
  actionQuietText,
});
