import React, { useEffect, useRef, useState } from "react"
import {
  Platform,
  StyleProp,
  TextStyle,
  TouchableOpacity,
  View,
  ViewStyle,
} from "react-native"
import { isRTL, translate } from "../i18n"
import { colors, spacing, typography } from "../theme"
import { Text, TextProps } from "./Text"
import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker'
import Modal from "react-native-modal"
import moment from "moment"
import { TextField } from "./TextField"

export interface DatePickerFieldProps {
  /**
   * A style modifier for different input states.
   */
  status?: "error"
  /**
   * The label text to display if not using `labelTx`.
   */
  label?: TextProps["text"]
  /**
   * Label text which is looked up via i18n.
   */
  labelTx?: TextProps["tx"]
  /**
   * Optional label options to pass to i18n. Useful for interpolation
   * as well as explicitly setting locale or translation fallbacks.
   */
  labelTxOptions?: TextProps["txOptions"]
  /**
   * Pass any additional props directly to the label Text component.
   */
  LabelTextProps?: TextProps
  /**
   * The helper text to display if not using `helperTx`.
   */
  helper?: TextProps["text"]
  /**
   * Helper text which is looked up via i18n.
   */
  helperTx?: TextProps["tx"]
  /**
   * Optional helper options to pass to i18n. Useful for interpolation
   * as well as explicitly setting locale or translation fallbacks.
   */
  helperTxOptions?: TextProps["txOptions"]
  /**
   * Pass any additional props directly to the helper Text component.
   */
  HelperTextProps?: TextProps
  /**
   * The placeholder text to display if not using `placeholderTx`.
   */
  placeholder?: TextProps["text"]
  /**
   * Placeholder text which is looked up via i18n.
   */
  placeholderTx?: TextProps["tx"]
  /**
   * Optional placeholder options to pass to i18n. Useful for interpolation
   * as well as explicitly setting locale or translation fallbacks.
   */
  placeholderTxOptions?: TextProps["txOptions"]

  onChangeDate?: (value: string) => void
  /**
   * Optional input style override.
   */
  style?: StyleProp<TextStyle>
  /**
   * Style overrides for the container
   */
  containerStyle?: StyleProp<ViewStyle>
  /**
   * Style overrides for the input wrapper
   */
  inputWrapperStyle?: StyleProp<ViewStyle>
  /**
   * Shown at the left end of the field, like a calendar icon.
   */
  LeftAccessory?: React.ReactNode
  /**
   * Shown at the right end of the field, like a calendar icon.
   */
  RightAccessory?: React.ReactNode
  /**
   * Color of the placeholder text.
   */
  placeholderTextColor?: string
  /**
   * Latest date that can be picked, e.g. today for a date of birth.
   */
  maximumDate?: Date
  /**
   * A date already chosen, as "DD-MM-YYYY", e.g. the saved birthday on the edit-profile screen.
   */
  value?: string
}

/**
 * A component that allows for the entering and editing of text.
 *
 * - [Documentation and Examples](https://github.com/infinitered/ignite/blob/master/docs/Components-TextField.md)
 */
