'use client';

import { FormEvent, useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import { TelemetryRecord, trackingAPI, TrackingItem } from '@/lib/api';
import { endAdminSession, hasAdminSession } from '@/lib/adminSession';

const DestinationPicker = dynamic(() => import('@/components/DestinationPicker'), { ssr: false });

const FleetMap = dynamic(() => import('@/components/FleetMap'), {
  ssr: false,
  loading: () => (
    <div style={{ height: '380px', display: 'grid', placeItems: 'center', background: '#eef0e9', color: '#697064', font: '12px Arial' }}>
      Connecting to Google Maps Philippines Live Server...
    </div>
  ),
});

type FleetVehicle = {
  id: string;
  plateNumber: string;
  name: string;
  driver: string;
  vehicleData: string;
  customerName?: string;
  status: 'On route' | 'Idle' | 'Delayed';
  speed: number;
  destination: string;
  eta: string;
  progress: number;
  accent: string;
  lat: number;
  lng: number;
  destinationLat?: number;
  destinationLng?: number;
  databaseId?: number;
  lastSeenAt?: number;
  gpsDeviceId?: string;
  routeStartLat?: number;
  routeStartLng?: number;
};

const DEVICE_ONLINE_WINDOW_MS = 10_000;
const HENCE_TRACKER_DEVICE_ID = 'TRK-ESP32-001';
const HENCE_VEHICLE_PLATE = 'M16MUC';
const MIN_MOVING_SPEED_KMH = 0.5;

const emptyVehicle: FleetVehicle = {
  id: '',
  plateNumber: 'No vehicle selected',
  name: 'No vehicles available',
  driver: 'Add a vehicle to begin tracking',
  vehicleData: 'No GPS device connected',
  status: 'Idle',
  speed: 0,
  destination: 'No destination',
  eta: '—',
  progress: 0,
  accent: 'olive',
  lat: 6.72072,
  lng: 124.53307,
};

const navItems = [
  ['⌂', 'Overview'], ['◉', 'Live tracking'], ['▣', 'Vehicles'], ['◷', 'Deliveries'], ['◌', 'Drivers'], ['⌁', 'Reports'],
];

export default function DashboardPage() {
  const router = useRouter();
  const [authorized, setAuthorized] = useState(false);

  useEffect(() => {
    if (!hasAdminSession()) {
      router.replace('/login');
      return;
    }
    setAuthorized(true);
  }, [router]);

  if (!authorized) {
    return <main className="dashboard-auth-loading">Opening J. Casama Tracking Services…</main>;
  }

  return <Dashboard />;
}

function Dashboard() {
  const router = useRouter();
  const [currentTime, setCurrentTime] = useState<Date | null>(null);
  const [vehicles, setVehicles] = useState<FleetVehicle[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [activeNav, setActiveNav] = useState('Overview');
  const [apiConnected, setApiConnected] = useState(false);
  const [trackerStatus, setTrackerStatus] = useState('Waiting for GPS');
  const [networkStatus, setNetworkStatus] = useState('waiting');
  const [modemStatus, setModemStatus] = useState('waiting');
  const [cellularStatus, setCellularStatus] = useState('waiting');
  const [smsStatus, setSmsStatus] = useState('waiting');
  const [cellularSignal, setCellularSignal] = useState('not reported');
  const [showForm, setShowForm] = useState(false);
  const [showDestinationPicker, setShowDestinationPicker] = useState(false);
  const [editingVehicle, setEditingVehicle] = useState<FleetVehicle | null>(null);
  const [showAccount, setShowAccount] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [newVehicle, setNewVehicle] = useState({ plateNumber: '', driver: '', vehicleData: '', customerName: '', destination: '', destinationCoordinates: '' });
  const [lastUpdated, setLastUpdated] = useState('waiting for GPS');
  const vehiclesHydrated = useRef(false);
  const vehiclesRef = useRef(vehicles);
  const henceSyncStarted = useRef(false);
  const deletedDatabaseIds = useRef(new Set<number>());

  const selectedVehicleData = vehicles.find((vehicle) => vehicle.id === selectedId) ?? vehicles[0] ?? emptyVehicle;
  const selectedVehicle = {
    ...selectedVehicleData,
    destination: displayDestination(selectedVehicleData),
    eta: estimateEta(selectedVehicleData),
  };
  const activeVehicles = vehicles.filter((vehicle) => vehicle.status === 'On route').length;
  const delayedVehicles = vehicles.filter((vehicle) => vehicle.status === 'Delayed').length;
  const utilization = vehicles.length ? Math.round((activeVehicles / vehicles.length) * 100) : 0;
  const greeting = currentTime ? getTimeGreeting(currentTime) : 'Good morning';

  useEffect(() => {
    let timer: number;
    const updateClock = () => {
      const now = new Date();
      setCurrentTime(now);
      timer = window.setTimeout(updateClock, 1000 - now.getMilliseconds());
    };
    updateClock();
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    let active = true;
    const savedVehicles = window.localStorage.getItem('fleetflow-vehicles');
    const deletedVehicleIds = readDeletedVehicleIds();
    const loadVehicles = async () => {
      let loadedVehicles: FleetVehicle[] = [];
      if (savedVehicles) {
      try {
        const parsed = JSON.parse(savedVehicles) as FleetVehicle[];
        const valid = parsed.map((v) => ({
          ...v,
          gpsDeviceId: isHenceVehicle(v) ? HENCE_TRACKER_DEVICE_ID : v.gpsDeviceId,
          lat: typeof v.lat === 'number' && v.lat < 10 ? v.lat : 6.72072,
          lng: typeof v.lng === 'number' && v.lng > 123 ? v.lng : 124.53307,
        }));
        loadedVehicles = valid.filter((vehicle) => !deletedVehicleIds.has(vehicle.id));
      } catch {
        window.localStorage.removeItem('fleetflow-vehicles');
      }
      }
      try {
        const items = await trackingAPI.getItems();
        await purgeDeletedVehicleItems(items, deletedVehicleIds, deletedDatabaseIds.current);
        const databaseVehicles = items.map(parseVehicleItem)
          .filter((vehicle): vehicle is FleetVehicle => vehicle !== null)
          .filter((vehicle) => !deletedVehicleIds.has(vehicle.id));
        const localHenceVehicle = loadedVehicles.find(isHenceVehicle);
        let databaseHenceVehicle = databaseVehicles.find(isHenceVehicle);

        if (localHenceVehicle && !databaseHenceVehicle && hasSavedDestination(localHenceVehicle.destination) && !henceSyncStarted.current) {
          henceSyncStarted.current = true;
          try {
            const item = await trackingAPI.createItem({
              title: localHenceVehicle.plateNumber,
              description: JSON.stringify({
                vehicle_id: localHenceVehicle.id,
                driver: localHenceVehicle.driver,
                vehicle_data: localHenceVehicle.vehicleData,
                customer_name: localHenceVehicle.customerName ?? '',
                destination: localHenceVehicle.destination,
                destination_latitude: localHenceVehicle.destinationLat,
                destination_longitude: localHenceVehicle.destinationLng,
                latitude: localHenceVehicle.lat,
                longitude: localHenceVehicle.lng,
                route_start_latitude: localHenceVehicle.routeStartLat,
                route_start_longitude: localHenceVehicle.routeStartLng,
              }),
              status: localHenceVehicle.status === 'On route' ? 'in_progress' : 'pending',
              priority: 'medium',
            });
            databaseHenceVehicle = parseVehicleItem(item) ?? undefined;
            if (databaseHenceVehicle) databaseVehicles.push(databaseHenceVehicle);
            setApiConnected(true);
          } catch {
            henceSyncStarted.current = false;
            setApiConnected(false);
          }
        }

        if (localHenceVehicle && databaseHenceVehicle) {
          loadedVehicles = loadedVehicles.map((vehicle) => isHenceVehicle(vehicle)
            ? {
              ...vehicle,
              ...databaseHenceVehicle,
              gpsDeviceId: HENCE_TRACKER_DEVICE_ID,
              lastSeenAt: vehicle.lastSeenAt,
              routeStartLat: vehicle.routeStartLat ?? databaseHenceVehicle.routeStartLat,
              routeStartLng: vehicle.routeStartLng ?? databaseHenceVehicle.routeStartLng,
            }
            : vehicle);
        }
        const existingIds = new Set(loadedVehicles.map((vehicle) => vehicle.id));
        const hasLocalHenceVehicle = loadedVehicles.some(isHenceVehicle);
        loadedVehicles = [
          ...loadedVehicles,
          ...databaseVehicles.filter((vehicle) =>
            !existingIds.has(vehicle.id) && !(hasLocalHenceVehicle && isHenceVehicle(vehicle))
          ),
        ];
      } catch {
        // Keep browser-saved vehicles available when the API is temporarily offline.
      }
      if (!active) return;
      vehiclesRef.current = loadedVehicles.map((vehicle) => ({
        ...vehicle,
        gpsDeviceId: isHenceVehicle(vehicle) ? HENCE_TRACKER_DEVICE_ID : vehicle.gpsDeviceId,
      }));
      loadedVehicles = vehiclesRef.current;
      setVehicles(loadedVehicles);
      vehiclesHydrated.current = true;
    };
    void loadVehicles();
    trackingAPI.healthCheck().then(setApiConnected);
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!vehiclesHydrated.current) return;
    vehiclesRef.current = vehicles;
    window.localStorage.setItem('fleetflow-vehicles', JSON.stringify(vehicles));
  }, [vehicles]);

  useEffect(() => {
    let active = true;
    let refreshInProgress = false;
    let cachedItems: TrackingItem[] = [];
    let lastItemsRefresh = 0;

    const refreshTelemetry = async () => {
      if (refreshInProgress || !vehiclesHydrated.current) return;
      refreshInProgress = true;
      try {
        if (Date.now() - lastItemsRefresh >= 5000) {
          lastItemsRefresh = Date.now();
          void trackingAPI.getItems()
            .then((items) => { cachedItems = items; })
            .catch(() => {});
        }
        const telemetry = await trackingAPI.getTelemetry();
        if (!active) return;
        setApiConnected(true);
        const deletedVehicleIds = readDeletedVehicleIds();
        void purgeDeletedVehicleItems(cachedItems, deletedVehicleIds, deletedDatabaseIds.current);
        const savedVehicles = cachedItems.map(parseVehicleItem)
          .filter((vehicle): vehicle is FleetVehicle => vehicle !== null)
          .filter((vehicle) => !deletedVehicleIds.has(vehicle.id));
        const currentVehicles = vehiclesRef.current;
        const withSavedDetails = mergeSavedVehicleDetails(currentVehicles, savedVehicles);
        vehiclesRef.current = withSavedDetails;
        setVehicles(withSavedDetails);
        const positionedTelemetry = telemetry.filter(
          (record): record is PositionedTelemetryRecord => telemetryHasFix(record) && hasPosition(record),
        );
        const onlineTelemetry = telemetry.filter(isDeviceOnline);
        const statusRecord = telemetry.find((record) => record.device_id === HENCE_TRACKER_DEVICE_ID) ??
          onlineTelemetry[0] ?? positionedTelemetry[0];
        setTrackerStatus(getTelemetryStatusLabel(statusRecord));
        setLastUpdated(formatTelemetryTime(statusRecord?.last_seen_at ?? statusRecord?.updated_at));
        const modemOnline = Boolean(statusRecord && isDeviceOnline(statusRecord));
        setModemStatus(!statusRecord ? 'waiting' : !modemOnline ? 'offline' :
          statusRecord.modem_responding === true ? 'responding' :
          statusRecord.modem_responding === false ? 'no response' : 'unknown');
        setNetworkStatus(!statusRecord ? 'waiting' : !modemOnline ? 'offline' :
          statusRecord.network_registered === true ? 'registered' :
          statusRecord.network_registered === false ? 'not registered' : 'unknown');
        setCellularStatus(!statusRecord ? 'waiting' : !modemOnline ? 'offline' :
          statusRecord.cellular_data_connected === true ? 'connected' :
          statusRecord.cellular_data_connected === false ? 'disconnected' : 'unknown');
        setSmsStatus(!statusRecord ? 'waiting' : !modemOnline ? 'offline' :
          statusRecord.sms_ready === true ? 'ready' :
          statusRecord.sms_ready === false ? 'not ready' : 'unknown');
        setCellularSignal(!statusRecord || !modemOnline ? 'not reported' :
          typeof statusRecord.signal_quality === 'number' && statusRecord.signal_quality >= 0 && statusRecord.signal_quality <= 31
            ? `${statusRecord.signal_quality}/31`
            : 'unknown');
        if (positionedTelemetry.length === 0) {
          return;
        }
        const updatedVehicles = mergeTelemetry(withSavedDetails, positionedTelemetry)
          .filter((vehicle) => !deletedVehicleIds.has(vehicle.id));
        vehiclesRef.current = updatedVehicles;
        setVehicles(updatedVehicles);
        setSelectedId((current) => {
          if (positionedTelemetry.some((record) => resolveTelemetryVehicleId(currentVehicles, record.device_id) === current)) return current;
          const tracker = positionedTelemetry.find((record) => record.device_id === HENCE_TRACKER_DEVICE_ID) ?? positionedTelemetry[0];
          return resolveTelemetryVehicleId(currentVehicles, tracker.device_id);
        });
      } catch {
        if (active) setApiConnected(false);
      } finally {
        refreshInProgress = false;
      }
    };

    void refreshTelemetry();
    const timer = window.setInterval(() => void refreshTelemetry(), 1000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  function handleAddVehicle(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!newVehicle.plateNumber || !newVehicle.driver || !newVehicle.customerName || !newVehicle.destination) return;
    const normalizedPlate = newVehicle.plateNumber.toUpperCase();
    const coordinates = newVehicle.destinationCoordinates.split(',').map(Number);
    const destinationLat = coordinates.length === 2 && Number.isFinite(coordinates[0]) ? coordinates[0] : undefined;
    const destinationLng = coordinates.length === 2 && Number.isFinite(coordinates[1]) ? coordinates[1] : undefined;
    if (editingVehicle) {
      const destinationChanged = editingVehicle.destination !== newVehicle.destination ||
        editingVehicle.destinationLat !== destinationLat || editingVehicle.destinationLng !== destinationLng;
      const updatedVehicle = {
        ...editingVehicle,
        plateNumber: normalizedPlate,
        driver: newVehicle.driver,
        vehicleData: newVehicle.vehicleData || 'Model and capacity pending',
        customerName: newVehicle.customerName,
        destination: newVehicle.destination,
        destinationLat,
        destinationLng,
        routeStartLat: destinationChanged ? editingVehicle.lat : editingVehicle.routeStartLat,
        routeStartLng: destinationChanged ? editingVehicle.lng : editingVehicle.routeStartLng,
        progress: destinationChanged ? 0 : editingVehicle.progress,
      };
      setVehicles((current) => current.map((entry) => entry.id === editingVehicle.id ? updatedVehicle : entry));
      if (editingVehicle.databaseId) {
        void trackingAPI.updateItem(editingVehicle.databaseId, {
          title: normalizedPlate,
          description: JSON.stringify({ vehicle_id: updatedVehicle.id, driver: updatedVehicle.driver, vehicle_data: updatedVehicle.vehicleData, customer_name: updatedVehicle.customerName, destination: updatedVehicle.destination, destination_latitude: destinationLat, destination_longitude: destinationLng, latitude: updatedVehicle.lat, longitude: updatedVehicle.lng }),
        }).then(() => setApiConnected(true)).catch(() => setApiConnected(false));
      } else {
        void trackingAPI.createItem({ title: normalizedPlate, description: JSON.stringify({ vehicle_id: updatedVehicle.id, driver: updatedVehicle.driver, vehicle_data: updatedVehicle.vehicleData, customer_name: updatedVehicle.customerName, destination: updatedVehicle.destination, destination_latitude: destinationLat, destination_longitude: destinationLng, latitude: updatedVehicle.lat, longitude: updatedVehicle.lng }), status: 'pending', priority: 'medium' }).then((item) => {
          setVehicles((current) => current.map((entry) => entry.id === updatedVehicle.id ? { ...entry, databaseId: item.id } : entry));
          setApiConnected(true);
        }).catch(() => setApiConnected(false));
      }
      setEditingVehicle(null);
      setNewVehicle({ plateNumber: '', driver: '', vehicleData: '', customerName: '', destination: '', destinationCoordinates: '' });
      setShowForm(false);
      return;
    }
    const vehicle: FleetVehicle = {
      id: `TRK-${Date.now()}`,
      plateNumber: normalizedPlate,
      name: 'New fleet vehicle',
      driver: newVehicle.driver,
      vehicleData: newVehicle.vehicleData || 'Model and capacity pending',
      customerName: newVehicle.customerName,
      status: 'Idle',
      speed: 0,
      destination: newVehicle.destination,
      eta: 'Parked',
      progress: 0,
      accent: 'olive',
      lat: 6.72072 + (Math.random() - 0.5) * 0.02,
      lng: 124.53307 + (Math.random() - 0.5) * 0.02,
      destinationLat,
      destinationLng,
    };
    setVehicles((current) => [...current, vehicle]);
    setSelectedId(vehicle.id);
    void trackingAPI.createItem({ title: normalizedPlate, description: JSON.stringify({ vehicle_id: vehicle.id, driver: vehicle.driver, vehicle_data: vehicle.vehicleData, customer_name: vehicle.customerName, destination: vehicle.destination, destination_latitude: destinationLat, destination_longitude: destinationLng, latitude: vehicle.lat, longitude: vehicle.lng }), status: 'pending', priority: 'medium' }).then(async (item) => {
      if (readDeletedVehicleIds().has(vehicle.id)) {
        await trackingAPI.deleteItem(item.id);
        return;
      }
      setVehicles((current) => current.map((entry) => entry.id === vehicle.id ? { ...entry, databaseId: item.id } : entry));
    }).then(() => setApiConnected(true)).catch(() => setApiConnected(false));
    setNewVehicle({ plateNumber: '', driver: '', vehicleData: '', customerName: '', destination: '', destinationCoordinates: '' });
    setShowForm(false);
    setShowDestinationPicker(false);
  }

  function handleEditVehicle(vehicle: FleetVehicle) {
    setEditingVehicle(vehicle);
    setNewVehicle({ plateNumber: vehicle.plateNumber, driver: vehicle.driver, vehicleData: vehicle.vehicleData, customerName: vehicle.customerName || '', destination: vehicle.destination, destinationCoordinates: vehicle.destinationLat !== undefined && vehicle.destinationLng !== undefined ? `${vehicle.destinationLat},${vehicle.destinationLng}` : '' });
    setShowForm(true);
  }

  function handleSetDestination(destination: string, destinationLat?: number, destinationLng?: number) {
    const trimmed = destination.trim();
    if (!trimmed) return;
    const vehicle = vehicles.find((item) => item.id === selectedId);
    if (!vehicle) return;
    const payload = {
      title: vehicle.plateNumber,
      description: JSON.stringify({
        vehicle_id: vehicle.id,
        driver: vehicle.driver,
        vehicle_data: vehicle.vehicleData,
        customer_name: vehicle.customerName ?? '',
        destination: trimmed,
        destination_latitude: destinationLat,
        destination_longitude: destinationLng,
        latitude: vehicle.lat,
        longitude: vehicle.lng,
        route_start_latitude: vehicle.lat,
        route_start_longitude: vehicle.lng,
      }),
      status: vehicle.status === 'On route' ? 'in_progress' : 'pending',
      priority: 'medium',
    };
    setVehicles((current) => current.map((vehicle) => (
      vehicle.id === selectedId ? { ...vehicle, destination: trimmed, destinationLat, destinationLng, routeStartLat: vehicle.lat, routeStartLng: vehicle.lng, progress: 0 } : vehicle
    )));
    const saveVehicle = vehicle.databaseId
      ? trackingAPI.updateItem(vehicle.databaseId, payload)
      : trackingAPI.createItem(payload).then((item) => {
        setVehicles((current) => current.map((entry) => entry.id === vehicle.id ? { ...entry, databaseId: item.id } : entry));
        return item;
      });
    const saveGpsDestination = vehicle.gpsDeviceId
      ? trackingAPI.setDestination(vehicle.gpsDeviceId, trimmed, destinationLat, destinationLng)
      : Promise.resolve();
    void Promise.all([saveVehicle, saveGpsDestination]).then(() => setApiConnected(true)).catch(() => setApiConnected(false));
  }

  function handleDeleteVehicle(vehicleId = selectedId) {
    const vehicle = vehicles.find((item) => item.id === vehicleId);
    if (!vehicle || !window.confirm(`Delete ${vehicle.plateNumber}?`)) return;
    const deletedVehicleIds = readDeletedVehicleIds();
    deletedVehicleIds.add(vehicleId);
    window.localStorage.setItem('fleetflow-deleted-vehicles', JSON.stringify([...deletedVehicleIds]));
    const remainingVehicles = vehicles.filter((item) => item.id !== vehicleId);
    window.localStorage.setItem('fleetflow-vehicles', JSON.stringify(remainingVehicles));
    setVehicles(remainingVehicles);
    const nextVehicle = vehicles.find((item) => item.id !== vehicleId);
    if (nextVehicle) setSelectedId(nextVehicle.id);
    void trackingAPI.deleteTelemetry(vehicleId).catch(() => setApiConnected(false));
    void trackingAPI.deleteVehicle(vehicleId, vehicle.databaseId).then(() => setApiConnected(true)).catch(() => setApiConnected(false));
  }

  async function handleLogout() {
    endAdminSession();
    router.replace('/login');
  }

  return (
    <main className={`fleet-shell ${sidebarCollapsed ? 'sidebar-collapsed' : ''}`}>
      <aside className="sidebar" aria-hidden={sidebarCollapsed}>
        <div className="brand"><span className="brand-mark">JC</span><span>J. Casama <span className="brand-accent">Tracking</span></span></div>
        <div className="workspace-label">OPERATIONS</div>
        <nav className="main-nav" aria-label="Main navigation">
          {navItems.map(([icon, label]) => <button key={label} className={`nav-item ${activeNav === label ? 'active' : ''}`} onClick={() => setActiveNav(label)}><span className="nav-icon">{icon}</span>{label}</button>)}
        </nav>
        <div className="sidebar-rule" />
        <button className={`nav-item ${activeNav === 'Settings' ? 'active' : ''}`} onClick={() => setActiveNav('Settings')}><span className="nav-icon">⚙</span>Settings</button>
        <div className="sidebar-spacer" />
        <div className="user-card"><div className="avatar" role="img" aria-label="Reymon Lamonte profile">RL</div><div><strong>Reymon Lamonte</strong><span>Fleet manager</span></div><span className="more">•••</span></div>
      </aside>

      <section className="dashboard-content">
        <header className="topbar"><div className="topbar-leading"><button className="sidebar-toggle" type="button" aria-label={sidebarCollapsed ? 'Show operations navigation' : 'Hide operations navigation'} aria-expanded={!sidebarCollapsed} onClick={() => setSidebarCollapsed((current) => !current)}>☰</button><div className="mobile-brand">J. Casama <span>Tracking</span></div><div className="breadcrumb">Operations <span>/</span> {activeNav}</div></div><div className="top-actions"><button className="top-avatar profile-button" aria-label="Open Reymon Lamonte account information" aria-expanded={showAccount} onClick={() => setShowAccount((current) => !current)}>RL</button></div></header>
        {showAccount && <section className="account-panel" aria-label="Fleet manager account information"><div className="account-heading"><div className="account-avatar">RL</div><div><strong>Reymon Lamonte</strong><span>Fleet manager</span></div></div><dl><div><dt>Company</dt><dd>J.Casama Company</dd></div><div><dt>Workspace</dt><dd>Fleet operations</dd></div><div><dt>Access</dt><dd>Administrator</dd></div><div><dt>Status</dt><dd><span className="status-badge on-route"><b />Active</span></dd></div></dl><button className="account-close" onClick={() => setShowAccount(false)}>Close account panel</button><button className="account-close" onClick={() => void handleLogout()}>Sign out</button></section>}
        <nav className="mobile-nav" aria-label="Mobile operations navigation">{[...navItems, ['⚙', 'Settings']].map(([icon, label]) => <button key={label} className={activeNav === label ? 'active' : ''} onClick={() => setActiveNav(label)}><span>{icon}</span>{label}</button>)}</nav>

        {activeNav !== 'Overview' ? <OperationView activeNav={activeNav} vehicles={vehicles} trackerStatus={trackerStatus} onAddVehicle={() => { setEditingVehicle(null); setShowForm(true); }} onEditVehicle={handleEditVehicle} onSelectVehicle={setSelectedId} onSetDestination={handleSetDestination} onDeleteVehicle={handleDeleteVehicle} selectedId={selectedId} /> : <>
        <div className="page-heading"><div><p className="eyebrow">{currentTime ? new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit', second: '2-digit' }).format(currentTime) : ''}</p><h1>{greeting}, Reymon Lamonte</h1><p className="company-name">J.Casama Company</p><p className="subheading">Here&apos;s what&apos;s happening across your fleet today.</p></div></div>

        <div className="stats-grid">
          <StatCard label="Total vehicles" value={vehicles.length.toString().padStart(2, '0')} note="in your fleet" icon="▣" tone="olive" />
          <StatCard label="On the road" value={activeVehicles.toString().padStart(2, '0')} note="currently moving" icon="↗" tone="coral" trend="+12%" />
          <StatCard label="Fleet utilization" value={`${utilization}%`} note="of capacity used" icon="◔" tone="gold" trend="+4.8%" />
          <StatCard label="Attention needed" value={delayedVehicles.toString().padStart(2, '0')} note="delayed vehicles" icon="!" tone="blue" />
        </div>

        <div className="content-grid">
          <section className="panel map-panel">
            <div className="panel-header">
              <div>
                <p className="eyebrow">Live overview · Philippines GPS Server</p>
                <h2>Fleet locations</h2>
              </div>
              <span className={`status-badge ${trackerStatus === 'Live GPS' ? 'on-route' : trackerStatus.startsWith('Offline') ? 'delayed' : 'idle'}`}><b />{trackerStatus}</span>
            </div>
            <div style={{ height: '380px', position: 'relative' }}>
              <FleetMap
                vehicles={vehicles}
                selectedId={selectedId}
                onSelectVehicle={setSelectedId}
                isLive={trackerStatus === 'Live GPS'}
              />
            </div>
          </section>

          <section className="panel selected-panel">
            <div className="panel-header">
              <div><p className="eyebrow">Selected vehicle</p><h2>{selectedVehicle.plateNumber}</h2></div>
              <span className={`status-badge ${selectedVehicle.status.toLowerCase().replace(' ', '-')}`}><b />{selectedVehicle.status}</span>
            </div>
            <div className="vehicle-hero">
              <div className="truck-illustration">▰</div>
              <div>
                <h3>{selectedVehicle.name}</h3>
                <p>{selectedVehicle.driver}</p>
                <small>{selectedVehicle.vehicleData}</small>
              </div>
            </div>
            <div className="telemetry-grid">
              <Telemetry label="Current speed" value={selectedVehicle.speed ? `${selectedVehicle.speed} km/h` : 'Parked'} icon="↗" />
              <Telemetry label="Destination" value={selectedVehicle.destination} icon="⌖" />
              <Telemetry label="Estimated arrival" value={selectedVehicle.eta} icon="◷" />
              <Telemetry label="Route progress" value={`${selectedVehicle.progress}%`} icon="◒" />
            </div>
            <div className="progress-track"><span style={{ width: `${selectedVehicle.progress}%` }} /></div>
            <button className="outline-button full-width" onClick={() => setActiveNav('Live tracking')}>
              Open live vehicle view <span>→</span>
            </button>
          </section>
        </div>

        <section className="panel fleet-panel"><div className="panel-header fleet-heading"><div><p className="eyebrow">Drivers dashboard</p><h2>Vehicles on duty</h2></div><div className="table-actions"><button className="filter-button">All vehicles⌄</button><button className="icon-button">⌕</button></div></div><div className="vehicle-table"><div className="table-row table-head"><span>Plate number</span><span>Driver</span><span>Status</span><span>Speed</span><span>Destination</span><span>ETA</span><span>Action</span></div>{vehicles.map((vehicle) => <button className={`table-row vehicle-row ${vehicle.id === selectedId ? 'selected' : ''}`} key={vehicle.id} onClick={() => setSelectedId(vehicle.id)}><span className="vehicle-name"><i className={`vehicle-dot ${vehicle.accent}`} /><strong>{vehicle.plateNumber}</strong><small>{vehicle.name} · {vehicle.vehicleData}</small></span><span>{vehicle.driver}</span><span><span className={`status-badge ${vehicle.status.toLowerCase().replace(' ', '-')}`}><b />{vehicle.status}</span></span><span className="speed-value">{vehicle.speed ? `${vehicle.speed} km/h` : '—'}</span><span>{vehicle.destination}</span><span className="eta-value">{vehicle.eta}</span><span className="delete-vehicle-icon" role="button" tabIndex={0} title={`Delete ${vehicle.plateNumber}`} aria-label={`Delete ${vehicle.plateNumber}`} onClick={(event) => { event.stopPropagation(); handleDeleteVehicle(vehicle.id); }} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); event.stopPropagation(); handleDeleteVehicle(vehicle.id); } }}>⌫</span></button>)}</div></section>

        <footer className="dashboard-footer" aria-live="polite">
          <span className={`system-status ${apiConnected ? 'connected' : 'disconnected'}`}>
            <i className="sync-dot" />{apiConnected ? 'Firebase connected' : 'Firebase disconnected'}
          </span>
          <span>GPS: {trackerStatus} · Last heartbeat {lastUpdated}</span>
          <span>Modem: {modemStatus} · Network: {networkStatus} · Cellular data: {cellularStatus} · SMS: {smsStatus} · Signal: {cellularSignal}</span>
        </footer></>}
      </section>

      {showForm && <div className="modal-backdrop" onClick={() => setShowForm(false)}><form className="add-modal" onSubmit={handleAddVehicle} onClick={(event) => event.stopPropagation()}><div className="modal-header"><div><p className="eyebrow">Fleet management</p><h2>{editingVehicle ? 'Edit vehicle' : 'Add a vehicle'}</h2></div><button type="button" className="close-button" onClick={() => setShowForm(false)}>×</button></div><label>Vehicle plate number<input autoFocus value={newVehicle.plateNumber} onChange={(event) => setNewVehicle({ ...newVehicle, plateNumber: event.target.value })} placeholder="e.g. ABC 1051" required /></label><label>Driver name<input value={newVehicle.driver} onChange={(event) => setNewVehicle({ ...newVehicle, driver: event.target.value })} placeholder="Assigned driver" required /></label><label>Vehicle data<input value={newVehicle.vehicleData} onChange={(event) => setNewVehicle({ ...newVehicle, vehicleData: event.target.value })} placeholder="Model, Capacity" /></label><label>Customer Name<input value={newVehicle.customerName} onChange={(event) => setNewVehicle({ ...newVehicle, customerName: event.target.value })} placeholder="Customer name" required /></label><div className="destination-setup"><p>Set destination on live map</p><button className="outline-button destination-picker-button" type="button" onClick={() => setShowDestinationPicker(true)}>⌖ Open map and choose destination</button>{newVehicle.destination && <small>Selected: {newVehicle.destination}</small>}</div><button className="primary-button modal-submit" type="submit" disabled={!newVehicle.destination}>Save to drivers dashboard <span>→</span></button></form></div>}
      {showDestinationPicker && <DestinationPicker onClose={() => setShowDestinationPicker(false)} onSelect={(place) => { setNewVehicle((current) => ({ ...current, destination: place.name, destinationCoordinates: `${place.latitude},${place.longitude}` })); setShowDestinationPicker(false); }} />}
    </main>
  );
}

