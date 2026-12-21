import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  formatPrice,
  formatProductPrice,
  HERO_PRODUCTS,
  PRODUCTS,
  SPATIAL_TILES,
} from './catalog';

test('catalog has unique IDs, SKUs, and non-duplicated studio images', () => {
  const ids = new Set<string>();
  const skus = new Set<string>();
  const studioImages = new Set<string>();

  for (const item of PRODUCTS) {
    assert.equal(ids.has(item.id), false, `Duplicate product id: ${item.id}`);
    assert.equal(skus.has(item.sku), false, `Duplicate SKU: ${item.sku}`);
    assert.equal(
      studioImages.has(item.studioImage),
      false,
      `Duplicate primary studioImage: ${item.studioImage} (${item.id})`,
    );
    ids.add(item.id);
    skus.add(item.sku);
    studioImages.add(item.studioImage);
  }
});

test('all watches cost 130 Bs and formatPrice renders Bs currency', () => {
  const watches = PRODUCTS.filter(
    (item) => item.category === 'relojeria' || item.id === 'duo-reloj-trebol-oro-rosa',
  );
  assert.equal(watches.length, 6);
  for (const watch of watches) {
    assert.equal(watch.priceCents, 13000, `Unexpected price for watch: ${watch.id}`);
    assert.equal(formatPrice(watch.priceCents), '130 Bs');
  }
});

test('updated joyeria, bisuteria, skin care, and lip items match requested names and prices', () => {
  const byId = new Map(PRODUCTS.map((p) => [p.id, p]));

  const labiales = byId.get('coleccion-12-labiales-mate');
  assert.ok(labiales);
  assert.equal(labiales.priceCents, 3000);
  assert.equal(formatProductPrice(labiales), '30 Bs c/u');

  const setGloss = byId.get('set-mocaallure-glowy');
  assert.ok(setGloss);
  assert.equal(setGloss.shortName, 'Set De Gloss');
  assert.equal(setGloss.priceCents, 8000);

  const gloss = byId.get('brillo-labial-coral-rosa');
  assert.ok(gloss);
  assert.equal(gloss.shortName, 'Gloss');
  assert.equal(gloss.priceCents, 4000);

  const talisman = byId.get('pulsera-plata-talisman');
  assert.ok(talisman);
  assert.equal(talisman.priceCents, 8000);

  const charms = byId.get('coleccion-pulseras-charms');
  assert.ok(charms);
  assert.equal(charms.shortName, 'Pulseras Charms');
  assert.equal(charms.priceCents, 8000);
  assert.equal(charms.name.includes('x4'), false);

  const collares = byId.get('set-corazon-aco-inox');
  assert.ok(collares);
  assert.equal(collares.shortName, 'Collares Acero Inoxidable');
  assert.equal(collares.priceCents, 3000);

  for (const bisuteriaId of ['joyero-organizador-negro', 'joyero-terciopelo-rosa']) {
    const item = byId.get(bisuteriaId);
    assert.ok(item);
    assert.equal(item.shortName, 'Bisutería');
    assert.equal(formatProductPrice(item), 'Precio Variado');
  }

  const skinCare = byId.get('set-sadoer-collagen-sakura');
  assert.ok(skinCare);
  assert.equal(skinCare.shortName, 'Skin Care');
  assert.equal(skinCare.priceCents, 15000);
});

test('updated skincare, bolsos, labiales, and capilar items match requested names and prices', () => {
  const byId = new Map(PRODUCTS.map((p) => [p.id, p]));

  const expectedItems: Array<{
    id: string;
    shortName: string;
    priceCents: number;
    formatted: string;
  }> = [
    {
      id: 'rutina-b5-aloe-vera',
      shortName: 'Espuma De Limpieza Facial y Crema De Aloe Vera',
      priceCents: 25000,
      formatted: '250 Bs',
    },
    {
      id: 'duo-sadoer-vitamina-ce',
      shortName: 'Espuma De Limpieza Facial y Crema Vitamina E',
      priceCents: 25000,
      formatted: '250 Bs',
    },
    {
      id: 'duo-bioaqua-arroz',
      shortName: 'Crema De Arroz y Sérum',
      priceCents: 25000,
      formatted: '250 Bs',
    },
    {
      id: 'crema-bioaqua-centella',
      shortName: 'Crema De Aloe Vera',
      priceCents: 15000,
      formatted: '150 Bs',
    },
    {
      id: 'bolso-tote-artesanal',
      shortName: 'Tote Atelier Topo',
      priceCents: 20000,
      formatted: '200 Bs',
    },
    {
      id: 'bolso-tote-celeste',
      shortName: 'Tote Azul Celeste',
      priceCents: 20000,
      formatted: '200 Bs',
    },
    {
      id: 'bolso-tote-marfil',
      shortName: 'Tote Marfil Correa',
      priceCents: 20000,
      formatted: '200 Bs',
    },
    {
      id: 'mini-bolso-cerezas-rosa',
      shortName: 'Mini Crossbody Cerezas',
      priceCents: 15000,
      formatted: '150 Bs',
    },
    {
      id: 'gloss-gella-dinho',
      shortName: 'Gloss Frío',
      priceCents: 3000,
      formatted: '30 Bs',
    },
    {
      id: 'duo-lip-glow-berry',
      shortName: 'Dúo Lip Glow & Berry',
      priceCents: 8000,
      formatted: '80 Bs',
    },
    {
      id: 'mascara-baba-quiabo',
      shortName: 'Baba De Quiabo, Pistacho y Crema De Chicle',
      priceCents: 20000,
      formatted: '200 Bs c/u',
    },
    {
      id: 'trio-mascaras-vitamenhada-curls',
      shortName: 'Cremas Para Cabello Crespo',
      priceCents: 20000,
      formatted: '200 Bs c/u',
    },
    {
      id: 'linea-camafeu-de-nozes',
      shortName: 'Camafeu de Nozes Kit',
      priceCents: 35000,
      formatted: '350 Bs',
    },
    {
      id: 'duo-queratina-indiana-magia',
      shortName: 'Queratina Indiana & Magia',
      priceCents: 15000,
      formatted: '150 Bs c/u',
    },
    {
      id: 'ritual-violeta-blonde-fairy',
      shortName: 'Blonde Fairy Matizador',
      priceCents: 35000,
      formatted: '350 Bs',
    },
    {
      id: 'kit-doce-de-cocada',
      shortName: 'Kit Doce de Cocada',
      priceCents: 40000,
      formatted: '400 Bs',
    },
    {
      id: 'linea-baoba-coiffer',
      shortName: 'Línea Baobá Coiffer',
      priceCents: 35000,
      formatted: '350 Bs',
    },
    {
      id: 'coleccion-gloss-coiffer',
      shortName: 'Aceite Para Pelo',
      priceCents: 15000,
      formatted: '150 Bs c/u',
    },
  ];

  for (const exp of expectedItems) {
    const item = byId.get(exp.id);
    assert.ok(item, `Missing expected product: ${exp.id}`);
    assert.equal(item.shortName, exp.shortName, `Unexpected shortName for ${exp.id}`);
    assert.equal(item.priceCents, exp.priceCents, `Unexpected priceCents for ${exp.id}`);
    assert.equal(formatProductPrice(item), exp.formatted, `Unexpected formatted price for ${exp.id}`);
  }
});

