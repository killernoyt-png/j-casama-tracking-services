// Firebase Realtime Database client. The browser talks directly to the
// Singapore database, so the hosted dashboard does not depend on localhost.

const FIREBASE_DATABASE_URL =
  'https://trucking-system--jcasama-ts-default-rtdb.asia-southeast1.firebasedatabase.app';
const TRACKER_DEVICE_IDS = ['TRK-ESP32-001'] as const;

export interface TrackingItem {
  id: number;
  title: string;
  description?: string;
  status: 'pending' | 'in_progress' | 'completed' | 'cancelled';
  priority: 'low' | 'medium' | 'high' | 'urgent';
  created_at: string;
  updated_at: string;
}

export interface CreateItemRequest {
  title: string;
  description?: string;
  status?: string;
  priority?: string;
}

export interface Stats {
  total: Array<{ count: number }>;
  by_status: Array<{ status: string; count: number }>;
  by_priority: Array<{ priority: string; count: number }>;
}

export interface TelemetryRecord {
  device_id: string;
  from?: string;
  to?: string;
  destination_latitude?: number | null;
  destination_longitude?: number | null;
  latitude: number | null;
  longitude: number | null;
  speed_kmh?: number | null;
  satellites?: number;
  has_fix?: boolean;
  gps_fix_at?: string | null;
  last_seen_at?: string;
  modem_responding?: boolean;
  sim_ready?: boolean;
  network_registered?: boolean;
  network_status_known?: boolean;
  sms_ready?: boolean;
  cellular_data_connected?: boolean;
  signal_quality?: number;
  status?: string;
  created_at?: string;
  updated_at?: string;
}

type FirebaseTelemetry = Omit<TelemetryRecord, 'last_seen_at' | 'updated_at' | 'created_at'> & {
  last_seen_at?: string | number;
  updated_at?: string | number;
  created_at?: string | number;
};

function firebaseUrl(path: string): string {
  return `${FIREBASE_DATABASE_URL}/${path.replace(/^\/+/, '')}.json`;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(firebaseUrl(path), {
    cache: 'no-store',
    ...init,
    headers: { 'Content-Type': 'application/json', ...init?.headers },
  });
  if (!response.ok) {
    const details = await response.text();
    throw new Error(details || `Firebase request failed (${response.status})`);
  }
  if (response.status === 204) return null as T;
  return response.json() as Promise<T>;
}

function asIsoDate(value: string | number | undefined): string | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) return new Date(value).toISOString();
  if (typeof value === 'string' && value.trim()) return value;
  return undefined;
}

function normalizeTelemetry(deviceId: string, value: FirebaseTelemetry): TelemetryRecord {
  return {
    ...value,
    device_id: value.device_id || deviceId,
    latitude: typeof value.latitude === 'number' ? value.latitude : null,
    longitude: typeof value.longitude === 'number' ? value.longitude : null,
    last_seen_at: asIsoDate(value.last_seen_at),
    updated_at: asIsoDate(value.updated_at),
    created_at: asIsoDate(value.created_at),
  };
}

function normalizeItem(id: string, value: Omit<TrackingItem, 'id'>): TrackingItem {
  return { ...value, id: Number(id) };
}

export const trackingAPI = {
  async getItems(): Promise<TrackingItem[]> {
    const values = await request<Record<string, Omit<TrackingItem, 'id'>> | null>('items');
    return Object.entries(values ?? {})
      .map(([id, value]) => normalizeItem(id, value))
      .filter((item) => Number.isFinite(item.id))
      .sort((a, b) => b.id - a.id);
  },

  async getItem(id: number): Promise<TrackingItem> {
    const value = await request<Omit<TrackingItem, 'id'> | null>(`items/${id}`);
    if (!value) throw new Error('Tracking item not found');
    return normalizeItem(String(id), value);
  },

  async createItem(data: CreateItemRequest): Promise<TrackingItem> {
    const id = Date.now();
    const now = new Date().toISOString();
    const item: Omit<TrackingItem, 'id'> = {
      title: data.title,
      description: data.description ?? '',
      status: (data.status as TrackingItem['status']) ?? 'pending',
      priority: (data.priority as TrackingItem['priority']) ?? 'medium',
      created_at: now,
      updated_at: now,
    };
    await request<unknown>(`items/${id}`, { method: 'PUT', body: JSON.stringify(item) });
    return { id, ...item };
  },

  async updateItem(id: number, data: Partial<CreateItemRequest>): Promise<TrackingItem> {
    const current = await trackingAPI.getItem(id);
    const updated: Omit<TrackingItem, 'id'> = {
      title: data.title ?? current.title,
      description: data.description ?? current.description ?? '',
      status: (data.status as TrackingItem['status']) ?? current.status,
      priority: (data.priority as TrackingItem['priority']) ?? current.priority,
      created_at: current.created_at,
      updated_at: new Date().toISOString(),
    };
    await request<unknown>(`items/${id}`, { method: 'PUT', body: JSON.stringify(updated) });
    return { id, ...updated };
  },

  async deleteItem(id: number): Promise<void> {
    await request<unknown>(`items/${id}`, { method: 'DELETE' });
  },

  async deleteVehicle(vehicleId: string, databaseId?: number): Promise<void> {
    const items = await trackingAPI.getItems();
    const matchingItems = items.filter((item) => {
      if (item.id === databaseId) return true;
      try {
        const details = JSON.parse(item.description || '') as { vehicle_id?: unknown };
        return details.vehicle_id === vehicleId;
      } catch {
        return false;
      }
    });
    await Promise.all(matchingItems.map((item) => trackingAPI.deleteItem(item.id)));
  },

  async getStats(): Promise<Stats> {
    const items = await trackingAPI.getItems();
    const statuses = new Map<string, number>();
    const priorities = new Map<string, number>();
    for (const item of items) {
      statuses.set(item.status, (statuses.get(item.status) ?? 0) + 1);
      priorities.set(item.priority, (priorities.get(item.priority) ?? 0) + 1);
    }
    return {
      total: [{ count: items.length }],
      by_status: [...statuses].map(([status, count]) => ({ status, count })),
      by_priority: [...priorities].map(([priority, count]) => ({ priority, count })),
    };
  },

  async healthCheck(): Promise<boolean> {
    try {
      await request<unknown>(`telemetry/${TRACKER_DEVICE_IDS[0]}`);
      return true;
    } catch {
      return false;
    }
  },

  async getTelemetry(): Promise<TelemetryRecord[]> {
    const values = await Promise.all(TRACKER_DEVICE_IDS.map(async (deviceId) => ({
      deviceId,
      value: await request<FirebaseTelemetry | null>(`telemetry/${deviceId}`),
    })));
    return values.flatMap(({ deviceId, value }) => value ? [normalizeTelemetry(deviceId, value)] : []);
  },

  async setDestination(deviceId: string, destination: string, latitude?: number, longitude?: number): Promise<void> {
    await request<unknown>(`config/${encodeURIComponent(deviceId)}`, {
      method: 'PUT',
      body: JSON.stringify({
        device_id: deviceId,
        to: destination,
        destination_latitude: latitude ?? null,
        destination_longitude: longitude ?? null,
        updated_at: { '.sv': 'timestamp' },
      }),
    });
  },

  async deleteTelemetry(deviceId: string): Promise<void> {
    await Promise.all([
      request<unknown>(`telemetry/${encodeURIComponent(deviceId)}`, { method: 'DELETE' }),
      request<unknown>(`config/${encodeURIComponent(deviceId)}`, { method: 'DELETE' }),
    ]);
  },
};
