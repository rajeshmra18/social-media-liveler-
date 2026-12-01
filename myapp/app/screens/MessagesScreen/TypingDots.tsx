import React, { useEffect, useRef } from "react"
import { Animated, Platform, View, ViewStyle } from "react-native"
import { colors } from "../../theme"

const DOTS = [0, 1, 2]

/** Three dots bouncing one after the other, shown while the other person is typing */
export function TypingDots() {
  const bounces = useRef(DOTS.map(() => new Animated.Value(0))).current

  useEffect(() => {
    const useNativeDriver = Platform.OS !== "web"
    const loop = Animated.loop(
      Animated.stagger(
        140,
        bounces.map((bounce) =>
          Animated.sequence([
            Animated.timing(bounce, { toValue: 1, duration: 260, useNativeDriver }),
            Animated.timing(bounce, { toValue: 0, duration: 260, useNativeDriver }),
            Animated.delay(280),
          ]),
        ),
      ),
    )
    loop.start()
    return () => loop.stop()
  }, [bounces])

  return (
    <View style={$row}>
      {bounces.map((bounce, index) => (
        <Animated.View
          key={index}
          style={[
            $dot,
            {
              opacity: bounce.interpolate({ inputRange: [0, 1], outputRange: [0.45, 1] }),
              transform: [{ translateY: bounce.interpolate({ inputRange: [0, 1], outputRange: [0, -4] }) }],
            },
          ]}
        />
      ))}
    </View>
  )
}

const $row: ViewStyle = {
  flexDirection: "row",
  alignItems: "center",
  gap: 5,
  height: 21,
}

const $dot: ViewStyle = {
  width: 7,
  height: 7,
  borderRadius: 3.5,
  backgroundColor: colors.theme,
}
