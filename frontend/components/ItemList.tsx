'use client';

import { TrackingItem } from '@/lib/api';
import { useState } from 'react';

interface ItemListProps {
  items: TrackingItem[];
  onEdit: (item: TrackingItem) => void;
  onDelete: (id: number) => void;
  isLoading: boolean;
}

const statusColors: Record<string, string> = {
  pending: 'bg-yellow-100 text-yellow-800',
  in_progress: 'bg-blue-100 text-blue-800',
  completed: 'bg-green-100 text-green-800',
  cancelled: 'bg-red-100 text-red-800',
};

const priorityColors: Record<string, string> = {
  low: 'bg-gray-100 text-gray-800',
  medium: 'bg-orange-100 text-orange-800',
  high: 'bg-red-100 text-red-800',
  urgent: 'bg-purple-100 text-purple-800',
};

export default function ItemList({ items, onEdit, onDelete, isLoading }: ItemListProps) {
  const [confirmDelete, setConfirmDelete] = useState<number | null>(null);

  if (isLoading) {
    return <div className="text-center py-8">Loading items...</div>;
  }

  if (items.length === 0) {
    return (
      <div className="text-center py-12">
        <p className="text-gray-500 text-lg">No tracking items yet. Create one to get started!</p>
      </div>
    );
  }

  return (
    <div className="grid gap-4">
      {items.map((item) => (
        <div key={item.id} className="bg-white rounded-lg border border-gray-200 p-4 hover:shadow-md transition-shadow">
          <div className="flex items-start justify-between">
            <div className="flex-1">
              <h3 className="font-semibold text-lg text-gray-900">{item.title}</h3>
              {item.description && (
                <p className="text-gray-600 text-sm mt-1">{item.description}</p>
              )}
              <div className="flex gap-2 mt-3">
                <span className={`px-2 py-1 rounded text-xs font-medium ${statusColors[item.status]}`}>
                  {item.status.replace('_', ' ')}
                </span>
                <span className={`px-2 py-1 rounded text-xs font-medium ${priorityColors[item.priority]}`}>
                  {item.priority}
                </span>
              </div>
              <p className="text-gray-400 text-xs mt-2">
                Created: {new Date(item.created_at).toLocaleDateString()}
              </p>
            </div>
            <div className="flex gap-2 ml-4">
              <button
                onClick={() => onEdit(item)}
                className="px-3 py-1 bg-blue-500 text-white rounded text-sm hover:bg-blue-600 transition-colors"
              >
                Edit
              </button>
              <button
                onClick={() => setConfirmDelete(item.id)}
                className="px-3 py-1 bg-red-500 text-white rounded text-sm hover:bg-red-600 transition-colors"
              >
                Delete
              </button>
            </div>
          </div>

          {confirmDelete === item.id && (
            <div className="mt-3 pt-3 border-t border-gray-200 bg-red-50 p-3 rounded">
              <p className="text-sm text-gray-700 mb-2">Are you sure you want to delete this item?</p>
              <div className="flex gap-2">
                <button
                  onClick={() => {
                    onDelete(item.id);
                    setConfirmDelete(null);
                  }}
                  className="px-3 py-1 bg-red-600 text-white rounded text-sm hover:bg-red-700"
                >
                  Confirm Delete
                </button>
                <button
                  onClick={() => setConfirmDelete(null)}
                  className="px-3 py-1 bg-gray-300 text-gray-700 rounded text-sm hover:bg-gray-400"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
