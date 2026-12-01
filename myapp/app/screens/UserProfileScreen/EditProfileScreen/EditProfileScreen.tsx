import React, { FC, useEffect, useState } from "react"
import { observer } from "mobx-react-lite"
import { ProfileTabStackScreenProps } from "../../../navigators"
import { Screen, Text, TopBar, SectionTitle, EditUserProfile, CountryPicker, DatePickerField } from "../../../components"
import { Styles } from "./Styles"
import { colors, typography } from "../../../theme"
import { ActivityIndicator, View, Pressable, Switch, TextStyle, ViewStyle } from "react-native"
import { useStores } from "../../../models"
import { getVersionDetails, showToast } from "../../../utils"
import { getDefaultCountryCode, getPhoneError } from "../../../utils/countries"
import { ApiProfile } from "../../../api/api"
import { TextInput } from "react-native-paper"
import moment from "moment"

type FormDataType = {
  name: string | undefined
  email: string | undefined
  /** Asked for only when the email is changed, as the email is the login */
  currentPassword: string | undefined
  country: string
  phone: string | undefined
  /** "DD-MM-YYYY", as the date field shows it */
  birthday: string | undefined
  detailStory: string | undefined
  accountDetails: string | undefined
}

interface EditProfileScreenProps extends ProfileTabStackScreenProps<"EditProfile"> {}

