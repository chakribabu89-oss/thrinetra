import { ArrowUpRight, Compass, History, LocateFixed, MapPin, Navigation, Phone, Radar, RefreshCw, ShieldCheck, Users } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { ScreenHeader } from '../components/MobileLayout';
import { Modal, StatusPill, Toggle } from '../components/UI';
import { useApp } from '../context/AppContext';
import { useCall } from '../context/CallContext';
import { api, ApiError, type ApiNearbyMember, type ApiStationMatch } from '../lib/api';
import { getStoredAccessToken } from '../lib/session';
import { getNativeBridge } from '../native';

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

function formatShift(shift: string) {
  return shift.replace('_', ' ');
}

function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase()).join('');
}

function memberColor(member: ApiNearbyMember, index: number) {
  const line = member.metroLine.toLowerCase();
  if (line.includes('blue')) return '#8fc7ff';
  if (line.includes('yellow')) return '#f4d35e';
  if (line.includes('red')) return '#ff8d96';
  if (line.includes('green')) return '#7ee2a8';
  if (line.includes('violet')) return '#c4a7ff';
  if (line.includes('pink')) return '#ff9fd5';
  if (line.includes('magenta')) return '#f0a7ff';
  return ['#8fc7ff', '#f4d35e', '#ff8d96', '#7ee2a8', '#c4a7ff'][index % 5];
}

function markerPosition(member: ApiNearbyMember, radiusKm: number) {
  const angle = member.bearingDegrees * Math.PI / 180;
  const ratio = Math.min(1, member.distanceM / (radiusKm * 1000));
  return {
    x: 50 + Math.sin(angle) * ratio * 38,
    y: 50 - Math.cos(angle) * ratio * 38,
  };
}

function openMapUrl(url: string) {
  const opened = window.open(url, '_blank', 'noopener,noreferrer');
  if (!opened) throw new Error('Your browser blocked the map. Allow pop-ups and try again.');
}

