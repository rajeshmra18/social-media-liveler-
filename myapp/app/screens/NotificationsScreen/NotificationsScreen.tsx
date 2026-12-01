import React, { FC, useCallback, useRef, useState } from "react";
import { observer } from "mobx-react-lite";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  SectionList,
  TextStyle,
  View,
  ViewStyle,
} from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { Image, ImageStyle } from "expo-image";
import Ionicons from "@expo/vector-icons/Ionicons";
import moment from "moment";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  EmptyNotice,
  FollowButton,
  Post,
  SectionTitle,
  Text,
  TopBar,
} from "../../components";
import { useStores } from "../../models";
import { colors, typography } from "../../theme";
import { useWideModalPage } from "../../utils/webLayout";
import {
  ApiNotification,
  ApiPost,
  FollowStatus,
  mediaUrl,
  notificationsApi,
} from "../../api/api";
import { ChatAvatar } from "../MessagesScreen/ChatAvatar";

interface NotificationsScreenProps {
  navigation: any;
}

/** One line on the screen. Likes on the same post share a line, like Instagram. */
interface Row {
  key: string;
  newest: ApiNotification;
  likers: string[];
}

const groupRows = (items: ApiNotification[]) => {
  const rows: Row[] = [];
  const likesByPost = new Map<number, Row>();
  items.forEach((item) => {
    const likedPost = item.kind === "like" ? item.post?.id : undefined;
    const sameLikes =
      likedPost === undefined ? undefined : likesByPost.get(likedPost);
    if (sameLikes) {
      if (!sameLikes.likers.includes(item.actor.name))
        sameLikes.likers.push(item.actor.name);
      return;
    }
    const row: Row = {
      key: String(item.id),
      newest: item,
      likers: [item.actor.name],
    };
    rows.push(row);
    if (likedPost !== undefined) likesByPost.set(likedPost, row);
  });
  return rows;
};

/** New until you have seen it, then by age */
const sectionTitle = ({ newest }: Row) => {
  if (!newest.read) return "New";
  const time = moment(newest.created_at);
  if (time.isSame(moment(), "day")) return "Today";
  return time.isAfter(moment().subtract(7, "days")) ? "This week" : "Earlier";
};

const SECTION_ORDER = ["New", "Today", "This week", "Earlier"];

const sectionsOf = (rows: Row[]) =>
  SECTION_ORDER.map((title) => ({
    title,
    data: rows.filter((row) => sectionTitle(row) === title),
  })).filter((section) => section.data.length > 0);

/** "5m", "3h", "2d", "4w" */
const shortAge = (iso: string) => {
  const minutes = moment().diff(moment(iso), "minutes");
  if (minutes < 1) return "now";
  if (minutes < 60) return `${minutes}m`;
  if (minutes < 60 * 24) return `${Math.floor(minutes / 60)}h`;
  if (minutes < 60 * 24 * 7) return `${Math.floor(minutes / (60 * 24))}d`;
  return `${Math.floor(minutes / (60 * 24 * 7))}w`;
};

const sentence = ({ newest, likers }: Row) => {
  switch (newest.kind) {
    case "like":
      if (likers.length === 1) return " liked your post.";
      if (likers.length === 2) return ` and ${likers[1]} liked your post.`;
      return ` and ${likers.length - 1} others liked your post.`;
    case "comment":
      return ` commented: ${newest.comment ?? ""}`;
    case "follow":
      return " started following you.";
    default:
      return " asked to follow you.";
  }
};

/**
 * Who liked or commented on your posts and who follows you, like Instagram: new ones first, then by age.
 * A like or comment opens the post, a follow opens that person, and a request opens your follow requests.
 */
