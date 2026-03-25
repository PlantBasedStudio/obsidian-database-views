import { App, TFile, Menu, Modal, Notice, SuggestModal, normalizePath } from 'obsidian';
import { Database, DbRecord, Property, PropertyType, SavedView, ViewType, ViewFilter, PRESET_COLORS, generateId, serializeDatabase } from './types';

const IMG_EXTS = ['png', 'jpg', 'jpeg', 'gif', 'svg', 'webp', 'bmp'];

export class DataService {
	constructor(private app: App) {}

	async save(file: TFile, db: Database): Promise<void> {
		await this.app.vault.modify(file, serializeDatabase(db));
	}

	getImageSrc(path: string): string | null {
		if (!path) return null;
		if (path.startsWith('http://') || path.startsWith('https://')) return path;
		const file = this.app.vault.getFiles().find(f => f.path === path || f.name === path);
		if (file) return this.app.vault.getResourcePath(file);
		return null;
	}

	async openOrCreateNote(record: DbRecord, dbFile: TFile, db: Database): Promise<void> {
		if (record.note) {
			const existing = this.app.vault.getAbstractFileByPath(record.note);
			if (existing instanceof TFile) {
				await this.app.workspace.getLeaf('tab').openFile(existing);
				return;
			}
		}

		const folder = dbFile.parent?.path || '';
		const name = record.name || 'Untitled';
		let path = folder ? `${folder}/${name}.md` : `${name}.md`;
		let i = 1;
		while (this.app.vault.getAbstractFileByPath(path)) {
			path = folder ? `${folder}/${name} ${i}.md` : `${name} ${i}.md`;
			i++;
		}

		await this.app.vault.create(path, '');
		record.note = path;
		await this.save(dbFile, db);
		const created = this.app.vault.getAbstractFileByPath(path);
		if (created instanceof TFile) {
			await this.app.workspace.getLeaf('tab').openFile(created);
		}
	}

	openNoteByPath(path: string): void {
		const file = this.app.vault.getAbstractFileByPath(path);
		if (file instanceof TFile) {
			this.app.workspace.getLeaf('tab').openFile(file);
		}
	}

	getNoteBasename(path: string): string {
		const file = this.app.vault.getAbstractFileByPath(path);
		if (file instanceof TFile) return file.basename;
		const parts = path.split('/');
		const last = parts[parts.length - 1] ?? path;
		return last.replace(/\.md$/, '');
	}

	async importLocalFile(arrayBuffer: ArrayBuffer, fileName: string): Promise<string> {
		const folder = 'database-views-assets';
		if (!this.app.vault.getAbstractFileByPath(folder)) {
			await this.app.vault.createFolder(folder);
		}
		const safeName = fileName.replace(/[^a-zA-Z0-9._-]/g, '_');
		let path = normalizePath(`${folder}/${safeName}`);
		let i = 1;
		while (this.app.vault.getAbstractFileByPath(path)) {
			const dot = safeName.lastIndexOf('.');
			const base = dot > 0 ? safeName.slice(0, dot) : safeName;
			const ext = dot > 0 ? safeName.slice(dot) : '';
			path = normalizePath(`${folder}/${base}_${i}${ext}`);
			i++;
		}
		await this.app.vault.createBinary(path, arrayBuffer);
		return path;
	}
}

