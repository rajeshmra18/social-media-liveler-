import React from "react"
import { observer } from "mobx-react-lite"
import { Pressable, ScrollView, TextStyle, View, ViewStyle } from "react-native"
import { Image } from "expo-image"
import Ionicons from "@expo/vector-icons/Ionicons"
import { colors } from "../../theme"
import { Text } from "../Text"
import { StoryRing } from "./StoryRing"
import { useStores } from "../../models"
import { ApiStoryGroup, mediaUrl } from "../../api/api"
import { designProfile } from "../../../assets/design"

const SIZE = 62
const RING = 3

export interface StoryTrayProps {
  groups: ApiStoryGroup[]
  /** Opens the stories of the account at this place in `groups` */
  onOpen: (groupIndex: number) => void
  /** Opens the screen for sharing a new story */
  onAdd: () => void
}

/**
 * The row of round pictures above the posts. Yours comes first, with a plus to add to it. A red ring
 * means there is something you have not watched; a grey ring means you have seen it all.
 */
export const StoryTray = observer(function StoryTray({ groups, onOpen, onAdd }: StoryTrayProps) {
  const {
    userProfile: { profile },
  } = useStores()

  const mineIndex = groups.findIndex((group) => group.stories[0]?.is_mine)
  const mine = mineIndex >= 0 ? groups[mineIndex] : undefined
  const myPhoto = profile?.profile_picture ?? mediaUrl(mine?.author.profile_photo)

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={$row}
      style={$scroll}
      keyboardShouldPersistTaps="handled"
    >
      <Bubble
        label="Your story"
        photo={myPhoto}
        seen={mine ? mine.stories.map((story) => story.seen_by_me) : []}
        plus
        onPress={() => (mine ? onOpen(mineIndex) : onAdd())}
        onPlus={onAdd}
      />
      {groups.map((group, index) =>
        index === mineIndex ? null : (
          <Bubble
            key={group.author.id}
            label={group.author.name.split(" ")[0]}
            photo={mediaUrl(group.author.profile_photo)}
            seen={group.stories.map((story) => story.seen_by_me)}
            onPress={() => onOpen(index)}
          />
        ),
      )}
    </ScrollView>
  )
})

function Bubble({
  label,
  photo,
  seen,
  plus,
  onPress,
  onPlus,
}: {
  label: string
  photo?: string
  /** One entry for each story, oldest first: true when it has been watched. Empty when there are none. */
  seen: boolean[]
  plus?: boolean
  onPress: () => void
  onPlus?: () => void
}) {
  return (
    <View style={$bubble}>
      <Pressable
        onPress={onPress}
        accessibilityLabel={plus ? "Your story" : `${label}'s story`}
        style={({ pressed }) => [pressed && { opacity: 0.7 }]}
      >
        <View style={$ring}>
          <StoryRing seen={seen} size={BOX} stroke={RING} />
          <Image
            source={photo ? { uri: photo } : designProfile}
            style={$photo}
            contentFit="cover"
            cachePolicy="memory-disk"
          />
        </View>
      </Pressable>
      {plus && (
        <Pressable onPress={onPlus} hitSlop={8} accessibilityLabel="Add to your story" style={$plus}>
          <Ionicons name="add" size={15} color={colors.white} />
        </Pressable>
      )}
      <Text text={label} style={$label} numberOfLines={1} />
    </View>
  )
}

const BOX = SIZE + RING * 2 + 6

const $scroll: ViewStyle = {
  marginHorizontal: -16,
  marginBottom: 12,
}

const $row: ViewStyle = {
  paddingHorizontal: 16,
  gap: 14,
}

const $bubble: ViewStyle = {
  width: BOX,
  alignItems: "center",
}

const $ring: ViewStyle = {
  width: BOX,
  height: BOX,
  alignItems: "center",
  justifyContent: "center",
}

const $photo = {
  width: SIZE,
  height: SIZE,
  borderRadius: SIZE / 2,
  backgroundColor: "#EEEEF1",
}

const $plus: ViewStyle = {
  position: "absolute",
  top: SIZE - 12,
  right: 4,
  width: 22,
  height: 22,
  borderRadius: 11,
  backgroundColor: colors.theme,
  borderWidth: 2,
  borderColor: colors.white,
  alignItems: "center",
  justifyContent: "center",
}

const $label: TextStyle = {
  fontSize: 11,
  lineHeight: 15,
  marginTop: 4,
  color: "#484848",
}