export const DatePickerField = function DatePickerField(props: DatePickerFieldProps) {
  const {
    labelTx,
    label,
    labelTxOptions,
    placeholderTx,
    placeholder,
    placeholderTxOptions,
    helper,
    helperTx,
    helperTxOptions,
    status,
    HelperTextProps,
    LabelTextProps,
    style: $inputStyleOverride,
    containerStyle: $containerStyleOverride,
    inputWrapperStyle: $inputWrapperStyleOverride,
    onChangeDate,
    LeftAccessory,
    RightAccessory,
    placeholderTextColor = colors.placeHolder,
    maximumDate,
    value,
  } = props

  const [date, setDate] = useState(new Date())
  const [open, setOpen] = useState(false)
  const [dateValue, setDateValue] = useState("")

  // A saved date can arrive after the field is drawn
  useEffect(() => {
    const given = value ? moment(value, "DD-MM-YYYY", true) : null
    if (!given?.isValid()) return
    setDateValue(value as string)
    setDate(given.toDate())
  }, [value])

  const placeholderContent = placeholderTx
    ? translate(placeholderTx, placeholderTxOptions)
    : placeholder

  const $containerStyles = [$containerStyleOverride]

  const $labelStyles = [$labelStyle, LabelTextProps?.style]

  const $inputWrapperStyles = [
    $inputWrapperStyle,
    status === "error" && { borderColor: colors.error },
    $inputWrapperStyleOverride,
  ]

  const $inputStyles = [
    $inputStyle,
    !dateValue && { color: placeholderTextColor },
    isRTL && { textAlign: "right" as TextStyle["textAlign"] },
    $inputStyleOverride,
  ]

  const $helperStyles = [
    $helperStyle,
    status === "error" && { color: colors.error },
    HelperTextProps?.style,
  ]


  const onConfirm = (date: Date) => {
    const dateValue = moment(date).format("DD-MM-YYYY")
    setDateValue(dateValue);
    onChangeDate?.(dateValue);
    setOpen(false);
    setDate(date);
  }

  const onPickerValueChange = (_event: unknown, selectedDate: Date) => onConfirm(selectedDate)

  const onPickerDismiss = () => setOpen(false)

  const openPicker = () => {
    // Android shows its own date dialog; iOS shows the calendar in a modal
    if (Platform.OS === "android") {
      DateTimePickerAndroid.open({
        value: date,
        mode: "date",
        maximumDate,
        onValueChange: onPickerValueChange,
        onDismiss: onPickerDismiss,
      })
    } else {
      setOpen(true)
    }
  }

  return (
    <>
      {Platform.OS === "ios" && (
        <Modal isVisible={open} onBackdropPress={() => setOpen(false)}>
          <View style={$iosPickerContainer}>
            <DateTimePicker
              value={date}
              mode={"date"}
              display={"inline"}
              maximumDate={maximumDate}
              onValueChange={onPickerValueChange}
              onDismiss={onPickerDismiss}
            />
          </View>
        </Modal>
      )}
      <TouchableOpacity
        activeOpacity={1}
        style={$containerStyles}
        onPress={openPicker}
      >
        {!!(label || labelTx) && (
          <Text
            preset="formLabel"
            text={label}
            tx={labelTx}
            txOptions={labelTxOptions}
            {...LabelTextProps}
            style={$labelStyles}
          />
        )}

        <View style={$inputWrapperStyles}>
          {LeftAccessory}
          <Text
            text={dateValue || placeholderContent}
            style={$inputStyles}
          />
          {RightAccessory}
          {Platform.OS === "web" &&
            // Browsers have their own date picker; lay an invisible one over the field
            React.createElement("input", {
              type: "date",
              max: maximumDate ? moment(maximumDate).format("YYYY-MM-DD") : undefined,
              onChange: (event: any) => {
                const picked = moment(event.target.value, "YYYY-MM-DD", true)
                if (picked.isValid()) onConfirm(picked.toDate())
              },
              style: { position: "absolute", top: 0, left: 0, width: "100%", height: "100%", opacity: 0, cursor: "pointer" },
            })}
        </View>

        {!!(helper || helperTx) && (
          <Text
            preset="formHelper"
            text={helper}
            tx={helperTx}
            txOptions={helperTxOptions}
            {...HelperTextProps}
            style={$helperStyles}
          />
        )}
      </TouchableOpacity>
    </>
  )
}

const $labelStyle: TextStyle = {
  fontSize: 14,
  marginBottom: spacing.tiny,
}

const $inputWrapperStyle: ViewStyle = {
  flexDirection: "row",
  alignItems: "flex-start",
  borderWidth: 1,
  borderRadius: 4,
  backgroundColor: colors.palette.neutral200,
  borderColor: colors.palette.neutral400,
  overflow: "hidden",
}

const $inputStyle: TextStyle = {
  flex: 1,
  alignSelf: "stretch",
  fontFamily: typography.primary.normal,
  color: colors.text,
  fontSize: 14,
  height: 24,
  paddingVertical: 0,
  paddingHorizontal: 0,
  marginVertical: spacing.extraSmall,
  marginHorizontal: spacing.small,
}

const $helperStyle: TextStyle = {
  marginTop: spacing.extraSmall,
}

const $iosPickerContainer: ViewStyle = {
  backgroundColor: colors.palette.neutral100,
  borderRadius: 20,
}