export function showCardMenu(
	event: MouseEvent,
	record: DbRecord,
	db: Database,
	app: App,
	save: () => Promise<void>,
): void {
	const dataService = new DataService(app);
	const menu = new Menu();

	menu.addItem(item => {
		item.setTitle('Link a note').setIcon('link').onClick(() => {
			new NotePickerModal(app, async (file) => {
				record.note = file.path;
				await save();
			}).open();
		});
	});

	if (record.note) {
		menu.addItem(item => {
			item.setTitle('Unlink note').setIcon('unlink').onClick(async () => {
				delete record.note;
				await save();
			});
		});
	}

	menu.addSeparator();

	menu.addItem(item => {
		item.setTitle('Cover from vault').setIcon('image').onClick(() => {
			new VaultImagePickerModal(app, async (path) => {
				record.cover = path;
				await save();
			}).open();
		});
	});

	menu.addItem(item => {
		item.setTitle('Cover from disk').setIcon('hard-drive').onClick(() => {
			const input = document.createElement('input');
			input.type = 'file';
			input.accept = 'image/*';
			input.style.display = 'none';
			document.body.appendChild(input);
			input.addEventListener('change', async () => {
				const file = input.files?.[0];
				if (file) {
					try {
						const buffer = await file.arrayBuffer();
						const path = await dataService.importLocalFile(buffer, file.name);
						record.cover = path;
						await save();
						new Notice('Image imported');
					} catch {
						new Notice('Failed to import image');
					}
				}
				input.remove();
			});
			input.click();
		});
	});

	if (record.cover) {
		menu.addItem(item => {
			item.setTitle('Remove cover').setIcon('image-minus').onClick(async () => {
				delete record.cover;
				await save();
			});
		});
	}

	menu.addSeparator();

	menu.addItem(item => {
		item.setTitle('Rename').setIcon('pencil').onClick(() => {
			new RenameModal(app, record.name, async (newName) => {
				record.name = newName;
				await save();
			}).open();
		});
	});

	menu.addItem(item => {
		item.setTitle('Delete').setIcon('trash-2').onClick(async () => {
			db.records = db.records.filter(r => r.id !== record.id);
			await save();
		});
	});

	menu.showAtMouseEvent(event);
}

class NotePickerModal extends SuggestModal<TFile> {
	private onPick: (file: TFile) => void;

	constructor(app: App, onPick: (file: TFile) => void) {
		super(app);
		this.onPick = onPick;
		this.setPlaceholder('Search for a note...');
	}

	getSuggestions(query: string): TFile[] {
		return this.app.vault.getFiles()
			.filter(f => f.extension === 'md' && f.path.toLowerCase().includes(query.toLowerCase()))
			.slice(0, 30);
	}

	renderSuggestion(file: TFile, el: HTMLElement): void {
		el.createDiv({ text: file.basename });
		el.createEl('small', { text: file.path });
	}

	onChooseSuggestion(file: TFile): void {
		this.onPick(file);
	}
}

export class NoteMultiPickerModal extends SuggestModal<TFile> {
	private onPick: (file: TFile) => void;

	constructor(app: App, onPick: (file: TFile) => void) {
		super(app);
		this.onPick = onPick;
		this.setPlaceholder('Search for a note to link...');
	}

	getSuggestions(query: string): TFile[] {
		return this.app.vault.getFiles()
			.filter(f => f.extension === 'md' && f.path.toLowerCase().includes(query.toLowerCase()))
			.slice(0, 30);
	}

	renderSuggestion(file: TFile, el: HTMLElement): void {
		el.createDiv({ text: file.basename });
		el.createEl('small', { text: file.path });
	}

	onChooseSuggestion(file: TFile): void {
		this.onPick(file);
	}
}

class RenameModal extends Modal {
	private currentName: string;
	private onSave: (name: string) => void;

	constructor(app: App, currentName: string, onSave: (name: string) => void) {
		super(app);
		this.currentName = currentName;
		this.onSave = onSave;
	}

	onOpen(): void {
		const { contentEl } = this;
		contentEl.addClass('db-modal');
		contentEl.createEl('h3', { text: 'Rename' });
		const input = contentEl.createEl('input', {
			cls: 'db-modal-input',
			attr: { value: this.currentName, type: 'text' },
		});
		const btn = contentEl.createEl('button', { text: 'Save', cls: 'db-btn db-btn-primary db-modal-submit' });
		const commit = () => {
			if (input.value.trim()) {
				this.onSave(input.value.trim());
				this.close();
			}
		};
		btn.addEventListener('click', commit);
		input.addEventListener('keydown', (e) => { if (e.key === 'Enter') commit(); });
		setTimeout(() => { input.focus(); input.select(); }, 50);
	}

