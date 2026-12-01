import React, { FC, useState } from "react"
import { observer } from "mobx-react-lite"
import * as ImagePicker from "expo-image-picker"
import FontAwesome from "@expo/vector-icons/FontAwesome"
import { Image } from "expo-image"
import { useVideoPlayer, VideoView } from "expo-video"
import { useIsFocused } from "@react-navigation/native"
import { ActivityIndicator, Pressable, TextStyle, View, ViewStyle } from "react-native"
import { ClipsTabStackScreenProps } from "../../navigators"
import { Screen, SectionTitle, Text, TopBar } from "../../components"
import { storiesApi } from "../../api/api"
import { colors, typography } from "../../theme"
import { showToast } from "../../utils"

interface CreateStoryScreenProps extends ClipsTabStackScreenProps<"CreateStory"> {}

const MAX_IMAGE_BYTES = 10 * 1024 * 1024
const MAX_VIDEO_BYTES = 50 * 1024 * 1024

interface PickedMedia {
  uri: string
  mimeType?: string
  type: "image" | "video"
}

/**
 * New story: choose a photo or video and tap Share. It shows at the top of Clips for 24 hours and is
 * then removed. A video longer than 30 seconds is cut after the first 30.
 */
export const CreateStoryScreen: FC<CreateStoryScreenProps> = observer(function CreateStoryScreen(_props) {
  const { navigation } = _props
  const isFocused = useIsFocused()
  const [media, setMedia] = useState<PickedMedia | null>(null)
  const [isSharing, setIsSharing] = useState(false)
  const [error, setError] = useState("")

  async function chooseMedia() {
    setError("")
    const picked = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images", "videos"],
      allowsEditing: false,
      quality: 0.9,
    })
    if (picked.canceled) return

    const asset = picked.assets[0]
    const type = asset.type === "video" ? "video" : "image"
    if (asset.fileSize && asset.fileSize > (type === "video" ? MAX_VIDEO_BYTES : MAX_IMAGE_BYTES)) {
      setError(type === "video" ? "The video must be 50 MB or smaller." : "The photo must be 10 MB or smaller.")
      return
    }
    setMedia({ uri: asset.uri, mimeType: asset.mimeType, type })
  }

  async function share() {
    if (!media) {
      setError("Choose a photo or video first.")
      return
    }
    setError("")
    setIsSharing(true)
    const result = await storiesApi.create({ uri: media.uri, mimeType: media.mimeType })
    setIsSharing(false)

    if (result.ok) {
      showToast("Story shared")
      navigation.goBack()
      return
    }
    const { fieldErrors, message } = result.error
    setError(fieldErrors.media ?? fieldErrors.trim_end ?? message)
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
        <SectionTitle title="New story" />

        <Pressable onPress={chooseMedia} disabled={isSharing} style={$mediaBox}>
          {!media && (
            <View style={$empty}>
              <View style={$emptyCircle}>
                <FontAwesome name="camera" size={30} color={colors.theme} />
              </View>
              <Text text="Tap to choose a photo or video" style={$emptyTitle} />
              <Text text="It disappears after 24 hours" style={$emptyHint} />
            </View>
          )}
          {media?.type === "image" && (
            <Image source={{ uri: media.uri }} style={$preview} contentFit="cover" />
          )}
          {media?.type === "video" && <VideoPreview uri={media.uri} active={isFocused && !isSharing} />}
          {!!media && (
            <View style={$changeBadge}>
              <FontAwesome name="refresh" size={12} color={colors.theme} />
              <Text text="Change" style={$changeText} />
            </View>
          )}
        </Pressable>

        {!!error && <Text text={error} size="xs" style={$error} />}

        <Pressable
          onPress={share}
          disabled={isSharing || !media}
          style={({ pressed }) => [$shareButton, (!media || isSharing) && { opacity: 0.6 }, pressed && { opacity: 0.85 }]}
        >
          {isSharing ? <ActivityIndicator color={colors.white} /> : <Text text="Share story" style={$shareText} />}
        </Pressable>
        {isSharing && media?.type === "video" && (
          <Text text="Preparing your video. This can take a moment." size="xs" style={$busy} />
        )}
      </View>
    </Screen>
  )
})

/** The chosen video, silent and repeating, so it can be checked before sharing */
function VideoPreview({ uri, active }: { uri: string; active: boolean }) {
  const player = useVideoPlayer(uri, (instance) => {
    instance.loop = true
    instance.muted = true
  })
  React.useEffect(() => {
    if (active) player.play()
    else player.pause()
  }, [active, player])

  return (
    <View style={$preview} pointerEvents="none">
      <VideoView player={player} style={$preview} contentFit="cover" nativeControls={false} allowsPictureInPicture={false} />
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

const $mediaBox: ViewStyle = {
  width: "70%",
  alignSelf: "center",
  aspectRatio: 9 / 16,
  borderRadius: 20,
  overflow: "hidden",
  backgroundColor: colors.design.cardPink,
  borderWidth: 1,
  borderStyle: "dashed",
  borderColor: colors.design.mediaIcon,
  marginTop: 4,
}

const $empty: ViewStyle = {
  flex: 1,
  alignItems: "center",
  justifyContent: "center",
  padding: 20,
}

const $emptyCircle: ViewStyle = {
  width: 76,
  height: 76,
  borderRadius: 38,
  backgroundColor: colors.white,
  alignItems: "center",
  justifyContent: "center",
  marginBottom: 14,
}

const $emptyTitle: TextStyle = {
  fontFamily: typography.primary.medium,
  fontSize: 16,
  color: colors.design.heading,
  textAlign: "center",
}

const $emptyHint: TextStyle = {
  fontSize: 13,
  color: colors.design.cardLabel,
  marginTop: 4,
  textAlign: "center",
}

const $preview = {
  width: "100%",
  height: "100%",
} as const

const $changeBadge: ViewStyle = {
  position: "absolute",
  top: 12,
  right: 12,
  flexDirection: "row",
  alignItems: "center",
  backgroundColor: colors.white,
  borderRadius: 16,
  paddingVertical: 6,
  paddingHorizontal: 12,
}

const $changeText: TextStyle = {
  fontFamily: typography.primary.medium,
  fontSize: 13,
  color: colors.theme,
  marginLeft: 6,
}

const $error: TextStyle = {
  color: colors.error,
  marginTop: 12,
}

const $busy: TextStyle = {
  textAlign: "center",
  color: colors.design.cardLabel,
  marginTop: 12,
}

const $shareButton: ViewStyle = {
  marginTop: 18,
  height: 50,
  borderRadius: 25,
  backgroundColor: colors.theme,
  alignItems: "center",
  justifyContent: "center",
}

const $shareText: TextStyle = {
  color: colors.white,
  fontSize: 16,
  lineHeight: 22,
  fontFamily: typography.primary.medium,
}
