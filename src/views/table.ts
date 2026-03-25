import { Menu, setIcon } from 'obsidian';
import { Database, DbRecord, Property, contrastColor, generateId, toArray, sortByOptionOrder } from '../types';
import { showCardMenu, AddPropertyModal, AddOptionModal, EditOptionColorModal, ManageOptionsModal, NoteMultiPickerModal } from '../data-service';
import { RenderContext } from '../board-renderer';

let selectedIds = new Set<string>();

export function renderTable(el: HTMLElement, ctx: RenderContext): void {
	const { db, sorted, dataService, app, save, hiddenProperties } = ctx;
	const visibleProps = db.properties.filter(p => !hiddenProperties.includes(p.name));
	const isManual = (db.sortBy === '_manual');

	selectedIds = new Set([...selectedIds].filter(id => sorted.some(r => r.id === id)));

	const applyToSelected = (record: DbRecord, propName: string, value: any) => {
		record.values[propName] = value;
		if (selectedIds.has(record.id) && selectedIds.size > 1) {
			for (const rec of db.records) {
				if (selectedIds.has(rec.id) && rec.id !== record.id) {
					rec.values[propName] = value;
				}
			}
		}
	};

	const toggleForSelected = (record: DbRecord, propName: string, optionValue: string, adding: boolean) => {
		const apply = (rec: DbRecord) => {
			const cur = toArray(rec.values[propName]);
			let next: string[];
			if (adding) {
				next = cur.includes(optionValue) ? cur : [...cur, optionValue];
			} else {
				next = cur.filter(v => v !== optionValue);
			}
			rec.values[propName] = next.length > 1 ? next : (next.length === 1 ? next[0] : undefined);
		};
		apply(record);
		if (selectedIds.has(record.id) && selectedIds.size > 1) {
			for (const rec of db.records) {
				if (selectedIds.has(rec.id) && rec.id !== record.id) {
					apply(rec);
				}
			}
		}
	};

	const wrapper = el.createDiv({ cls: 'db-table-wrapper' });
	const table = wrapper.createEl('table', { cls: 'db-table' });
	const colgroup = table.createEl('colgroup');
	colgroup.createEl('col', { cls: 'db-col-check' });
	colgroup.createEl('col', { cls: 'db-col-actions' });
	colgroup.createEl('col', { cls: 'db-col-name' });
	for (const _ of visibleProps) colgroup.createEl('col');
	colgroup.createEl('col', { cls: 'db-col-add' });

	const thead = table.createEl('thead');
	const headerRow = thead.createEl('tr');

	const checkTh = headerRow.createEl('th', { cls: 'db-table-th db-table-th-check' });
	const selectAll = checkTh.createEl('input', { cls: 'db-select-all', attr: { type: 'checkbox' } });
	selectAll.checked = sorted.length > 0 && sorted.every(r => selectedIds.has(r.id));
	selectAll.addEventListener('change', () => {
		if (selectAll.checked) {
			sorted.forEach(r => selectedIds.add(r.id));
		} else {
			selectedIds.clear();
		}
		wrapper.querySelectorAll<HTMLInputElement>('.db-row-checkbox').forEach(cb => {
			cb.checked = selectAll.checked;
		});
	});

	headerRow.createEl('th', { cls: 'db-table-th db-table-th-actions' });
	headerRow.createEl('th', { text: 'Name', cls: 'db-table-th db-table-th-name' });

	let dragColId: string | null = null;

	for (const prop of visibleProps) {
		const th = headerRow.createEl('th', { cls: 'db-table-th' });
		th.draggable = true;
		th.dataset.propId = prop.id;

		th.createSpan({ text: prop.name });

		th.addEventListener('dragstart', (e) => {
			dragColId = prop.id;
			th.addClass('db-col-dragging');
			if (e.dataTransfer) {
				e.dataTransfer.effectAllowed = 'move';
				e.dataTransfer.setData('text/x-col', prop.id);
			}
		});

		th.addEventListener('dragend', () => {
			dragColId = null;
			th.removeClass('db-col-dragging');
			headerRow.querySelectorAll('.db-col-drop-target').forEach(x => x.removeClass('db-col-drop-target'));
		});

		th.addEventListener('dragover', (e) => {
			if (!dragColId || dragColId === prop.id) return;
			e.preventDefault();
			if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
			th.addClass('db-col-drop-target');
		});

		th.addEventListener('dragleave', () => {
			th.removeClass('db-col-drop-target');
		});

		th.addEventListener('drop', async (e) => {
			e.preventDefault();
			th.removeClass('db-col-drop-target');
			const fromId = e.dataTransfer?.getData('text/x-col');
			if (!fromId || fromId === prop.id) return;
			const fromIdx = db.properties.findIndex(p => p.id === fromId);
			const toIdx = db.properties.findIndex(p => p.id === prop.id);
			if (fromIdx < 0 || toIdx < 0) return;
			const moved = db.properties.splice(fromIdx, 1)[0];
			if (!moved) return;
			db.properties.splice(toIdx, 0, moved);
			await save();
		});

		th.addEventListener('contextmenu', (e) => {
			e.preventDefault();
			showHeaderMenu(e, prop, ctx);
		});
	}

	const addColTh = headerRow.createEl('th', { cls: 'db-table-th db-table-th-add' });
	const addColBtn = addColTh.createDiv({ cls: 'db-table-add-col' });
	setIcon(addColBtn, 'plus');
	addColBtn.addEventListener('click', () => {
		new AddPropertyModal(app, async (name, type) => {
			db.properties.push({ id: generateId(), name, type, options: type === 'select' ? [] : undefined });
			await save();
		}).open();
	});

	const tbody = table.createEl('tbody');
	let newRecordId: string | null = null;

	for (const record of sorted) {
		const row = tbody.createEl('tr', { cls: 'db-table-row' });

		if (isManual) {
			row.draggable = true;
			row.addEventListener('dragstart', (e) => {
				if (e.dataTransfer) {
					e.dataTransfer.setData('text/x-row', record.id);
					e.dataTransfer.effectAllowed = 'move';
				}
				row.addClass('db-row-dragging');
			});
			row.addEventListener('dragend', () => {
				row.removeClass('db-row-dragging');
				tbody.querySelectorAll('.db-row-drop-target').forEach(x => x.removeClass('db-row-drop-target'));
			});
			row.addEventListener('dragover', (e) => {
				const fromId = e.dataTransfer?.types.includes('text/x-row');
				if (!fromId) return;
				e.preventDefault();
				if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
				row.addClass('db-row-drop-target');
			});
			row.addEventListener('dragleave', (e) => {
				if (!row.contains(e.relatedTarget as Node)) row.removeClass('db-row-drop-target');
			});
			row.addEventListener('drop', async (e) => {
				e.preventDefault();
				row.removeClass('db-row-drop-target');
				const fromId = e.dataTransfer?.getData('text/x-row');
				if (!fromId || fromId === record.id) return;
				const fromIdx = db.records.findIndex(r => r.id === fromId);
				const toIdx = db.records.findIndex(r => r.id === record.id);
				if (fromIdx < 0 || toIdx < 0) return;
				const moved = db.records.splice(fromIdx, 1)[0];
				if (!moved) return;
				db.records.splice(toIdx, 0, moved);
				await save();
			});
		}

		row.addEventListener('contextmenu', (e) => {
			e.preventDefault();
			showCardMenu(e, record, db, app, save);
		});

		const checkCell = row.createEl('td', { cls: 'db-table-td db-table-td-check' });
		const checkbox = checkCell.createEl('input', { cls: 'db-row-checkbox', attr: { type: 'checkbox' } });
		checkbox.checked = selectedIds.has(record.id);
		checkbox.addEventListener('change', () => {
			if (checkbox.checked) {
				selectedIds.add(record.id);
			} else {
				selectedIds.delete(record.id);
			}
			const allEl = wrapper.querySelector<HTMLInputElement>('.db-select-all');
			if (allEl) allEl.checked = sorted.every(r => selectedIds.has(r.id));
		});

		const actionsCell = row.createEl('td', { cls: 'db-table-td db-table-td-actions' });

		if (isManual) {
			const grip = actionsCell.createDiv({ cls: 'db-row-grip' });
			setIcon(grip, 'grip-vertical');
		}

		const eyeBtn = actionsCell.createDiv({ cls: 'db-row-eye' });
		setIcon(eyeBtn, 'eye');
		if (record.note) eyeBtn.addClass('db-row-eye-linked');
		eyeBtn.addEventListener('click', (e) => {
			e.stopPropagation();
			dataService.openOrCreateNote(record, ctx.file, db);
		});

		const nameCell = row.createEl('td', { cls: 'db-table-td db-table-td-name' });

		if (record.cover) {
			const imgSrc = dataService.getImageSrc(record.cover);
			if (imgSrc) {
				nameCell.createEl('img', { cls: 'db-table-thumb', attr: { src: imgSrc, loading: 'lazy' } });
			}
		}

		if (!record.name && record.id === newRecordId) {
			renderNameInput(nameCell, record, ctx);
		} else {
			const nameSpan = nameCell.createSpan({ text: record.name || 'Untitled', cls: 'db-name-text' });
			nameSpan.addEventListener('dblclick', (e) => {
				e.stopPropagation();
				nameSpan.replaceWith(createNameInput(record, ctx));
			});
		}

		const bulkOps: BulkOps = { apply: applyToSelected, toggle: toggleForSelected };
		for (const prop of visibleProps) {
			const cell = row.createEl('td', { cls: 'db-table-td' });
			renderCell(cell, record, prop, ctx, bulkOps);
		}

		row.createEl('td', { cls: 'db-table-td' });
	}

	const footerRow = tbody.createEl('tr', { cls: 'db-table-row db-table-row-add' });
	const addCell = footerRow.createEl('td', {
		cls: 'db-table-td db-table-td-add',
		attr: { colspan: String(visibleProps.length + 4) },
	});
	const addRowBtn = addCell.createDiv({ cls: 'db-table-add-row' });
	setIcon(addRowBtn, 'plus');
	addRowBtn.createSpan({ text: 'New record' });
	addRowBtn.addEventListener('click', async () => {
		const id = generateId();
		newRecordId = id;
		db.records.push({ id, name: '', values: {} });
		await save();
	});
}

