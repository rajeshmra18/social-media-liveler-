import React, { useState } from "react"
import { Pressable, TextStyle, View, ViewStyle } from "react-native"
import { Image } from "expo-image"
import FontAwesome from "@expo/vector-icons/FontAwesome"
import { colors, typography } from "../../theme"
import { Text } from "../Text"
import { AdminChart, AdminPerson, mediaUrl } from "../../api/api"
import { designProfile } from "../../../assets/design"

/** A number with its thousands marked, like 1,250 */
export const adminNumber = (value: number) => value.toLocaleString("en-US")

/** A number with its word, like "1 post" or "3 posts" */
export const adminCount = (value: number, word: string) => `${adminNumber(value)} ${word}${value === 1 ? "" : "s"}`

/** Headline numbers, two to a row */
export function AdminTiles({ tiles }: { tiles: { label: string; value: number | string; note?: string }[] }) {
  return (
    <View style={$tiles}>
      {tiles.map((tile) => (
        <View key={tile.label} style={$tile}>
          <Text text={tile.label} style={$tileLabel} numberOfLines={1} />
          <Text text={typeof tile.value === "number" ? adminNumber(tile.value) : tile.value} style={$tileValue} />
          {!!tile.note && <Text text={tile.note} style={$tileNote} />}
        </View>
      ))}
    </View>
  )
}

/**
 * Columns for one measure, one for each day. Tapping a column shows its value and day above the chart;
 * every value is also in the table on the Reports screen.
 */
export function AdminBarChart({ chart }: { chart: AdminChart }) {
  const [picked, setPicked] = useState<number | null>(null)
  const bar = picked === null ? undefined : chart.bars[picked]

  return (
    <View style={$card}>
      <Text text={chart.title} style={$cardTitle} />
      <Text
        text={bar ? `${adminNumber(bar.value)} on ${bar.label}` : `${adminNumber(chart.total)} in this period. Tap a day.`}
        style={$readout}
      />
      <View style={$plot}>
        <View style={$ticks}>
          <Text text={adminNumber(chart.top)} style={$axisText} />
          <Text text="0" style={$axisText} />
        </View>
        <View style={$bars}>
          {chart.bars.map((item, index) => (
            <Pressable
              key={index}
              style={[$column, picked === index && $columnPicked]}
              onPress={() => setPicked(picked === index ? null : index)}
              accessibilityLabel={`${adminNumber(item.value)} on ${item.label}`}
            >
              {item.value > 0 && <View style={[$bar, { height: `${item.height}%` }]} />}
            </Pressable>
          ))}
        </View>
      </View>
      <View style={$dates}>
        <Text text={chart.first} style={$axisText} />
        <Text text={chart.last} style={$axisText} />
      </View>
    </View>
  )
}

/** Active or suspended, with Admin or Staff beside it for those accounts */
export function AdminStatus({ person }: { person: Pick<AdminPerson, "is_active" | "role"> }) {
  return (
    <View style={$badges}>
      <View style={[$badge, person.is_active ? $badgeGood : $badgeBad]}>
        <Text text={person.is_active ? "Active" : "Suspended"} style={person.is_active ? $badgeGoodText : $badgeBadText} />
      </View>
      {person.role !== "member" && (
        <View style={[$badge, $badgePlain]}>
          <Text text={person.role === "admin" ? "Admin" : "Staff"} style={$badgePlainText} />
        </View>
      )}
    </View>
  )
}

/** One account in a list: photo, name, a line about it and its status */
export function AdminPersonRow({
  person,
  subtitle,
  showStatus = true,
  note,
  onPress,
}: {
  person: AdminPerson
  subtitle?: string
  showStatus?: boolean
  /** A short text beside the status */
  note?: string
  onPress: () => void
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityLabel={`Open ${person.name}`}
      style={({ pressed }) => [$row, pressed && { backgroundColor: colors.design.navHover }]}
    >
      <Image
        source={person.profile_photo ? { uri: mediaUrl(person.profile_photo) } : designProfile}
        style={$rowPhoto}
        contentFit="cover"
        cachePolicy="memory-disk"
      />
      <View style={$rowText}>
        <Text text={person.name} style={$rowName} numberOfLines={1} />
        <Text text={subtitle ?? person.email} style={$rowSubtitle} numberOfLines={1} />
        {showStatus && (
          <View style={$statusRow}>
            <AdminStatus person={person} />
            {!!note && <Text text={note} style={$rowNote} numberOfLines={1} />}
          </View>
        )}
      </View>
      <FontAwesome name="angle-right" size={20} color={colors.design.actionText} />
    </Pressable>
  )
}

