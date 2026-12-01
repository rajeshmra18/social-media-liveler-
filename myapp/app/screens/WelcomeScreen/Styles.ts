import { ImageStyle, TextStyle, ViewStyle, StyleSheet } from "react-native"
import { colors, spacing } from "../../theme"
import { normalizeDimensions, SCALER } from "../../utils"

const screenContentContainer: ViewStyle = {
  // flex: 1,
  paddingVertical: spacing.large,
  paddingHorizontal: spacing.large,
  backgroundColor: colors.background,
}

const logo: ImageStyle = {
  height: normalizeDimensions(60),
  width: normalizeDimensions(60),
  alignSelf: "center",
  marginBottom: spacing.micro,
}

const title: TextStyle = {
  fontFamily: "Product Sans",
  fontWeight: "700",
  color: colors.theme,
  marginBottom: spacing.tiny,
  alignSelf: "center",
}

const welcome: ImageStyle = {
  height: normalizeDimensions(233),
  width: "100%",
  opacity:  0.8,
  marginBottom: spacing.tiny,
}

const subTitle: TextStyle = {
  fontFamily: "Product Sans",
  fontWeight: "700",
  color: colors.theme,
  alignSelf: "center",
  marginBottom: spacing.tiny,
}

const text: TextStyle = {
  fontFamily: "Product Sans",
  fontWeight: "300",
  color: colors.text,
  alignItems: "center",
  textAlign: "center",
  marginBottom: spacing.small,
}

const button: TextStyle = {
  backgroundColor: colors.theme,
  borderRadius: 20,
  alignSelf: "center",
  width: "80%",
  marginBottom: spacing.small,
}

const arrow: ImageStyle = {
  position: "absolute",
  right: 10,
  height: normalizeDimensions(13),
  width: normalizeDimensions(20),
}

const signIn: ViewStyle = {
  flex: 1,
  flexDirection: "row",
  alignSelf: "center",
  marginBottom: spacing.tiny,
}

const signInText1: TextStyle = {
  fontFamily: "Noto Sans",
  color: colors.text,
}

const signInText2: TextStyle = {
  marginLeft: spacing.tiny,
  fontFamily: "Noto Sans",
  color: colors.theme,
  textDecorationLine: "underline",
}

export const Styles = StyleSheet.create({
  screenContentContainer,
  logo,
  title,
  welcome,
  subTitle,
  text,
  button,
  arrow,
  signIn,
  signInText1,
  signInText2,
});
