---
name: seven-note-html-dashboards
description: Design system and anti-AI-slop craft rules for generating interactive HTML dashboards, tables, and charts inside Seven Note via embed_html_widget or ```html-embed blocks.
---

# Seven Note — Interactive HTML Dashboard & Table Craft Skill

Use this skill whenever you generate an interactive HTML dashboard, data table, report, calculator, or chart for Seven Note (`embed_html_widget` or ```` ```html-embed ````).

## 1. Aesthetic Direction: Minimalist Precision (Linear / Stripe / Seven Note)

Seven Note is a quiet, precision workspace. Every embedded HTML widget must feel like a **native part of the document**, never like a flashy third-party SaaS template or "AI-generated" mockup.

### Strictly Forbidden (Anti-AI-Slop Rules)
- **NO gradients** on backgrounds, cards, headers, or buttons (`linear-gradient`, `radial-gradient`).
- **NO glowing shadows or heavy drop shadows** (`box-shadow: 0 10px 30px rgba(...)` or colored glows). Use crisp `1px solid var(--sn-border)` hairlines instead.
- **NO inflated radii** (`16px`, `20px`, `24px`, `rounded-3xl`). Stick strictly to `6px` for controls/badges and `10px` for cards/containers.
- **NO rainbow KPI cards** (different bright background/border color per metric). Keep all cards neutral (`var(--sn-surface)`) and reserve color strictly for semantic deltas (green/red) and a single primary accent (`var(--sn-accent)`).
- **NO Unicode emojis as UI icons** (no 🚀, 📊, 🔥, 💡, ✅ inside headers, KPIs, or buttons). Use crisp `14px–16px` inline SVGs with `stroke="currentColor" stroke-width="1.6" fill="none"` or clean typography.
- **NO marketing hero banners**, centered titles, or decorative filler paragraphs inside a dashboard. Start immediately with data and controls.
- **NO hardcoded dark/light hex backgrounds** (`#0f172a`, `#111827`, `#ffffff`) on the page or cards. Always use the injected Seven Note CSS variables so the widget adapts automatically to both Light and Dark mode.

---

## 2. Semantic CSS Tokens (Automatically Injected by Seven Note)

