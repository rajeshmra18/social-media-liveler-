import React, { useEffect, useState } from "react"
import { ActivityIndicator, Pressable, TextInput, TextStyle, View, ViewStyle } from "react-native"
import moment from "moment"
import { Text } from "../../components"
import { AdminAd, adminApi, formatUsd } from "../../api/api"
import { colors, typography } from "../../theme"

const onlyDigits = (text: string) => text.replace(/[^0-9]/g, "")
const asText = (value: number | null) => (value === null ? "" : String(value))
const asLimit = (text: string) => (text ? Number(text) : null)

function endLine(ad: AdminAd) {
  if (ad.ends_at) {
    const end = moment(ad.ends_at)
    return `${end.isAfter() ? "Ends" : "Ended"} ${end.format("D MMM YYYY")}`
  }
  return ad.run_days ? `Runs ${ad.run_days} days once it goes live` : "No end date"
}

/** How an ad has done, and the limits of its campaign: it completes at its target views or when its days run out. */
export function AdCampaign({ ad, onSaved }: { ad: AdminAd; onSaved: () => void }) {
  const [target, setTarget] = useState(asText(ad.target_views))
  const [days, setDays] = useState(asText(ad.run_days))
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState("")

  useEffect(() => {
    setTarget(asText(ad.target_views))
    setDays(asText(ad.run_days))
  }, [ad.target_views, ad.run_days])

  const hasChanged = target !== asText(ad.target_views) || days !== asText(ad.run_days)
  const { results } = ad
  const progress = ad.target_views ? Math.min(1, results.views / ad.target_views) : 0

  async function save() {
    setIsSaving(true)
    setError("")
    const result = await adminApi.setAdCampaign(ad.id, {
      target_views: asLimit(target),
      run_days: asLimit(days),
    })
    setIsSaving(false)
    if (result.ok) onSaved()
    else {
      const { fieldErrors, message } = result.error
      setError(fieldErrors.target_views ?? fieldErrors.run_days ?? message)
    }
  }

  return (
    <View style={$box}>
      <View style={$stats}>
        <Stat value={String(results.views)} label="Views" />
        <Stat value={String(results.people)} label="People" />
        <Stat value={formatUsd(results.paid)} label="Paid" />
      </View>
      <Text
        text={`${results.plays} ${results.plays === 1 ? "play" : "plays"} started. Only views that played long enough are paid.`}
        style={$note}
      />

      {!!ad.target_views && (
        <View style={$progressRow}>
          <View style={$track}>
            <View style={[$fill, { width: `${progress * 100}%` }]} />
          </View>
          <Text text={`${results.views} of ${ad.target_views}`} style={$note} />
        </View>
      )}
      <Text text={endLine(ad)} style={$note} />

      {ad.status !== "rejected" && (
        <>
          <View style={$fields}>
            <View style={$field}>
              <Text text="Target views" style={$label} />
              <TextInput
                value={target}
                onChangeText={(text) => setTarget(onlyDigits(text))}
                keyboardType="number-pad"
                placeholder="No limit"
                placeholderTextColor={colors.placeHolder}
                accessibilityLabel="Target views"
                editable={!isSaving}
                style={$input}
              />
            </View>
            <View style={$field}>
              <Text text="Days to run" style={$label} />
              <TextInput
                value={days}
                onChangeText={(text) => setDays(onlyDigits(text))}
                keyboardType="number-pad"
                placeholder="No limit"
                placeholderTextColor={colors.placeHolder}
                accessibilityLabel="Days to run"
                editable={!isSaving}
                style={$input}
              />
            </View>
          </View>
          {!!error && <Text text={error} style={$error} />}
          {hasChanged &&
            (isSaving ? (
              <ActivityIndicator color={colors.theme} style={$saving} />
            ) : (
              <Pressable onPress={save} accessibilityRole="button" style={({ pressed }) => [$save, pressed && { opacity: 0.8 }]}>
                <Text text="Save campaign" style={$saveText} />
              </Pressable>
            ))}
        </>
      )}
    </View>
  )
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <View style={$stat}>
      <Text text={value} style={$statValue} numberOfLines={1} />
      <Text text={label} style={$statLabel} />
    </View>
  )
}

const $box: ViewStyle = {
  backgroundColor: "#F8F8FA",
  borderRadius: 12,
  padding: 12,
  marginTop: 10,
}

const $stats: ViewStyle = {
  flexDirection: "row",
  gap: 8,
}

const $stat: ViewStyle = {
  flex: 1,
}

const $statValue: TextStyle = {
  fontFamily: typography.primary.semiBold,
  fontSize: 16,
  lineHeight: 22,
  color: colors.design.heading,
}

const $statLabel: TextStyle = {
  fontSize: 12,
  lineHeight: 16,
  color: colors.design.cardLabel,
}

const $note: TextStyle = {
  fontSize: 12,
  lineHeight: 17,
  color: colors.design.cardLabel,
  marginTop: 6,
}

const $progressRow: ViewStyle = {
  marginTop: 4,
}

const $track: ViewStyle = {
  height: 6,
  borderRadius: 3,
  backgroundColor: colors.design.cardPink,
  overflow: "hidden",
  marginTop: 6,
}

const $fill: ViewStyle = {
  height: "100%",
  backgroundColor: colors.theme,
}

const $fields: ViewStyle = {
  flexDirection: "row",
  gap: 8,
  marginTop: 12,
}

const $field: ViewStyle = {
  flex: 1,
}

const $label: TextStyle = {
  fontFamily: typography.primary.medium,
  fontSize: 12,
  lineHeight: 16,
  color: colors.design.heading,
  marginBottom: 4,
}

const $input: TextStyle = {
  height: 40,
  borderWidth: 1,
  borderColor: colors.design.inputBorder,
  borderRadius: 10,
  backgroundColor: colors.white,
  paddingHorizontal: 10,
  fontSize: 14,
  color: colors.design.heading,
}

const $error: TextStyle = {
  fontSize: 13,
  lineHeight: 18,
  color: colors.error,
  marginTop: 8,
}

const $saving: ViewStyle = {
  marginTop: 12,
}

const $save: ViewStyle = {
  height: 38,
  borderRadius: 10,
  backgroundColor: colors.theme,
  alignItems: "center",
  justifyContent: "center",
  marginTop: 10,
}

const $saveText: TextStyle = {
  fontFamily: typography.primary.semiBold,
  fontSize: 13,
  lineHeight: 18,
  color: colors.white,
}
