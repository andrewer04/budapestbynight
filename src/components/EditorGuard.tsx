import { createContext, useCallback, useContext, useMemo, useRef, type PropsWithChildren } from "react";

type Guard = (proceed: () => void) => void;
const EditorGuardContext = createContext({
  register: (_guard: Guard): (() => void) => () => undefined,
  request: (proceed: () => void) => proceed(),
});

export function EditorGuardProvider({ children }: PropsWithChildren) {
  const guards = useRef(new Set<Guard>());
  const register = useCallback((guard: Guard) => {
    guards.current.add(guard);
    return () => { guards.current.delete(guard); };
  }, []);
  const request = useCallback((proceed: () => void) => {
    const guard = [...guards.current].at(-1);
    if (guard) guard(proceed); else proceed();
  }, []);
  const value = useMemo(() => ({ register, request }), [register, request]);
  return <EditorGuardContext.Provider value={value}>{children}</EditorGuardContext.Provider>;
}

export const useEditorGuard = () => useContext(EditorGuardContext);
