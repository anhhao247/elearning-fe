# AGENTS.md — Coding Rules for Learnly Frontend

> Rules derived strictly from the existing codebase. Do not invent conventions not seen here.

---

## 1. Project Overview

**App:** Learnly — elearning platform  
**Stack:** Next.js 16 (App Router) · React 19 · TypeScript 5 (strict) · TanStack Query v5 · Axios · Tailwind CSS 3 · shadcn/ui (Radix) · Zod · react-hook-form · Sonner (toasts) · Framer Motion · Socket.io client    
**Auth:** Azure AD PKCE → httpOnly cookies → middleware guards  
**API:** All calls route through `/api/proxy` via `httpClient()` factory

---

## 2. Directory Structure

```
app/
  (auth)/            # Public auth pages (signin, signup, register…)
  (features)/        # Protected pages with header/nav layout
  (features-no-header)/  # Protected pages without header
  api/               # Next.js Route Handlers (proxy, auth, graph…)
  providers/         # App-level providers (AuthProvider, AlertDialog401)
components/
  ui/                # Base shadcn/ui primitives (button, dialog, card…)
  auth/              # Auth-specific components
  home/              # Feature: home dashboard
  journey/           # Feature: gamified journey/roadmap
  layout/            # Shell components (header, sidebar, nav)
  [feature]/         # One folder per feature
contexts/            # React context providers (language-context.tsx)
hooks/               # Custom hooks (use-*.ts)
lib/
  api/               # Axios setup (NOT used directly — use lib/query/)
  auth/              # Auth helpers (cookies, MSAL, onboarding)
  query/             # ALL React Query hooks + HTTP calls (*.queries.ts)
  translations/      # i18n translation files (vi.ts, en.ts, types.ts)
  data/              # Data transformation helpers
  [feature]/         # Feature-specific utilities
models/              # TypeScript type definitions for domain entities
types/               # Global ambient type declarations
config/              # App configuration constants
```

---

## 3. File & Naming Conventions

### Files
- **kebab-case** for all filenames: `home-dashboard.tsx`, `roadmap.queries.ts`
- Feature components prefixed with feature name: `journey-dashboard.tsx`, `home-add-goal-dialog.tsx`
- Query files end in `.queries.ts`: `profile.queries.ts`, `roadmap.queries.ts`
- Model files end in `.model.ts`: `profile.model.ts`, `course.model.ts`
- Hook files start with `use-`: `use-toggle.ts`, `use-network.ts`
- Context files end in `-context.tsx`: `language-context.tsx`

### Exports / Identifiers
- **Type vs Interface:** Use `type` for unions/primitives, `interface` for object shapes — both patterns exist, be consistent within a file

### Components
- Named exports (not default) for feature components: `export function JourneyDashboard(...)`
- Default export only for Next.js page files: `export default function Page()`
- Props type defined as `type ComponentNameProps = {...}` immediately before the component

---

## 4. Page Architecture — Server / Client Split

Every page follows a two-file pattern:

```
app/(features)/home/
  page.tsx          ← Server Component (default, no 'use client')
  page.client.tsx   ← Client Component ('use client' at top)
```

```tsx
// page.tsx — Server Component
import { CbAuthProvider } from '@/components/chat-bot/CbAuthProvider'
import PageClient from './page.client'

export default function Page() {
  return (
    <div data-testid="home-page-root">
      <CbAuthProvider>
        <PageClient />
      </CbAuthProvider>
    </div>
  )
}
```

```tsx
// page.client.tsx — Client Component
'use client'
import { HomeAppShell } from '@/components/home/home-app-shell'
import { HomeDashboard } from '@/components/home/home-dashboard'

export default function PageClient() {
  return (
    <HomeAppShell>
      <HomeDashboard />
    </HomeAppShell>
  )
}
```

**Rules:**
- `'use client'` goes at the very top of the file — before any imports
- Never add `'use client'` to a file that doesn't need browser APIs or hooks
- Keep Server Components lean — they wire up providers and pass to Client
- Layouts are Server Components; they wrap with `AuthGuard` + layout shells

---

## 5. API Call Pattern

All HTTP calls go through `httpClient()` from `@/lib/query/api`. Never use raw `fetch` or `axios` directly in components.

### Structure of a queries file

