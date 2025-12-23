# Replit.md

## Overview

This is a full-stack dataset management and optimization application. Users can upload datasets (CSV, Excel, JSON), analyze field types, configure display fields, and run optimization algorithms on their data. The application features a React frontend with a modern UI component library and an Express backend connected to PostgreSQL for data persistence.

## User Preferences

Preferred communication style: Simple, everyday language.

## System Architecture

### Frontend Architecture
- **Framework**: React 18 with TypeScript
- **Routing**: Wouter for lightweight client-side routing
- **State Management**: TanStack React Query for server state management and caching
- **Styling**: Tailwind CSS with custom theme configuration and CSS variables for theming
- **UI Components**: shadcn/ui component library built on Radix UI primitives
- **Animations**: Framer Motion for smooth transitions
- **Build Tool**: Vite with HMR support

The frontend follows a pages-based structure with shared components. Custom hooks in `client/src/hooks/` abstract API interactions using React Query mutations and queries.

### Backend Architecture
- **Framework**: Express.js with TypeScript
- **Database ORM**: Drizzle ORM with PostgreSQL dialect
- **API Design**: RESTful endpoints defined in `server/routes.ts` with Zod validation
- **Shared Types**: Route definitions and schemas in `shared/` directory enable type-safe API contracts between frontend and backend

The storage layer (`server/storage.ts`) implements a `DatabaseStorage` class that handles all database operations including dataset CRUD, field analysis, and optimization queries.

### Optimization Features
- **Standard Optimization**: Find optimal records maximizing a numeric goal field, with optional constraints (group balance) and deduplication
- **Category Comparison**: Compare optimization results across different values of a categorical field (e.g., find which country produces the best team). Returns top 5 ranked categories with expandable lineups.
- **Constraints**: Support for team balance (require specific counts from each category), dedupe keys (prevent duplicate records), and filters

### Data Model
- **datasets**: Core entity storing uploaded datasets with name and description
- **records**: Individual data records belonging to datasets, stored as JSONB for flexible schema
- **fieldAnalysis**: Extracted field metadata (data types, unique values, min/max for numeric fields)
- **displayFields**: User-configured field display preferences per dataset

### Build System
- Development: Vite dev server with HMR proxied through Express
- Production: Custom build script using esbuild for server bundling and Vite for client, outputs to `dist/`

## External Dependencies

### Database
- **PostgreSQL**: Primary data store, connection via `DATABASE_URL` environment variable
- **Drizzle ORM**: Database migrations stored in `migrations/` directory, schema push via `npm run db:push`

### Key NPM Packages
- **drizzle-orm / drizzle-zod**: ORM and schema validation integration
- **connect-pg-simple**: PostgreSQL session storage (if sessions are added)
- **papaparse / xlsx**: CSV and Excel file parsing on the client
- **zod**: Schema validation for API inputs/outputs

### Development Tools
- **Replit Plugins**: `@replit/vite-plugin-runtime-error-modal`, `@replit/vite-plugin-cartographer`, `@replit/vite-plugin-dev-banner` for enhanced development experience on Replit