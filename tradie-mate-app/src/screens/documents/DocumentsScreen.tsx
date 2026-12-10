import React, { useCallback, useEffect, useState } from 'react'
import {
  AccessibilityInfo,
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  RefreshControl,
  Alert,
} from 'react-native'
import { pick, types, errorCodes, isErrorWithCode } from '@react-native-documents/picker'
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons'
import { Colors } from '../../constants/colors'
import api from '../../services/apiService'
import { useNetworkState } from '../../hooks/useNetworkState'
import { NavHeader } from '@tradiemate/ui-native'

interface TradeDocument {
  id: string
  docType: string
  status: 'PENDING' | 'UNDER_REVIEW' | 'VERIFIED' | 'EXPIRING_SOON' | 'EXPIRED' | 'REJECTED'
  expiresAt?: string
  verifiedAt?: string
  storageUrl?: string
  createdAt: string
}

const DOC_TYPE_LABELS: Record<string, string> = {
  TRADE_LICENCE: 'Trade Licence',
  PUBLIC_LIABILITY_INSURANCE: 'Public Liability Insurance',
  WHITE_CARD: 'White Card (Construction)',
  POLICE_CHECK: 'Police Check',
  WORKERS_COMPENSATION: 'Workers Compensation',
  OTHER: 'Other Document',
}

const DOC_TYPE_ICONS: Record<string, string> = {
  TRADE_LICENCE: 'card-account-details-outline',
  PUBLIC_LIABILITY_INSURANCE: 'shield-check-outline',
  WHITE_CARD: 'card-bulleted-outline',
  POLICE_CHECK: 'police-badge-outline',
  WORKERS_COMPENSATION: 'briefcase-check-outline',
  OTHER: 'file-outline',
}

const STATUS_CONFIG: Record<string, { icon: string; color: string; label: string }> = {
  PENDING:        { icon: 'clock-outline', color: Colors.warning, label: 'Pending Review' },
  UNDER_REVIEW:   { icon: 'magnify', color: Colors.info, label: 'Under Review' },
  VERIFIED:       { icon: 'check-circle', color: Colors.success, label: 'Verified' },
  EXPIRING_SOON:  { icon: 'alert-circle', color: Colors.warning, label: 'Expiring Soon' },
  EXPIRED:        { icon: 'close-circle', color: Colors.danger, label: 'Expired' },
  REJECTED:       { icon: 'cancel', color: Colors.danger, label: 'Rejected' },
}

const REQUIRED_DOC_TYPES = [
  'TRADE_LICENCE',
  'PUBLIC_LIABILITY_INSURANCE',
  'WHITE_CARD',
  'POLICE_CHECK',
] as const

const MAX_FILE_SIZE_BYTES = 20 * 1024 * 1024
const ALLOWED_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])

const MSG_TOO_LARGE = 'File is too large. Choose a file under 20 MB.'
const MSG_WRONG_TYPE = 'Unsupported file type. Choose a JPEG, PNG, WEBP, or PDF file.'
const MSG_STORAGE_UNAVAILABLE = 'Upload isn’t available right now. Try again later.'

function inferMimeFromName(name?: string | null): string | null {
  const lower = (name ?? '').toLowerCase()
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg'
  if (lower.endsWith('.png')) return 'image/png'
  if (lower.endsWith('.webp')) return 'image/webp'
  if (lower.endsWith('.pdf')) return 'application/pdf'
  return null
}

function defaultFileName(docType: string, mimeType: string): string {
  const ext =
    mimeType === 'application/pdf'
      ? 'pdf'
      : mimeType === 'image/png'
        ? 'png'
        : mimeType === 'image/webp'
          ? 'webp'
          : 'jpg'
  return `${docType.toLowerCase()}.${ext}`
}

function uploadErrorMessage(err: any): string {
  if (err?.status === 413 || err?.code === 'FILE_TOO_LARGE') return MSG_TOO_LARGE
  if (err?.status === 415 || err?.code === 'UNSUPPORTED_MEDIA_TYPE') return MSG_WRONG_TYPE
  if (err?.status === 502 || err?.code === 'STORAGE_ERROR') return MSG_STORAGE_UNAVAILABLE
  return err?.message || 'Couldn’t upload the document. Please try again.'
}