test('all optica eyewear cost 100 Bs except Visor Espejo Oro, Cat-Eye Rubor, and Visor Iridiscente at 150 Bs', () => {
  const premiumIds = new Set([
    'gafas-visor-espejo-dorado',
    'gafas-cateye-oro-rosa',
    'gafas-visor-iridiscente-rosa',
  ]);
  const eyewear = PRODUCTS.filter((item) => item.category === 'optica');
  assert.equal(eyewear.length, 52);

  let premiumCount = 0;
  for (const glasses of eyewear) {
    const expected = premiumIds.has(glasses.id) ? 15000 : 10000;
    if (expected === 15000) premiumCount++;
    assert.equal(glasses.priceCents, expected, `Unexpected price for eyewear: ${glasses.id}`);
  }
  assert.equal(premiumCount, 3);

  for (const tile of SPATIAL_TILES) {
    const expected = premiumIds.has(tile.productId) ? 15000 : 10000;
    assert.equal(tile.priceCents, expected, `Unexpected price for sphere tile: ${tile.id}`);
  }
});

test('catalog retains all 85 products and 3D lens sphere contains strictly the 52 new sunglasses', () => {
  assert.equal(PRODUCTS.length, 85, 'Catalog must keep all 85 products intact');
  assert.equal(SPATIAL_TILES.length, 52, '3D sphere must contain strictly the 52 new eyewear tiles');
  const productById = new Map(PRODUCTS.map((p) => [p.id, p]));
  const tileProductIds = new Set<string>();
  const tileImageUrls = new Set<string>();

  for (const tile of SPATIAL_TILES) {
    assert.equal(tile.category, 'optica', `Non-optica item in 3D sphere: ${tile.id}`);
    assert.equal(tile.id.startsWith('tile-glasses-'), false, `Legacy tile should be removed from sphere: ${tile.id}`);
    assert.equal(
      tileImageUrls.has(tile.imageUrl),
      false,
      `Duplicate image in 3D sphere: ${tile.imageUrl}`,
    );
    tileImageUrls.add(tile.imageUrl);
    const prod = productById.get(tile.productId);
    assert.ok(prod, `Missing product for sphere tile: ${tile.productId}`);
    assert.equal(
      prod.category,
      'optica',
      `Sphere tile references non-optica product: ${tile.productId} (${prod.category})`,
    );
    tileProductIds.add(tile.productId);
  }

  for (const item of PRODUCTS) {
    if (item.category === 'optica') {
      assert.ok(
        tileProductIds.has(item.id),
        `Optica product missing from 3D sphere: ${item.id}`,
      );
      assert.notEqual(
        item.modelImage,
        item.studioImage,
        `Optica product missing editorial modelImage: ${item.id}`,
      );
    }
  }
});

test('hero featured 3D showcase has 4 bespoke models and all referenced assets exist on disk', () => {
  assert.equal(HERO_PRODUCTS.length, 4);

  const assetPaths = new Set<string>();
  for (const p of PRODUCTS) {
    assetPaths.add(p.studioImage);
    assetPaths.add(p.modelImage);
    if (p.fourViewImage) assetPaths.add(p.fourViewImage);
  }
  for (const tile of SPATIAL_TILES) {
    assetPaths.add(tile.imageUrl);
  }

  for (const relUrl of assetPaths) {
    const diskPath = path.join(process.cwd(), 'public', relUrl.replace(/^\//, ''));
    assert.equal(fs.existsSync(diskPath), true, `Missing asset on disk: ${relUrl}`);
  }
});
