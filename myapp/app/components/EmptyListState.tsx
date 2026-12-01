import React from "react"
import { Image, ImageProps, ImageStyle, StyleProp, TextStyle, View, ViewStyle } from "react-native"
import { translate } from "../i18n"
import { colors, spacing, typography } from "../theme"
import { normalizeDimensions } from "../utils"
import { Text, TextProps } from "./Text"

interface EmptyListStateProps {
  /**
   * An optional prop that specifies the text/image set to use for the empty state.
   */
  preset?: keyof typeof EmptyStatePresets
  /**
   * Style override for the container.
   */
  style?: StyleProp<ViewStyle>
  /**
   * An Image source to be displayed above the heading.
   */
  imageSource?: ImageProps["source"]
  /**
   * Style overrides for image.
   */
  imageStyle?: StyleProp<ImageStyle>
  /**
   * Pass any additional props directly to the Image component.
   */
  ImageProps?: Omit<ImageProps, "source">
  /**
   * The content text to display if not using `contentTx`.
   */
  content?: TextProps["text"]
  /**
   * Content text which is looked up via i18n.
   */
  contentTx?: TextProps["tx"]
  /**
   * Optional content options to pass to i18n. Useful for interpolation
   * as well as explicitly setting locale or translation fallbacks.
   */
  contentTxOptions?: TextProps["txOptions"]
  /**
   * Style overrides for content text.
   */
  contentStyle?: StyleProp<TextStyle>
  /**
   * Pass any additional props directly to the content Text component.
   */
  ContentTextProps?: TextProps
}

const EmptyStatePresets = {
  post: {
    imageSource: null,
    content: translate("emptyStateComponent.post"),
  },
} as const

export function EmptyListState(props: EmptyListStateProps) {
  const preset = props.preset && EmptyStatePresets[props.preset] ? EmptyStatePresets[props.preset] : undefined

  const {
    content = preset?.content,
    contentTx,
    contentTxOptions,
    imageSource = preset?.imageSource,
    style: $containerStyleOverride,
    contentStyle: $contentStyleOverride,
    imageStyle: $imageStyleOverride,
    ContentTextProps,
    ImageProps,
  } = props

  const isImagePresent = !!imageSource
  const isContentPresent = !!(content || contentTx)

  const $containerStyles = [$containerStyleOverride]
  const $imageStyles = [
    $image,
    isContentPresent && { marginBottom: spacing.micro },
    $imageStyleOverride,
    ImageProps?.style,
  ]
  const $contentStyles = [
    $content,
    isImagePresent && { marginTop: spacing.micro },
    $contentStyleOverride,
    ContentTextProps?.style,
  ]

  return (
    <View style={[$container, $containerStyles]}>
      <View style={$imageCircle}>
        <Image
          source={imageSource ?? undefined}
          {...ImageProps}
          style={$imageStyles}
        />
      </View>

      {isContentPresent && (
        <Text
          text={content}
          tx={contentTx}
          txOptions={contentTxOptions}
          {...ContentTextProps}
          style={$contentStyles}
        />
      )}
    </View>
  )
}
const $container: ViewStyle = { flex: 1, alignItems: "center", justifyContent: "center" }
const $image: ImageStyle = { alignSelf: "center", height: 44, width: 44 }
const $imageCircle: ViewStyle = {
  width: 96,
  height: 96,
  borderRadius: 48,
  backgroundColor: colors.design.cardPink,
  alignItems: "center",
  justifyContent: "center",
  marginBottom: 12,
}
const $content: TextStyle = {
  fontFamily: typography.primary.medium,
  fontSize: 16,
  color: colors.design.heading,
  textAlign: "center",
  paddingHorizontal: spacing.large,
}
