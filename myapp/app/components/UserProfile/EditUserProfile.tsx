import React, { useState } from "react"
import { observer } from "mobx-react-lite"
import * as ImagePicker from "expo-image-picker"
import FontAwesome from "@expo/vector-icons/FontAwesome"
import { Text } from ".."
import { ActivityIndicator, View, Image, StyleSheet, TouchableOpacity } from "react-native"
import { useStores } from "../../models"
import { showToast } from "../../utils"
import { colors, spacing, typography } from "../../theme"
import { designProfile } from "../../../assets/design"

export interface EditUserProfileProps {
  navigation: any
}

/** Big profile photo with a camera button, the person's name, and a "Change photo" link. */
export const EditUserProfile = observer(function UserProfile(_props: EditUserProfileProps) {
  const {
    userProfile: { user, profile, uploadProfilePhoto },
  } = useStores()

  const [isUploading, setIsUploading] = useState(false)
  const [photoError, setPhotoError] = useState("")

  async function changePhoto() {
    setPhotoError("")
    const picked = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8,
    })
    if (picked.canceled) return

    const photo = picked.assets[0]
    setIsUploading(true)
    const result = await uploadProfilePhoto(photo.uri, photo.mimeType)
    setIsUploading(false)
    if (result.ok) showToast("Profile photo changed")
    else setPhotoError(result.error.fieldErrors.profile_photo ?? result.error.message)
  }

  const fullName = [user?.name, profile?.last_name].filter(Boolean).join(" ")

  return (
    <View style={styles.container}>
      <TouchableOpacity onPress={changePhoto} disabled={isUploading} style={styles.photoWrap}>
        <Image
          source={profile?.profile_picture ? { uri: profile.profile_picture } : designProfile}
          style={styles.image}
        />
        <View style={styles.camera}>
          {isUploading ? (
            <ActivityIndicator size="small" color={colors.white} />
          ) : (
            <FontAwesome name="camera" size={14} color={colors.white} />
          )}
        </View>
      </TouchableOpacity>
      <Text text={fullName} style={styles.name} />
      <TouchableOpacity onPress={changePhoto} disabled={isUploading}>
        <Text text={"Change Profile photo"} style={styles.link} />
      </TouchableOpacity>
      {!!photoError && <Text text={photoError} size="xs" style={styles.error} />}
    </View>
  )
})

const styles = StyleSheet.create({
  container: {
    alignItems: "center",
    marginBottom: 20,
  },
  photoWrap: {
    width: 108,
    height: 108,
  },
  image: {
    width: 108,
    height: 108,
    borderRadius: 54,
    borderWidth: 4,
    borderColor: colors.theme,
    backgroundColor: colors.white,
  },
  camera: {
    position: "absolute",
    right: 0,
    bottom: 2,
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.theme,
    borderWidth: 2,
    borderColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
  },
  name: {
    marginTop: 12,
    fontSize: 22,
    lineHeight: 30,
    fontFamily: typography.primary.bold,
    color: colors.design.heading,
  },
  link: {
    marginTop: 2,
    fontSize: 14,
    color: colors.theme,
  },
  error: {
    color: colors.error,
    marginTop: spacing.small,
    textAlign: "center",
  },
})
