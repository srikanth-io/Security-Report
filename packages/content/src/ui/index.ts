// UI strings for the web app, split by area so each screen group owns one file.
import { common } from './common';
import { home } from './home';
import { settings } from './settings';
import { engagement } from './engagement';
import { finding } from './finding';
import { kit } from './kit';

export const ui = { common, home, settings, engagement, finding, kit } as const;
export type Ui = typeof ui;
