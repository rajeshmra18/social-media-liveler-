import React, { useEffect, useRef, useState } from "react"
import {
  ActivityIndicator,
  LayoutChangeEvent,
  PanResponder,
  Pressable,
  Switch,
  TextStyle,
  View,
  ViewStyle,
} from "react-native"
import { useEvent, useEventListener } from "expo"
import { useVideoPlayer, VideoView } from "expo-video"
import FontAwesome from "@expo/vector-icons/FontAwesome"
import { colors, typography } from "../../theme"
import { Text } from "../Text"
import { VideoAspect, VideoEdits } from "../../api/api"

/** The longest video that can be shared, in seconds (the server enforces the same limit) */
const MAX_SECONDS = 90
/** The shortest part that can be chosen */
const MIN_SECONDS = 1
const HANDLE = 22

type Tool = "trim" | "cover" | "fit" | "sound"

const TOOLS: { id: Tool; label: string; icon: "scissors" | "picture-o" | "crop" | "volume-up" }[] = [
  { id: "trim", label: "Trim", icon: "scissors" },
  { id: "cover", label: "Cover", icon: "picture-o" },
  { id: "fit", label: "Fit", icon: "crop" },
  { id: "sound", label: "Sound", icon: "volume-up" },
]

const FITS: { id: VideoAspect; label: string; ratio: string; shape: number }[] = [
  { id: "original", label: "Original", ratio: "as shot", shape: 1.4 },
  { id: "square", label: "Square", ratio: "1:1", shape: 1 },
  { id: "portrait", label: "Portrait", ratio: "4:5", shape: 0.8 },
  { id: "tall", label: "Tall", ratio: "9:16", shape: 0.5625 },
]

const LANDSCAPE: (typeof FITS)[number] = { id: "landscape", label: "Landscape", ratio: "16:9", shape: 1.78 }

const ASPECT_NUMBER: Record<VideoAspect, number | undefined> = {
  original: undefined,
  square: 1,
  portrait: 4 / 5,
  tall: 9 / 16,
  landscape: 16 / 9,
}

