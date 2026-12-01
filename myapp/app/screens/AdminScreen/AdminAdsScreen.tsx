import React, { FC, useCallback, useEffect, useRef, useState } from "react"
import { ActivityIndicator, FlatList, Pressable, TextStyle, View, ViewStyle } from "react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import moment from "moment"
import { ProfileTabStackScreenProps } from "../../navigators"
import { EmptyNotice, SectionTitle, Text, TopBar } from "../../components"
import { AdStatus, AdminAd, adRatio, adminApi, mediaUrl } from "../../api/api"
import { useContentWidth } from "../../utils/webLayout"
import { AdPlayer } from "../BusinessDevelopmentScreen/AdPreview"
import { colors, typography } from "../../theme"
import { AdCampaign } from "./AdCampaign"

interface AdminAdsScreenProps extends ProfileTabStackScreenProps<"AdminAds"> {}

const FILTERS: { value: AdStatus; label: string }[] = [
  { value: "pending", label: "Pending" },
  { value: "approved", label: "Approved" },
  { value: "live", label: "Live" },
  { value: "completed", label: "Completed" },
  { value: "rejected", label: "Rejected" },
]

/** Ads people submitted. Watch one, set its campaign, then approve, reject, or put it live, one step at a time. */
export const AdminAdsScreen: FC<AdminAdsScreenProps> = function AdminAdsScreen({ navigation }) {
  const insets = useSafeAreaInsets()
  const contentWidth = useContentWidth()
  const [status, setStatus] = useState<AdStatus>("pending")
  const [ads, setAds] = useState<AdminAd[]>([])
  const [counts, setCounts] = useState<Record<AdStatus, number> | null>(null)
  const [page, setPage] = useState(1)
  const [pages, setPages] = useState(1)
  const [hasLoaded, setHasLoaded] = useState(false)
  const [error, setError] = useState("")
  const [watchingId, setWatchingId] = useState<number | null>(null)
  const [changingId, setChangingId] = useState<number | null>(null)
  // An answer for a filter left behind must not replace the newest one
  const latestRequest = useRef(0)

  const load = useCallback(
    async (nextPage: number) => {
      const request = ++latestRequest.current
      const result = await adminApi.ads(status, nextPage)
      if (request !== latestRequest.current) return
      setHasLoaded(true)
      if (!result.ok) {
        setError(result.error.message)
        return
      }
      setError("")
      setAds((current) => (nextPage === 1 ? result.data.results : [...current, ...result.data.results]))
      setCounts(result.data.counts)
      setPage(result.data.page)
      setPages(result.data.pages)
    },
    [status],
  )

  useEffect(() => {
    setHasLoaded(false)
    setWatchingId(null)
    load(1)
  }, [load])

  async function change(ad: AdminAd, next: AdStatus) {
    setChangingId(ad.id)
    setError("")
    const result = await adminApi.setAdStatus(ad.id, next)
    setChangingId(null)
    if (result.ok) load(1)
    else setError(result.error.fieldErrors.status ?? result.error.message)
  }

  return (
    <View style={$screen}>
      <TopBar onBack={() => navigation.goBack()} />
      <FlatList
        data={ads}
        keyExtractor={(ad) => String(ad.id)}
        contentContainerStyle={[$list, { paddingBottom: insets.bottom + 30 }]}
        onEndReachedThreshold={0.5}
        onEndReached={() => {
          if (page < pages) load(page + 1)
        }}
        ListHeaderComponent={
          <View>
            <SectionTitle title="Ads" />
            <View style={$filters}>
              {FILTERS.map((filter) => (
                <Pressable
                  key={filter.value}
                  onPress={() => setStatus(filter.value)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: status === filter.value }}
                  style={[$chip, status === filter.value && $chipOn]}
                >
                  <Text
                    text={counts ? `${filter.label} (${counts[filter.value]})` : filter.label}
                    style={[$chipText, status === filter.value && $chipTextOn]}
                  />
                </Pressable>
              ))}
            </View>
            {!!error && !!ads.length && <Text text={error} style={$error} />}
          </View>
        }
        renderItem={({ item }) => (
          <View style={$card}>
            <Text text={item.title} style={$title} />
            <Text
              text={`${item.owner.name} · ${moment(item.created_at).format("D MMM YYYY")}`}
              style={$meta}
              numberOfLines={1}
            />

            {watchingId === item.id && (
              <View style={$player}>
                <AdPlayer
                  uri={mediaUrl(item.media) ?? ""}
                  width={Math.min(contentWidth - 60, 300)}
                  height={Math.min(contentWidth - 60, 300) / adRatio(item)}
                />
              </View>
            )}

            <AdCampaign ad={item} onSaved={() => load(1)} />

            <View style={$actions}>
              <Pressable
                onPress={() => setWatchingId(watchingId === item.id ? null : item.id)}
                accessibilityRole="button"
                style={[$action, $actionQuiet]}
              >
                <Text text={watchingId === item.id ? "Close video" : "Watch"} style={$actionQuietText} />
              </Pressable>
              {changingId === item.id ? (
                <ActivityIndicator color={colors.theme} />
              ) : (
                item.actions.map((action) => (
                  <Pressable
                    key={action.status}
                    onPress={() => change(item, action.status)}
                    accessibilityRole="button"
                    style={[$action, action.status === "rejected" ? $actionQuiet : $actionRed]}
                  >
                    <Text
                      text={action.label}
                      style={action.status === "rejected" ? $actionQuietText : $actionRedText}
                    />
                  </Pressable>
                ))
              )}
            </View>
          </View>
        )}
        ListEmptyComponent={
          !hasLoaded ? (
            <ActivityIndicator size="large" color={colors.theme} style={$loading} />
          ) : (
            <EmptyNotice icon={error ? "exclamation-circle" : "film"} text={error || "No ads here."} />
          )
        }
      />
    </View>
  )
}

