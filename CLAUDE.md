# CLAUDE.md — Coding Rules for Learnly Frontend

> Rules derived strictly from the existing codebase. Do not invent conventions not seen here.

---

## 1. Project Overview

**App:** Learnly — elearning platform  
**Stack:** Next.js 15 (App Router) · React 19 · TypeScript 5 (strict) · TanStack Query v5 · Axios · Tailwind CSS 3 · shadcn/ui (Radix) · Zustand · Zod · react-hook-form · Sonner (toasts)  
**Auth:** JWT (accessToken in Zustand) -> httpOnly cookie (`auth_token`) -> auto-refresh interceptor  
**API:** All calls route through the `api` Axios instance from `@/lib/axios`

---

## 2. Directory Structure

```
src/
  app/
    (protected)/       # Protected pages (auth required)
    (public)/          # Public pages (no auth)
    admin/             # Admin panel pages
    lms/               # LMS / learning player pages
    login/             # Login page
    register/          # Register page
    api/               # Next.js Route Handlers
    layout.tsx         # Root layout (Server Component)
    globals.css        # Global styles
  components/
    ui/                # Base shadcn/ui primitives (button, card, dialog...)
    auth/              # Auth-specific components (auth-initializer, guards)
    features/          # Feature components grouped by domain
      courses/         # Feature: course browsing / detail
      profile/         # Feature: user profile
      reports/         # Feature: reporting
      subscription/    # Feature: subscription management
    layout/            # Shell components (header, sidebar, nav, avatar)
    providers/         # App-level providers (query-provider, notification-provider)
  hooks/
    queries/           # ALL React Query hooks (use-*.ts)
    useDebounce.ts     # Utility hooks (use-*.ts)
    usePermission.ts
    useWebSocket.ts
  lib/
    axios.ts           # Axios instance + interceptors (source of truth for HTTP)
    services/          # HTTP layer -- plain async functions (*.service.ts)
    utils.ts           # cn(), generateSlug(), extractIdFromSlug()
  schemas/             # Zod validation schemas (*.schema.ts)
  store/               # Zustand global stores (use*.ts)
    useAuthStore.ts
    useNotificationStore.ts
    useSidebarStore.ts
  types/               # TypeScript type definitions (*.ts)
```

---

## 3. File & Naming Conventions

### Files
- **kebab-case** for all filenames: `edit-profile-dialog.tsx`, `use-learning.ts`
- Feature components prefixed with feature name: `profile-avatar.tsx`, `course-card.tsx`
- Service files end in `.service.ts`: `auth.service.ts`, `course.service.ts`
- Query hook files start with `use-`: `use-learning.ts`, `use-instructor.ts`
- Schema files end in `.schema.ts`: `instructor.schema.ts`
- Zustand store files start with `use` (PascalCase noun): `useAuthStore.ts`
- Type files are flat kebab-case: `course.ts`, `learning.ts`, `auth-rbac.ts`

### Exports / Identifiers
- **Type vs Interface:** Use `type` for unions/primitives, `interface` for object shapes -- both patterns exist, be consistent within a file

### Components
- Named exports (not default) for feature components: `export function CourseCard(...)`
- Default export only for Next.js page files: `export default function Page()`
- Props type defined as `type ComponentNameProps = {...}` immediately before the component

---

## 4. Page Architecture -- Server / Client Split

Every page follows a two-file pattern:

```
src/app/(protected)/my-profile/
  page.tsx          <- Server Component (default, no `use client`)
  page.client.tsx   <- Client Component (`use client` at top)
```

```tsx
// page.tsx -- Server Component
import PageClient from "./page.client"

export default function Page() {
  return (
    <div data-testid="my-profile-page-root">
      <PageClient />
    </div>
  )
}
```

```tsx
// page.client.tsx -- Client Component
"use client"
import { MyProfileDashboard } from "@/components/features/profile/my-profile-dashboard"

export default function PageClient() {
  return <MyProfileDashboard />
}
```

**Rules:**
- `"use client"` goes at the very top of the file -- before any imports
- Never add `"use client"` to a file that doesn't need browser APIs or hooks
- Keep Server Components lean -- they wire up providers and render the client shell
- Layouts are Server Components; they handle route grouping and layout shells

