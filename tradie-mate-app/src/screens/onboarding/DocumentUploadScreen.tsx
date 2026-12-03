import React, { useState, useEffect, useRef } from 'react'
import {
  View,
  StyleSheet,
  SafeAreaView,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  Modal,
  Dimensions,
} from 'react-native'
import { Camera, useCameraDevice, useCameraPermission } from 'react-native-vision-camera'
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons'
import {
  useTheme,
  makeStyles,
  Screen,
  Card,
  Button,
  ListRow,
  StatusText,
  AppText,
  type StatusTone,
} from '@tradiemate/ui-native'
import { useAuthStore } from '../../store/auth.store'

const { width: SCREEN_WIDTH } = Dimensions.get('window')

export function DocumentUploadScreen() {
  const { colors } = useTheme()
  const styles = useStyles()
  const {
    uploadedDocuments,
    requiredDocuments,
    uploadOnboardingDocument,
    fetchOnboardingStatus,
    logout,
    isLoading: isStoreLoading,
  } = useAuthStore()

  const [activeUploadDoc, setActiveUploadDoc] = useState<string | null>(null)
  const [cameraModalVisible, setCameraModalVisible] = useState(false)
  const [ocrAnalyzing, setOcrAnalyzing] = useState(false)

  // Camera permissions
  const { hasPermission, requestPermission } = useCameraPermission()
  const device = useCameraDevice('back')
  const cameraRef = useRef<Camera>(null)

  useEffect(() => {
    // Initial fetch of status
    fetchOnboardingStatus()
  }, [fetchOnboardingStatus])

  const handleUploadClick = async (docType: string) => {
    setActiveUploadDoc(docType)

    // Check permission
    if (!hasPermission) {
      const granted = await requestPermission()
      if (!granted) {
        Alert.alert(
          'Camera Permission Required',
          'TradieMate needs camera access to scan your documents. You can also choose a photo or PDF from your device.',
          [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Choose File', onPress: pickFromDevice }
          ]
        )
        return
      }
    }

    if (!device) {
      Alert.alert(
        'No Camera Device',
        'No back camera detected on this device. Choose a photo or PDF from your device instead.',
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Choose File', onPress: pickFromDevice }
        ]
      )
      return
    }

    setCameraModalVisible(true)
  }

  const pickFromDevice = async () => {
    // File selection is disabled (document-picker was removed for login testing).
    // Restore file selection after switching to @react-native-documents/picker.
    Alert.alert('Tạm tắt', 'Chọn tệp đang tạm tắt trong bản build test.')
  }

  const handleTakePhoto = async () => {
    if (!cameraRef.current) return
    setOcrAnalyzing(true)
    setCameraModalVisible(false)

    try {
      const photo = await cameraRef.current.takePhoto({
        flash: 'off',
      })

      // Prepare file path for React Native FormData upload
      const photoUri = `file://${photo.path}`
      const filePayload = {
        uri: photoUri,
        name: `${activeUploadDoc?.toLowerCase()}.jpg`,
        type: 'image/jpeg',
      }

      await uploadOnboardingDocument(activeUploadDoc!, filePayload)
      Alert.alert('Scan Complete', `Successfully uploaded and scanned your ${activeUploadDoc?.replace('_', ' ')}.`)
    } catch (err: any) {
      Alert.alert('Scan Failed', err.message || 'Could not scan the document. Please try again.')
    } finally {
      setOcrAnalyzing(false)
      setActiveUploadDoc(null)
    }
  }

  // Calculate percentage
  const totalRequired = requiredDocuments.length || 2
  const uploadedCount = requiredDocuments.filter(docType => {
    const doc = uploadedDocuments.find(d => d.doc_type === docType)
    return doc && doc.status !== 'MISSING'
  }).length
  const progressPercent = totalRequired > 0 ? (uploadedCount / totalRequired) * 100 : 0
  const allUploaded = uploadedCount === totalRequired

  const getDocStatus = (docType: string) => {
    const doc = uploadedDocuments.find(d => d.doc_type === docType)
    return doc ? doc.status : 'MISSING'
  }

  const getStatusTone = (status: string): StatusTone => {
    switch (status) {
      case 'VERIFIED': return 'positive'
      case 'PENDING':
      case 'EXPIRING_SOON': return 'warning'
      case 'EXPIRED': return 'danger'
      default: return 'neutral'
    }
  }

  return (
    <Screen
      scroll
      header={
        <View style={styles.progressContainer}>
          <View style={styles.progressTrack}>
            <View style={[styles.progressBar, { width: `${progressPercent}%` }]} />
          </View>
          <AppText variant="caption" tone="muted" style={styles.progressText}>
            {uploadedCount} of {totalRequired} documents uploaded
          </AppText>
        </View>
      }
    >
      {allUploaded ? (
        <View style={styles.reviewContainer}>
          <View style={styles.successIconWrapper}>
            <MaterialCommunityIcons name="clock-check-outline" size={64} color={colors.warnText} />
          </View>
          <AppText variant="title" align="center" style={styles.reviewTitle}>Application Under Review</AppText>
          <AppText variant="body" tone="muted" align="center" style={styles.reviewSubtitle}>
            Our compliance team is verifying your trade licence and public liability insurance.
            We'll notify you as soon as your profile is active.
          </AppText>

          <Card tone="surface" padding="md" style={styles.checklistCard}>
            <AppText variant="bodyStrong" style={styles.checklistTitle}>Submitted Documents</AppText>
            {requiredDocuments.map((docType, i) => {
              const status = getDocStatus(docType)
              return (
                <ListRow
                  key={docType}
                  title={docType.replace('_', ' ')}
                  trailing={<StatusText label={status} tone={getStatusTone(status)} size="sm" />}
                  divider={i < requiredDocuments.length - 1}
                />
              )
            })}
          </Card>

          <Button
            label="Check Status"
            onPress={fetchOnboardingStatus}
            variant="primary"
            size="lg"
            loading={isStoreLoading}
          />

          <TouchableOpacity style={styles.logoutButton} onPress={logout} accessibilityRole="button">
            <AppText tone="danger" weight="500">Log Out</AppText>
          </TouchableOpacity>
        </View>
      ) : (
        <View style={styles.uploadContainer}>
          <View style={styles.header}>
            <AppText variant="title">Document Verification</AppText>
            <AppText variant="body" tone="muted" style={styles.subtitle}>
              Upload copies of your legal credentials to enable job dispatch and invoice payments.
            </AppText>
          </View>

          {requiredDocuments.map(docType => {
            const status = getDocStatus(docType)
            const isMissing = status === 'MISSING'

            return (
              <Card key={docType} tone="surface" padding="md" style={styles.docCard}>
                <View style={styles.docHeader}>
                  <AppText variant="bodyStrong">{docType.replace('_', ' ')}</AppText>
                  <StatusText label={status} tone={getStatusTone(status)} size="sm" />
                </View>
                <AppText variant="label" tone="muted" style={styles.docDescription}>
                  {docType === 'TRADE_LICENCE'
                    ? 'Australian contractor licence or certificate showing name and category.'
                    : 'Public Liability Certificate of Currency showing minimum $5M coverage.'}
                </AppText>

                <Button
                  label={isMissing ? "Scan Document" : "Re-upload"}
                  onPress={() => handleUploadClick(docType)}
                  variant={isMissing ? "primary" : "secondary"}
                  size="md"
                  icon="camera"
                  fullWidth={false}
                  style={styles.uploadButton}
                />
              </Card>
            )
          })}

          <TouchableOpacity style={styles.logoutButton} onPress={logout} accessibilityRole="button">
            <AppText tone="danger" weight="500">Log Out</AppText>
          </TouchableOpacity>
        </View>
      )}

      {/* Camera Scanning Modal */}
      <Modal visible={cameraModalVisible} animationType="slide" transparent={false}>
        <SafeAreaView style={styles.cameraContainer}>
          {device && (
            <Camera
              ref={cameraRef}
              style={StyleSheet.absoluteFill}
              device={device}
              isActive={cameraModalVisible}
              photo={true}
            />
          )}

          {/* Guidelines forest green rectangular overlay */}
          <View style={styles.maskContainer}>
            <View style={styles.maskFrame}>
              <View style={styles.guidelineBox} />
            </View>
            <AppText style={styles.maskText}>Align your document within the frame</AppText>
          </View>

          <View style={styles.cameraControls}>
            <TouchableOpacity style={styles.cancelBtn} onPress={() => setCameraModalVisible(false)} accessibilityRole="button">
              <AppText style={styles.cancelText}>Cancel</AppText>
            </TouchableOpacity>

            <TouchableOpacity style={styles.captureBtn} onPress={handleTakePhoto} accessibilityRole="button" accessibilityLabel="Capture document">
              <View style={styles.captureInner} />
            </TouchableOpacity>

            <TouchableOpacity style={styles.chooseFileBtn} onPress={() => {
              setCameraModalVisible(false)
              pickFromDevice()
            }} accessibilityRole="button">
              <AppText style={styles.chooseFileText}>Choose File</AppText>
            </TouchableOpacity>
          </View>
        </SafeAreaView>
      </Modal>

      {/* OCR Shimmer Fullscreen Overlay */}
      {ocrAnalyzing && (
        <View style={styles.shimmerOverlay}>
          <ActivityIndicator size="large" color="#FFFFFF" />
          <AppText style={styles.shimmerText}>Analyzing license details... please wait.</AppText>
        </View>
      )}
    </Screen>
  )
}

