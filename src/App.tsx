import React, { useEffect } from 'react';
import StartScreen from './components/StartScreen';
import WorkspaceShell from './components/WorkspaceShell';
import { useIdeStore } from './stores/useIdeStore';

export default function App() {
  const { initialized, screen, initApp } = useIdeStore();

  useEffect(() => {
    initApp();
  }, [initApp]);

  if (!initialized) {
    return (
      <div className="h-screen w-screen flex items-center justify-center bg-[var(--yuzu-bg-main)] text-xs text-[var(--yuzu-text-secondary)]">
        Initializing YuzuCode workspace...
      </div>
    );
  }

  return screen === 'workspace' ? <WorkspaceShell /> : <StartScreen />;
}
