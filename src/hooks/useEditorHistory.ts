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

export function useEditorHistory(initialLevel?: Level): EditorHistoryHook {
  const initialSnap = useRef(levelToSnapshot(initialLevel));
  const historyRef = useRef<HistoryManager>(
    createHistoryManager(initialSnap.current)
  );
  const lastLevelIdRef = useRef<string | undefined>(initialLevel?.id);

  const [snapshot, setSnapshot] = useState<EditorSnapshot>(
    () => deepCloneSnapshot(initialSnap.current)
  );
  const [historyEntries, setHistoryEntries] = useState<HistoryEntry[]>(
    historyRef.current.getEntries()
  );
  const [historyIndex, setHistoryIndex] = useState(
    historyRef.current.getCurrentIndex()
  );

  useEffect(() => {
    const unsubscribe = historyRef.current.subscribe(() => {
      setHistoryEntries(historyRef.current.getEntries());
      setHistoryIndex(historyRef.current.getCurrentIndex());
    });
    return unsubscribe;
  }, []);

  const updateSnapshot = useCallback((partial: Partial<EditorSnapshot>) => {
    setSnapshot((prev) => ({ ...prev, ...partial }));
  }, []);

  const pushHistory = useCallback((label: string, icon: string) => {
    historyRef.current.push(label, icon, snapshot);
  }, [snapshot]);

  const applySnapshot = useCallback((snap: EditorSnapshot) => {
    setSnapshot(deepCloneSnapshot(snap));
  }, []);

  const undo = useCallback(() => {
    const snap = historyRef.current.undo();
    if (snap) applySnapshot(snap);
  }, [applySnapshot]);

  const redo = useCallback(() => {
    const snap = historyRef.current.redo();
    if (snap) applySnapshot(snap);
  }, [applySnapshot]);

  const goTo = useCallback((index: number) => {
    const snap = historyRef.current.goTo(index);
    if (snap) applySnapshot(snap);
  }, [applySnapshot]);

  const resetFromLevel = useCallback((editLevel?: Level) => {
    const newSnap = levelToSnapshot(editLevel);
    historyRef.current.reset(newSnap);
    setSnapshot(deepCloneSnapshot(newSnap));
    lastLevelIdRef.current = editLevel?.id;
  }, []);

  useEffect(() => {
    const currentLevelId = initialLevel?.id;
    if (currentLevelId !== lastLevelIdRef.current) {
      lastLevelIdRef.current = currentLevelId;
      const newSnap = levelToSnapshot(initialLevel);
      historyRef.current.reset(newSnap);
      setSnapshot(deepCloneSnapshot(newSnap));
    }
  }, [initialLevel]);

  const canUndo = historyRef.current.canUndo();
  const canRedo = historyRef.current.canRedo();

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
    getHistoryManager: () => historyRef.current,
  };
}
