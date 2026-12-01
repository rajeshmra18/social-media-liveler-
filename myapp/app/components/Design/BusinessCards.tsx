import React from "react"
import { Image, ImageStyle, Pressable, ScrollView, TextStyle, View, ViewStyle } from "react-native"
import { colors, typography } from "../../theme"
import { translate } from "../../i18n"
import { Text } from "../Text"
import { videoSlash } from "../../../assets/icons_"

/**
 * Pieces of the Business page (ads), in the same card style as the Home and Account screens.
 */

export interface PillTab {
  /** i18n key of the tab's name, e.g. "tabsTitle.live" */
  title: string
  value: string
  count: number
}

export interface PillTabsProps {
  data: PillTab[]
  selectedTab: string
  onPress: (value: string) => void
}

/** Tabs as one rounded strip. The open tab is red; every tab shows its ad count. More than three scroll sideways. */
export function PillTabs(props: PillTabsProps) {
  const { data, selectedTab, onPress } = props
  const scrolls = data.length > 3

  const tabs = data.map((tab) => {
    const selected = tab.value === selectedTab
    return (
      <Pressable
        key={tab.value}
        onPress={() => onPress(tab.value)}
        style={[$tab, scrolls ? $tabScrolling : $tabFilling, selected && $tabSelected]}
      >
        <Text text={translate(tab.title as any)} style={[$tabText, selected && $tabTextSelected]} />
        <View style={[$badge, selected && $badgeSelected]}>
          <Text text={String(tab.count)} style={[$badgeText, selected && $badgeTextSelected]} />
        </View>
      </Pressable>
    )
  })

  return scrolls ? (
    <View style={$strip}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        {tabs}
      </ScrollView>
    </View>
  ) : (
    <View style={$strip}>{tabs}</View>
  )
}

// ---------------------------------------------------------------------------

/** Shown in place of the list when a tab has no ads */
export function EmptyAds(props: { text: string }) {
  return (
    <View style={$empty}>
      <View style={$emptyCircle}>
        <Image source={videoSlash} style={$emptyImage} resizeMode="contain" />
      </View>
      <Text text={props.text} style={$emptyText} />
    </View>
  )
}

// ---------------------------------------------------------------------------

const $strip: ViewStyle = {
  flexDirection: "row",
  backgroundColor: "#F4F4F6",
  borderRadius: 26,
  padding: 4,
  marginBottom: 16,
}

const $tab: ViewStyle = {
  flexDirection: "row",
  alignItems: "center",
  justifyContent: "center",
  borderRadius: 22,
  paddingVertical: 10,
}

const $tabFilling: ViewStyle = {
  flex: 1,
}

const $tabScrolling: ViewStyle = {
  paddingHorizontal: 14,
}

const $tabSelected: ViewStyle = {
  backgroundColor: colors.theme,
  shadowColor: colors.black,
  shadowOffset: { width: 0, height: 2 },
  shadowOpacity: 0.2,
  shadowRadius: 4,
  elevation: 2,
}

const $tabText: TextStyle = {
  fontFamily: typography.primary.medium,
  fontSize: 14,
  color: colors.design.cardLabel,
}

const $tabTextSelected: TextStyle = {
  color: colors.white,
}

const $badge: ViewStyle = {
  minWidth: 20,
  height: 20,
  borderRadius: 10,
  paddingHorizontal: 5,
  marginLeft: 6,
  backgroundColor: "#E4E4E8",
  alignItems: "center",
  justifyContent: "center",
}

const $badgeSelected: ViewStyle = {
  backgroundColor: "rgba(255, 255, 255, 0.25)",
}

const $badgeText: TextStyle = {
  fontFamily: typography.primary.semiBold,
  fontSize: 11,
  lineHeight: 15,
  color: colors.design.cardLabel,
}

const $badgeTextSelected: TextStyle = {
  color: colors.white,
}

const $empty: ViewStyle = {
  flex: 1,
  alignItems: "center",
  justifyContent: "center",
  paddingBottom: 40,
}

const $emptyCircle: ViewStyle = {
  width: 96,
  height: 96,
  borderRadius: 48,
  backgroundColor: colors.design.cardPink,
  alignItems: "center",
  justifyContent: "center",
  marginBottom: 16,
}

const $emptyImage: ImageStyle = {
  width: 44,
  height: 44,
}

const $emptyText: TextStyle = {
  fontFamily: typography.primary.medium,
  fontSize: 16,
  color: colors.design.heading,
}
