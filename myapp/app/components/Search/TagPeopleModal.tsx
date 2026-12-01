import React, { useEffect, useState } from "react"
import { ActivityIndicator, FlatList, Modal, Pressable, TextInput, TextStyle, View, ViewStyle } from "react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import FontAwesome from "@expo/vector-icons/FontAwesome"
import { colors, typography } from "../../theme"
import { useWideModalPage } from "../../utils/webLayout"
import { Text } from "../Text"
import { AccountRow } from "./AccountRow"
import { useSearch } from "./useSearch"
import { ApiPostAuthor } from "../../api/api"

/** Most accounts one post can tag (the server enforces the same limit) */
export const MAX_TAGGED = 20

export interface TagPeopleModalProps {
  visible: boolean
  /** Who is tagged now */
  selected: ApiPostAuthor[]
  /** Called with the new list when Done is pressed */
  onDone: (people: ApiPostAuthor[]) => void
  /** Closes without changing the list */
  onClose: () => void
}

/**
 * Full-screen popup to tag people, like Instagram: search by name, tap an account to tag it or
 * tap it again to remove the tag, then press Done.
 */
export function TagPeopleModal({ visible, selected, onDone, onClose }: TagPeopleModalProps) {
  const insets = useSafeAreaInsets()
  const modalPage = useWideModalPage()
  const [text, setText] = useState("")
  // Changes stay here until Done, so Cancel really cancels
  const [draft, setDraft] = useState<ApiPostAuthor[]>(selected)
  const { accounts, isLoading, error } = useSearch(text, "accounts")

  // Start from the saved list each time the popup opens
  useEffect(() => {
    if (visible) {
      setDraft(selected)
      setText("")
    }
  }, [visible])

  const isTagged = (id: number) => draft.some((person) => person.id === id)

  const toggle = (person: ApiPostAuthor) =>
    setDraft((current) => {
      if (current.some((item) => item.id === person.id)) return current.filter((item) => item.id !== person.id)
      return current.length >= MAX_TAGGED ? current : [...current, person]
    })

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose} supportedOrientations={["portrait"]}>
      <View style={[$screen, { paddingTop: insets.top + 8, paddingBottom: insets.bottom }, modalPage]}>
        <View style={$header}>
          <Pressable onPress={onClose} hitSlop={10}>
            <Text text="Cancel" style={$cancel} />
          </Pressable>
          <Text text="Tag people" style={$title} />
          <Pressable onPress={() => onDone(draft)} hitSlop={10}>
            <Text text="Done" style={$done} />
          </Pressable>
        </View>

        <View style={$searchBar}>
          <FontAwesome name="search" size={15} color={colors.theme} />
          <TextInput
            value={text}
            onChangeText={setText}
            placeholder="Search by name"
            placeholderTextColor={colors.design.inputText}
            autoCapitalize="none"
            autoCorrect={false}
            style={$searchInput}
          />
        </View>

        {!!draft.length && (
          <View style={$chips}>
            {draft.map((person) => (
              <Pressable key={person.id} onPress={() => toggle(person)} style={$chip} accessibilityLabel={`Remove ${person.name}`}>
                <Text text={person.name} style={$chipText} numberOfLines={1} />
                <FontAwesome name="times" size={12} color={colors.theme} />
              </Pressable>
            ))}
          </View>
        )}
        {draft.length >= MAX_TAGGED && <Text text={`You can tag up to ${MAX_TAGGED} people.`} size="xs" style={$limit} />}

        <FlatList
          data={accounts}
          keyExtractor={(item) => String(item.id)}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={$list}
          renderItem={({ item }) => (
            <AccountRow
              account={item}
              subtitle={item.bio || undefined}
              onPress={() => toggle(item)}
              right={
                <View style={[$tick, isTagged(item.id) && $tickOn]}>
                  {isTagged(item.id) && <FontAwesome name="check" size={12} color={colors.white} />}
                </View>
              }
            />
          )}
          ListEmptyComponent={
            <View style={$note}>
              {isLoading ? (
                <ActivityIndicator size={22} color={colors.theme} />
              ) : (
                <Text
                  text={error || (text.trim() ? "No accounts found." : "Type a name to find someone.")}
                  style={$noteText}
                />
              )}
            </View>
          }
        />
      </View>
    </Modal>
  )
}

const $screen: ViewStyle = {
  flex: 1,
  backgroundColor: colors.background,
}

const $header: ViewStyle = {
  flexDirection: "row",
  alignItems: "center",
  justifyContent: "space-between",
  paddingHorizontal: 16,
  paddingVertical: 12,
}

const $title: TextStyle = {
  fontFamily: typography.primary.semiBold,
  fontSize: 17,
  color: colors.design.heading,
}

const $cancel: TextStyle = {
  fontSize: 15,
  color: colors.design.cardLabel,
}

const $done: TextStyle = {
  fontFamily: typography.primary.semiBold,
  fontSize: 15,
  color: colors.theme,
}

const $searchBar: ViewStyle = {
  flexDirection: "row",
  alignItems: "center",
  backgroundColor: colors.white,
  borderRadius: 24,
  borderWidth: 1,
  borderColor: "#F0F0F0",
  height: 46,
  marginHorizontal: 16,
  marginBottom: 12,
  paddingHorizontal: 16,
}

const $searchInput: TextStyle = {
  flex: 1,
  height: 44,
  paddingVertical: 0,
  marginLeft: 10,
  color: "#060606",
  fontFamily: typography.primary.normal,
  fontSize: 15,
}

const $chips: ViewStyle = {
  flexDirection: "row",
  flexWrap: "wrap",
  paddingHorizontal: 16,
}

const $chip: ViewStyle = {
  flexDirection: "row",
  alignItems: "center",
  maxWidth: "100%",
  backgroundColor: colors.design.cardPink,
  borderRadius: 18,
  paddingVertical: 7,
  paddingHorizontal: 12,
  marginRight: 8,
  marginBottom: 8,
}

const $chipText: TextStyle = {
  flexShrink: 1,
  fontFamily: typography.primary.medium,
  fontSize: 13,
  color: colors.theme,
  marginRight: 8,
}

const $limit: TextStyle = {
  color: colors.design.cardLabel,
  paddingHorizontal: 16,
  marginBottom: 6,
}

const $list: ViewStyle = {
  paddingHorizontal: 8,
  paddingBottom: 30,
}

const $tick: ViewStyle = {
  width: 24,
  height: 24,
  borderRadius: 12,
  borderWidth: 2,
  borderColor: colors.design.mediaIcon,
  alignItems: "center",
  justifyContent: "center",
}

const $tickOn: ViewStyle = {
  backgroundColor: colors.theme,
  borderColor: colors.theme,
}

const $note: ViewStyle = {
  alignItems: "center",
  paddingVertical: 40,
}

const $noteText: TextStyle = {
  color: colors.design.cardLabel,
  textAlign: "center",
}
