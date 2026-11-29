import { PipelineStatus } from '../shared/dashboard';

/** Status-bar text for FR-02. Completed includes the failure count. */
export function formatStatusBar(status: PipelineStatus, failures = 0): string {
  if (status === 'Completed') {
    const noun = failures === 1 ? 'failure' : 'failures';
    return `NeuroCode: Completed with ${failures} ${noun}`;
  }
  return `NeuroCode: ${status}`;
}
