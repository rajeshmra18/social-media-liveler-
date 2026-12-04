import React from "react"
import { TextStyle, View, ViewStyle } from "react-native"
import { Image } from "expo-image"
import { Text } from "../../components"
import { mediaUrl } from "../../api/api"
import { colors, typography } from "../../theme"

export interface ChatAvatarProps {
  name: string
  photo?: string | null
  size: number
  /** Puts a red ring around it, for a chat with unread messages */
  ringed?: boolean
  /** A green dot at the bottom right: they have the app open now */
  online?: boolean
}

/** Someone's photo, or the first letter of their name when they have none */
export function ChatAvatar({ name, photo, size, ringed, online }: ChatAvatarProps) {
  const round = { width: size, height: size, borderRadius: size / 2 }
  const uri = mediaUrl(photo)

  return (
    <View style={ringed ? [$ring, { borderRadius: size / 2 + 4 }] : undefined}>
      {uri ? (
        <Image source={{ uri }} style={[$photo, round]} contentFit="cover" cachePolicy="memory-disk" />
      ) : (
        <View style={[$letterBox, round]}>
          <Text
            text={name.trim().charAt(0).toUpperCase()}
            style={[$letter, { fontSize: size * 0.42, lineHeight: size * 0.56 }]}
          />
        </View>
      )}
      {online && (
        <View
          style={[$onlineDot, { width: size * 0.27, height: size * 0.27, borderRadius: size * 0.135 }]}
          accessibilityLabel="Online"
        />
      )}
    </View>
  )
}

const $ring: ViewStyle = {
  padding: 2,
  borderWidth: 2,
  borderColor: colors.theme,
}

const $onlineDot: ViewStyle = {
  position: "absolute",
  right: 0,
  bottom: 0,
  minWidth: 10,
  minHeight: 10,
  backgroundColor: colors.design.online,
  borderWidth: 2.5,
  borderColor: colors.white,
}

const $photo = {
  backgroundColor: colors.design.navHover,
}

const $letterBox: ViewStyle = {
  backgroundColor: colors.design.navHover,
  alignItems: "center",
  justifyContent: "center",
}

const $letter: TextStyle = {
  fontFamily: typography.primary.semiBold,
  color: colors.theme,
}
