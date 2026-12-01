import React, { useEffect, useState } from "react"
import { Pressable, TextStyle, View, ViewStyle } from "react-native"
import { observer } from "mobx-react-lite"
import Ionicons from "@expo/vector-icons/Ionicons"
import { colors, typography } from "../../theme"
import { Text } from "../Text"
import { useStores } from "../../models"

/** "5h 12m" or "12m" until the given time */
export const timeUntil = (iso: string, now: number) => {
  const minutes = Math.max(0, Math.ceil((new Date(iso).getTime() - now) / 60000))
  const hours = Math.floor(minutes / 60)
  return hours ? `${hours}h ${minutes % 60}m` : `${minutes}m`
}

/** "00:00 UTC": the reset time as a UTC clock, whatever the phone's own time zone is */
export const utcClock = (iso: string) => `${new Date(iso).toISOString().slice(11, 16)} UTC`

/**
 * The time now, updated every minute. When the likes' reset time has passed, the count is asked
 * for again, so a screen left open over midnight UTC shows ten again.
 */
export function useLikesClock() {
  const {
    post: { likesLeft, loadLikesLeft },
  } = useStores()
  const [now, setNow] = useState(Date.now())

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60000)
    return () => clearInterval(timer)
  }, [])

  useEffect(() => {
    if (likesLeft && now >= new Date(likesLeft.resets_at).getTime()) loadLikesLeft()
  }, [now, likesLeft?.resets_at])

  return now
}

/** The used and free likes as a thin bar of ten pieces */
export function LikesMeter({ left, total, light }: { left: number; total: number; light?: boolean }) {
  return (
    <View style={$meter}>
      {Array.from({ length: total }, (_, index) => (
        <View
          key={index}
          style={[$piece, { backgroundColor: index < left ? colors.theme : light ? "#F1E3E4" : "#EADADB" }]}
        />
      ))}
    </View>
  )
}

/** The likes section of the card at the top of Clips: today's likes left, when they come back and how long until then. Tapping it opens your likes. */
export const LikesTile = observer(function LikesTile({ onPress }: { onPress: () => void }) {
  const {
    post: { likesLeft },
  } = useStores()
  const now = useLikesClock()

  const left = likesLeft?.likes_left_today ?? 0
  const total = likesLeft?.daily_limit ?? 10

  return (
    <Pressable
      onPress={onPress}
      accessibilityLabel={`${left} of ${total} likes left today. Open your likes.`}
      style={({ pressed }) => [$tile, pressed && { opacity: 0.6 }]}
    >
      <View style={$tileIcon}>
        <Ionicons name={left ? "heart" : "heart-dislike-outline"} size={15} color={colors.theme} />
      </View>
      <View style={$tileText}>
        <Text style={$tileValue} numberOfLines={1}>
          {likesLeft ? String(left) : "–"}
          <Text text={` / ${total} likes`} style={$tileTotal} />
        </Text>
        <Text
          text={likesLeft ? `${utcClock(likesLeft.resets_at)} · ${timeUntil(likesLeft.resets_at, now)} left` : "00:00 UTC"}
          style={$tileNote}
          numberOfLines={1}
        />
      </View>
    </Pressable>
  )
})

const $tile: ViewStyle = {
  flex: 1,
  flexDirection: "row",
  alignItems: "center",
}

const $tileIcon: ViewStyle = {
  width: 30,
  height: 30,
  borderRadius: 15,
  backgroundColor: colors.design.cardPink,
  alignItems: "center",
  justifyContent: "center",
  marginRight: 7,
}

const $tileText: ViewStyle = {
  flex: 1,
}

const $tileValue: TextStyle = {
  fontFamily: typography.primary.bold,
  fontSize: 15,
  lineHeight: 19,
  color: "#222226",
}

const $tileTotal: TextStyle = {
  fontFamily: typography.primary.medium,
  fontSize: 11,
  lineHeight: 19,
  color: colors.design.cardLabel,
}

const $tileNote: TextStyle = {
  fontSize: 10,
  lineHeight: 13,
  color: colors.design.cardLabel,
}

const $meter: ViewStyle = {
  flexDirection: "row",
}

const $piece: ViewStyle = {
  flex: 1,
  height: 4,
  borderRadius: 2,
  marginRight: 3,
}
