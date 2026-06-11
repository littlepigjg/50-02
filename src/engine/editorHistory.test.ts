import { describe, it, expect, beforeEach } from 'vitest';
import type { CellType } from './types';
import {
  deepCloneSnapshot,
  createHistoryManager,
  type EditorSnapshot,
  type HistoryManager,
} from './editorHistory';
import { createEmptyGrid } from './GameEngine';

function makeSnapshot(overrides: Partial<EditorSnapshot> = {}): EditorSnapshot {
  const width = overrides.width || 8;
  const height = overrides.height || 8;
  return {
    name: '测试关卡',
    description: '测试描述',
    difficulty: 3,
    width,
    height,
    grid: createEmptyGrid(width, height),
    start: { x: 0, y: 0 },
    startDirection: 1,
    goal: { x: 7, y: 7 },
    stars: [],
    allowedBlocks: ['move', 'turnLeft'],
    hint: '',
    ...overrides,
  };
}

function setCellInSnapshot(
  snap: EditorSnapshot,
  x: number,
  y: number,
  type: CellType
): EditorSnapshot {
  const newGrid = snap.grid.map((row) => [...row]);
  newGrid[y][x] = type;
  return { ...snap, grid: newGrid };
}

describe('deepCloneSnapshot', () => {
  it('应该深拷贝所有字段，不共享引用', () => {
    const original = makeSnapshot({
      name: '原始',
      grid: createEmptyGrid(3, 3),
      start: { x: 1, y: 1 },
      stars: [{ x: 2, y: 2 }],
      allowedBlocks: ['move'],
    });
    original.grid[0][0] = 'wall';

    const cloned = deepCloneSnapshot(original);

    expect(cloned).not.toBe(original);
    expect(cloned.name).toBe('原始');
    expect(cloned.grid).not.toBe(original.grid);
    expect(cloned.grid[0][0]).toBe('wall');
    expect(cloned.start).not.toBe(original.start);
    expect(cloned.start).toEqual({ x: 1, y: 1 });
    expect(cloned.stars).not.toBe(original.stars);
    expect(cloned.stars).toEqual([{ x: 2, y: 2 }]);
    expect(cloned.allowedBlocks).not.toBe(original.allowedBlocks);
    expect(cloned.allowedBlocks).toEqual(['move']);

    cloned.grid[1][1] = 'pit';
    cloned.start.x = 5;
    cloned.stars.push({ x: 3, y: 3 });
    expect(original.grid[1][1]).toBe('empty');
    expect(original.start.x).toBe(1);
    expect(original.stars.length).toBe(1);
  });
});

