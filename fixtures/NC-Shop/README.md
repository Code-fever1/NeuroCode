# NC-Shop

Next.js fixture for NeuroCode (SRS acceptance scenarios AT-02 and AT-03). It is source only. It is not installed or started by the extension tests. Detection reads `package.json` and `next.config.mjs`. The web scanner reads the pages, forms, and units below.

## Routes

| Path             | Kind                                                         | File                           |
| ---------------- | ------------------------------------------------------------ | ------------------------------ |
| `/`              | App Router                                                   | `app/page.tsx`                 |
| `/register`      | App Router                                                   | `app/register/page.tsx`        |
| `/login`         | App Router                                                   | `app/login/page.tsx`           |
| `/products`      | App Router                                                   | `app/products/page.tsx`        |
| `/products/[id]` | App Router, dynamic                                          | `app/products/[id]/page.tsx`   |
| `/checkout`      | App Router. The `(shop)` route group is not part of the URL. | `app/(shop)/checkout/page.tsx` |
| `/about`         | Pages Router                                                 | `pages/about.tsx`              |
| `/cart`          | React Router `<Route path>`                                  | `src/navigation/AppRoutes.tsx` |
| `/orders`        | React Router `<Route path>`                                  | `src/navigation/AppRoutes.tsx` |

`app/products/page.tsx` has no form. That is the zero-form boundary.

## Forms

| Page        | Field      | Type     | Label    | Constraints             |
| ----------- | ---------- | -------- | -------- | ----------------------- |
| `/register` | `username` | text     | Username | required, maxLength 20  |
| `/register` | `email`    | email    | Email    | required                |
| `/register` | `password` | password | Password | required, minLength 8   |
| `/login`    | `email`    | email    | Email    | required                |
| `/login`    | `password` | password | Password | required, minLength 8   |
| `/checkout` | `quantity` | number   | Quantity | required, min 1, max 99 |
| `/checkout` | `coupon`   | text     | none     | not required            |

Shared navigation is in `src/components/Nav.tsx`: `/products`, `/login`, `/register`, `/checkout`.

## Units

| Symbol                                 | Kind      | Notes                                                                                                             |
| -------------------------------------- | --------- | ----------------------------------------------------------------------------------------------------------------- |
| `src/lib/validate.ts#validateUsername` | validator | Seeded defect for a later unit run (AT-21): max length 20 is not enforced. Returns true for any non-empty string. |
| `src/lib/formatPrice.ts#formatPrice`   | utility   |                                                                                                                   |
| `src/lib/cart.ts#normaliseQuantity`    | function  | Called by `addToCart`.                                                                                            |
| `src/lib/cart.ts#addToCart`            | function  | Seeded defect for a later unit run (AT-10): a negative quantity is accepted.                                      |
| `src/lib/cart.ts#isInStock`            | function  | Exported arrow function.                                                                                          |
| `src/lib/cart.ts#useCart`              | hook      |                                                                                                                   |

Page components are also exported functions and appear in the inventory. The seeded defects are not executed in this increment. The Vitest product runner is Sprint 9.

## Detection evidence

`dependency "next"`, `dependency "react"`, `config file next.config.mjs`, `directory app/`, `directory pages/`. The project type is `nextjs`.