export const NotificationsScreen: FC<NotificationsScreenProps> = observer(
  function NotificationsScreen({ navigation }) {
    const {
      userProfile: { user },
    } = useStores();
    const insets = useSafeAreaInsets();
    const modalPage = useWideModalPage();
    const [items, setItems] = useState<ApiNotification[]>([]);
    const [cursor, setCursor] = useState<string | null>(null);
    const [hasLoaded, setHasLoaded] = useState(false);
    const [isRefreshing, setIsRefreshing] = useState(false);
    const [isLoadingMore, setIsLoadingMore] = useState(false);
    const [error, setError] = useState("");
    const [opened, setOpened] = useState<{
      post: ApiPost;
      showComments: boolean;
    } | null>(null);
    const latestRequest = useRef(0);

    const load = useCallback(async () => {
      const request = ++latestRequest.current;
      const result = await notificationsApi.list();
      if (request !== latestRequest.current) return;
      setHasLoaded(true);
      setIsRefreshing(false);
      if (!result.ok) {
        setError(result.error.message);
        return;
      }
      setError("");
      setItems(result.data.results);
      setCursor(result.data.next_cursor);
      // They stay marked as new on this visit, and the mark on the top bar clears
      notificationsApi.read();
    }, []);

    useFocusEffect(
      useCallback(() => {
        load();
      }, [load]),
    );

    const loadMore = async () => {
      if (!cursor || isLoadingMore) return;
      setIsLoadingMore(true);
      const request = ++latestRequest.current;
      const result = await notificationsApi.list(cursor);
      setIsLoadingMore(false);
      if (request !== latestRequest.current || !result.ok) return;
      setItems((current) => [...current, ...result.data.results]);
      setCursor(result.data.next_cursor);
    };

    const openAccount = (id: number, name: string) => {
      setOpened(null);
      if (id === user?.id)
        navigation.getParent()?.navigate("Profile", { screen: "UserProfile" });
      else navigation.push("AccountProfile", { id, name });
    };

    const changeFollow = (actorId: number, status: FollowStatus) =>
      setItems((current) =>
        current.map((item) =>
          item.actor.id === actorId ? { ...item, follow_status: status } : item,
        ),
      );

    const openRow = ({ newest }: Row) => {
      if (newest.post)
        setOpened({
          post: newest.post,
          showComments: newest.kind === "comment",
        });
      else if (newest.kind === "follow_request") {
        navigation
          .getParent()
          ?.navigate("Profile", { screen: "FollowRequests", initial: false });
      } else openAccount(newest.actor.id, newest.actor.name);
    };

    const renderRow = ({ item: row }: { item: Row }) => {
      const { newest } = row;
      const { post, actor } = newest;
      const picture =
        post &&
        (post.thumbnail ??
          post.poster ??
          (post.media_type === "image" ? post.media : null));
      return (
        <Pressable
          onPress={() => openRow(row)}
          accessibilityRole="button"
          style={({ pressed }) => [
            $row,
            !newest.read && $rowNew,
            pressed && { opacity: 0.7 },
          ]}
        >
          <Pressable
            onPress={() => openAccount(actor.id, actor.name)}
            accessibilityLabel={`Open ${actor.name}'s profile`}
            hitSlop={4}
          >
            <ChatAvatar
              name={actor.name}
              photo={actor.profile_photo}
              size={46}
            />
          </Pressable>
          <Text style={$text} numberOfLines={3}>
            <Text text={actor.name} style={$name} />
            <Text text={sentence(row)} style={$sentence} />
            <Text text={` ${shortAge(newest.created_at)}`} style={$age} />
          </Text>
          {newest.kind === "follow" ? (
            <FollowButton
              userId={actor.id}
              name={actor.name}
              status={newest.follow_status}
              followsYou
              size="small"
              onChange={(status: FollowStatus) =>
                changeFollow(actor.id, status)
              }
            />
          ) : newest.kind === "follow_request" ? (
            <Ionicons
              name="chevron-forward"
              size={18}
              color={colors.design.msgMuted}
            />
          ) : picture ? (
            <Image
              source={{ uri: mediaUrl(picture) }}
              style={$picture}
              contentFit="cover"
            />
          ) : (
            <View style={[$picture, $noPicture]}>
              <Ionicons name="play" size={16} color={colors.white} />
            </View>
          )}
        </Pressable>
      );
    };

    return (
      <View style={$screen}>
        <TopBar onBack={() => navigation.goBack()} />
        {!hasLoaded ? (
          <ActivityIndicator
            size="large"
            color={colors.theme}
            style={$loading}
          />
        ) : (
          <SectionList
            sections={sectionsOf(groupRows(items))}
            keyExtractor={(row) => row.key}
            renderItem={renderRow}
            renderSectionHeader={({ section }) => (
              <Text text={section.title} style={$section} />
            )}
            stickySectionHeadersEnabled={false}
            contentContainerStyle={[
              $list,
              { paddingBottom: insets.bottom + 30 },
            ]}
            ListHeaderComponent={<SectionTitle title="Notifications" />}
            ListEmptyComponent={
              <EmptyNotice
                icon={error ? "exclamation-circle" : "heart-o"}
                text={
                  error || "Likes, comments and new followers will show here."
                }
              />
            }
            ListFooterComponent={
              isLoadingMore ? (
                <ActivityIndicator color={colors.theme} />
              ) : undefined
            }
            onEndReachedThreshold={0.5}
            onEndReached={loadMore}
            refreshControl={
              <RefreshControl
                refreshing={isRefreshing}
                tintColor={colors.theme}
                onRefresh={() => {
                  setIsRefreshing(true);
                  load();
                }}
              />
            }
          />
        )}

        <Modal
          visible={!!opened}
          animationType="slide"
          onRequestClose={() => setOpened(null)}
        >
          <View style={[$screen, { paddingTop: insets.top }, modalPage]}>
            <View style={$modalHeader}>
              <Pressable
                onPress={() => setOpened(null)}
                hitSlop={12}
                accessibilityLabel="Back to notifications"
                style={$modalBack}
              >
                <Ionicons
                  name="chevron-back"
                  size={24}
                  color={colors.design.heading}
                />
              </Pressable>
              <Text text="Post" style={$modalTitle} />
              <View style={$modalBack} />
            </View>
            <ScrollView
              contentContainerStyle={[
                $modalBody,
                { paddingBottom: insets.bottom + 24 },
              ]}
            >
              {opened && (
                <Post
                  data={opened.post}
                  navigation={navigation}
                  isActive
                  onOpenAccount={openAccount}
                  startWithComments={opened.showComments}
                />
              )}
            </ScrollView>
          </View>
        </Modal>
      </View>
    );
  },
);