const $tiles: ViewStyle = {
  flexDirection: "row",
  flexWrap: "wrap",
  gap: 10,
}

const $tile: ViewStyle = {
  flexGrow: 1,
  flexBasis: "45%",
  backgroundColor: colors.white,
  borderRadius: 16,
  borderWidth: 1,
  borderColor: "#F0F0F0",
  padding: 14,
}

const $tileLabel: TextStyle = {
  fontFamily: typography.primary.medium,
  fontSize: 13,
  lineHeight: 18,
  color: colors.design.heading,
}

const $tileValue: TextStyle = {
  fontFamily: typography.primary.bold,
  fontSize: 24,
  lineHeight: 30,
  color: "#222226",
}

const $tileNote: TextStyle = {
  fontSize: 12,
  lineHeight: 16,
  color: colors.design.msgMuted,
  marginTop: 2,
}

const $card: ViewStyle = {
  backgroundColor: colors.white,
  borderRadius: 16,
  borderWidth: 1,
  borderColor: "#F0F0F0",
  padding: 14,
  marginTop: 12,
}

const $cardTitle: TextStyle = {
  fontFamily: typography.primary.semiBold,
  fontSize: 15,
  lineHeight: 20,
  color: "#222226",
}

const $readout: TextStyle = {
  fontSize: 13,
  lineHeight: 18,
  color: colors.design.msgMuted,
  marginTop: 2,
  marginBottom: 10,
}

const $plot: ViewStyle = {
  flexDirection: "row",
  gap: 8,
}

const $ticks: ViewStyle = {
  height: 110,
  justifyContent: "space-between",
  alignItems: "flex-end",
}

const $axisText: TextStyle = {
  fontSize: 11,
  lineHeight: 14,
  color: colors.design.msgMuted,
}

const $bars: ViewStyle = {
  flex: 1,
  height: 110,
  flexDirection: "row",
  gap: 2,
  borderTopWidth: 1,
  borderBottomWidth: 1,
  borderColor: "#ECECEF",
}

const $column: ViewStyle = {
  flex: 1,
  height: "100%",
  justifyContent: "flex-end",
  alignItems: "center",
}

const $columnPicked: ViewStyle = {
  backgroundColor: colors.design.navHover,
}

const $bar: ViewStyle = {
  width: "100%",
  maxWidth: 24,
  minHeight: 2,
  backgroundColor: colors.theme,
  borderTopLeftRadius: 4,
  borderTopRightRadius: 4,
}

const $dates: ViewStyle = {
  flexDirection: "row",
  justifyContent: "space-between",
  marginTop: 6,
}

const $badges: ViewStyle = {
  flexDirection: "row",
  gap: 6,
  marginTop: 4,
}

const $badge: ViewStyle = {
  borderRadius: 12,
  paddingHorizontal: 9,
  paddingVertical: 2,
}

const $badgeGood: ViewStyle = { backgroundColor: "#E3F2E8" }

const $badgeBad: ViewStyle = { backgroundColor: "#FBE7E8" }

const $badgePlain: ViewStyle = { backgroundColor: "#F1F1F4" }

const $badgeGoodText: TextStyle = {
  fontFamily: typography.primary.semiBold,
  fontSize: 11,
  lineHeight: 15,
  color: "#1B6E3C",
}

const $badgeBadText: TextStyle = {
  fontFamily: typography.primary.semiBold,
  fontSize: 11,
  lineHeight: 15,
  color: "#A3161F",
}

const $badgePlainText: TextStyle = {
  fontFamily: typography.primary.semiBold,
  fontSize: 11,
  lineHeight: 15,
  color: "#5F5F67",
}

const $row: ViewStyle = {
  flexDirection: "row",
  alignItems: "center",
  paddingVertical: 10,
  paddingHorizontal: 12,
  borderRadius: 14,
}

const $statusRow: ViewStyle = {
  flexDirection: "row",
  alignItems: "center",
  gap: 8,
}

const $rowNote: TextStyle = {
  flexShrink: 1,
  fontSize: 12,
  lineHeight: 16,
  color: colors.design.msgMuted,
  marginTop: 4,
}

const $rowPhoto = {
  width: 44,
  height: 44,
  borderRadius: 22,
  marginRight: 12,
  backgroundColor: "#EEEEF1",
}

const $rowText: ViewStyle = {
  flex: 1,
  marginRight: 8,
}

const $rowName: TextStyle = {
  fontFamily: typography.primary.semiBold,
  fontSize: 15,
  lineHeight: 20,
  color: "#222226",
}

const $rowSubtitle: TextStyle = {
  fontSize: 13,
  lineHeight: 18,
  color: colors.design.msgMuted,
}
