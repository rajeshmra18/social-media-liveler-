import React, { useMemo, useState } from "react"
import {
  FlatList,
  Pressable,
  StyleProp,
  TextInput,
  TextStyle,
  View,
  ViewStyle,
} from "react-native"
import Modal from "react-native-modal"
import FontAwesome from "@expo/vector-icons/FontAwesome"
import { colors, typography } from "../../theme"
import { useWideDialog } from "../../utils/webLayout"
import { COUNTRIES, Country, findCountry } from "../../utils/countries"
import { Text } from "../Text"

export interface CountryPickerProps {
  /** ISO code of the selected country, e.g. "IN" */
  value: string
  onChange: (code: string) => void
  style?: StyleProp<ViewStyle>
}

/**
 * Flag and calling code button ("🇮🇳 +91") that opens a searchable list of countries.
 */
export function CountryPicker(props: CountryPickerProps) {
  const dialog = useWideDialog()
  const { value, onChange, style } = props
  const [isOpen, setIsOpen] = useState(false)
  const [search, setSearch] = useState("")

  const selected = findCountry(value)

  const countries = useMemo(() => {
    const query = search.trim().toLowerCase().replace(/^\+/, "")
    if (!query) return COUNTRIES
    return COUNTRIES.filter(
      (country) =>
        country.name.toLowerCase().includes(query) ||
        country.code.toLowerCase() === query ||
        country.dialCode.slice(1).startsWith(query),
    )
  }, [search])

  const close = () => {
    setIsOpen(false)
    setSearch("")
  }

  const choose = (country: Country) => {
    onChange(country.code)
    close()
  }

  return (
    <>
      <Pressable
        style={[$button, style]}
        onPress={() => setIsOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={`Country ${selected.name}, calling code ${selected.dialCode}`}
      >
        <Text text={selected.flag} style={$flag} />
        <Text text={selected.dialCode} style={$dialCode} />
        <FontAwesome name="caret-down" size={14} color={colors.design.msgMuted} />
      </Pressable>

      <Modal
        isVisible={isOpen}
        onBackdropPress={close}
        onBackButtonPress={close}
        style={[$modal, dialog.frame]}
        avoidKeyboard
      >
        <View style={[$sheet, dialog.centered]}>
          <View style={$header}>
            <Text text="Select country" style={$title} />
            <FontAwesome name="times" size={18} color={colors.design.msgMuted} onPress={close} />
          </View>
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Search country or code"
            placeholderTextColor={colors.design.inputText}
            style={$search}
            autoCorrect={false}
          />
          <FlatList
            data={countries}
            keyExtractor={(country) => country.code}
            keyboardShouldPersistTaps="handled"
            initialNumToRender={20}
            ListEmptyComponent={<Text text="No country found" style={$empty} />}
            renderItem={({ item }) => (
              <Pressable
                style={[$row, item.code === selected.code && $rowSelected]}
                onPress={() => choose(item)}
              >
                <Text text={item.flag} style={$flag} />
                <Text text={item.name} style={$countryName} numberOfLines={1} />
                <Text text={item.dialCode} style={$countryDialCode} />
              </Pressable>
            )}
          />
        </View>
      </Modal>
    </>
  )
}

const $button: ViewStyle = {
  flexDirection: "row",
  alignItems: "center",
  minHeight: 48,
  paddingHorizontal: 12,
  borderWidth: 1,
  borderRadius: 14,
  backgroundColor: colors.white,
  borderColor: colors.design.inputBorder,
}

const $flag: TextStyle = {
  fontSize: 20,
  marginRight: 8,
}

const $dialCode: TextStyle = {
  fontSize: 16,
  marginRight: 6,
  color: colors.design.heading,
}

const $modal: ViewStyle = {
  justifyContent: "flex-end",
  margin: 0,
}

const $sheet: ViewStyle = {
  backgroundColor: colors.white,
  borderTopLeftRadius: 24,
  borderTopRightRadius: 24,
  height: "75%",
  paddingTop: 16,
}

const $header: ViewStyle = {
  flexDirection: "row",
  justifyContent: "space-between",
  alignItems: "center",
  paddingHorizontal: 20,
  marginBottom: 12,
}

const $title: TextStyle = {
  fontSize: 18,
  color: colors.theme,
  fontFamily: typography.primary.medium,
}

const $search: TextStyle = {
  marginHorizontal: 20,
  marginBottom: 8,
  paddingVertical: 10,
  paddingHorizontal: 16,
  borderRadius: 24,
  backgroundColor: "#F4F4F6",
  fontSize: 16,
  fontFamily: typography.primary.normal,
  color: colors.design.heading,
}

const $row: ViewStyle = {
  flexDirection: "row",
  alignItems: "center",
  paddingVertical: 12,
  paddingHorizontal: 20,
}

const $rowSelected: ViewStyle = {
  backgroundColor: colors.design.navHover,
}

const $countryName: TextStyle = {
  flex: 1,
  fontSize: 16,
  color: colors.design.heading,
}

const $countryDialCode: TextStyle = {
  fontSize: 16,
  color: colors.design.msgMuted,
  marginLeft: 12,
}

const $empty: TextStyle = {
  textAlign: "center",
  color: colors.design.msgMuted,
  marginTop: 30,
}
