import { describe, it, expect } from 'vitest';
import { levelToSnapshot } from './useEditorHistory';
import type { Level } from '../engine/types';
import { createEmptyGrid } from '../engine/GameEngine';
import type { EditorSnapshot, HistoryManager, HistoryEntry } from '../engine/editorHistoryTypes';
import { createHistoryManager, deepCloneSnapshot } from '../engine/editorHistory';

function makeLevel(overrides: Partial<Level> = {}): Level {
  const width = overrides.width || 8;
  const height = overrides.height || 8;
  return {
    id: overrides.id || `lvl-${Math.random().toString(36).slice(2, 10)}`,
    name: '测试关卡',
    description: '描述',
    difficulty: 3,
    width,
    height,
    grid: overrides.grid || createEmptyGrid(width, height),
    start: { x: 0, y: 0 },
    startDirection: 1,
    goal: { x: 7, y: 7 },
    stars: [],
    allowedBlocks: ['move'],
    hint: '',
    ...overrides,
  };
}

function snapshotKey(level?: Level): string {
  if (!level) return `new-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  return `lvl-${level.id}`;
}

class HookSimulator {
  historyRef: HistoryManager | null = null;
  sessionKeyRef: string = '';
  snapshot: EditorSnapshot;
  historyEntries: HistoryEntry[];
  historyIndex: number;

  listeners: Set<() => void> = new Set();

  constructor(initialLevel?: Level) {
    this.ensureManager(initialLevel);
    this.snapshot = this.historyRef!.getCurrentSnapshot();
    this.historyEntries = this.historyRef!.getEntries();
    this.historyIndex = this.historyRef!.getCurrentIndex();

    this.historyRef!.subscribe(() => {
      this.historyEntries = this.historyRef!.getEntries();
      this.historyIndex = this.historyRef!.getCurrentIndex();
    });
  }

  ensureManager(level?: Level): HistoryManager {
    const key = snapshotKey(level);
    if (this.historyRef && this.sessionKeyRef === key) {
      return this.historyRef;
    }
    const snap = levelToSnapshot(level);
    this.historyRef = createHistoryManager(snap);
    this.sessionKeyRef = key;
    return this.historyRef;
  }

  resetManager(level?: Level): HistoryManager {
    const snap = levelToSnapshot(level);
    const key = snapshotKey(level);
    if (this.historyRef) {
      this.historyRef.reset(snap);
    } else {
      this.historyRef = createHistoryManager(snap);
    }
    this.sessionKeyRef = key;
    return this.historyRef;
  }

  resetFromLevel(level?: Level) {
    const mgr = this.resetManager(level);
    this.snapshot = mgr.getCurrentSnapshot();
    this.historyEntries = mgr.getEntries();
    this.historyIndex = mgr.getCurrentIndex();
  }

  changeLevel(level?: Level) {
    const mgr = this.resetManager(level);
    this.snapshot = mgr.getCurrentSnapshot();
    this.historyEntries = mgr.getEntries();
    this.historyIndex = mgr.getCurrentIndex();
  }

  updateSnapshot(partial: Partial<EditorSnapshot>) {
    this.snapshot = { ...this.snapshot, ...partial };
  }

  pushHistory(label: string, icon: string) {
    this.historyRef!.push(label, icon, deepCloneSnapshot(this.snapshot));
  }

  undo() {
    const snap = this.historyRef!.undo();
    if (snap) this.snapshot = snap;
  }

  redo() {
    const snap = this.historyRef!.redo();
    if (snap) this.snapshot = snap;
  }

  goTo(index: number) {
    const snap = this.historyRef!.goTo(index);
    if (snap) this.snapshot = snap;
  }

  canUndo(): boolean {
    return this.historyRef!.canUndo();
  }
  canRedo(): boolean {
    return this.historyRef!.canRedo();
  }
  getHistoryManager(): HistoryManager {
    return this.historyRef!;
  }
}

describe('levelToSnapshot', () => {
  it('undefined Level 应该返回默认值的新快照', () => {
    const snap = levelToSnapshot(undefined);
    expect(snap.name).toBe('我的关卡');
    expect(snap.width).toBe(8);
    expect(snap.height).toBe(8);
    expect(snap.grid.length).toBe(8);
    expect(snap.grid[0].length).toBe(8);
    expect(snap.start).toEqual({ x: 0, y: 0 });
    expect(snap.goal).toEqual({ x: 7, y: 7 });
    expect(snap.allowedBlocks.length).toBeGreaterThan(0);
  });

  it('提供 Level 时应使用 Level 的数据', () => {
    const lvl = makeLevel({
      id: 'abc',
      name: '我的专属关卡',
      width: 5,
      height: 6,
      difficulty: 7,
      start: { x: 1, y: 2 },
      goal: { x: 3, y: 4 },
      stars: [{ x: 0, y: 0 }],
      hint: '提示内容',
    });
    const snap = levelToSnapshot(lvl);
    expect(snap.name).toBe('我的专属关卡');
    expect(snap.width).toBe(5);
    expect(snap.height).toBe(6);
    expect(snap.difficulty).toBe(7);
    expect(snap.start).toEqual({ x: 1, y: 2 });
    expect(snap.goal).toEqual({ x: 3, y: 4 });
    expect(snap.stars).toEqual([{ x: 0, y: 0 }]);
    expect(snap.hint).toBe('提示内容');
  });
});

describe('useEditorHistory hook 模拟器', () => {
  describe('基本初始化', () => {
    it('新建关卡（无 level）：初始只有一条历史，不可撤销重做', () => {
      const h = new HookSimulator(undefined);
      expect(h.historyEntries.length).toBe(1);
      expect(h.historyIndex).toBe(0);
      expect(h.canUndo()).toBe(false);
      expect(h.canRedo()).toBe(false);
      expect(h.snapshot.name).toBe('我的关卡');
    });

    it('编辑已有关卡：初始快照数据与 level 匹配', () => {
      const lvl = makeLevel({ id: 'xyz', name: '关卡Alpha' });
      const h = new HookSimulator(lvl);
      expect(h.historyEntries.length).toBe(1);
      expect(h.snapshot.name).toBe('关卡Alpha');
    });
  });

  describe('push / undo / redo 功能', () => {
    it('pushHistory 后记录数增加，canUndo=true', () => {
      const h = new HookSimulator(undefined);
      h.updateSnapshot({ name: '修改后' });
      h.pushHistory('改名称', '📝');
      expect(h.historyEntries.length).toBe(2);
      expect(h.historyIndex).toBe(1);
      expect(h.canUndo()).toBe(true);
      expect(h.canRedo()).toBe(false);
      expect(h.historyEntries[1].label).toBe('改名称');
    });

    it('undo 应该恢复到上一个快照', () => {
      const h = new HookSimulator(undefined);
      h.updateSnapshot({ name: '第一步' });
      h.pushHistory('第一步', '1');
      h.updateSnapshot({ name: '第二步' });
      h.pushHistory('第二步', '2');
      expect(h.snapshot.name).toBe('第二步');

      h.undo();
      expect(h.snapshot.name).toBe('第一步');
      expect(h.canUndo()).toBe(true);
      expect(h.canRedo()).toBe(true);
    });

    it('redo 应该恢复被撤销的快照', () => {
      const h = new HookSimulator(undefined);
      h.updateSnapshot({ name: '第一步' });
      h.pushHistory('op1', '1');
      h.undo();
      expect(h.canRedo()).toBe(true);

      h.redo();
      expect(h.snapshot.name).toBe('第一步');
      expect(h.canRedo()).toBe(false);
    });

    it('goTo 可以跳转到任意历史条目', () => {
      const h = new HookSimulator(undefined);
      h.updateSnapshot({ name: 'A' });
      h.pushHistory('opA', 'A');
      h.updateSnapshot({ name: 'B' });
      h.pushHistory('opB', 'B');
      h.updateSnapshot({ name: 'C' });
      h.pushHistory('opC', 'C');
      expect(h.historyIndex).toBe(3);

      h.goTo(0);
      expect(h.historyIndex).toBe(0);
      expect(h.snapshot.name).toBe('我的关卡');
      expect(h.canUndo()).toBe(false);
      expect(h.canRedo()).toBe(true);
    });
  });

  describe('切换关卡 / 会话独立（核心 bug 修复测试）', () => {
    it('测试 A：初始为关卡A，changeLevel 到关卡B，历史应完全重置', () => {
      const levelA = makeLevel({ id: 'level-A', name: '关卡A' });
      const levelB = makeLevel({ id: 'level-B', name: '关卡B' });
      const h = new HookSimulator(levelA);

      h.updateSnapshot({ name: '关卡A-改1' });
      h.pushHistory('A改1', 'A');
      expect(h.historyEntries.length).toBe(2);
      expect(h.snapshot.name).toBe('关卡A-改1');

      h.changeLevel(levelB);
      expect(h.historyEntries.length).toBe(1);
      expect(h.historyIndex).toBe(0);
      expect(h.canUndo()).toBe(false);
      expect(h.canRedo()).toBe(false);
      expect(h.snapshot.name).toBe('关卡B');

      h.undo();
      expect(h.snapshot.name).toBe('关卡B');
    });

    it('测试 B：两个独立 Hook 实例（模拟不同会话），历史完全独立', () => {
      // ---- 会话 1 ----
      const level1 = makeLevel({ id: 'session1', name: '会话1关卡' });
      const h1 = new HookSimulator(level1);
      h1.updateSnapshot({ name: '会话1-操作1' });
      h1.pushHistory('S1-OP1', '1');
      h1.updateSnapshot({ name: '会话1-操作2' });
      h1.pushHistory('S1-OP2', '2');
      expect(h1.historyEntries.length).toBe(3);
      expect(h1.snapshot.name).toBe('会话1-操作2');
      const session1FinalEntries = h1.historyEntries.map((e) => e.label);
      const session1FinalName = h1.snapshot.name;

      // ---- 会话 2（全新实例）----
      const level2 = makeLevel({ id: 'session2', name: '会话2关卡' });
      const h2 = new HookSimulator(level2);

      expect(h2.historyEntries.length).toBe(1);
      expect(h2.historyIndex).toBe(0);
      expect(h2.canUndo()).toBe(false);
      expect(h2.canRedo()).toBe(false);
      expect(h2.snapshot.name).toBe('会话2关卡');

      for (let i = 0; i < 10; i++) {
        h2.undo();
        h2.redo();
      }
      expect(h2.snapshot.name).toBe('会话2关卡');

      // 会话1的原始数据不变
      expect(session1FinalName).toBe('会话1-操作2');
      expect(session1FinalEntries).toEqual(['初始状态', 'S1-OP1', 'S1-OP2']);
    });

    it('测试 C：编辑关卡A → 新建关卡（undefined）→ 编辑关卡B，每次都清空历史', () => {
      const levelA = makeLevel({ id: 'A', name: 'A' });
      const levelB = makeLevel({ id: 'B', name: 'B' });

      const h = new HookSimulator(levelA);
      h.updateSnapshot({ name: 'A1' });
      h.pushHistory('A1', '1');
      expect(h.historyEntries.length).toBe(2);

      h.changeLevel(undefined);
      expect(h.historyEntries.length).toBe(1);
      expect(h.canUndo()).toBe(false);
      expect(h.snapshot.name).toBe('我的关卡');

      h.updateSnapshot({ name: '新关卡修改' });
      h.pushHistory('新改', '✏️');
      expect(h.historyEntries.length).toBe(2);

      h.changeLevel(levelB);
      expect(h.historyEntries.length).toBe(1);
      expect(h.canUndo()).toBe(false);
      expect(h.snapshot.name).toBe('B');
    });

    it('测试 D：切换关卡后 undo 不会带回旧关卡数据（严格验证）', () => {
      const levelA = makeLevel({ id: 'A', name: '关卡A' });
      const levelB = makeLevel({ id: 'B', name: '关卡B' });

      const h = new HookSimulator(levelA);
      h.updateSnapshot({ name: '关卡A-版本1' });
      h.pushHistory('A操作', 'A');

      h.changeLevel(levelB);
      const mgr = h.getHistoryManager();
      const allEntries = mgr.getEntries();
      const hasOldData = allEntries.some(
        (e: HistoryEntry) => e.snapshot.name.includes('关卡A')
      );
      expect(hasOldData).toBe(false);

      for (let i = 0; i < 5; i++) {
        h.undo();
      }
      expect(h.snapshot.name).toBe('关卡B');
    });

    it('测试 E：resetFromLevel 方法可以手动重置到任意关卡', () => {
      const levelA = makeLevel({ id: 'A', name: '关卡A' });
      const levelB = makeLevel({ id: 'B', name: '关卡B', difficulty: 8 });

      const h = new HookSimulator(levelA);
      h.pushHistory('操作1', '✏️');
      h.pushHistory('操作2', '✏️');
      expect(h.historyEntries.length).toBe(3);

      h.resetFromLevel(levelB);
      expect(h.historyEntries.length).toBe(1);
      expect(h.historyIndex).toBe(0);
      expect(h.snapshot.name).toBe('关卡B');
      expect(h.snapshot.difficulty).toBe(8);
      expect(h.canUndo()).toBe(false);
    });

    it('测试 F：模拟用户场景 - 第一关操作→退出→重进第二关，历史不混淆', () => {
      const level1 = makeLevel({ id: 'level-1', name: '第一关' });
      let h = new HookSimulator(level1);
      h.updateSnapshot({ name: '第一关-版本1' });
      h.pushHistory('放墙', '🧱');
      h.updateSnapshot({ name: '第一关-版本2' });
      h.pushHistory('移起点', '🚩');
      expect(h.historyEntries.length).toBe(3);
      expect(h.snapshot.name).toBe('第一关-版本2');

      // 退出编辑器：实例销毁，模拟 garbage collection
      h = null as any;

      // 重进编辑器：编辑第二关（另一个实例）
      const level2 = makeLevel({ id: 'level-2', name: '第二关' });
      const h2 = new HookSimulator(level2);
      expect(h2.historyEntries.length).toBe(1);
      expect(h2.historyIndex).toBe(0);
      expect(h2.canUndo()).toBe(false);
      expect(h2.canRedo()).toBe(false);
      expect(h2.snapshot.name).toBe('第二关');

      h2.updateSnapshot({ name: '第二关-改1' });
      h2.pushHistory('改2', '✏️');
      h2.undo();
      expect(h2.snapshot.name).toBe('第二关');
      h2.undo();
      expect(h2.snapshot.name).toBe('第二关');
    });

    it('测试 G：连续三次新建关卡（都是 undefined），每次历史都清空', () => {
      let h = new HookSimulator(undefined);
      h.updateSnapshot({ name: '新关卡1-改' });
      h.pushHistory('改1', '1');
      expect(h.historyEntries.length).toBe(2);

      h = null as any;

      const h2 = new HookSimulator(undefined);
      expect(h2.historyEntries.length).toBe(1);
      expect(h2.snapshot.name).toBe('我的关卡');
      h2.updateSnapshot({ name: '新关卡2-改' });
      h2.pushHistory('改2', '2');

      const h3 = new HookSimulator(undefined);
      expect(h3.historyEntries.length).toBe(1);
      expect(h3.snapshot.name).toBe('我的关卡');
      expect(h3.canUndo()).toBe(false);
    });
  });

  describe('快照深拷贝隔离性', () => {
    it('pushHistory 时的快照应该是深拷贝，后续 updateSnapshot 不影响历史条目', () => {
      const h = new HookSimulator(undefined);
      h.updateSnapshot({ name: '操作1' });
      h.pushHistory('op1', '1');

      h.updateSnapshot({ name: '操作2' });
      h.pushHistory('op2', '2');

      const mgr = h.getHistoryManager();
      const entry1 = mgr.getEntries()[1];
      expect(entry1.snapshot.name).toBe('操作1');
    });
  });
});