---

## 5. API Call Pattern

All HTTP calls use the `api` Axios instance from `@/lib/axios`. Never use raw `fetch` or a new `axios` instance directly in components.

The pattern is a **two-layer** separation:
1. **`lib/services/*.service.ts`** -- plain async functions wrapping `api` calls
2. **`hooks/queries/use-*.ts`** -- React Query hooks wrapping the service functions

### Structure of a service file

```ts
// src/lib/services/learning.service.ts
import { api } from "@/lib/axios"
import type { Syllabus } from "@/types/learning"

export async function getSyllabus(courseId: number | string): Promise<Syllabus> {
  const { data } = await api.get<Syllabus>(`/v1/courses/${courseId}/syllabus`)
  return data
}

export async function completeContent(contentId: number | string): Promise<void> {
  await api.post(`/v1/contents/${contentId}/complete`)
}
```

### Structure of a query hooks file

```ts
// src/hooks/queries/use-learning.ts
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query"
import { getSyllabus, completeContent } from "@/lib/services/learning.service"

// -- Query Keys --
export const learningKeys = {
  all: ["learning"] as const,
  syllabus: (courseId: number | string) => ["syllabus", courseId] as const,
  content: (contentId: number | string) => ["content", contentId] as const,
}

// -- React Query Hooks --
export function useSyllabus(courseId: number | string, enabled = true) {
  return useQuery({
    queryKey: learningKeys.syllabus(courseId),
    queryFn: () => getSyllabus(courseId),
    enabled: !!courseId && enabled,
  })
}

export function useCompleteContent(courseId: number | string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (contentId: number | string) => completeContent(contentId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: learningKeys.syllabus(courseId) })
    },
  })
}
```

### `api` (Axios instance) usage

```ts
// GET
const { data } = await api.get<ResponseType>("/v1/endpoint")
return data

// POST
const { data } = await api.post<ResponseType>("/v1/endpoint", payload)
return data

// PATCH
await api.patch("/v1/endpoint", payload)

// DELETE
await api.delete("/v1/endpoint")
```

**Rules:**
- URL path MUST start with `/` -- `"/v1/courses/123"` is correct
- Always type the generic parameter: `api.get<MyResponseType>(...)`
- Keep service functions (`getSyllabus`) separate from hooks (`useSyllabus`)
- `enabled: !!id && enabled` guard when query depends on a nullable param
- Invalidate cache in `onSuccess` after mutations
- Do NOT import `api` directly in components -- always go through a service function

---

## 6. React Query Configuration

Defaults from `src/components/providers/query-provider.tsx`:
- `staleTime`: 1 minute
- `refetchOnWindowFocus`: false

Overrides allowed in individual hooks when there is a specific reason (e.g., `staleTime: 5 * 60 * 1000` for rarely-changing data like categories).

Do not set `refetchOnWindowFocus: true` -- project standard is `false`.

---

## 7. Global State Management (Zustand)

Global client state lives in `src/store/`. Each store is a Zustand slice.

```ts
// In a React component:
import { useAuthStore } from "@/store/useAuthStore"
const { user, hasRole, hasPermission } = useAuthStore()

// Outside React (e.g., Axios interceptor, server action):
const token = useAuthStore.getState().accessToken
```

**Rules:**
- Use `useAuthStore` for user identity, roles, permissions, and token
- Use `useSidebarStore` for sidebar open/close state
- Use `useNotificationStore` for notification badge state
- Do NOT create new Zustand stores for feature-scoped state -- use `useState` or React Query

---

## 8. Styling Rules

### Tailwind
- Use `cn()` from `@/lib/utils` for conditional class merging (wraps `clsx` + `tailwind-merge`)
- Use arbitrary values when design requires exact pixel values: `text-[28px]`, `rounded-[22px]`
- Use hex colors directly in arbitrary values when token does not exist: `text-[#062b63]`, `bg-[#52bfae]`
- Responsive prefix order: mobile-first, then `sm:`, `lg:`, `xl:`

