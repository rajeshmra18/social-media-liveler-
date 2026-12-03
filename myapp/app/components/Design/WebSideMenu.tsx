import React, { useEffect, useState } from "react"
import { Image, ImageStyle, Pressable, ScrollView, TextStyle, View, ViewStyle } from "react-native"
import { Image as FastImage } from "expo-image"
import FontAwesome from "@expo/vector-icons/FontAwesome"
import Ionicons from "@expo/vector-icons/Ionicons"
import { BottomTabBarProps } from "@react-navigation/bottom-tabs"
import { observer } from "mobx-react-lite"
import { notificationsApi } from "../../api/api"
import { useStores } from "../../models"
import { colors, typography } from "../../theme"
import { useWebLayout } from "../../utils/webLayout"
import { designLogo, designProfile } from "../../../assets/design"
import { Text } from "../Text"

const ITEMS: Record<string, { icon: React.ComponentProps<typeof FontAwesome>["name"]; label: string }> = {
  HomeTab: { icon: "home", label: "Home" },
  ClipsTab: { icon: "play-circle", label: "Clips" },
  BusinessDevelopmentTab: { icon: "briefcase", label: "Business" },
  Chat: { icon: "comments", label: "Chat" },
}

/** The first page of each tab, where choosing an open tab takes you back to */
const TAB_HOMES: Record<string, string> = {
  HomeTab: "Home",
  ClipsTab: "Clips",
  BusinessDevelopmentTab: "BusinessDevelopment",
  Chat: "Messages",
  Profile: "UserProfile",
}

/** How often the menu asks whether something new has happened */
const NOTIFICATIONS_REFRESH_MS = 30000

/** The name of the page open inside a tab */
function openPageOf(route: BottomTabBarProps["state"]["routes"][number]) {
  const nested = route.state
  return nested && typeof nested.index === "number" ? nested.routes[nested.index].name : undefined
}

/**
 * The bottom tabs of the phone app as a side menu, for wide windows. From FULL_MENU_AT it shows names beside the
 * icons, below that a slim rail with the names under them. Notifications sits here too, as the top bar has no room
 * for it in a column.
 */
export const WebSideMenu = observer(function WebSideMenu({
  state,
  navigation,
  chatPeople = 0,
}: BottomTabBarProps & { chatPeople?: number }) {
  const {
    userProfile: { profile, user },
  } = useStores()
  const { hasFullMenu, menuWidth } = useWebLayout()
  const [unread, setUnread] = useState(0)

  const openTab = state.routes[state.index]
  const openPage = openPageOf(openTab)

  useEffect(() => {
    let stopped = false
    const ask = async () => {
      const result = await notificationsApi.unread()
      if (!stopped && result.ok) setUnread(result.data.unread)
    }
    ask()
    const timer = setInterval(ask, NOTIFICATIONS_REFRESH_MS)
    return () => {
      stopped = true
      clearInterval(timer)
    }
    // Asked again on every move, so the count goes as soon as the page has been seen
  }, [openTab.name, openPage])

  const goTo = (route: (typeof state.routes)[number]) => {
    const event = navigation.emit({ type: "tabPress", target: route.key, canPreventDefault: true })
    if (event.defaultPrevented) return
    if (route.key !== openTab.key) navigation.navigate(route.name)
    else navigation.navigate(route.name, { screen: TAB_HOMES[route.name], pop: true })
  }

  const profileRoute = state.routes.find((route) => route.name === "Profile")
  const isNotifications = openPage === "Notifications"
  const name = user?.name ?? ""

  return (
    <View style={[$menu, { width: menuWidth }, !hasFullMenu && $menuRail]} accessibilityRole="navigation">
      <View style={[$brand, !hasFullMenu && $brandRail]}>
        {hasFullMenu ? (
          <Image source={designLogo} style={$logo} resizeMode="contain" accessibilityLabel="Liveler" />
        ) : (
          <View style={$logoClip}>
            <Image source={designLogo} style={$logoMark} resizeMode="contain" accessibilityLabel="Liveler" />
          </View>
        )}
      </View>

      <ScrollView style={$scroll} contentContainerStyle={$items} showsVerticalScrollIndicator={false}>
        {state.routes
          .filter((route) => ITEMS[route.name])
          .map((route) => (
            <MenuItem
              key={route.key}
              compact={!hasFullMenu}
              label={ITEMS[route.name].label}
              // How many people wrote something not yet read
              count={route.name === "Chat" ? chatPeople : undefined}
              isOpen={route.key === openTab.key && !isNotifications}
              onPress={() => goTo(route)}
              icon={(color) => <FontAwesome name={ITEMS[route.name].icon} size={18} color={color} />}
            />
          ))}
        <MenuItem
          compact={!hasFullMenu}
          label="Notifications"
          shortLabel="Alerts"
          isOpen={isNotifications}
          count={unread}
          onPress={() => navigation.navigate(openTab.name, { screen: "Notifications" })}
          icon={(color) => <Ionicons name={unread > 0 ? "heart" : "heart-outline"} size={20} color={color} />}
        />
      </ScrollView>

      {!!profileRoute && (
        <View style={$bottom}>
          <MenuItem
            compact={!hasFullMenu}
            label={hasFullMenu && name ? name : "Profile"}
            isOpen={profileRoute.key === openTab.key && !isNotifications}
            onPress={() => goTo(profileRoute)}
            icon={() => (
              <FastImage
                source={profile?.profile_picture ? { uri: profile.profile_picture } : designProfile}
                style={$photo}
                contentFit="cover"
                cachePolicy="memory-disk"
              />
            )}
          />
        </View>
      )}
    </View>
  )
})

