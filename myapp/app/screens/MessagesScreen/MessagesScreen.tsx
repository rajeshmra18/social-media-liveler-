import React, { FC, useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  TextInput,
  TextStyle,
  View,
  ViewStyle,
} from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import FontAwesome from "@expo/vector-icons/FontAwesome";
import moment from "moment";
import { ChatTabStackScreenProps } from "../../navigators";
import { EmptyNotice, Screen, Text, TopBar } from "../../components";
import { ApiConversation, chatApi } from "../../api/api";
import { colors, typography } from "../../theme";
import { ChatAvatar } from "./ChatAvatar";
import { ChatOptionsSheet } from "./ChatOptionsSheet";
import { ChatScreen } from "./ChatScreen";
import { useWebLayout } from "../../utils/webLayout";
import { refreshUnreadChats } from "../../utils/unreadChats";

interface MessagesScreenProps extends ChatTabStackScreenProps<"Messages"> {}

/** How often the list is asked again while it is open */
const REFRESH_MS = 10000;

/** "10:30 PM" today, "Mon" this week, "12 Aug" before that */
const shortTime = (iso: string) => {
  const time = moment(iso);
  if (time.isSame(moment(), "day")) return time.format("h:mm A");
  if (time.isAfter(moment().subtract(6, "days"))) return time.format("ddd");
  return time.format("D MMM");
};

/**
 * The line under the name, as on Instagram: "3 new messages" when more than one is unread, "Seen" once
 * they have read your last message, otherwise the last message itself.
 */
function previewOf(chat: ApiConversation) {
  if (chat.unread > 1) return `${chat.unread > 99 ? "99+" : chat.unread} new messages`;
  if (chat.last_seen) return "Seen";
  return `${chat.last_from_me ? "You: " : ""}${chat.last_text}`;
}

