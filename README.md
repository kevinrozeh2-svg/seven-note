# Seven Note

Workspace colaborativo **Offline-First** y cerebro compartido de conocimiento para **Estudio Seven** — combina editor de bloques ricos (TipTap), lienzo infinito (React Flow), bases de datos dinámicas, campañas de marketing, estudio de mercado Airbnb/ONEI, calendario operativo unificado, memoria semántica híbrida (**Cerebro Seven**) y servidor **MCP remoto** en Vercel + Supabase.

---

## Arquitectura y Módulos Principales

- **Editor de Documentos + Lienzo Espacial (Modo Documento, Lienzo y Dividido):**
  - Editor TipTap con tablas estilo hoja de cálculo y motor de fórmulas, bloques HTML interactivos sandboxed (`html-embed`), KaTeX, enlaces bidireccionales (`[[wikilinks]]`), **comentarios inline anclados a texto con `@menciones`**, e historial de versiones inmutable.
  - **Bases de datos dinámicas** (Tabla, Tablero Kanban, Lista, Cronograma, Calendario y Galería) con columnas personalizadas tipadas (`currency`, `percent`, `number`, `select`, `multi_select`, `checkbox`, `date`, `url`, `person`, `relation` a notas/campañas y `formula` con evaluador seguro + fila de totales).
- **Cerebro Seven (Memoria Semántica Unificada):**
  - Búsqueda unificada en `Ctrl+K` (0 ms local cross-module + modo **Cerebro** híbrido en `/api/semantic-search`).
  - Tabla `public.seven_knowledge_chunks` con **Postgres Full-Text Search + `pgvector` (768 dims, HNSW)** y RPC `hybrid_search_knowledge` (Reciprocal Rank Fusion). Soporta embeddings con Gemini o OpenAI y degradación elegante a Postgres FTS / búsqueda en vivo.
  - Indexa documentos, notas del lienzo, campañas de marketing, skills/contextos del Hub de Agentes y estudios Airbnb/ONEI.
- **Offline-First Unificado en IndexedDB (Dexie v9) + Resolución de Conflictos:**
  - Persistencia unificada en Dexie para notas, espacios, lienzo, notificaciones, historial, **campañas de marketing, Hub de Agentes, estudios Airbnb/ONEI, Bandeja de Ideas y Calendario Operativo**, con cola de sincronización offline y migración automática desde `localStorage`.
  - **Detección y resolución visual de conflictos Humano ↔ Bot / Equipo** (`DocumentConflictBanner`): nunca sobrescribe ediciones locales divergentes; permite comparar línea por línea y elegir *Conservar local*, *Aceptar remota* o *Fusionar ambas*.
- **Módulos de Negocio y Operación:**
  - **Campañas de Marketing** (estructura de 10 bloques para Estudio Seven y clientes).
  - **Estudio de Mercado Airbnb (Cuba · AirDNA) + ONEI TAMI TUR** con mapa interactivo y extracción automática oficial (`/api/onei-sync`).
  - **Calendario Operativo Unificado** que combina eventos del equipo, entregables/hitos de campañas, tareas con fecha de tablas y puente opcional con Google Calendar (`docs/google-apps-script-calendar-sync.gs`).
  - **Hub de Agentes** (Skills `SKILL.md` y Contextos compartidos) + **Servidor MCP remoto** (`/api/mcp`).
- **Multiplataforma:** Web PWA instalable + aplicación de escritorio con **Tauri v2** (`src-tauri/`).

---

## Variables de Entorno

Consulta [`.env.example`](file:///.env.example). Variables principales:

- **Frontend (`VITE_*`):** `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_VAPID_PUBLIC_KEY`.
- **Servidor Vercel (sin prefijo `VITE_`):** `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SEVEN_NOTE_MCP_API_KEY`.
- **Cerebro Seven (opcional en servidor):** `GEMINI_API_KEY` o `OPENAI_API_KEY` para activar vectores `pgvector` además de Postgres FTS.

---

## Base de Datos (Supabase)

Ejecuta [`src/supabase_schema.sql`](file:///src/supabase_schema.sql) en el SQL Editor de Supabase. Incluye:
- Control de acceso de 3 capas con Row Level Security (Admins, Trabajadores, Invitados por enlace seguro RPC).
- Tablas de notas, canvas, notificaciones, lecturas, versiones, campañas, agentes, Airbnb/ONEI, bandeja rápida (`seven_quick_inbox`), calendario (`seven_calendar_events`) y memoria semántica (`seven_knowledge_chunks` + `hybrid_search_knowledge`).

---

## Desarrollo y Verificación

```bash
npm install
npm run dev        # Servidor local Vite
npm run typecheck  # Verificación TypeScript
npm run lint       # Oxlint
npm run test       # Suite unitaria Vitest
npm run build      # Compilación de producción
```