type PositionedTelemetryRecord = TelemetryRecord & { latitude: number; longitude: number };

function hasPosition(record: TelemetryRecord): record is PositionedTelemetryRecord {
  return typeof record.latitude === 'number' && Number.isFinite(record.latitude) &&
    record.latitude >= -90 && record.latitude <= 90 &&
    typeof record.longitude === 'number' && Number.isFinite(record.longitude) &&
    record.longitude >= -180 && record.longitude <= 180;
}

function telemetryHasFix(record: TelemetryRecord): boolean {
  return record.has_fix ?? hasPosition(record);
}

function isDeviceOnline(record: TelemetryRecord): boolean {
  const lastSeen = Date.parse(record.last_seen_at ?? record.updated_at ?? '');
  const age = Date.now() - lastSeen;
  return Number.isFinite(lastSeen) && age >= -5000 && age <= DEVICE_ONLINE_WINDOW_MS;
}

function getTelemetryStatusLabel(record: TelemetryRecord | undefined): string {
  if (!record) return 'Waiting for GPS';
  if (!isDeviceOnline(record)) return 'Offline - last known position';
  return telemetryHasFix(record) ? 'Live GPS' : 'Online - waiting for GPS';
}

function formatTelemetryTime(timestamp: string | undefined): string {
  if (!timestamp) return 'not received';
  const date = new Date(timestamp);
  if (!Number.isFinite(date.getTime())) return 'unknown';
  return new Intl.DateTimeFormat(undefined, {
    hour: 'numeric',
    minute: '2-digit',
    second: '2-digit',
  }).format(date);
}

