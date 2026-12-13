import { AboutFolio } from './institutional/AboutFolio';
import { mountInstitution } from './institutional/mount';

void mountInstitution(AboutFolio, copy => copy.approved['about.title']);