```tsx
<div className={cn(
  "flex h-12 w-12 items-center justify-center rounded-full border-2",
  isCurrent
    ? "border-[#52bfae] shadow-[0_0_0_4px_rgba(82,191,174,0.15)]"
    : isActive
      ? "border-[#52bfae]/50"
      : "border-[#e8eff2] opacity-40 grayscale",
)}>
```

### shadcn/ui + CVA
- Extend primitives from `components/ui/` -- don't re-implement Radix primitives
- New variants use `cva()` with `VariantProps`:

```tsx
const buttonVariants = cva("base-classes", {
  variants: {
    variant: { default: "...", destructive: "..." },
    size: { default: "...", sm: "...", lg: "..." },
  },
  defaultVariants: { variant: "default", size: "default" },
})
```

### Icons
- Use `lucide-react` exclusively for icons: `import { Lock, LayoutDashboard } from "lucide-react"`
- Size via Tailwind: `className="h-4 w-4"`

---

## 9. Component Patterns

### Feature component structure

```tsx
"use client"

// 1. External imports (react, next, lucide, etc.)
import { useMemo, useState } from "react"
import { Lock } from "lucide-react"

// 2. Internal alias imports (@/...)
import { useAuthStore } from "@/store/useAuthStore"
import { useSyllabus } from "@/hooks/queries/use-learning"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"

// 3. Local types
type CourseCardProps = {
  courseId: number
  isEnrolled?: boolean
  onSelect: (id: number) => void
}

// 4. Module-level constants (UPPER_SNAKE_CASE)
const FALLBACK_THUMBNAIL = "/images/course-placeholder.png"

// 5. Sub-components (if small and only used here)
function PriceBadge({ price }: { price: number }) {
  return (
    <span className={cn("rounded-full px-3 py-1 text-[12px] font-bold", "bg-[#eef7ff] text-[#3b82c4]")}>
      {price.toLocaleString("vi-VN")}d
    </span>
  )
}

// 6. Main component (named export)
export function CourseCard({ courseId, isEnrolled = false, onSelect }: CourseCardProps) {
  const { user } = useAuthStore()
  // ...
}
```

### Loading states

```tsx
if (isLoading) {
  return <CourseCardSkeleton />
}
```

Keep skeleton components in separate files: `course-card-skeleton.tsx`

### Data testids

Always add `data-testid` to page roots and key interactive elements:

```tsx
<div data-testid="my-profile-dashboard">
<button data-testid="edit-profile-button">
<div data-testid={`course-card-${course.id}`}>
```

---

## 10. State Management

| State Type | Where |
|---|---|
| Server data (API) | TanStack Query (`useQuery`, `useMutation`) |
| Global auth / user | Zustand (`useAuthStore`) |
| Global UI (sidebar, notifications) | Zustand (`useSidebarStore`, `useNotificationStore`) |
| Local UI state | `useState` inside the component |
| Form state | `react-hook-form` + `zodResolver` |

**Rules:**
- Do NOT use `useState` for data that comes from an API -- use React Query
- Do NOT create new Zustand stores unless the state is genuinely global (auth, sidebar, notifications)
- Prefer `useMemo` for derived/computed values from query data, never store derived data in separate `useState`
- Do NOT use React Context for new state -- use Zustand (global) or React Query (server)

---

## 11. Domain Types

Put domain entity types in `src/types/`:

```ts
// src/types/course.ts
export interface Course {
  id: number
  title: string
  slug: string
  thumbnail: string | null
  price: number
  status: "DRAFT" | "PUBLISHED" | "ARCHIVED"
}

export interface PageResponse<T> {
  content: T[]
  totalElements: number
  totalPages: number
  number: number
  size: number
}
```

DTO types specific to a single service call can live in the same `.service.ts` file that uses them.  
Cross-feature shared types go in `src/types/`.  
The `User` entity type lives in `src/store/useAuthStore.ts` as `export interface User { ... }` and is imported from there.

---

## 12. Import Order

Prettier + ESLint enforce this. Keep imports in this order (no blank lines between groups unless Prettier adds them):

