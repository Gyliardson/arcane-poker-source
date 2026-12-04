import type { Catalog } from '../../translate';

const domains = import.meta.glob<Catalog>(['./*.json', '!./about.json'], { eager: true, import: 'default' });
export default Object.assign({}, ...Object.values(domains)) as Catalog;
