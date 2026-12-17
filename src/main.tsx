import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { useBattleStore } from './store/battleStore';
import { combat, pendingActions, player, useGameStore } from './store/gameStore';
import './styles/theme.css';

// Development-only handle for driving the game from the console and automated checks.
if (import.meta.env.DEV) {
  Object.assign(window, { __game: { player, combat, actions: pendingActions, game: useGameStore, battle: useBattleStore } });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