	onClose(): void {
		this.contentEl.empty();
	}
}

class VaultImagePickerModal extends SuggestModal<TFile> {
	private onPick: (path: string) => void;

	constructor(app: App, onPick: (path: string) => void) {
		super(app);
		this.onPick = onPick;
		this.setPlaceholder('Search for an image...');
	}

	getSuggestions(query: string): TFile[] {
		return this.app.vault.getFiles()
			.filter(f => IMG_EXTS.includes(f.extension) && f.path.toLowerCase().includes(query.toLowerCase()))
			.slice(0, 30);
	}

	renderSuggestion(file: TFile, el: HTMLElement): void {
		el.createDiv({ text: file.name });
		el.createEl('small', { text: file.path });
	}

	onChooseSuggestion(file: TFile): void {
		this.onPick(file.path);
	}
}

export class AddPropertyModal extends Modal {
	private name = '';
	private type: PropertyType = 'text';
	private onSave: (name: string, type: PropertyType) => void;

	constructor(app: App, onSave: (name: string, type: PropertyType) => void) {
		super(app);
		this.onSave = onSave;
	}

	onOpen(): void {
		const { contentEl } = this;
		contentEl.addClass('db-modal');
		contentEl.createEl('h3', { text: 'Add property' });

		const nameInput = contentEl.createEl('input', {
			cls: 'db-modal-input',
			attr: { placeholder: 'Property name', type: 'text' },
		});
		nameInput.addEventListener('input', () => { this.name = nameInput.value; });

		const typeRow = contentEl.createDiv({ cls: 'db-modal-row' });
		typeRow.createSpan({ text: 'Type', cls: 'db-modal-label' });
		const typeSelect = typeRow.createEl('select', { cls: 'db-select' });
		for (const t of ['text', 'select', 'number', 'link'] as PropertyType[]) {
			typeSelect.createEl('option', { text: t.charAt(0).toUpperCase() + t.slice(1), attr: { value: t } });
		}
		typeSelect.addEventListener('change', () => { this.type = typeSelect.value as PropertyType; });

		const btn = contentEl.createEl('button', { text: 'Add', cls: 'db-btn db-btn-primary db-modal-submit' });
		btn.addEventListener('click', () => {
			if (this.name.trim()) {
				this.onSave(this.name.trim(), this.type);
				this.close();
			}
		});

		nameInput.addEventListener('keydown', (e) => {
			if (e.key === 'Enter' && this.name.trim()) {
				this.onSave(this.name.trim(), this.type);
				this.close();
			}
		});

		setTimeout(() => nameInput.focus(), 50);
	}

	onClose(): void {
		this.contentEl.empty();
	}
}

function renderColorPicker(container: HTMLElement, current: string, onPick: (color: string) => void, db?: Database): void {
	const colorGrid = container.createDiv({ cls: 'db-color-grid' });
	const customs = db?.customColors ?? [];

	const selectSwatch = (el: HTMLElement) => {
		colorGrid.querySelectorAll('.db-color-swatch-active').forEach(s => s.removeClass('db-color-swatch-active'));
		el.addClass('db-color-swatch-active');
	};

	const addSwatch = (c: string, isActive: boolean) => {
		const swatch = colorGrid.createDiv({ cls: 'db-color-swatch' });
		swatch.style.backgroundColor = c;
		if (isActive) swatch.addClass('db-color-swatch-active');
		swatch.addEventListener('click', () => {
			onPick(c);
			selectSwatch(swatch);
			nativeInput.value = c;
		});
		return swatch;
	};

	for (const c of PRESET_COLORS) addSwatch(c, c === current);
	for (const c of customs) {
		if (!PRESET_COLORS.includes(c)) addSwatch(c, c === current);
	}

	const customRow = container.createDiv({ cls: 'db-color-custom' });
	const nativeInput = customRow.createEl('input', {
		cls: 'db-color-native',
		attr: { type: 'color', value: current || '#6366f1' },
	});
	const applyBtn = customRow.createEl('button', { text: 'Pick custom', cls: 'db-btn' });

	nativeInput.addEventListener('input', () => {
		applyBtn.style.borderColor = nativeInput.value;
	});

	applyBtn.addEventListener('click', () => {
		const hex = nativeInput.value;
		onPick(hex);
		if (db && !PRESET_COLORS.includes(hex) && !db.customColors?.includes(hex)) {
			if (!db.customColors) db.customColors = [];
			db.customColors.push(hex);
		}
		const existing = colorGrid.querySelector<HTMLElement>(`div[style*="${hex}"]`);
		if (existing) {
			selectSwatch(existing);
		} else {
			selectSwatch(addSwatch(hex, true));
		}
	});
}

