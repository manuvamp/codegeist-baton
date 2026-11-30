import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';

// The demo project the user picked. It lives above the tabs, so the header panel and the Hand over callout
// share it and switching tabs does not reset it. Also remembered in localStorage (which can throw or be empty).
const STORE_KEY = 'baton.demoProject';

function read(): string {
  try {
    return window.localStorage.getItem(STORE_KEY) ?? '';
  } catch {
    return '';
  }
}

function write(key: string): void {
  try {
    window.localStorage.setItem(STORE_KEY, key);
  } catch {
    /* storage can be blocked: the choice still holds for this session */
  }
}

interface DemoProject {
  key: string;
  setKey: (key: string) => void;
}

const Ctx = createContext<DemoProject>({ key: '', setKey: () => undefined });

export function DemoProjectProvider({ children }: { children: ReactNode }) {
  const [key, setKeyState] = useState<string>(read);
  const setKey = useCallback((k: string) => {
    setKeyState(k);
    if (k) write(k);
  }, []);
  const value = useMemo(() => ({ key, setKey }), [key, setKey]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useDemoProject = (): DemoProject => useContext(Ctx);
