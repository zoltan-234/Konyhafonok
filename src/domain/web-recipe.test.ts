import { hostOf, isoMinutes, normalizeUrl, readRecipeHtml } from './web-recipe'

const JSONLD_GRAPH = `<html><head>
<script type="application/ld+json">{ rossz json </script>
<script type="application/ld+json">
{"@context":"https://schema.org","@graph":[
  {"@type":"WebSite","name":"Oldal"},
  {"@type":["Recipe","NewsArticle"],"name":"Sütőtökkrémleves","recipeYield":["6 adag","6"],"totalTime":"PT40M",
   "image":[{"@type":"ImageObject","url":"https://kep.hu/a.jpg"}],
   "recipeIngredient":["1 kg sütőtök","2 db hagyma","1 l alaplé","só ízlés szerint","1 dl tejszín &amp; tejföl"],
   "recipeInstructions":[{"@type":"HowToSection","name":"Leves","itemListElement":[
     {"@type":"HowToStep","text":"A tököt &nbsp;felkockázzuk."},
     {"@type":"HowToStep","text":"<p>A hagymát megpirítjuk, rátesszük a tököt.</p>"}]},
     "Felöntjük az alaplével, és puhára főzzük, majd &quot;krémesre&quot; turmixoljuk."]}
]}
</script></head><body><h1>Leves</h1></body></html>`

const PLAIN_TEXT_PAGE = `<html><head><style>p{color:red}</style><script>var a = 1</script></head><body>
<h1>Rakott krumpli</h1><p>4 főre</p>
<h2>Hozzávalók</h2><ul><li>1 kg krumpli</li><li>6 tojás</li><li>25 dkg kolbász</li></ul>
<h2>Elkészítés</h2><p>A krumplit héjában megfőzzük. Rétegezzük, és 30 percig sütjük.</p>
</body></html>`

test('link és oldalnév', () => {
  expect(normalizeUrl('nosalty.hu/recept/a')).toBe('https://nosalty.hu/recept/a')
  expect(normalizeUrl(' https://www.Nosalty.hu/x?y=1 ')).toBe('https://www.Nosalty.hu/x?y=1')
  expect(normalizeUrl('zzz')).toBeNull(); expect(normalizeUrl('')).toBeNull(); expect(normalizeUrl('ftp://a.hu')).toBeNull()
  expect(hostOf('https://www.nosalty.hu/x')).toBe('nosalty.hu')
  expect(isoMinutes('PT1H30M')).toBe(90); expect(isoMinutes('PT45M')).toBe(45); expect(isoMinutes('P0DT2H')).toBe(120); expect(isoMinutes('x')).toBeNull()
})

test('gépi adat: @graph, @type tömb, szakasz, entitások', () => {
  const r = readRecipeHtml(JSONLD_GRAPH)
  expect(r).toMatchObject({ title: 'Sütőtökkrémleves', servings: 6, minutes: 40, from: 'jsonld', imageUrl: 'https://kep.hu/a.jpg' })
  expect(r!.ingredients[0]).toEqual({ name: 'Sütőtök', qty: 1, unit: 'kg' })
  expect(r!.ingredients[3]).toEqual({ name: 'Só', qty: null, unit: '' })
  expect(r!.ingredients[4]).toEqual({ name: 'Tejszín & tejföl', qty: 1, unit: 'dl' })
  expect(r!.steps).toEqual(['A tököt felkockázzuk.', 'A hagymát megpirítjuk, rátesszük a tököt.', 'Felöntjük az alaplével, és puhára főzzük, majd "krémesre" turmixoljuk.'])
})

test('gépi adat: sima objektum, idő két részből, szöveges lépések, adag nélkül', () => {
  const html = `<script type="application/ld+json">{"@type":"Recipe","name":"Palacsinta","prepTime":"PT10M","cookTime":"PT20M","image":"https://k.hu/p.jpg",
    "recipeIngredient":["2 tojás","3 dl tej"],"recipeInstructions":"Összekeverjük. Kisütjük."}</script>`
  expect(readRecipeHtml(html)).toMatchObject({ title: 'Palacsinta', servings: 4, minutes: 30, imageUrl: 'https://k.hu/p.jpg', steps: ['Összekeverjük.', 'Kisütjük.'] })
})

test('gépi adat nélkül a szövegből; semmi → null', () => {
  const r = readRecipeHtml(PLAIN_TEXT_PAGE)
  expect(r).toMatchObject({ from: 'text', title: 'Rakott krumpli', servings: 4 })
  expect(r!.ingredients.map((i) => i.name)).toEqual(['Krumpli', 'Tojás', 'Kolbász'])
  expect(r!.steps.length).toBeGreaterThan(0)
  expect(readRecipeHtml('<html><p>Szia</p></html>')).toBeNull()
})

