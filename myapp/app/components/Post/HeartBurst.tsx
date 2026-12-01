import React, { memo, useEffect, useRef, useState } from "react"
import { Animated, Easing, StyleSheet, View, ViewStyle } from "react-native"
import Svg, { Defs, Ellipse, LinearGradient, Path, RadialGradient, Stop, Circle } from "react-native-svg"

/** Longest gap between two taps that still counts as a double tap */
const DOUBLE_TAP_MS = 260

/**
 * One tap handler that tells a single tap from a double tap, like Instagram: a single tap waits a
 * moment to make sure no second tap follows. The newest callbacks are always used.
 */
export function useDoubleTap(onSingle: () => void, onDouble: () => void) {
  const latest = useRef({ onSingle, onDouble })
  latest.current = { onSingle, onDouble }
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current)
    },
    [],
  )

  return () => {
    if (timer.current) {
      clearTimeout(timer.current)
      timer.current = null
      latest.current.onDouble()
      return
    }
    timer.current = setTimeout(() => {
      timer.current = null
      latest.current.onSingle()
    }, DOUBLE_TAP_MS)
  }
}

/** How long one burst lasts, from pop to gone */
const DURATION = 1400
const HEART_SIZE = 110

// Pink to hot red to the app's deep red, corner to corner
const PINK = "#FF8FA3"
const HOT = "#FF2D55"
const DEEP = "#9E0813"
const GOLD = "#FFD166"

/** A smooth heart in a 24 by 24 box */
const HEART_PATH =
  "M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"

/**
 * A heart filled with a pink-to-red gradient, a thin white edge so it stands out on any photo,
 * and a glossy white shine. Drawn as vector art, so it stays sharp at any size.
 */
const GradientHeart = memo(function GradientHeart({ size, shine = true }: { size: number; shine?: boolean }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Defs>
        <LinearGradient id="heartFill" x1="0.15" y1="0" x2="0.85" y2="1">
          <Stop offset="0" stopColor={PINK} />
          <Stop offset="0.45" stopColor={HOT} />
          <Stop offset="1" stopColor={DEEP} />
        </LinearGradient>
        <LinearGradient id="heartShine" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#FFFFFF" stopOpacity="0.85" />
          <Stop offset="1" stopColor="#FFFFFF" stopOpacity="0" />
        </LinearGradient>
      </Defs>
      <Path d={HEART_PATH} fill="url(#heartFill)" stroke="#FFFFFF" strokeOpacity={0.9} strokeWidth={0.7} />
      {shine && (
        <>
          <Ellipse cx="7.4" cy="7.6" rx="3.1" ry="1.7" fill="url(#heartShine)" transform="rotate(-35 7.4 7.6)" />
          <Circle cx="10.4" cy="5.9" r="0.55" fill="#FFFFFF" fillOpacity={0.8} />
        </>
      )}
    </Svg>
  )
})

/** A soft pink glow that fades out to nothing at its edge */
const Glow = memo(function Glow({ size }: { size: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100">
      <Defs>
        <RadialGradient id="heartGlow" cx="50" cy="50" r="50" gradientUnits="userSpaceOnUse">
          <Stop offset="0" stopColor={HOT} stopOpacity="0.55" />
          <Stop offset="0.5" stopColor={PINK} stopOpacity="0.22" />
          <Stop offset="1" stopColor={PINK} stopOpacity="0" />
        </RadialGradient>
      </Defs>
      <Circle cx="50" cy="50" r="50" fill="url(#heartGlow)" />
    </Svg>
  )
})

/**
 * The pieces that burst out around the heart: small gradient hearts and gold, pink and white
 * sparkles, each at its own angle and distance. Worked out once, so a burst costs nothing to set up.
 */
const PIECES = Array.from({ length: 12 }, (_, index) => {
  const angle = (index / 12) * Math.PI * 2 - Math.PI / 2 + (index % 2 ? 0.18 : 0)
  const distance = [92, 70, 84, 64][index % 4]
  return {
    key: index,
    x: Math.cos(angle) * distance,
    y: Math.sin(angle) * distance,
    kind: index % 3 === 0 ? "heart" : "dot",
    size: index % 3 === 0 ? 18 : [7, 5, 6][index % 3],
    color: [GOLD, PINK, "#FFFFFF", HOT][index % 4],
    spin: (index % 2 ? 1 : -1) * (20 + (index % 4) * 10),
  }
})

/**
 * A big gradient heart that bursts onto a photo or video when a double tap likes it:
 *  - a pink glow blooms behind it and a ring ripples out,
 *  - the heart pops in with a slight tilt and bounces into place,
 *  - small hearts and sparkles fly out around it,
 *  - it beats twice like a real heart (lub-dub) with a second ripple,
 *  - then it floats up, shrinks and fades away.
 *
 * It plays each time `burst` goes up. Every part is moved by one animated value on the native
 * thread (only position, size, turn and see-through change, which phones animate cheaply), and
 * nothing at all is drawn between bursts, so a long feed of posts pays nothing for it.
 */
