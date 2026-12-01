import React, { useEffect, useRef, useState } from "react"
import {
  Animated,
  Easing,
  GestureResponderEvent,
  Modal,
  Pressable,
  StyleSheet,
  TextStyle,
  useWindowDimensions,
  View,
  ViewStyle,
} from "react-native"
import { Image } from "expo-image"
import { useEvent } from "expo"
import { useVideoPlayer, VideoView } from "expo-video"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg"
import Ionicons from "@expo/vector-icons/Ionicons"
import moment from "moment"
import { colors, typography } from "../../theme"
import { useStageWidth } from "../../utils/webLayout"
import { Text } from "../Text"
import { ApiStory, ApiStoryGroup, mediaUrl, storiesApi } from "../../api/api"
import { designProfile } from "../../../assets/design"

export interface StoryViewerProps {
  groups: ApiStoryGroup[]
  /** Which account's stories open first */
  startGroup: number
  /** `changed` is true when something was watched or removed, so the tray should be asked again */
  onClose: (changed: boolean) => void
  /** Opens an account's profile; the viewer closes first */
  onOpenAccount?: (id: number, name: string) => void
}

/** How long a photo stays on screen */
const PHOTO_MS = 5000
/** A video with no known length is given this long */
const UNKNOWN_VIDEO_SECONDS = 10
/** Holding a finger down this long pauses the story */
const HOLD_MS = 200

/** The first story of an account you have not watched, or the first one when you have seen them all */
const firstToWatch = (group: ApiStoryGroup) => {
  const index = group.stories.findIndex((story) => !story.seen_by_me)
  return index >= 0 ? index : 0
}

/**
 * Stories full screen, one after another. Thin bars at the top show how far each story of the account
 * is. Tap the right side for the next story and the left side for the one before; hold to pause. When an
 * account's stories end, the next account's begin. Your own stories show how many watched them and can
 * be removed.
 */
