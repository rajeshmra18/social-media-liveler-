import React, { FC, useMemo, useEffect, useState } from "react"
import { observer } from "mobx-react-lite"
import { BusinessDevelopmentTabStackScreenProps } from "../../navigators"
import { Screen, SubHeaderVideoScreen, VideoCard, TopBar, PillTabs, EmptyAds } from "../../components"
import { AdPreview, PreviewedAd } from "./AdPreview"
import { Styles } from "./Styles"
import { VirtualizedList, View } from "react-native"
import { useIsFocused } from "@react-navigation/native"
import { useStores } from "../../models"

interface BusinessDevelopmentScreenProps extends BusinessDevelopmentTabStackScreenProps<"BusinessDevelopment"> { }

export const BusinessDevelopmentScreen: FC<BusinessDevelopmentScreenProps> = observer(function (_props) {

  const {
    ads: {
      getAd,
      liveAds,
      liveAdsCount,
      pendingAds,
      pendingAdsCount,
      approvedAds,
      approvedAdsCount,
      rejectedAds,
      rejectedAdsCount,
      completedAds,
      completedAdsCount,
    }
  } = useStores()

  const [isVisible, setIsVisible] = useState<boolean>(false)
  const [selectedAd, setSelectedAd] = useState<PreviewedAd | undefined>(undefined)

  // Asked again on each visit, as the admin team may have reviewed an ad
  const isFocused = useIsFocused()
  useEffect(() => {
    if (isFocused) getAd()
  }, [isFocused])

  const tabs = [
    {
      title: "tabsTitle.live",
      value: "Live",
      count: liveAdsCount || 0,
    },
    {
      title: "tabsTitle.pending",
      value: "Pending",
      count: pendingAdsCount || 0,
    },
    {
      title: "tabsTitle.approved",
      value: "Approved",
      count: approvedAdsCount || 0,
    },
    // Only there when an ad was turned down
    ...(rejectedAdsCount > 0
      ? [{ title: "tabsTitle.rejected", value: "Rejected", count: rejectedAdsCount }]
      : []),
    // Only there when a campaign has finished
    ...(completedAdsCount > 0
      ? [{ title: "tabsTitle.completed", value: "Completed", count: completedAdsCount }]
      : []),
  ]

  const [selectedTab, setSelectedTab] = useState("Live");

  const onChangeTab = (text: string) => setSelectedTab(text);

  const renderFooter = () => (
    <View style={Styles.footerText} />
  )

  const renderLiveAdsItem = useMemo(
    () =>
      function renderItem({ item }) {
        return (
          <VideoCard selectedId={selectedAd?.id} onClick={setSelectedAd} data={item} />
        )
      },
    [liveAds, selectedAd],
  )

  const renderPendingAdsItem = useMemo(
    () =>
      function renderItem({ item }) {
        return (
          <VideoCard selectedId={selectedAd?.id} onClick={setSelectedAd} data={item} />
        )
      },
    [pendingAds, selectedAd],
  )

  const renderApprovedAdsItem = useMemo(
    () =>
      function renderItem({ item }) {
        return (
          <VideoCard selectedId={selectedAd?.id} onClick={setSelectedAd} data={item} />
        )
      },
    [approvedAds, selectedAd],
  )

  const RejectedTab = () => (
    rejectedAds.length > 0 ?
      <VirtualizedList
        data={rejectedAds}
        keyExtractor={(item: any) => String(item?.id)}
        getItemCount={(data: unknown) => Number(rejectedAds?.length)}
        getItem={(data, index) => data[index]}
        renderItem={renderPendingAdsItem}
        ListFooterComponent={renderFooter}
        showsVerticalScrollIndicator={false}
      />
      :
      <EmptyAds text={"No Rejected Ads"} />
  )

  const CompletedTab = () => (
    completedAds.length > 0 ?
      <VirtualizedList
        data={completedAds}
        keyExtractor={(item: any) => String(item?.id)}
        getItemCount={(data: unknown) => Number(completedAds?.length)}
        getItem={(data, index) => data[index]}
        renderItem={renderPendingAdsItem}
        ListFooterComponent={renderFooter}
        showsVerticalScrollIndicator={false}
      />
      :
      <EmptyAds text={"No Completed Ads"} />
  )

  const LiveTab = () => (
    liveAds.length > 0 ?
      <VirtualizedList
        data={liveAds}
        keyExtractor={(item: any) => String(item?.id)}
        getItemCount={(data: unknown) => Number(liveAds?.length)}
        getItem={(data, index) => data[index]}
        renderItem={renderLiveAdsItem}
        ListFooterComponent={renderFooter}
        showsVerticalScrollIndicator={false}
      />
      :
      <EmptyAds text={"No Live Ads"} />
  )

  const PendingTab = () => (
    pendingAds.length > 0 ?
      <VirtualizedList
        data={pendingAds}
        keyExtractor={(item: any) => String(item?.id)}
        getItemCount={(data: unknown) => Number(pendingAds?.length)}
        getItem={(data, index) => data[index]}
        renderItem={renderPendingAdsItem}
        ListFooterComponent={renderFooter}
        showsVerticalScrollIndicator={false}
      />
      :
      <EmptyAds text={"No Pending Ads"} />
  )

  const ApprovedTab = () => (
    approvedAds.length > 0 ?
      <VirtualizedList
        data={approvedAds}
        keyExtractor={(item: any) => String(item?.id)}
        getItemCount={(data: unknown) => Number(approvedAds?.length)}
        getItem={(data, index) => data[index]}
        renderItem={renderApprovedAdsItem}
        ListFooterComponent={renderFooter}
        showsVerticalScrollIndicator={false}
      />
      :
      <EmptyAds text={"No Approved Ads"} />
  )

  return (
    <Screen
      preset="fixed"
      contentContainerStyle={Styles.screenContentContainer}
      safeAreaEdges={[]}
      StatusBarProps={{ style: "light" }}
    >
      <TopBar />
      <View style={Styles.body}>
        <SubHeaderVideoScreen
          isVisible={isVisible}
          setIsVisible={setIsVisible}
        />
        <PillTabs data={tabs} onPress={onChangeTab} selectedTab={selectedTab} />
        <View style={Styles.list}>
          {
            // Called, not used as <LiveTab />: a component made inside this screen is a new component on
            // every draw, and its list would be thrown away and built again
            selectedTab === "Live" ? LiveTab()
              : selectedTab === "Pending" ? PendingTab()
                : selectedTab === "Approved" ? ApprovedTab()
                  : selectedTab === "Rejected" ? RejectedTab()
                    : selectedTab === "Completed" ? CompletedTab()
                      : null
          }
        </View>
      </View>
      <AdPreview ad={selectedAd} onClose={() => setSelectedAd(undefined)} />
    </Screen>
  )
})
