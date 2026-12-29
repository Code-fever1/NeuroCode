import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { buildInventoryTree } from '../../src/scanner/inventoryTree';
import { scanWebProject } from '../../src/scanner/webScanner';

const created: string[] = [];

afterEach(() => {
  for (const dir of created.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe('scanWebProject on NC-Shop', () => {
  const inventory = scanWebProject(path.resolve('fixtures/NC-Shop'));

  it('lists every ground-truth route, including dynamic segments and the route group', () => {
    const routes = inventory.routes.map((route) => `${route.kind} ${route.path}`);
    expect(routes).toEqual(
      expect.arrayContaining([
        'app-router /',
        'app-router /register',
        'app-router /login',
        'app-router /products',
        'app-router /products/[id]',
        'app-router /checkout',
        'pages-router /about',
        'react-router /cart',
        'react-router /orders',
      ]),
    );
    expect(inventory.routes).toHaveLength(9);
    const dynamic = inventory.routes.find((route) => route.path === '/products/[id]');
    expect(dynamic?.dynamic).toBe(true);
    expect(dynamic?.file).toBe('app/products/[id]/page.tsx');
    expect(inventory.routes.find((route) => route.path === '/checkout')?.file).toBe(
      'app/(shop)/checkout/page.tsx',
    );
    for (const route of inventory.routes) expect(route.line).toBeGreaterThan(0);
  });

  it('records form fields with constraints, including a field that has no label', () => {
    const fields = inventory.forms.flatMap((form) => form.fields);
    const username = fields.find((field) => field.name === 'username');
    expect(username).toMatchObject({
      type: 'text',
      label: 'Username',
      required: true,
      maxLength: '20',
      file: 'app/register/page.tsx',
    });
    const email = fields.find(
      (field) => field.file.endsWith('register/page.tsx') && field.name === 'email',
    );
    expect(email).toMatchObject({ type: 'email', required: true, label: 'Email' });
    const password = fields.find(
      (field) => field.file.endsWith('register/page.tsx') && field.name === 'password',
    );
    expect(password).toMatchObject({
      type: 'password',
      required: true,
      minLength: '8',
      label: 'Password',
    });
    const quantity = fields.find((field) => field.name === 'quantity');
    expect(quantity).toMatchObject({
      type: 'number',
      required: true,
      min: '1',
      max: '99',
      label: 'Quantity',
    });
    const coupon = fields.find((field) => field.name === 'coupon');
    expect(coupon).toMatchObject({ type: 'text', required: false });
    expect(coupon?.label).toBeUndefined();
    expect(fields).toHaveLength(7);
    const productForms = inventory.forms.filter((form) => form.file === 'app/products/page.tsx');
    expect(productForms).toHaveLength(0);
  });

  it('lists navigation targets from the shared nav and the React Router file', () => {
    const targets = inventory.navigation
      .filter((item) => item.kind === 'link')
      .map((item) => item.target);
    expect(targets).toEqual(
      expect.arrayContaining(['/products', '/login', '/register', '/checkout']),
    );
    expect(
      inventory.navigation.some((item) => item.kind === 'button' && item.text === 'Create account'),
    ).toBe(true);
  });

  it('lists exported units with signature, kind and call dependencies', () => {
    const byName = Object.fromEntries(inventory.units.map((unit) => [unit.name, unit]));
    expect(byName.validateUsername).toMatchObject({
      kind: 'validator',
      signature: 'validateUsername(value: string): boolean',
      symbol: 'src/lib/validate.ts#validateUsername',
      callDependencies: [],
    });
    expect(byName.formatPrice?.kind).toBe('utility');
    expect(byName.addToCart?.callDependencies).toEqual(['normaliseQuantity']);
    expect(byName.addToCart?.signature).toBe(
      'addToCart(quantity: number): { accepted: boolean; quantity: number }',
    );
    expect(byName.useCart?.kind).toBe('hook');
    expect(byName.isInStock?.kind).toBe('function');
    expect(byName.isInStock?.signature).toBe('isInStock(qty: number): boolean');
    expect(byName.normaliseQuantity?.kind).toBe('function');
  });

  it('builds a page tree whose counts match the inventory', () => {
    const tree = buildInventoryTree(inventory);
    const pages = tree.find((node) => node.id === 'pages');
    expect(pages?.label).toBe('Pages (9)');
    expect(pages?.children).toHaveLength(9);
    const register = pages?.children?.find((node) => node.label === '/register');
    expect(register?.file).toBe('app/register/page.tsx');
    expect(register?.children?.some((child) => child.label === 'username')).toBe(true);
    const units = tree.find((node) => node.id === 'units');
    expect(units?.label).toContain(`Functions (${inventory.units.length})`);
  });
});

describe('scanWebProject boundaries', () => {
  it('skips a file with a syntax error and still scans the others', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'nc-scan-'));
    created.push(dir);
    mkdirSync(path.join(dir, 'app'));
    writeFileSync(
      path.join(dir, 'app', 'page.tsx'),
      'export default function HomePage() { return <main /> }\n',
    );
    writeFileSync(path.join(dir, 'broken.tsx'), 'export function broken( {\n');
    const inventory = scanWebProject(dir);
    expect(inventory.routes.map((route) => route.path)).toEqual(['/']);
    expect(inventory.skipped).toHaveLength(1);
    expect(inventory.skipped[0]?.file).toBe('broken.tsx');
    expect(inventory.skipped[0]?.line).toBeGreaterThan(0);
    expect(inventory.units.some((unit) => unit.file === 'broken.tsx')).toBe(false);
  });

  it('scans 300 small source files within 30 seconds', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'nc-perf-'));
    created.push(dir);
    mkdirSync(path.join(dir, 'src'));
    for (let index = 0; index < 300; index += 1) {
      writeFileSync(
        path.join(dir, 'src', `unit${index}.ts`),
        `export function unit${index}(value: number): number { return value + ${index}; }\n`,
      );
    }
    const started = Date.now();
    const inventory = scanWebProject(dir);
    const elapsed = Date.now() - started;
    expect(inventory.units).toHaveLength(300);
    expect(elapsed).toBeLessThan(30_000);
  });
});