```ts
// lib/query/roadmap.queries.ts

// ── Types ──────────────────────────────────────────────
export interface PlayerRoadmapChapterDto { ... }

// ── Query Keys ─────────────────────────────────────────
export const roadmapKeys = {
  all: ['player-roadmaps'] as const,
  list: () => [...roadmapKeys.all, 'list'] as const,
  checkpointDetail: (id: string) => [...roadmapKeys.all, 'checkpoint', id] as const,
}

// ── HTTP Layer (plain async functions) ─────────────────
async function fetchRoadmaps(): Promise<PlayerRoadmapChapterDto[]> {
  const { get } = httpClient()
  const response = await get<GetPlayerRoadmapsResponseDto>(
    'learning-services/player-games/roadmaps'
  )
  return response.data.chapters
}

// ── React Query Hooks ──────────────────────────────────
export function useGetRoadmaps() {
  return useQuery({
    queryKey: roadmapKeys.list(),
    queryFn: fetchRoadmaps,
  })
}

export function useCompleteCheckpoint() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: ... }) =>
      completeCheckpoint(id, payload),
    onSuccess: (_, { id }) => {
      queryClient.invalidateQueries({ queryKey: roadmapKeys.checkpointDetail(id) })
      queryClient.invalidateQueries({ queryKey: roadmapKeys.all })
    },
  })
}
```

### httpClient usage

```ts
// GET
const { get } = httpClient()
const res = await get<ResponseType>('service-name/endpoint')
return res.data

// POST
const { post } = httpClient()
const res = await post<RequestType, ResponseType>('service-name/endpoint', payload)
return res.data

// PATCH with custom headers
const { patch } = httpClient()
await patch('auth-services/students/languages', { language }, {
  headers: { 'x-user-type': 'student' },
})

// DELETE
const { del } = httpClient()
await del('service-name/endpoint')
```

**Rules:**
- URL path must NOT start with `/` — `'learning-services/player-games/roadmaps'` ✓
- Always type the generic parameter: `get<MyResponseType>(...)`
- Keep HTTP functions (`fetchRoadmaps`) separate from hooks (`useGetRoadmaps`)
- Query keys use factory pattern — never raw string arrays in `useQuery`
- `enabled: !!id` guard when query depends on a nullable param
- Invalidate cache in `onSuccess` after mutations

---

## 6. React Query Configuration

Defaults from `lib/query/query-client.ts`:
- `staleTime`: 5 minutes
- `gcTime`: 24 hours
- `refetchOnWindowFocus`: false
- `refetchOnMount`: false
- Retry: max 1 retry, no retry on 4xx

Do not override these defaults per-query unless there is a specific reason.

---

## 8. Styling Rules

### Tailwind
- Use `cn()` from `@/lib/utils` for conditional class merging (wraps `clsx` + `tailwind-merge`)
- Use arbitrary values when design requires exact pixel values: `text-[28px]`, `rounded-[22px]`
- Use hex colors directly in arbitrary values when token doesn't exist: `text-[#062b63]`, `bg-[#52bfae]`
- Responsive prefix order: mobile-first, then `sm:`, `lg:`, `xl:`

```tsx
<div className={cn(
  'flex h-12 w-12 items-center justify-center rounded-full border-2',
  isCurrent
    ? 'border-[#52bfae] shadow-[0_0_0_4px_rgba(82,191,174,0.15)]'
    : isActive
      ? 'border-[#52bfae]/50'
      : 'border-[#e8eff2] opacity-40 grayscale',
)}>
```

### shadcn/ui + CVA
- Extend primitives from `components/ui/` — don't re-implement Radix primitives
- New variants use `cva()` with `VariantProps`:

```tsx
const buttonVariants = cva('base-classes', {
  variants: {
    variant: { default: '...', destructive: '...' },
    size: { default: '...', sm: '...', lg: '...' },
  },
  defaultVariants: { variant: 'default', size: 'default' },
})
```

### Icons
- Use `lucide-react` exclusively for icons: `import { Lock, Gift } from 'lucide-react'`
- Size via Tailwind: `className="h-4 w-4"`

---

## 9. Component Patterns

### Feature component structure

