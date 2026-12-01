import React, { useCallback } from "react"
import { ImageStyle, Pressable, TextStyle, View, ViewStyle } from "react-native"
import { Image } from "expo-image"
import FontAwesome from "@expo/vector-icons/FontAwesome"
import { observer } from "mobx-react-lite"
import { colors, typography } from "../../theme"
import { useWebLayout } from "../../utils/webLayout"
import { useStores } from "../../models"
import { Text } from "../Text"
import { useFocusEffect } from "@react-navigation/native"
import { formatUsd } from "../../api/api"
import { designChat, designEarning, designFollowers, designFollowing } from "../../../assets/design"

/**
 * Pieces of the Home screen. They sit on a white page as separate cards, so the page reads as
 * sections instead of one long list.
 */

/** Soft shadow shared by the white cards */
const $shadow: ViewStyle = {
  shadowColor: colors.black,
  shadowOffset: { width: 0, height: 2 },
  shadowOpacity: 0.08,
  shadowRadius: 8,
  elevation: 2,
}

// ---------------------------------------------------------------------------

export interface SectionTitleProps {
  title: string
  /** Small link on the right, e.g. "View all" */
  actionText?: string
  onActionPress?: () => void
}

/** Heading with a red bar in front of it */
export function SectionTitle(props: SectionTitleProps) {
  const { title, actionText, onActionPress } = props
  return (
    <View style={$sectionTitleRow}>
      <View style={$sectionBar} />
      <Text text={title} style={$sectionTitle} />
      {!!actionText && (
        <Pressable onPress={onActionPress} hitSlop={10}>
          <Text text={actionText} style={$sectionAction} />
        </Pressable>
      )}
    </View>
  )
}

// ---------------------------------------------------------------------------

/** "Welcome back, <first name>" at the top of the page */
export const HomeWelcome = observer(function HomeWelcome() {
  const {
    userProfile: { user },
  } = useStores()

  return (
    <View style={$welcome}>
      <Text text="Welcome back," style={$welcomeSmall} />
      <Text text={user?.name || "Liveler member"} style={$welcomeName} numberOfLines={1} />
    </View>
  )
})

// ---------------------------------------------------------------------------

export interface EarningsHeroProps {
  onViewReport?: () => void
}

/** The big red earnings card: total, today and a button to the full report */
export const EarningsHero = observer(function EarningsHero(props: EarningsHeroProps) {
  const { onViewReport } = props
  const {
    userProfile: { balance, earnedToday, loadEarnings },
  } = useStores()

  // Asked again each time the screen comes back into view
  useFocusEffect(
    useCallback(() => {
      loadEarnings()
    }, [loadEarnings]),
  )

  return (
    <View style={[$hero, $shadow]}>
      <View style={$heroTop}>
        <View>
          <Text text="Balance" style={$heroLabel} />
          <Text text={formatUsd(balance)} style={$heroAmount} />
        </View>
        <View style={$heroIcon}>
          <FontAwesome name="trophy" size={26} color={colors.white} />
        </View>
      </View>

      <View style={$heroDivider} />

      <View style={$heroBottom}>
        <View>
          <Text text="Todays earning" style={$heroLabel} />
          <Text text={formatUsd(earnedToday)} style={$heroToday} />
        </View>
        {!!onViewReport && (
          <Pressable
            onPress={onViewReport}
            style={({ pressed }) => [$heroButton, pressed && { opacity: 0.8 }]}
          >
            <Text text="View full report" style={$heroButtonText} />
            <FontAwesome name="angle-right" size={18} color={colors.theme} />
          </Pressable>
        )}
      </View>
    </View>
  )
})

// ---------------------------------------------------------------------------

export interface StatTilesProps {
  onPosts?: () => void
  onFollowing?: () => void
  onFollowers?: () => void
}

/** Posts, Following and Followers counts side by side */
export const StatTiles = observer(function StatTiles(props: StatTilesProps) {
  const { onPosts, onFollowing, onFollowers } = props
  const {
    userProfile: { count },
  } = useStores()

  const tiles = [
    { label: "Posts", value: count?.posts ?? 0, onPress: onPosts },
    { label: "Following", value: count?.following ?? 0, onPress: onFollowing },
    { label: "Followers", value: count?.followers ?? 0, onPress: onFollowers },
  ]

  return (
    <View style={$tiles}>
      {tiles.map((tile, index) => (
        <Pressable
          key={tile.label}
          onPress={tile.onPress}
          disabled={!tile.onPress}
          style={({ pressed }) => [
            $tile,
            $shadow,
            index === tiles.length - 1 && { marginRight: 0 },
            pressed && { backgroundColor: colors.design.navHover },
          ]}
        >
          <Text text={String(tile.value)} style={$tileValue} />
          <Text text={tile.label} style={$tileLabel} />
        </Pressable>
      ))}
    </View>
  )
})

// ---------------------------------------------------------------------------

export interface QuickActionsProps {
  onMessage: () => void
  onFollowers: () => void
  onFollowing: () => void
  onEarnings: () => void
}

/** Message / Followers / Following / Earnings Report as a 2 x 2 grid of tiles */
export function QuickActions(props: QuickActionsProps) {
  const { isWide } = useWebLayout()
  const items = [
    { icon: designChat, label: "Message", onPress: props.onMessage },
    { icon: designFollowers, label: "Followers", onPress: props.onFollowers },
    { icon: designFollowing, label: "Following", onPress: props.onFollowing },
    { icon: designEarning, label: "Earnings Report", onPress: props.onEarnings },
  ]

  return (
    <View style={$grid}>
      {items.map((item) => (
        <Pressable
          key={item.label}
          onPress={item.onPress}
          style={({ pressed }) => [$action, isWide && $actionWide, $shadow, pressed && { backgroundColor: colors.design.navHover }]}
        >
          <View style={$actionIcon}>
            <Image source={item.icon} style={$actionImage} contentFit="contain" />
          </View>
          <Text text={item.label} style={$actionText} />
        </Pressable>
      ))}
    </View>
  )
}