describe('createHistoryManager', () => {
  let manager: HistoryManager;
  let initialSnap: EditorSnapshot;

  beforeEach(() => {
    initialSnap = makeSnapshot({ name: '初始' });
    manager = createHistoryManager(initialSnap);
  });

  describe('初始化', () => {
    it('初始状态只有一条记录，当前索引为0', () => {
      expect(manager.getEntries().length).toBe(1);
      expect(manager.getCurrentIndex()).toBe(0);
      expect(manager.getEntries()[0].label).toBe('初始状态');
      expect(manager.getEntries()[0].icon).toBe('📋');
    });

    it('初始状态不能撤销，不能重做', () => {
      expect(manager.canUndo()).toBe(false);
      expect(manager.canRedo()).toBe(false);
    });

    it('getCurrentSnapshot 返回深拷贝的初始快照', () => {
      const snap = manager.getCurrentSnapshot();
      expect(snap.name).toBe('初始');
      expect(snap).not.toBe(initialSnap);
      expect(snap.grid).not.toBe(initialSnap.grid);
    });
  });

  describe('push - 记录操作', () => {
    it('push 应该添加新记录，当前索引指向最新记录', () => {
      const snap1 = makeSnapshot({ name: '操作1' });
      manager.push('放置墙壁', '🧱', snap1);

      expect(manager.getEntries().length).toBe(2);
      expect(manager.getCurrentIndex()).toBe(1);
      expect(manager.getEntries()[1].label).toBe('放置墙壁');
      expect(manager.getEntries()[1].icon).toBe('🧱');
      expect(manager.canUndo()).toBe(true);
      expect(manager.canRedo()).toBe(false);
    });

    it('push 应该深拷贝快照，后续修改不影响历史记录', () => {
      const snap = makeSnapshot();
      manager.push('测试', '✏️', snap);

      snap.name = '修改后的名称';
      snap.grid[0][0] = 'wall';

      const stored = manager.getEntries()[1].snapshot;
      expect(stored.name).not.toBe('修改后的名称');
      expect(stored.grid[0][0]).not.toBe('wall');
    });

    it('撤销后 push 应该丢弃被撤销的历史分支', () => {
      manager.push('操作1', '1', makeSnapshot({ name: '1' }));
      manager.push('操作2', '2', makeSnapshot({ name: '2' }));
      manager.push('操作3', '3', makeSnapshot({ name: '3' }));
      expect(manager.getEntries().length).toBe(4);

      manager.undo();
      manager.undo();
      expect(manager.getCurrentIndex()).toBe(1);
      expect(manager.canRedo()).toBe(true);

      manager.push('新操作', '✏️', makeSnapshot({ name: '新' }));
      expect(manager.getEntries().length).toBe(3);
      expect(manager.getCurrentIndex()).toBe(2);
      expect(manager.canRedo()).toBe(false);
      expect(manager.getEntries()[2].label).toBe('新操作');
    });

    it('超出最大历史条数时应该丢弃最旧的记录', () => {
      const smallManager = createHistoryManager(initialSnap, 5);

      for (let i = 0; i < 10; i++) {
        smallManager.push(`操作${i}`, '✏️', makeSnapshot({ name: `op${i}` }));
      }

      expect(smallManager.getEntries().length).toBe(5);
      expect(smallManager.getEntries()[0].label).toBe('操作5');
      expect(smallManager.getEntries()[4].label).toBe('操作9');
    });

    it('每条记录有唯一的 id 和递增的时间戳', () => {
      manager.push('操作1', '✏️', makeSnapshot());
      manager.push('操作2', '✏️', makeSnapshot());
      manager.push('操作3', '✏️', makeSnapshot());

      const entries = manager.getEntries();
      const ids = entries.map((e) => e.id);
      expect(new Set(ids).size).toBe(4);

      for (let i = 1; i < entries.length; i++) {
        expect(entries[i].timestamp).toBeGreaterThanOrEqual(entries[i - 1].timestamp);
      }
    });
  });

  describe('undo / redo', () => {
    it('undo 应该返回上一个快照，null 表示无法撤销', () => {
      manager.push('操作1', '✏️', makeSnapshot({ name: '操作1' }));
      manager.push('操作2', '✏️', makeSnapshot({ name: '操作2' }));

      const snap2 = manager.undo();
      expect(snap2?.name).toBe('操作1');
      expect(manager.getCurrentIndex()).toBe(1);

      const snap1 = manager.undo();
      expect(snap1?.name).toBe('初始');
      expect(manager.getCurrentIndex()).toBe(0);

      const snapNull = manager.undo();
      expect(snapNull).toBeNull();
      expect(manager.canUndo()).toBe(false);
    });

    it('redo 应该返回下一个快照，null 表示无法重做', () => {
      manager.push('操作1', '✏️', makeSnapshot({ name: '操作1' }));
      manager.push('操作2', '✏️', makeSnapshot({ name: '操作2' }));

      manager.undo();
      manager.undo();

      const snap1 = manager.redo();
      expect(snap1?.name).toBe('操作1');
      expect(manager.getCurrentIndex()).toBe(1);

      const snap2 = manager.redo();
      expect(snap2?.name).toBe('操作2');
      expect(manager.getCurrentIndex()).toBe(2);

      const snapNull = manager.redo();
      expect(snapNull).toBeNull();
      expect(manager.canRedo()).toBe(false);
    });

    it('undo/redo 返回的快照应该是深拷贝', () => {
      const modified = setCellInSnapshot(initialSnap, 1, 1, 'wall');
      manager.push('改1', '✏️', modified);

      const undoSnap = manager.undo()!;
      undoSnap.grid[2][2] = 'pit';

      const redoSnap = manager.redo()!;
      expect(redoSnap.grid[2][2]).toBe('empty');

      const original = manager.getCurrentSnapshot();
      expect(original.grid[2][2]).toBe('empty');
    });
  });

  describe('goTo - 跳转到任意历史记录', () => {
    it('goTo 可以跳转到任意已有的历史索引', () => {
      manager.push('操作1', '1', makeSnapshot({ name: '1' }));
      manager.push('操作2', '2', makeSnapshot({ name: '2' }));
      manager.push('操作3', '3', makeSnapshot({ name: '3' }));

      const snap0 = manager.goTo(0);
      expect(snap0?.name).toBe('初始');
      expect(manager.getCurrentIndex()).toBe(0);
      expect(manager.canRedo()).toBe(true);
      expect(manager.canUndo()).toBe(false);

      const snap2 = manager.goTo(2);
      expect(snap2?.name).toBe('2');
      expect(manager.getCurrentIndex()).toBe(2);
      expect(manager.canRedo()).toBe(true);
      expect(manager.canUndo()).toBe(true);
    });

    it('goTo 到当前索引返回 null，不触发变化', () => {
      manager.push('操作1', '1', makeSnapshot());

      const result = manager.goTo(1);
      expect(result).toBeNull();
      expect(manager.getCurrentIndex()).toBe(1);
    });

    it('goTo 超出范围返回 null，不触发变化', () => {
      const result1 = manager.goTo(-1);
      const result2 = manager.goTo(999);
      expect(result1).toBeNull();
      expect(result2).toBeNull();
      expect(manager.getCurrentIndex()).toBe(0);
    });

    it('goTo 之后 push 会丢弃被跳过的历史', () => {
      manager.push('操作1', '1', makeSnapshot({ name: '1' }));
      manager.push('操作2', '2', makeSnapshot({ name: '2' }));
      manager.push('操作3', '3', makeSnapshot({ name: '3' }));

      manager.goTo(1);
      manager.push('新操作', '✏️', makeSnapshot({ name: '新' }));

      expect(manager.getEntries().length).toBe(3);
      expect(manager.getEntries()[2].label).toBe('新操作');
      expect(manager.canRedo()).toBe(false);
    });
  });

  describe('reset - 重置历史', () => {
    it('reset 应该清空所有历史，从新快照开始', () => {
      manager.push('操作1', '✏️', makeSnapshot());
      manager.push('操作2', '✏️', makeSnapshot());
      expect(manager.getEntries().length).toBe(3);

      const newSnap = makeSnapshot({ name: '全新的关卡', width: 10, height: 10 });
      manager.reset(newSnap);

      expect(manager.getEntries().length).toBe(1);
      expect(manager.getCurrentIndex()).toBe(0);
      expect(manager.getEntries()[0].snapshot.name).toBe('全新的关卡');
      expect(manager.getEntries()[0].snapshot.width).toBe(10);
      expect(manager.canUndo()).toBe(false);
      expect(manager.canRedo()).toBe(false);
    });

    it('reset 应该深拷贝新快照', () => {
      const newSnap = makeSnapshot({ name: '测试' });
      manager.reset(newSnap);

      newSnap.name = '已修改';
      expect(manager.getEntries()[0].snapshot.name).toBe('测试');
    });

    it('多次 reset 模拟连续新建关卡：每次都清空历史', () => {
      const snapLevelA = makeSnapshot({ name: '关卡A' });
      manager.reset(snapLevelA);
      manager.push('A操作1', '✏️', makeSnapshot({ name: 'A-1' }));
      manager.push('A操作2', '✏️', makeSnapshot({ name: 'A-2' }));
      expect(manager.getEntries().length).toBe(3);
      expect(manager.getCurrentSnapshot().name).toBe('A-2');

      const snapLevelB = makeSnapshot({ name: '关卡B' });
      manager.reset(snapLevelB);
      expect(manager.getEntries().length).toBe(1);
      expect(manager.getCurrentIndex()).toBe(0);
      expect(manager.canUndo()).toBe(false);
      expect(manager.canRedo()).toBe(false);
      expect(manager.getCurrentSnapshot().name).toBe('关卡B');

      const undoResult = manager.undo();
      expect(undoResult).toBeNull();
      expect(manager.getCurrentSnapshot().name).toBe('关卡B');

      manager.push('B操作1', '✏️', makeSnapshot({ name: 'B-1' }));
      expect(manager.getEntries().map((e) => e.label)).toEqual(['初始状态', 'B操作1']);

      const snapLevelC = makeSnapshot({ name: '关卡C' });
      manager.reset(snapLevelC);
      expect(manager.getEntries().length).toBe(1);
      expect(manager.getCurrentSnapshot().name).toBe('关卡C');
      expect(manager.canUndo()).toBe(false);
    });

    it('reset 后 undo 不会把旧关卡的数据带回来', () => {
      manager.reset(makeSnapshot({ name: '旧关卡' }));
      manager.push('旧操作', '✏️', makeSnapshot({ name: '旧-1' }));

      manager.reset(makeSnapshot({ name: '新关卡' }));

      const tryUndo = manager.undo();
      expect(tryUndo).toBeNull();
      expect(manager.getCurrentSnapshot().name).toBe('新关卡');

      const entries = manager.getEntries();
      const hasOldData = entries.some(
        (e) => e.snapshot.name.includes('旧')
      );
      expect(hasOldData).toBe(false);
    });
  });

  describe('subscribe - 订阅变化', () => {
    it('push 应该通知所有订阅者', () => {
      let callCount = 0;
      const unsub = manager.subscribe(() => {
        callCount++;
      });

      manager.push('操作1', '✏️', makeSnapshot());
      manager.push('操作2', '✏️', makeSnapshot());
      expect(callCount).toBe(2);

      unsub();
      manager.push('操作3', '✏️', makeSnapshot());
      expect(callCount).toBe(2);
    });

    it('undo/redo/goTo/reset 都应该通知订阅者', () => {
      let callCount = 0;
      manager.subscribe(() => {
        callCount++;
      });

      manager.push('操作1', '✏️', makeSnapshot());
      manager.push('操作2', '✏️', makeSnapshot());
      manager.undo();
      manager.redo();
      manager.goTo(0);
      manager.reset(makeSnapshot());

      expect(callCount).toBe(6);
    });

    it('支持多个订阅者', () => {
      let count1 = 0;
      let count2 = 0;
      manager.subscribe(() => count1++);
      manager.subscribe(() => count2++);

      manager.push('操作1', '✏️', makeSnapshot());
      expect(count1).toBe(1);
      expect(count2).toBe(1);
    });
  });

  describe('getEntries / getCurrentSnapshot', () => {
    it('getEntries 返回副本，修改不会影响内部状态', () => {
      manager.push('操作1', '✏️', makeSnapshot());

      const entries = manager.getEntries();
      entries.push({
        id: 999,
        timestamp: 0,
        label: '伪造',
        icon: '❌',
        snapshot: makeSnapshot(),
      });

      expect(manager.getEntries().length).toBe(2);
    });

    it('getCurrentSnapshot 返回深拷贝', () => {
      const snap = manager.getCurrentSnapshot();
      snap.name = '修改';
      snap.grid[0][0] = 'wall';

      const stored = manager.getCurrentSnapshot();
      expect(stored.name).not.toBe('修改');
      expect(stored.grid[0][0]).not.toBe('wall');
    });
  });

  describe('复杂场景：连续多次撤销重做', () => {
    it('支持连续20次撤销和重做，状态完全一致', () => {
      const snapshots: EditorSnapshot[] = [];
      for (let i = 0; i < 20; i++) {
        const snap = makeSnapshot({ name: `第${i + 1}次操作` });
        snapshots.push(snap);
        manager.push(`操作${i + 1}`, '✏️', snap);
      }

      expect(manager.getEntries().length).toBe(21);

      for (let i = 19; i >= 0; i--) {
        const snap = manager.undo();
        expect(snap?.name).toBe(i === 0 ? '初始' : `第${i}次操作`);
      }
      expect(manager.canUndo()).toBe(false);

      for (let i = 1; i <= 20; i++) {
        const snap = manager.redo();
        expect(snap?.name).toBe(`第${i}次操作`);
      }
      expect(manager.canRedo()).toBe(false);
    });

    it('撤销到中间、做新操作、再撤销重做，历史分支正确', () => {
      manager.push('A', 'A', makeSnapshot({ name: 'A' }));
      manager.push('B', 'B', makeSnapshot({ name: 'B' }));
      manager.push('C', 'C', makeSnapshot({ name: 'C' }));

      manager.undo();
      manager.undo();

      manager.push('D', 'D', makeSnapshot({ name: 'D' }));

      expect(manager.getEntries().map((e) => e.label)).toEqual(['初始状态', 'A', 'D']);
      expect(manager.getCurrentSnapshot().name).toBe('D');

      const undoToA = manager.undo();
      expect(undoToA?.name).toBe('A');

      const redoToD = manager.redo();
      expect(redoToD?.name).toBe('D');

      const redoNull = manager.redo();
      expect(redoNull).toBeNull();
    });
  });
});