export class AddOptionModal extends Modal {
	private value = '';
	private color: string = PRESET_COLORS[0] ?? '#94a3b8';
	private onSave: (value: string, color: string) => void;
	private db?: Database;

	constructor(app: App, onSave: (value: string, color: string) => void, db?: Database) {
		super(app);
		this.onSave = onSave;
		this.db = db;
	}

	onOpen(): void {
		const { contentEl } = this;
		contentEl.addClass('db-modal');
		contentEl.createEl('h3', { text: 'Add option' });

		const input = contentEl.createEl('input', {
			cls: 'db-modal-input',
			attr: { placeholder: 'Option name', type: 'text' },
		});
		input.addEventListener('input', () => { this.value = input.value; });

		renderColorPicker(contentEl, this.color, (c) => { this.color = c; }, this.db);

		const btn = contentEl.createEl('button', { text: 'Add', cls: 'db-btn db-btn-primary db-modal-submit' });
		btn.addEventListener('click', () => {
			if (this.value.trim()) {
				this.onSave(this.value.trim(), this.color);
				this.close();
			}
		});

		input.addEventListener('keydown', (e) => {
			if (e.key === 'Enter' && this.value.trim()) {
				this.onSave(this.value.trim(), this.color);
				this.close();
			}
		});

		setTimeout(() => input.focus(), 50);
	}

	onClose(): void {
		this.contentEl.empty();
	}
}

export class EditOptionColorModal extends Modal {
	private color: string;
	private onSave: (color: string) => void;
	private db?: Database;

	constructor(app: App, currentColor: string, onSave: (color: string) => void, db?: Database) {
		super(app);
		this.color = currentColor;
		this.onSave = onSave;
		this.db = db;
	}

	onOpen(): void {
		const { contentEl } = this;
		contentEl.addClass('db-modal');
		contentEl.createEl('h3', { text: 'Pick a color' });

		renderColorPicker(contentEl, this.color, (c) => { this.color = c; }, this.db);

		const btn = contentEl.createEl('button', { text: 'Apply', cls: 'db-btn db-btn-primary db-modal-submit' });
		btn.addEventListener('click', () => {
			this.onSave(this.color);
			this.close();
		});
	}

	onClose(): void {
		this.contentEl.empty();
	}
}

export class ManageOptionsModal extends Modal {
	private prop: Property;
	private onSave: () => Promise<void>;
	private db?: Database;

	constructor(app: App, prop: Property, onSave: () => Promise<void>, db?: Database) {
		super(app);
		this.prop = prop;
		this.onSave = onSave;
		this.db = db;
	}

