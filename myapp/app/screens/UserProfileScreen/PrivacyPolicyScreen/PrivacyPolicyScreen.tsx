import React, { FC } from "react"
import { observer } from "mobx-react-lite"
import { View } from "react-native"
import { ProfileTabStackScreenProps } from "../../../navigators"
import { Screen, Text, TopBar, SectionTitle } from "../../../components"
import { Styles } from "./Styles"
import { getVersionDetails } from "../../../utils"
import { translate } from "../../../i18n"
import { PRIVACY_INTRO, PRIVACY_LAST_UPDATED, PRIVACY_SECTIONS } from "../infoContent"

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
          <Text style={Styles.updated} text={`Last updated ${PRIVACY_LAST_UPDATED}`} />
          <Text style={Styles.intro} text={PRIVACY_INTRO} />

          {PRIVACY_SECTIONS.map((section, index) => (
            <View key={section.title} style={Styles.section}>
              <Text style={Styles.sectionHeading} text={`${index + 1}. ${section.title}`} />
              {section.bullets?.map((bullet) => (
                <View key={bullet} style={Styles.bulletRow}>
                  <View style={Styles.bulletDot} />
                  <Text style={Styles.bulletText} text={bullet} />
                </View>
              ))}
              {section.paragraphs?.map((paragraph) => (
                <Text key={paragraph} style={Styles.paragraph} text={paragraph} />
              ))}
            </View>
          ))}
        </View>
        <View style={Styles.versionContainer}>
          <Text style={Styles.optionText} text={Version} />
        </View>
      </Screen>
    )
  },
)
