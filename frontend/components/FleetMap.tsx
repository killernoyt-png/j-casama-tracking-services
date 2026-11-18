'use client';

import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

export type MapVehicle = {
  id: string;
  plateNumber: string;
  name: string;
  driver: string;
  vehicleData: string;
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
};

interface FleetMapProps {
  vehicles: MapVehicle[];
  selectedId: string;
  onSelectVehicle: (id: string) => void;
  isLive: boolean;
  mapType?: 'map' | 'satellite';
  onMapTypeChange?: (type: 'map' | 'satellite') => void;
}

export default function FleetMap({
  vehicles,
  selectedId,
  onSelectVehicle,
  isLive,
  mapType = 'satellite',
  onMapTypeChange,
}: FleetMapProps) {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const markersRef = useRef<{ [key: string]: L.Marker }>({});
  const routePolylineRef = useRef<L.Polyline | null>(null);
  const movementTrailRef = useRef<L.Polyline | null>(null);
  const vehicleTrailsRef = useRef<{ [key: string]: [number, number][] }>({});
  const waypointMarkersRef = useRef<L.Marker[]>([]);
  const markerFramesRef = useRef<Record<string, number>>({});
  const markerIconKeysRef = useRef<Record<string, string>>({});
  const lastFollowPanRef = useRef(0);

  const [localActiveLayer, setLocalActiveLayer] = useState<'map' | 'satellite'>(mapType);
  const activeLayer = onMapTypeChange ? mapType : localActiveLayer;
  const [followLive, setFollowLive] = useState(true);
  const [mapZoom, setMapZoom] = useState(17);
  const [pressedControl, setPressedControl] = useState<string | null>(null);
  const controlFeedbackTimerRef = useRef<number | null>(null);

  const selectedVehicle = vehicles.find((v) => v.id === selectedId) ?? vehicles[0];
  const selectedVehicleId = selectedVehicle?.id;
  const selectedDestinationLat = selectedVehicle?.destinationLat;
  const selectedDestinationLng = selectedVehicle?.destinationLng;
  const selectedVehicleRef = useRef(selectedVehicle);
  const [roadRoute, setRoadRoute] = useState<{
    vehicleId: string;
    destinationLat: number;
    destinationLng: number;
    coordinates: [number, number][];
  } | null>(null);

  useEffect(() => {
    selectedVehicleRef.current = selectedVehicle;
  }, [selectedVehicle]);

  useEffect(() => {
    if (
      !selectedVehicleId || typeof selectedDestinationLat !== 'number' || !Number.isFinite(selectedDestinationLat) ||
      typeof selectedDestinationLng !== 'number' || !Number.isFinite(selectedDestinationLng)
    ) {
      return;
    }

    const vehicleId = selectedVehicleId;
    const destinationLat = selectedDestinationLat;
    const destinationLng = selectedDestinationLng;
    let active = true;
    let controller: AbortController | null = null;

    const updateRoadRoute = async () => {
      const currentVehicle = selectedVehicleRef.current;
      if (!currentVehicle || currentVehicle.id !== vehicleId) return;

      controller?.abort();
      controller = new AbortController();
      try {
        const response = await fetch(
          `https://router.project-osrm.org/route/v1/driving/${currentVehicle.lng},${currentVehicle.lat};${destinationLng},${destinationLat}?overview=full&geometries=geojson&steps=false`,
          { signal: controller.signal },
        );
        if (!response.ok) return;
        const result = await response.json() as {
          code?: string;
          routes?: { geometry?: { coordinates?: [number, number][] } }[];
        };
        const routeCoordinates = result.routes?.[0]?.geometry?.coordinates;
        if (!active || result.code !== 'Ok' || !routeCoordinates || routeCoordinates.length < 2) return;

        setRoadRoute({
          vehicleId,
          destinationLat,
          destinationLng,
          coordinates: routeCoordinates.map(([longitude, latitude]) => [latitude, longitude]),
        });
      } catch {
        // Keep the last valid road route if the routing service is temporarily unavailable.
      }
    };

    void updateRoadRoute();
    const timer = window.setInterval(() => void updateRoadRoute(), 10_000);
    return () => {
      active = false;
      window.clearInterval(timer);
      controller?.abort();
    };
  }, [selectedVehicleId, selectedDestinationLat, selectedDestinationLng]);

  // Initialize Map
  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    // Center on User's exact Google Maps Philippine Server (Tacurong, Sultan Kudarat: 6.7207207, 124.5330673, 14z)
    const initialCenter: [number, number] = [selectedVehicle?.lat || 6.7207207, selectedVehicle?.lng || 124.5330673];

    const map = L.map(mapContainerRef.current, {
      center: initialCenter,
      zoom: 17,
      zoomControl: false, // We use custom styled controls matching the dashboard
      attributionControl: false,
    });
    const updateZoom = () => setMapZoom(map.getZoom());
    map.on('zoomend', updateZoom);

    // Google Maps Tile URLs (Philippines / Global coverage)
    const googleRoadmapUrl = 'https://mt1.google.com/vt/lyrs=m&x={x}&y={y}&z={z}&hl=en';
    const initialUrl = activeLayer === 'satellite'
      ? 'https://mt1.google.com/vt/lyrs=y&x={x}&y={y}&z={z}&hl=en' // Hybrid satellite + roads
      : googleRoadmapUrl;

    const tileLayer = L.tileLayer(initialUrl, {
      maxZoom: 20,
      subdomains: ['mt0', 'mt1', 'mt2', 'mt3'],
    }).addTo(map);

    // Custom attribution badge
    L.control.attribution({ prefix: false, position: 'bottomright' })
      .addAttribution('&copy; <a href="https://maps.google.com" target="_blank" rel="noopener noreferrer">Google Maps</a> · PH Live Server')
      .addTo(map);

    tileLayerRef.current = tileLayer;
    mapInstanceRef.current = map;

    return () => {
      map.off('zoomend', updateZoom);
      map.remove();
      mapInstanceRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!mapContainerRef.current || !mapInstanceRef.current) return;
    const observer = new ResizeObserver(() => mapInstanceRef.current?.invalidateSize({ animate: false }));
    observer.observe(mapContainerRef.current);
    return () => observer.disconnect();
  }, []);

  // Handle Map Type (Roadmap vs Satellite) switch
  useEffect(() => {
    if (!tileLayerRef.current || !mapInstanceRef.current) return;

    const tileUrl = activeLayer === 'satellite'
      ? 'https://mt1.google.com/vt/lyrs=y&x={x}&y={y}&z={z}&hl=en'
      : 'https://mt1.google.com/vt/lyrs=m&x={x}&y={y}&z={z}&hl=en';

    tileLayerRef.current.setUrl(tileUrl);
  }, [activeLayer]);

  // Update vehicle markers and routes on map
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    const activeVehicleIds = new Set(vehicles.map((vehicle) => vehicle.id));
    let hasActiveRoute = false;
    let hasActiveMovementTrail = false;
    let hasActiveDestinationMarker = false;
    Object.entries(markersRef.current).forEach(([vehicleId, marker]) => {
      if (activeVehicleIds.has(vehicleId)) return;
      const frame = markerFramesRef.current[vehicleId];
      if (frame !== undefined) cancelAnimationFrame(frame);
      marker.remove();
      delete markersRef.current[vehicleId];
      delete vehicleTrailsRef.current[vehicleId];
      delete markerFramesRef.current[vehicleId];
      delete markerIconKeysRef.current[vehicleId];
    });

    vehicles.forEach((vehicle) => {
      const point: [number, number] = [vehicle.lat, vehicle.lng];
      const trail = vehicleTrailsRef.current[vehicle.id] ?? [];
      const previous = trail[trail.length - 1];
      if (!previous || previous[0] !== point[0] || previous[1] !== point[1]) {
        vehicleTrailsRef.current[vehicle.id] = [...trail, point].slice(-300);
      }
    });

    // Update or create vehicle markers
    vehicles.forEach((vehicle) => {
      const isSelected = vehicle.id === selectedId;
      const isM16Muc = vehicle.plateNumber.trim().toUpperCase() === 'M16MUC' || vehicle.driver.trim().toUpperCase() === 'HENCE';
      const truckScale = Math.min(1.12, Math.max(0.58, 0.65 + (mapZoom - 14) * 0.12));
      const truckWidth = 38 * truckScale;
      const truckHeight = 100 * truckScale;
      const markerWidth = Math.max(64, Math.ceil(truckWidth));
      const markerHeight = Math.ceil(25 + truckHeight);
      const statusColor = vehicle.status === 'On route' ? '#d97870' : vehicle.status === 'Delayed' ? '#dfb86e' : '#8bb1b1';
      const statusBg = isSelected ? '#2d3b24' : '#ffffff';
      const textColor = isSelected ? '#ffffff' : '#1e2a1b';
      const iconKey = [vehicle.plateNumber, isSelected, statusColor, isM16Muc ? truckScale.toFixed(2) : ''].join(':');

      const customIcon = L.divIcon({
        className: 'custom-fleet-marker',
        html: `
          <div style="
            position: relative;
            display: flex;
            flex-direction: column;
            align-items: center;
            cursor: pointer;
          ">
            <div style="
              background: ${statusBg};
              color: ${textColor};
              font-family: Arial, sans-serif;
              font-size: 10px;
              font-weight: 700;
              padding: 2px 6px;
              border-radius: 4px;
              border: 1px solid rgba(0,0,0,0.15);
              box-shadow: 0 2px 6px rgba(0,0,0,0.25);
              white-space: nowrap;
              margin-bottom: 3px;
              display: flex;
              align-items: center;
              gap: 4px;
            ">
              <span style="display: inline-block; width: 6px; height: 6px; border-radius: 50%; background: ${statusColor};"></span>
              ${vehicle.plateNumber}
            </div>
            ${isM16Muc ? `
              <svg width="${truckWidth}" height="${truckHeight}" viewBox="0 0 48 128" aria-label="M16MUC ${isLive ? 'live' : 'last known'} vehicle position" role="img" style="display: block; flex: none; overflow: visible; filter: drop-shadow(0 2px 2px rgba(0,0,0,0.4));">
                <rect x="1.5" y="43" width="4" height="12" rx="2" fill="#30363a" />
                <rect x="42.5" y="43" width="4" height="12" rx="2" fill="#30363a" />
                <rect x="1.5" y="83" width="4" height="12" rx="2" fill="#30363a" />
                <rect x="42.5" y="83" width="4" height="12" rx="2" fill="#30363a" />
                <rect x="6" y="39" width="36" height="87" rx="3" fill="#f7f8f7" stroke="#aeb4b7" stroke-width="2" />
                <path d="M10 45h28M10 120h28" stroke="#e0e3e3" stroke-width="1.5" />
                <path d="M10 5h28c4 0 7 4 7 9v17c0 6-3 9-8 9H11c-5 0-8-3-8-9V14c0-5 3-9 7-9Z" fill="#20aeda" stroke="#14536d" stroke-width="2" />
                <path d="M12 8h24c4 0 6 2 7 6l1 9H4l1-9c1-4 3-6 7-6Z" fill="#55c9ef" stroke="#1888b4" stroke-width="1.2" />
                <path d="M10 24h28v8c0 3-2 5-6 5H16c-4 0-6-2-6-5Z" fill="#17252d" stroke="#dbe5e8" stroke-width="1.5" />
                <path d="M3 14l-2 5 4 2M45 14l2 5-4 2" fill="#35b8e5" stroke="#14536d" stroke-width="1.2" stroke-linejoin="round" />
                <rect x="5" y="29" width="3" height="5" rx="1" fill="#e5fbff" />
                <rect x="40" y="29" width="3" height="5" rx="1" fill="#e5fbff" />
              </svg>
            ` : `
              <div style="
                width: 32px;
                height: 32px;
                border-radius: 50%;
                background: ${isSelected ? '#2d3b24' : statusColor};
                border: 3px solid #ffffff;
                box-shadow: 0 4px 10px rgba(0,0,0,0.35);
                display: grid;
                place-items: center;
                color: #ffffff;
                font-size: 14px;
                font-weight: bold;
                transition: transform 0.2s ease;
              ">
                ${vehicle.status === 'On route' ? '↗' : vehicle.status === 'Delayed' ? '!' : '●'}
              </div>
            `}
          </div>
        `,
        iconSize: [isM16Muc ? markerWidth : 40, isM16Muc ? markerHeight : 48],
        iconAnchor: [isM16Muc ? markerWidth / 2 : 20, isM16Muc ? 24 + truckHeight / 2 : 24],
      });

      if (markersRef.current[vehicle.id]) {
        const marker = markersRef.current[vehicle.id];
        const currentPosition = marker.getLatLng();
        const targetPosition = L.latLng(vehicle.lat, vehicle.lng);
        if (map.distance(currentPosition, targetPosition) > 0.2) {
          const frame = markerFramesRef.current[vehicle.id];
          if (frame !== undefined) cancelAnimationFrame(frame);
          const start = performance.now();
          const duration = 450;
          const updatePosition = (timestamp: number) => {
            const progress = Math.min(1, (timestamp - start) / duration);
            const eased = progress * progress * (3 - 2 * progress);
            marker.setLatLng([
              currentPosition.lat + (vehicle.lat - currentPosition.lat) * eased,
              currentPosition.lng + (vehicle.lng - currentPosition.lng) * eased,
            ]);
            if (progress < 1) {
              markerFramesRef.current[vehicle.id] = requestAnimationFrame(updatePosition);
            } else {
              delete markerFramesRef.current[vehicle.id];
            }
          };
          markerFramesRef.current[vehicle.id] = requestAnimationFrame(updatePosition);
        }
        if (markerIconKeysRef.current[vehicle.id] !== iconKey) {
          marker.setIcon(customIcon);
          markerIconKeysRef.current[vehicle.id] = iconKey;
        }
        if (!map.hasLayer(marker)) marker.addTo(map);
      } else {
        const marker = L.marker([vehicle.lat, vehicle.lng], { icon: customIcon }).addTo(map);

        marker.on('click', () => {
          onSelectVehicle(vehicle.id);
        });

        markersRef.current[vehicle.id] = marker;
        markerIconKeysRef.current[vehicle.id] = iconKey;
      }

      // Bind Popup with Google Maps App Link
      const googleMapsUrl = `https://www.google.com/maps/search/?api=1&query=${vehicle.lat},${vehicle.lng}`;
      markersRef.current[vehicle.id].bindPopup(`
        <div style="font-family: Arial, sans-serif; font-size: 12px; color: #222; min-width: 190px; line-height: 1.4;">
          <div style="font-size: 14px; font-weight: bold; color: #2d3b24; margin-bottom: 2px;">
            ${vehicle.plateNumber}
          </div>
          <div style="color: #666; font-size: 11px; margin-bottom: 8px;">
            ${vehicle.name} · ${vehicle.driver}
          </div>
          <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 4px; background: #f7f7f3; padding: 6px; border-radius: 4px; margin-bottom: 8px;">
            <div><strong>Speed:</strong> ${vehicle.speed ? `${vehicle.speed} km/h` : 'Parked'}</div>
            <div><strong>Status:</strong> ${vehicle.status}</div>
            <div style="grid-column: span 2;"><strong>Destination:</strong> ${vehicle.destination}</div>
          </div>
          <a href="${googleMapsUrl}" target="_blank" rel="noopener noreferrer" style="
            display: block;
            text-align: center;
            background: #2d3b24;
            color: #ffffff;
            padding: 6px 8px;
            border-radius: 4px;
            text-decoration: none;
            font-weight: bold;
            font-size: 11px;
          ">
            🗺️ Open in Google Maps App &rarr;
          </a>
        </div>
      `);
    });

    // Draw route for the selected vehicle
    if (selectedVehicle) {
      const vehiclePos: [number, number] = [selectedVehicle.lat, selectedVehicle.lng];
      const movementTrail = vehicleTrailsRef.current[selectedVehicle.id] ?? [vehiclePos];
      if (movementTrail.length > 1) {
        if (movementTrailRef.current) {
          movementTrailRef.current.setLatLngs(movementTrail);
          if (!map.hasLayer(movementTrailRef.current)) movementTrailRef.current.addTo(map);
        } else {
          movementTrailRef.current = L.polyline(movementTrail, {
            color: '#dfb86e',
            weight: 4,
            opacity: 0.8,
            dashArray: '2, 8',
          }).addTo(map);
        }
        hasActiveMovementTrail = true;
      }
      const hasDestination =
        typeof selectedVehicle.destinationLat === 'number' && Number.isFinite(selectedVehicle.destinationLat) &&
        typeof selectedVehicle.destinationLng === 'number' && Number.isFinite(selectedVehicle.destinationLng);
      if (hasDestination) {
        const destination: [number, number] = [selectedVehicle.destinationLat!, selectedVehicle.destinationLng!];
        const routeMatchesSelection = roadRoute?.vehicleId === selectedVehicle.id &&
          roadRoute.destinationLat === destination[0] && roadRoute.destinationLng === destination[1];

        if (routeMatchesSelection && roadRoute.coordinates.length > 1) {
          const routeCoordinates = [...roadRoute.coordinates];
          routeCoordinates[0] = vehiclePos;
          const routeEnd = routeCoordinates[routeCoordinates.length - 1];
          if (map.distance(routeEnd, destination) > 0.5) routeCoordinates.push(destination);
          if (routePolylineRef.current) {
            routePolylineRef.current.setLatLngs(routeCoordinates);
            routePolylineRef.current.setStyle({ dashArray: selectedVehicle.status === 'Delayed' ? '6, 8' : undefined });
            if (!map.hasLayer(routePolylineRef.current)) routePolylineRef.current.addTo(map);
          } else {
            routePolylineRef.current = L.polyline(routeCoordinates, {
              color: '#45c5d8',
              weight: 4,
              opacity: 0.85,
              smoothFactor: 0,
              dashArray: selectedVehicle.status === 'Delayed' ? '6, 8' : undefined,
            }).addTo(map);
          }
          hasActiveRoute = true;
        }

        const destIcon = L.divIcon({
          className: 'destination-pin',
          html: `<div style="transform: translate(-50%, -50%);"><span style="display: block; width: 18px; height: 18px; border-radius: 4px; background: #2d3b24; border: 2px solid #ffffff; box-shadow: 0 2px 6px rgba(0,0,0,0.4); display: grid; place-items: center; color: #dfb86e; font-size: 10px; font-weight: bold;">◆</span></div>`,
          iconSize: [18, 18],
        });
        const existingDestinationMarker = waypointMarkersRef.current[0];
        if (existingDestinationMarker) {
          existingDestinationMarker.setLatLng(destination);
          existingDestinationMarker.getTooltip()?.setContent(selectedVehicle.destination);
        } else {
          waypointMarkersRef.current.push(L.marker(destination, { icon: destIcon })
            .addTo(map)
            .bindTooltip(selectedVehicle.destination, { permanent: true, direction: 'top', offset: [0, -10] }));
        }
        hasActiveDestinationMarker = true;
      }
    }

    if (!hasActiveRoute && routePolylineRef.current) {
      routePolylineRef.current.remove();
      routePolylineRef.current = null;
    }
    if (!hasActiveMovementTrail && movementTrailRef.current) {
      movementTrailRef.current.remove();
      movementTrailRef.current = null;
    }
    if (!hasActiveDestinationMarker) {
      waypointMarkersRef.current.forEach((marker) => marker.remove());
      waypointMarkersRef.current = [];
    }
  }, [vehicles, selectedId, roadRoute, mapZoom, isLive]);

  // Keep the camera on the selected tracker while live following is enabled.
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!isLive || !followLive || !map || !selectedVehicle) return;
    const target = L.latLng(selectedVehicle.lat, selectedVehicle.lng);
    if (map.distance(map.getCenter(), target) < 12) return;
    const now = performance.now();
    if (now - lastFollowPanRef.current < 1_200) return;
    lastFollowPanRef.current = now;
    map.panTo(target, { animate: true, duration: 0.8, easeLinearity: 0.2 });
  }, [isLive, followLive, selectedId, selectedVehicle?.lat, selectedVehicle?.lng]);

  // Controls handler
  const handleZoomIn = () => mapInstanceRef.current?.zoomIn();
  const handleZoomOut = () => mapInstanceRef.current?.zoomOut();
  const handleRecenter = () => {
    const map = mapInstanceRef.current;
    if (!map || !selectedVehicle) return;

    const hasDestination = Number.isFinite(selectedVehicle.destinationLat) && Number.isFinite(selectedVehicle.destinationLng);
    if (!hasDestination) {
      map.flyTo([selectedVehicle.lat, selectedVehicle.lng], 17, { duration: 0.6 });
      return;
    }

    const destination: [number, number] = [selectedVehicle.destinationLat!, selectedVehicle.destinationLng!];
    const hasFreshRoadRoute = roadRoute?.vehicleId === selectedVehicle.id &&
      roadRoute.destinationLat === destination[0] && roadRoute.destinationLng === destination[1];
    const routePoints: [number, number][] = hasFreshRoadRoute
      ? [...roadRoute.coordinates, [selectedVehicle.lat, selectedVehicle.lng], destination]
      : [[selectedVehicle.lat, selectedVehicle.lng], destination];

    setFollowLive(false);
    map.fitBounds(L.latLngBounds(routePoints), {
      paddingTopLeft: [28, 56],
      paddingBottomRight: [28, 28],
      maxZoom: 16,
      animate: true,
      duration: 0.7,
    });
  };

  const handleFollowLive = () => {
    if (!isLive) return;
    setFollowLive(true);
    if (selectedVehicle) {
      mapInstanceRef.current?.flyTo([selectedVehicle.lat, selectedVehicle.lng], 17, { duration: 0.6 });
    }
  };

  const runControlAction = (control: string, action: () => void) => {
    setPressedControl(control);
    if (controlFeedbackTimerRef.current !== null) window.clearTimeout(controlFeedbackTimerRef.current);
    controlFeedbackTimerRef.current = window.setTimeout(() => {
      setPressedControl(null);
      controlFeedbackTimerRef.current = null;
    }, 180);
    action();
  };

  const handleToggleLayer = (layer: 'map' | 'satellite') => {
    if (onMapTypeChange) onMapTypeChange(layer);
    else setLocalActiveLayer(layer);
  };

  const googleMapsSearchUrl = `https://www.google.com/maps/@${selectedVehicle?.lat || 6.7207207},${selectedVehicle?.lng || 124.5330673},14z?entry=ttu`;

  return (
    <div style={{ position: 'relative', width: '100%', height: '100%' }}>
      {/* Top Map Action Bar */}
      <div style={{
        position: 'absolute',
        top: '12px',
        right: '12px',
        zIndex: 500,
        display: 'flex',
        alignItems: 'center',
        gap: '6px',
        background: 'rgba(255, 255, 255, 0.95)',
        padding: '4px 6px',
        borderRadius: '6px',
        boxShadow: '0 2px 8px rgba(0,0,0,0.15)',
      }}>
        <button
          type="button"
          onClick={() => handleToggleLayer('map')}
          style={{
            border: 'none',
            padding: '4px 9px',
            borderRadius: '4px',
            fontSize: '11px',
            fontWeight: 700,
            cursor: 'pointer',
            background: activeLayer === 'map' ? '#2d3b24' : 'transparent',
            color: activeLayer === 'map' ? '#ffffff' : '#666666',
            transition: '0.2s ease',
          }}
        >
          Map
        </button>
        <button
          type="button"
          onClick={() => handleToggleLayer('satellite')}
          style={{
            border: 'none',
            padding: '4px 9px',
            borderRadius: '4px',
            fontSize: '11px',
            fontWeight: 700,
            cursor: 'pointer',
            background: activeLayer === 'satellite' ? '#2d3b24' : 'transparent',
            color: activeLayer === 'satellite' ? '#ffffff' : '#666666',
            transition: '0.2s ease',
          }}
        >
          Satellite
        </button>
        <span style={{ width: '1px', height: '14px', background: '#ddd', margin: '0 2px' }} />
        <button
          type="button"
          onClick={() => runControlAction('zoom-in', handleZoomIn)}
          aria-label="Zoom in"
          title="Zoom In"
          style={{
            border: 'none',
            background: '#f0f0eb',
            width: '24px',
            height: '24px',
            borderRadius: '4px',
            cursor: 'pointer',
            fontWeight: 'bold',
            fontSize: '13px',
            display: 'grid',
            placeItems: 'center',
            transform: pressedControl === 'zoom-in' ? 'scale(0.9)' : 'scale(1)',
            boxShadow: pressedControl === 'zoom-in' ? 'inset 0 1px 3px rgba(0,0,0,0.22)' : '0 1px 2px rgba(0,0,0,0.08)',
            transition: 'transform 140ms ease, box-shadow 140ms ease, background 140ms ease',
          }}
        >
          +
        </button>
        <button
          type="button"
          onClick={() => runControlAction('zoom-out', handleZoomOut)}
          aria-label="Zoom out"
          title="Zoom Out"
          style={{
            border: 'none',
            background: '#f0f0eb',
            width: '24px',
            height: '24px',
            borderRadius: '4px',
            cursor: 'pointer',
            fontWeight: 'bold',
            fontSize: '13px',
            display: 'grid',
            placeItems: 'center',
            transform: pressedControl === 'zoom-out' ? 'scale(0.9)' : 'scale(1)',
            boxShadow: pressedControl === 'zoom-out' ? 'inset 0 1px 3px rgba(0,0,0,0.22)' : '0 1px 2px rgba(0,0,0,0.08)',
            transition: 'transform 140ms ease, box-shadow 140ms ease, background 140ms ease',
          }}
        >
          &minus;
        </button>
        <button
          type="button"
          onClick={() => runControlAction('recenter', handleRecenter)}
          aria-label={`Show ${selectedVehicle?.plateNumber ?? 'selected driver'} route to destination`}
          title="Show selected driver's route and destination"
          style={{
            border: 'none',
            background: '#f0f0eb',
            padding: '0 6px',
            height: '24px',
            borderRadius: '4px',
            cursor: 'pointer',
            fontSize: '11px',
            fontWeight: 700,
            display: 'flex',
            alignItems: 'center',
            gap: '2px',
            transform: pressedControl === 'recenter' ? 'scale(0.96)' : 'scale(1)',
            boxShadow: pressedControl === 'recenter' ? 'inset 0 1px 3px rgba(0,0,0,0.2)' : '0 1px 2px rgba(0,0,0,0.08)',
            transition: 'transform 140ms ease, box-shadow 140ms ease, background 140ms ease',
          }}
        >
          ⌖ Recenter
        </button>
        <button
          type="button"
          onClick={() => runControlAction('follow-live', handleFollowLive)}
          disabled={!isLive}
          title={isLive ? 'Follow selected vehicle in real time' : 'Live follow is unavailable until the tracker has a fresh GPS fix'}
          aria-pressed={isLive && followLive}
          style={{
            border: 'none',
            background: isLive && followLive ? '#d97870' : '#f0f0eb',
            color: isLive && followLive ? '#ffffff' : '#333333',
            padding: '0 7px',
            height: '24px',
            borderRadius: '4px',
            cursor: isLive ? 'pointer' : 'not-allowed',
            opacity: isLive ? 1 : 0.7,
            fontSize: '11px',
            fontWeight: 700,
            position: 'relative',
            paddingRight: isLive && followLive ? '15px' : '7px',
            transform: pressedControl === 'follow-live' ? 'scale(0.96)' : 'scale(1)',
            boxShadow: pressedControl === 'follow-live' ? 'inset 0 1px 3px rgba(0,0,0,0.2)' : '0 1px 2px rgba(0,0,0,0.08)',
            transition: 'transform 140ms ease, box-shadow 140ms ease, background 140ms ease',
          }}
        >
          {!isLive ? 'GPS offline' : followLive ? 'Following live' : 'Follow live'}
          {isLive && followLive && <span aria-label="Live follow is active" style={{
            position: 'absolute',
            top: '3px',
            right: '3px',
            width: '7px',
            height: '7px',
            borderRadius: '50%',
            background: '#171717',
            border: '1px solid rgba(255,255,255,0.9)',
            boxShadow: '0 0 0 1px rgba(0,0,0,0.08)',
          }} />}
        </button>
      </div>

      {/* External Google Maps App Link */}
      <a
        href={googleMapsSearchUrl}
        target="_blank"
        rel="noopener noreferrer"
        title="Open vehicle GPS in Google Maps Application"
        style={{
          position: 'absolute',
          bottom: '12px',
          right: '12px',
          zIndex: 500,
          background: '#ffffff',
          color: '#1a73e8',
          border: '1px solid rgba(0,0,0,0.12)',
          padding: '6px 10px',
          borderRadius: '20px',
          fontSize: '11px',
          fontWeight: 700,
          display: 'flex',
          alignItems: 'center',
          gap: '5px',
          textDecoration: 'none',
          boxShadow: '0 2px 8px rgba(0,0,0,0.18)',
          cursor: 'pointer',
        }}
      >
        <span style={{ fontSize: '13px' }}>📍</span> Open in Google Maps App ↗
      </a>

      {/* Map Legend (Bottom Left) */}
      <div style={{
        position: 'absolute',
        bottom: '12px',
        left: '12px',
        zIndex: 500,
        background: 'rgba(255, 255, 255, 0.92)',
        padding: '6px 12px',
        borderRadius: '6px',
        fontSize: '10px',
        fontFamily: 'Arial, sans-serif',
        color: '#555',
        display: 'flex',
        alignItems: 'center',
        gap: '12px',
        boxShadow: '0 2px 6px rgba(0,0,0,0.1)',
      }}>
        <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
          <i style={{ display: 'inline-block', width: '7px', height: '7px', borderRadius: '50%', background: '#d97870' }} /> On route
        </span>
        <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
          <i style={{ display: 'inline-block', width: '7px', height: '7px', borderRadius: '50%', background: '#8bb1b1' }} /> Idle
        </span>
        <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
          <i style={{ display: 'inline-block', width: '7px', height: '7px', borderRadius: '50%', background: '#dfb86e' }} /> Delayed
        </span>
        <span style={{ display: 'flex', alignItems: 'center', gap: '4px', color: '#2d3b24', fontWeight: 700, borderLeft: '1px solid #ddd', paddingLeft: '8px' }}>
          🇵🇭 {isLive ? 'PH GPS Live' : 'Last known GPS position'}
        </span>
      </div>

      {/* Leaflet Map Div */}
      <div
        ref={mapContainerRef}
        style={{
          width: '100%',
          height: '100%',
          minHeight: '360px',
          background: '#eef0e9',
          borderRadius: '0 0 8px 8px',
        }}
      />
    </div>
  );
}