// ---------------------------------------------------------------------------

const $sectionTitleRow: ViewStyle = {
  flexDirection: "row",
  alignItems: "center",
  marginBottom: 14,
}

const $sectionBar: ViewStyle = {
  width: 4,
  height: 18,
  borderRadius: 2,
  backgroundColor: colors.theme,
  marginRight: 10,
}

const $sectionTitle: TextStyle = {
  flex: 1,
  fontFamily: typography.primary.semiBold,
  fontSize: 18,
  lineHeight: 24,
  color: colors.design.heading,
}

const $sectionAction: TextStyle = {
  fontSize: 14,
  color: colors.theme,
}

const $welcome: ViewStyle = {
  marginBottom: 18,
}

const $welcomeSmall: TextStyle = {
  fontSize: 14,
  lineHeight: 20,
  color: colors.design.cardLabel,
}

const $welcomeName: TextStyle = {
  fontFamily: typography.primary.bold,
  fontSize: 26,
  lineHeight: 34,
  color: colors.design.heading,
}

const $hero: ViewStyle = {
  backgroundColor: colors.theme,
  borderRadius: 18,
  paddingHorizontal: 22,
  paddingVertical: 20,
  marginBottom: 16,
}

const $heroTop: ViewStyle = {
  flexDirection: "row",
  alignItems: "center",
  justifyContent: "space-between",
}

const $heroLabel: TextStyle = {
  fontSize: 14,
  lineHeight: 20,
  color: "rgba(255, 255, 255, 0.8)",
}

const $heroAmount: TextStyle = {
  fontFamily: typography.primary.bold,
  fontSize: 38,
  lineHeight: 46,
  color: colors.white,
}

const $heroIcon: ViewStyle = {
  width: 52,
  height: 52,
  borderRadius: 26,
  backgroundColor: "rgba(255, 255, 255, 0.18)",
  alignItems: "center",
  justifyContent: "center",
}

const $heroDivider: ViewStyle = {
  height: 1,
  backgroundColor: "rgba(255, 255, 255, 0.25)",
  marginVertical: 16,
}

const $heroBottom: ViewStyle = {
  flexDirection: "row",
  alignItems: "center",
  justifyContent: "space-between",
}

const $heroToday: TextStyle = {
  fontFamily: typography.primary.semiBold,
  fontSize: 22,
  lineHeight: 28,
  color: colors.white,
}

const $heroButton: ViewStyle = {
  flexDirection: "row",
  alignItems: "center",
  backgroundColor: colors.white,
  borderRadius: 20,
  paddingVertical: 9,
  paddingHorizontal: 16,
}

const $heroButtonText: TextStyle = {
  fontFamily: typography.primary.medium,
  fontSize: 13,
  color: colors.theme,
  marginRight: 8,
}

const $tiles: ViewStyle = {
  flexDirection: "row",
  marginBottom: 28,
}

const $tile: ViewStyle = {
  flex: 1,
  alignItems: "center",
  backgroundColor: colors.white,
  borderRadius: 14,
  borderWidth: 1,
  borderColor: "#F0F0F0",
  paddingVertical: 16,
  marginRight: 12,
}

const $tileValue: TextStyle = {
  fontFamily: typography.primary.bold,
  fontSize: 24,
  lineHeight: 30,
  color: colors.theme,
}

const $tileLabel: TextStyle = {
  fontSize: 13,
  lineHeight: 18,
  color: colors.design.cardLabel,
}

const $grid: ViewStyle = {
  flexDirection: "row",
  flexWrap: "wrap",
  justifyContent: "space-between",
  marginBottom: 12,
}

const $actionWide: ViewStyle = {
  width: "23.5%",
}

const $action: ViewStyle = {
  width: "48%",
  flexDirection: "row",
  alignItems: "center",
  backgroundColor: colors.white,
  borderRadius: 14,
  borderWidth: 1,
  borderColor: "#F0F0F0",
  padding: 12,
  marginBottom: 14,
}

const $actionIcon: ViewStyle = {
  width: 40,
  height: 40,
  borderRadius: 20,
  backgroundColor: colors.design.cardPink,
  alignItems: "center",
  justifyContent: "center",
  marginRight: 10,
}

const $actionImage: ImageStyle = {
  width: 20,
  height: 20,
}

const $actionText: TextStyle = {
  flex: 1,
  fontFamily: typography.primary.medium,
  fontSize: 14,
  color: colors.design.heading,
}

// ---------------------------------------------------------------------------

/** The round "Share a photo or video" button. Tapping it opens the New post screen. */
export function NewPostBar(props: { onPress: () => void }) {
  return (
    <Pressable
      onPress={props.onPress}
      accessibilityLabel="Share a photo or video"
      style={({ pressed }) => [$newPostIcon, pressed && { opacity: 0.8 }]}
    >
      <FontAwesome name="plus" size={15} color={colors.white} />
    </Pressable>
  )
}

const $newPostIcon: ViewStyle = {
  width: 38,
  height: 38,
  borderRadius: 19,
  backgroundColor: colors.theme,
  alignItems: "center",
  justifyContent: "center",
}