const $screen: ViewStyle = {
  flex: 1,
  backgroundColor: colors.background,
}

const $list: ViewStyle = {
  paddingHorizontal: 16,
  paddingTop: 22,
}

const $filters: ViewStyle = {
  flexDirection: "row",
  flexWrap: "wrap",
  gap: 8,
  marginBottom: 12,
}

const $chip: ViewStyle = {
  paddingVertical: 7,
  paddingHorizontal: 12,
  borderRadius: 16,
  backgroundColor: "#F1F1F4",
}

const $chipOn: ViewStyle = {
  backgroundColor: colors.theme,
}

const $chipText: TextStyle = {
  fontFamily: typography.primary.medium,
  fontSize: 13,
  lineHeight: 18,
  color: colors.design.heading,
}

const $chipTextOn: TextStyle = {
  color: colors.white,
}

const $error: TextStyle = {
  fontSize: 13,
  lineHeight: 18,
  color: colors.error,
  marginBottom: 8,
}

const $loading: ViewStyle = {
  marginTop: 50,
}

const $card: ViewStyle = {
  backgroundColor: colors.white,
  borderRadius: 16,
  borderWidth: 1,
  borderColor: "#F0F0F0",
  padding: 14,
  marginBottom: 12,
}

const $title: TextStyle = {
  fontFamily: typography.primary.semiBold,
  fontSize: 15,
  lineHeight: 20,
  color: "#222226",
}

const $meta: TextStyle = {
  fontSize: 13,
  lineHeight: 18,
  color: colors.design.msgMuted,
  marginTop: 2,
}

const $player: ViewStyle = {
  marginTop: 10,
}

const $actions: ViewStyle = {
  flexDirection: "row",
  flexWrap: "wrap",
  alignItems: "center",
  gap: 8,
  marginTop: 12,
}

const $action: ViewStyle = {
  paddingVertical: 8,
  paddingHorizontal: 14,
  borderRadius: 18,
}

const $actionRed: ViewStyle = {
  backgroundColor: colors.theme,
}

const $actionQuiet: ViewStyle = {
  backgroundColor: "#F1F1F4",
}

const $actionRedText: TextStyle = {
  fontFamily: typography.primary.semiBold,
  fontSize: 13,
  lineHeight: 18,
  color: colors.white,
}

const $actionQuietText: TextStyle = {
  fontFamily: typography.primary.semiBold,
  fontSize: 13,
  lineHeight: 18,
  color: "#222226",
}