1. React / Next.js built-ins
2. Third-party packages
3. Internal `@/` aliases (components, lib, hooks, store, types, schemas)
4. Relative imports (if any)

```ts
import { useMemo, useState } from "react"
import Image from "next/image"
import Link from "next/link"
import { Lock, ShieldCheck } from "lucide-react"
import { useAuthStore } from "@/store/useAuthStore"
import { useSyllabus } from "@/hooks/queries/use-learning"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import type { Course } from "@/types/course"
```

**Rules:**
- Always use `@/` path alias -- never relative `../../` paths
- `import type` for type-only imports

---

## 13. TypeScript Rules

The project uses strict TypeScript (`"strict": true` in tsconfig.json):

```ts
// Correct: Always type generics
const { data } = await api.get<Course>("/v1/courses/1")

// Correct: Avoid `any` -- use `unknown` if type is truly unknown
const handleError = (error: unknown) => { ... }

// Correct: Use `as const` for literal arrays used as query keys
syllabus: (courseId: number | string) => ["syllabus", courseId] as const

// Correct: Narrow before using potentially undefined values
const firstName = user?.firstName ?? "Nguoi dung"

// Correct: Optional chaining + nullish coalescing
const displayName = user?.firstName ?? user?.username ?? "N/A"

// Wrong: Non-null assertion without a guard
// Wrong: @ts-ignore or @ts-expect-error
```

---

## 14. Forms Pattern

Zod schemas live in `src/schemas/`. Forms use `react-hook-form` + `zodResolver`.

```ts
// src/schemas/profile.schema.ts
import { z } from "zod"

export const editProfileSchema = z.object({
  firstName: z.string().min(1, "Ten khong duoc de trong"),
  lastName: z.string().min(1, "Ho khong duoc de trong"),
  dob: z.string().optional(),
})

export type EditProfileFormValues = z.infer<typeof editProfileSchema>
```

```tsx
// In the form component
"use client"

import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { editProfileSchema, type EditProfileFormValues } from "@/schemas/profile.schema"

export function EditProfileDialog() {
  const form = useForm<EditProfileFormValues>({
    resolver: zodResolver(editProfileSchema),
    defaultValues: { firstName: "", lastName: "" },
  })

  const onSubmit = (values: EditProfileFormValues) => { ... }

  return (
    <form onSubmit={form.handleSubmit(onSubmit)}>
      ...
    </form>
  )
}
```

---

## 15. Auth & Protected Routes

- The `api` Axios instance auto-refreshes the token on 401 via the interceptor in `lib/axios.ts`
- On refresh failure, `useAuthStore.getState().clearAuth()` is called and the user is redirected to `/login`
- Read user data and check permissions in client components via `useAuthStore`:

```tsx
const { user, hasRole, hasPermission } = useAuthStore()

const displayName = user
  ? `${user.firstName ?? ""} ${user.lastName ?? ""}`.trim() || user.username
  : "Nguoi dung"

// Role / permission checks
if (hasRole("INSTRUCTOR")) { ... }
if (hasPermission("MANAGE_COURSES")) { ... }
```

- Protected routes are grouped under `src/app/(protected)/`
- The `AuthInitializer` component (rendered in root layout) hydrates the store from the cookie on mount

---

## 16. Formatting

Based on the existing codebase convention:

```
semi: true             <- Semicolons used
singleQuote: false     <- Double quotes in JS/TS
jsxSingleQuote: false  <- Double quotes in JSX attributes
tabWidth: 2
trailingComma: "es5"
printWidth: 80
```

The project builds with npm (`Dockerfile` runs `npm ci` against `package-lock.json`).
Do not add a second lockfile.

---

## 17. DO Rules

- **DO** add `"use client"` only when the component uses hooks, event handlers, or browser APIs
- **DO** use `data-testid` on all page roots and key interactive elements
- **DO** use `cn()` for all conditional className merging
- **DO** keep query key arrays in a factory object (`learningKeys`, `courseKeys`)
- **DO** invalidate relevant queries in `onSuccess` of mutations
- **DO** split page into `page.tsx` (Server) + `page.client.tsx` (Client)
- **DO** prefix feature component files with the feature name: `profile-edit-dialog.tsx`
- **DO** use `useMemo` for expensive derived computations in render
- **DO** handle loading state with dedicated skeleton components
- **DO** use `?? fallback` (nullish coalescing) instead of `|| fallback` for nullable values
- **DO** put Zod schemas in `src/schemas/` and import them into form components
- **DO** use `useAuthStore` (Zustand) for reading user identity

