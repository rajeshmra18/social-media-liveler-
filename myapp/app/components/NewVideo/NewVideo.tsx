import * as React from "react"
import { useEffect, useState } from "react"
import { ActivityIndicator, Keyboard, Pressable, ScrollView, StyleProp, TextInput, useWindowDimensions, View, ViewStyle } from "react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import Ionicons from "@expo/vector-icons/Ionicons"
import * as ImagePicker from "expo-image-picker"
import Modal from "react-native-modal"
import { TextProps, Text } from "../Text"
import { VideoEditor } from "../Post/VideoEditor"
import { colors } from "../../theme"
import { translate } from "../../i18n"
import { VideoEdits, adsApi } from "../../api/api"
import { showToast } from "../../utils"
import { useStores } from "../../models"
import { CARD_MAX_WIDTH, Styles } from "./Styles"

// The server takes videos up to this size (posts/media_checks.py), the same as posts and stories
const MAX_VIDEO_BYTES = 50 * 1024 * 1024
const TOO_BIG_MESSAGE = "The video must be 50 MB or smaller. Pick a shorter video, or trim it in your gallery first."

export interface NewVideoProps {
  /**
   * The placeholder text to display if not using `placeholderTx`.
   */
  title?: TextProps["text"]
  /**
   * Placeholder text which is looked up via i18n.
   */
  titleTx?: TextProps["tx"]
  /**
   * Optional placeholder options to pass to i18n. Useful for interpolation
   * as well as explicitly setting locale or translation fallbacks.
   */
  titleTxOptions?: TextProps["txOptions"]
  /**
   * The placeholder text to display if not using `placeholderTx`.
   */
  placeholder?: TextProps["text"]
  /**
   * Placeholder text which is looked up via i18n.
   */
  placeholderTx?: TextProps["tx"]
  /**
   * Optional placeholder options to pass to i18n. Useful for interpolation
   * as well as explicitly setting locale or translation fallbacks.
   */
  placeholderTxOptions?: TextProps["txOptions"]
  /**
   * An optional style override useful for padding & margin.
   */
  style?: StyleProp<ViewStyle>

  isVisible: boolean

  setIsVisible: React.Dispatch<React.SetStateAction<boolean>>
}

/**
 * The upload popup: a title and the chosen video with its editing tools (trim, cover, shape, sound).
 * The ad is cut to these choices on the server, and shown in that shape in Clips.
 * The title sits above the video so the keyboard never covers it.
 */
