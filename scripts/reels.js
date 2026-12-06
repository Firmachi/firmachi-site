/* The reels in the home page carousel, in the order they appear there.
   Twelve of them now, each with a real `video` URL, so the player opens the
   film rather than its "not uploaded" empty state.

   Two things to keep in step when you touch this file. The markup carries its
   own <article data-reel> and <button data-dot> per entry on all three home
   pages, so adding a reel here means adding a slide and a dot there too, plus
   a VideoObject in that page's ItemList. And main.js imports this module with
   a ?v= key: /scripts/* is cached immutable for a year, so an edit here that
   does not come with a bumped key reaches nobody. */

export const REELS = [
  {
    id: 'coke-studio',
    kicker: 'Music · Commercial',
    title: 'Coke Studio',
    poster: '/assets/reel-stage-mic.webp',
    video: 'https://vimeo.com/873202027?fl=pl&fe=sh',
  },
  {
    id: 'dargo-road',
    kicker: 'Commercial',
    title: 'Haval Dargo — в дороге',
    poster: '/assets/reel-landscape-car.webp',
    video: 'https://vimeo.com/1010870590?fl=pl&fe=sh',
  },
  {
    id: 'exeed',
    kicker: 'Commercial',
    title: 'Exeed',
    poster: '/assets/reel-bts-photoshoot.webp',
    video: 'https://vimeo.com/899752696?fl=pl&fe=sh',
  },
  {
    id: 'planettu',
    kicker: 'Music video',
    title: 'Planettu — Время без забот',
    poster: '/assets/reel-planettu.webp',
    video: 'https://vimeo.com/873210809?fl=pl&fe=sh',
  },
  {
    id: 'coca-cola-ny',
    kicker: 'Commercial',
    title: 'Coca-Cola — New Year',
    poster: '/assets/reel-coca-cola-ny.webp',
    video: 'https://vimeo.com/665129567?fl=pl&fe=sh',
  },
  {
    id: 'moldanazar',
    kicker: 'Music video',
    title: 'Moldanazar — Tek ekeymiz gana',
    poster: '/assets/reel-moldanazar.webp',
    video: 'https://www.youtube.com/watch?v=EiFkxj5K4Q4',
  },
  {
    id: 'aifc',
    kicker: 'Brand film',
    title: 'AIFC',
    poster: '/assets/reel-aifc.webp',
    video: 'https://vimeo.com/1117158148?fl=pl&fe=sh',
  },
  {
    id: 'givenchy',
    kicker: 'Commercial',
    title: 'Givenchy',
    poster: '/assets/reel-givenchy.webp',
    video: 'https://vimeo.com/823238902?fl=pl&fe=sh',
  },
  {
    id: 'sportqory',
    kicker: 'Brand video',
    title: 'SportQory',
    poster: '/assets/reel-sportqory.webp',
    video: 'https://vimeo.com/737061611?fl=pl&fe=sh',
  },
  {
    id: 'lc-waikiki-nauryz',
    kicker: 'Commercial',
    title: 'LC Waikiki — Наурыз',
    poster: '/assets/reel-lc-waikiki.webp',
    video: 'https://vimeo.com/1070919507?fl=pl&fe=sh',
  },
  {
    id: 'haval-h7',
    kicker: 'Commercial',
    title: 'HAVAL H7',
    poster: '/assets/reel-haval-h7.webp',
    video: 'https://vimeo.com/1238682146?fl=pl&fe=sh',
  },
  {
    id: 'tabys-insight',
    kicker: 'AI production',
    title: 'Tabys Pro — Insight',
    poster: '/assets/work/tabys-insight.webp',
    video: 'https://vimeo.com/1250565946?fl=pl&fe=sh',
  },
];
