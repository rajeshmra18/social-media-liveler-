import { Text } from "../Text"
import * as React from "react"
import { FlatList, TouchableOpacity, View } from "react-native"
import { colors } from "../../theme"
import styles from "./styles"
import { TabsProps } from "./tabs-props"
import { useCallback } from "react"

export const Tabs = (props: TabsProps) => {
  const {
    selectedTab,
    onPress,
    data,
    containerStyle,
    fontStyle,
    flatlistStyle,
    wrapperStyle,
    testID = "tab",
  } = props

  const renderTabs = ({ item }) => (
    <TouchableOpacity
      onPress={() => onPress(item.value)}
      style={[
        styles.tabContainer,
        {
          borderBottomColor: selectedTab === item.value ? colors.theme : colors.lineSeperator,
        },
        containerStyle,
      ]}
      testID={`${testID}-item`}
    >
      <Text
        style={[
          styles.tabTitle,
          fontStyle,
          { color: selectedTab === item.value ? colors.text : colors.textDim }
        ]}
        tx={item.title}
      />
      <Text
        style={[
          styles.tabTitle,
          fontStyle,
          { color: selectedTab === item.value ? colors.text : colors.textDim }
        ]}
        text={` (${item.count})`}
      />
    </TouchableOpacity>
  )

  return (
    <View style={[styles.tabs, wrapperStyle, { borderBottomColor: colors.lineSeperator }]}>
      <FlatList
        data={data}
        style={flatlistStyle}
        horizontal
        showsHorizontalScrollIndicator={false}
        showsVerticalScrollIndicator={false}
        extraData={data}
        keyExtractor={(item, i) => i.toString()}
        renderItem={renderTabs}
        testID={testID}
      />
    </View>
  )
}