test('érvénytelen karakterkód nem borítja el a beolvasást', () => {
  const html = `<script type="application/ld+json">{"@type":"Recipe","name":"Leves &#99999999; &#abc; &#33;","recipeIngredient":["1 db hagyma"]}</script>`
  expect(readRecipeHtml(html)!.title).toBe('Leves &#99999999; &#abc; !')
})

test('hiányos gépi adat: a hozzávaló, a lépés és a kép az oldalról jön, a cím végéről lejön az oldal neve', () => {
  const html = `<html><head><meta property="og:image" content="https://k.hu/a.webp?a=1&amp;b=2"/></head><body>
    <script type="application/ld+json">{"@type":"Recipe","name":"Sült krumpli | Konyha Oldal","recipeYield":"4 főre","totalTime":"PT50M","image":{"@id":"https://k.hu/#kep"}}</script>
    <div>Hozzávalók</div><div>négy főre</div><h5>A krumplihoz</h5>
    <div><div>1.5<!-- --> tk</div><div>őrölt paprika</div></div><div><div>1<!-- --> mk</div><div>fahéj</div></div><div>só</div>
    <div><div>4<!-- --> db</div><div>nagy krumpli</div><div>( 120 g/db )</div></div>
    <div>Elkészítés</div><ol><li><p>A krumplit megmossuk, majd felvágjuk. Besózzuk.</p></li><li>Forró sütőben fél óra alatt megsütjük.</li></ol>
    <div>www.konyha.hu</div><div>Hírek</div><p>Ez egy másik cikk hosszú ajánló szövege.</p></body></html>`
  expect(readRecipeHtml(html)).toEqual({
    title: 'Sült krumpli', servings: 4, minutes: 50, from: 'jsonld', imageUrl: 'https://k.hu/a.webp?a=1&b=2',
    ingredients: [{ name: 'Őrölt paprika', qty: 1.5, unit: 'tk' }, { name: 'Fahéj', qty: 1, unit: 'mk' }, { name: 'Só', qty: null, unit: '' }, { name: 'Nagy krumpli', qty: 4, unit: 'db' }],
    steps: ['A krumplit megmossuk, majd felvágjuk. Besózzuk.', 'Forró sütőben fél óra alatt megsütjük.'],
  })
})

test('gépi adat nélkül: menü, több soros címke és ajánló nem kerül a receptbe', () => {
  const html = `<html><head><meta content="https://k.hu/b.jpg" property="og:image"></head><body><div>Jelmondat</div>
    <button type="button"
      data-x="1"
      aria-expanded="false">Menü</button><ul><li>Hírek</li><li>Receptek</li></ul>
    <h1 class="a">Mandulás csirke</h1><p>Kovács Anna receptje</p>
    <a role="button"
      href="#h">Hozzávalók</a><p>50 dkg csirkemell</p><p>2 tojás</p><p>zsemlemorzsa</p>
    <h4>Elkészítés</h4><p>ADAG: 3 főre</p><p>NEHÉZSÉG: Könnyű</p><p>A húst tojásba, majd morzsába forgatjuk. Forró olajban megsütjük.</p>
    <p>A recept támogatója a Minta Zrt.</p><p>Receptajánló</p><p>Ezt a másik receptet is érdemes megnézni.</p></body></html>`
  expect(readRecipeHtml(html)).toEqual({
    title: 'Mandulás csirke', servings: 3, minutes: null, from: 'text', imageUrl: 'https://k.hu/b.jpg',
    ingredients: [{ name: 'Csirkemell', qty: 50, unit: 'dkg' }, { name: 'Tojás', qty: 2, unit: 'db' }, { name: 'Zsemlemorzsa', qty: null, unit: '' }],
    steps: ['A húst tojásba, majd morzsába forgatjuk.', 'Forró olajban megsütjük.'],
  })
})

test('gépi adat: az egybefolyt egyetlen lépés bekezdésekre válik; „0 ízlés szerint” nem mennyiség', () => {
  const html = `<script type="application/ld+json">{"@type":"Recipe","name":"Linzer","recipeIngredient":["0 ízlés szerint Só"],
    "recipeInstructions":[{"@type":"HowToStep","text":"Összegyúrjuk. Hűtőbe tesszük.Kinyújtjuk és megsütjük."}]}</script>`
  expect(readRecipeHtml(html)).toMatchObject({ ingredients: [{ name: 'Só', qty: null, unit: '' }], steps: ['Összegyúrjuk. Hűtőbe tesszük.', 'Kinyújtjuk és megsütjük.'] })
})

test('ha a gépi adat üres, és az oldalon sincs recept, az null', () => {
  expect(readRecipeHtml('<script type="application/ld+json">{"@type":"Recipe","name":"Üres"}</script><p>Szia</p>')).toBeNull()
})
