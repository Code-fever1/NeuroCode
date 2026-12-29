import { FormEvent, useState } from 'react';
import type {
  CaseCategory,
  CaseEdit,
  CasePriority,
  DashboardCase,
  DashboardState,
} from '../../src/shared/dashboard';
import { count, describeExpected, describeInputs, splitSymbol } from '../../src/shared/describe';
import { Button, Empty, Pill, Section, send, Tone } from './ui';

const CATEGORY: Record<CaseCategory, { label: string; title: string }> = {
  positive: { label: 'Normal use', title: 'Valid values that must work' },
  negative: { label: 'Wrong input', title: 'Values that must be refused' },
  boundary: { label: 'Limit', title: 'The smallest or largest allowed value' },
  integration: { label: 'Working together', title: 'Several parts of the code used together' },
};
const STATUS: Record<DashboardCase['status'], { label: string; tone: Tone }> = {
  proposed: { label: 'To review', tone: 'info' },
  approved: { label: 'Approved', tone: 'good' },
  rejected: { label: 'Rejected', tone: 'bad' },
};
const AUTHOR: Record<DashboardCase['provenance'], string> = {
  'ai-generated': 'Written by AI',
  'ai-generated-edited': 'Written by AI, edited by you',
  'user-created': 'Written by you',
};
const FILTERS = ['all', 'proposed', 'approved', 'rejected', 'attention'] as const;
type Filter = (typeof FILTERS)[number];

const matches = (item: DashboardCase, filter: Filter) =>
  filter === 'all' || (filter === 'attention' ? Boolean(item.warning) : item.status === filter);

export function Cases({ state }: { state: DashboardState }): JSX.Element {
  const [filter, setFilter] = useState<Filter>('all');
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<string>();
  const [adding, setAdding] = useState(false);
  const busy = Boolean(state.busy);
  const generate = (
    <Button
      kind={state.cases.length === 0 ? 'primary' : 'secondary'}
      disabled={busy}
      onClick={() => send({ type: 'generate' })}
    >
      {state.cases.length === 0 ? 'Generate test cases' : 'Generate more'}
    </Button>
  );
  const write = (
    <Button disabled={state.elements.length === 0} onClick={() => setAdding(true)}>
      Write one yourself
    </Button>
  );
  const form = adding ? (
    <CaseForm
      elements={state.elements}
      onCancel={() => setAdding(false)}
      onSave={(edit, target) => {
        send({ type: 'addCase', target, edit });
        setAdding(false);
      }}
    />
  ) : null;

  if (state.cases.length === 0) {
    return (
      form ?? (
        <Empty
          title="No test cases yet"
          text="The AI proposes test cases for the parts you choose. You check each one, and nothing counts until you approve it."
        >
          {generate}
          {write}
        </Empty>
      )
    );
  }

  const requirements = new Map(state.requirements.list.map((r) => [r.id, r.text]));
  const wanted = search.trim().toLowerCase();
  const shown = state.cases.filter(
    (item) =>
      matches(item, filter) &&
      `${item.id} ${item.title} ${item.target}`.toLowerCase().includes(wanted),
  );
  const targets = [...new Set(shown.map((item) => item.target))];
  const ready = state.cases.filter(
    (item) => item.status === 'proposed' && item.expectedConfirmed && !item.warning,
  ).length;
  const names: Record<Filter, string> = {
    all: 'All',
    proposed: 'To review',
    approved: 'Approved',
    rejected: 'Rejected',
    attention: 'Needs a careful look',
  };

  return (
    <Section
      title="Test cases"
      hint="For each case, check that the expected result is right, then approve it."
      actions={
        <>
          {ready > 0 ? (
            <Button kind="primary" onClick={() => send({ type: 'approveReady' })}>
              Approve {count(ready, 'checked case')}
            </Button>
          ) : null}
          {generate}
          {write}
        </>
      }
    >
      {form}
      <div className="toolbar">
        <div className="filters" role="group" aria-label="Show">
          {FILTERS.map((name) => {
            const total = state.cases.filter((item) => matches(item, name)).length;
            if (total === 0 && name !== 'all' && name !== filter) return null;
            return (
              <button
                key={name}
                type="button"
                aria-pressed={filter === name}
                className={filter === name ? 'filter selected' : 'filter'}
                onClick={() => setFilter(name)}
              >
                {names[name]} {total}
              </button>
            );
          })}
        </div>
        <input
          type="search"
          placeholder="Search"
          aria-label="Search test cases"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
      </div>
      {shown.length === 0 ? <p className="muted">No test case matches.</p> : null}
      {targets.map((target) => {
        const { name, place } = splitSymbol(target);
        return (
          <div key={target} className="case-group">
            <h3>
              {name} <span className="muted file">{place}</span>
            </h3>
            <ul className="cards">
              {shown
                .filter((item) => item.target === target)
                .map((item) =>
                  editing === item.id ? (
                    <li key={item.id}>
                      <CaseForm
                        item={item}
                        elements={state.elements}
                        onCancel={() => setEditing(undefined)}
                        onSave={(edit) => {
                          send({ type: 'editCase', id: item.id, edit });
                          setEditing(undefined);
                        }}
                      />
                    </li>
                  ) : (
                    <CaseCard
                      key={item.id}
                      item={item}
                      requirements={requirements}
                      onEdit={() => setEditing(item.id)}
                    />
                  ),
                )}
            </ul>
          </div>
        );
      })}
    </Section>
  );
}