function mergeTelemetry(vehicles: FleetVehicle[], telemetry: PositionedTelemetryRecord[]): FleetVehicle[] {
  const next = [...vehicles];

  telemetry.forEach((record) => {
    if (!Number.isFinite(record.latitude) || !Number.isFinite(record.longitude)) return;
    const assignedIndex = record.device_id === HENCE_TRACKER_DEVICE_ID
      ? next.findIndex(isHenceVehicle)
      : -1;
    const index = assignedIndex >= 0
      ? assignedIndex
      : next.findIndex((vehicle) => vehicle.id === record.device_id || vehicle.gpsDeviceId === record.device_id);
    const parsedUpdatedAt = Date.parse(record.last_seen_at ?? record.updated_at ?? '');
    const lastSeenAt = Number.isFinite(parsedUpdatedAt) ? parsedUpdatedAt : Date.now();
    const current: FleetVehicle = index >= 0 ? next[index] : {
      id: record.device_id,
      plateNumber: record.device_id,
      name: 'ESP32 GPS tracker',
      driver: 'Unassigned',
      vehicleData: 'Live GPS device',
      status: 'Idle' as const,
      speed: 0,
      destination: 'No destination',
      eta: 'Live',
      progress: 0,
      accent: 'coral',
      lat: record.latitude,
      lng: record.longitude,
      lastSeenAt,
      routeStartLat: record.latitude,
      routeStartLng: record.longitude,
    };

    const reportedSpeed = typeof record.speed_kmh === 'number' && Number.isFinite(record.speed_kmh) &&
      record.speed_kmh >= 0 ? record.speed_kmh : 0;
    const speed = isDeviceOnline(record) && telemetryHasFix(record) ? reportedSpeed : 0;
    const recordDestination = hasSavedDestination(record.to) ? record.to : undefined;
    const recordHasDestination = recordDestination !== undefined;
    const recordDestinationLat = typeof record.destination_latitude === 'number' &&
      Number.isFinite(record.destination_latitude) &&
      record.destination_latitude >= -90 && record.destination_latitude <= 90
      ? record.destination_latitude
      : undefined;
    const recordDestinationLng = typeof record.destination_longitude === 'number' &&
      Number.isFinite(record.destination_longitude) &&
      record.destination_longitude >= -180 && record.destination_longitude <= 180
      ? record.destination_longitude
      : undefined;
    const hasRecordDestinationCoordinates =
      recordDestinationLat !== undefined && recordDestinationLng !== undefined;
    const destinationLat = recordHasDestination
      ? hasRecordDestinationCoordinates ? recordDestinationLat : undefined
      : typeof current.destinationLat === 'number' && Number.isFinite(current.destinationLat)
        ? current.destinationLat
        : undefined;
    const destinationLng = recordHasDestination
      ? hasRecordDestinationCoordinates ? recordDestinationLng : undefined
      : typeof current.destinationLng === 'number' && Number.isFinite(current.destinationLng)
        ? current.destinationLng
        : undefined;
    const routeStartLat = typeof current.routeStartLat === 'number' && Number.isFinite(current.routeStartLat)
      ? current.routeStartLat
      : current.gpsDeviceId === record.device_id && current.lastSeenAt !== undefined ? current.lat : record.latitude;
    const routeStartLng = typeof current.routeStartLng === 'number' && Number.isFinite(current.routeStartLng)
      ? current.routeStartLng
      : current.gpsDeviceId === record.device_id && current.lastSeenAt !== undefined ? current.lng : record.longitude;
    const progress = typeof destinationLat === 'number' && typeof destinationLng === 'number'
      ? Math.max(current.progress, calculateRouteProgress(
        routeStartLat,
        routeStartLng,
        record.latitude,
        record.longitude,
        destinationLat,
        destinationLng,
      ))
      : current.progress;
    const updated: FleetVehicle = {
      ...current,
      gpsDeviceId: record.device_id,
      lat: record.latitude,
      lng: record.longitude,
      routeStartLat,
      routeStartLng,
      lastSeenAt,
      speed: Math.round(speed * 100) / 100,
      status: speed > MIN_MOVING_SPEED_KMH ? 'On route' : 'Idle',
      progress,
      destination: recordDestination ?? current.destination,
      destinationLat,
      destinationLng,
      vehicleData: current.vehicleData === 'Live GPS device' || current.vehicleData === 'No GPS device connected'
        ? `${record.from || 'GPS'} -> ${record.to || 'Unknown'}`
        : current.vehicleData,
    };

    if (index >= 0) next[index] = updated;
    else next.push(updated);
  });

  const assignedHenceVehicle = next.find((vehicle) =>
    vehicle.gpsDeviceId === HENCE_TRACKER_DEVICE_ID && vehicle.id !== HENCE_TRACKER_DEVICE_ID
  );
  return assignedHenceVehicle
    ? next.filter((vehicle) => vehicle.id !== HENCE_TRACKER_DEVICE_ID)
    : next;
}

