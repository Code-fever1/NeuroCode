import { ReactNode } from 'react';

const vscode = acquireVsCodeApi();

export function send(message: { type: string; [key: string]: unknown }): void {
  vscode.postMessage(message);
}

export function remember(state: unknown): void {
  vscode.setState(state);
}

export function Button(props: {
  children: ReactNode;
  onClick: () => void;
  kind?: 'primary' | 'secondary' | 'quiet';
  disabled?: boolean;
  title?: string;
  submit?: boolean;
}): JSX.Element {
  return (
    <button
      type={props.submit ? 'submit' : 'button'}
      className={`button ${props.kind ?? 'secondary'}`}
      disabled={props.disabled}
      title={props.title}
      onClick={props.onClick}
    >
      {props.children}
    </button>
  );
}

export type Tone = 'good' | 'warn' | 'bad' | 'info' | 'plain';

export function Pill(props: { tone?: Tone; children: ReactNode; title?: string }): JSX.Element {
  return (
    <span className={`pill ${props.tone ?? 'plain'}`} title={props.title}>
      {props.children}
    </span>
  );
}

export function Section(props: {
  title: string;
  hint?: string;
  actions?: ReactNode;
  children: ReactNode;
}): JSX.Element {
  return (
    <section>
      <div className="section-head">
        <div>
          <h2>{props.title}</h2>
          {props.hint ? <p className="muted">{props.hint}</p> : null}
        </div>
        {props.actions ? <div className="actions">{props.actions}</div> : null}
      </div>
      {props.children}
    </section>
  );
}

export function Empty(props: { title: string; text: string; children?: ReactNode }): JSX.Element {
  return (
    <div className="empty">
      <h3>{props.title}</h3>
      <p className="muted">{props.text}</p>
      {props.children ? <div className="actions">{props.children}</div> : null}
    </div>
  );
}
