// Treasury & FX: exchange rates, open currency exposure, forward contracts and EEFC accounts.
import { useEffect } from 'react';
import { useSim } from '../../hooks/useSimulation';
import { ModuleHint } from '../layout/TutorialPanel';
import { FxView } from './FinanceWorkspace';
import { TreasuryHeadlines } from './headlines';

export function TreasuryWorkspace() {
  const { dispatch } = useSim();
  useEffect(() => {
    dispatch({ type: 'VISIT', key: 'fico:fx' });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div>
      <ModuleHint module="fx" />
      <TreasuryHeadlines />
      <FxView />
    </div>
  );
}
