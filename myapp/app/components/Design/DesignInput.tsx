import React, { forwardRef, useState } from "react"
import { Pressable, TextInput, TextInputProps, TextStyle, View, ViewStyle, StyleProp, TextInputInstance } from "react-native"
import FontAwesome from "@expo/vector-icons/FontAwesome"
import { colors, typography } from "../../theme"
import { Text } from "../Text"

export interface DesignInputProps extends TextInputProps {
  /**
   * Error text shown under the line.
   */
  error?: string
  containerStyle?: StyleProp<ViewStyle>
  /**
   * Shown above the box.
   */
  label?: string
  /**
   * Icon at the left end of the box. It turns red while the box is being typed in.
   */
  icon?: keyof typeof FontAwesome.glyphMap
  /**
   * Shown at the right end of the line, like the calendar icon on Birthday.
   */
  RightAccessory?: React.ReactNode
}

/**
 * Rounded input box used by the login, register and forgot password forms.
 * A password field (secureTextEntry) gets an eye button that shows or hides the password.
 */
export const DesignInput = forwardRef<TextInputInstance, DesignInputProps>(function DesignInput(props, ref) {
  const { error, containerStyle, label, icon, RightAccessory, style, onFocus, onBlur, ...rest } = props
  const [isFocused, setIsFocused] = useState(false)
  const [isPasswordHidden, setIsPasswordHidden] = useState(true)
  const isPassword = !!rest.secureTextEntry

  return (
    <View style={containerStyle}>
      {!!label && <Text text={label} style={$label} />}
      <View
        style={[
          $line,
          isFocused && { borderColor: colors.theme },
          !!error && { borderColor: colors.error },
        ]}
      >
        {!!icon && (
          <FontAwesome
            name={icon}
            size={15}
            color={isFocused ? colors.theme : colors.design.msgMuted}
            style={$icon}
          />
        )}
        <TextInput
          ref={ref}
          placeholderTextColor={colors.design.inputText}
          style={[$input, style]}
          onFocus={(e) => {
            setIsFocused(true)
            onFocus?.(e)
          }}
          onBlur={(e) => {
            setIsFocused(false)
            onBlur?.(e)
          }}
          {...rest}
          secureTextEntry={isPassword && isPasswordHidden}
        />
        {isPassword && (
          <Pressable
            onPress={() => setIsPasswordHidden((hidden) => !hidden)}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel={isPasswordHidden ? "Show password" : "Hide password"}
            style={$eye}
          >
            <FontAwesome
              name={isPasswordHidden ? "eye" : "eye-slash"}
              size={18}
              color={colors.design.msgMuted}
            />
          </Pressable>
        )}
        {RightAccessory}
      </View>
      {!!error && <Text text={error} size="xxs" style={$error} />}
    </View>
  )
})

const $line: ViewStyle = {
  flexDirection: "row",
  alignItems: "center",
  borderWidth: 1,
  borderRadius: 14,
  minHeight: 48,
  paddingHorizontal: 14,
  backgroundColor: colors.white,
  borderColor: colors.design.inputBorder,
}

const $label: TextStyle = {
  fontFamily: typography.primary.medium,
  fontSize: 13,
  lineHeight: 18,
  color: colors.design.heading,
  marginBottom: 6,
}

const $icon: TextStyle = {
  width: 18,
  textAlign: "center",
  marginRight: 10,
}

const $eye: ViewStyle = {
  paddingLeft: 10,
  paddingVertical: 6,
}

const $input: TextStyle = {
  flex: 1,
  paddingVertical: 10,
  paddingHorizontal: 0,
  fontSize: 16,
  fontFamily: typography.primary.normal,
  color: colors.design.heading,
}

const $error: TextStyle = {
  color: colors.error,
  marginTop: 4,
}