function mergeSavedVehicleDetails(currentVehicles: FleetVehicle[], savedVehicles: FleetVehicle[]): FleetVehicle[] {
  const next = [...currentVehicles];

  savedVehicles.forEach((savedVehicle) => {
    const index = next.findIndex((vehicle) =>
      vehicle.id === savedVehicle.id || (isHenceVehicle(savedVehicle) && isHenceVehicle(vehicle))
    );
    if (index < 0) {
      next.push(savedVehicle);
      return;
    }

    const current = next[index];
    const destinationChanged =
      current.destination !== savedVehicle.destination ||
      current.destinationLat !== savedVehicle.destinationLat ||
      current.destinationLng !== savedVehicle.destinationLng;
    next[index] = {
      ...current,
      databaseId: savedVehicle.databaseId,
      plateNumber: savedVehicle.plateNumber,
      driver: savedVehicle.driver,
      vehicleData: savedVehicle.vehicleData,
      customerName: savedVehicle.customerName,
      destination: savedVehicle.destination,
      destinationLat: savedVehicle.destinationLat,
      destinationLng: savedVehicle.destinationLng,
      routeStartLat: savedVehicle.routeStartLat ?? (destinationChanged ? current.lat : current.routeStartLat),
      routeStartLng: savedVehicle.routeStartLng ?? (destinationChanged ? current.lng : current.routeStartLng),
      progress: destinationChanged ? savedVehicle.progress : current.progress,
      gpsDeviceId: isHenceVehicle(savedVehicle) ? HENCE_TRACKER_DEVICE_ID : current.gpsDeviceId,
    };
  });

  return next;
}

