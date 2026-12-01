import React, { FC, useCallback, useEffect, useRef, useState } from "react"
import { ActivityIndicator, FlatList, Pressable, TextInput, TextStyle, View, ViewStyle } from "react-native"
import { useIsFocused } from "@react-navigation/native"
import FontAwesome from "@expo/vector-icons/FontAwesome"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { ProfileTabStackScreenProps } from "../../navigators"
import { AdminPersonRow, EmptyNotice, SectionTitle, Text, TopBar, adminCount, adminNumber } from "../../components"
import { AdminUserRow, AdminUserStatus, adminApi } from "../../api/api"
import { colors, typography } from "../../theme"

interface AdminUsersScreenProps extends ProfileTabStackScreenProps<"AdminUsers"> {}

const FILTERS: { value: AdminUserStatus; label: string }[] = [
  { value: "all", label: "All" },
  { value: "active", label: "Active" },
  { value: "suspended", label: "Suspended" },
  { value: "staff", label: "Admins and staff" },
]

/** How long after the last typed letter the search runs */
const SEARCH_DELAY_MS = 350

/** All accounts, newest first. Search by name, email or phone, and filter by status. */
export const AdminUsersScreen: FC<AdminUsersScreenProps> = function AdminUsersScreen({ navigation }) {
  const insets = useSafeAreaInsets()
  const isFocused = useIsFocused()
  const [search, setSearch] = useState("")
  const [query, setQuery] = useState("")
  const [status, setStatus] = useState<AdminUserStatus>("all")
  const [rows, setRows] = useState<AdminUserRow[]>([])
  const [count, setCount] = useState(0)
  const [page, setPage] = useState(1)
  const [pages, setPages] = useState(1)
  const [isLoading, setIsLoading] = useState(false)
  const [hasLoaded, setHasLoaded] = useState(false)
  const [error, setError] = useState("")
  // An answer to an older search must not replace the newest one
  const latestRequest = useRef(0)

  useEffect(() => {
    const timer = setTimeout(() => setQuery(search.trim()), SEARCH_DELAY_MS)
    return () => clearTimeout(timer)
  }, [search])

  const load = useCallback(
    async (nextPage: number) => {
      const request = ++latestRequest.current
      setIsLoading(true)
      const result = await adminApi.users(query, status, nextPage)
      if (request !== latestRequest.current) return
      setIsLoading(false)
      setHasLoaded(true)
      if (!result.ok) {
        setError(result.error.message)
        return
      }
      setError("")
      setRows((current) => (nextPage === 1 ? result.data.results : [...current, ...result.data.results]))
      setCount(result.data.count)
      setPage(result.data.page)
      setPages(result.data.pages)
    },
    [query, status],
  )

  // Asked again when coming back, as an account may just have been suspended or restored
  useEffect(() => {
    if (isFocused) load(1)
  }, [isFocused, load])

  const loadMore = () => {
    if (!isLoading && page < pages) load(page + 1)
  }

  return (
    <View style={$screen}>
      <TopBar onBack={() => navigation.goBack()} />
      <FlatList
        data={rows}
        keyExtractor={(row) => String(row.id)}
        contentContainerStyle={[$list, { paddingBottom: insets.bottom + 30 }]}
        keyboardShouldPersistTaps="handled"
        onEndReachedThreshold={0.5}
        onEndReached={loadMore}
        ListHeaderComponent={
          <View>
            <SectionTitle title="Users" />
            <View style={$searchBox}>
              <FontAwesome name="search" size={14} color={colors.design.msgMuted} />
              <TextInput
                value={search}
                onChangeText={setSearch}
                placeholder="Search by name, email or phone"
                placeholderTextColor={colors.design.inputText}
                autoCapitalize="none"
                autoCorrect={false}
                style={$searchInput}
                accessibilityLabel="Search users"
              />
            </View>
            <View style={$filters}>
              {FILTERS.map((filter) => (
                <Pressable
                  key={filter.value}
                  onPress={() => setStatus(filter.value)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: status === filter.value }}
                  style={[$chip, status === filter.value && $chipOn]}
                >
                  <Text text={filter.label} style={[$chipText, status === filter.value && $chipTextOn]} />
                </Pressable>
              ))}
            </View>
            {hasLoaded && !error && <Text text={`${adminNumber(count)} found`} style={$count} />}
          </View>
        }
        renderItem={({ item }) => (
          <AdminPersonRow
            person={item}
            note={adminCount(item.post_total, "post")}
            onPress={() => navigation.navigate("AdminUser", { id: item.id, name: item.name })}
          />
        )}
        ListEmptyComponent={
          !hasLoaded ? (
            <ActivityIndicator size="large" color={colors.theme} style={$loading} />
          ) : (
            <EmptyNotice icon={error ? "exclamation-circle" : "users"} text={error || "No accounts match that search."} />
          )
        }
        ListFooterComponent={isLoading && hasLoaded ? <ActivityIndicator color={colors.theme} style={$footer} /> : undefined}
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
}

const $searchBox: ViewStyle = {
  flexDirection: "row",
  alignItems: "center",
  gap: 10,
  minHeight: 46,
  paddingHorizontal: 14,
  marginHorizontal: 4,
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

const $filters: ViewStyle = {
  flexDirection: "row",
  flexWrap: "wrap",
  gap: 8,
  marginTop: 12,
  marginHorizontal: 4,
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

const $count: TextStyle = {
  fontSize: 13,
  lineHeight: 18,
  color: colors.design.msgMuted,
  marginTop: 12,
  marginBottom: 4,
  marginHorizontal: 4,
}

const $loading: ViewStyle = {
  marginTop: 50,
}

const $footer: ViewStyle = {
  marginTop: 14,
}