function MenuItem({
  label,
  shortLabel,
  icon,
  isOpen,
  count,
  compact,
  onPress,
}: {
  label: string
  shortLabel?: string
  icon: (color: string) => React.ReactNode
  isOpen: boolean
  count?: number
  compact: boolean
  onPress: () => void
}) {
  const color = isOpen ? colors.theme : colors.white
  const badge = !!count && <Count value={count} isOpen={isOpen} compact={compact} />
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="link"
      accessibilityLabel={count ? `${label}, ${count} new` : label}
      accessibilityState={{ selected: isOpen }}
      style={(state: any) => [
        compact ? $itemRail : $item,
        state.hovered && !isOpen && $itemHovered,
        isOpen && $itemOpen,
      ]}
    >
      <View style={$iconBox}>
        {icon(color)}
        {compact && badge}
      </View>
      <Text
        text={compact ? (shortLabel ?? label) : label}
        numberOfLines={1}
        style={[compact ? $labelRail : $label, { color }, isOpen && $labelOpen]}
      />
      {!compact && badge}
    </Pressable>
  )
}

function Count({ value, isOpen, compact }: { value: number; isOpen: boolean; compact: boolean }) {
  return (
    <View style={[compact ? $countRail : $count, isOpen && $countOpen]}>
      <Text text={value > 9 ? "9+" : String(value)} style={[$countText, isOpen && $countTextOpen]} />
    </View>
  )
}

const $menu: ViewStyle = {
  backgroundColor: colors.theme,
  paddingHorizontal: 14,
  paddingTop: 20,
  paddingBottom: 14,
  height: "100%",
}

const $menuRail: ViewStyle = {
  paddingHorizontal: 8,
}

const $brand: ViewStyle = {
  paddingHorizontal: 6,
  marginBottom: 22,
}

const $brandRail: ViewStyle = {
  alignItems: "center",
  paddingHorizontal: 0,
}

const $logo: ImageStyle = {
  width: 122,
  height: 40,
}

// The logo image holds the mark and then the name; the rail only has room for the mark
const $logoClip: ViewStyle = {
  width: 38,
  height: 38,
  overflow: "hidden",
}

const $logoMark: ImageStyle = {
  width: 118,
  height: 38,
}

const $scroll: ViewStyle = {
  flex: 1,
}

const $items: ViewStyle = {
  gap: 4,
}

const $bottom: ViewStyle = {
  borderTopWidth: 1,
  borderTopColor: "rgba(255, 255, 255, 0.22)",
  paddingTop: 10,
}

const $item: ViewStyle = {
  flexDirection: "row",
  alignItems: "center",
  gap: 12,
  paddingHorizontal: 12,
  height: 44,
  borderRadius: 12,
}

const $itemRail: ViewStyle = {
  alignItems: "center",
  justifyContent: "center",
  gap: 3,
  height: 58,
  borderRadius: 14,
}

const $itemHovered: ViewStyle = {
  backgroundColor: colors.design.brandDark,
}

const $itemOpen: ViewStyle = {
  backgroundColor: colors.white,
}

const $iconBox: ViewStyle = {
  width: 26,
  height: 26,
  alignItems: "center",
  justifyContent: "center",
}

const $label: TextStyle = {
  flex: 1,
  fontFamily: typography.primary.medium,
  fontSize: 15,
  lineHeight: 20,
}

const $labelRail: TextStyle = {
  fontFamily: typography.primary.medium,
  fontSize: 11,
  lineHeight: 14,
}

const $labelOpen: TextStyle = {
  fontFamily: typography.primary.semiBold,
}

const $photo: ImageStyle = {
  width: 26,
  height: 26,
  borderRadius: 13,
}

const $count: ViewStyle = {
  minWidth: 22,
  height: 22,
  borderRadius: 11,
  paddingHorizontal: 6,
  backgroundColor: colors.white,
  alignItems: "center",
  justifyContent: "center",
}

const $countRail: ViewStyle = {
  position: "absolute",
  top: -6,
  right: -10,
  minWidth: 18,
  height: 18,
  borderRadius: 9,
  paddingHorizontal: 4,
  backgroundColor: colors.white,
  alignItems: "center",
  justifyContent: "center",
}

const $countOpen: ViewStyle = {
  backgroundColor: colors.theme,
}

const $countText: TextStyle = {
  fontFamily: typography.primary.semiBold,
  fontSize: 11,
  lineHeight: 15,
  color: colors.theme,
}

const $countTextOpen: TextStyle = {
  color: colors.white,
}
