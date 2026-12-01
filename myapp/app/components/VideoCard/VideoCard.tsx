import { StyleSheet, View, ActivityIndicator, Pressable } from 'react-native'
import React, { useState } from 'react'
import FontAwesome from "@expo/vector-icons/FontAwesome"
import { colors, typography } from '../../theme'
import { Text } from '../Text'
import moment from "moment"
import { adsApi } from '../../api/api'
import { showToast } from '../../utils'
import { useStores } from '../../models'
import { toJS } from 'mobx'

/** One ad in the Business list: play icon, title, date and a Delete button, as a white card. */
export const VideoCard = (_props) => {

  const {
    ads: {
      getAd,
    }
  } = useStores()

  const { data, onClick, selectedId } = _props

  const date = moment(data.created_at).format("DD MMM YYYY | h:mm a")

  const [isLoading, setIsLoading] = useState<boolean>(false);

  const deleteAd = async () => {
    setIsLoading(true);
    const result = await adsApi.remove(data.id)
    showToast(result.ok ? "Ad deleted" : "Ad not deleted")
    getAd()
    setIsLoading(false);
  }

  const isSelected = !!selectedId && selectedId === data.id

  return (
    <View style={[Styles.container, isSelected && Styles.containerSelected]}>
      <Pressable
        style={Styles.subcontainer}
        onPress={() =>
          onClick(
            {
              id: toJS(data.id),
              title: toJS(data.title) || "",
              url: toJS(data.ad_link),
              status: toJS(data.status),
              width: toJS(data.width),
              height: toJS(data.height),
              created_at: toJS(data.created_at),
            }
          )
        }
      >
        <View style={Styles.iconWrap}>
          <FontAwesome name="play" size={14} color={colors.theme} style={Styles.playIcon} />
        </View>
        <View style={Styles.content}>
          <Text text={data.title || ""} style={Styles.title} numberOfLines={1} />
          <Text text={data.created_at ? `Posted ${date}` : ""} style={Styles.date} />
        </View>
      </Pressable>
      {isLoading ?
        <ActivityIndicator size={"small"} color={colors.theme} />
        :
        <Pressable
          style={({ pressed }) => [Styles.deleteButton, pressed && { opacity: 0.7 }]}
          onPress={deleteAd}
        >
          <Text text={"Delete"} style={Styles.deleteText} />
        </Pressable>}
    </View>
  )
}

const Styles = StyleSheet.create({
  container: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: colors.white,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#F0F0F0",
    padding: 12,
    marginBottom: 12,
    shadowColor: colors.black,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 2,
  },
  containerSelected: {
    borderColor: colors.theme,
    backgroundColor: colors.design.navHover,
  },
  subcontainer: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
  },
  iconWrap: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.design.cardPink,
    alignItems: "center",
    justifyContent: "center",
  },
  playIcon: {
    marginLeft: 2,
  },
  content: {
    flex: 1,
    paddingHorizontal: 12,
  },
  title: {
    fontFamily: typography.primary.semiBold,
    fontSize: 15,
    lineHeight: 21,
    color: colors.design.heading,
  },
  date: {
    fontSize: 12,
    lineHeight: 17,
    color: colors.design.cardLabel,
  },
  deleteButton: {
    backgroundColor: colors.design.cardPink,
    borderRadius: 16,
    paddingVertical: 8,
    paddingHorizontal: 14,
  },
  deleteText: {
    fontFamily: typography.primary.medium,
    fontSize: 13,
    color: colors.theme,
  },
})
