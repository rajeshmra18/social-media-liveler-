import React, { FC, useEffect, useRef, useState } from "react"
import { ActivityIndicator, FlatList, TextInput, TextStyle, View, ViewStyle } from "react-native"
import FontAwesome from "@expo/vector-icons/FontAwesome"
import { ChatTabStackScreenProps } from "../../navigators"
import { AccountRow, EmptyNotice, SectionTitle, Text, TopBar } from "../../components"
import { ApiPostAuthor, chatApi, searchApi } from "../../api/api"
import { colors } from "../../theme"

interface NewChatScreenProps extends ChatTabStackScreenProps<"NewChat"> {}

/** How long after the last typed letter the search runs */
const SEARCH_DELAY_MS = 350

/** Find someone to talk to. Tapping an account opens the chat with them. */
export const NewChatScreen: FC<NewChatScreenProps> = function NewChatScreen({ navigation }) {
  const [search, setSearch] = useState("")
  const [people, setPeople] = useState<ApiPostAuthor[]>([])
  const [isSearching, setIsSearching] = useState(false)
  const [error, setError] = useState("")
  const [openingId, setOpeningId] = useState<number | null>(null)
  // An answer to an older search must not replace the newest one
  const latestSearch = useRef(0)

  const words = search.trim()

  useEffect(() => {
    const request = ++latestSearch.current
    if (!words) {
      setPeople([])
      setIsSearching(false)
      return
    }
    setIsSearching(true)
    const timer = setTimeout(async () => {
      const result = await searchApi.find(words, "accounts")
      if (request !== latestSearch.current) return
      setIsSearching(false)
      if (result.ok) setPeople(result.data.accounts)
      else setError(result.error.message)
    }, SEARCH_DELAY_MS)
    return () => clearTimeout(timer)
  }, [words])

  async function open(person: ApiPostAuthor) {
    setError("")
    setOpeningId(person.id)
    const result = await chatApi.start(person.id)
    setOpeningId(null)
    if (result.ok) navigation.replace("ChatDetail", { id: result.data.id, name: person.name, photo: person.profile_photo })
    else setError(result.error.fieldErrors.user_id ?? result.error.message)
  }

  return (
    <View style={$screen}>
      <TopBar onBack={() => navigation.goBack()} />
      <FlatList
        data={people}
        keyExtractor={(person) => String(person.id)}
        contentContainerStyle={$list}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={
          <View>
            <SectionTitle title="New chat" />
            <View style={$searchBox}>
              <FontAwesome name="search" size={14} color={colors.design.msgMuted} />
              <TextInput
                value={search}
                onChangeText={(text) => {
                  setSearch(text)
                  setError("")
                }}
                placeholder="Search people by name"
                placeholderTextColor={colors.design.inputText}
                autoCorrect={false}
                autoFocus
                style={$searchInput}
                accessibilityLabel="Search people by name"
              />
            </View>
            {!!error && <Text text={error} style={$error} />}
          </View>
        }
        renderItem={({ item }) => (
          <AccountRow
            account={item}
            onPress={() => open(item)}
            right={openingId === item.id ? <ActivityIndicator color={colors.theme} /> : undefined}
          />
        )}
        ListEmptyComponent={
          isSearching ? (
            <ActivityIndicator color={colors.theme} style={$loading} />
          ) : words ? (
            <EmptyNotice icon="search" text="Nobody found by that name." />
          ) : (
            <Text text="Type a name to find someone." style={$hint} />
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
  paddingHorizontal: 12,
  paddingTop: 22,
  paddingBottom: 30,
}

const $searchBox: ViewStyle = {
  flexDirection: "row",
  alignItems: "center",
  gap: 10,
  minHeight: 46,
  paddingHorizontal: 14,
  marginHorizontal: 4,
  marginBottom: 8,
  borderRadius: 14,
  borderWidth: 1,
  borderColor: colors.design.inputBorder,
  backgroundColor: colors.white,
}

const $searchInput: TextStyle = {
  flex: 1,
  paddingVertical: 10,
  fontSize: 15,
  color: colors.design.heading,
}

const $error: TextStyle = {
  fontSize: 13,
  lineHeight: 18,
  color: colors.error,
  marginHorizontal: 4,
  marginBottom: 8,
}

const $loading: ViewStyle = {
  marginTop: 30,
}

const $hint: TextStyle = {
  textAlign: "center",
  fontSize: 14,
  lineHeight: 20,
  color: colors.design.msgMuted,
  marginTop: 30,
}