export const EditProfileScreen: FC<EditProfileScreenProps> = observer(function EditProfileScreen(
  _props,
) {
  const { navigation } = _props
  const {
    userProfile: { getUserProfile, updateProfile, user, profile, isPrivate },
  } = useStores()
  const [isSwitching, setIsSwitching] = useState(false)

  // Saved straight away, like Instagram; going public lets everyone who asked to follow in
  const setPrivate = async (value: boolean) => {
    setIsSwitching(true)
    const result = await updateProfile({ is_private: value })
    setIsSwitching(false)
    if (result.ok) showToast(value ? "Your account is now private" : "Your account is now public")
    else showToast(result.error.message)
  }

  const Version = getVersionDetails()

  const [formData, setFormData] = useState<FormDataType>({
    name: undefined,
    email: undefined,
    currentPassword: "",
    country: getDefaultCountryCode() as string,
    phone: undefined,
    birthday: undefined,
    detailStory: undefined,
    accountDetails: undefined,
  })
  // As saved, to tell whether the email or phone was changed
  const [saved, setSaved] = useState<ApiProfile | null>(null)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState("")
  const [isSaving, setIsSaving] = useState(false)

  // Fill the form from the saved profile
  const fillForm = (data: ApiProfile) => {
    setSaved(data)
    setFormData({
      name: [data.first_name, data.last_name].filter(Boolean).join(" "),
      email: data.email,
      currentPassword: "",
      country: data.country_code || (getDefaultCountryCode() as string),
      phone: data.phone_national,
      birthday: data.date_of_birth ? moment(data.date_of_birth, "YYYY-MM-DD").format("DD-MM-YYYY") : "",
      detailStory: data.bio,
      accountDetails: data.payout_details,
    })
  }

  useEffect(() => {
    getUserProfile().then((result) => result.ok && fillForm(result.data))
    return () => {}
  }, [])

  const newEmail = (formData.email ?? "").trim().toLowerCase()
  const isEmailChanged = !!saved && newEmail !== saved.email.toLowerCase()

  const onChangeText = (name: keyof FormDataType, value: string) => {
    setFormData((prev) => ({ ...prev, [name]: value }))
    setErrors({})
    setFormError("")
  }

  async function save() {
    const [firstName, ...rest] = (formData.name ?? "").trim().split(/\s+/)
    const phone = (formData.phone ?? "").trim()
    const problems: Record<string, string> = {}
    if (!firstName) problems.name = "Enter your name"
    if (!newEmail) problems.email = "Enter your email"
    if (isEmailChanged && !formData.currentPassword) problems.currentPassword = "Enter your current password to change your email"
    const phoneError = getPhoneError(phone, formData.country as any)
    if (phoneError) problems.phone = `Phone number: ${phoneError}`
    if (!formData.birthday) problems.birthday = "Select your date of birth"
    if (Object.keys(problems).length) {
      setErrors(problems)
      return
    }

    setErrors({})
    setFormError("")
    setIsSaving(true)
    const result = await updateProfile({
      first_name: firstName,
      last_name: rest.join(" "),
      email: newEmail,
      ...(isEmailChanged ? { current_password: formData.currentPassword } : {}),
      country_code: formData.country,
      phone_number: phone,
      date_of_birth: moment(formData.birthday, "DD-MM-YYYY").format("YYYY-MM-DD"),
      bio: (formData.detailStory ?? "").trim(),
      payout_details: (formData.accountDetails ?? "").trim(),
    })
    setIsSaving(false)

    if (result.ok) {
      showToast("Profile saved")
      navigation.goBack()
      return
    }
    const { fieldErrors, message } = result.error
    const fromServer: Record<string, string> = {}
    if (fieldErrors.first_name || fieldErrors.last_name)
      fromServer.name = fieldErrors.first_name ?? fieldErrors.last_name
    if (fieldErrors.email) fromServer.email = fieldErrors.email
    if (fieldErrors.current_password) fromServer.currentPassword = fieldErrors.current_password
    if (fieldErrors.phone_number || fieldErrors.country_code)
      fromServer.phone = fieldErrors.phone_number ?? fieldErrors.country_code
    if (fieldErrors.date_of_birth) fromServer.birthday = fieldErrors.date_of_birth
    if (fieldErrors.bio) fromServer.detailStory = fieldErrors.bio
    if (fieldErrors.payout_details) fromServer.accountDetails = fieldErrors.payout_details
    setErrors(fromServer)
    setFormError(Object.keys(fromServer).length ? "" : message)
  }

  // Shared look of the form fields
  const field = {
    mode: "outlined" as const,
    outlineColor: colors.design.inputBorder,
    activeOutlineColor: colors.theme,
    textColor: colors.design.heading,
    style: Styles.input,
    outlineStyle: Styles.inputOutline,
  }

  return (
    <Screen
      preset="auto"
      contentContainerStyle={Styles.screenContentContainer}
      safeAreaEdges={[]}
      StatusBarProps={{ style: "light" }}
      fixedOnTop={<TopBar onBack={() => navigation.goBack()} />}
    >
      <View style={Styles.page}>
        <EditUserProfile navigation={navigation} />

        <View style={$privacyCard}>
          <View style={$privacyText}>
            <Text text="Private account" style={$privacyTitle} />
            <Text
              text={
                isPrivate
                  ? "Only people you approve can follow you and see your posts."
                  : "Anyone can follow you and see your posts."
              }
              style={$privacyHint}
            />
          </View>
          {isSwitching ? (
            <ActivityIndicator color={colors.theme} />
          ) : (
            <Switch
              value={isPrivate}
              onValueChange={setPrivate}
              trackColor={{ false: "#D9D9DE", true: colors.theme }}
              thumbColor={colors.white}
              // The web draws its own knob colour unless told
              {...({ activeThumbColor: colors.white } as object)}
              accessibilityLabel="Private account"
            />
          )}
        </View>

        <View style={Styles.formCard}>
          <SectionTitle title="Edit Profile" />
          <TextInput
            {...field}
            label="Name"
            value={formData.name}
            onChangeText={(text) => onChangeText("name", text)}
            error={!!errors.name}
          />
          <TextInput
            {...field}
            label="Email"
            value={formData.email}
            onChangeText={(text) => onChangeText("email", text)}
            autoCapitalize="none"
            autoComplete="email"
            autoCorrect={false}
            keyboardType="email-address"
            error={!!errors.email}
          />
          {/* The email is the login, so a new one needs the password */}
          {isEmailChanged && (
            <TextInput
              {...field}
              label="Current password"
              value={formData.currentPassword}
              onChangeText={(text) => onChangeText("currentPassword", text)}
              secureTextEntry
              autoCapitalize="none"
              autoComplete="current-password"
              error={!!errors.currentPassword}
            />
          )}
          <View style={$phoneRow}>
            <CountryPicker
              value={formData.country}
              onChange={(code) => onChangeText("country", code)}
              style={[$countryButton, !!errors.phone && $fieldError]}
            />
            <TextInput
              {...field}
              style={[Styles.input, $phoneInput]}
              label="Phone number"
              value={formData.phone}
              onChangeText={(text) => onChangeText("phone", text)}
              keyboardType="phone-pad"
              autoComplete="tel"
              maxLength={15}
              error={!!errors.phone}
            />
          </View>
          <DatePickerField
            value={formData.birthday}
            onChangeDate={(text) => onChangeText("birthday", text)}
            containerStyle={$dateField}
            inputWrapperStyle={[$dateBox, !!errors.birthday && $fieldError]}
            style={$dateText}
            label="Date of birth"
            LabelTextProps={{ style: $dateLabel }}
            placeholder="Select your birthday"
            placeholderTextColor={colors.design.inputText}
            maximumDate={new Date()}
          />
          <TextInput
            {...field}
            label="Detail story"
            value={formData.detailStory}
            onChangeText={(text) => onChangeText("detailStory", text)}
            multiline
            numberOfLines={5}
            maxLength={500}
            error={!!errors.detailStory}
          />
          <TextInput
            {...field}
            label="Account details"
            value={formData.accountDetails}
            onChangeText={(text) => onChangeText("accountDetails", text)}
            maxLength={255}
            error={!!errors.accountDetails}
          />
          {Object.values(errors)
            .filter(Boolean)
            .map((problem) => (
              <Text key={problem} text={problem} size="xs" style={Styles.errorText} />
            ))}
          {!!formError && <Text text={formError} size="xs" style={Styles.errorText} />}
          <Pressable style={Styles.saveButton} onPress={save} disabled={isSaving}>
            {isSaving ? (
              <ActivityIndicator color={colors.white} />
            ) : (
              <Text text="Save" style={Styles.saveButtonText} />
            )}
          </Pressable>
        </View>

        <Text text={Version} style={Styles.version} />
      </View>
    </Screen>
  )
})

