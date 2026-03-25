import { Database, DbRecord, Property, contrastColor, toArray, sortByOptionOrder } from '../types';
import { showCardMenu } from '../data-service';
import { RenderContext } from '../board-renderer';

export function renderGallery(el: HTMLElement, ctx: RenderContext): void {
	const { db, sorted, dataService, app, save } = ctx;

	const grid = el.createDiv({ cls: 'db-gallery' });

	for (const record of sorted) {
		const cardEl = grid.createDiv({ cls: 'db-gallery-card' });

		cardEl.addEventListener('click', () => {
			dataService.openOrCreateNote(record, ctx.file, db);
		});

		cardEl.addEventListener('contextmenu', (e) => {
			e.preventDefault();
			showCardMenu(e, record, db, app, save);
		});

		const coverEl = cardEl.createDiv({ cls: 'db-gallery-cover' });
		if (record.cover) {
			const imgSrc = dataService.getImageSrc(record.cover);
			if (imgSrc) {
				coverEl.createEl('img', { attr: { src: imgSrc, loading: 'lazy' } });
			} else {
				renderPlaceholder(coverEl, record.name);
			}
		} else {
			renderPlaceholder(coverEl, record.name);
		}

		const body = cardEl.createDiv({ cls: 'db-gallery-body' });

		const titleEl = body.createDiv({ cls: 'db-gallery-title' });
		titleEl.setText(record.name || 'Untitled');
		if (record.note) titleEl.addClass('db-has-note');

		const propsEl = body.createDiv({ cls: 'db-gallery-props' });
		const hidden = ctx.hiddenProperties || [];
		for (const prop of db.properties.filter(p => !hidden.includes(p.name)).slice(0, 3)) {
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
					continue;
				}
				tag.setText(val);
			}
		}
	}
}

function renderPlaceholder(el: HTMLElement, name: string): void {
	el.addClass('db-gallery-placeholder');
	el.createSpan({ cls: 'db-gallery-initial', text: (name || '?').charAt(0).toUpperCase() });
}
