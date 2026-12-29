import { KeyboardEvent, useEffect, useRef, useState } from 'react';
import type { DashboardState, DashboardView, InventoryGroup } from '../../src/shared/dashboard';
import { count, splitSymbol, steps } from '../../src/shared/describe';
import { Cases } from './Cases';
import { Button, Empty, Pill, remember, Section, send } from './ui';

const TABS: ReadonlyArray<{ view: DashboardView; label: string }> = [
  { view: 'overview', label: 'Home' },
  { view: 'inventory', label: 'Code found' },
  { view: 'architecture', label: 'Architecture' },
  { view: 'requirements', label: 'Requirements' },
  { view: 'cases', label: 'Test cases' },
  { view: 'provider', label: 'AI model' },
];

type Props = { state: DashboardState };
const go = (view: DashboardView) => send({ type: 'setView', view });

export function App(): JSX.Element {
  const [state, setState] = useState<DashboardState | undefined>(undefined);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      const message = event.data as { type?: string; state?: DashboardState };
      if (message?.type === 'state' && message.state) {
        setState(message.state);
        remember({ view: message.state.view });
      }
    };
    window.addEventListener('message', onMessage);
    send({ type: 'ready' });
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
        <div className="brand">
          <Logo />
          <div>
            <h1>NeuroCode</h1>
            <p className="muted">Test cases you can trust, because you approve them</p>
          </div>
        </div>
        <Status state={state} />
      </header>
      <Tabs state={state} />
      <Messages state={state} />
      <div role="tabpanel" id="panel" aria-labelledby={`tab-${state.view}`}>
        {state.view === 'overview' ? <Home state={state} /> : null}
        {state.view === 'inventory' ? <CodeFound state={state} /> : null}
        {state.view === 'architecture' ? <Architecture state={state} /> : null}
        {state.view === 'requirements' ? <Requirements state={state} /> : null}
        {state.view === 'cases' ? <Cases state={state} /> : null}
        {state.view === 'provider' ? <Model state={state} /> : null}
      </div>
    </main>
  );
}

function Logo(): JSX.Element {
  return (
    <svg className="logo" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M9 3h6M10 3v6l-5.2 8.6A2.2 2.2 0 0 0 6.7 21h10.6a2.2 2.2 0 0 0 1.9-3.4L14 9V3" />
      <path d="m9 15.2 2.1 2.1 4-4.2" />
    </svg>
  );
}

function Status({ state }: Props): JSX.Element {
  return (
    <div className="status" role="status">
      <span className={state.busy ? 'dot working' : 'dot'} />
      {state.busy ? state.busy.label : 'Ready'}
    </div>
  );
}

function Messages({ state }: Props): JSX.Element {
  return (
    <div aria-live="polite">
      {state.busy ? (
        <div className="progress-row">
          <div className="progress" role="progressbar" aria-label={state.busy.label} />
          {state.busy.canCancel ? (
            <Button kind="quiet" onClick={() => send({ type: 'cancel' })}>
              Stop
            </Button>
          ) : null}
        </div>
      ) : null}
      {state.notice ? (
        <div className={`notice ${state.notice.kind}`}>
          <p>{state.notice.text}</p>
          <button
            type="button"
            className="close"
            aria-label="Hide this message"
            onClick={() => send({ type: 'dismissNotice' })}
          >
            ×
          </button>
        </div>
      ) : null}
    </div>
  );
}

function Tabs({ state }: Props): JSX.Element {
  const list = useRef<HTMLDivElement>(null);
  const badges: Partial<Record<DashboardView, number>> = {
    requirements: state.requirements.openQuestions,
    cases: state.cases.filter((c) => c.status === 'proposed').length,
  };
  const onKeyDown = (event: KeyboardEvent) => {
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    if (step === 0) return;
    event.preventDefault();
    const at = TABS.findIndex((tab) => tab.view === state.view);
    const next = (at + step + TABS.length) % TABS.length;
    go(TABS[next].view);
    list.current?.querySelectorAll('button')[next]?.focus();
  };
  return (
    <div
      ref={list}
      className="tabs"
      role="tablist"
      aria-label="Dashboard sections"
      onKeyDown={onKeyDown}
    >
      {TABS.map(({ view, label }) => {
        const selected = view === state.view;
        return (
          <button
            key={view}
            id={`tab-${view}`}
            type="button"
            role="tab"
            aria-selected={selected}
            aria-controls="panel"
            tabIndex={selected ? 0 : -1}
            className={selected ? 'tab selected' : 'tab'}
            onClick={() => go(view)}
          >
            {label}
            {badges[view] ? <span className="badge">{badges[view]}</span> : null}
          </button>
        );
      })}
    </div>
  );
}