function hasSavedDestination(destination: string | undefined): destination is string {
  if (typeof destination !== 'string') return false;
  const normalized = destination.trim().toLowerCase();
  return normalized !== '' && normalized !== 'no destination' && normalized !== 'set destination';
}

function isHenceVehicle(vehicle: FleetVehicle): boolean {
  return vehicle.driver.trim().toLowerCase() === 'hence' || vehicle.plateNumber.trim().toUpperCase() === HENCE_VEHICLE_PLATE;
}

function displayDestination(vehicle: FleetVehicle): string {
  return hasSavedDestination(vehicle.destination) ? vehicle.destination : '—';
}

function estimateEta(vehicle: FleetVehicle): string {
  const destinationLatitude = vehicle.destinationLat;
  const destinationLongitude = vehicle.destinationLng;
  if (!hasSavedDestination(vehicle.destination)) {
    return vehicle.gpsDeviceId ? '—' : vehicle.eta;
  }
  if (typeof destinationLatitude !== 'number' || !Number.isFinite(destinationLatitude) ||
      typeof destinationLongitude !== 'number' || !Number.isFinite(destinationLongitude)) {
    return vehicle.gpsDeviceId ? '—' : vehicle.eta;
  }

  const distanceKm = calculateDistanceKm(vehicle.lat, vehicle.lng, destinationLatitude, destinationLongitude);
  if (distanceKm <= 0.05) return 'Arrived';
  if (vehicle.speed <= MIN_MOVING_SPEED_KMH) return `Stopped · ${distanceKm.toFixed(1)} km away`;

  const minutes = Math.ceil((distanceKm / vehicle.speed) * 60);
  const duration = minutes < 60 ? `~${minutes} min` : `~${Math.floor(minutes / 60)}h ${minutes % 60}m`;
  return `${duration} · ${distanceKm.toFixed(1)} km`;
}

