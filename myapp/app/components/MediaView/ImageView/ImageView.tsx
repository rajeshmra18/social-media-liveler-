import * as React from "react"
import { Image, ImageSourcePropType, ImageStyle, Pressable, StyleProp, TextStyle, TouchableHighlight, useWindowDimensions, View, ViewStyle } from "react-native"
import { observer } from "mobx-react-lite"
import { colors, spacing, typography } from "../../../theme"
import { AutoImage } from "../../AutoImage"
import { useEffect, useRef, useState } from "react"
import { Icon } from "../../Icon"
import Modal from "react-native-modal";
import { ImageZoomView } from "../../ImageZoomView/ImageZoomView"

export interface ImageViewProps {
  /**
   * Data.
   */
  source: ImageSourcePropType
  /**
   * An optional style override useful for padding & margin.
   */
  style?: StyleProp<ViewStyle>
}

/**
 * ImageView component
 */
export const ImageView = observer(function (_props: ImageViewProps) {
  const { source, style } = _props
  const $styles = [$container, style]

  const [modalVisible, setModalVisible] = useState<boolean>(false)

  const [loaded, setLoaded] = useState<boolean>(false);
  const imageRef = useRef(null);

  const onLoad = () => setLoaded(true);

  useEffect(() => {
    return () => setModalVisible(false)
  }, [])

  return (
    <>
      <Modal
        isVisible={modalVisible}
        backdropOpacity={0.9}
        animationIn={"zoomIn"}
        animationOut={"zoomOut"}
        animationInTiming={600}
        animationOutTiming={600}
        backdropTransitionInTiming={600}
        backdropTransitionOutTiming={600}
        style={{ margin: 0 }}
        onBackdropPress={() => setModalVisible(false)}
      >
        <ImageZoomView
          // style={postImage}
          source={source}
          resizeMode={"contain"}
        />
        {/* <AutoImage
          style={postImage}
          source={source}
          resizeMode={"contain"}
        /> */}
        <Icon
          icon={"x"}
          size={25}
          color={colors.white}
          containerStyle={{ position: "absolute", top: 0, right: 0 }}
          onPress={() => setModalVisible(false)}
        />
      </Modal>
      <Pressable
        style={{ flex: 1, opacity: loaded ? 1 : 0 }}
        onPress={() => setModalVisible(true)}
      >
        <Image
          ref={imageRef}
          style={postImage}
          source={source}
          onLoad={onLoad}
        />
      </Pressable>
    </>
  )
})

const $container: ViewStyle = {
  justifyContent: "center",
}

const postImage: ImageStyle = {
  height: "100%",
  width: "100%",
  alignSelf: "center",
}
