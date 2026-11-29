import { useEffect, useState } from 'react';
import type { DashboardState, DashboardView } from './types';

const vscode = acquireVsCodeApi();

export function App(): JSX.Element {
  const [state, setState] = useState<DashboardState | undefined>(undefined);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      const message = event.data as { type?: string; state?: DashboardState };
      if (message?.type === 'state' && message.state) {
        setState(message.state);
        vscode.setState({ view: message.state.view });
      }
    };
    window.addEventListener('message', onMessage);
    vscode.postMessage({ type: 'ready' });
    return () => window.removeEventListener('message', onMessage);
  }, []);

  if (!state) {
    return (
      <main>
        <h1>NeuroCode</h1>
        <p>Loading the dashboard…</p>
      </main>
    );
  }

  return (
    <main>
      <header>
        <h1>NeuroCode</h1>
        <p className="status" aria-live="polite">
          {state.statusLabel}
        </p>
      </header>
      <div role="tablist" aria-label="Dashboard sections">
        <Tab view="overview" current={state.view} label="Overview" />
        <Tab view="inventory" current={state.view} label="Inventory" />
        <Tab view="provider" current={state.view} label="Provider" />
      </div>
      {state.notice ? <p className="notice">{state.notice}</p> : null}
      {state.view === 'overview' ? <Overview state={state} /> : null}
      {state.view === 'inventory' ? <Inventory state={state} /> : null}
      {state.view === 'provider' ? <Provider state={state} /> : null}
      <p className="privacy">{state.privacyNote}</p>
    </main>
  );
}

function Tab(props: { view: DashboardView; current: DashboardView; label: string }): JSX.Element {
  const selected = props.view === props.current;
  return (
    <button
      type="button"
      role="tab"
      aria-selected={selected}
      className={selected ? 'tab selected' : 'tab'}
      onClick={() => vscode.postMessage({ type: 'setView', view: props.view })}
    >
      {props.label}
    </button>
  );
}

function Overview(props: { state: DashboardState }): JSX.Element {
  const projects = props.state.projects;
  return (
    <section>
      <h2>Project type</h2>
      {projects.length === 0 ? <p>Open a folder, then run Scan Project.</p> : null}
      {projects.map((project) => (
        <article key={project.root}>
          <h3>{project.root === '.' ? 'This folder' : project.root}</h3>
          <p>{project.types.join(', ')}</p>
          {project.evidence.length > 0 ? (
            <ul>
              {project.evidence.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          ) : null}
          {project.warnings.map((warning) => (
            <p key={warning} className="warning">
              {warning}
            </p>
          ))}
        </article>
      ))}
      <p>
        <button type="button" onClick={() => vscode.postMessage({ type: 'scanProject' })}>
          Scan Project
        </button>
      </p>
    </section>
  );
}

function Inventory(props: { state: DashboardState }): JSX.Element {
  const inventory = props.state.inventory;
  if (!inventory) return <p>No inventory yet. Run Scan Project.</p>;
  const rows = [
    ['Routes', inventory.routes],
    ['Forms', inventory.forms],
    ['Fields', inventory.fields],
    ['Navigation', inventory.navigation],
    ['Units', inventory.units],
    ['Skipped files', inventory.skipped],
  ] as const;
  return (
    <section>
      <h2>Inventory</h2>
      <p>The activity-bar tree lists each page and unit and opens the source line.</p>
      <ul>
        {rows.map(([label, count]) => (
          <li key={label}>
            {label}: {count}
          </li>
        ))}
      </ul>
    </section>
  );
}

function Provider(props: { state: DashboardState }): JSX.Element {
  const provider = props.state.provider;
  return (
    <section>
      <h2>LLM provider</h2>
      <p>Mode: {provider.mode}</p>
      <p>Base URL: {provider.baseUrl}</p>
      <p>Model: {provider.model}</p>
      <p>API key: {provider.keyConfigured ? 'stored in Secret Storage' : 'not stored'}</p>
      <p>
        <button type="button" onClick={() => vscode.postMessage({ type: 'openProviderSettings' })}>
          Configure LLM Provider
        </button>
        <button type="button" onClick={() => vscode.postMessage({ type: 'testConnection' })}>
          Test connection
        </button>
        <button type="button" onClick={() => vscode.postMessage({ type: 'removeApiKey' })}>
          Remove API key
        </button>
      </p>
    </section>
  );
}