export function DocumentsScreen({ navigation }: any) {
  const [documents, setDocuments] = useState<TradeDocument[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [uploadingType, setUploadingType] = useState<string | null>(null)
  const { isConnected } = useNetworkState()
  const offline = isConnected === false

  const fetchDocuments = useCallback(async () => {
    try {
      const res = (await api.get('/documents')) as any
      setDocuments(res?.data?.documents ?? [])
    } catch (err: any) {
      Alert.alert('Error', err?.message || err?.response?.data?.error?.message || 'Failed to load documents.')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    fetchDocuments()
  }, [fetchDocuments])

  const onRefresh = useCallback(() => {
    setRefreshing(true)
    fetchDocuments()
  }, [fetchDocuments])

  const reportUploadError = useCallback((message: string) => {
    AccessibilityInfo.announceForAccessibility(`Upload failed. ${message}`)
    Alert.alert('Upload failed', message)
  }, [])

  const handleUpload = useCallback(
    async (docType: string) => {
      if (offline || uploadingType) return
      try {
        const [picked] = await pick({
          type: [types.pdf, types.images],
          mode: 'import',
        })
        if (!picked) return

        if (typeof picked.size === 'number' && picked.size > MAX_FILE_SIZE_BYTES) {
          reportUploadError(MSG_TOO_LARGE)
          return
        }

        const mimeType = picked.type || inferMimeFromName(picked.name)
        if (!mimeType || !ALLOWED_MIMES.has(mimeType)) {
          reportUploadError(MSG_WRONG_TYPE)
          return
        }

        const formData = new FormData()
        formData.append('documentType', docType)
        formData.append('file', {
          uri: picked.uri,
          name: picked.name || defaultFileName(docType, mimeType),
          type: mimeType,
        } as any)

        setUploadingType(docType)
        await api.post('/documents/upload', formData, {
          headers: { 'Content-Type': 'multipart/form-data' },
        })
        await fetchDocuments()
        AccessibilityInfo.announceForAccessibility(`${DOC_TYPE_LABELS[docType] ?? 'Document'} uploaded.`)
      } catch (err: any) {
        if (isErrorWithCode(err) && err.code === errorCodes.OPERATION_CANCELED) {
          return
        }
        reportUploadError(uploadErrorMessage(err))
      } finally {
        setUploadingType(null)
      }
    },
    [offline, uploadingType, fetchDocuments, reportUploadError],
  )

  const getDocumentForType = (docType: string) =>
    documents.find((d) => d.docType === docType)

  const header = (
    <NavHeader
      title="Documents"
      onLeadingPress={() => navigation.goBack()}
    />
  )

  if (loading) {
    return (
      <View style={styles.container}>
        {header}
        <View style={styles.centered}>
          <ActivityIndicator size="large" color={Colors.cta} />
        </View>
      </View>
    )
  }

  const verifiedCount = documents.filter((d) => d.status === 'VERIFIED').length
  const progressPercent = Math.round((verifiedCount / REQUIRED_DOC_TYPES.length) * 100)

  return (
    <View style={styles.container}>
      {header}
      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.scrollContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.cta} />}
      >
        <Text style={styles.headerSubtitle}>Verify your credentials to unlock all features.</Text>

        {offline && (
          <View style={styles.offlineCard}>
            <MaterialCommunityIcons name="wifi-off" size={18} color={Colors.textMuted} />
            <Text style={styles.offlineText}>Connect to upload documents.</Text>
          </View>
        )}

        {/* Progress Bar */}
        <View style={styles.progressCard}>
          <View style={styles.progressHeader}>
            <Text style={styles.progressLabel} accessibilityRole="header">Verification Progress</Text>
            <Text style={styles.progressPercent}>{progressPercent}%</Text>
          </View>
          <View style={styles.progressTrack}>
            <View style={[styles.progressFill, { width: `${progressPercent}%` as any }]} />
          </View>
          <Text style={styles.progressSubtext}>
            {verifiedCount} of {REQUIRED_DOC_TYPES.length} required documents verified
          </Text>
        </View>

        {/* Document Cards */}
        <View style={styles.documentsSection}>
          {REQUIRED_DOC_TYPES.map((docType) => {
            const doc = getDocumentForType(docType)
            const statusConfig = doc ? STATUS_CONFIG[doc.status] : null
            const icon = DOC_TYPE_ICONS[docType]
            const label = DOC_TYPE_LABELS[docType]

            return (
              <View key={docType} style={styles.documentCard}>
                <View style={styles.documentLeft}>
                  <View style={styles.docIconWrapper}>
                    <MaterialCommunityIcons name={icon} size={24} color={Colors.cta} />
                  </View>
                  <View style={styles.docInfo}>
                    <Text style={styles.docLabel}>{label}</Text>
                    {doc ? (
                      <View style={styles.statusRow}>
                        <MaterialCommunityIcons
                          name={statusConfig!.icon}
                          size={14}
                          color={statusConfig!.color}
                        />
                        <Text style={[styles.statusText, { color: statusConfig!.color }]}>
                          {statusConfig!.label}
                        </Text>
                      </View>
                    ) : (
                      <Text style={styles.docMissing}>Not uploaded</Text>
                    )}
                    {doc?.expiresAt && (
                      <Text style={styles.expiryText}>
                        Expires {new Date(doc.expiresAt).toLocaleDateString('en-AU')}
                      </Text>
                    )}
                  </View>
                </View>

                <TouchableOpacity
                  style={[styles.uploadButton, (offline || uploadingType !== null) && styles.uploadButtonDisabled]}
                  onPress={() => handleUpload(docType)}
                  disabled={offline || uploadingType !== null}
                  activeOpacity={0.7}
                  accessibilityRole="button"
                  accessibilityLabel={`${doc ? 'Replace' : 'Upload'} ${label}`}
                  accessibilityHint={offline ? 'Connect to upload' : 'Choose a JPEG, PNG, WEBP, or PDF up to 20 MB'}
                  accessibilityState={{ disabled: offline || uploadingType !== null, busy: uploadingType === docType }}
                >
                  {uploadingType === docType ? (
                    <ActivityIndicator size="small" color={Colors.cta} />
                  ) : (
                    <>
                      <MaterialCommunityIcons
                        name={doc ? 'refresh' : 'upload-outline'}
                        size={18}
                        color={Colors.cta}
                      />
                      <Text style={styles.uploadButtonText}>{doc ? 'Replace' : 'Upload'}</Text>
                    </>
                  )}
                </TouchableOpacity>
              </View>
            )
          })}
        </View>

        {/* Additional info */}
        <View style={styles.infoCard}>
          <MaterialCommunityIcons name="information-outline" size={18} color={Colors.info} />
          <Text style={styles.infoText}>
            Documents are reviewed within 1-2 business days. Verified credentials unlock
            enterprise dispatch.
          </Text>
        </View>
      </ScrollView>
    </View>
  )
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  scrollContent: {
    paddingBottom: 40,
  },
  offlineCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: 16,
    marginTop: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: Colors.elevated,
    borderRadius: 10,
    borderWidth: 0.5,
    borderColor: Colors.border,
  },
  offlineText: {
    fontSize: 13,
    color: Colors.textMuted,
  },
  centered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: Colors.background,
  },
  headerSubtitle: {
    paddingHorizontal: 20,
    paddingTop: 12,
    fontSize: 13,
    color: Colors.textMuted,
    marginTop: 4,
  },
  progressCard: {
    margin: 16,
    padding: 16,
    backgroundColor: Colors.elevated,
    borderRadius: 12,
    borderWidth: 0.5,
    borderColor: Colors.border,
    gap: 8,
  },
  progressHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  progressLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  progressPercent: {
    fontSize: 14,
    fontWeight: '600',
    color: Colors.cta,
  },
  progressTrack: {
    height: 8,
    backgroundColor: Colors.surface,
    borderRadius: 4,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: Colors.cta,
    borderRadius: 4,
  },
  progressSubtext: {
    fontSize: 12,
    color: Colors.textMuted,
  },
  documentsSection: {
    paddingHorizontal: 16,
    gap: 10,
  },
  documentCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Colors.elevated,
    borderRadius: 12,
    borderWidth: 0.5,
    borderColor: Colors.border,
    padding: 14,
  },
  documentLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  docIconWrapper: {
    width: 44,
    height: 44,
    borderRadius: 10,
    backgroundColor: Colors.ctaPale,
    justifyContent: 'center',
    alignItems: 'center',
  },
  docInfo: {
    flex: 1,
    gap: 3,
  },
  docLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  statusText: {
    fontSize: 12,
    fontWeight: '500',
  },
  docMissing: {
    fontSize: 12,
    color: Colors.textMuted,
  },
  expiryText: {
    fontSize: 11,
    color: Colors.textSubtle,
  },
  uploadButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 0.5,
    borderColor: Colors.cta,
    minHeight: 44,
    minWidth: 44,
  },
  uploadButtonDisabled: {
    opacity: 0.45,
  },
  uploadButtonText: {
    fontSize: 13,
    fontWeight: '500',
    color: Colors.cta,
  },
  infoCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    margin: 16,
    padding: 14,
    backgroundColor: Colors.infoPale,
    borderRadius: 10,
    borderWidth: 0.5,
    borderColor: Colors.infoLight,
  },
  infoText: {
    flex: 1,
    fontSize: 13,
    color: Colors.info,
    lineHeight: 18,
  },
})
