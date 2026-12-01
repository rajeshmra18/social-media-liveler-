import React, { FC, useEffect, useState } from "react"
import { observer } from "mobx-react-lite"
import { FlatList, TextStyle, View, ViewStyle } from "react-native"
import { Screen, TopBar, SectionTitle, EmptyNotice } from "../../components"
import { VideoView } from "../../components/MediaView/VideoView/VideoView"
import { useStores } from "../../models"
import { colors, typography } from "../../theme"

/**
 * "Todays Special" video list from the design's home page, filled with the live ads.
 */
export const TodaysSpecialScreen: FC = observer(function TodaysSpecialScreen() {
  const {
    ads: { liveAds, getAd },
  } = useStores()

  const [isRefreshing, setIsRefreshing] = useState(false)

  const refresh = async () => {
    setIsRefreshing(true)
    await getAd()
    setIsRefreshing(false)
  }

  useEffect(() => {
    getAd()
  }, [])

  return (
    <Screen preset="fixed" contentContainerStyle={$screen} safeAreaEdges={[]} StatusBarProps={{ style: "light" }}>
      <TopBar />
      <FlatList
        data={liveAds.slice()}
        keyExtractor={(ad) => String(ad.id)}
        contentContainerStyle={$list}
        refreshing={isRefreshing}
        onRefresh={refresh}
        ListHeaderComponent={<SectionTitle title="Todays Special" />}
        ListEmptyComponent={<EmptyNotice icon="play-circle" text="No specials at the moment" />}
        renderItem={({ item }) => (
          <View style={$wrapper}>
            <VideoView filename={item.ad_link} />
          </View>
        )}
      />
    </Screen>
  )
})

const $screen: ViewStyle = {
  flex: 1,
  backgroundColor: colors.white,
}

const $list: ViewStyle = {
  paddingHorizontal: 16,
  paddingTop: 22,
  paddingBottom: 40,
}

const $title: TextStyle = {
  color: colors.design.heading,
  fontSize: 25,
  lineHeight: 32,
  textAlign: "center",
}

const $wrapper: ViewStyle = {
  width: "100%",
  aspectRatio: 16 / 9,
  marginBottom: 16,
  borderRadius: 18,
  overflow: "hidden",
  backgroundColor: colors.black,
  shadowColor: colors.black,
  shadowOffset: { width: 0, height: 2 },
  shadowOpacity: 0.12,
  shadowRadius: 8,
  elevation: 3,
}

const $empty: TextStyle = {
  textAlign: "center",
  color: colors.design.msgMuted,
  marginTop: 40,
  fontFamily: typography.primary.normal,
}
