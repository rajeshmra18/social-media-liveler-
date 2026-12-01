import React, { FC, useCallback, useEffect, useState } from "react"
import { observer } from "mobx-react-lite"
import { ActivityIndicator, FlatList, TextStyle, View, ViewStyle } from "react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { AccountRow, EmptyNotice, FollowButton, SectionTitle, Text, TopBar } from "../../components"
import { colors } from "../../theme"
import { ApiPerson, profileApi } from "../../api/api"

/** Opened from a profile's Followers or Following count, in the Home and Profile tabs */
export interface FollowListParams {
  id: number
  which: "followers" | "following"
  /** Whose list, for the title */
  name?: string
}

interface FollowListScreenProps {
  navigation: any
  route: { params: FollowListParams }
}

/**
 * Someone's followers, or the accounts they follow, newest first, like Instagram: each row has a
 * Follow button (except your own), and tapping a row opens that profile.
 */
export const FollowListScreen: FC<FollowListScreenProps> = observer(function FollowListScreen({ navigation, route }) {
  const { id, which, name } = route.params
  const insets = useSafeAreaInsets()
  const [people, setPeople] = useState<ApiPerson[]>([])
  const [nextCursor, setNextCursor] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [hasLoaded, setHasLoaded] = useState(false)
  const [error, setError] = useState("")

  const load = useCallback(
    async (cursor?: string) => {
      setIsLoading(true)
      setError("")
      const result = await profileApi.people(id, which, cursor)
      setIsLoading(false)
      setHasLoaded(true)
      if (!result.ok) {
        setError(result.error.message)
        return
      }
      setPeople((current) => (cursor ? [...current, ...result.data.results] : result.data.results))
      setNextCursor(result.data.next_cursor)
    },
    [id, which],
  )

  useEffect(() => {
    load()
  }, [load])

  const title = which === "followers" ? "Followers" : "Following"

  return (
    <View style={$screen}>
      <TopBar onBack={() => navigation.goBack()} />
      <FlatList
        data={people}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={[$list, { paddingBottom: insets.bottom + 30 }]}
        ListHeaderComponent={
          <View>
            <SectionTitle title={title} />
            {!!name && <Text text={name} style={$whose} />}
          </View>
        }
        onEndReachedThreshold={0.5}
        onEndReached={() => nextCursor && !isLoading && load(nextCursor)}
        renderItem={({ item }) => (
          <AccountRow
            account={item}
            subtitle={item.is_me ? "You" : item.bio || undefined}
            onPress={() =>
              item.is_me
                ? navigation.getParent()?.navigate("Profile", { screen: "UserProfile" })
                : navigation.push("AccountProfile", { id: item.id, name: item.name })
            }
            right={
              item.is_me ? undefined : (
                <FollowButton
                  userId={item.id}
                  name={item.name}
                  status={item.follow_status}
                  size="small"
                  onChange={(status) =>
                    setPeople((current) =>
                      current.map((person) => (person.id === item.id ? { ...person, follow_status: status } : person)),
                    )
                  }
                />
              )
            }
          />
        )}
        ListEmptyComponent={
          !hasLoaded || isLoading ? (
            <ActivityIndicator color={colors.theme} style={$spinner} />
          ) : error ? (
            <EmptyNotice icon="lock" text={error} />
          ) : (
            <EmptyNotice
              icon="users"
              text={which === "followers" ? "No followers yet." : "Not following anyone yet."}
            />
          )
        }
        ListFooterComponent={
          isLoading && !!people.length ? <ActivityIndicator color={colors.theme} style={$spinner} /> : undefined
        }
      />
    </View>
  )
})

const $screen: ViewStyle = {
  flex: 1,
  backgroundColor: colors.background,
}

const $list: ViewStyle = {
  paddingHorizontal: 12,
  paddingTop: 18,
}

const $whose: TextStyle = {
  fontSize: 13,
  lineHeight: 18,
  color: colors.design.cardLabel,
  marginTop: -8,
  marginBottom: 10,
  marginLeft: 4,
}

const $spinner: ViewStyle = { marginVertical: 30 }
