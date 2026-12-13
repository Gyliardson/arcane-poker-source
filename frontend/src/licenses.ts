import { LicenseCatalog } from './institutional/LicenseCatalog';
import { mountInstitution } from './institutional/mount';

void mountInstitution(LicenseCatalog, copy => `${copy.licenses.title} | Arcane Poker`);
