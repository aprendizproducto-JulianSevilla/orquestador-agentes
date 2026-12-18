/**
 * Permite que la página de chat exponga controles de sesión en la barra lateral del shell.
 * El resto de rutas dejan el workspace vacío.
 */
import { createContext, useContext, useEffect, useMemo, useState } from "react";

const ChatWorkspaceContext = createContext({ workspace: null, setWorkspace: () => {} });

export function ChatWorkspaceProvider({ children }) {
  const [workspace, setWorkspace] = useState(null);
  const value = useMemo(() => ({ workspace, setWorkspace }), [workspace]);
  return (
    <ChatWorkspaceContext.Provider value={value}>
      {children}
    </ChatWorkspaceContext.Provider>
  );
}

export function useChatWorkspace() {
  return useContext(ChatWorkspaceContext).workspace;
}

export function useRegisterChatWorkspace(workspace) {
  const { setWorkspace } = useContext(ChatWorkspaceContext);
  useEffect(() => {
    if (!workspace) {
      setWorkspace(null);
      return undefined;
    }
    setWorkspace(workspace);
    return () => setWorkspace(null);
  }, [workspace, setWorkspace]);
}