const $screen: ViewStyle = {
  flex: 1,
  backgroundColor: colors.white,
};

const $loading: ViewStyle = {
  marginTop: 50,
};

const $list: ViewStyle = {
  paddingHorizontal: 12,
  paddingTop: 16,
};

const $section: TextStyle = {
  fontFamily: typography.primary.semiBold,
  fontSize: 15,
  lineHeight: 20,
  color: colors.design.heading,
  marginTop: 14,
  marginBottom: 6,
  paddingHorizontal: 4,
};

const $row: ViewStyle = {
  flexDirection: "row",
  alignItems: "center",
  gap: 12,
  paddingVertical: 8,
  paddingHorizontal: 8,
  borderRadius: 14,
  marginBottom: 2,
};

const $rowNew: ViewStyle = {
  backgroundColor: "#FDF5F5",
};

const $text: TextStyle = {
  flex: 1,
  fontSize: 14,
  lineHeight: 19,
};

const $name: TextStyle = {
  fontFamily: typography.primary.semiBold,
  fontSize: 14,
  lineHeight: 19,
  color: colors.design.heading,
};

const $sentence: TextStyle = {
  fontSize: 14,
  lineHeight: 19,
  color: colors.design.heading,
};

const $age: TextStyle = {
  fontSize: 13,
  lineHeight: 19,
  color: colors.design.msgMuted,
};

const $picture: ImageStyle & ViewStyle = {
  width: 46,
  height: 46,
  borderRadius: 8,
  backgroundColor: "#EFEFF2",
};

const $noPicture: ViewStyle = {
  alignItems: "center",
  justifyContent: "center",
  backgroundColor: colors.design.msgMuted,
};

const $modalHeader: ViewStyle = {
  flexDirection: "row",
  alignItems: "center",
  justifyContent: "space-between",
  paddingHorizontal: 12,
  paddingVertical: 10,
  borderBottomWidth: 1,
  borderBottomColor: "#F0F0F0",
  backgroundColor: colors.white,
};

const $modalBack: ViewStyle = {
  width: 36,
  alignItems: "center",
};

const $modalTitle: TextStyle = {
  fontFamily: typography.primary.semiBold,
  fontSize: 17,
  lineHeight: 24,
  color: colors.design.heading,
};

const $modalBody: ViewStyle = {
  padding: 16,
};