const useStyles = makeStyles((t) => ({
  progressContainer: {
    paddingHorizontal: t.size.screenPadding,
    paddingTop: t.space.m,
    paddingBottom: t.space.sm,
    borderBottomWidth: 1,
    borderBottomColor: t.colors.hairline,
    backgroundColor: t.colors.surface,
  },
  progressTrack: {
    height: 8,
    backgroundColor: t.colors.hairline,
    borderRadius: t.radius.control,
    overflow: 'hidden',
  },
  progressBar: {
    height: '100%',
    backgroundColor: t.colors.positiveDot,
  },
  progressText: {
    marginTop: t.space.xs,
  },
  uploadContainer: {
    flex: 1,
  },
  header: {
    marginBottom: t.space.l,
  },
  subtitle: {
    marginTop: t.space.xs,
  },
  docCard: {
    marginBottom: t.space.m,
  },
  docHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: t.space.s,
  },
  docDescription: {
    lineHeight: 18,
    marginBottom: t.space.m,
  },
  uploadButton: {
    alignSelf: 'flex-start',
  },
  logoutButton: {
    marginTop: t.space.xl,
    paddingVertical: t.space.m,
    alignItems: 'center',
  },
  reviewContainer: {
    alignItems: 'center',
    paddingVertical: t.space.xl,
  },
  successIconWrapper: {
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: t.colors.warnTint,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: t.space.l,
  },
  reviewTitle: {
    marginBottom: t.space.s,
  },
  reviewSubtitle: {
    lineHeight: 22,
    marginBottom: t.space.xl,
  },
  checklistCard: {
    width: '100%',
    marginBottom: t.space.xl,
  },
  checklistTitle: {
    marginBottom: t.space.m,
  },
  // Camera overlay colours are scheme-independent (live camera backdrop).
  cameraContainer: {
    flex: 1,
    backgroundColor: '#000000',
  },
  maskContainer: {
    ...StyleSheet.absoluteFill,
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 2,
  },
  maskFrame: {
    width: '100%',
    height: '60%',
    justifyContent: 'center',
    alignItems: 'center',
  },
  guidelineBox: {
    width: SCREEN_WIDTH * 0.85,
    height: SCREEN_WIDTH * 0.85 * 0.63, // ID-1 card aspect ratio (0.63)
    borderWidth: 1.5,
    borderColor: t.colors.accent,
    borderRadius: t.radius.control,
    backgroundColor: 'transparent',
  },
  maskText: {
    color: '#FFFFFF',
    backgroundColor: 'rgba(0,0,0,0.6)',
    paddingHorizontal: t.space.m,
    paddingVertical: t.space.sm,
    borderRadius: t.radius.control,
    marginTop: t.space.l,
    overflow: 'hidden',
  },
  cameraControls: {
    position: 'absolute',
    bottom: 40,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    zIndex: 3,
  },
  captureBtn: {
    width: 72,
    height: 72,
    borderRadius: 36,
    borderWidth: 4,
    borderColor: '#FFFFFF',
    justifyContent: 'center',
    alignItems: 'center',
  },
  captureInner: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#FFFFFF',
  },
  cancelBtn: {
    padding: t.space.m,
  },
  cancelText: {
    color: '#FFFFFF',
  },
  chooseFileBtn: {
    padding: t.space.m,
  },
  chooseFileText: {
    color: '#FFFFFF',
  },
  shimmerOverlay: {
    ...StyleSheet.absoluteFill,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.7)',
    zIndex: 10,
  },
  shimmerText: {
    color: '#FFFFFF',
    marginTop: t.space.m,
  },
}))