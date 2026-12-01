import React, { FC, useCallback, useEffect, useState } from "react"
import { ActivityIndicator, Pressable, TextStyle, View, ViewStyle } from "react-native"
import { useIsFocused } from "@react-navigation/native"
import FontAwesome from "@expo/vector-icons/FontAwesome"
import { ProfileTabStackScreenProps } from "../../navigators"
import { AdminBarChart, AdminPersonRow, AdminTiles, EmptyNotice, Screen, SectionTitle, Text, TopBar } from "../../components"
import { AdminDashboard, adminApi } from "../../api/api"
import { colors, typography } from "../../theme"

interface AdminDashboardScreenProps extends ProfileTabStackScreenProps<"AdminDashboard"> {}

/**
 * The admin section's first screen: the headline numbers, the last two weeks, the newest accounts, and
 * the way to Users and Reports. Only staff accounts see it; the server refuses everyone else.
 */
export const AdminDashboardScreen: FC<AdminDashboardScreenProps> = function AdminDashboardScreen({ navigation }) {
  const isFocused = useIsFocused()
  const [data, setData] = useState<AdminDashboard | null>(null)
  const [error, setError] = useState("")

  const load = useCallback(async () => {
    const result = await adminApi.dashboard()
    if (result.ok) {
      setData(result.data)
      setError("")
    } else {
      setError(result.error.message)
    }
  }, [])

  // The numbers may have changed since the last visit, for example after suspending someone
  useEffect(() => {
    if (isFocused) load()
  }, [isFocused, load])

  return (
    <Screen
      preset="auto"
      contentContainerStyle={$screen}
      safeAreaEdges={[]}
      StatusBarProps={{ style: "light" }}
      fixedOnTop={<TopBar onBack={() => navigation.goBack()} />}
    >
      <View style={$page}>
        <SectionTitle title="Admin" />

        {!data && !error && <ActivityIndicator size="large" color={colors.theme} style={$loading} />}
        {!data && !!error && <EmptyNotice icon="exclamation-circle" text={error} />}

        {!!data && (
          <>
            <View style={$links}>
              <Shortcut icon="users" label="Users" onPress={() => navigation.navigate("AdminUsers")} />
              <Shortcut icon="bar-chart" label="Reports" onPress={() => navigation.navigate("AdminReports")} />
              <Shortcut icon="film" label="Ads" onPress={() => navigation.navigate("AdminAds")} />
              <Shortcut icon="bank" label="Withdrawals" onPress={() => navigation.navigate("AdminWithdrawals")} />
            </View>

            <AdminTiles tiles={data.tiles} />
            {data.charts.map((chart) => (
              <AdminBarChart key={chart.title} chart={chart} />
            ))}

            <View style={$card}>
              <Text text="Newest accounts" style={$cardTitle} />
              {data.newest.map((person) => (
                <AdminPersonRow
                  key={person.id}
                  person={person}
                  onPress={() => navigation.navigate("AdminUser", { id: person.id, name: person.name })}
                />
              ))}
            </View>
          </>
        )}
      </View>
    </Screen>
  )
}

function Shortcut({
  icon,
  label,
  onPress,
}: {
  icon: React.ComponentProps<typeof FontAwesome>["name"]
  label: string
  onPress: () => void
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [$link, pressed && { opacity: 0.85 }]}
    >
      <FontAwesome name={icon} size={16} color={colors.white} />
      <Text text={label} style={$linkText} />
    </Pressable>
  )
}

const $screen: ViewStyle = {
  backgroundColor: colors.background,
}

const $page: ViewStyle = {
  paddingHorizontal: 16,
  paddingTop: 22,
  paddingBottom: 30,
}

const $loading: ViewStyle = {
  marginTop: 60,
}

const $links: ViewStyle = {
  flexDirection: "row",
  flexWrap: "wrap",
  gap: 10,
  marginBottom: 12,
}

const $link: ViewStyle = {
  flexGrow: 1,
  flexBasis: 130,
  height: 50,
  flexDirection: "row",
  alignItems: "center",
  justifyContent: "center",
  gap: 8,
  borderRadius: 16,
  backgroundColor: colors.theme,
}

const $linkText: TextStyle = {
  fontFamily: typography.primary.semiBold,
  fontSize: 15,
  lineHeight: 20,
  color: colors.white,
}

const $card: ViewStyle = {
  backgroundColor: colors.white,
  borderRadius: 16,
  borderWidth: 1,
  borderColor: "#F0F0F0",
  paddingVertical: 14,
  paddingHorizontal: 4,
  marginTop: 12,
}

const $cardTitle: TextStyle = {
  fontFamily: typography.primary.semiBold,
  fontSize: 15,
  lineHeight: 20,
  color: "#222226",
  marginLeft: 10,
  marginBottom: 4,
}