function createNameInput(record: DbRecord, ctx: RenderContext): HTMLInputElement {
	const input = document.createElement('input');
	input.className = 'db-inline-input';
	input.type = 'text';
	input.value = record.name;
	input.placeholder = 'Record name...';

	const commit = async () => {
		record.name = input.value.trim() || record.name;
		await ctx.save();
	};
	input.addEventListener('blur', commit);
	input.addEventListener('keydown', (e) => {
		if (e.key === 'Enter') commit();
		if (e.key === 'Escape') ctx.save();
	});
	setTimeout(() => { input.focus(); input.select(); }, 20);
	return input;
}

function renderNameInput(cell: HTMLElement, record: DbRecord, ctx: RenderContext): void {
	const input = cell.createEl('input', {
		cls: 'db-inline-input',
		attr: { type: 'text', value: '', placeholder: 'Record name...' },
	});
	const commit = async () => {
		record.name = input.value.trim() || 'Untitled';
		await ctx.save();
	};
	input.addEventListener('blur', commit);
	input.addEventListener('keydown', (e) => {
		if (e.key === 'Enter') commit();
	});
	setTimeout(() => input.focus(), 30);
}

type BulkApply = (record: DbRecord, propName: string, value: any) => void;
type BulkToggle = (record: DbRecord, propName: string, optionValue: string, adding: boolean) => void;

