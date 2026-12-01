import React, { FC, useEffect, useState } from "react"
import { useIsFocused } from "@react-navigation/native"
import Ionicons from "@expo/vector-icons/Ionicons"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { observer } from "mobx-react-lite"
import { ProfileTabStackScreenProps } from "../../../navigators"
import { Screen, Text, TopBar, ProfileHero, StatTiles, MenuCard, PostsGrid, Post, SectionTitle } from "../../../components"
import { Styles } from "./Styles"
import { Modal, Pressable, ScrollView, View } from "react-native"
import { useStores } from "../../../models"
import { colors } from "../../../theme"
import { getVersionDetails } from "../../../utils"
import { useWideModalPage } from "../../../utils/webLayout"
import { DeleteAccountModal } from "./DeleteAccountModal"

interface UserProfileScreenProps extends ProfileTabStackScreenProps<"UserProfile"> {}

export const UserProfileScreen: FC<UserProfileScreenProps> = observer(function UserProfileScreen(
  _props,
) {
  const { navigation } = _props
  const {
    auth: { logout },
    userProfile: { getUserProfile, user, count, isPrivate, isStaff },
    post: { loadPosts, mine },
  } = useStores()
  const isFocused = useIsFocused()
  const insets = useSafeAreaInsets()
  const modalPage = useWideModalPage()
  const [openedId, setOpenedId] = useState<number | null>(null)
  const [isDeleting, setIsDeleting] = useState(false)
  // Looked up each time, so a like or an edit shows at once and deleting the post closes it
  const opened = mine.posts.find((post) => post.id === openedId)

  const Version = getVersionDetails()

  useEffect(() => {
    loadPosts("mine", true)
    return () => {}
  }, [])

  // Followers, following and follow requests may have changed since the last visit
  useEffect(() => {
    if (isFocused) getUserProfile()
  }, [isFocused])

  // The open post is gone once it has been deleted, and the post count with it
  useEffect(() => {
    if (openedId === null || opened) return
    setOpenedId(null)
    getUserProfile()
  }, [openedId, opened])

  const openMyList = (which: "followers" | "following") => {
    if (user?.id) navigation.navigate("FollowList", { id: user.id, which })
  }
  const requests = count?.requests ?? 0

  return (
    <Screen
      preset="auto"
      contentContainerStyle={Styles.screenContentContainer}
      safeAreaEdges={[]}
      StatusBarProps={{ style: "light" }}
      fixedOnTop={<TopBar />}
    >
      <View style={Styles.page}>
        <ProfileHero onEditPhoto={() => navigation.navigate("EditProfile")} />
        <View style={Styles.stats}>
          <StatTiles
            onFollowing={() => openMyList("following")}
            onFollowers={() => openMyList("followers")}
          />
        </View>
        {!!mine.posts.length && <SectionTitle title="Posts" />}
        <PostsGrid onOpen={setOpenedId} />
        <MenuCard
          items={[
            // Only staff and admin accounts see this; the server refuses everyone else anyway
            ...(isStaff
              ? [{ icon: "shield" as const, label: "Admin", onPress: () => navigation.navigate("AdminDashboard") }]
              : []),
            // Shown to private accounts, and to anyone with requests still waiting (from before going public)
            ...(isPrivate || requests > 0
              ? [
                  {
                    icon: "user-plus" as const,
                    label: requests > 0 ? `Follow requests (${requests})` : "Follow requests",
                    onPress: () => navigation.navigate("FollowRequests"),
                  },
                ]
              : []),
            { icon: "user", label: "Edit Profile", onPress: () => navigation.navigate("EditProfile") },
            { icon: "lock", label: "Privacy Policy", onPress: () => navigation.navigate("PrivacyPolicy") },
            { icon: "question-circle", label: "Help Center", onPress: () => navigation.navigate("HelpCenter") },
            { icon: "sign-out", label: "Log Out", onPress: () => logout(), danger: true },
            { icon: "trash", label: "Delete account", onPress: () => setIsDeleting(true), danger: true },
          ]}
        />
        <Text text={Version} style={Styles.version} />
      </View>

      <DeleteAccountModal visible={isDeleting} onClose={() => setIsDeleting(false)} />

      <Modal visible={!!opened} animationType="slide" onRequestClose={() => setOpenedId(null)}>
        <View style={[Styles.modalScreen, { paddingTop: insets.top }, modalPage]}>
          <View style={Styles.modalHeader}>
            <Pressable onPress={() => setOpenedId(null)} hitSlop={12} accessibilityLabel="Back to the profile" style={Styles.modalBack}>
              <Ionicons name="chevron-back" size={24} color={colors.design.heading} />
            </Pressable>
            <Text text="Post" style={Styles.modalTitle} />
            <View style={Styles.modalBack} />
          </View>
          <ScrollView contentContainerStyle={[Styles.modalBody, { paddingBottom: insets.bottom + 24 }]}>
            {opened && <Post data={opened} navigation={navigation} isActive />}
          </ScrollView>
        </View>
      </Modal>
    </Screen>
  )
})
