import { Database, DbRecord, Property, contrastColor, generateId, toArray, sortByOptionOrder } from '../types';
import { showCardMenu } from '../data-service';
import { RenderContext } from '../board-renderer';

export function renderList(el: HTMLElement, ctx: RenderContext): void {
	const { db, sorted, dataService, app, save } = ctx;
	const prop = db.properties.find(p => p.name === db.groupBy && p.type === 'select');

	if (!prop || !prop.options) {
		el.createDiv({ cls: 'db-empty', text: 'Add a select property to use List view.' });
		return;
	}

	const groups = new Map<string, DbRecord[]>();
	const uncategorized: DbRecord[] = [];

	for (const opt of prop.options) groups.set(opt.value, []);

	for (const record of sorted) {
		const vals = toArray(record.values[prop.name]);
		if (vals.length === 0) {
			uncategorized.push(record);
		} else {
			let placed = false;
			for (const v of vals) {
				if (groups.has(v)) {
					groups.get(v)!.push(record);
					placed = true;
					break;
				}
			}
			if (!placed) uncategorized.push(record);
		}
	}

	const list = el.createDiv({ cls: 'db-list' });

	for (const opt of prop.options) {
		renderGroup(list, opt.value, opt.color, groups.get(opt.value)!, prop, ctx);
	}

	if (uncategorized.length > 0) {
		renderGroup(list, 'Uncategorized', '#94a3b8', uncategorized, prop, ctx);
	}
}

function renderGroup(
	list: HTMLElement,
	label: string,
	color: string,
	records: DbRecord[],
	groupProp: Property,
	ctx: RenderContext,
): void {
	const { db, dataService, app, save } = ctx;

	const section = list.createDiv({ cls: 'db-list-section' });

	const header = section.createDiv({ cls: 'db-list-header' });
	const toggle = header.createSpan({ cls: 'db-list-toggle', text: '\u25BC' });
	const badge = header.createSpan({ cls: 'db-badge' });
	badge.style.backgroundColor = color;
	badge.style.color = contrastColor(color);
	badge.setText(label);
	header.createSpan({ cls: 'db-list-count', text: String(records.length) });

	const items = section.createDiv({ cls: 'db-list-items' });

	header.addEventListener('click', () => {
		const collapsed = items.hasClass('db-collapsed');
		items.toggleClass('db-collapsed', !collapsed);
		toggle.setText(collapsed ? '\u25BC' : '\u25B6');
	});

	for (const record of records) {
		const item = items.createDiv({ cls: 'db-list-item' });

		item.addEventListener('contextmenu', (e) => {
			e.preventDefault();
			showCardMenu(e, record, db, app, save);
		});

		item.addEventListener('click', () => {
			dataService.openOrCreateNote(record, ctx.file, db);
		});

		const titleEl = item.createSpan({ cls: 'db-list-item-title' });
		titleEl.setText(record.name || 'Untitled');
		if (record.note) titleEl.addClass('db-has-note');

		const tagsEl = item.createDiv({ cls: 'db-list-tags' });
		const hidden = ctx.hiddenProperties || [];
		for (const prop of db.properties) {
			if (prop.name === groupProp.name) continue;
			if (hidden.includes(prop.name)) continue;
			const raw = record.values[prop.name];
			if (raw == null || raw === '') continue;

			const vals = prop.type === 'select' ? sortByOptionOrder(toArray(raw), prop) : toArray(raw);
			for (const val of vals) {
				const tag = tagsEl.createSpan({ cls: 'db-tag' });
				if (prop.type === 'select' && prop.options) {
					const opt = prop.options.find(o => o.value === val);
					if (opt) {
						tag.style.backgroundColor = opt.color;
						tag.style.color = contrastColor(opt.color);
					}
				} else if (prop.type === 'link') {
					tag.addClass('db-link-tag-inline');
					tag.setText(dataService.getNoteBasename(val));
					continue;
				}
				tag.setText(val);
			}
		}
	}

	const addBtn = section.createDiv({ cls: 'db-list-add' });
	addBtn.setText('+ Add');
	addBtn.addEventListener('click', async () => {
		const newRecord: DbRecord = { id: generateId(), name: '', values: {} };
		if (label !== 'Uncategorized') newRecord.values[groupProp.name] = label;
		db.records.push(newRecord);
		await save();
	});
}
