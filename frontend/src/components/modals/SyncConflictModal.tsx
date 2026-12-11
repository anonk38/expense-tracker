import React from 'react';
import { CloudOff } from 'lucide-react';
import { useApp } from '../../context/AppContext';

export const SyncConflictModal: React.FC = () => {
  const { syncConflict, resolveConflictUseServer, resolveConflictKeepMine } = useApp();
  if (!syncConflict) return null;

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 backdrop-blur-md p-4 select-none">
      <div className="w-full max-w-md rounded-2xl glass-modal border border-theme p-6 space-y-4 shadow-2xl">
        <div className="flex items-center space-x-3">
          <div className="w-11 h-11 rounded-2xl bg-amber-500/15 border border-amber-500/30 text-amber-500 flex items-center justify-center">
            <CloudOff className="w-5 h-5" />
          </div>
          <h3 className="text-base font-bold text-primary-var">Data changed on another device</h3>
        </div>
        <p className="text-xs text-secondary-var leading-relaxed">
          Your data was updated somewhere else while this device had unsynced changes. Pick the version to keep.
          Choosing the server version discards the changes made on this device since the last sync.
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            onClick={resolveConflictUseServer}
            className="py-3 px-4 rounded-xl glass-btn-primary text-xs font-bold cursor-pointer"
          >
            Use latest server data
          </button>
          <button
            onClick={resolveConflictKeepMine}
            className="py-3 px-4 rounded-xl glass-btn-secondary text-xs font-bold cursor-pointer"
          >
            Keep this device's data
          </button>
        </div>
      </div>
    </div>
  );
};