const clock = (seconds: number) => {
  const whole = Math.max(0, Math.round(seconds))
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`
}

export interface VideoEditorProps {
  /** The chosen video */
  uri: string
  /** Called with the choices as soon as the video is known, and again after every change */
  onChange: (edits: VideoEdits) => void
  /** False while another screen or tab is in view: the preview stops until it is back */
  active?: boolean
  /** Offers the Landscape shape too */
  allowLandscape?: boolean
  /** The room the video may take, for a place with little of it. Without this it takes the full width. */
  stageBox?: { width: number; height: number }
}

/**
 * Arranging a video before it is shared, as on Instagram: the video plays in a loop over just the
 * part you keep. Under it, four tools: Trim (drag the two ends), Cover (pick the picture shown
 * before it plays), Fit (crop to square, portrait or tall) and Sound (keep or remove).
 */
export function VideoEditor({ uri, onChange, active = true, allowLandscape = false, stageBox }: VideoEditorProps) {
  const player = useVideoPlayer(uri, (instance) => {
    instance.loop = false
    instance.timeUpdateEventInterval = 0.1
    instance.play()
  })
  const { status } = useEvent(player, "statusChange", { status: player.status })
  const { isPlaying } = useEvent(player, "playingChange", { isPlaying: player.playing })
  const { videoTrack } = useEvent(player, "videoTrackChange", { videoTrack: player.videoTrack })

  const [tool, setTool] = useState<Tool>("trim")
  const [duration, setDuration] = useState(0)
  const [trim, setTrim] = useState<[number, number]>([0, 0])
  const [cover, setCover] = useState(0)
  const [aspect, setAspect] = useState<VideoAspect>("original")
  const [soundOn, setSoundOn] = useState(true)
  const [trackWidth, setTrackWidth] = useState(0)

  // The handles are driven by gestures made once, so they read the latest values from here
  const live = useRef({ duration: 0, trim: [0, 0] as [number, number], cover: 0, trackWidth: 0, origin: 0 })
  live.current.duration = duration
  live.current.trim = trim
  live.current.cover = cover
  live.current.trackWidth = trackWidth

  // Once the video is ready its length is known; start with the first 90 seconds at most
  useEffect(() => {
    if (status !== "readyToPlay") return
    if (live.current.duration === 0 && player.duration > 0) {
      const length = player.duration
      setDuration(length)
      setTrim([0, Math.min(length, MAX_SECONDS)])
      setCover(0)
    }
    // On the web the player cannot start before the view is on the page, so ask again once ready
    player.play()
  }, [status, player])

  useEffect(() => {
    player.muted = !soundOn
  }, [soundOn, player])

  // Keep the loop inside the chosen part
  useEventListener(player, "timeUpdate", ({ currentTime }) => {
    const [start, end] = live.current.trim
    if (end > 0 && currentTime >= end - 0.05) player.currentTime = start
  })
  useEventListener(player, "playToEnd", () => {
    player.currentTime = live.current.trim[0]
    player.play()
  })

  // Tell the screen what was chosen
  useEffect(() => {
    if (duration === 0) return
    onChange({ trimStart: trim[0], trimEnd: trim[1], coverTime: cover, aspect, muted: !soundOn })
  }, [duration, trim, cover, aspect, soundOn])

  useEffect(() => {
    if (!active) player.pause()
    else if (duration > 0 && tool !== "cover") player.play()
  }, [active])

  // Picking a cover shows that frame, held still; every other tool plays the loop
  useEffect(() => {
    if (duration === 0) return
    if (tool === "cover") {
      player.pause()
      player.currentTime = live.current.cover
    } else if (!player.playing) {
      player.currentTime = live.current.trim[0]
      player.play()
    }
  }, [tool])

  // A handle travels the track minus its own width, so that is the distance for the whole video
  const timeAt = (x: number) => {
    const travel = live.current.trackWidth - HANDLE
    return travel > 0 ? (x / travel) * live.current.duration : 0
  }

  const startHandle = usePan(
    () => {
      player.pause()
      live.current.origin = live.current.trim[0]
    },
    (dx) => {
      const [, end] = live.current.trim
      const start = Math.min(Math.max(live.current.origin + timeAt(dx), 0), end - MIN_SECONDS)
      // The part may not be longer than 90 seconds: the other end follows
      const newEnd = Math.min(end, start + MAX_SECONDS)
      setTrim([start, newEnd])
      setCover((value) => Math.min(Math.max(value, start), newEnd))
      player.currentTime = start
    },
    () => {
      player.currentTime = live.current.trim[0]
      player.play()
    },
  )

  const endHandle = usePan(
    () => {
      player.pause()
      live.current.origin = live.current.trim[1]
    },
    (dx) => {
      const [start] = live.current.trim
      const end = Math.min(
        Math.max(live.current.origin + timeAt(dx), start + MIN_SECONDS),
        Math.min(live.current.duration, start + MAX_SECONDS),
      )
      setTrim([start, end])
      setCover((value) => Math.min(Math.max(value, start), end))
      player.currentTime = Math.max(end - 0.2, start)
    },
    () => {
      player.currentTime = live.current.trim[0]
      player.play()
    },
  )

  const coverHandle = usePan(
    () => {
      player.pause()
      live.current.origin = live.current.cover
    },
    (dx) => {
      const [start, end] = live.current.trim
      const time = Math.min(Math.max(live.current.origin + timeAt(dx), start), end)
      setCover(time)
      player.currentTime = time
    },
    () => {},
  )

  const naturalRatio = videoTrack?.size?.width && videoTrack.size.height ? videoTrack.size.width / videoTrack.size.height : undefined
  const stageRatio = ASPECT_NUMBER[aspect] ?? Math.min(Math.max(naturalRatio ?? 0.8, 0.5), 1.91)

  const stageWidth = stageBox && Math.min(stageBox.width, stageBox.height * stageRatio)
  const stageSize = stageWidth ? { width: stageWidth, height: stageWidth / stageRatio, alignSelf: "center" as const } : { aspectRatio: stageRatio }
  const fits = allowLandscape ? [...FITS, LANDSCAPE] : FITS

  const togglePlaying = () => {
    if (tool === "cover") return
    if (player.playing) player.pause()
    else player.play()
  }

  const left = (time: number) => (duration ? (time / duration) * Math.max(trackWidth - HANDLE, 0) : 0)

  return (
    <View>
      <Pressable style={[$stage, stageSize]} onPress={togglePlaying} accessibilityLabel="Pause or play the preview">
        <VideoView
          player={player}
          style={$fill}
          contentFit={aspect === "original" ? "contain" : "cover"}
          nativeControls={false}
          allowsPictureInPicture={false}
        />
        {(status === "loading" || duration === 0) && (
          <View style={$center} pointerEvents="none">
            <ActivityIndicator color={colors.white} />
          </View>
        )}
        {duration > 0 && !isPlaying && tool !== "cover" && (
          <View style={$center} pointerEvents="none">
            <View style={$pausedCircle}>
              <FontAwesome name="play" size={24} color={colors.white} style={$playIcon} />
            </View>
          </View>
        )}
        {duration > 0 && (
          <View style={$lengthPill} pointerEvents="none">
            <Text text={clock(trim[1] - trim[0])} size="xxs" style={$lengthText} />
          </View>
        )}
      </Pressable>

      <View style={$tools}>
        {TOOLS.map((item) => (
          <Pressable key={item.id} onPress={() => setTool(item.id)} style={[$tool, tool === item.id && $toolOn]}>
            <FontAwesome name={item.icon} size={15} color={tool === item.id ? colors.white : colors.design.cardLabel} />
            <Text text={item.label} style={[$toolText, tool === item.id && $toolTextOn]} />
          </Pressable>
        ))}
      </View>

      <View style={$panel}>
        {tool === "trim" && (
          <>
            <Track onLayout={(event) => setTrackWidth(event.nativeEvent.layout.width)}>
              <View style={[$kept, { left: left(trim[0]) + HANDLE / 2, width: Math.max(left(trim[1]) - left(trim[0]), 0) }]} />
              <View style={[$handle, { left: left(trim[0]) }]} {...startHandle} accessibilityLabel="Start of the video">
                <View style={$grip} />
              </View>
              <View style={[$handle, { left: left(trim[1]) }]} {...endHandle} accessibilityLabel="End of the video">
                <View style={$grip} />
              </View>
            </Track>
            <View style={$times}>
              <Text text={clock(trim[0])} style={$time} />
              <Text text={`${clock(trim[1] - trim[0])} selected`} style={$timeCenter} />
              <Text text={clock(trim[1])} style={$time} />
            </View>
            <Text text={`Drag the ends to keep only the part you want. Up to ${MAX_SECONDS} seconds.`} style={$hint} />
          </>
        )}

        {tool === "cover" && (
          <>
            <Track onLayout={(event) => setTrackWidth(event.nativeEvent.layout.width)}>
              <View style={[$kept, { left: left(trim[0]) + HANDLE / 2, width: Math.max(left(trim[1]) - left(trim[0]), 0) }]} />
              <View style={[$coverHandle, { left: left(cover) }]} {...coverHandle} accessibilityLabel="Cover picture">
                <FontAwesome name="picture-o" size={12} color={colors.white} />
              </View>
            </Track>
            <View style={$times}>
              <Text text={clock(trim[0])} style={$time} />
              <Text text={`Cover at ${clock(cover)}`} style={$timeCenter} />
              <Text text={clock(trim[1])} style={$time} />
            </View>
            <Text text="Drag to choose the picture people see before the video plays." style={$hint} />
          </>
        )}

        {tool === "fit" && (
          <>
            <View style={[$fits, allowLandscape && $fitsWrapped]}>
              {fits.map((fit) => (
                <Pressable
                  key={fit.id}
                  onPress={() => setAspect(fit.id)}
                  style={[$fit, allowLandscape && $fitWrapped, aspect === fit.id && $fitOn]}
                >
                  <View style={$shapeBox}>
                    <View
                      style={[
                        $shape,
                        aspect === fit.id && { borderColor: colors.theme },
                        fit.shape >= 1 ? { width: 34, height: 34 / fit.shape } : { height: 34, width: 34 * fit.shape },
                      ]}
                    />
                  </View>
                  <Text text={fit.label} style={[$fitLabel, aspect === fit.id && { color: colors.theme }]} />
                  <Text text={fit.ratio} size="xxs" style={$fitRatio} />
                </Pressable>
              ))}
            </View>
            <Text text="The video is cropped from the middle to the shape you pick." style={$hint} />
          </>
        )}

        {tool === "sound" && (
          <>
            <View style={$soundRow}>
              <View style={$soundIcon}>
                <FontAwesome name={soundOn ? "volume-up" : "volume-off"} size={18} color={colors.theme} />
              </View>
              <View style={$soundText}>
                <Text text="Original sound" style={$soundTitle} />
                <Text text={soundOn ? "The video keeps its sound" : "The video is shared without sound"} size="xs" style={$hintPlain} />
              </View>
              <Switch
                value={soundOn}
                onValueChange={setSoundOn}
                trackColor={{ false: "#D9D9DE", true: colors.design.mediaIcon }}
                thumbColor={soundOn ? colors.theme : "#F4F4F6"}
              />
            </View>
          </>
        )}
      </View>
    </View>
  )
}

/** A drag on a handle: what to do at the start, on every move (how far in pixels), and at the end */
function usePan(onStart: () => void, onMove: (dx: number) => void, onEnd: () => void) {
  const calls = useRef({ onStart, onMove, onEnd })
  calls.current = { onStart, onMove, onEnd }
  return useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      // The page scrolls under a finger too; while a handle is held it keeps the touch
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => calls.current.onStart(),
      onPanResponderMove: (_, gesture) => calls.current.onMove(gesture.dx),
      onPanResponderRelease: () => calls.current.onEnd(),
      onPanResponderTerminate: () => calls.current.onEnd(),
    }),
  ).current.panHandlers
}

function Track({ children, onLayout }: { children: React.ReactNode; onLayout: (event: LayoutChangeEvent) => void }) {
  return (
    <View style={$trackWrap} onLayout={onLayout}>
      <View style={$track} />
      {children}
    </View>
  )
}

const $fill: ViewStyle = { width: "100%", height: "100%" }

const $stage: ViewStyle = {
  width: "100%",
  borderRadius: 20,
  overflow: "hidden",
  backgroundColor: colors.black,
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

const $pausedCircle: ViewStyle = {
  width: 64,
  height: 64,
  borderRadius: 32,
  backgroundColor: "rgba(0, 0, 0, 0.45)",
  alignItems: "center",
  justifyContent: "center",
}

const $playIcon = { marginLeft: 3 } as const

const $lengthPill: ViewStyle = {
  position: "absolute",
  left: 12,
  bottom: 12,
  backgroundColor: "rgba(0, 0, 0, 0.55)",
  borderRadius: 10,
  paddingHorizontal: 8,
  paddingVertical: 3,
}

const $lengthText = { color: colors.white } as const

const $tools: ViewStyle = {
  flexDirection: "row",
  backgroundColor: "#F4F4F6",
  borderRadius: 24,
  padding: 4,
  marginTop: 14,
}

const $tool: ViewStyle = {
  flex: 1,
  flexDirection: "row",
  alignItems: "center",
  justifyContent: "center",
  borderRadius: 20,
  paddingVertical: 9,
}

const $toolOn: ViewStyle = { backgroundColor: colors.theme }

const $toolText: TextStyle = {
  fontFamily: typography.primary.medium,
  fontSize: 13,
  color: colors.design.cardLabel,
  marginLeft: 6,
}

const $toolTextOn: TextStyle = { color: colors.white }

const $panel: ViewStyle = {
  backgroundColor: colors.white,
  borderRadius: 16,
  borderWidth: 1,
  borderColor: "#F0F0F0",
  padding: 14,
  marginTop: 12,
  minHeight: 110,
}

const $trackWrap: ViewStyle = { height: 44, justifyContent: "center" }

const $track: ViewStyle = {
  position: "absolute",
  left: HANDLE / 2,
  right: HANDLE / 2,
  height: 8,
  borderRadius: 4,
  backgroundColor: "#E4E4E8",
}

const $kept: ViewStyle = {
  position: "absolute",
  height: 8,
  borderRadius: 4,
  backgroundColor: colors.design.mediaIcon,
}

const $handle: ViewStyle = {
  position: "absolute",
  width: HANDLE,
  height: 40,
  borderRadius: 8,
  backgroundColor: colors.theme,
  alignItems: "center",
  justifyContent: "center",
}

const $grip: ViewStyle = { width: 3, height: 16, borderRadius: 2, backgroundColor: colors.white }

const $coverHandle: ViewStyle = {
  position: "absolute",
  width: HANDLE,
  height: HANDLE + 12,
  borderRadius: 10,
  backgroundColor: colors.theme,
  alignItems: "center",
  justifyContent: "center",
}

const $times: ViewStyle = { flexDirection: "row", justifyContent: "space-between", marginTop: 6 }

const $time: TextStyle = { fontSize: 12, color: colors.design.cardLabel }

const $timeCenter: TextStyle = {
  fontFamily: typography.primary.medium,
  fontSize: 13,
  color: colors.design.heading,
}

const $hint: TextStyle = { fontSize: 12, lineHeight: 17, color: colors.design.cardLabel, marginTop: 8 }

const $hintPlain: TextStyle = { color: colors.design.cardLabel }

const $fits: ViewStyle = { flexDirection: "row", justifyContent: "space-between" }

// Five shapes do not fit on one line of a narrow popup
const $fitsWrapped: ViewStyle = { flexWrap: "wrap", rowGap: 6 }

const $fitWrapped: ViewStyle = { flexBasis: "30%" }

const $fit: ViewStyle = {
  flex: 1,
  alignItems: "center",
  paddingVertical: 8,
  marginHorizontal: 3,
  borderRadius: 14,
  borderWidth: 1,
  borderColor: "#EEEEF1",
}

const $fitOn: ViewStyle = { borderColor: colors.theme, backgroundColor: colors.design.navHover }

const $shapeBox: ViewStyle = { height: 40, alignItems: "center", justifyContent: "center" }

const $shape: ViewStyle = { borderWidth: 2, borderColor: "#B9B9C2", borderRadius: 4 }

const $fitLabel: TextStyle = {
  fontFamily: typography.primary.medium,
  fontSize: 12,
  color: colors.design.heading,
  marginTop: 4,
}

const $fitRatio: TextStyle = { color: colors.design.cardLabel }

const $soundRow: ViewStyle = { flexDirection: "row", alignItems: "center" }

const $soundIcon: ViewStyle = {
  width: 42,
  height: 42,
  borderRadius: 21,
  backgroundColor: colors.design.cardPink,
  alignItems: "center",
  justifyContent: "center",
  marginRight: 12,
}

const $soundText: ViewStyle = { flex: 1 }

const $soundTitle: TextStyle = {
  fontFamily: typography.primary.medium,
  fontSize: 15,
  color: colors.design.heading,
}
