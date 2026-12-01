import React, { FC, useState } from "react"
import { observer } from "mobx-react-lite"
import * as ImagePicker from "expo-image-picker"
import FontAwesome from "@expo/vector-icons/FontAwesome"
import {
  ActivityIndicator,
  Image,
  Keyboard,
  Pressable,
  TextInput,
  TextStyle,
  View,
  ViewStyle,
} from "react-native"
import { useIsFocused } from "@react-navigation/native"
import { ClipsTabStackScreenProps } from "../../navigators"
import { Screen, Text, TopBar, SectionTitle, VideoEditor, TagPeopleModal } from "../../components"
import { ApiPostAuthor, VideoEdits } from "../../api/api"
import { useStores } from "../../models"
import { colors, typography } from "../../theme"
import { useContentWidth, useWebLayout } from "../../utils/webLayout"
import { showToast } from "../../utils"

interface CreatePostScreenProps extends ClipsTabStackScreenProps<"CreatePost"> {}

const MAX_CAPTION = 2200
const MAX_LOCATION = 100
const MAX_IMAGE_BYTES = 10 * 1024 * 1024
const MAX_VIDEO_BYTES = 50 * 1024 * 1024

interface PickedMedia {
  uri: string
  mimeType?: string
  type: "image" | "video"
  fileName: string
}

/**
 * New post, Instagram style: choose a photo or video, write a caption, tap Share.
 * A video is arranged first (trim, cover, fit, sound); Next then opens the caption, tag people and location.
 */
