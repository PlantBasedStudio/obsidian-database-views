import { TFile } from 'obsidian';
import { Database, DbRecord, Property, contrastColor, generateId, toArray, sortByOptionOrder } from '../types';
import { showCardMenu, AddOptionModal } from '../data-service';
import { RenderContext } from '../board-renderer';

export function renderKanban(el: HTMLElement, ctx: RenderContext): void {
	const { db, sorted, dataService, app, save } = ctx;
	const prop = db.properties.find(p => p.name === db.groupBy && p.type === 'select');

	if (!prop || !prop.options) {
		el.createDiv({ cls: 'db-empty', text: 'Add a select property to use Kanban view.' });
		return;
	}

	const board = el.createDiv({ cls: 'db-kanban-board' });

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

	for (const opt of prop.options) {
		renderColumn(board, opt.value, opt.color, groups.get(opt.value)!, prop, ctx);
	}

	if (uncategorized.length > 0) {
		renderColumn(board, 'Uncategorized', '#94a3b8', uncategorized, prop, ctx);
	}
}

function renderColumn(
	board: HTMLElement,
	label: string,
	color: string,
	records: DbRecord[],
	prop: Property,
	ctx: RenderContext,
): void {
	const { db, dataService, app, save } = ctx;

	const column = board.createDiv({ cls: 'db-kanban-column' });
	column.style.borderTopColor = color;

	const header = column.createDiv({ cls: 'db-kanban-header' });
	const badge = header.createSpan({ cls: 'db-badge' });
	badge.style.backgroundColor = color;
	badge.style.color = contrastColor(color);
	badge.setText(label);
	header.createSpan({ cls: 'db-kanban-count', text: String(records.length) });

	const cardsEl = column.createDiv({ cls: 'db-kanban-cards' });

	for (const record of records) {
		renderCard(cardsEl, record, prop, ctx);
	}

	const addBtn = column.createDiv({ cls: 'db-kanban-add' });
	addBtn.setText('+ Add');
	addBtn.addEventListener('click', async () => {
		const newRecord: DbRecord = { id: generateId(), name: '', values: {} };
		if (label !== 'Uncategorized') newRecord.values[prop.name] = label;
		db.records.push(newRecord);
		await save();
	});

	cardsEl.addEventListener('dragover', (e) => {
		e.preventDefault();
		if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
		cardsEl.addClass('db-drag-over');
	});

	cardsEl.addEventListener('dragleave', (e) => {
		if (!cardsEl.contains(e.relatedTarget as Node)) {
			cardsEl.removeClass('db-drag-over');
		}
	});

	cardsEl.addEventListener('drop', async (e) => {
		e.preventDefault();
		cardsEl.removeClass('db-drag-over');
		const recordId = e.dataTransfer?.getData('text/x-db-record');
		if (!recordId) return;
		const record = db.records.find(r => r.id === recordId);
		if (!record) return;
		record.values[prop.name] = label === 'Uncategorized' ? undefined : label;
		await save();
	});
}

function renderCard(
	container: HTMLElement,
	record: DbRecord,
	groupProp: Property,
	ctx: RenderContext,
): void {
	const { db, dataService, app, save } = ctx;

	const cardEl = container.createDiv({ cls: 'db-card' });
	cardEl.draggable = true;

	cardEl.addEventListener('dragstart', (e) => {
		e.dataTransfer?.setData('text/x-db-record', record.id);
		if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move';
		cardEl.addClass('db-dragging');
		setTimeout(() => cardEl.addClass('db-drag-ghost'), 0);
	});

	cardEl.addEventListener('dragend', () => {
		cardEl.removeClass('db-dragging');
		cardEl.removeClass('db-drag-ghost');
		document.querySelectorAll('.db-drag-over').forEach(x => x.removeClass('db-drag-over'));
	});

	cardEl.addEventListener('click', (e) => {
		if ((e.target as HTMLElement).closest('select')) return;
		dataService.openOrCreateNote(record, ctx.file, db);
	});

	cardEl.addEventListener('contextmenu', (e) => {
		e.preventDefault();
		showCardMenu(e, record, db, app, save);
	});

	if (record.cover) {
		const imgSrc = dataService.getImageSrc(record.cover);
		if (imgSrc) {
			const cover = cardEl.createDiv({ cls: 'db-card-cover' });
			cover.createEl('img', { attr: { src: imgSrc, loading: 'lazy' } });
		}
	}

	const titleEl = cardEl.createDiv({ cls: 'db-card-title' });
	titleEl.setText(record.name || 'Untitled');
	if (record.note) titleEl.addClass('db-has-note');

	const propsEl = cardEl.createDiv({ cls: 'db-card-props' });
	const hidden = ctx.hiddenProperties || [];
	for (const prop of db.properties) {
		if (prop.name === groupProp.name) continue;
		if (hidden.includes(prop.name)) continue;
		const raw = record.values[prop.name];
		if (raw == null || raw === '') continue;

		const vals = prop.type === 'select' ? sortByOptionOrder(toArray(raw), prop) : toArray(raw);
		for (const val of vals) {
			const tag = propsEl.createSpan({ cls: 'db-tag' });
			if (prop.type === 'select' && prop.options) {
				const opt = prop.options.find(o => o.value === val);
				if (opt) {
					tag.style.backgroundColor = opt.color;
					tag.style.color = contrastColor(opt.color);
				}
			} else if (prop.type === 'link') {
				tag.addClass('db-link-tag-inline');
				tag.setText(dataService.getNoteBasename(val));
				tag.addEventListener('click', (e) => {
					e.stopPropagation();
					dataService.openNoteByPath(val);
				});
				continue;
			}
			tag.setText(val);
		}
	}
}
