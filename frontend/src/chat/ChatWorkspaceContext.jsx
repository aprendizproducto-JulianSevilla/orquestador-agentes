/**
 * Lets the chat page expose session controls to the shell sidebar.
 * Other routes leave the workspace empty.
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