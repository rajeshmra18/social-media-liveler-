import { Button, Card, Text } from "../"
import React, { useEffect, useState } from "react"
import { View } from "react-native"
import Modal from "react-native-modal";
import { Styles } from "./style"
import { useWideDialog } from "../../utils/webLayout"
import { TxKeyPath } from "../../i18n";

export interface ModalProps {
  onConfirm?: Function
  title?: TxKeyPath
  message?: TxKeyPath
  cancelLabel?: TxKeyPath
  confirmLabel?: TxKeyPath
  style?: any
  textStyle?: any
  cancelModalShow: boolean
  setCancelModalShow: React.Dispatch<React.SetStateAction<boolean>>
}

export const ConfirmModal = (props: ModalProps) => {
  const {
    onConfirm,
    title,
    cancelLabel,
    confirmLabel,
    style,
    cancelModalShow,
    setCancelModalShow,
  } = props

  const dialog = useWideDialog(440);
  const $styles = [Styles.container, style, dialog.centered];

  return (
    <Modal
      supportedOrientations={["portrait"]}
      isVisible={cancelModalShow}
      onBackdropPress={() => setCancelModalShow(() => false)}
      backdropOpacity={0.5}
      animationIn={"zoomIn"}
      animationOut={"zoomOut"}
      animationInTiming={250}
      animationOutTiming={200}
      backdropTransitionInTiming={250}
      backdropTransitionOutTiming={200}
      style={[{ justifyContent: "center", margin: 0, paddingHorizontal: 24 }, dialog.frame]}
    >
      <Card style={$styles}>
        <Text tx={title} style={Styles.title} />
        <View style={Styles.buttonContainer}>
          <Button
            preset={"reversed"}
            style={Styles.buttonView}
            tx={confirmLabel}
            textStyle={Styles.buttonText}
            onPress={() => { setCancelModalShow(() => false); onConfirm?.(); }}
          />
          <Button
            preset={"default"}
            style={Styles.buttonView}
            tx={cancelLabel}
            textStyle={Styles.cancelText}
            onPress={() => setCancelModalShow(() => false)}
          />
        </View>
      </Card>
    </Modal>
  )
}
