// Adds an Actor that the public Store API does not list yet (new Actors can take a while to be indexed) to data/store.json,
// built from the Actor's own API record. Remove this step once `node scripts/fetch-assets.mjs` returns the Actor.
// Run: node scripts/add-store-entry.mjs <actorId>   (reads APIFY_TOKEN from d:\PANIX\.env itself)
import fs from 'node:fs';
const [id] = process.argv.slice(2);
const token = fs.readFileSync('d:/PANIX/.env', 'utf8').match(/^APIFY_TOKEN=(.*)$/m)[1].trim().replace(/^"|"$/g, '');
const a = (await (await fetch(`https://api.apify.com/v2/acts/${id}`, { headers: { Authorization: 'Bearer ' + token } })).json()).data;
const store = JSON.parse(fs.readFileSync('data/store.json', 'utf8'));
const ref = store[0];
const pricing = (a.pricingInfos || []).slice(-1)[0];
const entry = {
  id: a.id, title: a.title, name: a.name, username: 'panix', description: a.description, pictureUrl: a.pictureUrl,
  userPictureUrl: ref.userPictureUrl, userFullName: ref.userFullName, notice: 'NONE', categories: a.categories || [], isVerified: true,
  currentPricingInfo: pricing, stats: { publicActorRunStats30Days: a.stats?.publicActorRunStats30Days || {} },
  url: `https://apify.com/panix/${a.name}`,
};
const i = store.findIndex(x => x.name === a.name);
if (i >= 0) store[i] = entry; else store.push(entry);
fs.writeFileSync('data/store.json', JSON.stringify(store, null, 2));
console.log('store entry', a.name, entry.title, '|', (a.description || '').length, 'chars');
