import React, { ReactNode } from "react"
import { Pressable, TextStyle, View, ViewStyle } from "react-native"
import { Image } from "expo-image"
import { colors, typography } from "../../theme"
import { Text } from "../Text"
import { ApiPostAuthor, mediaUrl } from "../../api/api"
import { designProfile } from "../../../assets/design"

export interface AccountRowProps {
  account: ApiPostAuthor
  /** Small grey line under the name */
  subtitle?: string
  /** Something on the right, like a tick */
  right?: ReactNode
  onPress?: () => void
}

/** One account in a list: photo, name and a line about it */
export function AccountRow({ account, subtitle, right, onPress }: AccountRowProps) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityLabel={account.name}
      style={({ pressed }) => [$row, pressed && { backgroundColor: colors.design.navHover }]}
    >
      <View style={$ring}>
        <Image
          source={account.profile_photo ? { uri: mediaUrl(account.profile_photo) } : designProfile}
          style={$photo}
          contentFit="cover"
          cachePolicy="memory-disk"
        />
      </View>
      <View style={$who}>
        <Text text={account.name} style={$name} numberOfLines={1} />
        {!!subtitle && <Text text={subtitle} style={$subtitle} numberOfLines={1} />}
      </View>
      {right}
    </Pressable>
  )
}

const $row: ViewStyle = {
  flexDirection: "row",
  alignItems: "center",
  paddingVertical: 10,
  paddingHorizontal: 14,
  borderRadius: 16,
}

const $ring = {
  width: 50,
  height: 50,
  borderRadius: 25,
  borderWidth: 2,
  borderColor: colors.theme,
  alignItems: "center",
  justifyContent: "center",
  marginRight: 12,
} as const

const $photo = {
  width: 42,
  height: 42,
  borderRadius: 21,
} as const

const $who: ViewStyle = {
  flex: 1,
}

const $name: TextStyle = {
  fontFamily: typography.primary.semiBold,
  fontSize: 16,
  lineHeight: 21,
  color: colors.design.heading,
}

const $subtitle: TextStyle = {
  fontSize: 13,
  lineHeight: 18,
  color: colors.design.cardLabel,
}
