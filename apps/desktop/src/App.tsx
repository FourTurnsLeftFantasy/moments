import { ANALYZER_VERSION } from '@loudest/analyzer';
import { CaptureTest } from './phase0/CaptureTest';
import { KeywordTest } from './phase0/KeywordTest';
import { PlayerTest } from './phase0/PlayerTest';
import { ScanTest } from './phase0/ScanTest';

export function App() {
  // Phase 0 harnesses: `npm run phase0:capture` and `npm run phase0:player`.
  const phase0 = new URLSearchParams(window.location.search).get('phase0');
  if (phase0 === 'capture') return <CaptureTest />;
  if (phase0 === 'player') return <PlayerTest />;
  if (phase0 === 'scan') return <ScanTest />;
  if (phase0 === 'keywords') return <KeywordTest />;

  return (
    <main style={{ fontFamily: 'Segoe UI, system-ui, sans-serif', padding: 24 }}>
      <h1>Loudest Moments</h1>
      <p>Scaffold (M0). Queue, run, swipe and settings screens come after Phase 0 tests 1 and 2.</p>
      <p>
        Served from <code>{window.location.origin}</code> · analyzer v{ANALYZER_VERSION}
      </p>
    </main>
  );
}
