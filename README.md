# Database Views

A plugin for [Obsidian](https://obsidian.md) that brings Notion-style databases to your vault. Create structured views of your data with kanban boards, tables, lists, and galleries — all stored in simple `.dbview` files.

## What it does

Right-click any folder in the file explorer and select **Add Database** to get started. Your database lives in a single file and supports four view types you can switch between anytime.

**Table** is a spreadsheet-like grid where you can sort, reorder columns by dragging, edit cells inline, and select multiple rows for bulk edits. **Kanban** groups your records into draggable columns based on any select property. **List** shows a compact grouped view with collapsible sections. **Gallery** displays cards with cover images in a responsive grid.

Each record can link to a full Obsidian note. Click the eye icon on any row to open or create the linked note in a new tab. You can also link notes between records using the Link property type.

Properties support text, numbers, select (with custom colors), and links to other notes. Select properties work as multi-select — click a cell to toggle multiple values. Colors are fully customizable with presets or any hex value.

Saved views let you create filtered presets with their own view type, sort order, and visible columns. They show up as tabs at the top of your database so you can switch contexts in one click.

## Installing

Search for **Database Views** in Obsidian's community plugin browser, or manually copy `main.js`, `manifest.json`, and `styles.css` into `.obsidian/plugins/database-views/` in your vault.

## Building from source

```
npm install
npm run build
```

This generates `main.js` in the project root. Copy it along with `manifest.json` and `styles.css` to your vault's plugin folder.

## Feedback

Issues and ideas are welcome on GitHub. This plugin is built and maintained by **PlantBasedStudio**.