const STEP_ACTIONS: ReadonlyArray<{ label: string; type: string } | undefined> = [
  { label: 'Scan project', type: 'scanProject' },
  { label: 'Check architecture', type: 'showArchitecture' },
  { label: 'Add requirement', type: 'addRequirement' },
  { label: 'Choose AI model', type: 'openProviderSettings' },
  { label: 'Generate test cases', type: 'generate' },
  undefined,
];

function Home({ state }: Props): JSX.Element {
  const list = steps(state);
  const current = list.findIndex((step) => !step.done);
  const types = state.projects.flatMap((project) => project.types).filter((t) => t !== 'unknown');
  const warnings = state.projects.flatMap((project) => project.warnings);
  return (
    <>
      <Section
        title={current === -1 ? 'All steps are done' : 'Your next step'}
        hint={
          types.length > 0
            ? `Project type: ${[...new Set(types)].map(typeName).join(', ')}`
            : 'Open a React, Next.js, Express or OpenAPI project folder to begin.'
        }
        actions={
          current > 0 || current === -1 ? (
            <Button
              kind="quiet"
              disabled={Boolean(state.busy)}
              onClick={() => send({ type: 'scanProject' })}
            >
              Scan again
            </Button>
          ) : null
        }
      >
        <ol className="steps">
          {list.map((step, index) => {
            const action = STEP_ACTIONS[index];
            const mark = step.done ? 'done' : index === current ? 'current' : 'later';
            return (
              <li key={step.title} className={mark}>
                <span className="mark" aria-hidden="true">
                  {step.done ? '✓' : index + 1}
                </span>
                <button type="button" className="step-text" onClick={() => go(step.view)}>
                  <strong>{step.title}</strong>
                  <span className="muted">{step.detail}</span>
                </button>
                {index === current ? (
                  <Button
                    kind="primary"
                    disabled={Boolean(state.busy)}
                    onClick={() => (action ? send({ type: action.type }) : go('cases'))}
                  >
                    {action?.label ?? 'Review now'}
                  </Button>
                ) : null}
              </li>
            );
          })}
        </ol>
      </Section>
      {warnings.map((warning) => (
        <p key={warning} className="notice warning">
          {warning}
        </p>
      ))}
      <p className="privacy">{state.privacyNote}</p>
    </>
  );
}

function typeName(type: string): string {
  const names: Record<string, string> = {
    nextjs: 'Next.js',
    'react-vite': 'React',
    express: 'Express',
    openapi: 'OpenAPI',
  };
  return names[type] ?? type;
}

const GROUP_HINTS: Record<InventoryGroup, string> = {
  Pages: 'Screens a visitor can open',
  'API endpoints': 'Addresses other programs can call',
  Functions: 'Pieces of code that can be tested one by one',
  'Skipped files': 'Files that could not be read',
};

