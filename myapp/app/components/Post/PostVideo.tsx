import React, { memo, useEffect } from "react"
import { ActivityIndicator, Pressable, View, ViewStyle } from "react-native"
import { useEvent } from "expo"
import { useVideoPlayer, VideoView } from "expo-video"
import { Image } from "expo-image"
import Ionicons from "@expo/vector-icons/Ionicons"
import { colors } from "../../theme"
import { Text } from "../Text"
import { useDoubleTap } from "./HeartBurst"

/**
 * Videos in the feed: they play by themselves, in a loop, without any timeline. They start without
 * sound; the small speaker button in the corner turns it on or off. Only the video on screen plays;
 * the others show a dark frame with a play mark. Tapping a video opens it full screen; a double tap
 * likes the post instead.
 */

export interface PostVideoProps {
  uri: string
  /** Cover picture shown while the video is not playing */
  poster?: string
  /** Length in seconds, shown on the cover */
  duration?: number | null
  /** True for the one video that is on screen right now */
  isActive: boolean
  /** True while the feed videos play without sound */
  muted: boolean
  onToggleMute: () => void
  onPress: () => void
  /** Called on a double tap (to like the post) */
  onDoubleTap?: () => void
}

export const PostVideo = memo(function PostVideo({
  uri,
  poster,
  duration,
  isActive,
  muted,
  onToggleMute,
  onPress,
  onDoubleTap,
}: PostVideoProps) {
  const onTap = useDoubleTap(onPress, () => onDoubleTap?.())

  return (
    <Pressable style={$fill} onPress={onTap} accessibilityLabel="Open video">
      {isActive ? (
        <>
          {/* The video itself ignores touches, so a tap anywhere on it reaches the Pressable around it */}
          <View style={$fill} pointerEvents="none">
            <PlayingVideo uri={uri} poster={poster} muted={muted} />
          </View>
          <Pressable
            onPress={onToggleMute}
            hitSlop={10}
            accessibilityLabel={muted ? "Turn sound on" : "Turn sound off"}
            style={({ pressed }) => [$soundButton, pressed && { opacity: 0.7 }]}
          >
            <Ionicons name={muted ? "volume-mute" : "volume-high"} size={15} color={colors.white} />
          </Pressable>
        </>
      ) : (
        <Poster poster={poster} duration={duration} />
      )}
    </Pressable>
  )
})

/**
 * A video that plays at once, looping, without sound unless muted is false. The player exists only
 * while this is on screen, so scrolling past a video gives its memory back. Also used for the
 * preview of a new post.
 */
export function PlayingVideo({
  uri,
  poster,
  muted = true,
  onPlayingChange,
}: {
  uri: string
  poster?: string
  muted?: boolean
  /** Told when the video really starts or stops moving (an ad only counts while it plays) */
  onPlayingChange?: (isPlaying: boolean) => void
}) {
  const player = useVideoPlayer(uri, (instance) => {
    instance.loop = true
    instance.muted = muted
    instance.play()
  })
  const { status } = useEvent(player, "statusChange", { status: player.status })
  const { isPlaying } = useEvent(player, "playingChange", { isPlaying: player.playing })

  useEffect(() => {
    onPlayingChange?.(isPlaying)
  }, [isPlaying, onPlayingChange])

  useEffect(() => {
    player.muted = muted
  }, [muted, player])

  // On the web the player has no video to start until the view is on the page, so it is asked
  // to play again once the video is ready (on a phone this changes nothing)
  useEffect(() => {
    if (status === "readyToPlay") player.play()
  }, [status, player])

  return (
    <View style={$fill}>
      {!!poster && status !== "readyToPlay" && (
        <Image source={{ uri: poster }} style={$coverUnder} contentFit="cover" cachePolicy="memory-disk" />
      )}
      <VideoView
        player={player}
        style={$fill}
        contentFit="cover"
        nativeControls={false}
        allowsPictureInPicture={false}
      />
      {status === "loading" && (
        <View style={$center} pointerEvents="none">
          <ActivityIndicator color={colors.white} />
        </View>
      )}
      {status === "error" && (
        <View style={$center} pointerEvents="none">
          <Text text="This video cannot be played" size="xs" style={$errorText} />
        </View>
      )}
    </View>
  )
}

/** The cover picture (or a dark frame) with a play mark, for a video that is not on screen */
function Poster({ poster, duration }: { poster?: string; duration?: number | null }) {
  return (
    <View style={$poster}>
      {!!poster && (
        <Image
          source={{ uri: poster }}
          style={$coverUnder}
          contentFit="cover"
          transition={150}
          cachePolicy="memory-disk"
        />
      )}
      <View style={$playCircle}>
        <Ionicons name="play" size={26} color={colors.white} style={$playIcon} />
      </View>
      {!!duration && (
        <View style={$length}>
          <Text text={formatLength(duration)} size="xxs" style={$lengthText} />
        </View>
      )}
    </View>
  )
}

const formatLength = (seconds: number) => {
  const whole = Math.round(seconds)
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`
}

const $fill: ViewStyle = { width: "100%", height: "100%" }

const $center: ViewStyle = {
  position: "absolute",
  top: 0,
  left: 0,
  right: 0,
  bottom: 0,
  alignItems: "center",
  justifyContent: "center",
}

const $poster: ViewStyle = {
  flex: 1,
  backgroundColor: "#111111",
  alignItems: "center",
  justifyContent: "center",
}

const $playCircle: ViewStyle = {
  width: 64,
  height: 64,
  borderRadius: 32,
  backgroundColor: "rgba(255, 255, 255, 0.22)",
  alignItems: "center",
  justifyContent: "center",
}

const $playIcon = { marginLeft: 3 } as const

const $coverUnder = { position: "absolute", top: 0, left: 0, width: "100%", height: "100%" } as const

// A small round button in the bottom right corner of the video, like Instagram
const $soundButton: ViewStyle = {
  position: "absolute",
  right: 10,
  bottom: 10,
  width: 30,
  height: 30,
  borderRadius: 15,
  backgroundColor: "rgba(0, 0, 0, 0.55)",
  alignItems: "center",
  justifyContent: "center",
}

const $length: ViewStyle = {
  position: "absolute",
  left: 10,
  bottom: 10,
  backgroundColor: "rgba(0, 0, 0, 0.55)",
  borderRadius: 10,
  paddingHorizontal: 8,
  paddingVertical: 3,
}

const $lengthText = { color: colors.white } as const

const $errorText = { color: colors.white } as const
