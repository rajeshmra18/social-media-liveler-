import React, { useEffect, useState } from "react"
import {
  ImageStyle,
  Pressable,
  StyleProp,
  ViewStyle,
} from "react-native"
import { colors, spacing } from "../../theme"
import { Header } from "./Header"
import { AutoImage } from "../AutoImage"
import { normalizeDimensions, SCALER } from "../../utils"
import { useStores } from "../../models"
import { Avatar, Divider, Menu } from "react-native-paper"
import { Button } from "../Button"
import { Logo } from "../../../assets/images_"

const Bell = require("../../../assets/icons_/Bell.png")

export interface MainHeaderProps {
  navigation: any
  containerStyle?: StyleProp<ViewStyle>
}

export const MainHeader = (props: MainHeaderProps) => {

  const { navigation, containerStyle } = props;

  const {
    auth: {
      logout
    },
    userProfile: {
      profile
    }
  } = useStores();

  const [visible, setVisible] = useState(false);

  return (
    <Header
      LeftActionComponent={
        <AutoImage
          style={$Logo}
          source={Logo}
          resizeMode="contain"
        />
      }
      RightActionComponent={
        <AutoImage
          style={$Notification}
          source={Bell}
          resizeMode="contain"
        />
      }
      RightActionComponent2={
        <Menu
          visible={visible}
          onDismiss={() => setVisible(false)}
          anchor={<Pressable onPress={() => setVisible(true)}>
            <AutoImage
              style={$User}
              source={profile?.profile_picture ? { uri: profile?.profile_picture } : require('./pic.jpg')}
              resizeMode="contain"
            />
          </Pressable>}>
          <Menu.Item onPress={logout} title="Logout" />
        </Menu>
      }
      backgroundColor={colors.background}
      containerStyle={[$container, containerStyle]}
      safeAreaEdges={[]}
    />
  );
}

const $container: ViewStyle = {
  minHeight: normalizeDimensions(40),
  maxHeight: normalizeDimensions(40),
  borderColor: colors.theme,
  backgroundColor: colors.theme,
  borderTopWidth: 0.5,
  borderBottomWidth: 0.5,
}

const $Logo: ImageStyle = {
  height: normalizeDimensions(80),
  width: normalizeDimensions(80),
  // margin: spacing.tiny,
  alignSelf: "center",
}

const $User: ImageStyle = {
  height: normalizeDimensions(30),
  width: normalizeDimensions(30),
  borderRadius: 25,
  margin: spacing.small,
  marginLeft: spacing.micro,
  alignSelf: "center",
}

const $Notification: ImageStyle = {
  height: normalizeDimensions(27),
  width: normalizeDimensions(27),
  margin: spacing.small,
  alignSelf: "center",
}