export const CreatePostScreen: FC<CreatePostScreenProps> = observer(function CreatePostScreen(_props) {
  const { navigation } = _props
  const { isWide, height: windowHeight } = useWebLayout()
  const contentWidth = useContentWidth()
  const stageBox = isWide ? { width: contentWidth - 32, height: windowHeight * 0.55 } : undefined
  const {
    post: { createPost },
  } = useStores()

  // The preview video stops when another tab is open, so it does not keep playing in the background
  const isFocused = useIsFocused()
  const [media, setMedia] = useState<PickedMedia | null>(null)
  // What was chosen in the video editor (trim, cover, crop, sound); null until the video is known
  const [videoEdits, setVideoEdits] = useState<VideoEdits | null>(null)
  const [caption, setCaption] = useState("")
  const [tagged, setTagged] = useState<ApiPostAuthor[]>([])
  const [tagging, setTagging] = useState(false)
  const [location, setLocation] = useState("")
  const [isSharing, setIsSharing] = useState(false)
  // A video is arranged first; the caption, tags and location come on the next step, like Instagram
  const [step, setStep] = useState<"edit" | "details">("edit")
  const [error, setError] = useState("")

  const isVideo = media?.type === "video"
  // Nothing but the picker shows until something is chosen; a video also waits for its editing to be finished
  const showDetails = !!media && (!isVideo || step === "details")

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
    setVideoEdits(null)
    setStep("edit")
    setMedia({
      uri: asset.uri,
      mimeType: asset.mimeType,
      type,
      fileName: asset.fileName ?? asset.uri.split("/").pop() ?? "",
    })
  }

  async function share() {
    Keyboard.dismiss()
    if (!media) {
      setError("Choose a photo or video first.")
      return
    }

    setError("")
    setIsSharing(true)
    const result = await createPost({
      uri: media.uri,
      mimeType: media.mimeType,
      caption: caption.trim(),
      location: location.trim(),
      taggedIds: tagged.map((person) => person.id),
      video: media.type === "video" && videoEdits ? videoEdits : undefined,
    })
    setIsSharing(false)

    if (result.ok) {
      showToast("Post shared")
      navigation.goBack()
      return
    }
    const { fieldErrors, message } = result.error
    setError(
      fieldErrors.media ?? fieldErrors.caption ?? fieldErrors.tagged_ids ?? fieldErrors.location ?? message,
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
        <SectionTitle title={isVideo && step === "details" ? "Add details" : "New post"} />

        {isVideo && media ? (
          // Stays in place (only hidden) on the details step, so the trim, cover, fit and sound choices are kept
          <View style={[$editor, showDetails && $hidden]}>
            {/* Arrange the video before sharing: trim, cover picture, crop and sound */}
            <VideoEditor uri={media.uri} onChange={setVideoEdits} active={isFocused && !isSharing && !showDetails} stageBox={stageBox} />
            <Pressable onPress={chooseMedia} disabled={isSharing} style={$changeLink} hitSlop={8}>
              <FontAwesome name="refresh" size={12} color={colors.theme} />
              <Text text="Choose a different video" style={$changeText} />
            </Pressable>
            <Pressable
              onPress={() => setStep("details")}
              disabled={!videoEdits}
              accessibilityLabel="Next"
              style={({ pressed }) => [$shareButton, !videoEdits && { opacity: 0.6 }, pressed && { opacity: 0.85 }]}
            >
              <Text text="Next" style={$shareText} />
            </Pressable>
          </View>
        ) : (
          <Pressable onPress={chooseMedia} disabled={isSharing} style={[$mediaBox, isWide && $mediaBoxWide]}>
            {!media && (
              <View style={$empty}>
                <View style={$emptyCircle}>
                  <FontAwesome name="camera" size={30} color={colors.theme} />
                </View>
                <Text text="Tap to choose a photo or video" style={$emptyTitle} />
                <Text text="Photos up to 10 MB, videos up to 50 MB" style={$emptyHint} />
              </View>
            )}
            {media?.type === "image" && <Image source={{ uri: media.uri }} style={$preview} resizeMode="cover" />}
            {!!media && (
              <View style={$changeBadge}>
                <FontAwesome name="refresh" size={12} color={colors.theme} />
                <Text text="Change" style={$changeText} />
              </View>
            )}
          </Pressable>
        )}

        {showDetails && (
          <>
            {isVideo && (
              <Pressable onPress={() => setStep("edit")} disabled={isSharing} style={$backLink} hitSlop={8}>
                <FontAwesome name="chevron-left" size={12} color={colors.theme} />
                <Text text="Back to editing" style={$changeText} />
              </Pressable>
            )}
            <View style={$captionBox}>
              <TextInput
                value={caption}
                onChangeText={(text) => {
                  setCaption(text)
                  setError("")
                }}
                placeholder="Write a caption..."
                placeholderTextColor={colors.design.inputText}
                multiline
                maxLength={MAX_CAPTION}
                editable={!isSharing}
                style={$captionInput}
              />
              <Text text={`${caption.length}/${MAX_CAPTION}`} style={$counter} />
            </View>

            {/* Like Instagram: more details about the post, after the caption */}
            <View style={$details}>
              <Pressable
                onPress={() => setTagging(true)}
                disabled={isSharing}
                accessibilityLabel="Tag people"
                style={({ pressed }) => [$detailRow, pressed && { backgroundColor: colors.design.navHover }]}
              >
                <View style={$detailIcon}>
                  <FontAwesome name="user-plus" size={15} color={colors.theme} />
                </View>
                <View style={$detailBody}>
                  <Text text="Tag people" style={$detailTitle} />
                  {!!tagged.length && (
                    <Text text={tagged.map((person) => person.name).join(", ")} style={$detailValue} numberOfLines={1} />
                  )}
                </View>
                <FontAwesome name="chevron-right" size={13} color={colors.design.cardLabel} />
              </Pressable>

              <View style={$divider} />

              <View style={$detailRow}>
                <View style={$detailIcon}>
                  <FontAwesome name="map-marker" size={18} color={colors.theme} />
                </View>
                <TextInput
                  value={location}
                  onChangeText={setLocation}
                  placeholder="Add location"
                  placeholderTextColor={colors.design.inputText}
                  maxLength={MAX_LOCATION}
                  editable={!isSharing}
                  returnKeyType="done"
                  style={$locationInput}
                />
                {!!location && (
                  <Pressable onPress={() => setLocation("")} hitSlop={10} accessibilityLabel="Clear location">
                    <FontAwesome name="times-circle" size={16} color={colors.design.cardLabel} />
                  </Pressable>
                )}
              </View>
            </View>

            <TagPeopleModal
              visible={tagging}
              selected={tagged}
              onClose={() => setTagging(false)}
              onDone={(people) => {
                setTagged(people)
                setTagging(false)
              }}
            />

          </>
        )}

        {!!error && <Text text={error} size="xs" style={$error} />}

        {showDetails && (
          <>
            <Pressable
              onPress={share}
              disabled={isSharing}
              style={({ pressed }) => [$shareButton, (!media || isSharing) && { opacity: 0.6 }, pressed && { opacity: 0.85 }]}
            >
              {isSharing ? <ActivityIndicator color={colors.white} /> : <Text text="Share" style={$shareText} />}
            </Pressable>
            {isSharing && media?.type === "video" && (
              <Text text="Preparing your video. This can take a moment." size="xs" style={$busy} />
            )}
          </>
        )}
      </View>
    </Screen>
  )
})

