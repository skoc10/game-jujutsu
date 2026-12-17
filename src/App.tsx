import { useEffect, useState } from 'react';
import { useGameStore, type GameMode } from './store/gameStore';
import { ExploreScreen } from './ui/screens/ExploreScreen';
import { SelectScreen } from './ui/screens/SelectScreen';
import { TitleScreen } from './ui/screens/TitleScreen';

const FADE_MS = 320;

/** Follows `mode`, but only switches after the screen has faded to black. */
function useFadedMode(mode: GameMode) {
  const [shown, setShown] = useState(mode);
  useEffect(() => {
    if (mode === shown) return;
    const timer = setTimeout(() => setShown(mode), FADE_MS);
    return () => clearTimeout(timer);
  }, [mode, shown]);
  return { shown, fading: mode !== shown };
}

export default function App() {
  const mode = useGameStore((s) => s.mode);
  const begin = useGameStore((s) => s.begin);
  const chooseHero = useGameStore((s) => s.chooseHero);
  const { shown, fading } = useFadedMode(mode);

  return (
    <>
      {shown === 'explore' ? (
        <ExploreScreen />
      ) : shown === 'select' ? (
        <SelectScreen onPick={begin} />
      ) : (
        <TitleScreen variant={shown} onBegin={chooseHero} />
      )}
      <div
        className={`pointer-events-none fixed inset-0 z-50 bg-black transition-opacity ease-in-out ${fading ? 'opacity-100' : 'opacity-0'}`}
        style={{ transitionDuration: `${FADE_MS}ms` }}
        aria-hidden
      />
    </>
  );
}
