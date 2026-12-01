import React, { FC, useCallback, useEffect, useState } from "react"
import { observer } from "mobx-react-lite"
import { ActivityIndicator, FlatList, Pressable, TextStyle, View, ViewStyle } from "react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import moment from "moment"
import { AccountRow, EmptyNotice, FollowButton, SectionTitle, Text, TopBar } from "../../components"
import { useStores } from "../../models"
import { colors, typography } from "../../theme"
import { ApiFollowRequest, FollowStatus, profileApi } from "../../api/api"

interface FollowRequestsScreenProps {
  navigation: any
}

/** A request in the list, and what happened to it here */
type Row = ApiFollowRequest & { answer?: "accepted" | "declined"; busy?: boolean }

/**
 * People asking to follow your private account, like Instagram: Confirm lets them follow you, Delete
 * turns them down. After confirming, a Follow back button shows on the same row.
 */
export const FollowRequestsScreen: FC<FollowRequestsScreenProps> = observer(function FollowRequestsScreen({
  navigation,
}) {
  const insets = useSafeAreaInsets()
  const {
    userProfile: { setRequestCount },
  } = useStores()
  const [rows, setRows] = useState<Row[]>([])
  const [nextCursor, setNextCursor] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [hasLoaded, setHasLoaded] = useState(false)
  const [error, setError] = useState("")

  const load = useCallback(async (cursor?: string) => {
    setIsLoading(true)
    setError("")
    const result = await profileApi.followRequests(cursor)
    setIsLoading(false)
    setHasLoaded(true)
    if (!result.ok) {
      setError(result.error.message)
      return
    }
    setRows((current) => (cursor ? [...current, ...result.data.results] : result.data.results))
    setNextCursor(result.data.next_cursor)
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const change = (id: number, changes: Partial<Row>) =>
    setRows((current) => current.map((row) => (row.id === id ? { ...row, ...changes } : row)))

  const answer = async (row: Row, accept: boolean) => {
    change(row.id, { busy: true })
    const result = accept ? await profileApi.acceptRequest(row.id) : await profileApi.declineRequest(row.id)
    if (!result.ok) {
      change(row.id, { busy: false })
      setError(result.error.message)
      return
    }
    setRequestCount(result.data.requests)
    change(row.id, { busy: false, answer: accept ? "accepted" : "declined" })
  }

  // A declined request leaves the list; an accepted one stays with its Follow back button
  const shown = rows.filter((row) => row.answer !== "declined")

  return (
    <View style={$screen}>
      <TopBar onBack={() => navigation.goBack()} />
      <FlatList
        data={shown}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={[$list, { paddingBottom: insets.bottom + 30 }]}
        ListHeaderComponent={
          <View>
            <SectionTitle title="Follow requests" />
            {!!error && !!rows.length && <Text text={error} style={$error} />}
          </View>
        }
        onEndReachedThreshold={0.5}
        onEndReached={() => nextCursor && !isLoading && load(nextCursor)}
        renderItem={({ item }) => (
          <AccountRow
            account={item.user}
            subtitle={item.answer === "accepted" ? "Now follows you" : `Asked ${moment(item.created_at).fromNow()}`}
            onPress={() => navigation.push("AccountProfile", { id: item.user.id, name: item.user.name })}
            right={
              item.answer === "accepted" ? (
                <FollowButton
                  userId={item.user.id}
                  name={item.user.name}
                  status={item.user.follow_status}
                  followsYou
                  size="small"
                  onChange={(status: FollowStatus) => change(item.id, { user: { ...item.user, follow_status: status } })}
                />
              ) : item.busy ? (
                <ActivityIndicator color={colors.theme} style={$busy} />
              ) : (
                <View style={$buttons}>
                  <Pressable
                    onPress={() => answer(item, true)}
                    accessibilityLabel={`Confirm ${item.user.name}`}
                    style={({ pressed }) => [$button, $confirm, pressed && { opacity: 0.8 }]}
                  >
                    <Text text="Confirm" style={[$buttonText, { color: colors.white }]} />
                  </Pressable>
                  <Pressable
                    onPress={() => answer(item, false)}
                    accessibilityLabel={`Delete ${item.user.name}'s request`}
                    style={({ pressed }) => [$button, $delete, pressed && { opacity: 0.8 }]}
                  >
                    <Text text="Delete" style={$buttonText} />
                  </Pressable>
                </View>
              )
            }
          />
        )}
        ListEmptyComponent={
          !hasLoaded || isLoading ? (
            <ActivityIndicator color={colors.theme} style={$spinner} />
          ) : error ? (
            <EmptyNotice icon="exclamation-circle" text={error} />
          ) : (
            <EmptyNotice icon="user-plus" text="No follow requests right now." />
          )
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

const $buttons: ViewStyle = {
  flexDirection: "row",
}

const $button: ViewStyle = {
  height: 32,
  paddingHorizontal: 12,
  borderRadius: 9,
  alignItems: "center",
  justifyContent: "center",
  marginLeft: 6,
}

const $confirm: ViewStyle = { backgroundColor: colors.theme }

const $delete: ViewStyle = { backgroundColor: "#EFEFF2" }

const $buttonText: TextStyle = {
  fontFamily: typography.primary.semiBold,
  fontSize: 13,
  lineHeight: 18,
  color: colors.design.heading,
}

const $busy: ViewStyle = { marginRight: 20 }

const $error: TextStyle = {
  fontSize: 13,
  lineHeight: 18,
  color: colors.theme,
  marginBottom: 8,
}

const $spinner: ViewStyle = { marginVertical: 30 }
