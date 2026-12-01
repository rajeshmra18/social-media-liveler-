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
import { toJS } from "mobx"
import { translate } from "../../../i18n"

interface PrivacyPolicyScreenProps extends ProfileTabStackScreenProps<"PrivacyPolicy"> {}

export const PrivacyPolicyScreen: FC<PrivacyPolicyScreenProps> = observer(
  function PrivacyPolicyScreen(_props) {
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
          <SectionTitle title={translate("profilePage.privacyPolicy")} />
          <Text style={Styles.text} tx={"dummy.long"} />
        </View>
        <View style={Styles.versionContainer}>
          <Text style={Styles.optionText} text={Version} />
        </View>
      </Screen>
    )
  },
)
