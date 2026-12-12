import React, { useCallback, useEffect, useState } from 'react'
import { ActivityIndicator, Alert, Modal, RefreshControl, View } from 'react-native'
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons'
import {
  AppText,
  Button,
  EmptyState,
  NavHeader,
  Screen,
  TextField,
  makeStyles,
  useTheme,
} from '@tradiemate/ui-native'
import api from '../../services/apiService'

interface Review {
  id: string
  rating: number
  title?: string
  body: string
  jobType?: string
  replyBody?: string
  repliedAt?: string
  createdAt: string
}

function StarRating({ rating, size = 16 }: { rating: number; size?: number }) {
  const { colors } = useTheme()
  const styles = useStyles()
  return (
    <View style={styles.stars} accessibilityLabel={`${rating} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((star) => (
        <MaterialCommunityIcons
          key={star}
          name={star <= rating ? 'star' : 'star-outline'}
          size={size}
          color={star <= rating ? colors.warnDot : colors.hairlineStrong}
        />
      ))}
    </View>
  )
}

function getRelativeTime(dateStr: string): string {
  const diff = Date.now() - new Date(dateStr).getTime()
  const days = Math.floor(diff / 86400000)
  if (days === 0) return 'Today'
  if (days === 1) return 'Yesterday'
  if (days < 30) return `${days} days ago`
  const months = Math.floor(days / 30)
  return months === 1 ? '1 month ago' : `${months} months ago`
}

export function ReviewsScreen({ navigation }: any) {
  const styles = useStyles()
  const { colors } = useTheme()
  const [reviews, setReviews] = useState<Review[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [replyModal, setReplyModal] = useState<{ visible: boolean; reviewId: string } | null>(null)
  const [replyText, setReplyText] = useState('')
  const [replying, setReplying] = useState(false)

  const fetchReviews = useCallback(async () => {
    try {
      const res = await api.get('/reviews')
      setReviews(res.data?.reviews ?? [])
    } catch (err: any) {
      Alert.alert('Error', err?.message || err?.response?.data?.error?.message || 'Failed to load reviews.')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    fetchReviews()
  }, [fetchReviews])

  const onRefresh = useCallback(() => {
    setRefreshing(true)
    fetchReviews()
  }, [fetchReviews])

  const submitReply = useCallback(async () => {
    if (!replyModal?.reviewId || !replyText.trim()) return
    try {
      setReplying(true)
      await api.patch(`/reviews/${replyModal.reviewId}/reply`, { responseText: replyText.trim() })
      setReviews((prev) =>
        prev.map((r) =>
          r.id === replyModal.reviewId
            ? { ...r, replyBody: replyText.trim(), repliedAt: new Date().toISOString() }
            : r,
        ),
      )
      setReplyModal(null)
      setReplyText('')
    } catch (err: any) {
      Alert.alert('Error', err?.message || err?.response?.data?.error?.message || 'Failed to submit reply.')
    } finally {
      setReplying(false)
    }
  }, [replyModal, replyText])

  const avgRating = reviews.length
    ? reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length
    : 0

  const header = (
    <NavHeader
      title="Reviews"
      onLeadingPress={() => navigation.goBack()}
    />
  )

  if (loading) {
    return (
      <Screen scroll={false} header={header}>
        <View style={styles.centered}>
          <ActivityIndicator size="large" color={colors.accent} />
        </View>
      </Screen>
    )
  }

  return (
    <Screen
      header={header}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.accent} />
      }
    >
      {reviews.length > 0 ? (
        <View style={styles.summaryCard}>
          <View style={styles.summaryLeft}>
            <AppText variant="hero" tabular>
              {avgRating.toFixed(1)}
            </AppText>
            <StarRating rating={Math.round(avgRating)} size={18} />
            <AppText variant="caption" tone="muted">
              {reviews.length} {reviews.length === 1 ? 'review' : 'reviews'}
            </AppText>
          </View>
          <View style={styles.ratingBars}>
            {[5, 4, 3, 2, 1].map((star) => {
              const count = reviews.filter((r) => r.rating === star).length
              const pct = reviews.length > 0 ? (count / reviews.length) * 100 : 0
              return (
                <View key={star} style={styles.ratingBarRow}>
                  <AppText variant="caption" tone="muted" tabular style={styles.barLabel}>
                    {star}
                  </AppText>
                  <View style={styles.ratingBarTrack}>
                    <View style={[styles.ratingBarFill, { width: `${pct}%` as any }]} />
                  </View>
                  <AppText variant="caption" tone="muted" tabular style={styles.barCount}>
                    {count}
                  </AppText>
                </View>
              )
            })}
          </View>
        </View>
      ) : null}

      {reviews.length === 0 ? (
        <View style={styles.emptyWrap}>
          <EmptyState
            icon="star"
            title="No Reviews Yet"
            message="Reviews appear here after customers rate completed jobs."
          />
        </View>
      ) : (
        <View style={styles.list}>
          {reviews.map((item, idx) => (
            <View
              key={item.id}
              style={[styles.reviewRow, idx < reviews.length - 1 && styles.reviewDivider]}
            >
              <View style={styles.reviewHeader}>
                <StarRating rating={item.rating} />
                <AppText variant="caption" tone="subtle">
                  {getRelativeTime(item.createdAt)}
                </AppText>
              </View>
              {item.title ? (
                <AppText variant="bodyStrong" style={styles.reviewTitle}>
                  {item.title}
                </AppText>
              ) : null}
              <AppText variant="bodySm" style={styles.reviewBody}>
                {item.body}
              </AppText>
              {item.jobType ? (
                <AppText variant="caption" tone="muted" style={styles.jobType}>
                  {item.jobType}
                </AppText>
              ) : null}

              {item.replyBody ? (
                <View style={styles.replyBox}>
                  <AppText variant="caption" weight="500" tone="accent">
                    Your Reply
                  </AppText>
                  <AppText variant="label" tone="muted">
                    {item.replyBody}
                  </AppText>
                </View>
              ) : (
                <View style={styles.replyBtnWrap}>
                  <Button
                    label="Reply to Review"
                    variant="secondary"
                    size="sm"
                    fullWidth={false}
                    onPress={() => {
                      setReplyModal({ visible: true, reviewId: item.id })
                      setReplyText('')
                    }}
                  />
                </View>
              )}
            </View>
          ))}
        </View>
      )}

      {replyModal ? (
        <Modal
          visible={replyModal.visible}
          transparent
          animationType="fade"
          onRequestClose={() => setReplyModal(null)}
        >
          <View style={styles.modalOverlay}>
            <View style={styles.modalSheet}>
              <AppText variant="subtitle" accessibilityRole="header">
                Reply to Review
              </AppText>
              <TextField
                label="Your reply"
                placeholder="Thank you for your feedback..."
                multiline
                numberOfLines={4}
                value={replyText}
                onChangeText={setReplyText}
                autoFocus
              />
              <View style={styles.modalActions}>
                <View style={styles.modalBtn}>
                  <Button label="Cancel" variant="secondary" onPress={() => setReplyModal(null)} />
                </View>
                <View style={styles.modalBtn}>
                  <Button
                    label="Send Reply"
                    onPress={submitReply}
                    disabled={!replyText.trim() || replying}
                    loading={replying}
                  />
                </View>
              </View>
            </View>
          </View>
        </Modal>
      ) : null}
    </Screen>
  )
}

const useStyles = makeStyles((t) => ({
  centered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  stars: {
    flexDirection: 'row',
    gap: 2,
  },
  summaryCard: {
    flexDirection: 'row',
    gap: t.space.l,
    marginTop: t.space.m,
    padding: t.space.ml,
    borderRadius: t.radius.card,
    backgroundColor: t.colors.fill,
  },
  summaryLeft: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: t.space.xs,
    minWidth: 92,
  },
  ratingBars: {
    flex: 1,
    justifyContent: 'center',
    gap: 6,
  },
  ratingBarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space.s,
  },
  barLabel: {
    width: 14,
    textAlign: 'right',
  },
  ratingBarTrack: {
    flex: 1,
    height: 6,
    borderRadius: 3,
    backgroundColor: t.colors.track,
    overflow: 'hidden',
  },
  ratingBarFill: {
    height: '100%',
    backgroundColor: t.colors.warnDot,
    borderRadius: 3,
  },
  barCount: {
    width: 22,
    textAlign: 'right',
  },
  emptyWrap: {
    paddingTop: t.space.xl,
  },
  list: {
    marginTop: t.space.m,
  },
  reviewRow: {
    paddingVertical: t.space.m,
    gap: t.space.xs,
  },
  reviewDivider: {
    borderBottomWidth: 1,
    borderBottomColor: t.colors.hairline,
  },
  reviewHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  reviewTitle: {
    marginTop: t.space.xs,
  },
  reviewBody: {
    marginTop: 2,
  },
  jobType: {
    marginTop: t.space.xs,
  },
  replyBox: {
    marginTop: t.space.s,
    padding: t.space.sm,
    borderRadius: t.radius.control,
    backgroundColor: t.colors.fill,
    gap: 2,
  },
  replyBtnWrap: {
    marginTop: t.space.s,
    alignItems: 'flex-start',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    paddingHorizontal: t.size.screenPadding,
  },
  modalSheet: {
    backgroundColor: t.colors.bg,
    borderRadius: t.radius.panel,
    padding: t.space.l,
    gap: t.space.m,
  },
  modalActions: {
    flexDirection: 'row',
    gap: t.space.sm,
  },
  modalBtn: {
    flex: 1,
  },
}))