describe('forms from component libraries', () => {
  function formOf(source: string) {
    const dir = mkdtempSync(path.join(tmpdir(), 'nc-form-'));
    created.push(dir);
    writeFileSync(path.join(dir, 'page.tsx'), source);
    return scanWebProject(dir).forms;
  }

  it('reads react-hook-form rules', () => {
    const forms = formOf(`export function Page() {
      const { register } = useForm();
      return <form>
        <input type="email" {...register('email', { required: 'Needed', maxLength: 40 })} />
        <input type="number" {...form.register('age', { min: { value: 18, message: 'x' }, max: 99 })} />
        <textarea {...register('note', { required: false })} />
        <input {...field} />
      </form>;
    }`);
    expect(forms).toHaveLength(1);
    expect(forms[0].fields.slice(0, 3)).toMatchObject([
      { name: 'email', type: 'email', required: true, maxLength: '40' },
      { name: 'age', type: 'number', required: false, min: '18', max: '99' },
      { name: 'note', type: 'textarea', required: false },
    ]);
  });

  it('reads Formik and other named field components, once', () => {
    const forms = formOf(`export function Page() {
      return <Formik><Form>
        <Field name="plan" as="select" />
        <TextField name="city" label="City" required />
        <ErrorMessage name="plan" />
        <Button>Save</Button>
      </Form></Formik>;
    }
    export function Other() {
      return <Form {...form}><form><FormField name="user" render={() => <Input />} /></form></Form>;
    }`);
    expect(forms.map((form) => form.fields.map((field) => field.name))).toEqual([
      ['plan', 'city'],
      ['user'],
    ]);
    expect(forms[0].fields[0].type).toBe('select');
    expect(forms[0].fields[1]).toMatchObject({ label: 'City', required: true });
  });
});
