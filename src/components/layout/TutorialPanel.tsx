import { MODULE_HINTS } from '../../data/tutorial';
import type { ModuleId } from '../../engine/types';
import { useSim } from '../../hooks/useSimulation';
import { Hint } from '../ui';

/** Short notes about a module, shown while guided mode is on */
export function ModuleHint({ module }: { module: ModuleId }) {
  const { state } = useSim();

  if (!state.tutorial.enabled) return null;

  return (
    <Hint>
      {MODULE_HINTS[module].map((h) => (
        <p key={h}>{h}</p>
      ))}
    </Hint>
  );
}
