import * as React from "react"
import { useState } from "react";
import { Image, Dimensions, ImageStyle, PixelRatio, Pressable, StyleProp, ViewStyle } from "react-native"
import { designMediaPlay } from "../../../../assets/design";
import { colors } from "../../../theme";
import { normalizeDimensions } from "../../../utils";
import { VideoPlayer } from "../../VideoPlayer/VideoPlayer";


export interface VideoViewProps {
  /**
   * Data.
   */
  source: { uri?: string | undefined, headers?: { [key: string]: string } | undefined, type?: string | undefined } | number;
  /**
   * An optional style override useful for padding & margin.
   */
  style?: StyleProp<ViewStyle>
}

/**
 * VideoView component
 */
export const VideoView = ({ filename }: any) => {
  const [initialLoad, setInitialLoad] = useState(true)
  return initialLoad ?
  <Pressable
    style={postVideo}
    onPress={() => setInitialLoad(false)}
  >
      {/* Centered play button from the design (images/media_play.png) */}
      <Image
        source={designMediaPlay}
        style={{ width: 48, height: 48 }}
      />
  </ Pressable>
  : <VideoPlayer source={{ uri: filename}} />
}

const postVideo: ImageStyle = {
  height: "100%",
  width: "100%",
  backgroundColor: colors.black,
  justifyContent: 'center',
  alignSelf: 'center',
  alignItems: 'center',
}