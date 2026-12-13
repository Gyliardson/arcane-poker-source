import '@fontsource/alfa-slab-one/latin-400.css';
import '@fontsource/im-fell-english/latin-400.css';
import '@fontsource/im-fell-english-sc/latin-400.css';
import { CreditsFolio } from './institutional/CreditsFolio';
import { mountInstitution } from './institutional/mount';

void mountInstitution(CreditsFolio, copy => `${copy.credits.title} | Arcane Poker`);
