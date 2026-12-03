/**
 * A full-screen layer over the whole app, used instead of React Native's Modal.
 *
 * Why: on Android the app draws edge to edge, and a Modal is a separate window that never hears about the
 * keyboard, so a text box near the bottom stays hidden behind it. This layer is drawn in the app's own window
 * (through react-native-paper's Portal, set up by PaperProvider in index.js), where the keyboard is reported
 * and KeyboardAvoidingView can lift the text box above it.
 *
 * Like a Modal it closes with the Android back button (and Escape in a browser), fades or slides in, and a
 * layer opened later sits above one opened earlier.
 */
import React, { ReactNode, useEffect, useState } from "react"
import { BackHandler, Platform, StyleSheet, useWindowDimensions, ViewStyle } from "react-native"
import { Portal } from "react-native-paper"
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated"
import { scheduleOnRN } from "react-native-worklets"

export interface OverlayProps {
  visible: boolean
  /** The back button or Escape was pressed */
  onRequestClose?: () => void
  /** "fade" in place, or "slide" up from the bottom */
  animation?: "fade" | "slide"
  style?: ViewStyle
  children: ReactNode
}

const OPEN_MS = 260
const CLOSE_MS = 200

// Open layers, newest last. In a browser every layer hears Escape, so only the newest one acts on it.
const openLayers: object[] = []

export function Overlay({ visible, onRequestClose, animation = "fade", style, children }: OverlayProps) {
  const { height } = useWindowDimensions()
  // Stays on screen while it animates closed
  const [mounted, setMounted] = useState(visible)
  const progress = useSharedValue(0)

  useEffect(() => {
    if (visible) {
      setMounted(true)
      progress.value = withTiming(1, { duration: OPEN_MS, easing: Easing.out(Easing.cubic) })
    } else {
      progress.value = withTiming(0, { duration: CLOSE_MS, easing: Easing.in(Easing.quad) }, (finished) => {
        if (finished) scheduleOnRN(setMounted, false)
      })
    }
  }, [visible, progress])

  // The newest layer hears the back button first, so it closes before the one under it
  useEffect(() => {
    if (!visible || !onRequestClose) return
    if (Platform.OS === "web") {
      const layer = {}
      openLayers.push(layer)
      const onKey = (event: KeyboardEvent) => {
        if (event.key === "Escape" && openLayers[openLayers.length - 1] === layer) onRequestClose()
      }
      document.addEventListener("keydown", onKey)
      return () => {
        document.removeEventListener("keydown", onKey)
        openLayers.splice(openLayers.indexOf(layer), 1)
      }
    }
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      onRequestClose()
      return true
    })
    return () => subscription.remove()
  }, [visible, onRequestClose])

  const animatedStyle = useAnimatedStyle(() =>
    animation === "slide"
      ? { transform: [{ translateY: (1 - progress.value) * height }] }
      : { opacity: progress.value },
  )

  if (!mounted) return null

  // Only placed in the Portal while open, so a layer opened later always lands on top
  return (
    <Portal>
      <Animated.View
        style={[StyleSheet.absoluteFill, style, animatedStyle]}
        pointerEvents={visible ? "auto" : "none"}
        accessibilityViewIsModal
      >
        {children}
      </Animated.View>
    </Portal>
  )
}