```tsx
'use client'

// 1. External imports (react, next, lucide, etc.)
import { useMemo } from 'react'
import { Lock } from 'lucide-react'

// 2. Internal alias imports (@/...)
import { useLanguage } from '@/contexts/language-context'
import { useGetRoadmaps } from '@/lib/query/roadmap.queries'
import { cn } from '@/lib/utils'

// 3. Local types
type MyComponentProps = {
  items: string[]
  isLoading?: boolean
  onSelect: (id: string) => void
}

// 4. Module-level constants (UPPER_SNAKE_CASE)
const FALLBACK_ICONS = ['🌱', '🌿', '🌳']

// 5. Sub-components (if small and only used here)
function ItemCard({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={cn('rounded-[18px] border border-[#e8eff2] bg-white p-4', className)}>
      {children}
    </div>
  )
}

// 6. Main component (named export)
export function MyComponent({ items, isLoading = false, onSelect }: MyComponentProps) {
  const { t } = useLanguage()
  // ...
}
```

### Loading states

```tsx
if (isLoading) {
  return <MyComponentSkeleton />
}
```

Keep skeleton components in separate files: `journey-dashboard-skeleton.tsx`

### Data testids

Always add `data-testid` to page roots and key interactive elements:

```tsx
<div data-testid="home-dashboard">
<button data-testid="home-add-goal-button">
<div data-testid={`journey-checkpoint-card-${checkpoint.day}`}>
```

See `DATA-TESTID-GUIDE.md` for conventions.

---

## 10. State Management

| State Type | Where |
|---|---|
| Server data (API) | TanStack Query (`useQuery`, `useMutation`) |
| Global UI / auth | React Context (`AuthProvider`, `LanguageContext`) |
| Local UI state | `useState` inside the component |
| Form state | `react-hook-form` + `zodResolver` |

**Rules:**
- Do NOT use `useState` for data that comes from an API — use React Query
- Do NOT create new Context providers unless the state is genuinely global (auth, language, theme)
- Prefer `useMemo` for derived/computed values from query data, never store derived data in separate `useState`

---

## 11. Models (Domain Types)

Put domain entity types in `models/`:

```ts
// models/profile.model.ts
export type AIProfile = {
  avatar: { avatar_id: string; bigfive_code: string } | null
  personality_insight: { ... }
}
```

DTO types specific to an API endpoint live in the same `.queries.ts` file that uses them.  
Cross-feature shared types go in `models/`.

---

## 12. Import Order

Prettier + ESLint enforce this. Keep imports in this order (no blank lines between groups unless Prettier adds them):

1. React / Next.js built-ins
2. Third-party packages
3. Internal `@/` aliases (components, lib, contexts, hooks, models)
4. Relative imports (if any)

```ts
import { useMemo, useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { Lock, Gift } from 'lucide-react'
import { useLanguage } from '@/contexts/language-context'
import { useGetRoadmaps } from '@/lib/query/roadmap.queries'
import { cn } from '@/lib/utils'
import type { FlatCheckpoint } from '@/lib/journey/types'
```

**Rules:**
- Always use `@/` path alias — never relative `../../` paths
- `import type` for type-only imports

---

## 13. TypeScript Rules

The project uses very strict TypeScript (`strict: true` + extras):
- `noImplicitAny: true`
- `noUnusedLocals: true`
- `noUnusedParameters: true`
- `exactOptionalPropertyTypes: true`
- `noUncheckedIndexedAccess: true`

```ts
// ✓ Always type generics
const res = await get<MyResponseType>('endpoint')

// ✓ Avoid 'any' — use 'unknown' if type is truly unknown
const data: unknown = await fetchSomething()

// ✓ Use 'as const' for literal arrays used as query keys
all: ['player-roadmaps'] as const

// ✓ Narrow before using noUncheckedIndexedAccess values
const first = sortedChapters[0] ?? null

// ✗ Don't use non-null assertion (!) unless you have enabled guard
// Use optional chaining and nullish coalescing instead
const title = chapter?.title ?? t('fallback.key')
```

---

## 14. Forms Pattern

```tsx
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'

const schema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
})

type FormValues = z.infer<typeof schema>

export function MyForm() {
  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { email: '', password: '' },
  })

  const onSubmit = (values: FormValues) => { ... }

  return (
    <form onSubmit={form.handleSubmit(onSubmit)}>
      ...
    </form>
  )
}
```

---

## 15. Auth & Protected Routes

- Middleware (`middleware.ts`) checks for session cookie on all non-public routes
- Protected page layouts wrap with `<AuthGuard>` component
- Use `useAuth()` from `@/app/providers/AuthProvider` to get user data in client components

```tsx
const { user } = useAuth()
const displayName = user?.fullName?.split(' ').pop() ?? 'Chang'
```

