import { useState, useCallback, useRef, useEffect } from 'react';
import type { Level } from '../engine/types';
import { resizeEditorGrid } from '../engine/gridEditor';
import {
  createHistoryManager,
  deepCloneSnapshot,
  type EditorSnapshot,
  type HistoryEntry,
  type HistoryManager,
} from '../engine/editorHistory';

const ALL_BLOCK_TYPES = [
  'move',
  'turnLeft',
  'turnRight',
  'loop',
  'ifWall',
  'ifStar',
  'ifEmpty',
  'function',
  'callFunction',
] as const;

export function levelToSnapshot(editLevel?: Level): EditorSnapshot {
  const width = editLevel?.width || 8;
  const height = editLevel?.height || 8;
  return {
    name: editLevel?.name || '我的关卡',
    description: editLevel?.description || '',
    difficulty: editLevel?.difficulty || 3,
    width,
    height,
    grid: editLevel?.grid || resizeEditorGrid([], 0, 0, width, height),
    start: editLevel?.start || { x: 0, y: 0 },
    startDirection: editLevel?.startDirection || 1,
    goal: editLevel?.goal || { x: 7, y: 7 },
    stars: editLevel?.stars || [],
    allowedBlocks: editLevel?.allowedBlocks || [...ALL_BLOCK_TYPES],
    hint: editLevel?.hint || '',
  };
}

export interface EditorHistoryHook {
  snapshot: EditorSnapshot;
  historyEntries: HistoryEntry[];
  historyIndex: number;
  canUndo: boolean;
  canRedo: boolean;
  updateSnapshot: (partial: Partial<EditorSnapshot>) => void;
  pushHistory: (label: string, icon: string) => void;
  undo: () => void;
  redo: () => void;
  goTo: (index: number) => void;
  resetFromLevel: (editLevel?: Level) => void;
  getHistoryManager: () => HistoryManager;
}

function snapshotKey(level?: Level): string {
  if (!level) return `new-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  return `lvl-${level.id}`;
}

export function useEditorHistory(initialLevel?: Level): EditorHistoryHook {
  const historyRef = useRef<HistoryManager | null>(null);
  const sessionKeyRef = useRef<string>('');

  const ensureManager = useCallback((level?: Level): HistoryManager => {
    const key = snapshotKey(level);
    if (historyRef.current && sessionKeyRef.current === key) {
      return historyRef.current;
    }
    const snap = levelToSnapshot(level);
    historyRef.current = createHistoryManager(snap);
    sessionKeyRef.current = key;
    return historyRef.current;
  }, []);

  const resetManager = useCallback((level?: Level): HistoryManager => {
    const snap = levelToSnapshot(level);
    const key = snapshotKey(level);
    if (historyRef.current) {
      historyRef.current.reset(snap);
    } else {
      historyRef.current = createHistoryManager(snap);
    }
    sessionKeyRef.current = key;
    return historyRef.current;
  }, []);

  const mgrInitial = ensureManager(initialLevel);

  const [snapshot, setSnapshot] = useState<EditorSnapshot>(
    () => deepCloneSnapshot(mgrInitial.getCurrentSnapshot())
  );
  const [historyEntries, setHistoryEntries] = useState<HistoryEntry[]>(
    mgrInitial.getEntries()
  );
  const [historyIndex, setHistoryIndex] = useState(
    mgrInitial.getCurrentIndex()
  );

  const mgr = historyRef.current!;

  useEffect(() => {
    const current = historyRef.current;
    if (!current) return;
    const unsubscribe = current.subscribe(() => {
      setHistoryEntries(current.getEntries());
      setHistoryIndex(current.getCurrentIndex());
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    const newMgr = resetManager(initialLevel);
    setSnapshot(deepCloneSnapshot(newMgr.getCurrentSnapshot()));
    setHistoryEntries(newMgr.getEntries());
    setHistoryIndex(newMgr.getCurrentIndex());
  }, [initialLevel, resetManager]);

  const updateSnapshot = useCallback((partial: Partial<EditorSnapshot>) => {
    setSnapshot((prev) => ({ ...prev, ...partial }));
  }, []);

  const pushHistory = useCallback((label: string, icon: string) => {
    if (historyRef.current) {
      historyRef.current.push(label, icon, snapshot);
    }
  }, [snapshot]);

  const applySnapshot = useCallback((snap: EditorSnapshot) => {
    setSnapshot(deepCloneSnapshot(snap));
  }, []);

  const undo = useCallback(() => {
    if (!historyRef.current) return;
    const snap = historyRef.current.undo();
    if (snap) applySnapshot(snap);
  }, [applySnapshot]);

  const redo = useCallback(() => {
    if (!historyRef.current) return;
    const snap = historyRef.current.redo();
    if (snap) applySnapshot(snap);
  }, [applySnapshot]);

  const goTo = useCallback((index: number) => {
    if (!historyRef.current) return;
    const snap = historyRef.current.goTo(index);
    if (snap) applySnapshot(snap);
  }, [applySnapshot]);

  const resetFromLevel = useCallback((editLevel?: Level) => {
    const newMgr = resetManager(editLevel);
    setSnapshot(deepCloneSnapshot(newMgr.getCurrentSnapshot()));
    setHistoryEntries(newMgr.getEntries());
    setHistoryIndex(newMgr.getCurrentIndex());
  }, [resetManager]);

  const canUndo = mgr.canUndo();
  const canRedo = mgr.canRedo();

  return {
    snapshot,
    historyEntries,
    historyIndex,
    canUndo,
    canRedo,
    updateSnapshot,
    pushHistory,
    undo,
    redo,
    goTo,
    resetFromLevel,
    getHistoryManager: () => mgr,
  };
}