export const NewVideo = (props: NewVideoProps) => {
  const {
    isVisible = false,
    setIsVisible,
    title,
    titleTx,
    titleTxOptions,
    placeholder,
    placeholderTx,
    placeholderTxOptions,
    style
  } = props

  const placeholderContent = placeholderTx
    ? translate(placeholderTx, placeholderTxOptions)
    : placeholder

  const titleContent = titleTx
    ? translate(titleTx, titleTxOptions)
    : title

  const {
    ads: {
      getAd,
    }
  } = useStores()

  const insets = useSafeAreaInsets()
  const window = useWindowDimensions()

  const [postText, setPostText] = useState("");
  const [postFile, setPostFile] = useState<{ path: string; mime: string } | null>(null);
  const [videoEdits, setVideoEdits] = useState<VideoEdits | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!isVisible) {
      setError("");
      setPostText("");
      setPostFile(null);
      setVideoEdits(null);
    }
    return () => { }
  }, [isVisible])

  // Short enough to leave room for the tools on a small phone
  const cardInnerWidth = Math.min(window.width - 32, CARD_MAX_WIDTH) - 32
  const stageBox = { width: cardInnerWidth, height: window.height * 0.38 }
  const $emptySize = { width: cardInnerWidth, height: stageBox.height }

  const close = () => {
    if (!isLoading) setIsVisible(false)
  }

  const addNewVideo = async () => {
    Keyboard.dismiss();
    setError("");
    if (!postText.trim()) {
      setError("Give the ad a title.");
      return;
    }
    if (!postFile) {
      setError("Choose a video.");
      return;
    }
    setIsLoading(true);
    const result = await adsApi.create({ title: postText.trim(), uri: postFile.path, mimeType: postFile.mime, video: videoEdits ?? undefined });
    setIsLoading(false);
    if (!result.ok) {
      const { fieldErrors, message } = result.error;
      setError(fieldErrors.media ?? fieldErrors.title ?? message);
      return;
    }
    showToast("Ad sent for review");
    setIsVisible(false);
    getAd();
  }

  const selectVideo = async () => {
    try {
      const picked = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["videos"],
        allowsEditing: false,
      })
      if (picked.canceled) return
      const asset = picked.assets[0]
      // Checked here so a big video is not sent at all; the server would refuse it after the long upload
      if (asset.fileSize && asset.fileSize > MAX_VIDEO_BYTES) {
        setError(TOO_BIG_MESSAGE);
        return;
      }
      setError("");
      setVideoEdits(null);
      setPostFile({
        path: asset.uri,
        mime: asset.mimeType ?? (asset.type === "video" ? "video/mp4" : "image/jpeg"),
      })
    } catch (err) {
      console.log("error:", JSON.stringify(err))
      setError("Could not open your videos. Try again.");
    }
  }

  return (
    <Modal
      isVisible={isVisible}
      onBackdropPress={close}
      onBackButtonPress={close}
      backdropOpacity={0.5}
      animationIn={"zoomIn"}
      animationOut={"zoomOut"}
      animationInTiming={250}
      animationOutTiming={200}
      backdropTransitionInTiming={250}
      backdropTransitionOutTiming={200}
      style={Styles.modal}
    >
      <View style={[Styles.card, { maxHeight: window.height - insets.top - insets.bottom - 32 }, style]}>
        <View style={Styles.header}>
          <Text text={titleContent} style={Styles.title} numberOfLines={1} />
          <Pressable
            disabled={isLoading}
            onPress={close}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel="Close"
            style={({ pressed }) => [Styles.close, pressed && Styles.pressed]}
          >
            <Ionicons name="close" size={18} color={colors.design.heading} />
          </Pressable>
        </View>

        <ScrollView
          style={Styles.scroll}
          bounces={false}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <TextInput
            editable={!isLoading}
            placeholder={placeholderContent}
            placeholderTextColor={colors.placeHolder}
            value={postText}
            onChangeText={setPostText}
            maxLength={100}
            accessibilityLabel="Ad title"
            style={Styles.titleInput}
          />

          {postFile ? (
            <View>
              <VideoEditor
                key={postFile.path}
                uri={postFile.path}
                onChange={setVideoEdits}
                active={!isLoading}
                allowLandscape
                stageBox={stageBox}
              />
              <Pressable
                disabled={isLoading}
                onPress={selectVideo}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel="Change video"
                style={({ pressed }) => [Styles.change, pressed && Styles.pressed]}
              >
                <Ionicons name="swap-horizontal" size={14} color={colors.theme} />
                <Text text="Change video" style={Styles.changeText} />
              </Pressable>
            </View>
          ) : (
            <Pressable
              onPress={selectVideo}
              accessibilityRole="button"
              accessibilityLabel="Choose video"
              style={({ pressed }) => [Styles.frame, Styles.empty, $emptySize, pressed && Styles.pressed]}
            >
              <View style={Styles.emptyIcon}>
                <Ionicons name="videocam" size={26} color={colors.theme} />
              </View>
              <Text text="Choose video" style={Styles.emptyTitle} />
              <Text text="Tap to pick one from your videos (up to 50 MB)" style={Styles.hint} />
            </Pressable>
          )}
        </ScrollView>

        {!!error && <Text text={error} style={Styles.error} />}

        <View style={Styles.actions}>
          <Pressable
            disabled={isLoading}
            onPress={close}
            accessibilityRole="button"
            style={({ pressed }) => [Styles.action, Styles.actionQuiet, (pressed || isLoading) && Styles.pressed]}
          >
            <Text text="Cancel" style={Styles.actionQuietText} />
          </Pressable>
          {/* While a chosen video is still opening, its edits are not known yet */}
          <Pressable
            disabled={isLoading || (!!postFile && !videoEdits)}
            onPress={addNewVideo}
            accessibilityRole="button"
            style={({ pressed }) => [
              Styles.action,
              Styles.actionRed,
              (pressed || (!!postFile && !videoEdits)) && Styles.pressed,
            ]}
          >
            {isLoading ? (
              <>
                <ActivityIndicator size="small" color={colors.white} />
                <Text text="Uploading" style={Styles.actionRedText} />
              </>
            ) : (
              <Text tx={"BusinessDevelopment.uploadButton"} style={Styles.actionRedText} />
            )}
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}
