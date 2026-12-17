import { WorldHud } from '../world/WorldHud';
import { WorldScene } from '../world/WorldScene';

/** First-person exploration: the 3D district with the quest HUD on top. */
export function ExploreScreen() {
  return (
    <div className="relative h-full overflow-hidden bg-ink-950" data-testid="explore-screen">
      <WorldScene />
      <WorldHud />
    </div>
  );
}
