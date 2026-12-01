import React from "react"
import { Modal, Pressable, StyleSheet, View, ViewStyle } from "react-native"
import { Image } from "expo-image"
import { Gesture, GestureDetector, GestureHandlerRootView } from "react-native-gesture-handler"
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import FontAwesome from "@expo/vector-icons/FontAwesome"
import { colors } from "../../theme"

const MAX_SCALE = 5
const DOUBLE_TAP_SCALE = 2.5

/** How far a picture of this scale may be moved from the middle before its edge shows */
const limit = (scale: number, size: number) => {
  "worklet"
  return Math.max(((scale - 1) * size) / 2, 0)
}

const clamp = (value: number, max: number) => {
  "worklet"
  return Math.min(Math.max(value, -max), max)
}

export interface ImageViewerProps {
  uri: string
  /** Small picture shown while the full one loads */
  thumbnail?: string
  onClose: () => void
}

/**
 * A photo full screen. Pinch to zoom in on the spot between your fingers, drag to move around when
 * zoomed, double-tap to zoom in and double-tap again to zoom out. Letting go while zoomed out
 * further than normal brings the photo back to its normal size.
 */
export function ImageViewer({ uri, thumbnail, onClose }: ImageViewerProps) {
  const insets = useSafeAreaInsets()

  return (
    <Modal visible animationType="fade" onRequestClose={onClose} statusBarTranslucent supportedOrientations={["portrait"]}>
      {/* Gestures inside a popup need their own root view (on Android) */}
      <GestureHandlerRootView style={$screen}>
        <ZoomableImage uri={uri} thumbnail={thumbnail} />
        <Pressable
          onPress={onClose}
          hitSlop={12}
          accessibilityLabel="Close photo"
          style={[$close, { top: insets.top + 12 }]}
        >
          <FontAwesome name="times" size={22} color={colors.white} />
        </Pressable>
      </GestureHandlerRootView>
    </Modal>
  )
}

function ZoomableImage({ uri, thumbnail }: { uri: string; thumbnail?: string }) {
  // Size of the area, to find its middle
  const width = useSharedValue(0)
  const height = useSharedValue(0)

  const scale = useSharedValue(1)
  const x = useSharedValue(0)
  const y = useSharedValue(0)

  // Where things were when a gesture began
  const startScale = useSharedValue(1)
  const startX = useSharedValue(0)
  const startY = useSharedValue(0)
  const focusX = useSharedValue(0)
  const focusY = useSharedValue(0)

  const reset = () => {
    "worklet"
    scale.value = withTiming(1)
    x.value = withTiming(0)
    y.value = withTiming(0)
  }

  const settle = () => {
    "worklet"
    if (scale.value < 1) {
      reset()
      return
    }
    x.value = withTiming(clamp(x.value, limit(scale.value, width.value)))
    y.value = withTiming(clamp(y.value, limit(scale.value, height.value)))
  }

  const pinch = Gesture.Pinch()
    .onStart((event) => {
      startScale.value = scale.value
      startX.value = x.value
      startY.value = y.value
      // Where the fingers are, measured from the middle of the area
      focusX.value = event.focalX - width.value / 2
      focusY.value = event.focalY - height.value / 2
    })
    .onUpdate((event) => {
      const next = Math.min(Math.max(startScale.value * event.scale, 0.6), MAX_SCALE)
      const ratio = next / startScale.value
      // Keep the spot that was between the fingers at the start between them, as they move
      const nowX = event.focalX - width.value / 2
      const nowY = event.focalY - height.value / 2
      scale.value = next
      x.value = nowX - ratio * (focusX.value - startX.value)
      y.value = nowY - ratio * (focusY.value - startY.value)
    })
    .onEnd(settle)

  const pan = Gesture.Pan()
    // One finger moves the photo; two fingers belong to the pinch, which also follows them as they move
    .maxPointers(1)
    .onStart(() => {
      startX.value = x.value
      startY.value = y.value
    })
    .onUpdate((event) => {
      // A photo at its normal size has nowhere to move to
      if (scale.value <= 1.01) return
      x.value = startX.value + event.translationX
      y.value = startY.value + event.translationY
    })
    .onEnd(settle)

  const doubleTap = Gesture.Tap()
    .numberOfTaps(2)
    .onEnd((event, success) => {
      if (!success) return
      if (scale.value > 1.01) {
        reset()
        return
      }
      // Zoom in on the spot that was tapped
      const spotX = event.x - width.value / 2
      const spotY = event.y - height.value / 2
      scale.value = withTiming(DOUBLE_TAP_SCALE)
      x.value = withTiming(clamp((1 - DOUBLE_TAP_SCALE) * spotX, limit(DOUBLE_TAP_SCALE, width.value)))
      y.value = withTiming(clamp((1 - DOUBLE_TAP_SCALE) * spotY, limit(DOUBLE_TAP_SCALE, height.value)))
    })

  const moving = useAnimatedStyle(() => ({
    transform: [{ translateX: x.value }, { translateY: y.value }, { scale: scale.value }],
  }))

  return (
    <GestureDetector gesture={Gesture.Simultaneous(pinch, pan, doubleTap)}>
      {/* The detector sits on a still view, so finger positions are not thrown off by the zoom */}
      <View
        style={StyleSheet.absoluteFill}
        onLayout={(event) => {
          width.value = event.nativeEvent.layout.width
          height.value = event.nativeEvent.layout.height
        }}
      >
        <Animated.View style={[$fill, moving]}>
          <Image
            source={{ uri }}
            placeholder={thumbnail ? { uri: thumbnail } : undefined}
            placeholderContentFit="contain"
            style={$fill}
            contentFit="contain"
            cachePolicy="memory-disk"
          />
        </Animated.View>
      </View>
    </GestureDetector>
  )
}

const $screen: ViewStyle = { flex: 1, backgroundColor: colors.black }

const $fill = { width: "100%", height: "100%" } as const

const $close: ViewStyle = {
  position: "absolute",
  left: 16,
  width: 42,
  height: 42,
  borderRadius: 21,
  backgroundColor: "rgba(255, 255, 255, 0.18)",
  alignItems: "center",
  justifyContent: "center",
}
