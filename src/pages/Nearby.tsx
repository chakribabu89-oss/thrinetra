import { LocateFixed, MapPin, Navigation, Radar, RefreshCw, ShieldCheck, Users } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ScreenHeader } from '../components/MobileLayout';
import { StatusPill, Toggle } from '../components/UI';
import { useApp } from '../context/AppContext';
import { api, ApiError, type ApiNearbyMember, type ApiStationMatch } from '../lib/api';
import { getStoredAccessToken } from '../lib/session';

type LocationStatus = 'idle' | 'locating' | 'ready' | 'denied' | 'error';

interface CurrentLocation {
  latitude: number;
  longitude: number;
  accuracy: number | null;
  station: ApiStationMatch | null;
  updatedAt: string | null;
}

function formatDistance(distanceKm: number) {
  if (distanceKm < 1) return `${Math.max(1, Math.round(distanceKm * 1000))} m`;
  return `${distanceKm.toFixed(distanceKm < 10 ? 1 : 0)} km`;
}

function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase()).join('');
}

export default function Nearby() {
  const { settings, updateSettings, showToast, user, liveMode } = useApp();
  const token = getStoredAccessToken();
  const [radius, setRadius] = useState(1);
  const [sharing, setSharing] = useState(liveMode && settings.nearbyVisibility);
  const [status, setStatus] = useState<LocationStatus>('idle');
  const [location, setLocation] = useState<CurrentLocation | null>(null);
  const [members, setMembers] = useState<ApiNearbyMember[]>([]);
  const [error, setError] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);
  const radiusRef = useRef(radius);
  radiusRef.current = radius;

  const stopSharing = useCallback(async () => {
    setSharing(false);
    setStatus('idle');
    setLocation(null);
    setMembers([]);
    setError('');
    updateSettings({ nearbyVisibility: false, locationSharing: false });
    if (token) await api.clearNearbyLocation(token).catch(() => undefined);
  }, [token, updateSettings]);

  useEffect(() => {
    if (!liveMode || !sharing || !token) return;

    let active = true;
    let watchId: number | null = null;
    let lastUploadAt = 0;
    let lastPosition: { latitude: number; longitude: number } | null = null;

    setStatus('locating');
    setError('');

    const loadNearby = async () => {
      const result = await api.nearby(token, radiusRef.current);
      if (!active) return;
      setMembers(result.nearby);
      setLocation((current) => current ? {
        ...current,
        station: result.station,
        updatedAt: result.locationUpdatedAt,
      } : current);
      setStatus('ready');
      setError('');
    };

    const sendPosition = async (position: GeolocationPosition, force = false) => {
      if (!active) return;
      const latitude = position.coords.latitude;
      const longitude = position.coords.longitude;
      const now = Date.now();
      const movedMeters = lastPosition
        ? Math.hypot(
            (latitude - lastPosition.latitude) * 111320,
            (longitude - lastPosition.longitude) * 111320 * Math.cos((latitude * Math.PI) / 180),
          )
        : Infinity;
      if (!force && now - lastUploadAt < 30000 && movedMeters < 25) return;
      lastUploadAt = now;
      lastPosition = { latitude, longitude };

      try {
        const result = await api.updateNearbyLocation(token, {
          latitude,
          longitude,
          accuracy: position.coords.accuracy,
          nearbyVisibility: true,
        });
        if (!active) return;
        setLocation({
          latitude,
          longitude,
          accuracy: position.coords.accuracy,
          station: result.station,
          updatedAt: result.location.locationSharedAt,
        });
        await loadNearby();
      } catch (cause) {
        if (!active) return;
        if (cause instanceof ApiError && cause.status === 403) {
          setStatus('error');
          setError('A verified member account is required to appear in nearby searches.');
          setSharing(false);
          updateSettings({ nearbyVisibility: false, locationSharing: false });
          return;
        }
        setStatus('error');
        setError(cause instanceof Error ? cause.message : 'Could not update your location. Please retry.');
      }
    };

    const handleLocationError = (cause: GeolocationPositionError) => {
      if (!active) return;
      if (cause.code === 1) {
        setStatus('denied');
        setError('Location permission is off. Enable it for THRINETRA in Android or browser settings, then turn availability on again.');
        setSharing(false);
        updateSettings({ nearbyVisibility: false, locationSharing: false });
        if (token) void api.clearNearbyLocation(token).catch(() => undefined);
        return;
      }
      setStatus('error');
      setError(cause.code === 3
        ? 'Location is taking too long. Move near a window or turn on precise location, then retry.'
        : 'Your device could not provide a location. Check location services and retry.');
    };

    if (!navigator.geolocation) {
      setStatus('error');
      setError('This device or WebView does not provide geolocation.');
      return;
    }

    watchId = navigator.geolocation.watchPosition(
      (position) => { void sendPosition(position); },
      handleLocationError,
      { enableHighAccuracy: true, maximumAge: 30000, timeout: 20000 },
    );

    return () => {
      active = false;
      if (watchId !== null) navigator.geolocation.clearWatch(watchId);
    };
  }, [liveMode, sharing, token, refreshKey, updateSettings]);

  useEffect(() => {
    if (!liveMode || !sharing || !token || status !== 'ready') return;
    void api.nearby(token, radius)
      .then((result) => {
        setMembers(result.nearby);
        setLocation((current) => current ? { ...current, station: result.station, updatedAt: result.locationUpdatedAt } : current);
      })
      .catch((cause: unknown) => {
        if (cause instanceof ApiError && cause.status === 410) {
          setStatus('error');
          setError('Your location is stale. Tap Refresh to find nearby members again.');
        }
      });
  }, [radius, liveMode, sharing, token, status]);

  const changeSharing = (checked: boolean) => {
    if (!liveMode) {
      showToast('Sign in with a verified member account to use live nearby search.');
      return;
    }
    if (checked) {
      setSharing(true);
      updateSettings({ nearbyVisibility: true, locationSharing: true });
      setRefreshKey((value) => value + 1);
    } else {
      void stopSharing();
    }
  };

  const stationTitle = location?.station?.name
    ?? (status === 'ready' ? 'Outside Delhi Metro coverage' : 'No station matched');
  const locationDetail = status === 'locating'
    ? 'Acquiring your real device location…'
    : status === 'ready'
      ? `${location?.accuracy !== null && location?.accuracy !== undefined ? `±${Math.round(location.accuracy)} m accuracy · ` : ''}${location?.updatedAt ? `Updated ${new Date(location.updatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : 'Live location ready'}`
      : error || 'Turn on availability to share your current location.';

  return (
    <div className="screen nearby-screen">
      <ScreenHeader
        title="Nearby sisters"
        subtitle={`${user.shift} · ${user.line}`}
        back
        action={<span className={`header-live ${status === 'ready' && sharing ? '' : 'offline'}`}><i /> {status === 'ready' && sharing ? 'LIVE' : 'OFF'}</span>}
      />

      {!liveMode ? (
        <div className="empty-state nearby-empty">
          <Users size={34} />
          <h3>Sign in for live nearby search</h3>
          <p>Demo people and dummy map markers are not shown. Nearby results require a verified account, your real location and other real opted-in members.</p>
        </div>
      ) : (
        <>
          <section className="availability-card">
            <div className="availability-top">
              <span className="availability-icon"><Radar size={23} /></span>
              <div>
                <strong>Shift availability</strong>
                <p>{sharing ? 'You are discoverable to verified colleagues on your shift' : 'You are hidden from nearby searches'}</p>
              </div>
              <Toggle checked={sharing} onChange={changeSharing} label="Toggle nearby availability" />
            </div>
            <div className="radius-row">
              <span>Search radius</span>
              <div>{[1, 2, 5].map((value) => <button key={value} className={radius === value ? 'active' : ''} onClick={() => setRadius(value)}>{value} km</button>)}</div>
            </div>
          </section>

          <section className={`nearby-location-card ${status === 'error' || status === 'denied' ? 'has-error' : ''}`}>
            <span className="nearby-location-icon">{status === 'locating' ? <RefreshCw size={22} className="spin" /> : <MapPin size={22} />}</span>
            <div>
              <span className="eyebrow">YOUR REAL LOCATION</span>
              <strong>{stationTitle}</strong>
              <p>{locationDetail}</p>
            </div>
            <button className="nearby-refresh" onClick={() => setRefreshKey((value) => value + 1)} disabled={!sharing || status === 'locating'} aria-label="Refresh location and nearby results">
              <LocateFixed size={17} />
            </button>
          </section>

          {location?.station && status === 'ready' && (
            <a
              className="nearby-station-link"
              href={`https://www.google.com/maps/search/?api=1&query=${location.station.latitude},${location.station.longitude}`}
              target="_blank"
              rel="noreferrer"
            >
              <Navigation size={14} /> Directions to {location.station.name}
            </a>
          )}

          <div className="section-heading compact">
            <div><span className="eyebrow">NEAREST FIRST</span><h2>{status === 'ready' ? `${members.length} real colleague${members.length === 1 ? '' : 's'} nearby` : 'Live nearby results'}</h2></div>
            {status === 'ready' && <StatusPill tone="green"><ShieldCheck size={12} /> Verified</StatusPill>}
          </div>

          <div className="nearby-list">
            {status === 'ready' && members.map((member) => (
              <article className="nearby-card" key={member.id}>
                <span className="avatar nearby-avatar">{initials(member.username)}<i><ShieldCheck size={9} /></i></span>
                <div className="nearby-info">
                  <div><strong>{member.username}</strong><span>{formatDistance(member.distanceKm)}</span></div>
                  <p>{member.metroLine} · {member.stationName ?? 'Station not matched'}</p>
                  <small><i /> {member.shift.replace('_', ' ')} · location updated {new Date(member.locationUpdatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</small>
                </div>
              </article>
            ))}

            {status === 'ready' && members.length === 0 && (
              <div className="empty-state nearby-empty">
                <Users size={32} />
                <h3>No real colleagues within {radius} km</h3>
                <p>Only verified members on your shift who opted in and shared a recent location appear here. Try a larger radius or check back later.</p>
              </div>
            )}

            {status === 'idle' && sharing && (
              <div className="empty-state nearby-empty"><LocateFixed size={32} /><h3>Location is off</h3><p>Turn on shift availability to find real nearby colleagues.</p></div>
            )}

            {(status === 'denied' || status === 'error') && (
              <div className="empty-state nearby-empty"><MapPin size={32} /><h3>{status === 'denied' ? 'Location permission needed' : 'Location unavailable'}</h3><p>{error}</p></div>
            )}
          </div>

          <div className="notice notice-blue">
            <ShieldCheck size={18} />
            <span>Only real, opted-in, verified members on the same shift appear. Exact coordinates are never returned. Location updates while this screen is open and stored results expire after 15 minutes.</span>
          </div>
        </>
      )}
    </div>
  );
}