---

## 18. DON'T Rules

- **DON'T** call `api` directly from components -- put all HTTP logic in `lib/services/*.service.ts`
- **DON'T** use relative imports (`../../`) -- always use `@/` alias
- **DON'T** use `any` type -- use `unknown` and narrow, or define proper types
- **DON'T** store API-fetched data in `useState` -- use React Query
- **DON'T** create new Zustand stores for feature-scoped state -- use `useState` or React Query
- **DON'T** add `refetchOnWindowFocus: true` -- project standard is `false`
- **DON'T** use raw `fetch()` for backend API calls -- use the `api` Axios instance via a service
- **DON'T** put business logic inside JSX -- extract to named functions or `useMemo`
- **DON'T** use default exports for feature components -- use named exports
- **DON'T** bypass TypeScript with `@ts-ignore` -- fix the types properly
- **DON'T** import from shadcn internal paths -- import from `@/components/ui/*`
- **DON'T** create React Context providers for new state -- use Zustand (global) or React Query (server)

---

## 19. Quick Examples

### New feature page

```
src/app/(protected)/my-feature/
  page.tsx              <- Server Component
  page.client.tsx       <- Client Component

src/components/features/my-feature/
  my-feature-dashboard.tsx
  my-feature-skeleton.tsx
  my-feature-card.tsx

src/lib/services/
  my-feature.service.ts   <- plain async functions using api

src/hooks/queries/
  use-my-feature.ts       <- React Query hooks + query keys

src/types/
  my-feature.ts           <- domain types (if shared across features)

src/schemas/
  my-feature.schema.ts    <- Zod schemas (if forms exist)
```

### New service file

```ts
// src/lib/services/my-feature.service.ts
import { api } from "@/lib/axios";
import type { MyFeatureItem } from "@/types/my-feature";

export async function getMyFeatureList(): Promise<MyFeatureItem[]> {
  const { data } = await api.get<MyFeatureItem[]>("/v1/my-feature");
  return data;
}

export async function createMyFeature(
  payload: Omit<MyFeatureItem, "id">
): Promise<MyFeatureItem> {
  const { data } = await api.post<MyFeatureItem>("/v1/my-feature", payload);
  return data;
}
```

### New query hook

```ts
// src/hooks/queries/use-my-feature.ts
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { getMyFeatureList, createMyFeature } from "@/lib/services/my-feature.service";
import type { MyFeatureItem } from "@/types/my-feature";

export const myFeatureKeys = {
  all: ["my-feature"] as const,
  list: () => [...myFeatureKeys.all, "list"] as const,
  detail: (id: number) => [...myFeatureKeys.all, "detail", id] as const,
};

export function useMyFeatureList() {
  return useQuery({
    queryKey: myFeatureKeys.list(),
    queryFn: getMyFeatureList,
  });
}

export function useCreateMyFeature() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: Omit<MyFeatureItem, "id">) => createMyFeature(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: myFeatureKeys.all });
    },
  });
}
```

### New component with conditional styles

```tsx
"use client"

import { cn } from "@/lib/utils";
import { useAuthStore } from "@/store/useAuthStore";

type StatusBadgeProps = {
  status: "active" | "inactive" | "pending"
}

export function StatusBadge({ status }: StatusBadgeProps) {
  return (
    <span
      className={cn(
        "rounded-full px-3 py-1 text-[12px] font-bold",
        status === "active" && "bg-[#dffaf0] text-[#0ca486]",
        status === "pending" && "bg-[#eef7ff] text-[#3b82c4]",
        status === "inactive" && "bg-[#f0f4f7] text-[#9aabc3]",
      )}
    >
      {status}
    </span>
  );
}
```