/** Your conversations, pinned ones first, then the latest. The plus starts a new one; holding a chat shows its options. */
export const MessagesScreen: FC<MessagesScreenProps> = function MessagesScreen({
  navigation,
}) {
  const [search, setSearch] = useState("");
  const [conversations, setConversations] = useState<ApiConversation[]>([]);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [error, setError] = useState("");
  const [held, setHeld] = useState<ApiConversation | null>(null);
  // On a large window the open chat sits beside the list
  const { isWide, areaWidth } = useWebLayout();
  const showsPanes = isWide && areaWidth >= 820;
  const [openChat, setOpenChat] = useState<{ id: number; name: string; photo: string | null } | null>(null);

  useEffect(() => {
    if (!showsPanes && openChat) {
      navigation.navigate("ChatDetail", openChat);
      setOpenChat(null);
    }
  }, [showsPanes, openChat, navigation]);

  useEffect(() => {
    if (hasLoaded && openChat && !conversations.some((chat) => chat.id === openChat.id)) setOpenChat(null);
  }, [hasLoaded, conversations, openChat]);
  // An answer from before a pin or a delete must not put the old list back
  const latestRequest = useRef(0);

  const load = useCallback(async () => {
    const request = ++latestRequest.current;
    const result = await chatApi.conversations();
    if (request !== latestRequest.current) return;
    setHasLoaded(true);
    if (result.ok) {
      setConversations(result.data.results);
      setError("");
      // The Chat tab's number follows the list, for example after muting or deleting a chat
      refreshUnreadChats();
    } else {
      setError(result.error.message);
    }
  }, []);

  // Asked when coming back from a chat, and every few seconds while this screen is open
  useFocusEffect(
    useCallback(() => {
      load();
      const timer = setInterval(load, REFRESH_MS);
      return () => clearInterval(timer);
    }, [load]),
  );

  const words = search.trim().toLowerCase();
  const shown = conversations.filter((conversation) =>
    conversation.other.name.toLowerCase().includes(words),
  );
  // Muted chats keep their own count but stay out of this one
  const unreadChats = conversations.filter(
    (conversation) => conversation.unread > 0 && !conversation.muted,
  ).length;

  return (
    <Screen
      preset="fixed"
      contentContainerStyle={$screen}
      safeAreaEdges={[]}
      StatusBarProps={{ style: "light" }}
    >
      <TopBar />
      <View style={showsPanes ? $panes : $onePane}>
      <View style={showsPanes ? $listPane : $messageBackground}>
        <View style={$titleRow}>
          <View style={$titleText}>
            <Text text="Chats" style={$title} />
            {unreadChats > 0 && (
              <Text text={`${unreadChats} unread`} style={$subtitle} />
            )}
          </View>
          <Pressable
            onPress={() => navigation.navigate("NewChat")}
            accessibilityRole="button"
            accessibilityLabel="New chat"
            hitSlop={6}
            style={({ pressed }) => [$newChat, pressed && { opacity: 0.85 }]}
          >
            <FontAwesome name="plus" size={16} color={colors.white} />
          </Pressable>
        </View>

        <View style={$searchMessage}>
          <FontAwesome name="search" size={14} color={colors.design.msgMuted} />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Search your chats"
            placeholderTextColor={colors.design.msgMuted}
            style={$searchInput}
            accessibilityLabel="Search your chats"
          />
        </View>

        {!hasLoaded ? (
          <ActivityIndicator
            size="large"
            color={colors.theme}
            style={$loading}
          />
        ) : (
          <FlatList
            data={shown}
            keyExtractor={(conversation) => String(conversation.id)}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            ListEmptyComponent={
              <EmptyNotice
                icon={error ? "exclamation-circle" : "comments"}
                text={
                  error ||
                  (words
                    ? "No chats match that search."
                    : "No chats yet. Tap + to start one.")
                }
              />
            }
            renderItem={({ item }) => {
              const isLoud = item.unread > 0 && !item.muted;
              return (
                <Pressable
                  style={({ pressed }) => [
                    $chatRow,
                    isLoud && $chatRowUnread,
                    (pressed || openChat?.id === item.id) && { backgroundColor: colors.design.navHover },
                  ]}
                  onLongPress={() => setHeld(item)}
                  accessibilityHint="Hold for pin, delete, mute and block"
                  onPress={() => {
                    const chat = { id: item.id, name: item.other.name, photo: item.other.profile_photo };
                    if (showsPanes) setOpenChat(chat);
                    else navigation.navigate("ChatDetail", chat);
                  }}
                  accessibilityLabel={`Chat with ${item.other.name}${item.unread ? `, ${item.unread} unread` : ""}`}
                >
                  <ChatAvatar
                    name={item.other.name}
                    photo={item.other.profile_photo}
                    size={52}
                    ringed={isLoud}
                    online={item.online}
                  />
                  <View style={$content}>
                    <View style={$nameBlock}>
                      <View style={$nameRow}>
                        <Text
                          text={item.other.name}
                          style={[$name, isLoud && $nameUnread]}
                          numberOfLines={1}
                        />
                        {item.muted && (
                          <FontAwesome
                            name="bell-slash"
                            size={12}
                            color={colors.design.msgMuted}
                            accessibilityLabel="Muted"
                          />
                        )}
                        {item.blocked_by_me && (
                          <FontAwesome
                            name="ban"
                            size={13}
                            color={colors.theme}
                            accessibilityLabel="Blocked"
                          />
                        )}
                      </View>
                      <Text
                        text={previewOf(item)}
                        style={[$preview, isLoud && $previewUnread]}
                        numberOfLines={1}
                      />
                    </View>
                    <View style={$side}>
                      <Text
                        text={shortTime(item.last_message_at)}
                        style={[$date, isLoud && $dateUnread]}
                      />
                      <View style={$badges}>
                        {/* A mouse has no long press to speak of, so the options get a button here */}
                        {isWide && (
                          <Pressable
                            onPress={() => setHeld(item)}
                            hitSlop={8}
                            accessibilityRole="button"
                            accessibilityLabel={`Options for the chat with ${item.other.name}`}
                          >
                            <FontAwesome name="ellipsis-h" size={14} color={colors.design.msgMuted} />
                          </Pressable>
                        )}
                        {item.pinned && (
                          <FontAwesome
                            name="thumb-tack"
                            size={13}
                            color={colors.design.msgMuted}
                            accessibilityLabel="Pinned"
                          />
                        )}
                        {item.unread > 0 && (
                          <View style={[$unread, item.muted && $unreadMuted]}>
                            <Text
                              text={
                                item.unread > 99 ? "99+" : String(item.unread)
                              }
                              style={$unreadText}
                            />
                          </View>
                        )}
                      </View>
                    </View>
                  </View>
                </Pressable>
              );
            }}
          />
        )}
      </View>
      {showsPanes && (
        <View style={$chatPane}>
          {openChat ? (
            <ChatScreen
              key={openChat.id}
              inPane
              navigation={navigation as any}
              route={{ key: `pane-${openChat.id}`, name: "ChatDetail", params: openChat } as any}
            />
          ) : (
            <EmptyNotice icon="comments" text="Choose a chat to read it here." />
          )}
        </View>
      )}
      </View>

      <ChatOptionsSheet
        chat={held}
        onClose={() => setHeld(null)}
        onChanged={load}
      />
    </Screen>
  );
};

