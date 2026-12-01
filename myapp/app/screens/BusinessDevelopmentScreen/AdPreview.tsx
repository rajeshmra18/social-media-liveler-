import React, { useEffect, useRef, useState } from "react"
import { ActivityIndicator, Pressable, TextStyle, useWindowDimensions, View, ViewStyle } from "react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { useEvent, useEventListener } from "expo"
import { useVideoPlayer, VideoView } from "expo-video"
import Ionicons from "@expo/vector-icons/Ionicons"
import Modal from "react-native-modal"
import moment from "moment"
import { Text } from "../../components"
import { adRatio } from "../../api/api"
import { colors, typography } from "../../theme"

export interface PreviewedAd {
  id: number
  title: string
  url: string
  status?: string
  width?: number | null
  height?: number | null
  created_at?: string
}

const STATUS_LABELS: Record<string, string> = {
  live: "Live",
  approved: "Approved",
  pending: "Pending",
  rejected: "Rejected",
  completed: "Completed",
}

const CARD_MAX_WIDTH = 420

function clock(seconds: number) {
  const whole = Math.max(0, Math.floor(seconds))
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`
}

/** A popup showing one of your ads: its details, the video in its Clips shape, and the controls under it. */
export function AdPreview({ ad, onClose }: { ad?: PreviewedAd; onClose: () => void }) {
  const insets = useSafeAreaInsets()
  const window = useWindowDimensions()
  // Kept until the popup has finished closing, so it does not go blank on the way out
  const [shown, setShown] = useState(ad)

  useEffect(() => {
    if (ad) setShown(ad)
  }, [ad])

  // The shape it has in Clips, and small enough to leave room for the rest on a small phone
  const ratio = shown ? adRatio(shown) : 1
  const frameWidth = Math.min(window.width - 64, CARD_MAX_WIDTH - 32, window.height * 0.5 * ratio)
  const statusLabel = shown?.status ? STATUS_LABELS[shown.status] : undefined

  return (
    <Modal
      isVisible={!!ad}
      onBackdropPress={onClose}
      onBackButtonPress={onClose}
      onModalHide={() => setShown(undefined)}
      backdropOpacity={0.5}
      animationIn={"zoomIn"}
      animationOut={"zoomOut"}
      animationInTiming={250}
      animationOutTiming={200}
      backdropTransitionInTiming={250}
      backdropTransitionOutTiming={200}
      style={$modal}
    >
      {!!shown && (
        <View style={[$card, { maxHeight: window.height - insets.top - insets.bottom - 32 }]}>
          <View style={$header}>
            <View style={$details}>
              <Text text={shown.title} style={$title} numberOfLines={2} />
              <View style={$meta}>
                {!!statusLabel && (
                  <View style={$status}>
                    <Text text={statusLabel} style={$statusText} />
                  </View>
                )}
                {!!shown.created_at && (
                  <Text
                    text={moment(shown.created_at).format("D MMM YYYY, h:mm a")}
                    style={$date}
                    numberOfLines={1}
                  />
                )}
              </View>
            </View>
            <Pressable
              onPress={onClose}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel="Close"
              style={({ pressed }) => [$close, pressed && $pressed]}
            >
              <Ionicons name="close" size={18} color={colors.design.heading} />
            </Pressable>
          </View>
          <AdPlayer key={shown.id} uri={shown.url} width={frameWidth} height={frameWidth / ratio} />
        </View>
      )}
    </Modal>
  )
}

export function AdPlayer({ uri, width, height }: { uri: string; width: number; height: number }) {
  const player = useVideoPlayer(uri, (instance) => {
    instance.timeUpdateEventInterval = 0.25
    instance.muted = true
    instance.play()
  })
  const { status } = useEvent(player, "statusChange", { status: player.status })
  const { isPlaying } = useEvent(player, "playingChange", { isPlaying: player.playing })
  const [position, setPosition] = useState(0)
  const [hasEnded, setHasEnded] = useState(false)
  const [isMuted, setIsMuted] = useState(true)
  const [barWidth, setBarWidth] = useState(0)
  const hasStarted = useRef(false)

  const duration = player.duration

  useEventListener(player, "timeUpdate", ({ currentTime }) => setPosition(currentTime))
  useEventListener(player, "playToEnd", () => {
    setPosition(player.duration)
    setHasEnded(true)
  })

  // On the web the player has no video to start until the view is on the page. Only once, as this
  // also comes after each buffering, when a video the person paused must stay paused.
  useEffect(() => {
    if (status === "readyToPlay" && !hasStarted.current) {
      hasStarted.current = true
      player.play()
    }
  }, [status, player])

  useEffect(() => {
    player.muted = isMuted
  }, [isMuted, player])

  const togglePlay = () => {
    if (hasEnded) {
      setHasEnded(false)
      setPosition(0)
      player.replay()
    } else if (isPlaying) {
      player.pause()
    } else {
      player.play()
    }
  }

  const seek = (x: number) => {
    if (!barWidth || !duration) return
    const next = Math.min(1, Math.max(0, x / barWidth)) * duration
    player.currentTime = next
    setPosition(next)
    if (hasEnded) {
      setHasEnded(false)
      player.play()
    }
  }

  const playIcon = hasEnded ? "refresh" : isPlaying ? "pause" : "play"
  const playLabel = hasEnded ? "Play again" : isPlaying ? "Pause" : "Play"
  const progress = duration > 0 ? Math.min(1, position / duration) : 0

  return (
    <View>
      <Pressable
        onPress={togglePlay}
        accessibilityRole="button"
        accessibilityLabel={playLabel}
        style={[$frame, { width, height }]}
      >
        {/* The video itself ignores touches, so a tap anywhere on it reaches the Pressable around it */}
        <View style={$fill} pointerEvents="none">
          <VideoView
            player={player}
            style={$fill}
            contentFit="cover"
            nativeControls={false}
            allowsPictureInPicture={false}
          />
        </View>
        {status === "loading" ? (
          <View style={$center} pointerEvents="none">
            <ActivityIndicator size="large" color={colors.white} />
          </View>
        ) : status === "error" ? (
          <View style={$center} pointerEvents="none">
            <Text text="This video cannot be played" size="xs" style={$errorText} />
          </View>
        ) : !isPlaying ? (
          <View style={$center} pointerEvents="none">
            <View style={$bigPlay}>
              <Ionicons name={playIcon === "pause" ? "play" : playIcon} size={28} color={colors.white} />
            </View>
          </View>
        ) : null}
      </Pressable>

      <View style={$controls}>
        <Pressable
          onPress={togglePlay}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={playLabel}
          style={({ pressed }) => [$control, pressed && $pressed]}
        >
          <Ionicons name={playIcon} size={18} color={colors.theme} />
        </Pressable>
        <View
          onStartShouldSetResponder={() => true}
          onResponderGrant={(event) => seek(event.nativeEvent.locationX)}
          onResponderMove={(event) => seek(event.nativeEvent.locationX)}
          onLayout={(event) => setBarWidth(event.nativeEvent.layout.width)}
          accessibilityRole="adjustable"
          accessibilityLabel="Video position"
          style={$bar}
        >
          <View style={$track} pointerEvents="none">
            <View style={[$trackFill, { width: `${progress * 100}%` }]} />
          </View>
        </View>
        <Text text={`${clock(position)} / ${clock(duration)}`} style={$time} />
        <Pressable
          onPress={() => setIsMuted((current) => !current)}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={isMuted ? "Turn sound on" : "Turn sound off"}
          style={({ pressed }) => [$control, pressed && $pressed]}
        >
          <Ionicons name={isMuted ? "volume-mute" : "volume-high"} size={18} color={colors.theme} />
        </Pressable>
      </View>
    </View>
  )
}

const $modal: ViewStyle = {
  justifyContent: "center",
  alignItems: "center",
  margin: 0,
  paddingHorizontal: 16,
}

const $card: ViewStyle = {
  width: "100%",
  maxWidth: CARD_MAX_WIDTH,
  borderRadius: 20,
  backgroundColor: colors.white,
  padding: 16,
  shadowColor: colors.black,
  shadowOffset: { width: 0, height: 4 },
  shadowOpacity: 0.2,
  shadowRadius: 12,
  elevation: 8,
}

const $header: ViewStyle = {
  flexDirection: "row",
  alignItems: "flex-start",
  marginBottom: 12,
}

const $details: ViewStyle = {
  flex: 1,
}

const $title: TextStyle = {
  fontFamily: typography.primary.semiBold,
  fontSize: 17,
  lineHeight: 23,
  color: colors.design.heading,
}

const $meta: ViewStyle = {
  flexDirection: "row",
  alignItems: "center",
  gap: 8,
  marginTop: 4,
}

const $status: ViewStyle = {
  backgroundColor: colors.design.cardPink,
  borderRadius: 8,
  paddingHorizontal: 8,
  paddingVertical: 2,
}

const $statusText: TextStyle = {
  fontFamily: typography.primary.semiBold,
  fontSize: 11,
  lineHeight: 15,
  color: colors.theme,
}

const $date: TextStyle = {
  flexShrink: 1,
  fontSize: 12,
  lineHeight: 17,
  color: colors.design.cardLabel,
}

const $close: ViewStyle = {
  width: 32,
  height: 32,
  borderRadius: 16,
  backgroundColor: "#F2F2F4",
  alignItems: "center",
  justifyContent: "center",
  marginLeft: 10,
}

const $pressed: ViewStyle = {
  opacity: 0.7,
}

const $frame: ViewStyle = {
  alignSelf: "center",
  borderRadius: 16,
  overflow: "hidden",
  backgroundColor: "#16161A",
}

const $fill: ViewStyle = {
  width: "100%",
  height: "100%",
}

const $center: ViewStyle = {
  position: "absolute",
  top: 0,
  left: 0,
  right: 0,
  bottom: 0,
  alignItems: "center",
  justifyContent: "center",
}

const $bigPlay: ViewStyle = {
  width: 56,
  height: 56,
  borderRadius: 28,
  backgroundColor: "rgba(0, 0, 0, 0.55)",
  alignItems: "center",
  justifyContent: "center",
}

const $errorText: TextStyle = {
  color: colors.white,
}

const $controls: ViewStyle = {
  flexDirection: "row",
  alignItems: "center",
  gap: 10,
  marginTop: 12,
}

const $control: ViewStyle = {
  width: 34,
  height: 34,
  borderRadius: 17,
  backgroundColor: colors.design.cardPink,
  alignItems: "center",
  justifyContent: "center",
}

const $bar: ViewStyle = {
  flex: 1,
  height: 34,
  justifyContent: "center",
}

const $track: ViewStyle = {
  height: 4,
  borderRadius: 2,
  backgroundColor: colors.design.cardPink,
  overflow: "hidden",
}

const $trackFill: ViewStyle = {
  height: "100%",
  backgroundColor: colors.theme,
}

const $time: TextStyle = {
  fontSize: 12,
  lineHeight: 16,
  color: colors.design.cardLabel,
}
