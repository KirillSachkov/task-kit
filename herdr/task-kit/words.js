// Both languages stand side by side, as in the program itself.
import place from './place.js';

const ru = place.lang === 'ru';
export const L = (en, r) => (ru ? r : en);
export const agoText = ([n, unit]) => (unit === 'now' ? L('now', 'сейчас') : L(`${n} ${{ min: 'min', hour: 'h', day: 'd', month: 'mo' }[unit]}`, `${n} ${{ min: 'мин', hour: 'ч', day: 'дн', month: 'мес' }[unit]}`));
export const choiceText = c => c.name ?? (c.role === 'done' ? L('Done', 'Готово') : L('Open', 'Открыта'));
export const stateText = s => ({ works: L('works', 'работает'), asks: L('asks you', 'спрашивает'), broke: L('broke off', 'прервался'), rests: L('has finished', 'закончил') })[s];
