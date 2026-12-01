import React from "react"
import { ActivityIndicator, View, ViewStyle } from "react-native"
import FontAwesome from "@expo/vector-icons/FontAwesome"
import { colors, typography } from "../../theme"
import { Post } from "../Post/Post"
import { EmptyNotice } from "../Design/EmptyNotice"
import { SectionTitle } from "../Design/HomeCards"
import { AccountRow } from "./AccountRow"
import { useSearch } from "./useSearch"
import { ApiAccount } from "../../api/api"

export interface SearchResultsProps {
  /** What was typed in the search bar */
  query: string
  navigation?: any
}

const aboutAccount = (account: ApiAccount) =>
  [`${account.post_count} ${account.post_count === 1 ? "post" : "posts"}`, account.bio].filter(Boolean).join(" · ")

/**
 * What the Home search bar found: accounts matching the name (never your own), then posts matching
 * the caption, hashtag or location. Tapping an account opens its profile.
 */
export function SearchResults({ query, navigation }: SearchResultsProps) {
  const { accounts, posts, isLoading, error } = useSearch(query)

  if (error) return <EmptyNotice icon="exclamation-circle" text={error} />
  if (isLoading && !accounts.length && !posts.length) {
    return (
      <View style={$centered}>
        <ActivityIndicator size={25} color={colors.theme} />
      </View>
    )
  }
  if (!accounts.length && !posts.length) return <EmptyNotice icon="search" text="Nothing found. Try another name or tag." />

  return (
    <View>
      {!!accounts.length && (
        <>
          <SectionTitle title="Accounts" />
          <View style={$accounts}>
            {accounts.map((account) => (
              <AccountRow
                key={account.id}
                account={account}
                subtitle={aboutAccount(account)}
                onPress={() => navigation?.navigate("AccountProfile", { id: account.id, name: account.name })}
                right={<FontAwesome name="chevron-right" size={13} color={colors.design.cardLabel} />}
              />
            ))}
          </View>
        </>
      )}

      {!!posts.length && (
        <>
          <SectionTitle title="Posts" />
          {posts.map((post) => (
            <Post key={post.id} data={post} navigation={navigation} />
          ))}
        </>
      )}
    </View>
  )
}

const $centered: ViewStyle = {
  alignItems: "center",
  justifyContent: "center",
  paddingVertical: 50,
}

const $accounts: ViewStyle = {
  backgroundColor: colors.white,
  borderRadius: 20,
  borderWidth: 1,
  borderColor: "#F0F0F0",
  paddingVertical: 6,
  marginBottom: 22,
}
