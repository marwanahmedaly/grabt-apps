// A place's logo (owner, 13 Dec 2026): its own picture when one was added, otherwise the business logo.
import {businessOf} from './settings-data.js';
import {keptPicture} from './picture.js';

const SAMPLE_OLAYA = new URL('../areas/shop/img/brands/brand-alnoor.svg', import.meta.url).href;
const SAMPLE_BUSINESS = new URL('../areas/shop/img/brands/brand-alnoor.svg', import.meta.url).href;
export const DRAFT_KEY = 'grabt.placeLogo.draft';
export const businessLogo = () => { const l = businessOf().logo; return l === 'sample' ? SAMPLE_BUSINESS : l === 'upload' ? keptPicture('grabt.businessLogo.saved') || '' : ''; };
export const ownLogo = b => b.logoPicture || (b.logo === 'al-noor-logo.png' ? SAMPLE_OLAYA : '');
export const placeLogo = b => ownLogo(b) || businessLogo();
