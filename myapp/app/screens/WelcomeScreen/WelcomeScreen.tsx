import { observer } from "mobx-react-lite"
import React, { FC } from "react"
import {View, Image } from "react-native"
import { Button, Screen, Text } from "../../components"
import { useStores } from "../../models"
import { AuthStackScreenProps } from "../../navigators"
import { Styles } from "./Styles"

const Liveler = require("../../../assets/images_/Liveler.png")
const Welcome = require("../../../assets/images_/Welcome.png")
const Arrow = require("../../../assets/icons_/Arrow.png")

interface WelcomeScreenProps extends AuthStackScreenProps<"Welcome"> {}

export const WelcomeScreen: FC<WelcomeScreenProps> = (_props) => {

  const { navigation } = _props;

  return (
    <Screen
      preset="auto"
      contentContainerStyle={Styles.screenContentContainer}
      safeAreaEdges={["top", "bottom"]}
    >
      <Image style={Styles.logo} source={Liveler} resizeMode="contain" />
      <Text tx={"welcomeScreen.title"} style={Styles.title} size={"xxxl"} />
      <Image style={Styles.welcome} source={Welcome} resizeMode="contain" />
      <Text tx={"welcomeScreen.subTitle"} style={Styles.subTitle} size={"xl"} />
      <Text tx={"welcomeScreen.text"} style={Styles.text} size={"lg"} />
      <Button
        tx={"welcomeScreen.getStarted"}
        style={Styles.button}
        preset="reversed"
        RightAccessory={() => {
          return <Image style={Styles.arrow} source={Arrow} resizeMode="contain" />
        }}
        onPress={()=> navigation.navigate("Register") }
      />
      <View style={Styles.signIn}>
        <Text tx={"welcomeScreen.signInText1"} style={Styles.signInText1} size={"xs"} />
        <Text tx={"welcomeScreen.signInText2"} style={Styles.signInText2} size={"xs"}
          onPress={()=> navigation.navigate("Login") }
        />
      </View>
    </Screen>
  )
}
