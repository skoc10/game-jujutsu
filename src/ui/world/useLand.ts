import { useFrame } from '@react-three/fiber';
import { useState } from 'react';
import { quests } from '../../data/quests';
import { realms, type Realm } from '../../data/realms';
import { useGameStore } from '../../store/gameStore';
import { wreck } from '../../world/layout';

/** The face of the valley the current hunt takes place in. */
export function useRealm(): Realm {
  const stage = useGameStore((s) => s.stage);
  return realms[(quests[stage] ?? quests[quests.length - 1]!).realm];
}

/** Re-renders (and returns a counter that changes) whenever something is smashed or mended. */
export function useWreck(): number {
  const [rev, setRev] = useState(wreck.rev);
  useFrame(() => {
    if (wreck.rev !== rev) setRev(wreck.rev);
  });
  return rev;
}
