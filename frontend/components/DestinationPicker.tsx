'use client';

import { FormEvent, useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

type SearchResult = {
  display_name: string;
  lat: string;
  lon: string;
};

type DestinationPickerProps = {
  initialLatitude?: number;
  initialLongitude?: number;
  onSelect: (place: { name: string; latitude: number; longitude: number }) => void;
  onClose: () => void;
};

export default function DestinationPicker({
  initialLatitude = 6.72072,
  initialLongitude = 124.53307,
  onSelect,
  onClose,
}: DestinationPickerProps) {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResult[]>([]);
  const [selected, setSelected] = useState<SearchResult | null>(null);
  const [searching, setSearching] = useState(false);
  const [message, setMessage] = useState('Search for a place, then select a result.');
  const [mapType, setMapType] = useState<'map' | 'satellite'>('map');

  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;
    const map = L.map(mapContainerRef.current).setView([initialLatitude, initialLongitude], 13);
    const tileLayer = L.tileLayer('https://mt1.google.com/vt/lyrs=m&x={x}&y={y}&z={z}&hl=en', {
      attribution: '&copy; Google Maps',
      maxZoom: 19,
    }).addTo(map);
    tileLayerRef.current = tileLayer;
    map.on('click', (event) => {
      const place: SearchResult = {
        display_name: `${event.latlng.lat.toFixed(6)}, ${event.latlng.lng.toFixed(6)}`,
        lat: String(event.latlng.lat),
        lon: String(event.latlng.lng),
      };
      setSelected(place);
      setResults([]);
      setMessage('Map point selected. Confirm this destination below.');
      if (markerRef.current) markerRef.current.setLatLng(event.latlng);
      else markerRef.current = L.marker(event.latlng).addTo(map);
    });
    mapRef.current = map;
    window.setTimeout(() => map.invalidateSize(), 50);
    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, [initialLatitude, initialLongitude]);

  useEffect(() => {
    if (!tileLayerRef.current) return;
    tileLayerRef.current.setUrl(mapType === 'satellite'
      ? 'https://mt1.google.com/vt/lyrs=y&x={x}&y={y}&z={z}&hl=en'
      : 'https://mt1.google.com/vt/lyrs=m&x={x}&y={y}&z={z}&hl=en');
  }, [mapType]);

  async function searchPlaces(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!query.trim()) return;
    setSearching(true);
    setMessage('Searching map locations...');
    try {
      const response = await fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=6&countrycodes=ph&q=${encodeURIComponent(query)}`, {
        headers: { Accept: 'application/json' },
      });
      if (!response.ok) throw new Error('Search failed');
      const places = await response.json() as SearchResult[];
      setResults(places);
      setMessage(places.length ? 'Select a search result or click directly on the map.' : 'No locations found. Try a nearby landmark or city.');
    } catch {
      setMessage('Map search is unavailable. Check the internet connection and try again.');
    } finally {
      setSearching(false);
    }
  }

  function choosePlace(place: SearchResult) {
    const latitude = Number(place.lat);
    const longitude = Number(place.lon);
    setSelected(place);
    setResults([]);
    mapRef.current?.flyTo([latitude, longitude], 16, { duration: 0.5 });
    if (markerRef.current) markerRef.current.setLatLng([latitude, longitude]);
    else if (mapRef.current) markerRef.current = L.marker([latitude, longitude]).addTo(mapRef.current);
  }

  function confirmDestination() {
    if (!selected) return;
    onSelect({ name: selected.display_name.split(',').slice(0, 2).join(', '), latitude: Number(selected.lat), longitude: Number(selected.lon) });
  }

  return <div className="destination-picker-backdrop" role="dialog" aria-modal="true" aria-label="Choose destination on map">
    <section className="destination-picker">
      <header className="destination-picker-header"><div><p className="eyebrow">Live map destination</p><h2>Choose a destination</h2></div><button type="button" className="close-button" onClick={onClose} aria-label="Close map picker">&times;</button></header>
      <form className="destination-search" onSubmit={searchPlaces}><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search city, street, or landmark" aria-label="Search destination" autoFocus /><button className="primary-button" type="submit" disabled={searching}>{searching ? 'Searching...' : 'Search'}</button></form>
      <p className="destination-picker-message">{message}</p>
      {results.length > 0 && <div className="destination-results" role="listbox" aria-label="Map search results">{results.map((place) => <button type="button" key={`${place.lat}-${place.lon}`} onClick={() => choosePlace(place)}>{place.display_name}</button>)}</div>}
      <div className="destination-map-toolbar"><span>Philippines live map</span><div><button type="button" className={mapType === 'map' ? 'active' : ''} onClick={() => setMapType('map')}>Map</button><button type="button" className={mapType === 'satellite' ? 'active' : ''} onClick={() => setMapType('satellite')}>Satellite</button></div></div>
      <div ref={mapContainerRef} className="destination-picker-map" />
      <footer className="destination-picker-footer"><span>{selected ? selected.display_name : 'No destination selected'}</span><button className="primary-button" type="button" disabled={!selected} onClick={confirmDestination}>Use this destination</button></footer>
    </section>
  </div>;
}