export const HeartBurst = memo(function HeartBurst({ burst }: { burst: number }) {
  const progress = useRef(new Animated.Value(0)).current
  const running = useRef<Animated.CompositeAnimation | null>(null)
  const [isPlaying, setIsPlaying] = useState(false)
  // Each burst leans a little to one side, so repeated likes never look identical
  const [tilt, setTilt] = useState(0)

  useEffect(() => {
    if (!burst) return
    running.current?.stop()
    progress.setValue(0)
    setTilt(Math.round(Math.random() * 20 - 10))
    setIsPlaying(true)
    running.current = Animated.timing(progress, {
      toValue: 1,
      duration: DURATION,
      easing: Easing.linear,
      useNativeDriver: true,
    })
    running.current.start(({ finished }) => {
      if (finished) setIsPlaying(false)
    })
  }, [burst])

  useEffect(() => () => running.current?.stop(), [])

  if (!isPlaying) return null

  const at = (inputRange: number[], outputRange: number[] | string[]) =>
    progress.interpolate({ inputRange, outputRange: outputRange as any, extrapolate: "clamp" })

  // Heart: pop and bounce in, beat twice, then float away
  const heartScale = at(
    [0, 0.11, 0.19, 0.26, 0.32, 0.42, 0.47, 0.53, 0.59, 0.78, 1],
    [0, 1.28, 0.88, 1.06, 1, 1, 1.15, 1, 1.1, 1, 0.55],
  )
  const heartOpacity = at([0, 0.05, 0.8, 1], [0, 1, 1, 0])
  const heartRise = at([0, 0.78, 1], [0, 0, -70])
  const heartTurn = at([0, 0.26, 1], [`${tilt * 2}deg`, `${tilt}deg`, `${tilt}deg`])

  // Glow: blooms with the pop, swells with each beat, fades at the end
  const glowScale = at([0, 0.14, 0.47, 0.53, 0.59, 0.8], [0.3, 1, 1.12, 1, 1.08, 1.2])
  const glowOpacity = at([0, 0.1, 0.62, 0.85], [0, 1, 0.8, 0])

  // Two ripples: one with the pop, one with the beat
  const ringOneScale = at([0.04, 0.38], [0.35, 2.1])
  const ringOneOpacity = at([0.04, 0.1, 0.38], [0, 0.9, 0])
  const ringTwoScale = at([0.44, 0.76], [0.6, 1.9])
  const ringTwoOpacity = at([0.44, 0.5, 0.76], [0, 0.7, 0])

  // Pieces: shoot out fast, slow down, twinkle away
  const pieceTravel = at([0.09, 0.2, 0.34, 0.56], [0, 0.6, 0.88, 1])
  const pieceOpacity = at([0.09, 0.14, 0.42, 0.58], [0, 1, 1, 0])
  const pieceScale = at([0.09, 0.22, 0.58], [0.2, 1.1, 0.4])

  return (
    <View pointerEvents="none" style={$center}>
      <Animated.View style={[$layer, { opacity: glowOpacity, transform: [{ scale: glowScale }] }]}>
        <Glow size={240} />
      </Animated.View>

      <Animated.View style={[$ring, $ringWhite, { opacity: ringOneOpacity, transform: [{ scale: ringOneScale }] }]} />
      <Animated.View style={[$ring, $ringPink, { opacity: ringTwoOpacity, transform: [{ scale: ringTwoScale }] }]} />

      {PIECES.map((piece) => (
        <Animated.View
          key={piece.key}
          style={[
            $layer,
            {
              opacity: pieceOpacity,
              transform: [
                { translateX: Animated.multiply(pieceTravel, piece.x) },
                { translateY: Animated.multiply(pieceTravel, piece.y) },
                { rotate: at([0.09, 0.58], ["0deg", `${piece.spin}deg`]) },
                { scale: pieceScale },
              ],
            },
          ]}
        >
          {piece.kind === "heart" ? (
            <GradientHeart size={piece.size} shine={false} />
          ) : (
            <View
              style={[
                $dot,
                { width: piece.size, height: piece.size, borderRadius: piece.size / 2, backgroundColor: piece.color },
              ]}
            />
          )}
        </Animated.View>
      ))}

      <Animated.View
        style={[
          $heart,
          {
            opacity: heartOpacity,
            transform: [{ translateY: heartRise }, { rotate: heartTurn }, { scale: heartScale }],
          },
        ]}
      >
        <GradientHeart size={HEART_SIZE} />
      </Animated.View>
    </View>
  )
})

const $center: ViewStyle = {
  ...StyleSheet.absoluteFill,
  alignItems: "center",
  justifyContent: "center",
  overflow: "hidden",
}

const $layer: ViewStyle = {
  position: "absolute",
}

const $ring: ViewStyle = {
  position: "absolute",
  width: 110,
  height: 110,
  borderRadius: 55,
}

const $ringWhite: ViewStyle = {
  borderWidth: 3,
  borderColor: "rgba(255, 255, 255, 0.95)",
}

const $ringPink: ViewStyle = {
  borderWidth: 2,
  borderColor: PINK,
}

const $dot: ViewStyle = {
  shadowColor: "#FFFFFF",
  shadowOpacity: 0.9,
  shadowRadius: 4,
  shadowOffset: { width: 0, height: 0 },
}

// A soft shadow under the big heart lifts it off the photo
const $heart: ViewStyle = {
  shadowColor: "#000000",
  shadowOpacity: 0.3,
  shadowRadius: 12,
  shadowOffset: { width: 0, height: 6 },
}
