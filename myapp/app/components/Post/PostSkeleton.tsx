import React, { useEffect, useRef } from "react"
import { Animated, Easing, View, ViewStyle } from "react-native"
import { colors } from "../../theme"

/**
 * A grey outline of a post that gently pulses while the first posts are loading, so the page
 * does not flash empty and then jump when the real posts arrive.
 */
export function PostSkeleton() {
  const pulse = useRef(new Animated.Value(0.55)).current

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 700, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0.55, duration: 700, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      ]),
    )
    loop.start()
    return () => loop.stop()
  }, [])

  return (
    <Animated.View style={[$card, { opacity: pulse }]}>
      <View style={$header}>
        <View style={$avatar} />
        <View>
          <View style={[$line, { width: 130 }]} />
          <View style={[$line, { width: 80, height: 10 }]} />
        </View>
      </View>
      <View style={$media} />
      <View style={$pills}>
        <View style={$pill} />
        <View style={$pill} />
      </View>
      <View style={[$line, { width: "70%", marginLeft: 14, marginTop: 14, marginBottom: 10 }]} />
    </Animated.View>
  )
}

const BONE = "#ECECF0"

const $card: ViewStyle = {
  backgroundColor: colors.white,
  borderRadius: 24,
  borderWidth: 1,
  borderColor: "#F0F0F0",
  marginBottom: 20,
  paddingBottom: 6,
}

const $header: ViewStyle = {
  flexDirection: "row",
  alignItems: "center",
  paddingHorizontal: 14,
  paddingTop: 14,
  paddingBottom: 12,
}

const $avatar: ViewStyle = {
  width: 46,
  height: 46,
  borderRadius: 23,
  backgroundColor: BONE,
  marginRight: 12,
}

const $line: ViewStyle = {
  height: 14,
  borderRadius: 7,
  backgroundColor: BONE,
  marginVertical: 3,
}

const $media: ViewStyle = {
  marginHorizontal: 12,
  aspectRatio: 1,
  borderRadius: 18,
  backgroundColor: BONE,
}

const $pills: ViewStyle = {
  flexDirection: "row",
  paddingHorizontal: 14,
  paddingTop: 14,
}

const $pill: ViewStyle = {
  width: 70,
  height: 34,
  borderRadius: 17,
  backgroundColor: BONE,
  marginRight: 10,
}
