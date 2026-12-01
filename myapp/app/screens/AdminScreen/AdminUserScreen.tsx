import React, { FC, useCallback, useEffect, useState } from "react"
import { ActivityIndicator, Pressable, TextStyle, View, ViewStyle } from "react-native"
import { Image } from "expo-image"
import FontAwesome from "@expo/vector-icons/FontAwesome"
import moment from "moment"
import { ProfileTabStackScreenProps } from "../../navigators"
import { AdminStatus, AdminTiles, EmptyNotice, Screen, SectionTitle, Text, TopBar } from "../../components"
import { AdminUserDetail, adminApi, mediaUrl } from "../../api/api"
import { colors, typography } from "../../theme"
import { designProfile } from "../../../assets/design"

interface AdminUserScreenProps extends ProfileTabStackScreenProps<"AdminUser"> {}

/** One account: who it is, its numbers and latest posts, and the button that suspends or restores it. */
export const AdminUserScreen: FC<AdminUserScreenProps> = function AdminUserScreen({ navigation, route }) {
  const { id, name } = route.params
  const [account, setAccount] = useState<AdminUserDetail | null>(null)
  const [loadError, setLoadError] = useState("")
  const [isConfirming, setIsConfirming] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [actionError, setActionError] = useState("")
  const [notice, setNotice] = useState("")

  const load = useCallback(async () => {
    const result = await adminApi.user(id)
    if (result.ok) setAccount(result.data)
    else setLoadError(result.error.message)
  }, [id])

  useEffect(() => {
    load()
  }, [load])

  async function change(action: "suspend" | "restore") {
    setIsSaving(true)
    setActionError("")
    setNotice("")
    const result = await adminApi.setSuspended(id, action)
    setIsSaving(false)
    if (!result.ok) {
      setActionError(result.error.message)
      return
    }
    setAccount(result.data)
    setIsConfirming(false)
    setNotice(
      action === "suspend"
        ? "Account suspended. They are signed out and cannot sign in."
        : "Account restored. They can sign in again.",
    )
  }

  return (
    <Screen
      preset="auto"
      contentContainerStyle={$screen}
      safeAreaEdges={[]}
      StatusBarProps={{ style: "light" }}
      fixedOnTop={<TopBar onBack={() => navigation.goBack()} />}
    >
      <View style={$page}>
        <SectionTitle title={account?.name ?? name ?? "Account"} />

        {!account && !loadError && <ActivityIndicator size="large" color={colors.theme} style={$loading} />}
        {!account && !!loadError && <EmptyNotice icon="exclamation-circle" text={loadError} />}

        {!!account && (
          <>
            {!!notice && (
              <View style={$notice} accessibilityRole="alert">
                <FontAwesome name="check-circle" size={16} color="#1B6E3C" />
                <Text text={notice} style={$noticeText} />
              </View>
            )}

            <View style={$card}>
              <View style={$who}>
                <Image
                  source={account.profile_photo ? { uri: mediaUrl(account.profile_photo) } : designProfile}
                  style={$photo}
                  contentFit="cover"
                  cachePolicy="memory-disk"
                />
                <View style={$whoText}>
                  <Text text={account.name} style={$name} numberOfLines={2} />
                  <AdminStatus person={account} />
                </View>
              </View>

              {!account.can_change && !!account.blocked_reason && <Text text={account.blocked_reason} style={$blocked} />}

              {account.can_change && account.is_active && !isConfirming && (
                <Pressable
                  onPress={() => {
                    setNotice("")
                    setActionError("")
                    setIsConfirming(true)
                  }}
                  accessibilityRole="button"
                  style={({ pressed }) => [$button, $buttonRed, pressed && { opacity: 0.85 }]}
                >
                  <Text text="Suspend account" style={$buttonRedText} />
                </Pressable>
              )}

              {account.can_change && account.is_active && isConfirming && (
                <View style={$confirm}>
                  <Text text="Suspend this account?" style={$confirmTitle} />
                  <Text text="They will be signed out and cannot sign in until restored." style={$confirmText} />
                  {!!actionError && <Text text={actionError} style={$error} />}
                  <View style={$confirmButtons}>
                    <Pressable
                      onPress={() => setIsConfirming(false)}
                      disabled={isSaving}
                      accessibilityRole="button"
                      style={[$button, $buttonQuiet, $confirmButton]}
                    >
                      <Text text="Cancel" style={$buttonQuietText} />
                    </Pressable>
                    <Pressable
                      onPress={() => change("suspend")}
                      disabled={isSaving}
                      accessibilityRole="button"
                      style={[$button, $buttonRed, $confirmButton]}
                    >
                      {isSaving ? <ActivityIndicator color={colors.white} /> : <Text text="Suspend" style={$buttonRedText} />}
                    </Pressable>
                  </View>
                </View>
              )}

              {account.can_change && !account.is_active && (
                <>
                  {!!actionError && <Text text={actionError} style={$error} />}
                  <Pressable
                    onPress={() => change("restore")}
                    disabled={isSaving}
                    accessibilityRole="button"
                    style={[$button, $buttonQuiet]}
                  >
                    {isSaving ? <ActivityIndicator color={colors.theme} /> : <Text text="Restore account" style={$buttonQuietText} />}
                  </Pressable>
                </>
              )}
            </View>

            <View style={$counts}>
              <AdminTiles tiles={account.counts} />
            </View>

            <View style={$card}>
              <Text text="Details" style={$cardTitle} />
              <Fact label="Email" value={account.email} />
              <Fact label="Phone" value={account.phone_number || "–"} />
              <Fact label="Joined" value={`${moment.utc(account.date_joined).format("D MMM YYYY, HH:mm")} UTC`} />
              <Fact label="Account" value={account.is_private ? "Private" : "Public"} />
              <Fact label="Bio" value={account.bio || "–"} />
            </View>

            <View style={$card}>
              <Text text="Latest posts" style={$cardTitle} />
              {account.posts.length ? (
                <View style={$gallery}>
                  {account.posts.map((post) => (
                    <View key={post.id} style={$tile}>
                      {post.thumbnail || post.media_type === "image" ? (
                        <Image
                          source={{ uri: mediaUrl(post.thumbnail ?? post.media) }}
                          style={$tileImage}
                          contentFit="cover"
                          cachePolicy="memory-disk"
                          accessibilityLabel={post.caption || `${post.media_type} post`}
                        />
                      ) : (
                        <FontAwesome name="video-camera" size={20} color={colors.design.msgMuted} />
                      )}
                    </View>
                  ))}
                </View>
              ) : (
                <Text text="No posts yet." style={$emptyPosts} />
              )}
            </View>
          </>
        )}
      </View>
    </Screen>
  )
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <View style={$fact}>
      <Text text={label} style={$factLabel} />
      <Text text={value} style={$factValue} />
    </View>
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

const $notice: ViewStyle = {
  flexDirection: "row",
  alignItems: "center",
  gap: 8,
  backgroundColor: "#E3F2E8",
  borderRadius: 12,
  paddingVertical: 10,
  paddingHorizontal: 12,
  marginBottom: 12,
}

const $noticeText: TextStyle = {
  flex: 1,
  fontSize: 13,
  lineHeight: 18,
  color: "#1B6E3C",
}

const $card: ViewStyle = {
  backgroundColor: colors.white,
  borderRadius: 16,
  borderWidth: 1,
  borderColor: "#F0F0F0",
  padding: 14,
  marginBottom: 12,
}

const $counts: ViewStyle = {
  marginBottom: 12,
}

const $who: ViewStyle = {
  flexDirection: "row",
  alignItems: "center",
}

const $photo = {
  width: 64,
  height: 64,
  borderRadius: 32,
  marginRight: 14,
  backgroundColor: "#EEEEF1",
}

const $whoText: ViewStyle = {
  flex: 1,
}

const $name: TextStyle = {
  fontFamily: typography.primary.bold,
  fontSize: 19,
  lineHeight: 25,
  color: "#222226",
}

const $blocked: TextStyle = {
  fontSize: 13,
  lineHeight: 18,
  color: colors.design.msgMuted,
  marginTop: 12,
}

const $button: ViewStyle = {
  height: 46,
  borderRadius: 23,
  alignItems: "center",
  justifyContent: "center",
  marginTop: 14,
}

const $buttonRed: ViewStyle = {
  backgroundColor: colors.theme,
}

const $buttonQuiet: ViewStyle = {
  backgroundColor: "#F1F1F4",
}

const $buttonRedText: TextStyle = {
  fontFamily: typography.primary.semiBold,
  fontSize: 15,
  lineHeight: 20,
  color: colors.white,
}

const $buttonQuietText: TextStyle = {
  fontFamily: typography.primary.semiBold,
  fontSize: 15,
  lineHeight: 20,
  color: "#222226",
}

const $confirm: ViewStyle = {
  marginTop: 14,
  paddingTop: 14,
  borderTopWidth: 1,
  borderTopColor: "#F0F0F0",
}

const $confirmTitle: TextStyle = {
  fontFamily: typography.primary.semiBold,
  fontSize: 15,
  lineHeight: 20,
  color: "#222226",
}

const $confirmText: TextStyle = {
  fontSize: 13,
  lineHeight: 18,
  color: colors.design.msgMuted,
  marginTop: 2,
}

const $error: TextStyle = {
  fontSize: 13,
  lineHeight: 18,
  color: colors.error,
  marginTop: 8,
}

const $confirmButtons: ViewStyle = {
  flexDirection: "row",
  gap: 10,
}

const $confirmButton: ViewStyle = {
  flex: 1,
}

const $cardTitle: TextStyle = {
  fontFamily: typography.primary.semiBold,
  fontSize: 15,
  lineHeight: 20,
  color: "#222226",
  marginBottom: 6,
}

const $fact: ViewStyle = {
  paddingVertical: 7,
}

const $factLabel: TextStyle = {
  fontSize: 12,
  lineHeight: 16,
  color: colors.design.msgMuted,
}

const $factValue: TextStyle = {
  fontSize: 15,
  lineHeight: 21,
  color: colors.design.heading,
}

const $gallery: ViewStyle = {
  flexDirection: "row",
  flexWrap: "wrap",
  gap: 6,
  marginTop: 4,
}

const $tile: ViewStyle = {
  width: "31.8%",
  aspectRatio: 1,
  borderRadius: 10,
  overflow: "hidden",
  backgroundColor: "#F1F1F4",
  alignItems: "center",
  justifyContent: "center",
}

const $tileImage = {
  width: "100%",
  height: "100%",
} as const

const $emptyPosts: TextStyle = {
  fontSize: 14,
  lineHeight: 20,
  color: colors.design.msgMuted,
}
