import React from "react"
import { TextStyle, View, ViewStyle } from "react-native"
import FontAwesome from "@expo/vector-icons/FontAwesome"
import { colors, typography } from "../../theme"
import { Text } from "../Text"

export interface EmptyNoticeProps {
  icon: React.ComponentProps<typeof FontAwesome>["name"]
  text: string
}

/** Pink circle with an icon and a line of text, for pages that have nothing to show yet */
export function EmptyNotice(props: EmptyNoticeProps) {
  return (
    <View style={$wrap}>
      <View style={$circle}>
        <FontAwesome name={props.icon} size={36} color={colors.theme} />
      </View>
      <Text text={props.text} style={$text} />
    </View>
  )
}

const $wrap: ViewStyle = {
  alignItems: "center",
  justifyContent: "center",
  paddingVertical: 50,
}

const $circle: ViewStyle = {
  width: 96,
  height: 96,
  borderRadius: 48,
  backgroundColor: colors.design.cardPink,
  alignItems: "center",
  justifyContent: "center",
  marginBottom: 14,
}

const $text: TextStyle = {
  fontFamily: typography.primary.medium,
  fontSize: 16,
  color: colors.design.heading,
  textAlign: "center",
}