function CodeFound({ state }: Props): JSX.Element {
  const [search, setSearch] = useState('');
  if (!state.inventory) {
    return (
      <Empty
        title="Nothing scanned yet"
        text="A scan lists the pages, API endpoints and functions in your project. It runs on this computer."
      >
        <Button kind="primary" onClick={() => send({ type: 'scanProject' })}>
          Scan project
        </Button>
      </Empty>
    );
  }
  const wanted = search.trim().toLowerCase();
  const items = state.items.filter((item) =>
    `${item.label} ${item.detail} ${item.file}`.toLowerCase().includes(wanted),
  );
  const groups = Object.keys(GROUP_HINTS) as InventoryGroup[];
  return (
    <Section
      title="Code found"
      hint="Select a row to open that line of code."
      actions={
        <input
          type="search"
          placeholder="Search"
          aria-label="Search the code found"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
      }
    >
      {items.length === 0 ? <p className="muted">Nothing matches.</p> : null}
      {groups.map((group) => {
        const rows = items.filter((item) => item.group === group);
        if (rows.length === 0) return null;
        return (
          <details key={group} open className="group">
            <summary>
              {group} <Pill>{rows.length}</Pill>
              <span className="muted"> {GROUP_HINTS[group]}</span>
            </summary>
            <ul className="rows">
              {rows.map((item) => (
                <li key={`${item.label}:${item.file}:${item.line}`}>
                  <button
                    type="button"
                    className="row"
                    onClick={() => send({ type: 'openSource', file: item.file, line: item.line })}
                  >
                    <span className="row-label">{item.label}</span>
                    <span className="muted">{item.detail}</span>
                    <span className="muted file">
                      {item.file}:{item.line}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </details>
        );
      })}
    </Section>
  );
}

function Architecture({ state }: Props): JSX.Element {
  const architecture = state.architecture;
  if (!architecture) {
    return (
      <Empty
        title="No architecture yet"
        text="This is a short list of the parts of your project and how they work together. NeuroCode drafts it from the scan and you confirm it, so test cases match your real design."
      >
        <Button kind="primary" onClick={() => send({ type: 'showArchitecture' })}>
          Create it from the scan
        </Button>
      </Empty>
    );
  }
  const uncovered = new Set(architecture.uncovered);
  return (
    <Section
      title="Architecture"
      hint="The parts of your project and how they work together."
      actions={
        <>
          <Button onClick={() => send({ type: 'reviewArchitecture' })}>Change the list</Button>
          {architecture.confirmed ? null : (
            <Button kind="primary" onClick={() => send({ type: 'confirmArchitecture' })}>
              Confirm
            </Button>
          )}
        </>
      }
    >
      <p>
        {architecture.confirmed ? (
          <Pill tone="good">Confirmed</Pill>
        ) : (
          <>
            <Pill tone="warn">Not confirmed</Pill> Test cases can be generated after you confirm it.
          </>
        )}
      </p>
      {architecture.errors.map((error) => (
        <p key={error} className="notice error">
          {error}
        </p>
      ))}
      <div className="numbers">
        <Figure
          value={architecture.units}
          label={architecture.units === 1 ? 'part to test' : 'parts to test'}
        />
        <Figure
          value={architecture.integrations}
          label={architecture.integrations === 1 ? 'connection' : 'connections'}
        />
        <Figure value={architecture.uncovered.length} label="without an approved test case" />
      </div>
      <SymbolList
        title="In the file but not in the code"
        symbols={architecture.unverified}
        text="Correct the name in the file, or scan again."
      />
      <SymbolList
        title="In the code but not in the file"
        symbols={architecture.notInFile}
        text="Add them to the file if they should be tested."
      />
      {architecture.connections.length > 0 ? (
        <>
          <h3>Parts that work together</h3>
          <ul className="rows">
            {architecture.connections.map((chain) => (
              <li key={chain.join()} className="row">
                {chain.map((symbol) => splitSymbol(symbol).name).join(' → ')}
              </li>
            ))}
          </ul>
        </>
      ) : null}
      <h3>Parts by feature</h3>
      <ul className="rows striped">
        {architecture.features.map((feature) => (
          <li key={feature.name} className="row">
            <span className="row-label">{feature.name}</span>
            <span className="muted">
              {feature.parts.map((symbol, index) => (
                <span key={symbol}>
                  {index > 0 ? ', ' : ''}
                  {splitSymbol(symbol).name}
                  {uncovered.has(symbol) ? '' : ' ✓'}
                </span>
              ))}
            </span>
          </li>
        ))}
      </ul>
      <p className="muted">✓ means the part has an approved test case.</p>
    </Section>
  );
}

function Figure(props: { value: number; label: string }): JSX.Element {
  return (
    <div className="figure">
      <strong>{props.value}</strong>
      <span className="muted">{props.label}</span>
    </div>
  );
}

function SymbolList(props: {
  title: string;
  symbols: string[];
  text?: string;
}): JSX.Element | null {
  if (props.symbols.length === 0) return null;
  return (
    <details className="group">
      <summary>
        {props.title} <Pill>{props.symbols.length}</Pill>
      </summary>
      {props.text ? <p className="muted">{props.text}</p> : null}
      <ul className="rows">
        {props.symbols.map((symbol) => {
          const { name, place } = splitSymbol(symbol);
          return (
            <li key={symbol} className="row">
              <span className="row-label">{name}</span>
              <span className="muted file">{place}</span>
            </li>
          );
        })}
      </ul>
    </details>
  );
}

function Requirements({ state }: Props): JSX.Element {
  const { list, openQuestions } = state.requirements;
  const add = (
    <>
      <Button kind="primary" onClick={() => send({ type: 'addRequirement' })}>
        Add requirement
      </Button>
      <Button onClick={() => send({ type: 'attachRequirements' })}>Read from a file</Button>
    </>
  );
  if (list.length === 0) {
    return (
      <Empty
        title="No requirements yet"
        text="A requirement says what the code should do, in one sentence. For example: “placeOrder rejects a quantity below 1.” The AI takes the expected results from here instead of guessing."
      >
        {add}
      </Empty>
    );
  }
  return (
    <Section
      title="Requirements"
      hint="What the code should do. Expected results come from here."
      actions={add}
    >
      {openQuestions > 0 ? (
        <div className="notice warning">
          <p>{count(openQuestions, 'question')} to answer before test cases can be generated.</p>
          <Button kind="primary" onClick={() => send({ type: 'answerClarifications' })}>
            Answer now
          </Button>
        </div>
      ) : null}
      <ul className="cards">
        {list.map((item) => (
          <li key={item.id} className="card">
            <div className="card-head">
              <span className="muted">{item.id}</span>
              {item.openQuestions > 0 ? <Pill tone="warn">Needs an answer</Pill> : null}
              <span className="spacer" />
              <Button
                kind="quiet"
                title={`Remove ${item.id}`}
                onClick={() => send({ type: 'removeRequirement', id: item.id })}
              >
                Remove
              </Button>
            </div>
            <p className="card-title">{item.text}</p>
            <p className="muted">
              About:{' '}
              {item.symbols.map((symbol) => splitSymbol(symbol).name).join(', ') || 'not linked'}
            </p>
          </li>
        ))}
      </ul>
    </Section>
  );
}

function Model({ state }: Props): JSX.Element {
  const { provider } = state;
  const local = provider.mode === 'local';
  const ready = local || provider.keyConfigured;
  return (
    <Section
      title="AI model"
      hint="The model that proposes the test cases."
      actions={
        <>
          <Button
            kind={ready ? 'secondary' : 'primary'}
            onClick={() => send({ type: 'openProviderSettings' })}
          >
            {ready ? 'Change' : 'Choose AI model'}
          </Button>
          {ready ? (
            <Button onClick={() => send({ type: 'testConnection' })}>Test connection</Button>
          ) : null}
          {provider.keyConfigured ? (
            <Button kind="quiet" onClick={() => send({ type: 'removeApiKey' })}>
              Remove key
            </Button>
          ) : null}
        </>
      }
    >
      <dl className="facts">
        <dt>Runs</dt>
        <dd>{local ? 'on this computer' : 'online'}</dd>
        <dt>Model</dt>
        <dd>{provider.model}</dd>
        <dt>Address</dt>
        <dd>{provider.baseUrl}</dd>
        {local ? null : (
          <>
            <dt>API key</dt>
            <dd>
              {provider.keyConfigured ? (
                <Pill tone="good">Saved securely</Pill>
              ) : (
                <Pill tone="warn">Not entered for this service</Pill>
              )}
            </dd>
          </>
        )}
      </dl>
      <h3>Privacy</h3>
      <label className="switch">
        <input
          type="checkbox"
          checked={provider.privacyMode}
          onChange={(event) => send({ type: 'setPrivacyMode', on: event.target.checked })}
        />
        <span>
          <strong>Never send source code</strong>
          <span className="muted">
            Only names, types and your requirements are sent. Test cases can be less exact.
          </span>
        </span>
      </label>
      <p className="muted">
        To keep single files private, list them in a file named <code>.neurocodeignore</code>. It
        works like <code>.gitignore</code>.
      </p>
      <Button kind="quiet" onClick={() => send({ type: 'previewPayload' })}>
        Show me what would be sent
      </Button>
    </Section>
  );
}
