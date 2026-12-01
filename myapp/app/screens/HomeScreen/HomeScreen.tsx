import React, { FC, useEffect, useState } from "react"
import { observer } from "mobx-react-lite"
import { HomeTabStackScreenProps } from "../../navigators"
import {
  Screen,
  TopBar,
  HomeWelcome,
  EarningsHero,
  StatTiles,
  QuickActions,
  SectionTitle,
  SearchResults,
} from "../../components"
import { Styles } from "./Styles"
import { View } from "react-native"
import { useStores } from "../../models"
import { useIsFocused } from "@react-navigation/native"

interface HomeScreenProps extends HomeTabStackScreenProps<"Home"> { }

/**
 * Home: your earnings, your counts and shortcuts. Posts live in the Clips tab.
 * The search bar looks for accounts and for posts (by caption, hashtag or place); while it has text,
 * the results take the place of the dashboard.
 */
export const HomeScreen: FC<HomeScreenProps> = observer(function HomeScreen(_props) {

  const { navigation } = _props;
  const {
    userProfile: { getUserProfile, user },
  } = useStores()

  // Your own followers or following; nothing happens until your profile has loaded
  const openMyList = (which: "followers" | "following") => {
    if (user?.id) navigation.navigate("FollowList", { id: user.id, which })
  }

  const isfocused = useIsFocused();
  const [search, setSearch] = useState("")
  const isSearching = search.trim().length > 0

  // The counts (posts, followers) may have changed since the last visit
  useEffect(() => {
    if (isfocused) getUserProfile()
  }, [isfocused])

  return (
    <Screen
      preset="scroll"
      contentContainerStyle={Styles.screenContentContainer}
      safeAreaEdges={[]}
      StatusBarProps={{ style: "light" }}
    >
      <TopBar
        search={search}
        onSearch={setSearch}
        searchPlaceholder="Search accounts, tags, places"
      />
      <View style={Styles.list}>
        {isSearching ? (
          <SearchResults query={search} navigation={navigation} />
        ) : (
          <>
        <HomeWelcome />
        <EarningsHero onViewReport={() => navigation.navigate("Earnings")} />
        <StatTiles
          onPosts={() => navigation.getParent()?.navigate("Profile", { screen: "UserProfile" })}
          onFollowing={() => openMyList("following")}
          onFollowers={() => openMyList("followers")}
        />

        <SectionTitle title="Quick access" />
        <QuickActions
          onMessage={() => navigation.getParent()?.navigate("Chat")}
          onFollowers={() => openMyList("followers")}
          onFollowing={() => openMyList("following")}
          onEarnings={() => navigation.navigate("Earnings")}
        />
          </>
        )}
      </View>
    </Screen>
  )
})
