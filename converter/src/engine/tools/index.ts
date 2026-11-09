import { numberTools } from './numbers';
import { timeTools } from './time';
import { colourTools } from './colour';
import { textTools } from './text';
import { coordTools } from './coords';
import { photoTools } from './photo';
import { travelTools } from './travel';
import { homeTools } from './everyday';
import { scienceTools } from './science';
import { currencyTools } from './currency';
import type { Tool } from './util';

export const GROUP_ORDER = ['Money', 'Numbers', 'Time and dates', 'Colour and text', 'Place and navigation', 'Photography and astronomy', 'Air, sea and sport', 'Home, size and screen', 'Electrical, health and lab'];
export const TOOLS: Tool[] = [...currencyTools, ...numberTools, ...timeTools, ...colourTools, ...textTools, ...coordTools, ...photoTools, ...travelTools, ...homeTools, ...scienceTools];
export const getTool = (id: string) => TOOLS.find((t) => t.id === id);
export const toolsByGroup = () => GROUP_ORDER.map((g) => ({ group: g, tools: TOOLS.filter((t) => t.group === g) })).filter((g) => g.tools.length);
export * from './util';
