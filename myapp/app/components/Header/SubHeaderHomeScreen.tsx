import React, { useEffect, useState } from "react"
import {
  ImageStyle,
  Pressable,
  TextStyle,
  View,
  ViewStyle,
} from "react-native"
import { colors, spacing } from "../../theme"
import { Header, AutoImage, Button, Text, Icon } from ".."
import { Normalize, normalizeDimensions, SCALER } from "../../utils"
import { useStores } from "../../models"

export interface SubHeaderHomeScreenProps {
  setIsVisible: React.Dispatch<React.SetStateAction<boolean>>
}

export const SubHeaderHomeScreen = (props: SubHeaderHomeScreenProps) => {

  const {
    setIsVisible
  } = props

  const {
    userProfile: {
      balance
    }
  } = useStores();

  return (
    <Header
      LeftActionComponent={
        <View style={$totalRewards} >
          <Text style={$totalRewardsValue} >
            {`$${balance}`}
          </Text>
          <Text style={$totalRewardsText} >Total rewards</Text>
        </View>
      }
      RightActionComponent={
        <Button
          style={$newPostButton}
          textStyle={$newPostButtonText}
          preset={"default"}
          LeftAccessory={() => <Icon size={25} style={{ marginLeft: 7 }} icon={"addNew"} />}
          text={"New Post"}
          onPress={() => setIsVisible((prev) => !prev)}
        />
      }
      backgroundColor={colors.white}
      containerStyle={$container}
      safeAreaEdges={[]}
    />
  );
}

const $container: ViewStyle = {
  minHeight: normalizeDimensions(40),
  maxHeight: normalizeDimensions(45),
  borderColor: colors.theme,
  borderBottomWidth: 1,
  borderStyle: "dotted"
}

const $totalRewards: ViewStyle = {
  marginHorizontal: spacing.small,
  marginVertical: 10,
}

const $totalRewardsValue: TextStyle = {
  textAlign: "center",
  fontSize: Normalize(20),
  lineHeight: Normalize(25),
  fontWeight: '400',
  letterSpacing: 0.015,
  fontFamily: 'Secular One',
  color: colors.theme,
}

const $totalRewardsText: TextStyle = {
  textAlign: "center",
  fontSize: Normalize(10),
  lineHeight: Normalize(14),
  fontWeight: '400',
  letterSpacing: 0.015,
  fontFamily: 'Noto Sans',
  color: colors.placeHolder,
}

const $newPostButton: ViewStyle = {
  minHeight: normalizeDimensions(20),
  maxHeight: normalizeDimensions(30),
  minWidth: normalizeDimensions(98),
  maxWidth: normalizeDimensions(120),
  borderRadius: 25,
  backgroundColor: colors.white,
  borderColor: colors.theme,
  paddingVertical: spacing.micro,
  marginVertical: spacing.micro,
  paddingHorizontal: spacing.micro,
  marginHorizontal: spacing.micro,
}

const $newPostButtonText: TextStyle = {
  fontSize: Normalize(10),
  lineHeight: Normalize(13.62),
  fontWeight: '400',
  fontFamily: 'Noto Sans',
  marginLeft: spacing.small,
  marginRight: 7,
  marginVertical: 4,
  color: colors.text,
}