function calculateDistanceKm(latitude: number, longitude: number, destinationLatitude: number, destinationLongitude: number): number {
  const radians = (degrees: number) => (degrees * Math.PI) / 180;
  const latitudeDelta = radians(destinationLatitude - latitude);
  const longitudeDelta = radians(destinationLongitude - longitude);
  const startLatitude = radians(latitude);
  const endLatitude = radians(destinationLatitude);
  const haversine = Math.sin(latitudeDelta / 2) ** 2 +
    Math.cos(startLatitude) * Math.cos(endLatitude) * Math.sin(longitudeDelta / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(haversine), Math.sqrt(1 - haversine));
}

function calculateRouteProgress(startLatitude: number, startLongitude: number, latitude: number, longitude: number, destinationLatitude: number, destinationLongitude: number): number {
  const totalDistance = calculateDistanceKm(startLatitude, startLongitude, destinationLatitude, destinationLongitude);
  if (totalDistance <= 0.05) return 100;
  const remainingDistance = calculateDistanceKm(latitude, longitude, destinationLatitude, destinationLongitude);
  return Math.max(0, Math.min(100, Math.round(((totalDistance - remainingDistance) / totalDistance) * 100)));
}

function resolveTelemetryVehicleId(vehicles: FleetVehicle[], deviceId: string): string {
  if (deviceId === HENCE_TRACKER_DEVICE_ID) {
    const henceVehicle = vehicles.find(isHenceVehicle);
    if (henceVehicle) return henceVehicle.id;
  }
  const linkedVehicle = vehicles.find((vehicle) =>
    vehicle.id === deviceId || vehicle.gpsDeviceId === deviceId
  );
  return linkedVehicle?.id ?? deviceId;
}