interface BulkOps {
	apply: BulkApply;
	toggle: BulkToggle;
}

function renderCell(cell: HTMLElement, record: DbRecord, prop: Property, ctx: RenderContext, ops: BulkOps): void {
	if (prop.type === 'select') {
		renderSelectCell(cell, record, prop, ctx, ops);
	} else if (prop.type === 'link') {
		renderLinkCell(cell, record, prop, ctx);
	} else {
		renderTextCell(cell, record, prop, ctx, ops.apply);
	}
}

function renderTextCell(cell: HTMLElement, record: DbRecord, prop: Property, ctx: RenderContext, bulk: BulkApply): void {
	const val = record.values[prop.name];
	const display = val != null ? String(val) : '';
	cell.setText(display);
	cell.addClass('db-table-td-editable');
	cell.addEventListener('click', () => {
		cell.empty();
		const input = cell.createEl('input', {
			cls: 'db-inline-input',
			attr: {
				value: display,
				type: prop.type === 'number' ? 'number' : 'text',
				placeholder: `${prop.name}...`,
			},
		});
		input.focus();
		input.select();
		const commit = async () => {
			const raw = input.value;
			const newVal = prop.type === 'number' ? (raw ? Number(raw) : undefined) : (raw || undefined);
			bulk(record, prop.name, newVal);
			await ctx.save();
		};
		input.addEventListener('blur', commit);
		input.addEventListener('keydown', (ev) => {
			if (ev.key === 'Enter') commit();
			if (ev.key === 'Escape') ctx.save();
		});
	});
}

