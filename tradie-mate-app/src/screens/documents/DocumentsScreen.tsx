import React, { useCallback, useEffect, useState } from 'react'
import { AccessibilityInfo, ActivityIndicator, Alert, RefreshControl, View } from 'react-native'
import { format } from 'date-fns'
import { pick, types, errorCodes, isErrorWithCode } from '@react-native-documents/picker'
import {
  AppText,
  Banner,
  Button,
  EmptyState,
  ListGroup,
  ListRow,
  NavHeader,
  Screen,
  ScreenFooter,
  StatusText,
  makeStyles,
  useTheme,
  type StatusTone,
} from '@tradiemate/ui-native'
import api from '../../services/apiService'
import { useNetworkState } from '../../hooks/useNetworkState'
import { ActionSheet } from '../../components/shared/ActionSheet'

interface TradeDocument {
  id: string
  docType: string
  status: 'PENDING' | 'UNDER_REVIEW' | 'VERIFIED' | 'EXPIRING_SOON' | 'EXPIRED' | 'REJECTED'
  expiresAt?: string
  /** GET /documents `issuingAuthority`, e.g. "QBCC". */
  issuingAuthority?: string | null
  verifiedAt?: string
  hasFile?: boolean
  filePath?: string | null
  createdAt: string
}

const DOC_TYPE_LABELS: Record<string, string> = {
  TRADE_LICENCE: 'Trade Licence',
  PUBLIC_LIABILITY_INSURANCE: 'Public Liability Insurance',
  WHITE_CARD: 'White Card',
  POLICE_CHECK: 'Police Check',
  WORKERS_COMPENSATION: 'Workers Compensation',
  OTHER: 'Other Document',
}

const STATUS_META: Record<TradeDocument['status'], { label: string; tone: StatusTone }> = {
  VERIFIED: { label: 'Checked', tone: 'positive' },
  PENDING: { label: 'Pending review', tone: 'warning' },
  UNDER_REVIEW: { label: 'Under review', tone: 'warning' },
  EXPIRING_SOON: { label: 'Expiring soon', tone: 'warning' },
  EXPIRED: { label: 'Expired', tone: 'danger' },
  REJECTED: { label: 'Rejected', tone: 'danger' },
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

const shortDate = (iso: string) => format(new Date(iso), 'd MMM yyyy')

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

function documentSubtitle(doc: TradeDocument | undefined): string {
  if (!doc) return 'Tap to upload'
  if (doc.expiresAt) {
    if (doc.status === 'EXPIRED') return `Expired ${shortDate(doc.expiresAt)}`
    const issuer = doc.issuingAuthority?.trim()
    // Board: "QBCC · to 14 Aug 2027"; date only when the issuer is not on file.
    return issuer ? `${issuer} · to ${shortDate(doc.expiresAt)}` : `to ${shortDate(doc.expiresAt)}`
  }
  return `Uploaded ${shortDate(doc.createdAt)}`
}

export function DocumentsScreen({ navigation }: any) {
  const styles = useStyles()
  const { colors } = useTheme()
  const [documents, setDocuments] = useState<TradeDocument[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [uploadingType, setUploadingType] = useState<string | null>(null)
  const [choosingDocType, setChoosingDocType] = useState(false)
  const { isConnected } = useNetworkState()
  const offline = isConnected === false

  const fetchDocuments = useCallback(async () => {
    setLoadError(false)
    try {
      const res = (await api.get('/documents')) as any
      setDocuments(res?.data?.documents ?? [])
    } catch {
      setLoadError(true)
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
      setChoosingDocType(false)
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

  const getDocumentForType = (docType: string) => documents.find((d) => d.docType === docType)
  const expiredDoc = documents.find((d) => d.status === 'EXPIRED')

  const header = <NavHeader title="Documents" onLeadingPress={() => navigation.goBack()} />

  if (loading) {
    return (
      <Screen header={header}>
        <View style={styles.centered}>
          <ActivityIndicator size="large" color={colors.accent} accessibilityLabel="Loading documents" />
        </View>
      </Screen>
    )
  }

  return (
    <Screen
      scroll
      contentStyle={styles.content}
      header={header}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.accent} />}
      footer={
        <ScreenFooter>
          <AppText variant="caption" tone="subtle" style={styles.footerNote}>
            We review new uploads within 1 to 2 business days. Tradies with expired documents are paused from new bookings.
          </AppText>
          <Button
            label="Upload document"
            size="lg"
            disabled={offline || uploadingType !== null}
            loading={uploadingType !== null}
            accessibilityHint={offline ? 'Connect to upload' : 'Choose which document to upload'}
            onPress={() => setChoosingDocType(true)}
          />
        </ScreenFooter>
      }
    >
      <AppText variant="bodySm" tone="muted">
        Keep these current to receive jobs.
      </AppText>

      {offline ? (
        <Banner tone="neutral" title="Connect to upload" message="Reconnect to choose and upload a document." />
      ) : null}

      {expiredDoc ? (
        <View accessibilityLiveRegion="polite">
          <Banner
            tone="danger"
            title={`${DOC_TYPE_LABELS[expiredDoc.docType] ?? 'Document'} has expired`}
            message="New jobs are paused until you upload a current one."
          />
        </View>
      ) : null}

      {loadError ? (
        <EmptyState
          title="Couldn’t load documents"
          message="Check your connection and try again."
          actionLabel="Try again"
          onActionPress={fetchDocuments}
        />
      ) : (
        <ListGroup>
          {REQUIRED_DOC_TYPES.map((docType, index) => {
            const doc = getDocumentForType(docType)
            const label = DOC_TYPE_LABELS[docType]
            const status = doc ? STATUS_META[doc.status] : { label: 'Not uploaded', tone: 'neutral' as StatusTone }
            const busy = uploadingType === docType
            return (
              <ListRow
                key={docType}
                title={label}
                subtitle={documentSubtitle(doc)}
                size="lg"
                divider={index < REQUIRED_DOC_TYPES.length - 1}
                disabled={offline || uploadingType !== null}
                onPress={() => handleUpload(docType)}
                accessibilityLabel={`${doc ? 'Replace' : 'Upload'} ${label}`}
                accessibilityHint={offline ? 'Connect to upload' : 'Choose a JPEG, PNG, WEBP, or PDF up to 20 MB'}
                trailing={
                  busy ? (
                    <ActivityIndicator size="small" color={colors.accent} />
                  ) : (
                    <StatusText label={status.label} tone={status.tone} />
                  )
                }
              />
            )
          })}
        </ListGroup>
      )}

      <ActionSheet
        visible={choosingDocType}
        title="Which document?"
        options={REQUIRED_DOC_TYPES.map((docType) => ({
          label: DOC_TYPE_LABELS[docType],
          onPress: () => handleUpload(docType),
        }))}
        onClose={() => setChoosingDocType(false)}
      />
    </Screen>
  )
}

const useStyles = makeStyles((t) => ({
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingVertical: t.space.xxl },
  content: { paddingTop: t.space.m, paddingBottom: t.space.xl, gap: t.space.m },
  footerNote: { lineHeight: 18 },
}))