export default function Nearby() {
  const { settings, updateSettings, showToast, user, liveMode, socket } = useApp();
  const { startCall } = useCall();
  const token = getStoredAccessToken();
  const [radius, setRadius] = useState(1);
  const [sharing, setSharing] = useState(liveMode && settings.nearbyVisibility);
  const [status, setStatus] = useState<LocationStatus>('idle');
  const [location, setLocation] = useState<CurrentLocation | null>(null);
  const [members, setMembers] = useState<ApiNearbyMember[]>([]);
  const [serverShift, setServerShift] = useState<string | null>(null);
  const [selected, setSelected] = useState<ApiNearbyMember | null>(null);
  const [error, setError] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);
  const radiusRef = useRef(radius);
  radiusRef.current = radius;

  const stopSharing = useCallback(async () => {
    setSharing(false);
    setStatus('idle');
    setLocation(null);
    setMembers([]);
    setSelected(null);
    setError('');
    updateSettings({ nearbyVisibility: false, locationSharing: false });
    if (token) await api.clearNearbyLocation(token).catch(() => undefined);
  }, [token, updateSettings]);

  useEffect(() => {
    if (!liveMode || !sharing || !token) return;

    let active = true;
    setStatus('locating');
    setError('');

    const loadNearby = async () => {
      const result = await api.nearby(token, radiusRef.current);
      if (!active) return;
      setMembers(result.nearby);
      setServerShift(result.shift);
      setLocation((current) => current ? {
        ...current,
        station: result.station,
        updatedAt: result.locationUpdatedAt,
      } : current);
      setStatus('ready');
      setError('');
    };

    const sendPosition = async (position: GeolocationPosition) => {
      if (!active) return;
      try {
        const result = await api.updateNearbyLocation(token, {
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          accuracy: position.coords.accuracy,
          nearbyVisibility: true,
        });
        if (!active) return;
        setLocation({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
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

    navigator.geolocation.getCurrentPosition(
      (position) => { void sendPosition(position); },
      handleLocationError,
      { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 },
    );

    return () => { active = false; };
  }, [liveMode, sharing, token, refreshKey, updateSettings]);

  useEffect(() => {
    if (!liveMode || !sharing || !token || status !== 'ready') return;
    void api.nearby(token, radius)
      .then((result) => {
        setMembers(result.nearby);
        setServerShift(result.shift);
        setLocation((current) => current ? { ...current, station: result.station, updatedAt: result.locationUpdatedAt } : current);
      })
      .catch((cause: unknown) => {
        if (cause instanceof ApiError && cause.status === 400) {
          setStatus('error');
          setError('Location is not stored. Tap Refresh to find nearby members again.');
        }
      });
  }, [radius, liveMode, sharing, token, status]);

  useEffect(() => {
    if (!socket || !liveMode || !sharing || !token || status !== 'ready') return;
    const refresh = () => {
      void api.nearby(token, radiusRef.current)
        .then((result) => {
          setMembers(result.nearby);
          setServerShift(result.shift);
          setLocation((current) => current ? { ...current, station: result.station, updatedAt: result.locationUpdatedAt } : current);
        })
        .catch(() => undefined);
    };
    socket.on('nearby:changed', refresh);
    return () => { socket.off('nearby:changed', refresh); };
  }, [socket, liveMode, sharing, token, status]);

  const changeSharing = (checked: boolean) => {
    if (!liveMode) {
      showToast('Sign in with a verified member account to use live nearby search.');
      return;
    }
    if (checked) {
      try { getNativeBridge()?.ensureCallNotificationPermission?.(); } catch { /* Browser or older APK: notification permission is handled by the platform. */ }
      setSharing(true);
      updateSettings({ nearbyVisibility: true, locationSharing: true });
      setRefreshKey((value) => value + 1);
    } else {
      void stopSharing();
    }
  };

  const stationTitle = location?.station?.name
    ?? (status === 'ready' ? 'Outside Delhi Metro coverage' : 'No station matched');
  const matchingShift = formatShift(serverShift ?? user.shift);
  const locationDetail = status === 'locating'
    ? 'Acquiring your real device location…'
    : status === 'ready'
      ? `${location?.accuracy !== null && location?.accuracy !== undefined ? `±${Math.round(location.accuracy)} m accuracy · ` : ''}${location?.updatedAt ? `Updated ${new Date(location.updatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : 'Live location ready'}`
      : error || 'Turn on availability to share your current location.';

  const openDirections = (member: ApiNearbyMember) => {
    if (!location) return;
    const target = member.navigationTarget;
    const url = `https://www.google.com/maps/dir/?api=1&origin=${location.latitude},${location.longitude}&destination=${target.latitude},${target.longitude}&travelmode=walking`;
    try {
      openMapUrl(url);
      if (target.approximate) showToast('Opening the approximate nearby area. Exact member location stays private.');
    } catch (cause) {
      showToast(cause instanceof Error ? cause.message : 'Could not open directions.');
    }
  };

  const openMemberCall = (member: ApiNearbyMember) => {
    setSelected(null);
    void startCall({ id: member.id, username: member.username });
  };

  return (
    <div className="screen nearby-screen">
      <ScreenHeader
        title="Nearby sisters"
        subtitle={`${matchingShift} · ${user.line}`}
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
                <p>{sharing ? `Discoverable to verified colleagues on ${matchingShift}` : 'You are hidden from nearby searches'}</p>
              </div>
              <Toggle checked={sharing} onChange={changeSharing} label="Toggle nearby availability" />
            </div>
            <div className="radius-row">
              <span>Matching {matchingShift}</span>
              <div>{[1, 2, 5].map((value) => <button key={value} className={radius === value ? 'active' : ''} onClick={() => setRadius(value)}>{value} km</button>)}</div>
            </div>
          </section>
          <Link to="/app/calls" className="nearby-station-link"><History size={14} /> Call history & missed calls</Link>

          <section className="nearby-map" aria-label="Map of real nearby colleagues">
            <div className="map-grid" />
            <div className="map-road road-one" /><div className="map-road road-two" /><div className="map-road road-three" />
            <div className="map-radius-ring" />
            <div className="map-station"><MapPin size={14} /> {status === 'ready' ? stationTitle : 'Shared location map'}</div>
            <div className="map-you"><span /><small>You</small></div>
            {status === 'ready' && members.slice(0, 8).map((member, index) => {
              const position = markerPosition(member, radius);
              const color = memberColor(member, index);
              return (
                <button
                  key={member.id}
                  className="map-person"
                  style={{ left: `${position.x}%`, top: `${position.y}%`, '--avatar-color': color } as CSSProperties}
                  onClick={() => setSelected(member)}
                  aria-label={`View ${member.username}, ${formatDistance(member.distanceKm)} away`}
                  title={`${member.username} · ${formatDistance(member.distanceKm)}`}
                >
                  {initials(member.username)}
                </button>
              );
            })}
            {status !== 'ready' && (
              <div className="map-empty-overlay">
                <LocateFixed size={25} />
                <strong>{status === 'locating' ? 'Finding your location…' : 'Map is off'}</strong>
                <span>{status === 'locating' ? 'Real markers appear after location sharing starts.' : 'Turn on shift availability to show real nearby colleagues.'}</span>
              </div>
            )}
            <div className="map-radius"><i /> {radius} km radius</div>
            <div className="map-controls">
              <button aria-label="Recenter on my location" onClick={() => showToast('Map centered on your shared location.')}><LocateFixed size={18} /></button>
              <button aria-label="Open my location in Maps" onClick={() => {
                if (!location) { showToast('Turn on availability to open your shared location.'); return; }
                try { openMapUrl(`https://www.google.com/maps/search/?api=1&query=${location.latitude},${location.longitude}`); }
                catch (cause) { showToast(cause instanceof Error ? cause.message : 'Could not open Maps.'); }
              }}><Navigation size={18} /></button>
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
            {status === 'ready' && <StatusPill tone="green"><ShieldCheck size={12} /> {matchingShift}</StatusPill>}
          </div>

          <div className="nearby-list">
            {status === 'ready' && members.map((member, index) => (
              <article className="nearby-card" key={member.id}>
                <span className="avatar nearby-avatar" style={{ background: `${memberColor(member, index)}22`, color: memberColor(member, index) }}>{initials(member.username)}<i><ShieldCheck size={9} /></i></span>
                <div className="nearby-info">
                  <div><strong>{member.username}</strong><span>{formatDistance(member.distanceKm)}</span></div>
                  <p>{member.metroLine} · {member.stationName ?? 'Station not matched'}</p>
                  <small><i /> Available on {formatShift(member.shift)}</small>
                </div>
                <div className="nearby-actions">
                  <button className="call-button" onClick={() => openMemberCall(member)} aria-label={`Call ${member.username}`}><Phone size={17} /></button>
                  <button onClick={() => openDirections(member)} aria-label={`Directions to ${member.username}`}><ArrowUpRight size={18} /></button>
                </div>
              </article>
            ))}

            {status === 'ready' && members.length === 0 && (
              <div className="empty-state nearby-empty">
                <Users size={32} />
                <h3>No real colleagues on {matchingShift} within {radius} km</h3>
                <p>Only verified members on your saved shift who opted in and shared their location appear here. Try a larger radius or check back later.</p>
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
            <span>Only real, opted-in, verified members on your saved shift appear, in any state. Map markers use distance and bearing; exact coordinates are never returned. Calls are encrypted peer-to-peer audio and require the other member to answer.</span>
          </div>
        </>
      )}

      <Modal open={Boolean(selected)} onClose={() => setSelected(null)} title="Nearby colleague">
        {selected && (
          <div className="nearby-member-detail">
            <span className="avatar call-avatar" style={{ background: `${memberColor(selected, 0)}22`, color: memberColor(selected, 0) }}>{initials(selected.username)}</span>
            <h3>{selected.username}</h3>
            <p>{selected.metroLine} · {selected.stationName ?? 'Station not matched'}</p>
            <div className="nearby-detail-stats">
              <span><Compass size={15} /> {formatDistance(selected.distanceKm)} away</span>
              <span><ShieldCheck size={15} /> {formatShift(selected.shift)}</span>
            </div>
            <div className="nearby-detail-actions">
              <button className="button button-primary" onClick={() => openMemberCall(selected)}><Phone size={17} /> Audio call</button>
              <button className="button button-secondary" onClick={() => openDirections(selected)}><Navigation size={17} /> Directions</button>
            </div>
            <p className="micro-disclaimer">Exact location is hidden. Directions open the nearest station when close enough, otherwise an approximate nearby area.</p>
          </div>
        )}
      </Modal>
    </div>
  );
}