Seven Note automatically injects these variables into every `html-embed` iframe (synced with the user's current Light/Dark theme):

| Token | Role |
| :--- | :--- |
| `var(--sn-bg)` | Main canvas background (`#1e1e1e` dark / `#ffffff` light) |
| `var(--sn-surface)` | Card / table header / control surface (`#181818` dark / `#f8f8f8` light) |
| `var(--sn-surface-2)` | Elevated / hover / active surface (`#252525` dark / `#f1f1f2` light) |
| `var(--sn-text)` | Primary text (`#dcddde` dark / `#2e3338` light) |
| `var(--sn-muted)` | Secondary labels, subtitles (`#8e8e8e` dark / `#5c6370` light) |
| `var(--sn-subtle)` | Tertiary metadata, placeholders (`#6b6b6b` dark / `#7b8290` light) |
| `var(--sn-border)` | Hairline dividers (`rgba(255,255,255,0.07)` dark / `rgba(0,0,0,0.08)` light) |
| `var(--sn-border-strong)` | Input/button/hover borders (`rgba(255,255,255,0.14)` dark / `rgba(0,0,0,0.15)` light) |
| `var(--sn-accent)` | Single brand accent (`#7c3aed`) |
| `var(--sn-accent-soft)` | Subtle accent tint (`rgba(124,58,237,0.14)`) |
| `var(--sn-success)` | Positive delta / healthy status (`#10b981`) |
| `var(--sn-warning)` | Warning / pending status (`#f59e0b`) |
| `var(--sn-danger)` | Negative delta / error status (`#ef4444`) |

---

## 3. Layout & Typography Rules

1. **Compact Single-Row Header**:
   - Left: Title (`15px–16px`, `font-weight: 600`, `letter-spacing: -0.01em`) + optional 1-line muted subtitle (`12px`, `var(--sn-muted)`).
   - Right: Segmented filter tabs, search input, or primary action button (`height: 30px`, `font-size: 12px`, `border-radius: 6px`).
2. **Tabular Numerals Everywhere**:
   - Apply `font-variant-numeric: tabular-nums;` to **every** KPI value, percentage, currency, date, and numeric table cell.
   - Right-align numeric columns in tables (`text-align: right`).
3. **KPI Strip (Flat & High-Signal)**:
   - Use a single bordered grid container (`display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 1px; background: var(--sn-border); border: 1px solid var(--sn-border); border-radius: 10px; overflow: hidden;`) where each cell has `background: var(--sn-surface); padding: 14px 16px;`.
   - Inside each cell:
     - Label: `11px`, `font-weight: 500`, `color: var(--sn-muted)`
     - Value: `22px–24px`, `font-weight: 600`, `letter-spacing: -0.02em`, `tabular-nums`
     - Delta: `11px`, `tabular-nums`, colored with `--sn-success` / `--sn-danger` / `--sn-muted`
4. **Interactive Tables**:
   - Include real, working client-side **search**, **status/category filter pills**, and **clickable column sorting** (`▲` / `▼`).
   - Header cells: `11px`, `text-transform: uppercase`, `letter-spacing: 0.04em`, `color: var(--sn-muted)`, `background: var(--sn-surface)`.
   - Body rows: `13px`, `padding: 9px 12px`, subtle hover (`background: var(--sn-surface-2)`).
   - Status badges: quiet tinted pill or `6px` colored dot + neutral text (never loud neon solid pills).
5. **Charts (Clean Inline SVG)**:
   - Prefer lightweight, zero-dependency inline SVG bar/line/sparkline charts with interactive hover tooltips.
   - Use `var(--sn-accent)` for the primary series, `var(--sn-border-strong)` for secondary/comparison series, and `var(--sn-border)` for subtle horizontal gridlines. No 3D effects, no pie charts with >4 slices.
6. **Self-Contained & Responsive**:
   - Keep padding clean (`18px 20px`) so the widget fits naturally inside a Seven Note document without excessive whitespace or horizontal overflow.

---

## 4. Reference Blueprint (Copy & Adapt)

```html
<div class="sn-dash">
  <header class="sn-head">
    <div>
      <h2 class="sn-title">Resumen de Operaciones</h2>
      <p class="sn-sub">Actualizado hoy · Q4</p>
    </div>
    <div class="sn-controls">
      <input id="q" class="sn-input" type="search" placeholder="Filtrar..." />
      <div class="sn-seg" role="tablist">
        <button class="sn-seg-btn active" data-filter="all">Todos</button>
        <button class="sn-seg-btn" data-filter="active">Activos</button>
        <button class="sn-seg-btn" data-filter="paused">Pausados</button>
      </div>
    </div>
  </header>

  <section class="sn-kpis">
    <div class="sn-kpi">
      <span class="sn-kpi-label">MRR Neto</span>
      <strong class="sn-kpi-val">$48,290</strong>
      <span class="sn-kpi-delta pos">+12.4% vs mes ant.</span>
    </div>
    <div class="sn-kpi">
      <span class="sn-kpi-label">Conversión</span>
      <strong class="sn-kpi-val">4.62%</strong>
      <span class="sn-kpi-delta pos">+0.4pp</span>
    </div>
    <div class="sn-kpi">
      <span class="sn-kpi-label">Churn</span>
      <strong class="sn-kpi-val">1.18%</strong>
      <span class="sn-kpi-delta neg">+0.2pp</span>
    </div>
  </section>

  <div class="sn-table-wrap">
    <table>
      <thead>
        <tr>
          <th data-sort="name">Proyecto</th>
          <th data-sort="status">Estado</th>
          <th data-sort="value" class="num">Ingresos</th>
        </tr>
      </thead>
      <tbody id="rows"></tbody>
    </table>
  </div>
</div>

<style>
  .sn-dash { padding: 18px 20px; display: flex; flex-direction: column; gap: 16px; }
  .sn-head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; }
  .sn-title { margin: 0; font-size: 15px; font-weight: 600; letter-spacing: -0.01em; }
  .sn-sub { margin: 2px 0 0; font-size: 12px; color: var(--sn-muted); }
  .sn-controls { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
  .sn-input {
    height: 30px; padding: 0 10px; font-size: 12px; border-radius: 6px;
    border: 1px solid var(--sn-border-strong); background: var(--sn-surface); color: var(--sn-text);
    outline: none; width: 170px;
  }
  .sn-input:focus { border-color: var(--sn-accent); }
  .sn-seg {
    display: inline-flex; padding: 2px; border-radius: 6px;
    background: var(--sn-surface); border: 1px solid var(--sn-border);
  }
  .sn-seg-btn {
    height: 24px; padding: 0 10px; font-size: 11px; font-weight: 500; border: none;
    border-radius: 4px; background: transparent; color: var(--sn-muted); cursor: pointer;
  }
  .sn-seg-btn.active { background: var(--sn-surface-2); color: var(--sn-text); }
  .sn-kpis {
    display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
    gap: 1px; background: var(--sn-border); border: 1px solid var(--sn-border);
    border-radius: 10px; overflow: hidden;
  }
  .sn-kpi { background: var(--sn-surface); padding: 14px 16px; display: flex; flex-direction: column; gap: 4px; }
  .sn-kpi-label { font-size: 11px; font-weight: 500; color: var(--sn-muted); }
  .sn-kpi-val { font-size: 22px; font-weight: 600; letter-spacing: -0.02em; font-variant-numeric: tabular-nums; }
  .sn-kpi-delta { font-size: 11px; font-variant-numeric: tabular-nums; }
  .sn-kpi-delta.pos { color: var(--sn-success); }
  .sn-kpi-delta.neg { color: var(--sn-danger); }
  .sn-table-wrap { border: 1px solid var(--sn-border); border-radius: 10px; overflow-x: auto; }
  table { width: 100%; border-collapse: collapse; font-size: 13px; }
  th {
    font-size: 11px; font-weight: 500; text-transform: uppercase; letter-spacing: 0.04em;
    color: var(--sn-muted); background: var(--sn-surface); padding: 9px 12px;
    border-bottom: 1px solid var(--sn-border); cursor: pointer; user-select: none; text-align: left;
  }
  td { padding: 9px 12px; border-bottom: 1px solid var(--sn-border); }
  tbody tr:last-child td { border-bottom: none; }
  tbody tr:hover { background: var(--sn-surface-2); }
  .num { text-align: right; font-variant-numeric: tabular-nums; }
  .dot { display: inline-block; width: 6px; height: 6px; border-radius: 50%; margin-right: 6px; vertical-align: middle; }
</style>
```