function CaseCard(props: {
  item: DashboardCase;
  requirements: ReadonlyMap<string, string>;
  onEdit: () => void;
}): JSX.Element {
  const { item, requirements, onEdit } = props;
  const status = STATUS[item.status];
  const category = CATEGORY[item.category];
  const { id } = item;
  return (
    <li className={`card ${item.status}`}>
      <div className="card-head">
        <span className="muted">{id}</span>
        <Pill title={category.title}>{category.label}</Pill>
        {item.priority === 'high' ? <Pill>Important</Pill> : null}
        <span className="spacer" />
        <Pill tone={status.tone}>{status.label}</Pill>
      </div>
      <p className="card-title">{item.title}</p>
      <dl className="facts">
        <dt>Input</dt>
        <dd>
          <code>{describeInputs(item.inputs)}</code>
        </dd>
        <dt>Expected result</dt>
        <dd>
          <code>{describeExpected(item.expected)}</code>{' '}
          {item.expectedConfirmed ? <Pill tone="good">checked by you</Pill> : null}
        </dd>
        <dt>Based on</dt>
        <dd>
          {item.requirements.length === 0
            ? 'a guess, because no requirement covers it'
            : item.requirements.map((name) => (
                <div key={name}>
                  {requirements.get(name) ?? 'a requirement that was removed'}{' '}
                  <span className="muted">({name})</span>
                </div>
              ))}
        </dd>
      </dl>
      {item.warning && item.status !== 'rejected' ? (
        <p className="notice warning">{item.warning}</p>
      ) : null}
      <details className="more">
        <summary>Why this case</summary>
        <p>{item.rationale}</p>
        <p className="muted">{AUTHOR[item.provenance]}</p>
      </details>
      <div className="actions">
        {item.status === 'proposed' && !item.expectedConfirmed ? (
          <Button kind="primary" onClick={() => send({ type: 'confirmExpected', id })}>
            Expected result is right
          </Button>
        ) : null}
        {item.status === 'proposed' ? (
          <>
            {item.expectedConfirmed ? (
              <Button
                kind="primary"
                onClick={() => send({ type: 'setCaseStatus', id, status: 'approved' })}
              >
                Approve
              </Button>
            ) : null}
            <Button onClick={() => send({ type: 'setCaseStatus', id, status: 'rejected' })}>
              Reject
            </Button>
          </>
        ) : (
          <Button onClick={() => send({ type: 'setCaseStatus', id, status: 'proposed' })}>
            Review again
          </Button>
        )}
        <Button onClick={onEdit}>Edit</Button>
        <span className="spacer" />
        <Button kind="quiet" onClick={() => send({ type: 'duplicateCase', id })}>
          Copy
        </Button>
        <Button kind="quiet" onClick={() => send({ type: 'removeCase', id })}>
          Delete
        </Button>
      </div>
    </li>
  );
}

const RESULTS = [
  { key: 'returns', label: 'returns this value', hint: 'true, 5, "text" or {"id": 1}' },
  { key: 'throws', label: 'stops with this error', hint: '"Quantity is too low"' },
  { key: 'status', label: 'answers with this status', hint: '400' },
  { key: 'json', label: 'other (written as JSON)', hint: '{"status": 400, "body": {}}' },
] as const;
type ResultKey = (typeof RESULTS)[number]['key'];

/** The simple choices cover one-field results. Anything else is edited as JSON. */
function startingResult(item?: DashboardCase): { key: ResultKey; text: string } {
  if (!item) return { key: 'returns', text: '' };
  const entries = Object.entries(item.expected);
  const [key, value] = entries[0] ?? [];
  const simple =
    entries.length === 1 && (key === 'returns' || key === 'throws' || key === 'status');
  return simple
    ? { key: key as ResultKey, text: JSON.stringify(value) }
    : { key: 'json', text: JSON.stringify(item.expected, null, 2) };
}

