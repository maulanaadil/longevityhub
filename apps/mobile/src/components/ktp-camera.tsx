import { CameraView, useCameraPermissions } from "expo-camera";
import { useEffect, useRef, useState } from "react";
import { Modal, Text, useWindowDimensions, View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/button";

const KTP_ASPECT_RATIO = 85.6 / 53.98;
const SHADE = "rgba(0,0,0,0.65)";
const SIDE = 24;

type Props = {
  visible: boolean;
  onCapture: (uri: string) => void;
  onClose: () => void;
};

export function KtpCamera({ visible, onCapture, onClose }: Props) {
  const camera = useRef<CameraView>(null);
  const [permission, requestPermission] = useCameraPermissions();
  const [taking, setTaking] = useState(false);
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const frameWidth = width - SIDE * 2;

  useEffect(() => {
    if (visible && permission && !permission.granted && permission.canAskAgain) requestPermission();
  }, [visible, permission, requestPermission]);

  const capture = async () => {
    setTaking(true);
    try {
      const photo = await camera.current?.takePictureAsync({ quality: 0.8 });
      if (photo) onCapture(photo.uri);
    } finally {
      setTaking(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="fullScreen" onRequestClose={onClose}>
      {/* Android opens a Modal in its own window, outside the app's gesture root, so the buttons need their own. */}
      <GestureHandlerRootView style={{ flex: 1, backgroundColor: "black" }}>
        {permission?.granted && <CameraView ref={camera} facing="back" style={{ flex: 1 }} />}
        <View style={{ position: "absolute", inset: 0 }}>
          <View style={{ flex: 1, backgroundColor: SHADE, justifyContent: "flex-end", padding: SIDE }}>
            <Text style={{ color: "white", fontSize: 20, fontWeight: "700", textAlign: "center" }}>
              Posisikan KTP di dalam bingkai
            </Text>
          </View>
          <View style={{ flexDirection: "row", height: frameWidth / KTP_ASPECT_RATIO }}>
            <View style={{ width: SIDE, backgroundColor: SHADE }} />
            <View style={{ flex: 1, borderWidth: 3, borderColor: "white", borderRadius: 14 }} />
            <View style={{ width: SIDE, backgroundColor: SHADE }} />
          </View>
          <View style={{ flex: 1, backgroundColor: SHADE, padding: SIDE, gap: 12, paddingBottom: insets.bottom + 16 }}>
            <Text style={{ color: "white", fontSize: 15, lineHeight: 21, textAlign: "center", opacity: 0.85 }}>
              {permission?.granted
                ? "Seluruh kartu terlihat, tulisan terbaca jelas, dan tidak ada pantulan cahaya."
                : "Izinkan akses kamera untuk memotret KTP."}
            </Text>
            <View style={{ flex: 1 }} />
            <Button
              testID="ktp-camera-capture"
              label="Ambil foto"
              loading={taking}
              disabled={!permission?.granted}
              onPress={capture}
            />
            <Button testID="ktp-camera-close" label="Batal" variant="secondary" onPress={onClose} />
          </View>
        </View>
      </GestureHandlerRootView>
    </Modal>
  );
}
