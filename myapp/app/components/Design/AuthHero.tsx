import React, { useId } from "react"
import { Image, ImageStyle, TextStyle, View, ViewStyle } from "react-native"
import Svg, { Circle, Defs, LinearGradient, Rect, Stop } from "react-native-svg"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { colors } from "../../theme"
import { Text } from "../Text"
import { designLogo } from "../../../assets/design"

export interface AuthHeroProps {
  /** Height without the status bar. The sheet below rises over the last part of it. */
  height: number
  /** A short line under the logo */
  tagline?: string
}

/** The red top of the log in and sign up pages: the logo on a gradient with soft light circles. */
export function AuthHero({ height, tagline }: AuthHeroProps) {
  const insets = useSafeAreaInsets()
  const total = height + insets.top
  // Earlier pages stay mounted under this one; on the web two gradients with one name would clash
  const gradient = `authHero${useId().replace(/:/g, "")}`

  return (
    <View style={{ height: total }}>
      <Svg width="100%" height={total} style={$background}>
        <Defs>
          <LinearGradient id={gradient} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={colors.theme} />
            <Stop offset="0.55" stopColor="#C8102E" />
            <Stop offset="1" stopColor="#F25A6E" />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height={total} fill={`url(#${gradient})`} />
        <Circle cx="92%" cy="36" r="84" fill="#FFFFFF" fillOpacity={0.08} />
        <Circle cx="4%" cy={total - 34} r="64" fill="#FFFFFF" fillOpacity={0.07} />
        <Circle cx="76%" cy={total - 52} r="20" fill="#FFFFFF" fillOpacity={0.09} />
        <Circle cx="22%" cy={insets.top + 34} r="10" fill="#FFFFFF" fillOpacity={0.12} />
      </Svg>
      {/* The bottom padding keeps the logo clear of the sheet that rises over the hero */}
      <View style={[$content, { paddingTop: insets.top }]}>
        <Image source={designLogo} style={$logo} resizeMode="contain" accessibilityLabel="Liveler" />
        {!!tagline && <Text text={tagline} style={$tagline} />}
      </View>
    </View>
  )
}

const $background: ViewStyle = {
  position: "absolute",
  top: 0,
  left: 0,
}

const $content: ViewStyle = {
  flex: 1,
  alignItems: "center",
  justifyContent: "center",
  paddingBottom: 28,
  paddingHorizontal: 24,
}

const $logo: ImageStyle = {
  width: 172,
  height: 54,
}

const $tagline: TextStyle = {
  color: colors.white,
  opacity: 0.92,
  fontSize: 14,
  lineHeight: 20,
  marginTop: 6,
  textAlign: "center",
}
