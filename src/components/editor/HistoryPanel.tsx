import React from 'react';
import type { HistoryEntry } from '../../engine/editorHistoryTypes';

interface HistoryPanelProps {
  entries: HistoryEntry[];
  currentIndex: number;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onGoTo: (index: number) => void;
}

function formatTime(timestamp: number): string {
  const date = new Date(timestamp);
  const h = date.getHours().toString().padStart(2, '0');
  const m = date.getMinutes().toString().padStart(2, '0');
  const s = date.getSeconds().toString().padStart(2, '0');
  return `${h}:${m}:${s}`;
}

export const HistoryPanel: React.FC<HistoryPanelProps> = ({
  entries,
  currentIndex,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onGoTo,
}) => {
  const visibleEntries = entries.slice().reverse();

  return (
    <div className="bg-gray-50 rounded-xl p-4">
      <div className="flex items-center justify-between mb-3">
        <h3 className="font-bold text-gray-700">🕒 历史记录</h3>
        <div className="flex gap-1">
          <button
            onClick={onUndo}
            disabled={!canUndo}
            className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-all flex items-center gap-1
              ${canUndo
                ? 'bg-white border border-gray-200 hover:border-primary-300 hover:bg-primary-50 text-gray-700'
                : 'bg-gray-100 text-gray-400 cursor-not-allowed'
              }`}
            title="撤销 (Ctrl+Z)"
          >
            ↩️ 撤销
          </button>
          <button
            onClick={onRedo}
            disabled={!canRedo}
            className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-all flex items-center gap-1
              ${canRedo
                ? 'bg-white border border-gray-200 hover:border-primary-300 hover:bg-primary-50 text-gray-700'
                : 'bg-gray-100 text-gray-400 cursor-not-allowed'
              }`}
            title="重做 (Ctrl+Y)"
          >
            ↪️ 重做
          </button>
        </div>
      </div>

      <div className="text-xs text-gray-500 mb-2 flex items-center justify-between">
        <span>共 {entries.length} 条记录</span>
        <span>当前: 第 {currentIndex + 1} 步</span>
      </div>

      <div className="max-h-80 overflow-y-auto space-y-1 pr-1">
        {visibleEntries.map((entry, reversedIdx) => {
          const actualIndex = entries.length - 1 - reversedIdx;
          const isCurrent = actualIndex === currentIndex;
          const isPast = actualIndex < currentIndex;

          return (
            <button
              key={entry.id}
              onClick={() => onGoTo(actualIndex)}
              className={`w-full text-left px-3 py-2 rounded-lg flex items-center gap-3 transition-all group
                ${isCurrent
                  ? 'bg-primary-500 text-white shadow-md'
                  : isPast
                    ? 'bg-white border border-gray-200 hover:border-primary-300 hover:bg-primary-50 text-gray-600'
                    : 'bg-gray-100 border border-dashed border-gray-300 hover:border-primary-300 hover:bg-primary-50 text-gray-500'
                }`}
            >
              <span className={`text-lg flex-shrink-0 ${isCurrent ? '' : 'opacity-80'}`}>
                {entry.icon}
              </span>
              <div className="flex-1 min-w-0">
                <div className={`text-sm font-medium truncate ${isCurrent ? '' : ''}`}>
                  {entry.label}
                </div>
                <div className={`text-xs ${isCurrent ? 'text-primary-100' : 'text-gray-400'}`}>
                  {formatTime(entry.timestamp)}
                  {isCurrent && ' · 当前'}
                </div>
              </div>
              <div className={`flex-shrink-0 text-xs px-2 py-0.5 rounded-full
                ${isCurrent
                  ? 'bg-white/20 text-white'
                  : isPast
                    ? 'bg-gray-100 text-gray-500 group-hover:bg-primary-100 group-hover:text-primary-700'
                    : 'bg-gray-200 text-gray-400 group-hover:bg-primary-100 group-hover:text-primary-700'
                }`}
              >
                #{actualIndex + 1}
              </div>
            </button>
          );
        })}
      </div>

      {entries.length <= 1 && (
        <div className="text-center text-sm text-gray-400 py-4">
          暂无历史记录，开始编辑吧！
        </div>
      )}
    </div>
  );
};

export default HistoryPanel;
