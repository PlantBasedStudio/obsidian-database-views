export type ViewType = 'kanban' | 'table' | 'list' | 'gallery';
export type PropertyType = 'text' | 'select' | 'number' | 'link';

export interface SelectOption {
	value: string;
	color: string;
}

export interface Property {
	id: string;
	name: string;
	type: PropertyType;
	options?: SelectOption[];
}

export interface DbRecord {
	id: string;
	name: string;
	values: Record<string, any>;
	cover?: string;
	note?: string;
}

export interface ViewFilter {
	property: string;
	value: string;
}

export interface SavedView {
	id: string;
	name: string;
	view: ViewType;
	groupBy?: string;
	sortBy: string;
	sortOrder: 'asc' | 'desc';
	filters: ViewFilter[];
	hiddenProperties: string[];
}

export interface Database {
	properties: Property[];
	records: DbRecord[];
	view: ViewType;
	groupBy?: string;
	sortBy: string;
	sortOrder: 'asc' | 'desc';
	savedViews?: SavedView[];
	activeViewId?: string;
	customColors?: string[];
}

export const PRESET_COLORS = [
	'#f87171', '#fb923c', '#fbbf24', '#a3e635', '#34d399',
	'#22d3ee', '#60a5fa', '#a78bfa', '#f472b6', '#94a3b8',
];

export function generateId(): string {
	return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

export function parseDatabase(source: string): Database {
	try {
		const data = JSON.parse(source);
		return {
			properties: Array.isArray(data.properties) ? data.properties : [],
			records: Array.isArray(data.records) ? data.records : [],
			view: data.view || 'table',
			groupBy: data.groupBy,
			sortBy: data.sortBy || 'name',
			sortOrder: data.sortOrder || 'asc',
			savedViews: Array.isArray(data.savedViews) ? data.savedViews : [],
			activeViewId: data.activeViewId,
			customColors: Array.isArray(data.customColors) ? data.customColors : [],
		};
	} catch {
		return { properties: [], records: [], view: 'table', sortBy: 'name', sortOrder: 'asc', savedViews: [] };
	}
}

export function serializeDatabase(db: Database): string {
	return JSON.stringify(db, null, '\t');
}

export function contrastColor(hex: string): string {
	const c = hex.replace('#', '');
	const r = parseInt(c.substring(0, 2), 16);
	const g = parseInt(c.substring(2, 4), 16);
	const b = parseInt(c.substring(4, 6), 16);
	return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.5 ? '#1e1e1e' : '#ffffff';
}

export function toArray(val: any): string[] {
	if (val == null) return [];
	if (Array.isArray(val)) return val.map(String);
	return [String(val)];
}

export function sortByOptionOrder(values: string[], prop: Property): string[] {
	if (!prop.options || prop.options.length === 0) return values;
	const order = new Map(prop.options.map((o, i) => [o.value, i]));
	return [...values].sort((a, b) => (order.get(a) ?? 999) - (order.get(b) ?? 999));
}

export function sortRecords(records: DbRecord[], sortBy: string, sortOrder: 'asc' | 'desc', properties?: Property[]): DbRecord[] {
	if (sortBy === '_manual') return [...records];

	let optionOrder: Map<string, number> | null = null;
	if (sortBy !== 'name' && properties) {
		const prop = properties.find(p => p.name === sortBy);
		if (prop?.type === 'select' && prop.options && prop.options.length > 0) {
			optionOrder = new Map();
			for (let i = 0; i < prop.options.length; i++) {
				optionOrder.set(prop.options[i]!.value, i);
			}
		}
	}

	return [...records].sort((a, b) => {
		const va = sortBy === 'name' ? a.name : (a.values[sortBy] ?? '');
		const vb = sortBy === 'name' ? b.name : (b.values[sortBy] ?? '');

		let cmp: number;
		if (optionOrder) {
			const firstA = Array.isArray(va) ? va[0] : va;
			const firstB = Array.isArray(vb) ? vb[0] : vb;
			const idxA = optionOrder.get(String(firstA)) ?? 999;
			const idxB = optionOrder.get(String(firstB)) ?? 999;
			cmp = idxA - idxB;
		} else {
			const sa = Array.isArray(va) ? va.join(', ') : String(va);
			const sb = Array.isArray(vb) ? vb.join(', ') : String(vb);
			cmp = sa.localeCompare(sb);
		}

		return sortOrder === 'desc' ? -cmp : cmp;
	});
}

export function applyFilters(records: DbRecord[], filters: ViewFilter[]): DbRecord[] {
	if (!filters || filters.length === 0) return records;
	return records.filter(r => {
		return filters.every(f => {
			const val = r.values[f.property];
			if (val == null) return false;
			if (Array.isArray(val)) return val.includes(f.value);
			return String(val) === f.value;
		});
	});
}

export function getActiveView(db: Database): SavedView | null {
	if (!db.activeViewId || !db.savedViews) return null;
	return db.savedViews.find(v => v.id === db.activeViewId) ?? null;
}
