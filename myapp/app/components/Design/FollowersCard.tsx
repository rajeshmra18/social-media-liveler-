import React from "react"
import { Image, ImageStyle, Pressable, TextStyle, View, ViewStyle } from "react-native"
import { observer } from "mobx-react-lite"
import { colors, typography } from "../../theme"
import { useStores } from "../../models"
import { Text } from "../Text"
import { designChat, designEarning, designFollowers, designFollowing } from "../../../assets/design"

export interface FollowersCardProps {
  onViewAll?: () => void
}

/**
 * "following | Followers" counts box from the design's left sidebar.
 */
export const FollowersCard = observer(function FollowersCard(props: FollowersCardProps) {
  const { onViewAll } = props
  const {
    userProfile: { count },
  } = useStores()

  return (
    <View style={$card}>
      <View style={$counts}>
        <View style={[$count, $countLeft]}>
          <Text text={String(count?.following ?? 0)} style={$number} />
          <Text text="following" style={$label} />
        </View>
        <View style={$count}>
          <Text text={String(count?.followers ?? 0)} style={$number} />
          <Text text="Followers" style={$label} />
        </View>
      </View>
      <Pressable onPress={onViewAll} disabled={!onViewAll}>
        <Text text="View All" style={$viewAll} />
      </Pressable>
    </View>
  )
})

export interface SideNavListProps {
  onMessage: () => void
  onFollowers: () => void
  onFollowing: () => void
  onEarnings: () => void
}

/**
 * Message / Followers / Following / Earnings Report list from the design's left sidebar.
 */
export function SideNavList(props: SideNavListProps) {
  const items = [
    { icon: designChat, label: "Message", onPress: props.onMessage },
    { icon: designFollowers, label: "Followers", onPress: props.onFollowers },
    { icon: designFollowing, label: "Following", onPress: props.onFollowing },
    { icon: designEarning, label: "Earnings Report", onPress: props.onEarnings },
  ]

  return (
    <View style={$navList}>
      {items.map((item) => (
        <Pressable
          key={item.label}
          onPress={item.onPress}
          style={({ pressed }) => [$navItem, pressed && { backgroundColor: colors.design.navHover }]}
        >
          <Image source={item.icon} style={$navIcon} resizeMode="contain" />
          <Text text={item.label} style={$navText} />
        </Pressable>
      ))}
    </View>
  )
}

const $card: ViewStyle = {
  backgroundColor: colors.design.card,
  marginBottom: 30,
  paddingTop: 20,
  paddingBottom: 10,
  borderRadius: 10,
}

const $counts: ViewStyle = {
  flexDirection: "row",
  justifyContent: "center",
  alignItems: "center",
}

const $count: ViewStyle = {
  paddingHorizontal: 15,
  alignItems: "center",
}

const $countLeft: ViewStyle = {
  borderRightWidth: 1,
  borderRightColor: "#DEE2E6",
}

const $number: TextStyle = {
  fontFamily: typography.primary.semiBold,
  color: colors.theme,
  fontSize: 25,
  lineHeight: 32,
  marginTop: 20,
}

const $label: TextStyle = {
  fontSize: 14,
  color: colors.design.cardLabel,
}

const $viewAll: TextStyle = {
  fontSize: 14,
  textAlign: "center",
  color: colors.theme,
  paddingTop: 20,
}

const $navList: ViewStyle = {
  paddingTop: 8,
  marginBottom: 8,
}

const $navItem: ViewStyle = {
  flexDirection: "row",
  alignItems: "center",
  paddingVertical: 12,
  paddingHorizontal: 20,
}

const $navIcon: ImageStyle = {
  width: 20,
  height: 20,
  marginRight: 20,
}

const $navText: TextStyle = {
  fontSize: 16,
  color: "rgba(51, 51, 51, 0.85)",
}