function parseVehicleItem(item: TrackingItem): FleetVehicle | null {
  try {
    const data = JSON.parse(item.description || '') as Record<string, unknown>;
    if (typeof data.vehicle_id !== 'string' || typeof data.driver !== 'string') return null;
    return {
      id: data.vehicle_id,
      databaseId: item.id,
      plateNumber: item.title,
      name: 'Fleet vehicle',
      driver: data.driver,
      customerName: typeof data.customer_name === 'string' ? data.customer_name : '',
      vehicleData: typeof data.vehicle_data === 'string' ? data.vehicle_data : 'Model and capacity pending',
      gpsDeviceId: data.driver.trim().toLowerCase() === 'hence' || item.title.trim().toUpperCase() === HENCE_VEHICLE_PLATE
        ? HENCE_TRACKER_DEVICE_ID
        : undefined,
      status: item.status === 'in_progress' ? 'On route' : 'Idle',
      speed: 0,
      destination: typeof data.destination === 'string' ? data.destination : 'No destination',
      eta: 'Parked',
      progress: 0,
      accent: 'olive',
      lat: typeof data.latitude === 'number' ? data.latitude : 6.72072,
      lng: typeof data.longitude === 'number' ? data.longitude : 124.53307,
      destinationLat: typeof data.destination_latitude === 'number' ? data.destination_latitude : undefined,
      destinationLng: typeof data.destination_longitude === 'number' ? data.destination_longitude : undefined,
      routeStartLat: typeof data.route_start_latitude === 'number' ? data.route_start_latitude : undefined,
      routeStartLng: typeof data.route_start_longitude === 'number' ? data.route_start_longitude : undefined,
    };
  } catch {
    return null;
  }
}

function readDeletedVehicleIds(): Set<string> {
  try {
    const saved = window.localStorage.getItem('fleetflow-deleted-vehicles');
    const ids = saved ? JSON.parse(saved) : [];
    return new Set(Array.isArray(ids) ? ids.filter((id): id is string => typeof id === 'string') : []);
  } catch {
    return new Set();
  }
}

function getTimeGreeting(date: Date): string {
  return date.getHours() < 12 ? 'Good morning' : 'Good evening';
}

async function purgeDeletedVehicleItems(items: TrackingItem[], deletedVehicleIds: Set<string>, attemptedDatabaseIds: Set<number>): Promise<void> {
  const ids = items.flatMap((item) => {
    const vehicle = parseVehicleItem(item);
    if (!vehicle || !deletedVehicleIds.has(vehicle.id) || attemptedDatabaseIds.has(item.id)) return [];
    attemptedDatabaseIds.add(item.id);
    return [item.id];
  });
  await Promise.allSettled(ids.map((id) => trackingAPI.deleteItem(id)));
}

function StatCard({ label, value, note, icon, tone, trend }: { label: string; value: string; note: string; icon: string; tone: string; trend?: string }) {
  return <article className={`stat-card ${tone}`}><div className="stat-icon">{icon}</div><p>{label}</p><strong>{value}</strong><span>{note}{trend && <em>{trend}</em>}</span><div className="mini-chart"><i /><i /><i /><i /><i /></div></article>;
}

function Telemetry({ label, value, icon }: { label: string; value: string; icon: string }) {
  return <div className="telemetry"><span className="telemetry-icon">{icon}</span><div><small>{label}</small><strong>{value}</strong></div></div>;
}

