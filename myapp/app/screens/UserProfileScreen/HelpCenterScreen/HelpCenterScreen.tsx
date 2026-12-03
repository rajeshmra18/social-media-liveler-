import React, { FC } from "react"
import { observer } from "mobx-react-lite"
import { Linking, Pressable, View } from "react-native"
import { List } from "react-native-paper"
import FontAwesome from "@expo/vector-icons/FontAwesome"
import { ProfileTabStackScreenProps } from "../../../navigators"
import { Screen, Text, TopBar, SectionTitle } from "../../../components"
import { Styles } from "./Styles"
import { colors } from "../../../theme"
import { getVersionDetails } from "../../../utils"
import { translate } from "../../../i18n"
import { HELP_TOPICS, SUPPORT_EMAIL } from "../infoContent"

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
        <Text style={Styles.intro} text="Answers to common questions. Tap a question to open it." />

        {/* One group for the whole page, so opening a question closes the one opened before */}
        <List.AccordionGroup>
          {HELP_TOPICS.map((topic) => (
            <View key={topic.title} style={Styles.topic}>
              <View style={Styles.topicHeader}>
                <View style={Styles.topicIcon}>
                  <FontAwesome name={topic.icon} size={15} color={colors.theme} />
                </View>
                <Text style={Styles.topicTitle} text={topic.title} />
              </View>
              <View style={Styles.card}>
                {topic.questions.map((item, index) => (
                  <View key={item.q} style={index > 0 ? Styles.questionDivider : undefined}>
                    <List.Accordion
                      id={`${topic.title}:${item.q}`}
                      title={item.q}
                      titleNumberOfLines={3}
                      titleStyle={Styles.questionTitle}
                      style={Styles.question}
                      rippleColor={colors.lineSeperator}
                    >
                      <Text style={Styles.answer} text={item.a} />
                    </List.Accordion>
                  </View>
                ))}
              </View>
            </View>
          ))}
        </List.AccordionGroup>

        {!!SUPPORT_EMAIL && (
          <View style={Styles.contactCard}>
            <Text style={Styles.contactTitle} text="Still need help?" />
            <Text style={Styles.contactText} text={`Write to us at ${SUPPORT_EMAIL} and we will get back to you.`} />
            <Pressable
              style={Styles.contactButton}
              accessibilityRole="button"
              onPress={() => Linking.openURL(`mailto:${SUPPORT_EMAIL}`).catch(() => {})}
            >
              <Text style={Styles.contactButtonText} text="Email support" />
            </Pressable>
          </View>
        )}
      </View>
      <View style={Styles.versionContainer}>
        <Text style={Styles.optionText} text={Version} />
      </View>
    </Screen>
  )
})