export function StoryViewer({ groups, startGroup, onClose, onOpenAccount }: StoryViewerProps) {
  const insets = useSafeAreaInsets()
  const { width: windowWidth } = useWindowDimensions()
  const stageWidth = useStageWidth()

  const [list, setList] = useState(groups)
  const [position, setPosition] = useState(() => ({
    group: startGroup,
    story: firstToWatch(groups[startGroup]),
  }))
  // The story whose photo or video has loaded, so the bar only starts moving when it can be seen
  const [readyId, setReadyId] = useState<number | null>(null)
  const [videoSeconds, setVideoSeconds] = useState<number | null>(null)
  const [held, setHeld] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [removing, setRemoving] = useState(false)
  const [error, setError] = useState("")

  const group = list[position.group]
  const story = group.stories[position.story]
  const ready = readyId === story.id
  const paused = held || confirming

  const changed = useRef(false)
  const reported = useRef(new Set<number>())
  const progress = useRef(new Animated.Value(0)).current
  const progressNow = useRef(0)
  const holdTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const wasHeld = useRef(false)

  const seconds = story.duration ?? videoSeconds ?? UNKNOWN_VIDEO_SECONDS
  const duration = story.media_type === "image" ? PHOTO_MS : Math.min(seconds, 30) * 1000

  const close = () => onClose(changed.current)

  const goTo = (groupIndex: number, storyIndex: number) => {
    setPosition({ group: groupIndex, story: storyIndex })
    setVideoSeconds(null)
    setError("")
  }

  const next = () => {
    if (position.story < group.stories.length - 1) goTo(position.group, position.story + 1)
    else if (position.group < list.length - 1) goTo(position.group + 1, firstToWatch(list[position.group + 1]))
    else close()
  }

  const previous = () => {
    if (position.story > 0) goTo(position.group, position.story - 1)
    else if (position.group > 0) goTo(position.group - 1, 0)
  }

  // A new story starts with an empty bar
  useEffect(() => {
    progress.setValue(0)
    progressNow.current = 0
  }, [story.id, progress])

  // The bar fills while the story is shown; when it is full, the next story comes. It continues from
  // where it was after a pause.
  useEffect(() => {
    const listener = progress.addListener(({ value }) => (progressNow.current = value))
    return () => progress.removeListener(listener)
  }, [progress])

  useEffect(() => {
    if (!ready || paused) return
    const animation = Animated.timing(progress, {
      toValue: 1,
      duration: Math.max(0, (1 - progressNow.current) * duration),
      easing: Easing.linear,
      useNativeDriver: false,
    })
    animation.start(({ finished }) => {
      if (finished) next()
    })
    return () => animation.stop()
    // `next` is the newest one every time the story changes, which is when this runs again
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [story.id, ready, paused, duration])

  // Tell the server a story of someone else was watched (once)
  useEffect(() => {
    if (story.is_mine || reported.current.has(story.id)) return
    reported.current.add(story.id)
    changed.current = true
    storiesApi.view(story.id)
  }, [story.id, story.is_mine])

  useEffect(
    () => () => {
      if (holdTimer.current) clearTimeout(holdTimer.current)
    },
    [],
  )

  const onPressIn = () => {
    wasHeld.current = false
    holdTimer.current = setTimeout(() => {
      wasHeld.current = true
      setHeld(true)
    }, HOLD_MS)
  }

  const onPressOut = () => {
    if (holdTimer.current) clearTimeout(holdTimer.current)
    if (wasHeld.current) setHeld(false)
  }

  // On a phone the viewer fills the screen; on a wide window it sits in the middle of it
  const onTap = (event: GestureResponderEvent) => {
    if (wasHeld.current) return
    const shown = stageWidth ?? windowWidth
    if (event.nativeEvent.pageX - (windowWidth - shown) / 2 < shown / 3) previous()
    else next()
  }

  const openAccount = () => {
    close()
    onOpenAccount?.(group.author.id, group.author.name)
  }

  const remove = async () => {
    setRemoving(true)
    setError("")
    const result = await storiesApi.remove(story.id)
    setRemoving(false)
    if (!result.ok) {
      setError(result.error.message)
      return
    }
    changed.current = true
    setConfirming(false)

    const stories = group.stories.filter((item) => item.id !== story.id)
    const rest = stories.length
      ? list.map((item, index) => (index === position.group ? { ...item, stories } : item))
      : list.filter((_, index) => index !== position.group)
    if (!rest.length) {
      onClose(true)
      return
    }
    setList(rest)
    if (stories.length) goTo(position.group, Math.min(position.story, stories.length - 1))
    else goTo(Math.min(position.group, rest.length - 1), 0)
  }

  return (
    <Modal visible animationType="fade" onRequestClose={close} statusBarTranslucent supportedOrientations={["portrait"]}>
      <View style={$screen}>
      <View style={stageWidth ? { flex: 1, width: stageWidth, alignSelf: "center" } : $screen}>
        <StoryMedia
          key={story.id}
          story={story}
          playing={ready && !paused}
          onReady={(videoLength) => {
            if (videoLength) setVideoSeconds(videoLength)
            setReadyId(story.id)
          }}
        />

        {/* Taps and holds anywhere on the story */}
        <Pressable
          style={StyleSheet.absoluteFill}
          onPressIn={onPressIn}
          onPressOut={onPressOut}
          onPress={onTap}
          accessibilityLabel="Next story. Tap the left side to go back, hold to pause."
        />

        <Shade top />
        <View style={[$top, { paddingTop: insets.top + 8 }]} pointerEvents="box-none">
          <View style={$bars} pointerEvents="none">
            {group.stories.map((item, index) => (
              <View key={item.id} style={$track}>
                <Animated.View
                  style={[
                    $fill,
                    {
                      width:
                        index < position.story
                          ? "100%"
                          : index === position.story
                          ? progress.interpolate({ inputRange: [0, 1], outputRange: ["0%", "100%"] })
                          : "0%",
                    },
                  ]}
                />
              </View>
            ))}
          </View>

          <View style={$header} pointerEvents="box-none">
            <Pressable onPress={openAccount} disabled={!onOpenAccount} style={$author} accessibilityLabel="Open profile">
              <Image
                source={group.author.profile_photo ? { uri: mediaUrl(group.author.profile_photo) } : designProfile}
                style={$avatar}
                contentFit="cover"
                cachePolicy="memory-disk"
              />
              <Text text={story.is_mine ? "Your story" : group.author.name} style={$name} numberOfLines={1} />
              <Text text={moment(story.created_at).fromNow()} style={$time} numberOfLines={1} />
            </Pressable>
            {story.is_mine && (
              <Pressable onPress={() => setConfirming(true)} hitSlop={10} style={$iconButton} accessibilityLabel="Delete story">
                <Ionicons name="trash-outline" size={22} color={colors.white} />
              </Pressable>
            )}
            <Pressable onPress={close} hitSlop={10} style={$iconButton} accessibilityLabel="Close">
              <Ionicons name="close" size={26} color={colors.white} />
            </Pressable>
          </View>
        </View>

        {story.is_mine && (
          <>
            <Shade />
            <View style={[$bottom, { paddingBottom: insets.bottom + 14 }]} pointerEvents="none">
              <Ionicons name="eye-outline" size={20} color={colors.white} />
              <Text text={`${story.view_count ?? 0} ${story.view_count === 1 ? "view" : "views"}`} style={$views} />
            </View>
          </>
        )}

        {confirming && (
          <View style={$confirmBackdrop}>
            <View style={$confirmCard}>
              <Text text="Delete this story?" style={$confirmTitle} />
              <Text text="It will be removed for everyone." style={$confirmText} />
              {!!error && <Text text={error} style={$confirmError} />}
              <View style={$confirmButtons}>
                <Pressable onPress={() => setConfirming(false)} disabled={removing} style={[$confirmButton, $cancel]}>
                  <Text text="Cancel" style={$cancelText} />
                </Pressable>
                <Pressable onPress={remove} disabled={removing} style={[$confirmButton, $delete]}>
                  <Text text={removing ? "Deleting…" : "Delete"} style={$deleteText} />
                </Pressable>
              </View>
            </View>
          </View>
        )}
      </View>
      </View>
    </Modal>
  )
}

/** The photo or video of one story. It tells when it can be seen (and a video's length). */
function StoryMedia({
  story,
  playing,
  onReady,
}: {
  story: ApiStory
  playing: boolean
  onReady: (videoSeconds?: number) => void
}) {
  if (story.media_type === "image") {
    return (
      <Image
        source={{ uri: mediaUrl(story.media) }}
        placeholder={story.thumbnail ? { uri: mediaUrl(story.thumbnail) } : undefined}
        style={StyleSheet.absoluteFill}
        contentFit="contain"
        cachePolicy="memory-disk"
        onLoad={() => onReady()}
      />
    )
  }
  return <StoryVideo story={story} playing={playing} onReady={onReady} />
}

function StoryVideo({
  story,
  playing,
  onReady,
}: {
  story: ApiStory
  playing: boolean
  onReady: (videoSeconds?: number) => void
}) {
  const player = useVideoPlayer(mediaUrl(story.media) ?? "", (instance) => {
    instance.loop = false
  })
  const { status } = useEvent(player, "statusChange", { status: player.status })

  useEffect(() => {
    if (status === "readyToPlay") onReady(player.duration > 0 ? player.duration : undefined)
    // Said once when the video becomes ready
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status])

  useEffect(() => {
    if (playing) player.play()
    else player.pause()
  }, [playing, player, status])

  return (
    <>
      {!!story.poster && status !== "readyToPlay" && (
        <Image
          source={{ uri: mediaUrl(story.poster) }}
          style={StyleSheet.absoluteFill}
          contentFit="contain"
          cachePolicy="memory-disk"
        />
      )}
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        <VideoView
          player={player}
          style={$video}
          contentFit="contain"
          nativeControls={false}
          allowsPictureInPicture={false}
        />
      </View>
    </>
  )
}

/** A soft dark band at the top or bottom, so white text stays readable on any picture */
function Shade({ top }: { top?: boolean }) {
  return (
    <View style={[$shade, top ? { top: 0 } : { bottom: 0 }]} pointerEvents="none">
      <Svg width="100%" height="100%">
        <Defs>
          <LinearGradient id={top ? "storyShadeTop" : "storyShadeBottom"} x1="0" y1={top ? "0" : "1"} x2="0" y2={top ? "1" : "0"}>
            <Stop offset="0" stopColor="#000" stopOpacity="0.5" />
            <Stop offset="1" stopColor="#000" stopOpacity="0" />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill={`url(#${top ? "storyShadeTop" : "storyShadeBottom"})`} />
      </Svg>
    </View>
  )
}

const $screen: ViewStyle = {
  flex: 1,
  backgroundColor: "#000",
}

const $shade: ViewStyle = {
  position: "absolute",
  left: 0,
  right: 0,
  height: 130,
}

const $top: ViewStyle = {
  position: "absolute",
  top: 0,
  left: 0,
  right: 0,
  paddingHorizontal: 12,
}

const $bars: ViewStyle = {
  flexDirection: "row",
  gap: 4,
}

const $track: ViewStyle = {
  flex: 1,
  height: 3,
  borderRadius: 2,
  backgroundColor: "rgba(255, 255, 255, 0.35)",
  overflow: "hidden",
}

// An explicit size: on the web a video otherwise keeps its own size
const $video: ViewStyle = { width: "100%", height: "100%" }

const $fill: ViewStyle = {
  height: 3,
  backgroundColor: colors.white,
}

const $header: ViewStyle = {
  flexDirection: "row",
  alignItems: "center",
  marginTop: 10,
}

const $author: ViewStyle = {
  flex: 1,
  flexDirection: "row",
  alignItems: "center",
}

const $avatar = {
  width: 36,
  height: 36,
  borderRadius: 18,
  borderWidth: 1.5,
  borderColor: colors.white,
  backgroundColor: "#333",
}

const $name: TextStyle = {
  fontFamily: typography.primary.bold,
  fontSize: 14,
  color: colors.white,
  marginLeft: 10,
  flexShrink: 1,
}

const $time: TextStyle = {
  fontSize: 12,
  color: "rgba(255, 255, 255, 0.8)",
  marginLeft: 8,
}

const $iconButton: ViewStyle = {
  marginLeft: 14,
}

const $bottom: ViewStyle = {
  position: "absolute",
  left: 0,
  right: 0,
  bottom: 0,
  flexDirection: "row",
  alignItems: "center",
  gap: 8,
  paddingHorizontal: 16,
}

const $views: TextStyle = {
  fontFamily: typography.primary.medium,
  fontSize: 14,
  color: colors.white,
}

const $confirmBackdrop: ViewStyle = {
  position: "absolute",
  top: 0,
  left: 0,
  right: 0,
  bottom: 0,
  backgroundColor: "rgba(0, 0, 0, 0.6)",
  alignItems: "center",
  justifyContent: "center",
  paddingHorizontal: 32,
}

const $confirmCard: ViewStyle = {
  width: "100%",
  maxWidth: 340,
  backgroundColor: colors.white,
  borderRadius: 18,
  padding: 20,
}

const $confirmTitle: TextStyle = {
  fontFamily: typography.primary.bold,
  fontSize: 17,
  color: "#222226",
}

const $confirmText: TextStyle = {
  fontSize: 14,
  color: colors.design.cardLabel,
  marginTop: 6,
}

const $confirmError: TextStyle = {
  fontSize: 13,
  color: colors.theme,
  marginTop: 8,
}

const $confirmButtons: ViewStyle = {
  flexDirection: "row",
  gap: 10,
  marginTop: 18,
}

const $confirmButton: ViewStyle = {
  flex: 1,
  height: 44,
  borderRadius: 22,
  alignItems: "center",
  justifyContent: "center",
}

const $cancel: ViewStyle = { backgroundColor: "#F2F2F4" }

const $delete: ViewStyle = { backgroundColor: colors.theme }

const $cancelText: TextStyle = {
  fontFamily: typography.primary.medium,
  fontSize: 15,
  color: "#222226",
}

const $deleteText: TextStyle = {
  fontFamily: typography.primary.medium,
  fontSize: 15,
  color: colors.white,
}
