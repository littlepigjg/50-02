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

export interface HistoryManager {
  push(label: string, icon: string, snapshot: EditorSnapshot): void;
  undo(): EditorSnapshot | null;
  redo(): EditorSnapshot | null;
  goTo(index: number): EditorSnapshot | null;
  canUndo(): boolean;
  canRedo(): boolean;
  getEntries(): HistoryEntry[];
  getCurrentIndex(): number;
  getCurrentSnapshot(): EditorSnapshot;
  reset(initialSnapshot: EditorSnapshot): void;
  subscribe(listener: () => void): () => void;
}
