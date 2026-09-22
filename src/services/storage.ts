import { load } from "@tauri-apps/plugin-store";

/** 持久化文件名：按写入归属分文件，避免两类数据的整文件写入互相覆盖 */
const DATA_FILE = "todo-data.json";
const PREFS_FILE = "ui-prefs.json";

/** store 文件中的键名 */
export const KEYS = {
  data: "appData",
  theme: "theme",
  layout: "layout",
} as const;

const KEY_FILE: Record<string, string> = {
  [KEYS.data]: DATA_FILE,
  [KEYS.theme]: PREFS_FILE,
  [KEYS.layout]: PREFS_FILE,
};

type StoreHandle = Awaited<ReturnType<typeof load>>;

let warned = false;

/** 纯浏览器预览下 plugin-store 不可用时的兜底存储 */
const LS_PREFIX = "tauri-pro:";
const fallback = {
  get<T>(key: string): T | undefined {
    try {
      const raw = localStorage.getItem(LS_PREFIX + key);
      return raw ? (JSON.parse(raw) as T) : undefined;
    } catch {
      return undefined;
    }
  },
  set<T>(key: string, value: T): void {
    try {
      localStorage.setItem(LS_PREFIX + key, JSON.stringify(value));
    } catch {
      /* 无存储可用则放弃 */
    }
  },
};

function warnOnce(action: string, e: unknown) {
  if (warned) return;
  warned = true;
  console.warn(`[storage] ${action}失败，已回退到 localStorage：`, e);
}

const handles = new Map<string, Promise<StoreHandle>>();

/** 按懒加载缓存每个 store 文件一个句柄，供多个 Pinia store 共享 */
function storeFor(key: string): Promise<StoreHandle> {
  const path = KEY_FILE[key] ?? DATA_FILE;
  let loading = handles.get(path);
  if (!loading) {
    loading = load(path, { autoSave: false });
    handles.set(path, loading);
  }
  return loading;
}

/**
 * 读取一个键，未命中或读取失败时返回 undefined（首次运行走默认值）。
 * 先 reload 是因为每个窗口各持一个 store 句柄，不重新读盘只能看到自己那份缓存。
 */
export async function readKey<T>(key: string): Promise<T | undefined> {
  try {
    const store = await storeFor(key);
    await store.reload();
    return await store.get<T | undefined>(key);
  } catch (e) {
    warnOnce(`读取 "${key}"`, e);
    return fallback.get<T>(key);
  }
}

/** 写入一个键并立即落盘（以磁盘最新版本为基，避免整文件覆盖掉其它窗口写的别的键） */
export async function writeKey<T>(key: string, value: T): Promise<void> {
  try {
    const store = await storeFor(key);
    await store.reload();
    await store.set(key, value);
    await store.save();
  } catch (e) {
    warnOnce(`写入 "${key}"`, e);
    fallback.set(key, value);
  }
}

export interface Saver<T> {
  (value: T): void;
  /** 立即写入待保存的值 */
  flush(): Promise<void>;
  /** 丢弃尚未落盘的值（收到其它窗口的变更时用，避免拿旧值盖回去） */
  cancel(): void;
}

const savers = new Set<Saver<never>>();

/**
 * 合并写入：高频变更（拖拽、输入）时只保留最新值，按 delay 节流落盘。
 * 落盘成功后调用 onFlushed（用于通知其它窗口重新加载）；页面卸载前强制 flush。
 */
export function createDebouncedSaver<T>(
  key: string,
  options: { delay?: number; onFlushed?: () => void } = {},
): Saver<T> {
  const delay = options.delay ?? 400;
  let pending: T | undefined;
  let hasPending = false;
  let timer: number | null = null;

  const flush = async () => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
    if (!hasPending) return;
    const value = pending as T;
    hasPending = false;
    pending = undefined;
    await writeKey(key, value);
    options.onFlushed?.();
  };

  const saver = ((value: T) => {
    pending = value;
    hasPending = true;
    if (timer === null) timer = window.setTimeout(() => void flush(), delay);
  }) as Saver<T>;
  saver.flush = flush;
  saver.cancel = () => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
    hasPending = false;
    pending = undefined;
  };
  savers.add(saver as Saver<never>);
  return saver;
}

/** 强制把所有待写入落盘：开新窗口前调用，保证新窗口读到的是最新数据 */
export async function flushAll(): Promise<void> {
  await Promise.all([...savers].map((s) => s.flush().catch(() => {})));
}

window.addEventListener("beforeunload", () => {
  void flushAll();
});