---

## 16. Formatting (Prettier config)

```
semi: false            ← No semicolons
singleQuote: true      ← Single quotes in JS/TS
jsxSingleQuote: false  ← Double quotes in JSX attributes
tabWidth: 2
trailingComma: 'es5'
printWidth: 80
```

Run `npm run format` before committing to auto-fix both Prettier + ESLint.

The project builds with npm (`Dockerfile` runs `npm ci` against `package-lock.json`).
Do not add a second lockfile — a stale one silently ships a different dependency
tree to production than the one that was reviewed.

---

## 17. DO Rules

- **DO** add `'use client'` only when the component uses hooks, event handlers, or browser APIs
- **DO** use `data-testid` on all page roots and interactive elements
- **DO** use `cn()` for all conditional className merging
- **DO** add translations to both `vi.ts` and `en.ts` simultaneously
- **DO** keep query keys in a factory object (`roadmapKeys`, `profileKeys`)
- **DO** invalidate relevant queries in `onSuccess` of mutations
- **DO** split page into `page.tsx` (Server) + `page.client.tsx` (Client)
- **DO** prefix feature component files with the feature name: `journey-hero.tsx`
- **DO** use `useMemo` for expensive derived computations in render
- **DO** handle loading state with dedicated skeleton components
- **DO** use `?? fallback` (nullish coalescing) instead of `|| fallback` for nullable values

---

## 18. DON'T Rules

- **DON'T** call `httpClient()` directly from components — put all HTTP logic in `lib/query/*.queries.ts`
- **DON'T** hardcode user-facing strings — always use `t('translation.key')`
- **DON'T** use relative imports (`../../`) — always use `@/` alias
- **DON'T** use `any` type — use `unknown` and narrow, or define proper types
- **DON'T** store API-fetched data in `useState` — use React Query
- **DON'T** create a new Context for feature-scoped state — use `useState` or React Query
- **DON'T** add `refetchOnWindowFocus: true` — project standard is `false`
- **DON'T** use `fetch()` directly for backend API calls — use `httpClient()` or `apiFetch()` from `lib/query/api`
- **DON'T** put business logic inside JSX — extract to named functions or `useMemo`
- **DON'T** use default exports for feature components — use named exports
- **DON'T** bypass TypeScript with `@ts-ignore` — fix the types properly
- **DON'T** import from shadcn internal paths — import from `@/components/ui/*`

---

## 19. Quick Examples

### New feature page

```
app/(features)/my-feature/
  page.tsx            ← Server Component
  page.client.tsx     ← Client Component

components/my-feature/
  my-feature-dashboard.tsx
  my-feature-skeleton.tsx
  my-feature-card.tsx

lib/query/
  my-feature.queries.ts   ← types + keys + HTTP + hooks
```

### New query hook

```ts
// lib/query/my-feature.queries.ts
'use client'

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { httpClient } from './api'

export interface MyFeatureItem { id: string; name: string }

export const myFeatureKeys = {
  all: ['my-feature'] as const,
  list: () => [...myFeatureKeys.all, 'list'] as const,
  detail: (id: string) => [...myFeatureKeys.all, 'detail', id] as const,
}

async function fetchMyFeatureList(): Promise<MyFeatureItem[]> {
  const { get } = httpClient()
  const res = await get<{ items: MyFeatureItem[] }>('my-service/items')
  return res.data.items
}

export function useGetMyFeatureList() {
  return useQuery({
    queryKey: myFeatureKeys.list(),
    queryFn: fetchMyFeatureList,
  })
}
```

### New component with i18n + conditional styles

```tsx
'use client'

import { cn } from '@/lib/utils'
import { useLanguage } from '@/contexts/language-context'

type StatusBadgeProps = {
  status: 'locked' | 'unlocked' | 'completed'
}

export function StatusBadge({ status }: StatusBadgeProps) {
  const { t } = useLanguage()

  return (
    <span
      className={cn(
        'rounded-full px-3 py-1 text-[12px] font-black',
        status === 'completed' && 'bg-[#dffaf0] text-[#0ca486]',
        status === 'unlocked' && 'bg-[#eef7ff] text-[#3b82c4]',
        status === 'locked' && 'bg-[#f0f4f7] text-[#9aabc3]',
      )}
    >
      {t(`status.${status}`)}
    </span>
  )
}
```
