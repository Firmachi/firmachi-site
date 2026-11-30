/* Импорты несут тот же ключ ?v=, что и ссылки в разметке, и это обязательно.
   _headers отдаёт /scripts/* с max-age=31536000, immutable. Ключ в HTML версионирует
   только main.js; файлы, которые он импортирует, живут по собственным адресам и
   без ключа останутся в кэше на год. Меняете reels.js, carousel.js или player.js —
   поднимаете ключ разом в разметке и здесь, иначе вернувшийся посетитель получит
   новую разметку со старым модулем. Ровно так сломалась карусель 30.11.2026:
   одиннадцать слайдов против девяти записей в кэшированном reels.js. */
import { REELS } from './reels.js?v=20261130b';
import { createCarousel } from './carousel.js?v=20261130b';
import { createPlayer } from './player.js?v=20261130b';

const reelsRoot = document.querySelector('[data-reels]');
const playerRoot = document.querySelector('[data-player]');

if (reelsRoot && playerRoot) {
  let carousel;

  const player = createPlayer({
    root: playerRoot,
    reels: REELS,
    /* Stepping inside the player drags the carousel along, so closing it
       leaves the page on the reel the visitor was last looking at. */
    onStep: (index) => carousel.goTo(index),
  });

  carousel = createCarousel({
    root: reelsRoot,
    onActivate: (index) => player.open(index),
  });
}