function OperationView({ activeNav, vehicles, trackerStatus, onAddVehicle, onEditVehicle, onSelectVehicle, onSetDestination, onDeleteVehicle, selectedId }: { activeNav: string; vehicles: FleetVehicle[]; trackerStatus: string; onAddVehicle: () => void; onEditVehicle: (vehicle: FleetVehicle) => void; onSelectVehicle: (id: string) => void; onSetDestination: (destination: string, latitude?: number, longitude?: number) => void; onDeleteVehicle: (vehicleId?: string) => void; selectedId: string }) {
  const trackerConnected = trackerStatus === 'Live GPS';
  const [showRouteDestinationPicker, setShowRouteDestinationPicker] = useState(false);
  const onRoute = vehicles.filter((vehicle) => vehicle.status === 'On route');
  const completed = vehicles.filter((vehicle) => vehicle.progress >= 100).length;
  const selectedVehicleData = vehicles.find((vehicle) => vehicle.id === selectedId) ?? vehicles[0] ?? emptyVehicle;
  const selectedVehicle = {
    ...selectedVehicleData,
    destination: displayDestination(selectedVehicleData),
    eta: estimateEta(selectedVehicleData),
  };
  const deliveryRows = vehicles.map((vehicle, index) => ({ ...vehicle, order: `DEL-${String(2401 + index).padStart(4, '0')}`, customer: ['Downtown Retail', 'Northline Foods', 'Riverside Market', 'Westside Supply'][index % 4] }));
  const driverRows = vehicles.map((vehicle, index) => ({ ...vehicle, hours: [6.4, 7.1, 5.8, 3.2][index % 4], rating: [4.9, 4.8, 4.6, 4.7][index % 4] }));

  const titles: Record<string, [string, string]> = {
    'Live tracking': ['Live tracking', 'Monitor speed, route progress, and destinations in real time.'],
    Vehicles: ['Vehicle registry', 'Every truck, plate number, Vehicle Model, and current status.'],
    Deliveries: ['Delivery control', 'Track active consignments and delivery performance.'],
    Drivers: ['Drivers dashboard', 'Keep driver assignments, hours, and performance visible.'],
    Reports: ['Fleet reports', 'A quick operational readout for today’s fleet activity.'],
    Settings: ['Workspace settings', 'Control dashboard preferences and connection details.'],
  };
  const [title, description] = titles[activeNav] ?? titles.Vehicles;

  return <>
    {showRouteDestinationPicker && <DestinationPicker initialLatitude={selectedVehicle.lat} initialLongitude={selectedVehicle.lng} onClose={() => setShowRouteDestinationPicker(false)} onSelect={(place) => { onSetDestination(place.name, place.latitude, place.longitude); setShowRouteDestinationPicker(false); }} />}
    {activeNav === 'Live tracking' && <div className="tracking-actions"><button className="outline-button" type="button" onClick={() => setShowRouteDestinationPicker(true)} aria-label={`Change destination for ${selectedVehicle.plateNumber}`}>⌖ Change destination</button><button className="outline-button" type="button" onClick={() => onDeleteVehicle()}>Delete selected vehicle</button></div>}
    {activeNav === 'Live tracking' && <section className="panel live-delete-panel" aria-label="Live driver locations"><div className="live-delete-heading"><div><p className="eyebrow">Live driver locations</p><h2>All drivers and vehicles</h2></div><span>{vehicles.length} vehicles</span></div><div className="live-delete-list">{vehicles.map((vehicle) => <div className={`live-delete-row ${vehicle.id === selectedId ? 'selected' : ''}`} key={vehicle.id} role="button" tabIndex={0} onClick={() => onSelectVehicle(vehicle.id)} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onSelectVehicle(vehicle.id); } }}><div><strong>{vehicle.plateNumber}</strong><small>{vehicle.driver} · {vehicle.status} · {vehicle.speed} km/h · {vehicle.destination}</small></div><button className="data-delete-icon" type="button" title={`Delete ${vehicle.plateNumber}`} aria-label={`Delete ${vehicle.plateNumber}`} onClick={(event) => { event.stopPropagation(); onDeleteVehicle(vehicle.id); }}>⌫</button></div>)}</div></section>}
    <div className="page-heading"><div><p className="eyebrow">Operations / {activeNav}</p><h1>{title}</h1><p className="subheading">{description}</p></div><div className="heading-actions"><span className="live-pill"><b /> Live system</span>{!['Live tracking', 'Vehicles', 'Deliveries', 'Drivers', 'Reports', 'Settings'].includes(activeNav) && <button className="primary-button" onClick={onAddVehicle}><span>+</span> Add vehicle</button>}</div></div>
    {activeNav === 'Live tracking' && <div className="operation-grid"><section className="panel tracking-board"><div className="panel-header"><div><p className="eyebrow">Now moving · Philippines GPS Live</p><h2>Vehicles on Route</h2></div><span className={`status-badge ${trackerConnected ? 'on-route' : 'idle'}`}><b />{trackerConnected ? 'GPS connected' : trackerStatus}</span></div><div style={{ height: '370px', position: 'relative' }}><FleetMap vehicles={vehicles} selectedId={selectedId} onSelectVehicle={onSelectVehicle} isLive={trackerConnected} /></div><div className="tracking-list" style={{ marginTop: '14px' }}>{onRoute.map((vehicle) => <button className={`tracking-row ${vehicle.id === selectedId ? 'selected' : ''}`} key={vehicle.id} onClick={() => onSelectVehicle(vehicle.id)}><span className="vehicle-dot coral" /><span><strong>{vehicle.plateNumber}</strong><small>{vehicle.driver} · {vehicle.destination}</small></span><b>{vehicle.speed} km/h</b><span className="route-progress"><i style={{ width: `${vehicle.progress}%` }} /></span><em>{vehicle.progress}%</em></button>)}</div></section><section className="panel live-detail"><div className="panel-header"><div><p className="eyebrow">Selected signal</p><h2>{selectedVehicle.plateNumber}</h2></div><span className="status-badge on-route"><b />{selectedVehicle.status}</span></div><div className="signal-number">{selectedVehicle.speed}<small>km/h current speed</small></div><div className="telemetry-grid"><Telemetry label="Driver" value={selectedVehicle.driver} icon="◌" /><Telemetry label="Destination" value={selectedVehicle.destination} icon="⌖" /><Telemetry label="ETA" value={selectedVehicle.eta} icon="◷" /><Telemetry label="GPS device" value={selectedVehicle.vehicleData} icon="⌁" /></div><div style={{ padding: '18px 24px' }}><a href={`https://www.google.com/maps/@${selectedVehicle.lat},${selectedVehicle.lng},14z?entry=ttu`} target="_blank" rel="noopener noreferrer" className="outline-button" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', textDecoration: 'none', width: '100%', boxSizing: 'border-box' }}>📍 Open in Google Maps App ↗</a></div></section></div>}
    {activeNav === 'Vehicles' && <DataTable title="All vehicles" action="Add vehicle" onAction={onAddVehicle} editAction="Edit selected" onEditAction={() => onEditVehicle(selectedVehicle)} headers={['Plate number', 'Vehicle', 'Driver', 'Status', 'Speed', 'Destination']} rows={vehicles.map((vehicle) => [vehicle.plateNumber, vehicle.name, vehicle.driver, vehicle.status, vehicle.speed ? `${vehicle.speed} km/h` : 'Parked', vehicle.destination])} onRow={(index) => onSelectVehicle(vehicles[index].id)} onEdit={(index) => onEditVehicle(vehicles[index])} />}
    {activeNav === 'Deliveries' && <DataTable title="Delivery queue" headers={['Delivery', 'Customer Name', 'Vehicle', 'Status', 'Progress', 'ETA']} rows={deliveryRows.map((row) => [row.order, row.customerName || row.customer, row.plateNumber, row.status === 'On route' ? 'In transit' : row.status, `${row.progress}%`, row.eta])} />}
    {activeNav === 'Drivers' && <DataTable title="Assigned drivers" headers={['Driver', 'Vehicle', 'Status', 'Hours today', 'Rating', 'Next stop']} rows={driverRows.map((row) => [row.driver, row.plateNumber, row.status, `${row.hours} h`, `${row.rating} / 5`, row.destination])} onRow={(index) => onSelectVehicle(vehicles[index].id)} onDelete={(index) => onDeleteVehicle(vehicles[index].id)} />}
    {activeNav === 'Reports' && <div className="report-grid"><StatCard label="Completed deliveries" value={String(completed).padStart(2, '0')} note="fully delivered" icon="✓" tone="olive" /><StatCard label="Average speed" value={`${Math.round(vehicles.reduce((sum, vehicle) => sum + vehicle.speed, 0) / vehicles.length)} km/h`} note="across active fleet" icon="↗" tone="coral" /><StatCard label="Route coverage" value={`${Math.round(vehicles.reduce((sum, vehicle) => sum + vehicle.progress, 0) / vehicles.length)}%`} note="average progress" icon="◒" tone="gold" /><section className="panel report-summary"><div className="panel-header"><div><p className="eyebrow">Daily summary</p><h2>Operational health</h2></div><span className="status-badge on-route"><b />Good standing</span></div><div className="report-bars">{vehicles.map((vehicle) => <div key={vehicle.id}><span>{vehicle.plateNumber}</span><i><b style={{ width: `${Math.max(vehicle.progress, 8)}%` }} /></i><strong>{vehicle.progress}%</strong></div>)}</div></section></div>}
    {activeNav === 'Settings' && <section className="panel settings-panel"><div className="panel-header"><div><p className="eyebrow">Preferences</p><h2>Workspace settings</h2></div></div><div className="settings-list"><label><span><strong>Live telemetry refresh</strong><small>Update moving vehicle speed every few seconds</small></span><input type="checkbox" defaultChecked /></label><label><span><strong>Offline demo data</strong><small>Keep the locally saved fleet available when the API is offline</small></span><input type="checkbox" defaultChecked /></label><label><span><strong>System connection</strong><small>{'Backend API is connected in this session.'}</small></span><span className="status-badge on-route"><b />Ready</span></label></div></section>}
  </>;
}

function DataTable({ title, action, onAction, editAction, onEditAction, headers, rows, onRow, onDelete, onEdit }: { title: string; action?: string; onAction?: () => void; editAction?: string; onEditAction?: () => void; headers: string[]; rows: string[][]; onRow?: (index: number) => void; onDelete?: (index: number) => void; onEdit?: (index: number) => void }) {
  return <section className="panel data-panel"><div className="panel-header"><div><p className="eyebrow">Operations</p><h2>{title}</h2></div><div className="table-actions">{editAction && <button className="outline-button table-edit-action" onClick={onEditAction} disabled={!rows.length}><span>✎</span>{editAction}</button>}{action && <button className="primary-button" onClick={onAction}><span>+</span>{action}</button>}</div></div><div className="data-table"><div className="data-row data-head">{headers.map((header) => <span key={header}>{header}</span>)}{(onDelete || onEdit) && <span>Action</span>}</div>{rows.map((row, index) => <button className="data-row" key={`${row[0]}-${index}`} onClick={() => onRow?.(index)}>{row.map((cell, cellIndex) => <span key={`${cell}-${cellIndex}`} className={cellIndex === 0 ? 'data-primary' : ''}>{cell}</span>)}{onDelete && <span className="data-delete-icon" role="button" tabIndex={0} title={`Delete ${row[0]}`} aria-label={`Delete ${row[0]}`} onClick={(event) => { event.stopPropagation(); onDelete(index); }} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); event.stopPropagation(); onDelete(index); } }}>⌫</span>}{onEdit && <span className="data-edit-icon" role="button" tabIndex={0} title={`Edit ${row[0]}`} aria-label={`Edit ${row[0]}`} onClick={(event) => { event.stopPropagation(); onEdit(index); }} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); event.stopPropagation(); onEdit(index); } }}>✎</span>}</button>)}</div></section>;
}
