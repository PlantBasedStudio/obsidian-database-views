import { App, TFile, Menu, setIcon } from 'obsidian';
import { Database, ViewType, DbRecord, SavedView, generateId, sortRecords, applyFilters, getActiveView } from './types';
import { DataService, AddPropertyModal, CreateViewModal } from './data-service';
import { renderKanban } from './views/kanban';
import { renderTable } from './views/table';
import { renderList } from './views/list';
import { renderGallery } from './views/gallery';

const VIEW_META: { type: ViewType; icon: string; label: string }[] = [
	{ type: 'table', icon: 'table', label: 'Table' },
	{ type: 'kanban', icon: 'columns-3', label: 'Kanban' },
	{ type: 'list', icon: 'list', label: 'List' },
	{ type: 'gallery', icon: 'layout-grid', label: 'Gallery' },
];

export interface RenderContext {
	db: Database;
	sorted: DbRecord[];
	dataService: DataService;
	app: App;
	file: TFile;
	save: () => Promise<void>;
	hiddenProperties: string[];
}

export function renderBoard(
	el: HTMLElement,
	db: Database,
	dataService: DataService,
	app: App,
	file: TFile,
): void {
	el.empty();
	el.addClass('db-root');

	const save = () => dataService.save(file, db);
	const activeView = getActiveView(db);

	const currentView = activeView?.view ?? db.view;
	const currentGroupBy = activeView?.groupBy ?? db.groupBy;
	const currentSortBy = activeView?.sortBy ?? db.sortBy;
	const currentSortOrder = activeView?.sortOrder ?? db.sortOrder;
	const currentFilters = activeView?.filters ?? [];
	const hiddenProperties = activeView?.hiddenProperties ?? [];

	let filtered = applyFilters(db.records, currentFilters);
	const sorted = sortRecords(filtered, currentSortBy, currentSortOrder, db.properties);

	const ctx: RenderContext = { db, sorted, dataService, app, file, save, hiddenProperties };

	const topBar = el.createDiv({ cls: 'db-topbar' });

	const tabs = topBar.createDiv({ cls: 'db-view-tabs' });

	const allTab = tabs.createDiv({ cls: `db-view-tab${!activeView ? ' db-view-tab-active' : ''}` });
	allTab.setText('All');
	allTab.addEventListener('click', async () => {
		db.activeViewId = undefined;
		await save();
	});

	if (db.savedViews) {
		for (const sv of db.savedViews) {
			const tab = tabs.createDiv({ cls: `db-view-tab${sv.id === db.activeViewId ? ' db-view-tab-active' : ''}` });
			tab.setText(sv.name);
			tab.addEventListener('click', async () => {
				db.activeViewId = sv.id;
				await save();
			});
			tab.addEventListener('contextmenu', (e) => {
				e.preventDefault();
				const menu = new Menu();
				menu.addItem(item => {
					item.setTitle('Delete view').setIcon('trash-2').onClick(async () => {
						db.savedViews = db.savedViews?.filter(v => v.id !== sv.id);
						if (db.activeViewId === sv.id) db.activeViewId = undefined;
						await save();
					});
				});
				menu.showAtMouseEvent(e);
			});
		}
	}

	const addTab = tabs.createDiv({ cls: 'db-view-tab db-view-tab-add' });
	setIcon(addTab, 'plus');
	addTab.addEventListener('click', () => {
		new CreateViewModal(app, db, async (sv) => {
			if (!db.savedViews) db.savedViews = [];
			db.savedViews.push(sv);
			db.activeViewId = sv.id;
			await save();
		}).open();
	});

	const toolbar = el.createDiv({ cls: 'db-toolbar' });

	const left = toolbar.createDiv({ cls: 'db-toolbar-left' });
	left.createSpan({ cls: 'db-toolbar-count', text: `${sorted.length} item${sorted.length !== 1 ? 's' : ''}` });

	const addRecordBtn = left.createEl('button', { cls: 'db-btn db-btn-primary' });
	setIcon(addRecordBtn, 'plus');
	addRecordBtn.createSpan({ text: 'Add' });
	addRecordBtn.addEventListener('click', async () => {
		const newRecord: DbRecord = { id: generateId(), name: '', values: {} };
		if (currentFilters.length > 0) {
			for (const f of currentFilters) {
				newRecord.values[f.property] = f.value;
			}
		}
		db.records.push(newRecord);
		await save();
	});

	const right = toolbar.createDiv({ cls: 'db-toolbar-right' });

	right.createSpan({ cls: 'db-toolbar-label', text: 'Sort' });
	const sortSelect = right.createEl('select', { cls: 'db-select' });
	const sortManualOpt = sortSelect.createEl('option', { text: 'Manual', attr: { value: '_manual' } });
	if (currentSortBy === '_manual') sortManualOpt.selected = true;
	const sortNameOpt = sortSelect.createEl('option', { text: 'Name', attr: { value: 'name' } });
	if (currentSortBy === 'name') sortNameOpt.selected = true;
	for (const prop of db.properties) {
		const opt = sortSelect.createEl('option', { text: prop.name, attr: { value: prop.name } });
		if (prop.name === currentSortBy) opt.selected = true;
	}
	sortSelect.addEventListener('change', async () => {
		if (activeView) activeView.sortBy = sortSelect.value;
		else db.sortBy = sortSelect.value;
		await save();
	});

	const orderBtn = right.createEl('button', { cls: 'db-btn db-btn-icon' });
	setIcon(orderBtn, currentSortOrder === 'asc' ? 'arrow-up' : 'arrow-down');
	orderBtn.addEventListener('click', async () => {
		const newOrder = currentSortOrder === 'asc' ? 'desc' : 'asc';
		if (activeView) activeView.sortOrder = newOrder;
		else db.sortOrder = newOrder;
		await save();
	});

	if (currentView === 'kanban' || currentView === 'list') {
		right.createSpan({ cls: 'db-toolbar-label', text: 'Group' });
		const groupSelect = right.createEl('select', { cls: 'db-select' });
		const selectProps = db.properties.filter(p => p.type === 'select');

		if (selectProps.length === 0) {
			groupSelect.createEl('option', { text: 'None', attr: { disabled: 'true' } });
			groupSelect.disabled = true;
		} else {
			for (const prop of selectProps) {
				const opt = groupSelect.createEl('option', { text: prop.name, attr: { value: prop.name } });
				if (prop.name === currentGroupBy) opt.selected = true;
			}
		}

		groupSelect.addEventListener('change', async () => {
			if (activeView) activeView.groupBy = groupSelect.value;
			else db.groupBy = groupSelect.value;
			await save();
		});
	}

	const moreBtn = right.createDiv({ cls: 'db-toolbar-btn', attr: { 'aria-label': 'Options' } });
	setIcon(moreBtn, 'more-vertical');
	moreBtn.addEventListener('click', (e) => {
		const menu = new Menu();

		menu.addItem(item => {
			item.setTitle('Add property').setIcon('plus').onClick(() => {
				new AddPropertyModal(app, async (name, type) => {
					db.properties.push({ id: generateId(), name, type, options: type === 'select' ? [] : undefined });
					await save();
				}).open();
			});
		});

		menu.addSeparator();

		for (const prop of db.properties) {
			const isHidden = hiddenProperties.includes(prop.name);
			menu.addItem(item => {
				item.setTitle(prop.name);
				if (!isHidden) item.setIcon('check');
				item.onClick(async () => {
					if (activeView) {
						if (isHidden) {
							activeView.hiddenProperties = activeView.hiddenProperties.filter(n => n !== prop.name);
						} else {
							activeView.hiddenProperties.push(prop.name);
						}
					}
					await save();
				});
			});
		}

		menu.showAtMouseEvent(e);
	});

	const viewSwitcher = right.createDiv({ cls: 'db-view-switcher' });
	for (const meta of VIEW_META) {
		const btn = viewSwitcher.createDiv({
			cls: `db-toolbar-btn${currentView === meta.type ? ' db-toolbar-btn-active' : ''}`,
			attr: { 'aria-label': meta.label },
		});
		setIcon(btn, meta.icon);
		btn.addEventListener('click', async () => {
			if (activeView) activeView.view = meta.type;
			else db.view = meta.type;
			if ((meta.type === 'kanban' || meta.type === 'list') && !currentGroupBy) {
				const first = db.properties.find(p => p.type === 'select');
				if (first) {
					if (activeView) activeView.groupBy = first.name;
					else db.groupBy = first.name;
				}
			}
			await save();
		});
	}

	const content = el.createDiv({ cls: 'db-content' });

	if (sorted.length === 0 && db.records.length === 0 && db.properties.length === 0) {
		const empty = content.createDiv({ cls: 'db-empty' });
		empty.createEl('p', { text: 'Empty database.' });
		empty.createEl('p', { text: 'Click "Add" to create a record.', cls: 'db-empty-hint' });
		return;
	}

	const renderers: Record<ViewType, () => void> = {
		table: () => renderTable(content, ctx),
		kanban: () => renderKanban(content, ctx),
		list: () => renderList(content, ctx),
		gallery: () => renderGallery(content, ctx),
	};

	renderers[currentView]();
}
