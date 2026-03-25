import { Plugin, TFolder, TFile, TextFileView, WorkspaceLeaf, Notice } from 'obsidian';
import { parseDatabase, serializeDatabase, Database } from './types';
import { DataService } from './data-service';
import { renderBoard } from './board-renderer';

const VIEW_TYPE = 'database-view';
const FILE_EXT = 'dbview';

class DatabaseFileView extends TextFileView {
	private db: Database;
	private dataService: DataService;

	constructor(leaf: WorkspaceLeaf, private plugin: DatabaseViewsPlugin) {
		super(leaf);
		this.dataService = new DataService(this.app);
	}

	getViewType(): string {
		return VIEW_TYPE;
	}

	getDisplayText(): string {
		return this.file?.basename ?? 'Database';
	}

	getIcon(): string {
		return 'database';
	}

	getViewData(): string {
		return serializeDatabase(this.db);
	}

	setViewData(data: string): void {
		this.db = parseDatabase(data);
		this.render();
	}

	clear(): void {
		this.db = parseDatabase('');
		this.contentEl.empty();
	}

	private render(): void {
		if (!this.file) return;
		renderBoard(this.contentEl, this.db, this.dataService, this.app, this.file);
	}
}

export default class DatabaseViewsPlugin extends Plugin {
	async onload() {
		this.registerView(VIEW_TYPE, (leaf) => new DatabaseFileView(leaf, this));
		this.registerExtensions([FILE_EXT], VIEW_TYPE);

		this.registerEvent(
			this.app.workspace.on('file-menu', (menu, abstractFile) => {
				if (abstractFile instanceof TFolder) {
					menu.addItem((item) => {
						item.setTitle('Add Database').setIcon('database').onClick(() => this.createDatabase(abstractFile));
					});
				}
			})
		);
	}

	private async createDatabase(folder: TFolder): Promise<void> {
		const name = 'Database';
		let path = `${folder.path}/${name}.${FILE_EXT}`;
		let i = 1;
		while (this.app.vault.getAbstractFileByPath(path)) {
			path = `${folder.path}/${name} ${i}.${FILE_EXT}`;
			i++;
		}

		const db: Database = {
			properties: [],
			records: [],
			view: 'table',
			sortBy: 'name',
			sortOrder: 'asc',
		};

		await this.app.vault.create(path, serializeDatabase(db));
		const file = this.app.vault.getAbstractFileByPath(path);
		if (file instanceof TFile) {
			await this.app.workspace.getLeaf(false).openFile(file);
		}
		new Notice('Database created');
	}

	onunload() {}
}
