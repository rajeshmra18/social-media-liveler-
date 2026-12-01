import React, { FC, useEffect, useState, useCallback, useMemo } from "react"
import { observer } from "mobx-react-lite"
import { ProfileTabStackScreenProps } from "../../../navigators"
import {
  Screen,
  Text,
  TopBar,
  SectionTitle,
} from "../../../components"
import { Styles } from "./Styles"
import { colors, spacing } from "../../../theme"
import { FlatList, View, Image, StyleSheet, Pressable } from "react-native"
import { useStores } from "../../../models"
import { getVersionDetails, Normalize, normalizeDimensions, SCALER } from "../../../utils"
import { List } from "react-native-paper"
import { translate } from "../../../i18n"
import Entypo from "@expo/vector-icons/Entypo"

interface HelpCenterScreenProps extends ProfileTabStackScreenProps<"HelpCenter"> {}

export const HelpCenterScreen: FC<HelpCenterScreenProps> = observer(function HelpCenterScreen(
  _props,
) {
  const { navigation } = _props

  const Version = getVersionDetails()

  return (
    <Screen
      preset="auto"
      contentContainerStyle={Styles.screenContentContainer}
      safeAreaEdges={[]}
      StatusBarProps={{ style: "light" }}
      fixedOnTop={<TopBar onBack={() => navigation.goBack()} />}
    >
      <View style={Styles.subContainer}>
        <SectionTitle title={translate("profilePage.helpCenter.title")} />
        {/* <Text style={Styles.text} tx={"dummy.long"} /> */}
        <List.AccordionGroup>
          <List.Accordion
            style={{ backgroundColor: colors.textDim3 }}
            left={() => (
              <Entypo style={{ marginLeft: 5 }} name="dot-single" size={40} color={colors.link} />
            )}
            title={translate("profilePage.helpCenter.help1.title")}
            titleStyle={Styles.textHeading}
            id="1"
          >
            <Text style={Styles.text} tx={"profilePage.helpCenter.help1.detail"} />
          </List.Accordion>
          <List.Accordion
            style={{ backgroundColor: colors.textDim3 }}
            left={() => (
              <Entypo style={{ marginLeft: 5 }} name="dot-single" size={40} color={colors.link} />
            )}
            title={translate("profilePage.helpCenter.help2.title")}
            titleStyle={Styles.textHeading}
            id="2"
          >
            <Text style={Styles.text} tx={"profilePage.helpCenter.help2.detail"} />
          </List.Accordion>
          <List.Accordion
            style={{ backgroundColor: colors.textDim3 }}
            left={() => (
              <Entypo style={{ marginLeft: 5 }} name="dot-single" size={40} color={colors.link} />
            )}
            title={translate("profilePage.helpCenter.help3.title")}
            titleStyle={Styles.textHeading}
            id="3"
          >
            <Text style={Styles.text} tx={"profilePage.helpCenter.help3.detail"} />
          </List.Accordion>
          <List.Accordion
            style={{ backgroundColor: colors.textDim3 }}
            left={() => (
              <Entypo style={{ marginLeft: 5 }} name="dot-single" size={40} color={colors.link} />
            )}
            title={translate("profilePage.helpCenter.help4.title")}
            titleStyle={Styles.textHeading}
            id="4"
          >
            <Text style={Styles.text} tx={"profilePage.helpCenter.help4.detail"} />
          </List.Accordion>
        </List.AccordionGroup>
      </View>
      <View style={Styles.versionContainer}>
        <Text style={Styles.optionText} text={Version} />
      </View>
    </Screen>
  )
})
