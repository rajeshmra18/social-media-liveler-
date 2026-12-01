import React from "react"
import { Pressable, TextStyle, View, ViewStyle } from "react-native"
import FontAwesome from "@expo/vector-icons/FontAwesome"
import { colors, typography } from "../../theme"
import { Text, NewVideo } from ".."
import { translate } from "../../i18n"

export interface SubHeaderVideoScreenProps {
  isVisible: boolean
  setIsVisible: React.Dispatch<React.SetStateAction<boolean>>
}

/** Page title with a red "Upload Ad" button, and the upload popup that the button opens. */
export const SubHeaderVideoScreen = (props: SubHeaderVideoScreenProps) => {
  const { isVisible, setIsVisible } = props

  return (
    <>
      <View style={$row}>
        <View style={$bar} />
        <Text text={translate("BusinessDevelopment.title")} style={$title} numberOfLines={1} />
        <Pressable
          style={({ pressed }) => [$button, pressed && { opacity: 0.85 }]}
          onPress={() => setIsVisible((prev) => !prev)}
        >
          <FontAwesome name="plus" size={12} color={colors.white} />
          <Text text={translate("BusinessDevelopment.uploadVisibleButton")} style={$buttonText} />
        </Pressable>
      </View>
      <NewVideo
        isVisible={isVisible}
        setIsVisible={setIsVisible}
        titleTx={"BusinessDevelopment.uploadTitle"}
        placeholderTx={"BusinessDevelopment.uploadPlaceholder"}
      />
    </>
  )
}

const $row: ViewStyle = {
  flexDirection: "row",
  alignItems: "center",
  marginBottom: 18,
}

const $bar: ViewStyle = {
  width: 4,
  height: 20,
  borderRadius: 2,
  backgroundColor: colors.theme,
  marginRight: 10,
}

const $title: TextStyle = {
  flex: 1,
  fontFamily: typography.primary.semiBold,
  fontSize: 19,
  lineHeight: 26,
  color: colors.design.heading,
}

const $button: ViewStyle = {
  flexDirection: "row",
  alignItems: "center",
  backgroundColor: colors.theme,
  borderRadius: 20,
  paddingVertical: 9,
  paddingHorizontal: 16,
  marginLeft: 10,
}

const $buttonText: TextStyle = {
  fontFamily: typography.primary.medium,
  fontSize: 13,
  color: colors.white,
  marginLeft: 8,
}
