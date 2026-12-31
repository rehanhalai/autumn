# Feature 4: Frontend Spec (Interactive Concept Map)

**Source Design:** Stitch Project `Autumn` (`5387489903578391252`), screens:
1. `6. Concept Map` (`node_12819586510151459674`, `screens/06-concept-map/ConceptMap.html`)
2. `3. Summary Complete` (`node_4474355189086525110`, `screens/03-summary-done/SummaryDone.html`)
*(Shared left sidebar with `Total score` also updated across Screens `1`, `2`, and `4`.)*

## Architecture (Module-Based + Custom Hooks)
Organize the feature inside a self-contained module (e.g., `src/features/concept-map/`):
- `api/conceptMapApi.ts` — Wraps `GET /api/documents/{doc_id}/concept-map` returning `{ doc_id, nodes, edges }`.
- `hooks/useConceptMap.ts` — Manages view state (`loading` | `ready` | `empty` | `error`), `selectedNodeId`, connected neighbor lookup, and clear/reset.
- `components/`:
  - `ConceptMapHeader.tsx` — Top bar inside the workspace with **Back to summary** (`arrow_back`) and document title.
  - `ConceptMapCanvas.tsx` — Interactive radial SVG + HTML graph showing the `Main topic` center node (`is_center = true`), surrounding keyword nodes, and co-occurrence edges.
  - `ConceptDetailPanel.tsx` — Right detail panel showing the selected keyword title, clickable **Connected concepts** chips, **In this text** verbatim source sentences (up to 3), and **Read more on Wikipedia →** link.
  - `ConceptMapEmpty.tsx` — Clean empty state (`Too few concepts to map`) when `nodes` is empty (`< 3` valid keywords).

## Entry Point (Summary Complete Update)
At the bottom of Feature 1's right `SummaryPane` panel (stacked full-width buttons):
- **Primary button (`bg-primary text-on-primary`):** `hub` **View concept map**
- **Secondary button (`bg-surface-container-high border border-outline`):** `style` **Auto generate flash notes for important points**

## Layout & Visual Structure
- **Shared Left Sidebar (`260px` on `md+`):** Reuses the Autumn shell (`Autumn`, `Start new +`, `History` list, `Total score`, `Workspace / ⌘K` footer).
- **Main Split Workspace:**
  - **Header:** `arrow_back` (**Back to summary**) + document/concept map title.
  - **Left / Center Panel (Radial Graph):**
    - `1` center bubble (**Main topic**) positioned at the center (`50%, 50%`), slightly larger and highlighted.
    - Surrounding bubbles (**Connected concept**) arranged radially around the center.
    - Subtle connecting lines representing same-sentence co-occurrence (up to 10 edges per node).
  - **Right Panel (Concept Detail):**
    - Unselected hint (`Click any concept bubble on the map to inspect its connections and source sentences.`) + `Clear` action when a node is selected.
    - Default selection on load: center node (`Main topic`).
    - **Connected concepts:** Clickable chips to jump directly to neighbor bubbles.
    - **In this text:** Up to **3** verbatim source sentences from SQLite (`sentences`) ordered by score.
    - **Read more on Wikipedia →:** Plain external link (`https://en.wikipedia.org/wiki/Special:Search?search=<keyword>`, opens in a new tab).

## Motion & Transitions
Match Feature 2's calm, fast timing (~180 to 250 ms):
- **View switch (Summary ↔ Concept Map ↔ Quiz):** Soft fade + subtle vertical lift (`opacity: 0 → 1`, `translateY(8px → 0)`, ~`220ms ease-out`).
- **Node selection:** Selected bubble scales slightly and its connected edges brighten; non-neighbor bubbles softly dim (~`180ms`).
- **Detail panel swap:** Crossfade when switching the selected keyword (~`180ms`).
- **Reduced motion:** Disable slide/scale transitions when `prefers-reduced-motion: reduce` is active.

## UI States & Flows
1. **Entry:** User clicks primary **View concept map** button in `SummaryPane`.
2. **Loading (`loading`):** Calls `GET /api/documents/{doc_id}/concept-map`, shows clean skeleton inside the canvas and panel.
3. **Empty (`empty`):** When backend returns `nodes: []` (`< 3` valid keywords), show **Too few concepts to map** with a button back to Summary.
4. **Ready (`ready`):** Renders radial map with the center node pre-selected; clicking any bubble or neighbor chip updates the right panel instantly (zero extra API calls).
5. **Error (`error`):** Shows inline error alert with retry and **Back to summary** actions.
