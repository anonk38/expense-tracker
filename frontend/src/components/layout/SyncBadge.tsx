import React from 'react';
import { Cloud, CloudOff, RefreshCw } from 'lucide-react';
import { useApp } from '../../context/AppContext';

export const SyncBadge: React.FC = () => {
  const { syncStatus, syncNow } = useApp();

  const config = {
    loading: { icon: <RefreshCw className="w-4 h-4 animate-spin text-secondary-var" />, label: 'Loading', title: 'Loading your data...' },
    saving: { icon: <RefreshCw className="w-4 h-4 animate-spin text-[#EA3B35]" />, label: 'Saving', title: 'Saving changes...' },
    synced: { icon: <Cloud className="w-4 h-4 text-emerald-500" />, label: 'Synced', title: 'All changes saved to the server' },
    offline: { icon: <CloudOff className="w-4 h-4 text-amber-500" />, label: 'Offline', title: 'Offline: changes are kept on this device and sync when you are back online. Tap to retry.' },
    error: { icon: <CloudOff className="w-4 h-4 text-rose-500" />, label: 'Conflict', title: 'Sync conflict: choose which version to keep' }
  }[syncStatus];

  return (
    <button
      onClick={syncNow}
      title={config.title}
      className="p-2.5 rounded-xl glass-btn-secondary flex items-center space-x-1.5 cursor-pointer"
    >
      {config.icon}
      <span className="text-xs font-semibold hidden lg:inline">{config.label}</span>
    </button>
  );
};