	onOpen(): void {
		const { contentEl } = this;
		contentEl.createEl('h3', { text: `Manage: ${this.prop.name}` });

		const sortRow = contentEl.createDiv({ cls: 'db-manage-sort-row' });
		const azBtn = sortRow.createEl('button', { text: 'A → Z', cls: 'db-btn' });
		const zaBtn = sortRow.createEl('button', { text: 'Z → A', cls: 'db-btn' });
		sortRow.createSpan({ cls: 'db-manage-sort-hint', text: 'Drag rows to reorder' });

		const list = contentEl.createDiv({ cls: 'db-manage-list' });
		this.renderList(list);

		azBtn.addEventListener('click', async () => {
			this.prop.options?.sort((a, b) => a.value.localeCompare(b.value));
			this.renderList(list);
			await this.onSave();
		});
		zaBtn.addEventListener('click', async () => {
			this.prop.options?.sort((a, b) => b.value.localeCompare(a.value));
			this.renderList(list);
			await this.onSave();
		});

		const addRow = contentEl.createDiv({ cls: 'db-modal-row' });
		const addInput = addRow.createEl('input', {
			cls: 'db-modal-input',
			attr: { placeholder: 'New option...', type: 'text', style: 'margin-bottom:0' },
		});
		const addBtn = addRow.createEl('button', { text: 'Add', cls: 'db-btn db-btn-primary' });
		addBtn.addEventListener('click', async () => {
			const val = addInput.value.trim();
			if (!val) return;
			if (!this.prop.options) this.prop.options = [];
			this.prop.options.push({ value: val, color: PRESET_COLORS[this.prop.options.length % PRESET_COLORS.length] ?? '#94a3b8' });
			addInput.value = '';
			this.renderList(list);
			await this.onSave();
		});
		addInput.addEventListener('keydown', (e) => {
			if (e.key === 'Enter') addBtn.click();
		});

		setTimeout(() => addInput.focus(), 50);
	}

	private renderList(container: HTMLElement): void {
		container.empty();
		if (!this.prop.options) return;

		for (let i = 0; i < this.prop.options.length; i++) {
			const opt = this.prop.options[i]!;
			const row = container.createDiv({ cls: 'db-manage-row' });
			row.draggable = true;
			row.dataset.idx = String(i);

			const grip = row.createDiv({ cls: 'db-manage-grip' });
			grip.setText('⠿');

			row.addEventListener('dragstart', (e) => {
				if (e.dataTransfer) {
					e.dataTransfer.setData('text/x-optidx', String(i));
					e.dataTransfer.effectAllowed = 'move';
				}
				row.addClass('db-row-dragging');
			});
			row.addEventListener('dragend', () => {
				row.removeClass('db-row-dragging');
				container.querySelectorAll('.db-row-drop-target').forEach(x => x.removeClass('db-row-drop-target'));
			});
			row.addEventListener('dragover', (e) => {
				if (!e.dataTransfer?.types.includes('text/x-optidx')) return;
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
				const fromIdx = parseInt(e.dataTransfer?.getData('text/x-optidx') ?? '-1', 10);
				if (fromIdx < 0 || fromIdx === i || !this.prop.options) return;
				const moved = this.prop.options.splice(fromIdx, 1)[0];
				if (!moved) return;
				this.prop.options.splice(i, 0, moved);
				this.renderList(container);
				await this.onSave();
			});

			const swatch = row.createDiv({ cls: 'db-color-swatch db-color-swatch-sm' });
			swatch.style.backgroundColor = opt.color;
			swatch.addEventListener('click', () => {
				new EditOptionColorModal(this.app, opt.color, async (color) => {
					opt.color = color;
					swatch.style.backgroundColor = color;
					await this.onSave();
				}, this.db).open();
			});

			const nameEl = row.createEl('input', {
				cls: 'db-manage-input',
				attr: { value: opt.value, type: 'text' },
			});
			nameEl.addEventListener('blur', async () => {
				const newVal = nameEl.value.trim();
				if (newVal && newVal !== opt.value) {
					opt.value = newVal;
					await this.onSave();
				}
			});

			const delBtn = row.createDiv({ cls: 'db-manage-del' });
			delBtn.setText('×');
			delBtn.addEventListener('click', async () => {
				this.prop.options!.splice(i, 1);
				this.renderList(container);
				await this.onSave();
			});
		}
	}

	onClose(): void {
		this.contentEl.empty();
	}
}

export class CreateViewModal extends Modal {
	private db: Database;
	private onSave: (view: SavedView) => void;