const $screen: ViewStyle = {
  backgroundColor: colors.background,
}

const $page: ViewStyle = {
  paddingHorizontal: 16,
  paddingTop: 22,
  paddingBottom: 30,
}

// A 4:5 box the width of the page would be taller than most windows
const $mediaBoxWide: ViewStyle = {
  aspectRatio: undefined,
  height: 440,
}

const $mediaBox: ViewStyle = {
  width: "100%",
  aspectRatio: 4 / 5,
  borderRadius: 20,
  overflow: "hidden",
  backgroundColor: colors.design.cardPink,
  borderWidth: 1,
  borderStyle: "dashed",
  borderColor: colors.design.mediaIcon,
  marginBottom: 16,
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

const $editor: ViewStyle = {
  marginBottom: 16,
}

// Out of sight but still there
const $hidden: ViewStyle = {
  display: "none",
}

const $backLink: ViewStyle = {
  flexDirection: "row",
  alignItems: "center",
  alignSelf: "flex-start",
  marginBottom: 14,
}

const $changeLink: ViewStyle = {
  flexDirection: "row",
  alignItems: "center",
  alignSelf: "center",
  marginTop: 14,
}

const $busy: TextStyle = {
  textAlign: "center",
  color: colors.design.cardLabel,
  marginTop: 12,
}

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

const $captionBox: ViewStyle = {
  backgroundColor: colors.white,
  borderRadius: 16,
  borderWidth: 1,
  borderColor: "#F0F0F0",
  padding: 14,
}

const $captionInput: TextStyle = {
  minHeight: 80,
  fontSize: 15,
  lineHeight: 22,
  color: colors.design.heading,
  textAlignVertical: "top",
}

const $details: ViewStyle = {
  backgroundColor: colors.white,
  borderRadius: 16,
  borderWidth: 1,
  borderColor: "#F0F0F0",
  marginTop: 14,
  overflow: "hidden",
}

const $detailRow: ViewStyle = {
  flexDirection: "row",
  alignItems: "center",
  minHeight: 56,
  paddingHorizontal: 14,
}

const $detailIcon: ViewStyle = {
  width: 34,
  height: 34,
  borderRadius: 17,
  backgroundColor: colors.design.cardPink,
  alignItems: "center",
  justifyContent: "center",
  marginRight: 12,
}

const $detailBody: ViewStyle = {
  flex: 1,
  paddingVertical: 10,
  paddingRight: 8,
}

const $detailTitle: TextStyle = {
  fontFamily: typography.primary.medium,
  fontSize: 15,
  color: colors.design.heading,
}

const $detailValue: TextStyle = {
  fontSize: 13,
  lineHeight: 18,
  color: colors.theme,
}

const $divider: ViewStyle = {
  height: 1,
  backgroundColor: "#F0F0F0",
  marginLeft: 60,
}

const $locationInput: TextStyle = {
  flex: 1,
  height: 52,
  paddingVertical: 0,
  marginRight: 8,
  fontFamily: typography.primary.medium,
  fontSize: 15,
  color: colors.design.heading,
}

const $counter: TextStyle = {
  alignSelf: "flex-end",
  fontSize: 12,
  color: colors.design.cardLabel,
  marginTop: 6,
}

const $error: TextStyle = {
  color: colors.error,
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
