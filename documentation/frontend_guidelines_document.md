# Frontend Guideline Document

This document describes the architecture, design principles, and technologies for the frontend of the Digital Invitation SaaS. It is written in everyday language so anyone on the team can understand how our frontend is set up and why.

## 1. Frontend Architecture

### Overall Structure
- We use **React** with **TypeScript** to build a standalone frontend application. Those two give us a flexible, type-safe environment for writing UI code.
- Our component library is **Shadcn UI**, which sits on top of **Radix UI** primitives and **Tailwind CSS**. This gives us ready-made, accessible components styled with utility classes.
- We manage data fetching and caching with **React Query** (a.k.a. TanStack Query) and use **React Context** for app-wide state like theme and authentication status.

### Scalability, Maintainability, Performance
- **Component-based**: We break the UI into isolated, reusable pieces (buttons, forms, cards). This makes it easy to grow and refactor.
- **TypeScript everywhere**: Types flow from our data-fetching layer through props into components, catching errors early.
- **Utility-first styling**: Tailwind CSS ensures we only ship the classes we use, keeping CSS bundles small.
- **Lazy loading**: We split code at page and component boundaries so users download only what they need.

## 2. Design Principles

### Key Principles
1. **Usability**: Interfaces need to be clear and intuitive. Buttons have consistent styling and labels. Forms guide users step by step.
2. **Accessibility**: We use Radix UI’s accessible primitives and follow WCAG guidelines (semantic HTML, proper ARIA attributes, keyboard support).
3. **Responsiveness**: Layouts adapt gracefully from small phones to large desktops. We use Tailwind’s responsive utilities (`sm:`, `md:`, `lg:`) to adjust styles across breakpoints.
4. **Consistency**: Every screen feels part of the same product—same colors, spacing, typography, and component behavior.

### Applying Principles
- All form inputs include labels and focus outlines.
- Navigation and interactive elements respond to hover, focus, and press states.
- We test layouts on multiple screen sizes regularly.

## 3. Styling and Theming

### Styling Approach
- **Tailwind CSS** for utility-first styling. We avoid large custom CSS files—most styles live inline as class names.
- We follow a lightweight **BEM-inspired convention** for any custom CSS in `*.css` files (e.g., `.modal--open`, `.alert__icon`).
- **Pre-processor**: No Sass—Tailwind covers nested and responsive patterns out of the box.

### Theming
- We support **light**, **dark**, and **system** themes. Theme choice is stored in Context and localStorage.
- Tailwind’s `dark:` modifier toggles dark-mode styles. We also expose CSS variables (`--color-primary`, `--color-bg`) for custom components.

### Visual Style
- Style: **Modern flat design** with subtle shadows (material-inspired but minimal). We avoid heavy glassmorphism to keep performance high and visuals clean.

### Color Palette
Primary / Accent Colors:
- Primary: #4F46E5 (Indigo-600)
- Secondary: #10B981 (Emerald-500)
- Accent: #F59E0B (Amber-500)

Text & Background:
- Light mode:
  - Background: #FFFFFF
  - Surface (cards, modals): #F9FAFB
  - Text primary: #111827
  - Text secondary: #6B7280
- Dark mode:
  - Background: #1F2937
  - Surface: #374151
  - Text primary: #F3F4F6
  - Text secondary: #9CA3AF

### Typography
- Font family: **Inter**, a clean, modern sans-serif loaded via Google Fonts or self-hosted.
- Heading scale: 2rem (H1), 1.5rem (H2), 1.25rem (H3);
  Body: 1rem; small text: 0.875rem.

## 4. Component Structure

### Organization
```
/src
  /components   # Reusable UI pieces (buttons, inputs, cards)
  /layout       # Page-level wrappers (Header, Footer, DashboardLayout)
  /features     # Domain-specific groups (auth, invitations, payments)
    /Auth
    /Invitations
    /Payments
  /hooks        # Custom React hooks
  /contexts     # React Context providers (Theme, Auth)
  /utils        # Helpers and constants
```

### Reusability & Maintenance
- Each `.tsx` component file exports a single component plus its props type.
- Shared bits (colors, spacing, variant logic) live in `/utils` or `/components/ui`.
- Feature folders group related components, hooks, and context in one place.

## 5. State Management

### Approach
- **React Query** for server data: handles fetching, caching, background updates, and retries.
- **React Context** for UI state: theme, auth status (user object), and modal visibility.
- Local component state (via `useState`) for form inputs and immediate UI feedback.

### Data Flow
- On page load, queries fetch data (e.g., `/api/invitations`) with `useQuery` and cache it.
- Mutations (`useMutation`) handle creating or updating data, automatically invalidating relevant queries.
- AuthContext wraps the app, providing `user`, `signIn()`, `signOut()` methods.

## 6. Routing and Navigation

### Library
- We use **React Router v6** in a Create React App setup or **Next.js App Router** if using Next.js.

### Structure
- Public routes: `/login`, `/signup`, `/invitations/:id` (public invitation)
- Protected routes (requires auth): `/dashboard`, `/dashboard/invitations`, `/dashboard/payments`

### Navigation Flow
1. Visitor lands on `/` and can view marketing or public invitations.
2. To manage invitations, they go to `/login` or `/signup`.
3. After login, they see `/dashboard` with sidebar navigation.
4. Clicking sidebar links renders nested routes by feature.

## 7. Performance Optimization

- **Code splitting**: Dynamically import large modules and route pages to reduce initial bundle size.
- **Lazy loading images**: Use the `loading="lazy"` attribute or Next.js `<Image>` component.
- **Prefetching**: Preload data for links users hover over (via React Query’s `prefetchQuery`).
- **Minimized CSS**: Tailwind builds a minimal stylesheet containing only used classes.
- **Browser caching**: Set long cache headers on static assets (fonts, icons).

## 8. Testing and Quality Assurance

### Unit & Integration
- **Jest** + **React Testing Library** for components and hooks: ensure UI behaves with different props and states.
- Test critical components (Forms, Buttons, Modal flows).

### End-to-End
- **Cypress**: Script user flows—signup, create invitation, view public invitation, payment flow.

### Linting & Formatting
- **ESLint** with a React/TypeScript config and **Prettier** for consistent code style.
- Run lint and tests in CI on every pull request.

## 9. Conclusion and Overall Frontend Summary

We’ve built a modern, type-safe React frontend using Tailwind and Shadcn UI. Our component structure and state management strategies make the code easy to scale and maintain. By following these guidelines—consistent design principles, clear folder structure, performance tactics, and solid testing—we ensure a stable, user-friendly application that aligns with our Digital Invitation SaaS goals. This setup not only delivers a polished experience for end users but also streamlines developer onboarding and iteration as the product grows.