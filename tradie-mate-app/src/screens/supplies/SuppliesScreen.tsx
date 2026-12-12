import React, { useCallback, useEffect, useState } from 'react'
import { ActivityIndicator, Alert, Linking, View } from 'react-native'
import {
  AppText,
  Banner,
  EmptyState,
  ListRow,
  NavHeader,
  Screen,
  StatusText,
  makeStyles,
  useTheme,
} from '@tradiemate/ui-native'
import api from '../../services/apiService'

interface Supplier {
  id: string
  name: string
  address: string
  latitude: number
  longitude: number
  rating?: number
  openNow?: boolean
  types: string[]
  distanceMeters: number
  isTradeFocused: boolean
}

function formatDistance(meters: number): string {
  if (meters < 1000) return `${meters}m`
  return `${(meters / 1000).toFixed(1)}km`
}

export function SuppliesScreen({ navigation }: any) {
  const styles = useStyles()
  const { colors } = useTheme()
  const [suppliers, setSuppliers] = useState<Supplier[]>([])
  const [loading, setLoading] = useState(false)
  const [locationLoading, setLocationLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const fetchSuppliers = useCallback(async (lat: number, lng: number, query?: string) => {
    setLoading(true)
    setError(null)
    try {
      const params = new URLSearchParams({
        lat: String(lat),
        lng: String(lng),
        radius: '5000',
        ...(query ? { query } : {}),
      })
      const res = await api.get(`/supplies/search?${params.toString()}`)
      setSuppliers(res.data?.suppliers ?? [])
    } catch (err: any) {
      setError(err?.message || err?.response?.data?.error?.message || 'Failed to search for suppliers.')
    } finally {
      setLoading(false)
    }
  }, [])

  const getUserLocation = useCallback(async () => {
    setLocationLoading(true)
    setError(null)

    try {
      const Geolocation = require('@react-native-community/geolocation').default
      Geolocation.getCurrentPosition(
        (pos: any) => {
          setLocationLoading(false)
          fetchSuppliers(pos.coords.latitude, pos.coords.longitude)
        },
        () => {
          setLocationLoading(false)
          setError('Location permission is required to find nearby supplies. Please enable in Settings.')
        },
        { enableHighAccuracy: true, timeout: 10000 },
      )
    } catch {
      setLocationLoading(false)
      setError('Location services unavailable.')
    }
  }, [fetchSuppliers])

  useEffect(() => {
    getUserLocation()
  }, [getUserLocation])

  const openMaps = useCallback((supplier: Supplier) => {
    const url = `https://maps.google.com/maps?q=${supplier.latitude},${supplier.longitude}`
    Linking.openURL(url).catch(() => {
      Alert.alert('Error', 'Could not open maps application.')
    })
  }, [])

  const busy = locationLoading || loading

  return (
    <Screen
      header={
        <NavHeader
          title="Nearby Supplies"
          onLeadingPress={() => navigation.goBack()}
          actionLabel={busy ? undefined : 'Refresh'}
          onActionPress={getUserLocation}
        />
      }
    >
      {busy ? (
        <View style={styles.loadingRow}>
          <ActivityIndicator size="small" color={colors.accent} />
          <AppText variant="label" tone="muted">
            {locationLoading ? 'Finding your location...' : 'Searching nearby suppliers...'}
          </AppText>
        </View>
      ) : null}

      {error ? (
        <View style={styles.bannerWrap}>
          <Banner tone="danger" title={error} onPress={getUserLocation} accessibilityHint="Tap to retry" />
        </View>
      ) : null}

      {!busy && !error && suppliers.length === 0 ? (
        <View style={styles.emptyWrap}>
          <EmptyState
            icon="mapPin"
            title="No Suppliers Found"
            message="Try searching in a different area or check location permissions."
            actionLabel="Retry"
            onActionPress={getUserLocation}
          />
        </View>
      ) : (
        <View style={styles.list}>
          {suppliers.map((item, idx) => {
            const metaParts = [
              formatDistance(item.distanceMeters),
              item.rating ? `${item.rating.toFixed(1)}★` : null,
              item.isTradeFocused ? 'Trade' : null,
            ].filter(Boolean)
            return (
              <ListRow
                key={item.id}
                title={item.name}
                subtitle={`${item.address} · ${metaParts.join(' · ')}`}
                trailing={
                  item.openNow !== null && item.openNow !== undefined ? (
                    <StatusText
                      label={item.openNow ? 'Open' : 'Closed'}
                      tone={item.openNow ? 'positive' : 'danger'}
                    />
                  ) : undefined
                }
                chevron
                divider={idx < suppliers.length - 1}
                onPress={() => openMaps(item)}
              />
            )
          })}
        </View>
      )}
    </Screen>
  )
}

const useStyles = makeStyles((t) => ({
  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space.sm,
    paddingVertical: t.space.m,
  },
  bannerWrap: {
    marginTop: t.space.sm,
  },
  emptyWrap: {
    paddingTop: t.space.xl,
  },
  list: {
    marginTop: t.space.s,
  },
}))