	constructor(app: App, db: Database, onSave: (view: SavedView) => void) {
		super(app);
		this.db = db;
		this.onSave = onSave;
	}

	onOpen(): void {
		const { contentEl } = this;
		contentEl.addClass('db-modal');
		contentEl.createEl('h3', { text: 'Create view' });

		let name = '';
		let viewType: ViewType = 'table';
		const filters: ViewFilter[] = [];

		const nameInput = contentEl.createEl('input', {
			cls: 'db-modal-input',
			attr: { placeholder: 'View name', type: 'text' },
		});
		nameInput.addEventListener('input', () => { name = nameInput.value; });

		const typeRow = contentEl.createDiv({ cls: 'db-modal-row' });
		typeRow.createSpan({ text: 'Type', cls: 'db-modal-label' });
		const typeSelect = typeRow.createEl('select', { cls: 'db-select' });
		for (const t of ['table', 'kanban', 'list', 'gallery'] as ViewType[]) {
			typeSelect.createEl('option', { text: t.charAt(0).toUpperCase() + t.slice(1), attr: { value: t } });
		}
		typeSelect.addEventListener('change', () => { viewType = typeSelect.value as ViewType; });

		contentEl.createDiv({ cls: 'db-modal-label', text: 'Filters' });
		const filtersContainer = contentEl.createDiv({ cls: 'db-filters-list' });
		const selectProps = this.db.properties.filter(p => p.type === 'select');

		const renderFilters = () => {
			filtersContainer.empty();
			for (let i = 0; i < filters.length; i++) {
				const f = filters[i]!;
				const row = filtersContainer.createDiv({ cls: 'db-modal-row' });

				const propSel = row.createEl('select', { cls: 'db-select' });
				for (const p of selectProps) {
					const opt = propSel.createEl('option', { text: p.name, attr: { value: p.name } });
					if (p.name === f.property) opt.selected = true;
				}

				const valSel = row.createEl('select', { cls: 'db-select' });
				const curProp = this.db.properties.find(p => p.name === f.property);
				if (curProp?.options) {
					for (const opt of curProp.options) {
						const optEl = valSel.createEl('option', { text: opt.value, attr: { value: opt.value } });
						if (opt.value === f.value) optEl.selected = true;
					}
				}

				propSel.addEventListener('change', () => {
					f.property = propSel.value;
					const prop = this.db.properties.find(p => p.name === f.property);
					f.value = prop?.options?.[0]?.value ?? '';
					renderFilters();
				});
				valSel.addEventListener('change', () => { f.value = valSel.value; });

				const del = row.createDiv({ cls: 'db-manage-del' });
				del.setText('×');
				del.addEventListener('click', () => {
					filters.splice(i, 1);
					renderFilters();
				});
			}
		};

		const addFilterBtn = contentEl.createEl('button', { text: '+ Add filter', cls: 'db-btn db-modal-filter-add' });
		addFilterBtn.addEventListener('click', () => {
			if (selectProps.length === 0) return;
			const firstProp = selectProps[0]!;
			filters.push({ property: firstProp.name, value: firstProp.options?.[0]?.value ?? '' });
			renderFilters();
		});

		const submitBtn = contentEl.createEl('button', { text: 'Create', cls: 'db-btn db-btn-primary db-modal-submit' });
		submitBtn.addEventListener('click', () => {
			if (!name.trim()) return;
			const firstSelect = this.db.properties.find(p => p.type === 'select');
			this.onSave({
				id: generateId(),
				name: name.trim(),
				view: viewType,
				groupBy: firstSelect?.name,
				sortBy: 'name',
				sortOrder: 'asc',
				filters: filters.filter(f => f.property && f.value),
				hiddenProperties: [],
			});
			this.close();
		});

		nameInput.addEventListener('keydown', (e) => {
			if (e.key === 'Enter') submitBtn.click();
		});

		setTimeout(() => nameInput.focus(), 50);
	}

	onClose(): void {
		this.contentEl.empty();
	}
}
