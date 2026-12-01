import React, { useCallback } from "react"
import { Image, ImageStyle, Pressable, TextStyle, View, ViewStyle } from "react-native"
import { observer } from "mobx-react-lite"
import Ionicons from "@expo/vector-icons/Ionicons"
import { useFocusEffect } from "@react-navigation/native"
import { colors, typography } from "../../theme"
import { formatUsd } from "../../api/api"
import { useStores } from "../../models"
import { Text } from "../Text"
import { designMoneyBag, designTrophy } from "../../../assets/design"

/** The earnings section of the card at the top of Clips. Tapping it opens the report. */
export const EarningsTile = observer(function EarningsTile({ onPress }: { onPress: () => void }) {
  const {
    userProfile: { balance, loadEarnings },
  } = useStores()
  const shown = formatUsd(balance)

  // Asked again each time the screen comes back into view
  useFocusEffect(
    useCallback(() => {
      loadEarnings()
    }, [loadEarnings]),
  )

  return (
    <Pressable
      onPress={onPress}
      accessibilityLabel={`Earnings: ${shown}. Open your earnings report.`}
      style={({ pressed }) => [$tile, pressed && { opacity: 0.6 }]}
    >
      <View style={$tileIcon}>
        <Ionicons name="wallet" size={15} color={colors.theme} />
      </View>
      <View>
        <Text text={shown} style={$tileValue} numberOfLines={1} />
        <Text text="Earnings" style={$tileNote} numberOfLines={1} />
      </View>
    </Pressable>
  )
})

// Only as wide as it needs, which leaves the likes beside it room for their reset time
const $tile: ViewStyle = {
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

const $tileValue: TextStyle = {
  fontFamily: typography.primary.bold,
  fontSize: 15,
  lineHeight: 19,
  color: "#222226",
}

const $tileNote: TextStyle = {
  fontSize: 10,
  lineHeight: 13,
  color: colors.design.cardLabel,
}

export interface EarningsCardsProps {
  onViewReport?: () => void
}

/**
 * "Total earning" and "Todays earning" cards from the design's right sidebar.
 */
export const EarningsCards = observer(function EarningsCards(props: EarningsCardsProps) {
  const { onViewReport } = props
  const {
    userProfile: { balance, earnedToday },
  } = useStores()

  return (
    <View>
      <View style={$totalCard}>
        <View style={$row}>
          <Image source={designTrophy} style={$icon} />
          <View style={$title}>
            <Text text={formatUsd(balance)} style={$amount} />
            <Text text="Balance" style={$label} />
          </View>
        </View>
        <Pressable onPress={onViewReport} disabled={!onViewReport}>
          <Text text="View  Full Report" style={$viewReport} />
        </Pressable>
      </View>
      <View style={$todayCard}>
        <View style={$rowPlain}>
          <Image source={designMoneyBag} style={$icon} />
          <View style={$title}>
            <Text text={formatUsd(earnedToday)} style={$amount} />
            <Text text="Todays earning" style={$label} />
          </View>
        </View>
      </View>
    </View>
  )
})

const $totalCard: ViewStyle = {
  backgroundColor: colors.design.card,
  paddingHorizontal: 30,
  paddingVertical: 20,
  marginBottom: 30,
  borderRadius: 10,
}

const $todayCard: ViewStyle = {
  backgroundColor: colors.design.cardPink,
  paddingHorizontal: 30,
  paddingTop: 10,
  paddingBottom: 16,
  borderRadius: 10,
}

const $row: ViewStyle = {
  flexDirection: "row",
  alignItems: "center",
  borderBottomWidth: 1,
  borderBottomColor: "#DEE2E6",
  paddingBottom: 8,
}

const $rowPlain: ViewStyle = {
  flexDirection: "row",
  alignItems: "center",
}

const $icon: ImageStyle = {
  width: 53,
  height: 53,
  marginTop: 5,
}

const $title: ViewStyle = {
  marginLeft: "auto",
  paddingTop: 5,
  alignItems: "flex-end",
}

const $amount: TextStyle = {
  fontFamily: typography.primary.bold,
  color: colors.theme,
  fontSize: 30,
  lineHeight: 36,
}

const $label: TextStyle = {
  fontSize: 14,
  lineHeight: 20,
  color: colors.design.cardLabel,
}

const $viewReport: TextStyle = {
  fontSize: 14,
  textAlign: "center",
  color: colors.theme,
  marginTop: 10,
}
