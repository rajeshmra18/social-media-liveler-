/**
 * The opening animation. It starts as an exact copy of the phone's own splash screen (the Liveler mark,
 * 140 wide, in the middle of the red screen), so the switch from one to the other cannot be seen. Then:
 * the mark gives a small bounce and rises, two soft rings spread out from it, and the "Liveler" name
 * slides up underneath. Once the app behind it is ready, the whole thing grows a little and fades away.
 *
 * When the phone is set to reduce motion, the name simply appears and the screen fades out.
 */
import React, { useCallback, useEffect, useRef, useState } from "react"
import { Image, StyleSheet, View } from "react-native"
import { StatusBar } from "expo-status-bar"
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
} from "react-native-reanimated"
import { scheduleOnRN } from "react-native-worklets"
import { colors } from "../theme"

const markImage = require("../../assets/images/splash-mark.png")
const nameImage = require("../../assets/images/splash-wordmark.png")

// Must match "imageWidth" of the expo-splash-screen plugin in app.json
const MARK_WIDTH = 140
const MARK_HEIGHT = (MARK_WIDTH * 424) / 564
const NAME_WIDTH = 132
const NAME_HEIGHT = (NAME_WIDTH * 130) / 523
// How far the mark rises to make room for the name, and the gap between them
const RISE = 30
const GAP = 18
const RING_SIZE = 190

// The shortest time the animation plays, even when the app is ready sooner
const INTRO_MS = 1400
const OUTRO_MS = 420

const easeOut = Easing.out(Easing.cubic)

interface AnimatedSplashProps {
  /** True once the app behind is ready to be shown */
  ready: boolean
  /** Hides the phone's own splash screen, which is shown until this one has drawn itself */
  hideNativeSplash: () => Promise<void> | void
  /** Called after the animation has faded away, so it can be removed */
  onFinish: () => void
}

function Ring({ delay, play }: { delay: number; play: boolean }) {
  const progress = useSharedValue(0)

  useEffect(() => {
    if (play) progress.value = withDelay(delay, withTiming(1, { duration: 1200, easing: easeOut }))
  }, [play, delay, progress])

  const style = useAnimatedStyle(() => ({
    opacity: progress.value === 0 ? 0 : 0.45 * (1 - progress.value),
    transform: [{ translateY: -RISE * Math.min(progress.value * 2, 1) }, { scale: 0.55 + progress.value * 1.75 }],
  }))

  return <Animated.View pointerEvents="none" style={[styles.ring, style]} />
}

export function AnimatedSplash({ ready, hideNativeSplash, onFinish }: AnimatedSplashProps) {
  const reduceMotion = useReducedMotion()
  const [started, setStarted] = useState(false)
  const [introDone, setIntroDone] = useState(false)
  const nativeHidden = useRef(false)

  const markScale = useSharedValue(1)
  const markRise = useSharedValue(0)
  const nameShow = useSharedValue(0)
  const outro = useSharedValue(0)

  // The phone's splash stays until the mark has been drawn here, then this takes over
  const takeOver = useCallback(() => {
    if (nativeHidden.current) return
    nativeHidden.current = true
    Promise.resolve(hideNativeSplash()).catch(() => {})
    setStarted(true)
  }, [hideNativeSplash])

  // In case the picture never reports it has loaded
  useEffect(() => {
    const timer = setTimeout(takeOver, 600)
    return () => clearTimeout(timer)
  }, [takeOver])

  useEffect(() => {
    if (!started) return
    if (reduceMotion) {
      markRise.value = RISE
      nameShow.value = withTiming(1, { duration: 200 })
    } else {
      markScale.value = withSequence(
        withTiming(0.88, { duration: 180, easing: Easing.inOut(Easing.quad) }),
        withSpring(1, { damping: 8, stiffness: 160, mass: 0.8 }),
      )
      markRise.value = withDelay(220, withTiming(RISE, { duration: 520, easing: easeOut }))
      nameShow.value = withDelay(420, withTiming(1, { duration: 520, easing: easeOut }))
    }
    const timer = setTimeout(() => setIntroDone(true), reduceMotion ? 500 : INTRO_MS)
    return () => clearTimeout(timer)
  }, [started, reduceMotion, markScale, markRise, nameShow])

  useEffect(() => {
    if (!ready || !introDone) return
    outro.value = withTiming(1, { duration: OUTRO_MS, easing: Easing.in(Easing.quad) }, (finished) => {
      if (finished) scheduleOnRN(onFinish)
    })
  }, [ready, introDone, outro, onFinish])

  const screenStyle = useAnimatedStyle(() => ({ opacity: 1 - outro.value }))

  const groupStyle = useAnimatedStyle(() => ({
    transform: [{ scale: 1 + (reduceMotion ? 0 : outro.value * 0.12) }],
  }))

  const markStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: -markRise.value }, { scale: markScale.value }],
  }))

  const nameStyle = useAnimatedStyle(() => ({
    opacity: nameShow.value,
    transform: [{ translateY: (1 - nameShow.value) * 16 }],
  }))

  return (
    <Animated.View style={[styles.screen, screenStyle]}>
      <StatusBar style="light" />
      <Animated.View style={[styles.center, groupStyle]}>
        {!reduceMotion && (
          <>
            <Ring delay={200} play={started} />
            <Ring delay={560} play={started} />
          </>
        )}
        <Animated.View style={markStyle}>
          <Image source={markImage} style={styles.mark} onLoad={takeOver} fadeDuration={0} />
        </Animated.View>
        <Animated.View style={[styles.nameBox, nameStyle]}>
          <Image source={nameImage} style={styles.name} fadeDuration={0} accessibilityLabel="Liveler" />
        </Animated.View>
      </Animated.View>
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  screen: {
    ...StyleSheet.absoluteFill,
    backgroundColor: colors.splash,
    zIndex: 1000,
    elevation: 1000,
  },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  mark: {
    width: MARK_WIDTH,
    height: MARK_HEIGHT,
  },
  nameBox: {
    position: "absolute",
    top: "50%",
    marginTop: MARK_HEIGHT / 2 - RISE + GAP,
  },
  name: {
    width: NAME_WIDTH,
    height: NAME_HEIGHT,
  },
  ring: {
    position: "absolute",
    width: RING_SIZE,
    height: RING_SIZE,
    borderRadius: RING_SIZE / 2,
    borderWidth: 2,
    borderColor: "#FFFFFF",
  },
})
