import { db } from '../config/db'
import { geocodedAddresses, routeCache } from '../db/schema/location'
import { eq, and, gt, isNull, ne, or } from 'drizzle-orm'

/** providerPlaceId of rows cached by the old "Brisbane Central" fallback; never a real place. */
const LEGACY_PLACEHOLDER_ID = 'mock_place_id'

function mapboxToken() {
  return process.env.MAPBOX_SECRET_TOKEN || process.env.MAPBOX_PUBLIC_TOKEN
}

export class MapboxService {
  private static getGeohash(lat: number, lng: number): string {
    // Generate a simple coordinate-based hash key rounded to 4 decimal places (~11 meters precision)
    return `${lat.toFixed(4)},${lng.toFixed(4)}`
  }

  /** A real Mapbox match, or null when there is no token, the call fails, or nothing matches. */
  static async geocodeAddress(address: string): Promise<{
    formattedAddress: string
    latitude: number
    longitude: number
    confidence: number
  } | null> {
    const normalized = address.trim().toLowerCase()

    // 1. Check cache first, skipping placeholders the old Brisbane fallback wrote
    const [cached] = await db
      .select()
      .from(geocodedAddresses)
      .where(and(
        eq(geocodedAddresses.normalizedAddress, normalized),
        or(isNull(geocodedAddresses.providerPlaceId), ne(geocodedAddresses.providerPlaceId, LEGACY_PLACEHOLDER_ID)),
      ))
      .limit(1)

    if (cached && cached.providerPlaceId !== LEGACY_PLACEHOLDER_ID) {
      return {
        formattedAddress: cached.formattedAddress,
        latitude: cached.latitudeMicro / 1000000,
        longitude: cached.longitudeMicro / 1000000,
        confidence: cached.confidence,
      }
    }

    // 2. Cache miss -> Mapbox. No token or no answer means no location.
    const token = mapboxToken()
    if (!token) return null

    let first: { id: string; place_name: string; center: [number, number]; relevance?: number } | undefined
    try {
      const url = `https://api.mapbox.com/geocoding/v5/mapbox.places/${encodeURIComponent(
        address
      )}.json?access_token=${token}&country=AU`
      const response = await fetch(url)
      if (!response.ok) {
        console.error(`Mapbox geocoding answered ${response.status}`)
        return null
      }
      const data = await response.json()
      first = data.features?.[0]
    } catch (err) {
      console.error('Mapbox geocoding call failed:', err)
      return null
    }
    if (!first) return null

    const result = {
      formattedAddress: first.place_name,
      latitude: first.center[1],
      longitude: first.center[0],
      confidence: Math.round((first.relevance || 1) * 100),
    }

    // 3. Save to database cache
    await db.insert(geocodedAddresses).values({
      normalizedAddress: normalized,
      formattedAddress: result.formattedAddress,
      latitudeMicro: Math.round(result.latitude * 1000000),
      longitudeMicro: Math.round(result.longitude * 1000000),
      confidence: result.confidence,
      provider: 'MAPBOX',
      providerPlaceId: first.id,
      updatedAt: new Date(),
    })

    return result
  }

  static async getDrivingRoute(
    origin: { latitude: number; longitude: number },
    destination: { latitude: number; longitude: number },
    profile: string = 'driving-traffic'
  ) {
    const originHash = this.getGeohash(origin.latitude, origin.longitude)
    const destHash = this.getGeohash(destination.latitude, destination.longitude)
    const now = new Date()

    // 1. Check route cache
    const [cached] = await db
      .select()
      .from(routeCache)
      .where(
        and(
          eq(routeCache.originGeohash, originHash),
          eq(routeCache.destinationGeohash, destHash),
          eq(routeCache.profile, profile),
          gt(routeCache.expiresAt, now)
        )
      )
      .limit(1)

    if (cached) {
      return {
        distanceMeters: cached.distanceMeters,
        durationSeconds: cached.durationSeconds,
        trafficDurationSeconds: cached.trafficDurationSeconds,
        polyline: cached.polyline,
        calculatedAt: cached.createdAt,
      }
    }

    // 2. Cache miss -> Mapbox. No token or no answer means no route.
    const token = mapboxToken()
    if (!token) return null

    let route: {
      distanceMeters: number
      durationSeconds: number
      trafficDurationSeconds: number
      polyline: string
      providerPayload: unknown
    }
    try {
      const coordinates = `${origin.longitude},${origin.latitude};${destination.longitude},${destination.latitude}`
      const url = `https://api.mapbox.com/directions/v5/mapbox/${profile}/${coordinates}?access_token=${token}&geometries=polyline`
      const response = await fetch(url)
      if (!response.ok) {
        console.error(`Mapbox Directions answered ${response.status}`)
        return null
      }
      const data = await response.json()
      const primary = data.routes?.[0]
      if (!primary) return null
      route = {
        distanceMeters: Math.round(primary.distance),
        durationSeconds: Math.round(primary.duration),
        trafficDurationSeconds: primary.duration_typical
          ? Math.round(primary.duration_typical)
          : Math.round(primary.duration),
        polyline: primary.geometry,
        providerPayload: data,
      }
    } catch (err) {
      console.error('Mapbox Directions call failed:', err)
      return null
    }

    // 3. Save to route cache with 5-minute expiration
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000)
    await db.insert(routeCache).values({
      originGeohash: originHash,
      destinationGeohash: destHash,
      profile,
      distanceMeters: route.distanceMeters,
      durationSeconds: route.durationSeconds,
      trafficDurationSeconds: route.trafficDurationSeconds,
      polyline: route.polyline,
      providerPayload: route.providerPayload,
      expiresAt,
    })

    return {
      distanceMeters: route.distanceMeters,
      durationSeconds: route.durationSeconds,
      trafficDurationSeconds: route.trafficDurationSeconds,
      polyline: route.polyline,
      calculatedAt: now,
    }
  }
}