function CaseForm(props: {
  item?: DashboardCase;
  elements: string[];
  onSave: (edit: CaseEdit, target: string) => void;
  onCancel: () => void;
}): JSX.Element {
  const { item } = props;
  const start = startingResult(item);
  const [target, setTarget] = useState(item?.target ?? props.elements[0] ?? '');
  const [title, setTitle] = useState(item?.title ?? '');
  const [category, setCategory] = useState<CaseCategory>(item?.category ?? 'positive');
  const [priority, setPriority] = useState<CasePriority>(item?.priority ?? 'medium');
  const [inputs, setInputs] = useState(
    item ? item.inputs.map((value) => JSON.stringify(value)).join('\n') : '',
  );
  const [resultKey, setResultKey] = useState<ResultKey>(start.key);
  const [result, setResult] = useState(start.text);
  const [problem, setProblem] = useState('');

  const save = (event: FormEvent) => {
    event.preventDefault();
    if (!title.trim()) return setProblem('Say what this case checks.');
    const values: unknown[] = [];
    for (const line of inputs.split('\n').filter((text) => text.trim())) {
      const value = readValue(line);
      if (value === undefined) return setProblem(`This input is not complete: ${line.trim()}`);
      values.push(value);
    }
    const value = readValue(result);
    if (value === undefined) return setProblem('Enter the expected result.');
    let expected: Record<string, unknown>;
    if (resultKey === 'json') {
      if (!value || typeof value !== 'object' || Array.isArray(value)) {
        return setProblem('Write the expected result as JSON, for example {"status": 400}.');
      }
      expected = value as Record<string, unknown>;
    } else {
      expected = { [resultKey]: value };
    }
    props.onSave({ title, category, priority, inputs: values, expected }, target);
  };

  const id = item?.id ?? 'new';
  return (
    <form className="card form" onSubmit={save} aria-label={item ? `Edit ${id}` : 'New test case'}>
      <h3>{item ? `Edit ${id}` : 'New test case'}</h3>
      {item ? null : (
        <label>
          What is tested
          <select value={target} onChange={(event) => setTarget(event.target.value)}>
            {props.elements.map((symbol) => {
              const { name, place } = splitSymbol(symbol);
              return (
                <option key={symbol} value={symbol}>
                  {place ? `${name} (${place})` : name}
                </option>
              );
            })}
          </select>
        </label>
      )}
      <label>
        What it checks
        <input
          autoFocus
          type="text"
          maxLength={300}
          value={title}
          onChange={(event) => setTitle(event.target.value)}
        />
      </label>
      <div className="columns">
        {item?.category === 'integration' ? null : (
          <label>
            Kind
            <select
              value={category}
              onChange={(event) => setCategory(event.target.value as CaseCategory)}
            >
              {(['positive', 'negative', 'boundary'] as const).map((value) => (
                <option key={value} value={value}>
                  {CATEGORY[value].label}
                </option>
              ))}
            </select>
          </label>
        )}
        <label>
          Priority
          <select
            value={priority}
            onChange={(event) => setPriority(event.target.value as CasePriority)}
          >
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>
        </label>
      </div>
      <label>
        Input, one value per line
        <textarea
          rows={3}
          placeholder={'5\n"some text"'}
          value={inputs}
          onChange={(event) => setInputs(event.target.value)}
        />
      </label>
      <div className="columns">
        <label>
          Expected: the code
          <select
            value={resultKey}
            onChange={(event) => setResultKey(event.target.value as ResultKey)}
          >
            {RESULTS.map((option) => (
              <option key={option.key} value={option.key}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <label>
          Value
          <textarea
            rows={resultKey === 'json' ? 4 : 1}
            placeholder={RESULTS.find((option) => option.key === resultKey)?.hint}
            value={result}
            onChange={(event) => setResult(event.target.value)}
          />
        </label>
      </div>
      {problem ? (
        <p className="notice error" role="alert">
          {problem}
        </p>
      ) : null}
      <div className="actions">
        <Button kind="primary" submit onClick={() => undefined}>
          Save
        </Button>
        <Button onClick={props.onCancel}>Cancel</Button>
      </div>
    </form>
  );
}

/** JSON, or plain words taken as text so that quotes are optional. */
function readValue(text: string): unknown {
  const trimmed = text.trim();
  if (!trimmed) return undefined;
  try {
    return JSON.parse(trimmed) as unknown;
  } catch {
    return /^[[{"]/.test(trimmed) ? undefined : trimmed;
  }
}
