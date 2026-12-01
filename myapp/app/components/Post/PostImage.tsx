import React, { memo, useState } from "react"
import { Pressable, ViewStyle } from "react-native"
import { Image } from "expo-image"
import { colors } from "../../theme"
import { ImageViewer } from "./ImageViewer"
import { useDoubleTap } from "./HeartBurst"

export interface PostImageProps {
  uri: string
  /** Small picture of the same photo, shown while this one loads */
  thumbnail?: string
  /** Called on a double tap (to like the post) */
  onDoubleTap?: () => void
}

/**
 * The photo of a post. It is kept in memory and on disk, so scrolling back to it shows it at once
 * instead of loading it again. The first time, the small picture shows (blurred into place) while the
 * full one loads. Tapping it opens it full screen, where it can be zoomed; that screen exists only
 * while it is open. A double tap likes the post instead.
 */
export const PostImage = memo(function PostImage({ uri, thumbnail, onDoubleTap }: PostImageProps) {
  const [isOpen, setIsOpen] = useState(false)
  const onPress = useDoubleTap(() => setIsOpen(true), () => onDoubleTap?.())

  return (
    <>
      <Pressable style={$fill} onPress={onPress} accessibilityLabel="Open photo">
        <Image
          source={{ uri }}
          placeholder={thumbnail ? { uri: thumbnail } : undefined}
          placeholderContentFit="cover"
          style={$image}
          contentFit="cover"
          transition={150}
          cachePolicy="memory-disk"
          recyclingKey={uri}
        />
      </Pressable>
      {isOpen && <ImageViewer uri={uri} thumbnail={thumbnail} onClose={() => setIsOpen(false)} />}
    </>
  )
})

const $fill: ViewStyle = { width: "100%", height: "100%" }

const $image = { width: "100%", height: "100%", backgroundColor: colors.design.cardPink } as const
