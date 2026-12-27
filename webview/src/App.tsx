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
        <Tab view="architecture" current={state.view} label="Architecture" />
        <Tab view="cases" current={state.view} label="Test cases" />
        <Tab view="provider" current={state.view} label="Provider" />
      </div>
      {state.notice ? <p className="notice">{state.notice}</p> : null}
      {state.view === 'overview' ? <Overview state={state} /> : null}
      {state.view === 'inventory' ? <Inventory state={state} /> : null}
      {state.view === 'architecture' ? <Architecture state={state} /> : null}
      {state.view === 'cases' ? <Cases state={state} /> : null}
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
    ['API endpoints', inventory.endpoints],
    ['Units', inventory.units],
    ['Skipped files', inventory.skipped],
  ] as const;
  return (
    <section>
      <h2>Inventory</h2>
      <p>The activity-bar tree lists each page, endpoint and unit and opens the source line.</p>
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

function Action(props: { type: string; label: string }): JSX.Element {
  return (
    <button type="button" onClick={() => vscode.postMessage({ type: props.type })}>
      {props.label}
    </button>
  );
}

function Architecture(props: { state: DashboardState }): JSX.Element {
  const architecture = props.state.architecture;
  return (
    <section>
      <h2>Architecture file</h2>
      {architecture ? (
        <>
          <p>{architecture.confirmed ? 'Confirmed' : 'Not confirmed: generation is blocked.'}</p>
          {architecture.errors.map((error) => (
            <p key={error} className="warning">
              {error}
            </p>
          ))}
          <ul>
            <li>Units: {architecture.units}</li>
            <li>Integrations: {architecture.integrations}</li>
            <li>Unverified: {architecture.unverified.join(', ') || 'none'}</li>
            <li>Not in architecture file: {architecture.notInFile.join(', ') || 'none'}</li>
            <li>Uncovered (no approved case): {architecture.uncovered.length}</li>
          </ul>
        </>
      ) : (
        <p>No architecture file yet. Review creates one from the scan.</p>
      )}
      <p>
        <Action type="reviewArchitecture" label="Review" />
        <Action type="confirmArchitecture" label="Confirm" />
      </p>
    </section>
  );
}

function Cases(props: { state: DashboardState }): JSX.Element {
  const { cases, requirements } = props.state;
  return (
    <section>
      <h2>Test cases</h2>
      <p>
        Requirements: {requirements.total}. Open questions: {requirements.openQuestions}.
      </p>
      <p>
        <Action type="addRequirement" label="Add requirement" />
        <Action type="attachRequirements" label="Attach document" />
        {requirements.openQuestions > 0 ? (
          <Action type="answerClarifications" label="Answer questions" />
        ) : null}
        <Action type="generate" label="Generate test cases" />
      </p>
      {cases.length === 0 ? <p>No proposed cases yet.</p> : null}
      {cases.map((item) => (
        <article key={item.id}>
          <h3>
            {item.id} · {item.category}
          </h3>
          <p>{item.title}</p>
          <p>
            <code>{item.target}</code>
          </p>
          <p>
            Expected: <code>{item.expected}</code>
          </p>
          <p>Requirements: {item.requirements.join(', ') || 'none (assumption)'}</p>
          {item.warning ? <p className="warning">{item.warning}</p> : null}
          {item.expectedConfirmed ? (
            <p>Expected output confirmed.</p>
          ) : (
            <button
              type="button"
              onClick={() => vscode.postMessage({ type: 'confirmExpected', id: item.id })}
            >
              Confirm expected output
            </button>
          )}
        </article>
      ))}
    </section>
  );
}
