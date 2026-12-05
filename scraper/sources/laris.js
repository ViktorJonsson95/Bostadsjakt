import { getHtml, listing, abs, clean } from '../lib.js';

// Laris har bara bostäder i Malmö (Möllan och Kirseberg). Listan är tom när inget är ledigt.
const URL = 'https://laris.se/lediga-lagenheter';

export default {
  id: 'laris',
  name: 'Laris Fastigheter',
  url: URL,
  async fetch() {
    const $ = await getHtml(URL);
    if (!/Lediga lägenheter/i.test($('h1, h2, h3, h4, title').text())) throw new Error('Laris: kunde inte tolka sidan');
    return $('.row').filter((_, el) => /Adress:/.test($(el).text())).map((_, el) => {
      const r = $(el);
      const text = r.find('.column').last().text();
      // Rader som "Hyra: 19314 kr/mån".
      const field = (label) => clean(text.match(new RegExp(`${label}:\\s*([^\\n]+)`))?.[1]);
      const address = field('Adress');
      const size = field('Storlek'); // "139,3 kvm, 5 rok"
      const href = r.find('h4 a').attr('href') || r.find('a').attr('href');
      const img = r.find('img').attr('src');
      return listing('laris', {
        id: (href || '').replace(/^\//, '') || address,
        address,
        city: 'Malmö',
        rooms: size.match(/(\d+(?:[.,]\d+)?)\s*(rok|rum)/i)?.[1],
        size: size.match(/([\d,.]+)\s*kvm/i)?.[1],
        rent: field('Hyra'),
        moveIn: field('Inflyttning'),
        title: clean(r.find('h4').text()),
        url: abs(href, URL),
        image: img ? abs(img, URL) : null,
      });
    }).get();
  },
};