const $phoneRow: ViewStyle = {
  flexDirection: "row",
  alignItems: "flex-start",
  gap: 10,
}

// Lines up with the outlined fields, whose border starts a few points down to leave room for the label
const $countryButton: ViewStyle = {
  height: 50,
  marginTop: 6,
  borderRadius: 12,
  borderWidth: 1,
  borderColor: colors.design.inputBorder,
  backgroundColor: colors.white,
}

const $phoneInput: ViewStyle = {
  flex: 1,
}

const $fieldError: ViewStyle = {
  borderColor: colors.error,
}

const $dateField: ViewStyle = {
  marginBottom: 14,
}

const $dateLabel: TextStyle = {
  fontSize: 12,
  lineHeight: 16,
  color: colors.design.cardLabel,
  marginBottom: 4,
}

const $dateBox: ViewStyle = {
  height: 50,
  borderRadius: 12,
  borderWidth: 1,
  borderColor: colors.design.inputBorder,
  backgroundColor: colors.white,
  paddingHorizontal: 14,
  justifyContent: "center",
}

const $dateText: TextStyle = {
  fontSize: 16,
  color: colors.design.heading,
}

const $privacyCard: ViewStyle = {
  flexDirection: "row",
  alignItems: "center",
  backgroundColor: colors.white,
  borderRadius: 18,
  paddingVertical: 14,
  paddingHorizontal: 16,
  marginBottom: 16,
  borderWidth: 1,
  borderColor: "#F0F0F0",
}

const $privacyText: ViewStyle = {
  flex: 1,
  marginRight: 12,
}

const $privacyTitle: TextStyle = {
  fontFamily: typography.primary.semiBold,
  fontSize: 15,
  lineHeight: 20,
  color: colors.design.heading,
}

const $privacyHint: TextStyle = {
  fontSize: 12,
  lineHeight: 17,
  color: colors.design.cardLabel,
  marginTop: 2,
}