function renderSelectCell(cell: HTMLElement, record: DbRecord, prop: Property, ctx: RenderContext, ops: BulkOps): void {
	const { app, db, save } = ctx;
	const raw = record.values[prop.name];
	const selected = sortByOptionOrder(toArray(raw), prop);

	const tagsEl = cell.createDiv({ cls: 'db-cell-tags' });
	for (const val of selected) {
		const opt = prop.options?.find(o => o.value === val);
		const tag = tagsEl.createSpan({ cls: 'db-tag' });
		if (opt) {
			tag.style.backgroundColor = opt.color;
			tag.style.color = contrastColor(opt.color);
		}
		tag.setText(val);
	}

	if (selected.length === 0) {
		cell.addClass('db-table-td-empty');
	}

	cell.addEventListener('click', (e) => {
		e.stopPropagation();
		const menu = new Menu();

		if (prop.options) {
			for (const opt of prop.options) {
				const isChecked = selected.includes(opt.value);
				menu.addItem(item => {
					item.setTitle(opt.value);
					if (isChecked) item.setIcon('check');
					item.onClick(async () => {
						ops.toggle(record, prop.name, opt.value, !isChecked);
						await save();
					});
				});
			}
		}

		menu.addSeparator();
		menu.addItem(item => {
			item.setTitle('+ New option').setIcon('plus').onClick(() => {
				new AddOptionModal(app, async (value, color) => {
					if (!prop.options) prop.options = [];
					prop.options.push({ value, color });
					ops.toggle(record, prop.name, value, true);
					await save();
				}, db).open();
			});
		});

		if (selected.length > 0) {
			menu.addItem(item => {
				item.setTitle('Clear all').setIcon('x').onClick(async () => {
					ops.apply(record, prop.name, undefined);
					await save();
				});
			});
		}

		menu.showAtMouseEvent(e as MouseEvent);
	});
}

function renderLinkCell(cell: HTMLElement, record: DbRecord, prop: Property, ctx: RenderContext): void {
	const { app, dataService, save } = ctx;
	const raw = record.values[prop.name];
	const links = toArray(raw);

	const tagsEl = cell.createDiv({ cls: 'db-cell-tags' });
	for (const path of links) {
		const tag = tagsEl.createSpan({ cls: 'db-link-tag' });
		tag.setText(dataService.getNoteBasename(path));
		tag.addEventListener('click', (e) => {
			e.stopPropagation();
			dataService.openNoteByPath(path);
		});

		const removeBtn = tag.createSpan({ cls: 'db-link-tag-remove', text: '×' });
		removeBtn.addEventListener('click', async (e) => {
			e.stopPropagation();
			const newLinks = links.filter(l => l !== path);
			record.values[prop.name] = newLinks.length > 0 ? (newLinks.length === 1 ? newLinks[0] : newLinks) : undefined;
			await save();
		});
	}

	const addBtn = tagsEl.createSpan({ cls: 'db-link-add' });
	setIcon(addBtn, 'plus');
	addBtn.addEventListener('click', (e) => {
		e.stopPropagation();
		new NoteMultiPickerModal(app, async (file) => {
			const newLinks = [...links, file.path];
			record.values[prop.name] = newLinks.length === 1 ? newLinks[0] : newLinks;
			await save();
		}).open();
	});
}

function showHeaderMenu(event: MouseEvent, prop: Property, ctx: RenderContext): void {
	const { db, app, save } = ctx;
	const menu = new Menu();

	menu.addItem(item => {
		item.setTitle('Rename').setIcon('pencil').onClick(() => {
			const th = (event.target as HTMLElement).closest('th');
			if (!th) return;
			const span = th.querySelector('span');
			if (!span) return;
			span.empty();
			const input = span.createEl('input', {
				cls: 'db-inline-input db-inline-input-sm',
				attr: { value: prop.name, type: 'text' },
			});
			input.focus();
			input.select();
			const commit = async () => {
				const oldName = prop.name;
				prop.name = input.value || oldName;
				for (const rec of db.records) {
					if (oldName in rec.values) {
						rec.values[prop.name] = rec.values[oldName];
						if (prop.name !== oldName) delete rec.values[oldName];
					}
				}
				if (db.groupBy === oldName) db.groupBy = prop.name;
				if (db.sortBy === oldName) db.sortBy = prop.name;
				await save();
			};
			input.addEventListener('blur', commit);
			input.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') commit(); });
		});
	});

	if (prop.type === 'select') {
		menu.addItem(item => {
			item.setTitle('Manage options').setIcon('settings').onClick(() => {
				new ManageOptionsModal(app, prop, save, db).open();
			});
		});

		menu.addItem(item => {
			item.setTitle('Add option').setIcon('plus').onClick(() => {
				new AddOptionModal(app, async (value, color) => {
					if (!prop.options) prop.options = [];
					prop.options.push({ value, color });
					await save();
				}, db).open();
			});
		});
	}

	menu.addSeparator();
	menu.addItem(item => {
		item.setTitle('Delete property').setIcon('trash-2').onClick(async () => {
			db.properties = db.properties.filter(p => p.id !== prop.id);
			for (const rec of db.records) delete rec.values[prop.name];
			await save();
		});
	});

	menu.showAtMouseEvent(event);
}
