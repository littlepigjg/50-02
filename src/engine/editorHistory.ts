import type { BlockType, CellType, Direction, Position } from './types';

export interface EditorSnapshot {
  name: string;
  description: string;
  difficulty: number;
  width: number;
  height: number;
  grid: CellType[][];
  start: Position;
  startDirection: Direction;
  goal: Position;
  stars: Position[];
  allowedBlocks: BlockType[];
  hint: string;
}

export interface HistoryEntry {
  id: number;
  timestamp: number;
  label: string;
  icon: string;
  snapshot: EditorSnapshot;
}

export interface HistoryState {
  entries: HistoryEntry[];
  currentIndex: number;
}

export function deepCloneSnapshot(snapshot: EditorSnapshot): EditorSnapshot {
  return {
    ...snapshot,
    grid: snapshot.grid.map((row) => [...row]),
    start: { ...snapshot.start },
    goal: { ...snapshot.goal },
    stars: snapshot.stars.map((s) => ({ ...s })),
    allowedBlocks: [...snapshot.allowedBlocks],
  };
}

export function createHistoryManager(initialSnapshot: EditorSnapshot, maxHistory = 100) {
  let _entries: HistoryEntry[] = [
    {
      id: 0,
      timestamp: Date.now(),
      label: '初始状态',
      icon: '📋',
      snapshot: deepCloneSnapshot(initialSnapshot),
    },
  ];
  let _currentIndex = 0;
  let _nextId = 1;
  const _maxHistory = maxHistory;
  const _listeners: Set<() => void> = new Set();

  function _notify() {
    _listeners.forEach((l) => l());
  }

  return {
    push(label: string, icon: string, snapshot: EditorSnapshot) {
      const cloned = deepCloneSnapshot(snapshot);

      if (_currentIndex < _entries.length - 1) {
        _entries = _entries.slice(0, _currentIndex + 1);
      }

      _entries.push({
        id: _nextId++,
        timestamp: Date.now(),
        label,
        icon,
        snapshot: cloned,
      });

      if (_entries.length > _maxHistory) {
        const toRemove = _entries.length - _maxHistory;
        _entries = _entries.slice(toRemove);
        _currentIndex = Math.max(0, _currentIndex - toRemove);
      }

      _currentIndex = _entries.length - 1;
      _notify();
    },

    undo(): EditorSnapshot | null {
      if (_currentIndex <= 0) return null;
      _currentIndex--;
      _notify();
      return deepCloneSnapshot(_entries[_currentIndex].snapshot);
    },

    redo(): EditorSnapshot | null {
      if (_currentIndex >= _entries.length - 1) return null;
      _currentIndex++;
      _notify();
      return deepCloneSnapshot(_entries[_currentIndex].snapshot);
    },

    goTo(index: number): EditorSnapshot | null {
      if (index < 0 || index >= _entries.length) return null;
      if (index === _currentIndex) return null;
      _currentIndex = index;
      _notify();
      return deepCloneSnapshot(_entries[_currentIndex].snapshot);
    },

    canUndo(): boolean {
      return _currentIndex > 0;
    },

    canRedo(): boolean {
      return _currentIndex < _entries.length - 1;
    },

    getEntries(): HistoryEntry[] {
      return [..._entries];
    },

    getCurrentIndex(): number {
      return _currentIndex;
    },

    getCurrentSnapshot(): EditorSnapshot {
      return deepCloneSnapshot(_entries[_currentIndex].snapshot);
    },

    reset(initialSnapshot: EditorSnapshot) {
      _entries = [
        {
          id: 0,
          timestamp: Date.now(),
          label: '初始状态',
          icon: '📋',
          snapshot: deepCloneSnapshot(initialSnapshot),
        },
      ];
      _currentIndex = 0;
      _nextId = 1;
      _notify();
    },

    subscribe(listener: () => void): () => void {
      _listeners.add(listener);
      return () => _listeners.delete(listener);
    },
  };
}

export type HistoryManager = ReturnType<typeof createHistoryManager>;
