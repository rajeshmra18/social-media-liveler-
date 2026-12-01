import React, { FC, useEffect, useRef, useState } from "react"
import { ActivityIndicator, Pressable, ScrollView, TextStyle, View, ViewStyle } from "react-native"
import moment from "moment"
import { ProfileTabStackScreenProps } from "../../navigators"
import { AdminBarChart, AdminPersonRow, AdminTiles, EmptyNotice, Screen, SectionTitle, Text, TopBar, adminCount, adminNumber } from "../../components"
import { AdminReport, adminApi } from "../../api/api"
import { colors, typography } from "../../theme"

interface AdminReportsScreenProps extends ProfileTabStackScreenProps<"AdminReports"> {}

const COLUMNS = [
  { key: "accounts", label: "New accounts" },
  { key: "posts", label: "Posts" },
  { key: "likes", label: "Likes" },
  { key: "comments", label: "Comments" },
  { key: "views", label: "Post views" },
  { key: "follows", label: "New follows" },
] as const

/** Activity and engagement over the last 7, 30 or 90 days. Days run midnight to midnight UTC. */
export const AdminReportsScreen: FC<AdminReportsScreenProps> = function AdminReportsScreen({ navigation }) {
  const [days, setDays] = useState(30)
  const [report, setReport] = useState<AdminReport | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState("")
  // An answer for an older period must not replace the newest one
  const latestRequest = useRef(0)

  useEffect(() => {
    const request = ++latestRequest.current
    setIsLoading(true)
    adminApi.reports(days).then((result) => {
      if (request !== latestRequest.current) return
      setIsLoading(false)
      if (result.ok) {
        setReport(result.data)
        setError("")
      } else {
        setError(result.error.message)
      }
    })
  }, [days])

  const openAccount = (id: number, name: string) => navigation.navigate("AdminUser", { id, name })

  return (
    <Screen
      preset="auto"
      contentContainerStyle={$screen}
      safeAreaEdges={[]}
      StatusBarProps={{ style: "light" }}
      fixedOnTop={<TopBar onBack={() => navigation.goBack()} />}
    >
      <View style={$page}>
        <SectionTitle title="Reports" />

        <View style={$periods}>
          {(report?.ranges ?? [7, 30, 90]).map((range) => (
            <Pressable
              key={range}
              onPress={() => setDays(range)}
              accessibilityRole="button"
              accessibilityState={{ selected: days === range }}
              style={[$period, days === range && $periodOn]}
            >
              <Text text={`${range} days`} style={[$periodText, days === range && $periodTextOn]} />
            </Pressable>
          ))}
          {isLoading && !!report && <ActivityIndicator color={colors.theme} style={$spinner} />}
        </View>

        {!report && !error && <ActivityIndicator size="large" color={colors.theme} style={$loading} />}
        {!!error && <EmptyNotice icon="exclamation-circle" text={error} />}

        {!!report && (
          <>
            <AdminTiles
              tiles={[
                { label: "Active accounts", value: report.active_accounts, note: "Posted, liked, commented or watched" },
                { label: "New accounts", value: report.totals.accounts },
                { label: "New posts", value: report.totals.posts },
                { label: "Likes", value: report.totals.likes },
                { label: "Comments", value: report.totals.comments },
                { label: "Post views", value: report.totals.views },
                {
                  label: "Engagement",
                  value: report.per_hundred_views === null ? "–" : String(report.per_hundred_views),
                  note: "Likes and comments per 100 views",
                },
              ]}
            />

            {report.charts.map((chart) => (
              <AdminBarChart key={chart.title} chart={chart} />
            ))}

            <View style={$card}>
              <Text text="Most engaged posts" style={$cardTitle} />
              {report.top_posts.length ? (
                report.top_posts.map((post) => (
                  <AdminPersonRow
                    key={post.id}
                    person={post.author}
                    showStatus={false}
                    subtitle={`${adminCount(post.like_count, "like")} · ${adminCount(post.comment_count, "comment")} · ${adminCount(post.view_count, "view")}`}
                    onPress={() => openAccount(post.author.id, post.author.name)}
                  />
                ))
              ) : (
                <Text text="No likes or comments on posts from this period." style={$none} />
              )}
            </View>

            <View style={$card}>
              <Text text="Most engaged accounts" style={$cardTitle} />
              {report.top_accounts.length ? (
                report.top_accounts.map((account) => (
                  <AdminPersonRow
                    key={account.id}
                    person={account}
                    showStatus={false}
                    subtitle={`${adminCount(account.post_total, "post")} · ${adminCount(account.like_total, "like")} · ${adminCount(account.comment_total, "comment")}`}
                    onPress={() => openAccount(account.id, account.name)}
                  />
                ))
              ) : (
                <Text text="No likes or comments on posts from this period." style={$none} />
              )}
            </View>

            <View style={$card}>
              <Text text="Day by day" style={$cardTitle} />
              <Text text="Newest first, in UTC. Swipe sideways for every column." style={$none} />
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={$tableScroll}>
                <View>
                  <View style={$tableRow}>
                    <Text text="Day" style={[$cell, $dayCell, $headCell]} />
                    {COLUMNS.map((column) => (
                      <Text key={column.key} text={column.label} style={[$cell, $numberCell, $headCell]} />
                    ))}
                  </View>
                  {report.rows.map((row) => (
                    <View key={row.day} style={$tableRow}>
                      <Text text={moment.utc(row.day).format("D MMM YYYY")} style={[$cell, $dayCell]} />
                      {COLUMNS.map((column) => (
                        <Text key={column.key} text={adminNumber(row[column.key])} style={[$cell, $numberCell]} />
                      ))}
                    </View>
                  ))}
                </View>
              </ScrollView>
            </View>
          </>
        )}
      </View>
    </Screen>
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

const $periods: ViewStyle = {
  flexDirection: "row",
  alignItems: "center",
  gap: 8,
  marginBottom: 12,
}

const $period: ViewStyle = {
  paddingVertical: 7,
  paddingHorizontal: 14,
  borderRadius: 16,
  backgroundColor: "#F1F1F4",
}

const $periodOn: ViewStyle = {
  backgroundColor: colors.theme,
}

const $periodText: TextStyle = {
  fontFamily: typography.primary.medium,
  fontSize: 13,
  lineHeight: 18,
  color: colors.design.heading,
}

const $periodTextOn: TextStyle = {
  color: colors.white,
}

const $spinner: ViewStyle = {
  marginLeft: 4,
}

const $card: ViewStyle = {
  backgroundColor: colors.white,
  borderRadius: 16,
  borderWidth: 1,
  borderColor: "#F0F0F0",
  padding: 14,
  marginTop: 12,
}

const $cardTitle: TextStyle = {
  fontFamily: typography.primary.semiBold,
  fontSize: 15,
  lineHeight: 20,
  color: "#222226",
  marginBottom: 4,
}

const $none: TextStyle = {
  fontSize: 13,
  lineHeight: 18,
  color: colors.design.msgMuted,
}

const $tableScroll: ViewStyle = {
  marginTop: 10,
}

const $tableRow: ViewStyle = {
  flexDirection: "row",
  borderTopWidth: 1,
  borderTopColor: "#F0F0F0",
}

const $cell: TextStyle = {
  paddingVertical: 8,
  paddingRight: 12,
  fontSize: 13,
  lineHeight: 18,
  color: colors.design.heading,
}

const $dayCell: TextStyle = {
  width: 96,
}

const $numberCell: TextStyle = {
  width: 92,
  textAlign: "right",
}

const $headCell: TextStyle = {
  fontFamily: typography.primary.semiBold,
  fontSize: 12,
  color: colors.design.msgMuted,
}
