import { observer } from "mobx-react-lite"
import React, { FC, useEffect, useRef, useState } from "react"
import { ActivityIndicator, Keyboard, Pressable, View, TextInputInstance } from "react-native"
import FontAwesome from "@expo/vector-icons/FontAwesome"
import { AuthHero, CountryPicker, DatePickerField, DesignInput, Screen, Text } from "../../components"
import { useStores } from "../../models"
import { AuthStackScreenProps } from "../../navigators"
import { colors } from "../../theme"
import { showToast } from "../../utils"
import { Styles } from "./Styles"

interface RegisterScreenProps extends AuthStackScreenProps<"Register"> {}

type Errors = Record<string, string>

// The server names fields differently from the form
const SERVER_FIELD_TO_FORM_FIELD: Errors = {
  first_name: "authFirstName",
  last_name: "authLastName",
  email: "authEmail",
  password: "authPassword",
  country_code: "authPhone",
  phone_number: "authPhone",
  date_of_birth: "authDateofBirth",
  gender: "authGender",
}

export const RegisterScreen: FC<RegisterScreenProps> = observer(function RegisterScreen(_props) {

  const { navigation } = _props;

  const lastNameInput = useRef<TextInputInstance>(null)
  const phoneInput = useRef<TextInputInstance>(null)
  const authEmailInput = useRef<TextInputInstance>(null)
  const authPasswordInput = useRef<TextInputInstance>(null)
  const [isSubmitted, setIsSubmitted] = useState(false)
  const [isLoading, setisLoading] = useState<boolean>(false);
  // Problems the server reported on the last try, until the user edits that field
  const [serverErrors, setServerErrors] = useState<Errors>({})
  const [formError, setFormError] = useState("")
  const {
    auth: {
      authFirstName,
      authLastName,
      authEmail,
      authPassword,
      authCountry,
      authPhone,
      authGender,
      setAuthFirstName,
      setAuthLastName,
      setAuthEmail,
      setAuthPassword,
      setAuthCountry,
      setAuthPhone,
      setAuthDateofBirth,
      setAuthGender,
      clearAuthForm,
      registerValidationErrors,
      registerUser,
    },
  } = useStores()

  useEffect(() => {
    return () => clearAuthForm()
  }, [])

  const clientErrors: Errors = isSubmitted ? registerValidationErrors : {}
  const errors: Errors = { ...clientErrors, ...serverErrors }

  // Edit a field: store the value and drop the server's complaint about it
  const edit = (field: string, setter: (value: any) => void) => (value: any) => {
    setter(value)
    setServerErrors((current) => {
      if (!current[field]) return current
      const { [field]: _removed, ...rest } = current
      return rest
    })
  }

  async function register() {
    Keyboard.dismiss();
    setIsSubmitted(true)
    setFormError("")
    if (Object.values(registerValidationErrors).some((v) => v)) return

    setisLoading(true);
    const result = await registerUser()
    if (result.ok) {
      showToast("New User Registered");
      // The app moves to the home screen now, so there is nothing more to update here
      return
    }

    const fromServer: Errors = {}
    for (const [field, message] of Object.entries(result.fieldErrors)) {
      const formField = SERVER_FIELD_TO_FORM_FIELD[field]
      if (formField && !fromServer[formField]) fromServer[formField] = message
    }
    setServerErrors(fromServer)
    // Field problems are shown under the fields; anything else is shown above the button
    setFormError(Object.keys(fromServer).length ? "" : result.message)
    showToast("Registration Failed");
    setisLoading(false);
  }

  return (
    <Screen
      preset="auto"
      contentContainerStyle={Styles.screenContentContainer}
      safeAreaEdges={["bottom"]}
      StatusBarProps={{ style: "light" }}
    >
      <AuthHero height={170} />

      <View style={Styles.sheet}>
        <Text text="Create your account" style={Styles.heading} />
        <Text text="Join Liveler in a minute" style={Styles.subheading} />

        <View style={Styles.nameRow}>
          <DesignInput
            value={authFirstName}
            onChangeText={edit("authFirstName", setAuthFirstName)}
            containerStyle={Styles.nameField}
            label="First name"
            autoCorrect={false}
            placeholder="First name"
            error={errors.authFirstName}
            onSubmitEditing={() => lastNameInput.current?.focus()}
          />
          <DesignInput
            ref={lastNameInput}
            value={authLastName}
            onChangeText={edit("authLastName", setAuthLastName)}
            containerStyle={Styles.nameField}
            label="Last name"
            autoCorrect={false}
            placeholder="Last name"
            error={errors.authLastName}
            onSubmitEditing={() => phoneInput.current?.focus()}
          />
        </View>

        <View style={Styles.textField}>
          <Text text="Phone number" style={Styles.fieldLabel} />
          <View style={Styles.phoneRow}>
            <CountryPicker value={authCountry} onChange={edit("authPhone", setAuthCountry)} />
            <DesignInput
              ref={phoneInput}
              value={authPhone}
              onChangeText={edit("authPhone", setAuthPhone)}
              containerStyle={Styles.phoneInput}
              keyboardType="phone-pad"
              autoComplete="tel"
              placeholder="Your number"
              maxLength={15}
              onSubmitEditing={() => authEmailInput.current?.focus()}
            />
          </View>
          {!!errors.authPhone && <Text text={errors.authPhone} size="xxs" style={Styles.fieldError} />}
        </View>

        <DesignInput
          ref={authEmailInput}
          value={authEmail}
          onChangeText={edit("authEmail", setAuthEmail)}
          containerStyle={Styles.textField}
          label="Email"
          icon="envelope-o"
          autoCapitalize="none"
          autoComplete="email"
          autoCorrect={false}
          keyboardType="email-address"
          placeholder="you@example.com"
          error={errors.authEmail}
          onSubmitEditing={() => authPasswordInput.current?.focus()}
        />
        <DesignInput
          ref={authPasswordInput}
          value={authPassword}
          onChangeText={edit("authPassword", setAuthPassword)}
          containerStyle={Styles.textField}
          label="Password"
          icon="lock"
          autoCapitalize="none"
          autoComplete="new-password"
          autoCorrect={false}
          secureTextEntry
          placeholder="Choose a password"
          error={errors.authPassword}
        />
        <DatePickerField
          onChangeDate={edit("authDateofBirth", setAuthDateofBirth)}
          containerStyle={Styles.textField}
          inputWrapperStyle={Styles.dateLine}
          style={Styles.dateText}
          label="Date of birth"
          LabelTextProps={{ style: Styles.fieldLabel }}
          placeholder="Select your birthday"
          placeholderTextColor={colors.design.inputText}
          maximumDate={new Date()}
          helper={errors.authDateofBirth}
          HelperTextProps={{ size: "xxs" }}
          status={errors.authDateofBirth ? "error" : undefined}
          LeftAccessory={<FontAwesome name="calendar-o" size={15} color={colors.design.msgMuted} style={Styles.dateIcon} />}
        />

        <View style={Styles.textField}>
          <Text text="Gender" style={Styles.fieldLabel} />
          <View style={Styles.genderRow} accessibilityRole="radiogroup">
            {([["male", "Male"], ["female", "Female"]] as const).map(([value, label]) => {
              const selected = authGender === value
              return (
                <Pressable
                  key={value}
                  style={[Styles.genderOption, selected && Styles.genderOptionSelected]}
                  onPress={() => edit("authGender", setAuthGender)(value)}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: selected }}
                >
                  <Text text={label} style={[Styles.genderText, selected && Styles.genderTextSelected]} />
                </Pressable>
              )
            })}
          </View>
          {!!errors.authGender && <Text text={errors.authGender} size="xxs" style={Styles.fieldError} />}
        </View>

        {!!formError && <Text text={formError} size="xs" style={Styles.formError} />}

        <Pressable
          testID="register-button"
          style={({ pressed }) => [Styles.submitButton, pressed && { opacity: 0.85 }]}
          onPress={register}
          disabled={isLoading}
          accessibilityRole="button"
        >
          {isLoading ? <ActivityIndicator color={colors.white} /> : <Text text="Sign up" style={Styles.submitText} />}
        </Pressable>

        <View style={Styles.footer}>
          <Text text="Already have an account?" style={Styles.footerText} />
          <Pressable onPress={() => navigation.navigate("Login")} hitSlop={8} accessibilityRole="link">
            <Text text="Log in" style={Styles.footerLink} />
          </Pressable>
        </View>
      </View>
    </Screen>
  )
})
