import { esc,icon,button } from './ui.js';
import { products } from './forms.js';
function productArt(type) {
  const arts={
    bat:`<g transform="rotate(28 130 95)"><rect x="119" y="17" width="13" height="66" rx="5" fill="#5a4435"/><path d="M119 76q-10 11-10 21v65q0 9 16 9t17-9V97q0-10-10-21Z" fill="#d7ad72" stroke="#a27b46" stroke-width="2"/><path d="M117 95v64m7-68v69m8-65v61" stroke="#bd9157" opacity=".8"/><path d="M112 111h27v19h-27Z" fill="#c53d43"/><path d="M118 116h15m-15 6h15" stroke="#fff" stroke-width="2"/></g>`,
    ball:`<circle cx="125" cy="97" r="57" fill="#a72932"/><circle cx="119" cy="89" r="49" fill="#bf3740"/><path d="M93 49q28 30 44 94m-37-97q27 34 44 94" fill="none" stroke="#f3cfac" stroke-width="2" stroke-dasharray="3 3"/><path d="M90 51q31 37 43 91m-30-97q29 34 43 94" fill="none" stroke="#84202a" stroke-width="2"/>`,
    gloves:`<g transform="rotate(-12 125 100)" fill="#f4f3e8" stroke="#b9b6a8" stroke-width="2"><path d="M79 143 73 98q-3-12 5-15 7-1 11 15l3-42q1-9 8-8 8 1 7 12l-1 31 5-46q1-9 9-7 7 1 6 12l-2 42 7-40q2-9 9-7 7 2 5 13l-5 42 8-28q3-8 9-5 7 3 4 13l-12 54-12 23Z"/><path d="m88 110 52 8m-49-17 48 8" stroke="#c73d43" stroke-width="5"/><path d="m80 140 61 10-4 17-58-9Z" fill="#c73d43"/></g>`,
    pads:`<g transform="rotate(13 125 100)"><path d="M88 39q37-18 72 0l-7 116q-29 18-58 0Z" fill="#f3f0df" stroke="#b6b1a0" stroke-width="2"/><path d="M100 47v99m13-104v111m13-112v113m14-108v101" stroke="#c6c1ad" stroke-width="5" stroke-linecap="round"/><path d="M92 66q32-10 65 0m-62 66q28-8 60 0" fill="none" stroke="#c63c43" stroke-width="8"/></g>`
  };
  return `<svg viewBox="0 0 250 190" aria-hidden="true">${arts[type]||''}</svg>`;
}
export function storePage(s,ui) {
  return `<main class="main-wrap"><div class="page-heading"><div><div class="eyebrow">CRICKET EQUIPMENT</div><h1>Cricket store</h1><p>Browse cricket essentials and manage your demo cart.</p></div>${button('Cart ('+Object.values(ui.cart).reduce((a,b)=>a+b,0)+')','cart','bag','btn btn-outline')}</div>
  <div class="product-grid">${products.map((p,i)=>`<article class="product-card"><div class="product-art art-${i}">${productArt(p.icon)}</div><div class="product-info"><div class="eyebrow">${esc(p.category)}</div><h3>${esc(p.name)}</h3><div class="product-bottom"><b>$${p.price}</b>${button('Add to cart','cartAdd','plus','btn btn-small btn-outline',`data-id="${p.id}"`)}</div></div></article>`).join('')}</div></main>`;
}