const $screen: ViewStyle = {
  flex: 1,
  backgroundColor: colors.white,
};

const $onePane: ViewStyle = {
  flex: 1,
};

const $panes: ViewStyle = {
  flex: 1,
  flexDirection: "row",
};

const $listPane: ViewStyle = {
  width: 380,
  paddingHorizontal: 12,
  paddingTop: 2,
  borderRightWidth: 1,
  borderRightColor: "#ECECEF",
};

const $chatPane: ViewStyle = {
  flex: 1,
  minWidth: 0,
  justifyContent: "center",
};

const $messageBackground: ViewStyle = {
  flex: 1,
  paddingHorizontal: 12,
  paddingTop: 18,
};

const $titleRow: ViewStyle = {
  flexDirection: "row",
  alignItems: "center",
  paddingHorizontal: 4,
  marginBottom: 14,
};

const $titleText: ViewStyle = {
  flex: 1,
};

const $title: TextStyle = {
  fontFamily: typography.primary.semiBold,
  fontSize: 26,
  lineHeight: 32,
  color: colors.design.heading,
};

const $subtitle: TextStyle = {
  fontFamily: typography.primary.medium,
  fontSize: 13,
  lineHeight: 18,
  color: colors.theme,
};

const $newChat: ViewStyle = {
  width: 46,
  height: 46,
  borderRadius: 23,
  backgroundColor: colors.theme,
  alignItems: "center",
  justifyContent: "center",
  shadowColor: colors.theme,
  shadowOffset: { width: 0, height: 3 },
  shadowOpacity: 0.35,
  shadowRadius: 6,
  elevation: 4,
};

const $searchMessage: ViewStyle = {
  flexDirection: "row",
  alignItems: "center",
  backgroundColor: "#F4F4F6",
  borderRadius: 24,
  height: 44,
  paddingHorizontal: 16,
  marginHorizontal: 4,
  marginBottom: 10,
};

const $searchInput: TextStyle = {
  flex: 1,
  padding: 10,
  fontSize: 14,
  color: colors.design.heading,
  fontFamily: typography.primary.normal,
};

const $loading: ViewStyle = {
  marginTop: 50,
};

const $chatRow: ViewStyle = {
  flexDirection: "row",
  alignItems: "center",
  borderRadius: 18,
  paddingVertical: 10,
  paddingHorizontal: 8,
  marginBottom: 4,
};

const $chatRowUnread: ViewStyle = {
  backgroundColor: "#FDF5F5",
};

const $content: ViewStyle = {
  flex: 1,
  flexDirection: "row",
  alignItems: "center",
  marginLeft: 12,
};

const $nameBlock: ViewStyle = {
  flex: 1,
  marginRight: 8,
};

const $nameRow: ViewStyle = {
  flexDirection: "row",
  alignItems: "center",
  gap: 6,
  marginBottom: 2,
};

const $name: TextStyle = {
  flexShrink: 1,
  fontFamily: typography.primary.medium,
  fontSize: 16,
  lineHeight: 22,
  color: colors.design.heading,
};

const $nameUnread: TextStyle = {
  fontFamily: typography.primary.semiBold,
};

const $preview: TextStyle = {
  fontSize: 13,
  lineHeight: 18,
  color: colors.design.msgMuted,
};

const $previewUnread: TextStyle = {
  fontFamily: typography.primary.medium,
  color: colors.design.heading,
};

const $side: ViewStyle = {
  alignItems: "flex-end",
};

const $date: TextStyle = {
  fontSize: 12,
  lineHeight: 16,
  color: colors.design.msgMuted,
};

const $dateUnread: TextStyle = {
  fontFamily: typography.primary.medium,
  color: colors.theme,
};

const $badges: ViewStyle = {
  flexDirection: "row",
  alignItems: "center",
  gap: 6,
  marginTop: 4,
  minHeight: 20,
};

const $unread: ViewStyle = {
  minWidth: 20,
  height: 20,
  borderRadius: 10,
  paddingHorizontal: 6,
  backgroundColor: colors.theme,
  alignItems: "center",
  justifyContent: "center",
};

const $unreadMuted: ViewStyle = {
  backgroundColor: "#B5B5BA",
};

const $unreadText: TextStyle = {
  fontFamily: typography.primary.semiBold,
  fontSize: 11,
  lineHeight: 14,
  color: colors.white,
};
